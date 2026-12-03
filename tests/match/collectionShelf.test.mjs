import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionShelfFrames, collectionShelfReleaseTarget, collectionShelfSpring } from '../../src/features/match/config/collectionShelf.mjs';

test('fan graduates from the largest center to medium neighbours and smaller outer covers',()=>{
  const frames=collectionShelfFrames(15,7,210,52);
  assert.equal(frames[7].scale,1);
  assert.equal(frames[7].opacity,1);
  assert.ok(frames[6].opacity<1&&frames[6].opacity>frames[5].opacity,'side covers fade gradually away from the focused work');
  assert.ok(frames[6].scale<1&&frames[6].scale>frames[5].scale);
  assert.ok(frames[8].scale<1&&frames[8].scale>frames[9].scale);
  assert.ok(frames[9].scale>frames[5].scale,'outer right cover remains legible');
  assert.ok(frames[9].rotation<=16,'right entry angle stays shallow');
});
test('cards remain overlapped while focus moves continuously between them',()=>{
  for(let position=6;position<=8;position+=.05){
    const frames=collectionShelfFrames(15,position,210,52);
    const next=collectionShelfFrames(15,position+.001,210,52);
    for(let i=5;i<10;i++){
      assert.ok(Math.abs(frames[i].x-next[i].x)<1,'no sudden position jump');
      assert.ok(Math.abs(frames[i].scale-next[i].scale)<.002,'no sudden size jump');
    }
    const i=Math.floor(position);
    const distance=(i+1)*52+frames[i+1].x-(i*52+frames[i].x);
    assert.ok(distance<210*(frames[i].scale+frames[i+1].scale)/2,'adjacent covers overlap');
  }
});
test('empty and single-work shelves have stable geometry',()=>{
  assert.deepEqual(collectionShelfFrames(0,0,210,52),[]);
  const [frame]=collectionShelfFrames(1,0,210,52);
  assert.equal(frame.scale,1);assert.equal(Math.abs(frame.x),0);assert.equal(frame.rotation,0);
});


test('release keeps fractional positions and velocity before slowing continuously into the nearest card',()=>{
  assert.equal(collectionShelfReleaseTarget(5.4*52,0,52),5*52);
  assert.equal(collectionShelfReleaseTarget(5.6*52,0,52),6*52);
  assert.equal(collectionShelfReleaseTarget(5.4*52,.4,52),6*52);
  const start=280,target=312,velocity=.12;
  assert.equal(collectionShelfSpring(start,target,velocity,0).position,start);
  assert.ok(Math.abs((collectionShelfSpring(start,target,velocity,.01).position-start)/.01-velocity)<.001);
  const frames=Array.from({length:41},(_,i)=>collectionShelfSpring(start,target,velocity,i*16));
  assert.ok(frames.slice(1,10).every(f=>f.position>start&&f.position<target),'settling has intermediate positions instead of a snap');
  assert.ok(frames.every((f,i)=>!i||Math.abs(f.position-frames[i-1].position)<8));
  assert.ok(frames.at(-1).done);assert.ok(Math.abs(frames.at(-1).position-target)<.1);
});
