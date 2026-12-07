import 'server-only';
import type { Sql, TransactionSql } from 'postgres';
import seed from '../data/questionSeed.v0.4.json';
import { tagLabelMap } from '@/data/tags/tagLabels';
import { CONTENT_AXIS_LABELS } from '@/data/contentAxis/contentAxisLabels';
import { getMatchDatabase } from './database';
import { loadEvidence, originalInput } from './dailyRecommendationStore';
import { dailyWindow } from './dailyRecommendation/policy.mjs';
import { directionElementCatalog, effectiveDailyDirection, currentDailyTaste, suggestedDirectionElements, usableDirectionReference } from './dailyRecommendation/directionPolicy.mjs';
import { DAILY_DIRECTION_PLATFORMS, normalizeDailyDirection, dailyDirectionLabels, dailyPlatformKey } from '../config/dailyDirection.mjs';
import { safeWorkCoverUrl } from '../config/recommendationPresentation.mjs';

const elements=directionElementCatalog(tagLabelMap,CONTENT_AXIS_LABELS);
export type DailyDirectionPreferences={anchorIds:string[];platformKeys:string[];lessKeys:string[];onlyPlatforms:boolean;remember:boolean};

// Offer only platforms represented in the same verified candidate catalog as daily picks.
async function dailyPlatforms(database:Sql|TransactionSql) {
  const rows=await database<{platform:string}[]>`select distinct w.platform from public.webtoons w
    where w.catalog_status='active' and w.recommendation_eligible=true and public.webtoon_is_public_safe(w.raw_data)
      and w.raw_data->>'sourceDb'='precision' and w.raw_data->>'qualityEvidenceGateDecision'='verified_precision'
      and w.raw_data#>>'{metadata,urlStatus}'='valid' and w.official_url like 'https://%'
      and coalesce(w.raw_data#>>'{metadata,status}','') not in ('unavailable','discontinued')`;
  const keys=new Set(rows.map(row=>dailyPlatformKey(row.platform)));
  return DAILY_DIRECTION_PLATFORMS.filter(item=>keys.has(item.key));
}

export async function getDailyDirectionOptions(publicProfileId:string) {
  const database=getMatchDatabase(), row=await loadEvidence(database,publicProfileId);
  const input=originalInput(row);
  const platforms=await dailyPlatforms(database);
  const ids=row.recommendations.filter(item=>item.affectsTaste!==false&&usableDirectionReference(item.recommendation,seed)).map(item=>item.canonicalWebtoonId);
  const covers=ids.length?await database<{canonical_webtoon_id:string;cover_url:string|null}[]>`
    select w.canonical_webtoon_id,coalesce(d.cover_url,w.raw_data->>'coverUrl',w.raw_data#>>'{metadata,coverUrl}') as cover_url
    from public.webtoons w left join public.webtoon_details d using(canonical_webtoon_id)
    where w.canonical_webtoon_id=any(${ids}::text[]) and public.webtoon_is_public_safe(w.raw_data)
  `:[];
  const byId=new Map(covers.map(item=>[item.canonical_webtoon_id,item.cover_url]));
  const references=row.recommendations.filter(item=>ids.includes(item.canonicalWebtoonId)&&byId.has(item.canonicalWebtoonId)).map(item=>({canonicalWebtoonId:item.canonicalWebtoonId,title:item.title,platform:item.platform,coverUrl:safeWorkCoverUrl(byId.get(item.canonicalWebtoonId))}));
  const savedPreferences=effectiveDailyDirection({...input,recommendations:row.recommendations.filter(item=>references.some(reference=>reference.canonicalWebtoonId===item.canonicalWebtoonId)),directionSettings:row.direction_settings},elements);
  const platformKeys=savedPreferences.platformKeys.filter(key=>platforms.some(item=>item.key===key));
  const preferences={...savedPreferences,platformKeys,onlyPlatforms:savedPreferences.onlyPlatforms&&platformKeys.length>0};
  return {preferences,revision:Number(row.direction_settings?.revision??0),references,
    platforms,elements:elements.map(({key,label})=>({key,label})),
    suggestedKeys:suggestedDirectionElements(currentDailyTaste(input,seed).tasteVector,elements,preferences.lessKeys),
    labels:dailyDirectionLabels(preferences,references,elements)};
}

export async function saveDailyDirection(input:{publicProfileId:string;anonymousId:string;preferences:unknown;revision:unknown}) {
  const raw=input.preferences as DailyDirectionPreferences;
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Number.isSafeInteger(input.revision)||Number(input.revision)<0
    ||typeof raw.onlyPlatforms!=='boolean'||typeof raw.remember!=='boolean'
    ||!Array.isArray(raw.anchorIds)||raw.anchorIds.length>2||raw.anchorIds.some(id=>typeof id!=='string'||!/^[-\w]{1,100}$/.test(id))
    ||!Array.isArray(raw.platformKeys)||raw.platformKeys.length>8||raw.platformKeys.some(key=>!DAILY_DIRECTION_PLATFORMS.some(item=>item.key===key))
    ||!Array.isArray(raw.lessKeys)||raw.lessKeys.length>6||raw.lessKeys.some(key=>!elements.some(item=>item.key===key))
    ||raw.onlyPlatforms&&!raw.platformKeys.length)throw Error('INVALID_DAILY_DIRECTION');
  await getMatchDatabase().begin(async sql=>{
    const [profile]=await sql<{profile_id:string}[]>`select p.profile_id::text from public.match_profiles p
      join public.match_taste_snapshots s on s.profile_id=p.profile_id
      where s.public_profile_id=${input.publicProfileId} and p.anonymous_id=${input.anonymousId}::uuid limit 1 for update of p`;
    if(!profile)throw Error('RESULT_OWNER_MISMATCH');
    const [stored]=await sql<{revision:string}[]>`select revision::text from public.match_daily_directions where profile_id=${profile.profile_id}::uuid for update`;
    if(Number(stored?.revision??0)!==input.revision)throw Error('DAILY_DIRECTION_CHANGED');
    const platforms=await dailyPlatforms(sql);
    if(raw.platformKeys.some(key=>!platforms.some(item=>item.key===key)))throw Error('INVALID_DAILY_DIRECTION');
    const registrations=await sql<{canonical_webtoon_id:string;recommendation:Record<string,unknown>|null}[]>`select r.canonical_webtoon_id,w.raw_data->'recommendation' as recommendation from public.match_profile_recommendations r
      join public.webtoons w using(canonical_webtoon_id) where r.profile_id=${profile.profile_id}::uuid
        and w.catalog_status='active' and public.webtoon_is_public_safe(w.raw_data)`;
    const ids=registrations.filter(item=>usableDirectionReference(item.recommendation,seed)).map(item=>item.canonical_webtoon_id);
    if(raw.anchorIds.some(id=>!ids.includes(id)))throw Error('DAILY_DIRECTION_REFERENCE_REMOVED');
    const normalized=normalizeDailyDirection(raw,{referenceIds:ids,allowedLessKeys:elements.map(item=>item.key)});
    const expiry=normalized.remember?null:dailyWindow().expiresAt;
    await sql`insert into public.match_daily_directions(profile_id,anchor_ids,platform_keys,less_keys,only_platforms,remember,expires_at)
      values(${profile.profile_id}::uuid,${normalized.anchorIds},${normalized.platformKeys},${normalized.lessKeys},${normalized.onlyPlatforms},${normalized.remember},${expiry}::timestamptz)
      on conflict(profile_id) do update set anchor_ids=excluded.anchor_ids,platform_keys=excluded.platform_keys,
        less_keys=excluded.less_keys,only_platforms=excluded.only_platforms,remember=excluded.remember,expires_at=excluded.expires_at,
        revision=match_daily_directions.revision+1,updated_at=clock_timestamp()`;
  });
  return getDailyDirectionOptions(input.publicProfileId);
}
