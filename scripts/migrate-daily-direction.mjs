// Add owner-only recommendation controls. Default verifies and rolls back.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';

const apply=process.argv.includes('--apply');
const source=fs.readFileSync(new URL('../supabase/migrations/202612070001_daily_direction.sql',import.meta.url),'utf8').replace(/^begin;\s*/,'').replace(/\s*commit;\s*$/,'');
const sql=postgres(process.env.WEBTOON_MATCH_DATABASE_URL,{ssl:'require',max:1,prepare:false,connect_timeout:10,onnotice:()=>{}});
const rollback=Error('DRY_RUN_ROLLBACK'),fixtureRollback=Error('FIXTURE_ROLLBACK');let report;
async function snapshot(tx){
  return (await tx`select
    (select md5(coalesce(string_agg(l::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_library_entries l) library,
    (select md5(coalesce(string_agg(r::text,'' order by profile_id,canonical_webtoon_id),'')) from public.match_profile_recommendations r) recommendations,
    (select md5(coalesce(string_agg(c::text,'' order by comment_id),'')) from public.match_recommendation_comments c) comments,
    (select md5(coalesce(string_agg(l::text,'' order by comment_id,liker_profile_id),'')) from public.match_recommendation_comment_likes l) likes`)[0];
}
try{
  await sql.begin(async tx=>{
    await tx`set local lock_timeout='5s'`;await tx`set local statement_timeout='30s'`;
    await tx`select pg_advisory_xact_lock(20261207)`;
    const before=await snapshot(tx);
    await tx.unsafe(source).simple();
    const [permissions]=await tx`select c.relrowsecurity rls,
      has_table_privilege('anon','public.match_daily_directions','SELECT') anon,
      has_table_privilege('authenticated','public.match_daily_directions','SELECT') authenticated,
      has_table_privilege('webtoon_runtime','public.match_daily_directions','SELECT,INSERT,UPDATE,DELETE') runtime
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='match_daily_directions'`;
    assert.deepEqual(permissions,{rls:true,anon:false,authenticated:false,runtime:true});
    await tx.savepoint(async fixture=>{
      const id=randomUUID(),anonymous=randomUUID();
      const [work]=await fixture`select canonical_webtoon_id from public.webtoons order by canonical_webtoon_id limit 1`;
      assert.ok(work);
      await fixture`insert into public.match_profiles(profile_id,anonymous_id) values(${id}::uuid,${anonymous}::uuid)`;
      await fixture`insert into public.match_profile_recommendations(profile_id,canonical_webtoon_id,sort_order) values(${id}::uuid,${work.canonical_webtoon_id},1)`;
      await fixture`insert into public.match_daily_directions(profile_id,anchor_ids,platform_keys,only_platforms,less_keys)
        values(${id}::uuid,${[work.canonical_webtoon_id]},${['naverWebtoon']},true,${['tag:growth']})`;
      await fixture`delete from public.match_profile_recommendations where profile_id=${id}::uuid`;
      await fixture`insert into public.match_profile_recommendations(profile_id,canonical_webtoon_id,sort_order) values(${id}::uuid,${work.canonical_webtoon_id},1)`;
      const [preferences]=await fixture`select anchor_ids,platform_keys,only_platforms,less_keys,revision::text from public.match_daily_directions where profile_id=${id}::uuid`;
      assert.deepEqual(preferences,{anchor_ids:[],platform_keys:['naverWebtoon'],only_platforms:true,less_keys:['tag:growth'],revision:'2'});
      throw fixtureRollback;
    }).catch(error=>{if(error!==fixtureRollback)throw error;});
    assert.deepEqual(await snapshot(tx),before,'Existing collection, recommendations, reviews and likes remain unchanged');
    report={mode:apply?'applied':'dry-run-rolled-back',ownerOnly:true,deletedAnchorStaysRemoved:true,existingDataUnchanged:true,fixturesRolledBack:true};
    if(!apply)throw rollback;
  }).catch(error=>{if(error!==rollback)throw error;});
  console.log(JSON.stringify(report));
}catch(error){console.error({error:'DAILY_DIRECTION_MIGRATION_FAILED',code:error.code??error.name});process.exitCode=1;}
finally{await sql.end({timeout:2});}
