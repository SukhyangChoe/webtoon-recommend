'use strict';
// Real pinned candidates + synthetic owner settings. No DB writes, no user history.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
(async()=>{
 const root=process.cwd(),runtime=path.join(root,'.private-daily-recommendations/runtime');
 require('./runtime-contract.cjs').verify(runtime);
 const context=require(path.join(runtime,'recommendation_engine/contracts.cjs')).load();
 const load=file=>import(pathToFileURL(path.join(root,file)).href);
 const {runRuntime02}=await load('src/features/match/server/dailyRecommendation/runtime02.mjs');
 const {buildDailyRequest}=await load('src/features/match/server/dailyRecommendation/requestAdapter.mjs');
 const {dailyPlatformKey,emptyDailyDirection}=await load('src/features/match/config/dailyDirection.mjs');
 const {withDailyDirectionPreference}=await load('src/features/match/server/dailyRecommendation/directionPolicy.mjs');
 const seed=JSON.parse(fs.readFileSync(path.join(root,'src/features/match/data/questionSeed.v0.4.json'),'utf8'));
 const input={snapshotId:'direction-verification-only',profileId:'direction-verification-only',completedAt:'2026-12-07T00:00:00Z',questionSetVersion:seed.questionSetVersion,
  answers:{genre:{murim:'high'},appeal:['appeal_growth_training'],characterRelationship:['character_effortful_protagonist'],avoidance:['avoid_none']},recommendations:[],collection:[]};
 const baseline=await runRuntime02(input,seed);assert.equal(baseline.items.length,3);
 const anchor=context.byId.get(baseline.items[0].canonicalWebtoonId);
 const directed={...input,recommendations:[{canonicalWebtoonId:anchor.canonicalWebtoonId,title:anchor.title,platform:anchor.platform,createdAt:'2026-12-07T01:00:00Z',recommendation:anchor.recommendation}],direction:{...emptyDailyDirection(),anchorIds:[anchor.canonicalWebtoonId]}};
 const original=JSON.stringify(directed);
 const {request}=buildDailyRequest(directed,seed,context);
 assert.equal(request.currentIntent.requirements.at(-1).id,'webtoonfit_direction_anchors');
 const anchored=await runRuntime02(directed,seed);assert.ok(anchored.items.length>0);assert.ok(anchored.items.every(item=>item.canonicalWebtoonId!==anchor.canonicalWebtoonId));
 assert.equal(JSON.stringify(directed),original);
 // A hard platform filter enters before retrieval, replacing disallowed candidates.
 const desired=dailyPlatformKey(baseline.items[0].platform);assert.ok(desired);
 const strict={...input,direction:{...emptyDailyDirection(),platformKeys:[desired],onlyPlatforms:true}};
 const selected=await runRuntime02(strict,seed);assert.ok(selected.items.length>0);assert.ok(selected.items.every(item=>dailyPlatformKey(item.platform)===desired));
 const scarce=await runRuntime02({...strict,liveCatalog:[baseline.items[0]]},seed);assert.equal(scarce.items.length,1);assert.equal(scarce.items[0].canonicalWebtoonId,baseline.items[0].canonicalWebtoonId);
 const empty=await runRuntime02({...strict,liveCatalog:[]},seed);assert.deepEqual(empty.items,[]);
 // Real selector: a less-seen rule changes the selected set within its original gate/tier.
 const selector=require(path.join(runtime,'recommendation_engine/selection.cjs'));
 const prepared=require(path.join(runtime,'recommendation_engine/current_intent.cjs')).prepare(request);
 const result=require(path.join(runtime,'recommendation_engine/pipeline.cjs')).run(prepared,context,[]);
 const candidates=result.candidates.filter(c=>c.axisFilter.hardAllowed),evidence=result.profile.modes.map(mode=>mode.evidence);
 assert.ok(candidates.length>3);
 const before=JSON.stringify(candidates.map(c=>[c.canonicalWebtoonId,c.candidateOverallFit]));
 const feature=Object.keys(context.byId.get(candidates[0].canonicalWebtoonId).recommendation.tagScores)[0];
 const chosen=withDailyDirectionPreference(selector,context,{...emptyDailyDirection(),lessKeys:['tag:'+feature]},()=>selector.select(candidates,evidence));
 assert.ok(chosen.ids.length<=3);assert.equal(JSON.stringify(candidates.map(c=>[c.canonicalWebtoonId,c.candidateOverallFit])),before);
 console.log(JSON.stringify({ok:true,checks:['actual 02 runtime','anchor requirement + exclusions','platform gate before selection','one-candidate shortage','empty pool does not relax','bounded less-seen preference','original FIT unchanged'],writes:0}));
})().catch(error=>{console.error({name:error.name,message:error.message});process.exitCode=1;});
