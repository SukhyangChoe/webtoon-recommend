// Add private negative impressions without changing any existing feedback. Default validates the migration and rolls it back.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import postgres from 'postgres';

const apply=process.argv.includes('--apply');
const source=fs.readFileSync(new URL('../supabase/migrations/202612030001_library_drawbacks.sql',import.meta.url),'utf8').replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'');
const sql=postgres(process.env.WEBTOON_MATCH_DATABASE_URL,{ssl:'require',max:1,prepare:false,connect_timeout:10,onnotice:()=>{}});
const rollback=Error('DRY_RUN_ROLLBACK');let report;
async function snapshot(tx){
  return (await tx`select
    (select md5(coalesce(string_agg((to_jsonb(l)-'drawbacks')::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_library_entries l) library,
    (select md5(coalesce(string_agg(r::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_profile_recommendations r) recommendations,
    (select md5(coalesce(string_agg(c::text,'' order by comment_id),'')) from public.match_recommendation_comments c) comments,
    (select md5(coalesce(string_agg(l::text,'' order by comment_id,liker_profile_id),'')) from public.match_recommendation_comment_likes l) likes`)[0];
}
try{
  await sql.begin(async tx=>{
    await tx`set local lock_timeout='5s'`;await tx`set local statement_timeout='30s'`;
    await tx`select pg_advisory_xact_lock(20261203)`;
    const before=await snapshot(tx);
    await tx.unsafe(source).simple();
    assert.deepEqual(await snapshot(tx),before,'Existing library records, recommendations, reviews and likes must remain unchanged');
    const [column]=await tx`select is_nullable,column_default from information_schema.columns where table_schema='public' and table_name='match_library_entries' and column_name='drawbacks'`;
    assert.equal(column?.is_nullable,'NO');
    report={mode:apply?'applied':'dry-run-rolled-back',drawbacksColumn:true,existingDataUnchanged:true};
    if(!apply)throw rollback;
  }).catch(error=>{if(error!==rollback)throw error;});
  console.log(JSON.stringify(report));
}catch(error){console.error({error:'DRAWBACKS_MIGRATION_FAILED',code:error.code??error.name});process.exitCode=1;}
finally{await sql.end({timeout:2});}
