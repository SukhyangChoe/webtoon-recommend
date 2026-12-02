// Additive schema/backfill only. Default rolls the entire migration back.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import postgres from 'postgres';
const apply=process.argv.includes('--apply');
const source=fs.readFileSync(new URL('../supabase/migrations/202611230001_personal_library.sql',import.meta.url),'utf8').replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'');
const sql=postgres(process.env.WEBTOON_MATCH_DATABASE_URL,{ssl:'require',max:1,prepare:false,connect_timeout:10,onnotice:()=>{}});
const rollback=Error('DRY_RUN_ROLLBACK');let report;
try {
  await sql.begin(async tx=>{
    await tx`set local lock_timeout='5s'`;await tx`set local statement_timeout='30s'`;
    await tx`select pg_advisory_xact_lock(20261123)`;
    const before=await tx`select
      (select md5(coalesce(string_agg(r::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_profile_recommendations r) recommendations,
      (select md5(coalesce(string_agg(c::text,'' order by comment_id),'')) from public.match_recommendation_comments c) comments,
      (select md5(coalesce(string_agg(l::text,'' order by comment_id,liker_profile_id),'')) from public.match_recommendation_comment_likes l) likes`;
    await tx.unsafe(source).simple();
    const missing=await tx`select count(*)::int count from public.match_profile_recommendations r
      left join public.match_library_entries l using(profile_id,canonical_webtoon_id) where l.profile_id is null`;
    assert.equal(missing[0].count,0);
    const after=await tx`select
      (select md5(coalesce(string_agg(r::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_profile_recommendations r) recommendations,
      (select md5(coalesce(string_agg(c::text,'' order by comment_id),'')) from public.match_recommendation_comments c) comments,
      (select md5(coalesce(string_agg(l::text,'' order by comment_id,liker_profile_id),'')) from public.match_recommendation_comment_likes l) likes`;
    assert.deepEqual(after[0],before[0],'Existing recommendations, comments and likes stay byte-for-byte unchanged');
    const counts=await tx`select count(*)::int entries from public.match_library_entries`;
    report={mode:apply?'applied':'dry-run-rolled-back',...counts[0],existingDataUnchanged:true};
    if(!apply)throw rollback;
  }).catch(error=>{if(error!==rollback)throw error;});
  console.log(JSON.stringify(report));
}catch(error){console.error({error:'LIBRARY_MIGRATION_FAILED',code:error.code??error.name});process.exitCode=1;}
finally{await sql.end({timeout:2});}
