import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {emptyDailyDirection,normalizeDailyDirection,dailyPlatformKey} from '../../src/features/match/config/dailyDirection.mjs';
import {directionElementCatalog,suggestedDirectionElements,effectiveDailyDirection,directionPreferredPool,withDailyDirectionPreference,currentDailyTaste,usableDirectionReference} from '../../src/features/match/server/dailyRecommendation/directionPolicy.mjs';
import {buildDailyRequest} from '../../src/features/match/server/dailyRecommendation/requestAdapter.mjs';
import {withDailyGenrePreference} from '../../src/features/match/server/dailyRecommendation/genrePreference.mjs';
import {calculateRecommendationFit} from '../../src/features/match/engine/recommendationFitEngine.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('../../src/features/match/data/questionSeed.v0.4.json',import.meta.url),'utf8'));
const elements=directionElementCatalog({growth:'성장',relationship:'관계성'},{martial_training:'무공 수련',combat_growth:'성장'});
const work={canonicalWebtoonId:'anchor',title:'기준 작품',createdAt:'2026-12-02T00:00:00Z',platform:'네이버웹툰',affectsTaste:true,recommendation:{tagScores:{growth:3,relationship:2},contentAxisScores:{martial_training:3},typeScores:{murim:{murim_training:3}}}};
const input=()=>({profileId:'p',snapshotId:'s',completedAt:'2026-12-01T00:00:00Z',questionSetVersion:seed.questionSetVersion,answers:{genre:{murim:'high'},appeal:['appeal_growth_training']},recommendations:[work]});
const context={rows:[work],byId:new Map([['anchor',work]])};
test('only current reference IDs and known elements survive, and today-only directions expire at KST midnight',()=>{
 const value={anchorIds:['deleted','anchor','anchor'],platformKeys:['naverWebtoon','unknown'],lessKeys:['tag:growth','art:color'],onlyPlatforms:true,remember:false,expiresAt:'2026-12-07T15:00:00Z'};
 const options={referenceIds:['anchor'],allowedLessKeys:elements.map(item=>item.key),now:'2026-12-07T14:59:59Z'};
 assert.deepEqual(normalizeDailyDirection(value,options),{anchorIds:['anchor'],platformKeys:['naverWebtoon'],lessKeys:['tag:growth'],onlyPlatforms:true,remember:false});
 assert.deepEqual(normalizeDailyDirection(value,{...options,now:'2026-12-07T15:00:00Z'}),emptyDailyDirection());
 assert.deepEqual(normalizeDailyDirection({...value,expiresAt:'invalid'},options),emptyDailyDirection());
 const effective=effectiveDailyDirection({...input(),recommendations:[],directionSettings:value},elements,options.now);
 assert.deepEqual(effective.anchorIds,[]);assert.equal(effective.onlyPlatforms,true,'removing anchors keeps independent platform settings');
 assert.equal(normalizeDailyDirection({...value,platformKeys:[]},options).onlyPlatforms,false);
 assert.equal(dailyPlatformKey('레진코믹스'),'lezhin');assert.equal(dailyPlatformKey('네이버시리즈'),'naverSeries');assert.equal(dailyPlatformKey('unknown'),null);
});
test('less-seen suggestions follow each person, deduplicate labels, retain saved choices and exclude art',()=>{
 const one=suggestedDirectionElements({tagScores:{growth:3},contentAxisScores:{combat_growth:2},artStyleScores:{realistic:3}},elements);
 const two=suggestedDirectionElements({tagScores:{relationship:3}},elements,['content:martial_training']);
 assert.deepEqual(one,['tag:growth']);assert.deepEqual(two,['tag:relationship','content:martial_training']);
 assert.deepEqual(suggestedDirectionElements({},elements),[]);
});
test('direction ranking adjustments preserve original FIT and upstream hard/soft tiers; engine exports restore on failure',()=>{
 const candidate={canonicalWebtoonId:'anchor',candidateOverallFit:.7,axisFilter:{hardAllowed:false,softTier:2,softActive:true,selectionScore:.65}};
 const before=structuredClone(candidate),direction={...emptyDailyDirection(),platformKeys:['naverWebtoon'],lessKeys:['tag:growth']};
 const pool=directionPreferredPool([candidate],[],context,direction);
 assert.equal(pool.candidates[0].candidateOverallFit,.7);assert.equal(pool.candidates[0].axisFilter.hardAllowed,false);assert.equal(pool.candidates[0].axisFilter.softTier,2);
 assert.ok(Math.abs(pool.candidates[0].axisFilter.selectionScore-.55)<1e-9);assert.deepEqual(candidate,before);
 assert.equal(directionPreferredPool([candidate],[],context,emptyDailyDirection()).candidates[0],candidate);
 const select=()=>{},selector={select};
 assert.throws(()=>withDailyDirectionPreference(selector,context,direction,()=>{assert.notEqual(selector.select,select);throw Error('failure');}),/failure/);assert.equal(selector.select,select);
});
test('selected references enter a real bounded requirement without changing global taste or FIT; deleted or vectorless references cannot enter it',()=>{
 const baseline=input(),directed={...input(),direction:{...emptyDailyDirection(),anchorIds:['anchor']}};
 const before=structuredClone(directed),normal=buildDailyRequest(baseline,seed,context),custom=buildDailyRequest(directed,seed,context);
 assert.deepEqual(currentDailyTaste(baseline,seed),currentDailyTaste(directed,seed));
 assert.deepEqual(directed,before);
 const anchor=custom.request.currentIntent.requirements.find(item=>item.id==='webtoonfit_direction_anchors');assert.ok(anchor?.serviceAnchorVectors.length===1);
 assert.equal(normal.request.currentIntent.requirements.some(item=>item.id==='webtoonfit_direction_anchors'),false);
 const originalEvaluate=(_row,request)=>({scale:1,requirements:request.currentIntent.requirements.map(item=>({canonicalKey:item.canonicalKey,importance:1,support:0,mass:0,status:'unknown'}))}),engine={evaluate:originalEvaluate};
 withDailyGenrePreference(engine,seed,()=>{
  const result=engine.evaluate(work,custom.request),item=result.requirements.find(item=>item.canonicalKey==='webtoonfit_direction_anchors');
  assert.equal(item.support,calculateRecommendationFit(anchor.serviceAnchorVectors[0],work.recommendation,seed).score);assert.equal(item.evidence[0].source,'webtoonfit-direction-anchors');
 });
 assert.equal(engine.evaluate,originalEvaluate);
 assert.equal(buildDailyRequest({...directed,recommendations:[]},seed,context).request.currentIntent.requirements.some(item=>item.id==='webtoonfit_direction_anchors'),false);
 assert.equal(usableDirectionReference({},seed),false);
});
