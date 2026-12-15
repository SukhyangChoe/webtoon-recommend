import test from 'node:test';
import assert from 'node:assert/strict';
import { RELATIONSHIP_MAP as owner, relationshipMapNodes } from '../../src/features/match/config/relationshipMapLayout.mjs';

test('group maximum and minimum use the full radial range with equal score intervals',()=>{
  const rows=relationshipMapNodes([81,79,77,75,73,71].map(score=>({score})));
  const distances=rows.map(point=>Math.hypot(point.x-owner.x,point.y-owner.y));
  assert.ok(distances.every((value,index)=>!index||value>distances[index-1]));
  assert.ok(Math.abs(distances[0]-owner.innerRadius)<1e-8);
  assert.ok(Math.abs(distances.at(-1)-owner.outerRadius)<1e-8);
  distances.slice(1).forEach((distance,index)=>assert.ok(Math.abs(distance-distances[index]-(owner.outerRadius-owner.innerRadius)/5)<1e-8));
  for(let count=1;count<=6;count++){
    const ties=relationshipMapNodes(Array.from({length:count},()=>({score:75})));
    assert.ok(ties.every(point=>Math.abs(Math.hypot(point.x-owner.x,point.y-owner.y)-ties[0].distance)<1e-8));
  }
});

test('all score extremes fit six touch targets without collisions or owner overlap',()=>{
  for(let mask=0;mask<64;mask++){
    const rows=relationshipMapNodes(Array.from({length:6},(_,i)=>({score:mask&(1<<i)?100:60})));
    rows.forEach((point,index)=>{
      assert.ok(point.x>=30&&point.x<=owner.width-30);
      assert.ok(point.y>=30&&point.y<=owner.height-30);
      assert.ok(point.distance>=owner.innerRadius);
      rows.slice(index+1).forEach(other=>assert.ok(Math.hypot(point.x-other.x,point.y-other.y)>75));
    });
  }
  assert.deepEqual(relationshipMapNodes([]),[]);
  assert.equal(relationshipMapNodes(Array.from({length:30},()=>({score:80}))).length,6);
});

test('narrow, low, and tied score groups retain honest relative positions',()=>{
  for(const scores of [[79,78,77],[31,20,4],[100,99,98]]){
    const rows=relationshipMapNodes(scores.map(score=>({score})));
    assert.equal(rows[0].distance,owner.innerRadius);
    assert.equal(rows[2].distance,owner.outerRadius);
  }
  const tied=relationshipMapNodes([{score:80},{score:80}]);
  assert.ok(tied.every(row=>row.distance===(owner.innerRadius+owner.outerRadius)/2));
  const before=relationshipMapNodes([{score:80},{score:75},{score:70}]);
  const after=relationshipMapNodes([{score:80},{score:75}]);
  assert.equal(before[1].distance,(owner.innerRadius+owner.outerRadius)/2);
  assert.equal(after[1].distance,owner.outerRadius,'the outside boundary follows the current group');
});


test('map pages reach every participant and keep a single group distance scale', () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({ entryId: String(index), score: 100 - index * 3 }));
  const pages = Array.from({ length: 5 }, (_, index) => relationshipMapNodes(entries, index + 1));
  assert.deepEqual(pages.flat().map(point => point.entry.entryId), entries.map(entry => entry.entryId));
  assert.equal(pages[0][0].distance, owner.innerRadius);
  assert.equal(pages[4][5].distance, owner.outerRadius);
  assert.ok(pages[1][0].distance > pages[0][5].distance);
  assert.deepEqual(relationshipMapNodes(entries, 999), pages[4]);
  assert.deepEqual(relationshipMapNodes(entries, NaN), pages[0]);
  assert.deepEqual(relationshipMapNodes([{ score: NaN }, { score: null }]), []);
});
