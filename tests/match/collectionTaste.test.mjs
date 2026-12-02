import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { collectionWorkWeight, collectionTasteWeight } from '../../src/features/match/config/collectionTastePolicy.mjs';
import { applyCollectionTaste } from '../../src/features/match/engine/recommendationTasteEngine.mjs';
import { MATCH_TASTE_VECTOR_VERSION } from '../../src/features/match/engine/tasteVectorEngine.mjs';
import { buildDailyRequest } from '../../src/features/match/server/dailyRecommendation/requestAdapter.mjs';
import { dailySelectionKey } from '../../src/features/match/server/dailyRecommendation/runtime02.mjs';
const seed=JSON.parse(fs.readFileSync(new URL('../../src/features/match/data/questionSeed.v0.4.json',import.meta.url),'utf8'));
const base=()=>({positiveTasteScores:{},tasteVector:{vectorVersion:MATCH_TASTE_VECTOR_VERSION,genreScores:{fantasy:3},typeScores:{},tagScores:{original:3},contentAxisScores:{},artStyleScores:{soft:3},avoidanceTagScores:{progression_fatigue:3}}});
const work=(id,rating,tag='growth',extra={})=>({canonicalWebtoonId:id,title:id,platform:'platform',rating,recommended:false,recommendation:{tagScores:{[tag]:3}},...extra});
test('approved half-star weights, recommendation override, and smooth confidence have no fixed test floor',()=>{
 for(const [rating,expected] of [[null,0],[.5,0],[2.5,0],[3,.2],[3.5,.4],[4,.6],[4.5,.8],[5,1]]){
  assert.equal(collectionWorkWeight({rating}),expected);
  assert.equal(collectionWorkWeight({rating,recommended:true}),1);
 }
 assert.equal(collectionWorkWeight({rating:5,affectsTaste:false}),0);
 assert.equal(collectionTasteWeight(0),0);assert.equal(collectionTasteWeight(1),.2);
 assert.equal(collectionTasteWeight(10),10/14);assert.ok(collectionTasteWeight(100)>.96);
});
test('weighted averages use each canonical work once, ignore unrated/disliked works, and leave source data untouched',()=>{
 const input=base(),before=structuredClone(input);
 const records=[work('weak',3,'a'),work('strong',5,'b'),work('low',1,'bad'),work('unrated',null,'unknown')];
 const actual=applyCollectionTaste(input,records,seed);
 assert.equal(actual.tasteVector.tagScores.a,.115385);
 assert.equal(actual.tasteVector.tagScores.b,.576923);
 assert.equal(actual.tasteVector.tagScores.original,2.307692);
 assert.equal(actual.tasteVector.tagScores.bad,undefined);
 assert.equal(actual.tasteVector.tagScores.unknown,undefined);
 assert.equal(actual.recommendationInfluence.workCount,2);
 assert.deepEqual(applyCollectionTaste(input,[...records,records[1]],seed),actual);
 assert.deepEqual(input,before);
});
test('a low-rated recommendation equals five stars; removing its recommendation restores its negative status',()=>{
 const low=work('low',1,'growth',{recommended:true});
 assert.deepEqual(applyCollectionTaste(base(),[low],seed),applyCollectionTaste(base(),[work('low',5)],seed));
 const removed=applyCollectionTaste(base(),[{...low,recommended:false}],seed);
 assert.deepEqual(removed.tasteVector,base().tasteVector);
 assert.equal(removed.recommendationInfluence.workCount,0);
});
test('missing axes keep test evidence and do not dilute the averages of works with actual axis data',()=>{
 const works=Array.from({length:20},(_,i)=>work('tag-'+i,5));
 const input=base();const noArt=applyCollectionTaste(input,works,seed);
 assert.deepEqual(noArt.tasteVector.artStyleScores,input.tasteVector.artStyleScores);
 const actual=applyCollectionTaste(input,[...works,{...work('art',5),recommendation:{artStyleScores:{detailed:3}}}],seed);
 assert.deepEqual(actual.tasteVector.artStyleScores,{soft:2.4,detailed:.6});
 assert.deepEqual(actual.tasteVector.avoidanceTagScores,input.tasteVector.avoidanceTagScores);
 assert.equal(applyCollectionTaste(input,[work('missing',5,'x',{recommendation:{}})],seed).recommendationInfluence.workCount,0);
});
test('daily input uses the identical weighted profile, excludes all collection works, and has no unweighted reference double counting',()=>{
 const collection=[work('one',3),work('two',5),work('low',1)];
 const input={snapshotId:'s',profileId:'p',completedAt:'2026-11-29T00:00:00Z',questionSetVersion:seed.questionSetVersion,
  answers:{avoidance:['avoid_repetition']},snapshotData:base(),collection,recommendations:[]};
 const context={rows:collection,byId:new Map(collection.map(item=>[item.canonicalWebtoonId,item]))};
 const {request,audit}=buildDailyRequest(input,seed,context);
 assert.deepEqual(audit.genrePreference,applyCollectionTaste(base(),collection,seed).tasteVector.genreScores);
 assert.deepEqual(request.currentIntent.requirements.find(item=>item.id==='webtoonfit_current_taste').serviceTasteVector,applyCollectionTaste(base(),collection,seed).tasteVector);
 assert.deepEqual(request.knownExcludedWorkIds,['one','two','low']);
 assert.deepEqual(request.referenceWorkIds,[]);assert.deepEqual(request.reactionEvents,[]);
 assert.equal(request.currentIntent.requirements.length,2,'original quiz is blended once, not imposed again at full strength');
 const now=new Date('2026-11-29T12:00:00Z'),key=dailySelectionKey(input,seed,now);
 assert.notEqual(key,dailySelectionKey({...input,collection:collection.map(item=>item.canonicalWebtoonId==='one'?{...item,rating:5}:item)},seed,now));
});
