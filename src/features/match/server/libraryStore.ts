import { lowRatingRecommendation } from '../config/collectionTastePolicy.mjs';
import 'server-only';
import type { TransactionSql } from 'postgres';
import { getMatchDatabase } from './database';
import { normalizeLibraryRecord } from '../config/libraryPolicy.mjs';
import { libraryHighlightOptions } from '../config/libraryHighlights.mjs';
import { normalizeRecommendationComment } from '../config/recommendationPolicy.mjs';
import { safeWorkCoverUrl } from '../config/recommendationPresentation.mjs';
import { writeRecommendationComment } from './recommendationCommentStore';

async function owner(sql: TransactionSql, publicProfileId:string, anonymousId:string) {
  const rows=await sql<{profile_id:string}[]>`select p.profile_id::text from public.match_profiles p
    join public.match_taste_snapshots s on s.profile_id=p.profile_id
    where s.public_profile_id=${publicProfileId} and p.anonymous_id=${anonymousId}::uuid limit 1 for update of p`;
  if(!rows[0])throw Error('RESULT_OWNER_MISMATCH');
  return rows[0].profile_id;
}

// Strictly owner-only; public recommendation reads never select this table's
// private memo, personal rating, progress, or optional impressions.
export async function getLibrary(publicProfileId:string,anonymousId:string,query='') {
  const compact=query.normalize('NFC').trim().replace(/[\s,，、]/gu,'').toLocaleLowerCase('ko-KR');
  return getMatchDatabase().begin(async sql=>{
    const profileId=await owner(sql,publicProfileId,anonymousId);
    const rows=await sql`select l.*,w.title,w.platform,w.main_genre,w.raw_data->'recommendation' as highlight_recommendation,
      coalesce(d.cover_url,w.raw_data->>'coverUrl',w.raw_data#>>'{metadata,coverUrl}') as cover_url,
      left(coalesce(d.synopsis,w.raw_data#>>'{recommendation,recommendationReason}'),200) as introduction,
      c.body,c.comment_id::text,c.updated_at>c.created_at as comment_edited,
      exists(select 1 from public.match_profile_recommendations r where r.profile_id=l.profile_id and r.canonical_webtoon_id=l.canonical_webtoon_id) as recommended
      from public.match_library_entries l join public.webtoons w using(canonical_webtoon_id)
      left join public.webtoon_details d using(canonical_webtoon_id)
      left join public.match_recommendation_comments c on c.author_profile_id=l.profile_id and c.canonical_webtoon_id=l.canonical_webtoon_id and c.deleted_at is null
      where l.profile_id=${profileId}::uuid and public.webtoon_is_public_safe(w.raw_data)
        and ( ${query.trim()}='' or (${compact}<>'' and strpos(regexp_replace(lower(w.title),'[[:space:],，、]','','g'),${compact})>0) )
      order by l.updated_at desc,l.canonical_webtoon_id`;
    return rows.map(row=>({canonicalWebtoonId:String(row.canonical_webtoon_id),title:String(row.title),platform:String(row.platform),mainGenre:String(row.main_genre),
      coverUrl:safeWorkCoverUrl(row.cover_url),introduction:row.introduction as string|null,
      recommendationComment:row.body as string|null,commentId:row.comment_id as string|null,recommendationCommentEdited:Boolean(row.comment_edited),
      status:row.reading_status as string|null,rating:row.rating===null?null:Number(row.rating),episode:row.episode as number|null,privateMemo:String(row.private_memo),privateMemoTitle:String(row.private_memo_title??''),
      enjoyment:row.enjoyment as Record<string,number>,impressions:row.impressions as Record<string,number>,highlights:row.highlights as string[],drawbacks:(row.drawbacks??[]) as string[],highlightOptions:libraryHighlightOptions(row.highlight_recommendation),recommended:Boolean(row.recommended)}));
  });
}

export async function saveLibrary(input:{publicProfileId:string;anonymousId:string;canonicalWebtoonId:string;record:unknown;recommendationComment:unknown;lowRatingConfirmed?:number;removeRecommendation?:boolean}) {
  const record=normalizeLibraryRecord(input.record);
  const memoTitleProvided=Object.hasOwn(input.record as object,'privateMemoTitle');
  const drawbacksProvided=Object.hasOwn(input.record as object,'drawbacks');
  const review=normalizeRecommendationComment(input.recommendationComment);
  if(review===undefined)throw Error('INVALID_RECOMMENDATION_COMMENT');
  return getMatchDatabase().begin(async sql=>{
    const profileId=await owner(sql,input.publicProfileId,input.anonymousId);
    const available=await sql`select * from public.lock_personal_recommendation_catalog(${[input.canonicalWebtoonId]}::text[])`;
    if(available.length!==1||available[0].recommendation_registration_blocked)throw Error('WEBTOON_NOT_AVAILABLE');
    const [previous]=await sql`select l.rating,exists(select 1 from public.match_profile_recommendations r where r.profile_id=l.profile_id and r.canonical_webtoon_id=l.canonical_webtoon_id) as recommended
      from public.match_library_entries l where l.profile_id=${profileId}::uuid and l.canonical_webtoon_id=${input.canonicalWebtoonId}`;
    const previousRating=previous?.rating == null ? null : Number(previous.rating);
    const tasteChanged=!previous||previousRating!==record.rating;
    const recommendationRemoved=Boolean(previous?.recommended&&input.removeRecommendation);
    if(recommendationRemoved)await sql`delete from public.match_profile_recommendations where profile_id=${profileId}::uuid and canonical_webtoon_id=${input.canonicalWebtoonId}`;
    if(previous?.recommended && !recommendationRemoved && lowRatingRecommendation(record.rating) && previousRating!==record.rating && input.lowRatingConfirmed!==record.rating)throw Error('LOW_RATING_CONFIRMATION_REQUIRED');
    await sql`insert into public.match_library_entries(profile_id,canonical_webtoon_id,reading_status,rating,episode,private_memo,private_memo_title,enjoyment,impressions,highlights,drawbacks)
      values(${profileId}::uuid,${input.canonicalWebtoonId},${record.status},${record.rating},${record.episode},${record.privateMemo},${record.privateMemoTitle},${sql.json(record.enjoyment)},${sql.json(record.impressions)},${sql.json(record.highlights)},${sql.json(record.drawbacks)})
      on conflict(profile_id,canonical_webtoon_id) do update set reading_status=excluded.reading_status,rating=excluded.rating,episode=excluded.episode,
      private_memo=excluded.private_memo,
      private_memo_title=case when ${memoTitleProvided} then excluded.private_memo_title else public.match_library_entries.private_memo_title end,
      enjoyment=excluded.enjoyment,impressions=excluded.impressions,highlights=excluded.highlights,
      drawbacks=case when ${drawbacksProvided} then excluded.drawbacks else public.match_library_entries.drawbacks end,updated_at=now()`;
    await writeRecommendationComment(sql,profileId,input.canonicalWebtoonId,review);
    await sql`update public.match_profile_recommendations set recommendation_comment=${review},updated_at=now()
      where profile_id=${profileId}::uuid and canonical_webtoon_id=${input.canonicalWebtoonId} and recommendation_comment is distinct from ${review}`;
    return {profileId,tasteChanged,recommendationRemoved};
  });
}

export async function removeLibrary(input:{publicProfileId:string;anonymousId:string;canonicalWebtoonId:string}) {
  return getMatchDatabase().begin(async sql=>{
    const profileId=await owner(sql,input.publicProfileId,input.anonymousId);
    const removed=await sql`delete from public.match_profile_recommendations where profile_id=${profileId}::uuid and canonical_webtoon_id=${input.canonicalWebtoonId} returning canonical_webtoon_id`;
    await writeRecommendationComment(sql,profileId,input.canonicalWebtoonId,null);
    const deleted=await sql`delete from public.match_library_entries where profile_id=${profileId}::uuid and canonical_webtoon_id=${input.canonicalWebtoonId} returning canonical_webtoon_id`;
    // Explicit deletion hides the public review; recommendation-only removal
    // continues to preserve the library record and its public review.
    return {profileId,membershipChanged:removed.length>0,tasteChanged:deleted.length>0};
  });
}
