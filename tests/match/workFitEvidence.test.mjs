import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateRecommendationFit, recommendationFitEvidence } from '../../src/features/match/engine/recommendationFitEngine.mjs';
import { workFitAxisBand } from '../../src/features/match/config/workDetailPresentation.mjs';
const seed = JSON.parse(readFileSync(new URL('../../src/features/match/data/questionSeed.v0.4.json', import.meta.url)));
const labels = { tagScores: { growth: '성장', humor_comedy: '유쾌함' }, typeScores: { 'murim.murim_growth_training': '초식 수련자' } };

test('evidence compares relative proportions, including different weights of shared elements', () => {
  const reader = { tagScores: { growth: 3, humor_comedy: 1 } };
  const work = { tagScores: { growth: 1, humor_comedy: 3 } };
  const before = structuredClone({reader,work});
  const evidence = recommendationFitEvidence(reader, work, seed, labels).tagScores;
  assert.deepEqual(evidence.shared, ['성장','유쾌함']);
  assert.deepEqual(evidence.readerEmphasis, ['성장']);
  assert.deepEqual(evidence.workEmphasis, ['유쾌함']);
  assert.ok(Math.abs(evidence.components.primary.value-.6)<1e-12);
  assert.equal(evidence.components.primary.weight,.7);
  assert.equal(evidence.components.overlap.value,.5);
  assert.equal(evidence.components.overlap.weight,.3);
  assert.equal(calculateRecommendationFit(reader,work,seed).comparableAxes[0].similarity,.57,'the pre-existing formula is unchanged');
  assert.deepEqual(evidence.readerOnly,[]);assert.deepEqual(evidence.workOnly,[],'different weights do not turn shared features into exclusive sets');
  assert.deepEqual(evidence.comparisons,[
    {label:'성장',readerShare:.75,workShare:.25},
    {label:'유쾌함',readerShare:.25,workShare:.75},
  ]);
  assert.deepEqual(evidence.readerProfile.map(row=>row.label),['성장','유쾌함']);
  assert.deepEqual(evidence.workProfile.map(row=>row.label),['유쾌함','성장']);
  assert.ok(calculateRecommendationFit(reader,work,seed).comparableAxes[0].similarity < 1);
  assert.deepEqual({reader,work}, before);
  const scaled = recommendationFitEvidence({tagScores:{growth:6,humor_comedy:2}},work,seed,labels).tagScores;
  assert.deepEqual(scaled,evidence,'evidence follows the same scale invariant comparison as FIT');
});

test('canonical type buckets match exactly as the score engine does', () => {
  const reader = { typeScores: { murim: { murim_growth_training: 3 } } };
  const work = { typeScores: { fantasy: { murim_growth_training: 2 } } };
  assert.equal(calculateRecommendationFit(reader,work,seed).comparableAxes[0].similarity,1);
  assert.deepEqual(recommendationFitEvidence(reader,work,seed,labels).typeScores.shared,['초식 수련자']);
});

test('disjoint, missing, zero and invalid axes retain distinct meanings; unknown keys never leak', () => {
  const evidence = recommendationFitEvidence({tagScores:{growth:3},contentAxisScores:{survival:0}}, {tagScores:{humor_comedy:3},contentAxisScores:{survival:2}}, seed, labels);
  assert.equal(evidence.tagScores.comparable,true);
  assert.equal(evidence.tagScores.hasShared,false);
  assert.equal(evidence.tagScores.components.primary.value,0);
  assert.equal(evidence.tagScores.components.overlap.value,0);
  assert.deepEqual(evidence.tagScores.matchingElements,[]);
  assert.deepEqual(evidence.tagScores.shared,[]);
  assert.deepEqual(evidence.tagScores.readerOnly,['성장']);assert.deepEqual(evidence.tagScores.workOnly,['유쾌함']);
  assert.equal(evidence.contentAxisScores.comparable,false);
  assert.equal(evidence.contentAxisScores.components,null);
  assert.deepEqual(evidence.contentAxisScores.comparisons,[]);
  const unknown = recommendationFitEvidence({tagScores:{private_key:1}},{tagScores:{private_key:2}},seed,labels);
  assert.equal(unknown.tagScores.hasShared,true);
  assert.deepEqual(unknown.tagScores.shared,[]);
  assert.ok(!JSON.stringify(unknown).includes('private_key'));
  assert.equal(unknown.tagScores.components.primary.value,1,'unlabeled elements still count in the real calculation');
  assert.deepEqual(unknown.tagScores.matchingElements,[]);
  assert.equal(recommendationFitEvidence({tagScores:{growth:NaN}},{tagScores:{growth:2}},seed,labels).tagScores.comparable,false);
});

test('one strongly aligned common element can score higher than two weak common elements', () => {
  const reader={tagScores:{a:3,b:.5,c:.5}};
  const low={tagScores:{a:.2,b:.2,d:3}},high={tagScores:{a:3,e:.5,f:.5}};
  const names={tagScores:{a:'가',b:'나',c:'다',d:'라',e:'마',f:'바'}};
  const lo=recommendationFitEvidence(reader,low,seed,names).tagScores;
  const hi=recommendationFitEvidence(reader,high,seed,names).tagScores;
  assert.equal(lo.matchingElements.length,2);assert.equal(hi.matchingElements.length,1);
  assert.ok(hi.components.primary.value>lo.components.primary.value);
  assert.ok(hi.components.overlap.value>lo.components.overlap.value);
  for (const [work,evidence] of [[low,lo],[high,hi]]) {
    const recombined=Number((evidence.components.primary.value*.7+evidence.components.overlap.value*.3).toFixed(6));
    assert.equal(recombined,calculateRecommendationFit(reader,work,seed).comparableAxes[0].similarity);
    assert.ok(Math.abs(evidence.matchingElements.reduce((sum,item)=>sum+item.primaryContribution,0)-evidence.components.primary.value)<.000002);
  }
  assert.ok(calculateRecommendationFit(reader,high,seed).score>calculateRecommendationFit(reader,low,seed).score);
});

test('expanded details rank actual shared contributions, not top-three memberships', () => {
  const result=recommendationFitEvidence({tagScores:{a:3,b:1,c:2}}, {tagScores:{a:3,b:2,d:3}},seed,{tagScores:{a:'핵심 공통',b:'작은 공통',c:'내 쪽만',d:'작품 쪽만'}}).tagScores;
  assert.deepEqual(result.matchingElements.map(item=>item.label),['핵심 공통','작은 공통']);
  assert.ok(result.matchingElements[0].primaryContribution>result.matchingElements[1].primaryContribution);
  assert.ok(!result.matchingElements.some(item=>['내 쪽만','작품 쪽만'].includes(item.label)));
});

test('chart uses full axis totals before selecting eight representative rows and hides raw feature keys', () => {
  const scores = Object.fromEntries(Array.from({length:10},(_,i)=>[`feature_${i}`,1]));
  const visibleLabels = Object.fromEntries(Object.keys(scores).map((key,i)=>[key,`요소 ${i}`]));
  const result = recommendationFitEvidence({tagScores:scores},{tagScores:scores},seed,{tagScores:visibleLabels}).tagScores;
  assert.equal(result.comparisons.length,8);
  assert.ok(result.comparisons.every(row=>row.readerShare===.1&&row.workShare===.1),'hidden rows never inflate displayed shares');
  assert.ok(!JSON.stringify(result).includes('feature_'));
  const grouped = recommendationFitEvidence({tagScores:{a:1,b:1}},{tagScores:{a:2,b:1}},seed,{tagScores:{a:'같은 이름',b:'같은 이름'}}).tagScores;
  assert.deepEqual(grouped.comparisons,[{label:'같은 이름',readerShare:1,workShare:1}]);
});

test('gauge colors share the guide boundaries without treating missing scores as zero', () => {
  for (const [score,expected] of [[0,'explore'],[49,'explore'],[50,'partial'],[69,'partial'],[70,'good'],[89,'good'],[90,'excellent'],[100,'excellent'],[null,'unavailable'],[undefined,'unavailable'],[NaN,'unavailable'],[-1,'unavailable'],[101,'unavailable']]) assert.equal(workFitAxisBand(score),expected);
});

test('each priority list is selected from the complete axis before the joint eight-row cutoff', () => {
  const reader = {tagScores:{reader_main:3,...Object.fromEntries(Array.from({length:20},(_,i)=>[`tail_${i}`,.01]))}};
  const work = {tagScores:Object.fromEntries(Array.from({length:8},(_,i)=>[`work_${i}`,1]))};
  const names = Object.fromEntries([...Object.keys(reader.tagScores),...Object.keys(work.tagScores)].map(key=>[key,`이름 ${key}`]));
  const result = recommendationFitEvidence(reader,work,seed,{tagScores:names}).tagScores;
  assert.equal(result.readerProfile.length,3);assert.equal(result.workProfile.length,3);
  assert.equal(result.readerProfile[0].label,'이름 reader_main');
  assert.ok(result.readerProfile[1].label.startsWith('이름 tail_'));
  assert.ok(!result.comparisons.some(row=>row.label===result.readerProfile[1].label),'a smaller reader priority is not lost to the larger work-side values');
  assert.ok(result.workProfile.every(row=>row.workShare===.125));
});
