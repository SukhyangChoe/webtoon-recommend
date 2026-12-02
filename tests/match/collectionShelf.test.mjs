import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionShelfFrames } from '../../src/features/match/config/collectionShelf.mjs';

test('fan graduates from the largest center to medium neighbours and smaller outer covers',()=>{
  const frames=collectionShelfFrames(15,7,210,52);
  assert.equal(frames[7].scale,1);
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
