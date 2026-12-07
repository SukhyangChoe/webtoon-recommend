import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import * as policy from '../../src/features/match/server/dailyRecommendation/directionPolicy.mjs';
import * as config from '../../src/features/match/config/dailyDirection.mjs';
import {dailyWindow} from '../../src/features/match/server/dailyRecommendation/policy.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
const seed=JSON.parse(fs.readFileSync(new URL('../../src/features/match/data/questionSeed.v0.4.json',import.meta.url),'utf8'));
function moduleAt(path,deps){const file=new URL(path,import.meta.url),module={exports:{}};const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(source,{module,exports:module.exports,require:key=>{if(!(key in deps))throw Error('UNEXPECTED_IMPORT:'+key);return deps[key];},Date,Error,Map},{filename:file.pathname});return module.exports;}
function store({owner=true,revision=0,registered=true}={}){
 const queries=[],recommendation={tagScores:{growth:3},contentAxisScores:{combat_growth:3}},row={recommendations:registered?[{canonicalWebtoonId:'anchor',title:'작품',recommendation,affectsTaste:true}]:[],direction_settings:null};
 const db=async(strings,...values)=>{const sql=strings.join('?');queries.push({sql,values});
  if(sql.includes('for update of p'))return owner?[{profile_id:'profile'}]:[];
  if(sql.includes('select distinct w.platform')){assert.match(sql,/recommendation_eligible=true/);assert.match(sql,/verified_precision/);return [{platform:'네이버웹툰'}];}
  if(sql.includes('select revision::text'))return revision?[{revision:String(revision)}]:[];
  if(sql.includes('from public.match_profile_recommendations r'))return registered?[{canonical_webtoon_id:'anchor',recommendation}]:[];
  if(sql.includes('insert into public.match_daily_directions'))return [];
  if(sql.includes('as cover_url'))return registered?[{canonical_webtoon_id:'anchor',cover_url:null}]:[];
  throw Error('UNEXPECTED_SQL');};db.begin=callback=>callback(db);
 const module=moduleAt('../../src/features/match/server/dailyDirectionStore.ts',{'server-only':{},'../data/questionSeed.v0.4.json':seed,'@/data/tags/tagLabels':{tagLabelMap:{growth:'성장'}},'@/data/contentAxis/contentAxisLabels':{CONTENT_AXIS_LABELS:{combat_growth:'전투 성장'}},'./database':{getMatchDatabase:()=>db},'./dailyRecommendationStore':{loadEvidence:async()=>row,originalInput:()=>({answers:{genre:{fantasy:'high'}},recommendations:row.recommendations})},'./dailyRecommendation/policy.mjs':{dailyWindow},'./dailyRecommendation/directionPolicy.mjs':policy,'../config/dailyDirection.mjs':config,'../config/recommendationPresentation.mjs':{safeWorkCoverUrl:()=>null}});
 return {module,queries};
}
const write=preferences=>({publicProfileId:'public',anonymousId:'anon',revision:0,preferences});
test('direction writes verify ownership and optimistic revision before mutation, and never resurrect removed anchors',async()=>{
 for(const [options,error] of [[{owner:false},'RESULT_OWNER_MISMATCH'],[{revision:1},'DAILY_DIRECTION_CHANGED'],[{registered:false},'DAILY_DIRECTION_REFERENCE_REMOVED']]){
  const h=store(options);await assert.rejects(()=>h.module.saveDailyDirection(write({...config.emptyDailyDirection(),anchorIds:['anchor']})),new RegExp(error));assert.ok(!h.queries.some(item=>item.sql.includes('insert into')));
 }
});
test('unknown element IDs and invalid strict platform choice fail before a transaction',async()=>{
 const h=store();for(const value of [{...config.emptyDailyDirection(),lessKeys:['art:made-up']},{...config.emptyDailyDirection(),onlyPlatforms:true}])await assert.rejects(()=>h.module.saveDailyDirection(write(value)),/INVALID_DAILY_DIRECTION/);assert.equal(h.queries.length,0);
});
test('today-only save expires at next KST midnight, while returned options expose no vectors or private records',async()=>{
 const h=store();const result=await h.module.saveDailyDirection(write({...config.emptyDailyDirection(),remember:false,anchorIds:['anchor'],platformKeys:['naverWebtoon'],onlyPlatforms:true}));
 const mutation=h.queries.find(item=>item.sql.includes('insert into'));assert.equal(mutation.values.at(-1),dailyWindow().expiresAt);assert.equal(result.references.length,1);assert.ok(result.suggestedKeys.length>0);assert.doesNotMatch(JSON.stringify(result),/recommendation|tasteVector|privateMemo|answers|contentAxisScores/);
});
test('direction endpoint refuses other owners and missing identity before it can read or save options',async()=>{
 let owned=false,reads=0,writes=0;
 const route=moduleAt('../../src/app/api/v1/results/[profilePublicId]/daily-direction/route.ts',{
  '@/features/match/server/apiResponse':{matchJson:(_request,body,init)=>({body,...init})},'@/features/match/server/apiErrors':{toMatchApiFailure:error=>({error:error.message,status:400})},'@/features/match/server/requestBody':{readMatchJson:async()=>({preferences:{},revision:0})},'@/features/match/server/resultStore':{isTasteResultOwner:async()=>owned},'@/features/match/storage/anonymousIdentity.mjs':{isAnonymousId:id=>id==='identity'},'@/features/match/server/dailyDirectionStore':{getDailyDirectionOptions:async()=>{reads++;return{};},saveDailyDirection:async()=>{writes++;return{};}}});
 const context={params:Promise.resolve({profilePublicId:'public'})},request=id=>({headers:new Headers(id?{'x-match-anonymous-id':id}:{})});
 assert.equal((await route.GET(request(),context)).status,403);assert.equal((await route.PUT(request('identity'),context)).status,403);assert.equal(reads+writes,0);
 owned=true;assert.equal((await route.GET(request('identity'),context)).headers['Cache-Control'],'private, no-store');await route.PUT(request('identity'),context);assert.equal(reads,1);assert.equal(writes,1);
});


test('platform choices and writes are limited to the current verified recommendation catalog',async()=>{
 const h=store();const options=await h.module.getDailyDirectionOptions('public');
 assert.deepEqual(JSON.parse(JSON.stringify(options.platforms)),[{key:'naverWebtoon',label:'네이버웹툰'}]);
 await assert.rejects(()=>h.module.saveDailyDirection(write({...config.emptyDailyDirection(),platformKeys:['ridi']})),/INVALID_DAILY_DIRECTION/);
 assert.ok(!h.queries.some(item=>item.sql.includes('insert into')));
});
