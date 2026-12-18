import test from 'node:test';
import assert from 'node:assert/strict';
import { RELATIONSHIP_MAP as owner, relationshipMapNodes, initialMapZoom, projectRelationshipMap, relationshipMapGuides } from '../../src/features/match/config/relationshipMapLayout.mjs';

test('guide labels follow the participant score range, including ties', () => {
  const nodes = relationshipMapNodes([90, 80, 70, 60].map(score => ({ score })));
  const guides = relationshipMapGuides(nodes);
  assert.deepEqual(guides.map(g => g.score), [90, 80, 70, 60]);
  guides.forEach(({ dx, dy, radius }, i) => {
    assert.ok(Math.abs(Math.hypot(dx, dy) - radius) < 1e-8);
    assert.ok(Math.abs(radius - nodes[i].distance) < 1e-8);
  });
  assert.deepEqual(relationshipMapGuides([]), []);
  const tied = relationshipMapNodes([{ score: 73 }, { score: 73 }]);
  assert.deepEqual(relationshipMapGuides(tied).map(g => g.score), [70]);
});

test('zoom grows faces continuously while keeping visible faces and guides aligned', () => {
  const nodes = relationshipMapNodes([90, 80, 70, 60].map(score => ({ score })));
  const guides = relationshipMapGuides(nodes);
  let previous = 0;
  for (let zoom = 0; zoom <= 100; zoom++) {
    const { points, scale } = projectRelationshipMap(nodes, zoom);
    const { diameter } = points[0];
    assert.ok(diameter > previous);
    if (zoom) assert.ok(diameter - previous < 1.1);
    previous = diameter;
    points.forEach(({ x, y, diameter, members }, i) => {
      if (!members.length) return;
      const distance = Math.hypot(x - owner.x, y - owner.y);
      assert.ok(Math.abs(distance - guides[i].radius * scale) < 1e-8);
      assert.ok(distance + diameter * 0.66 <= owner.width / 2);
    });
  }
  assert.ok(previous > 97 && previous < 99);
});

test('group maximum and minimum use the full radial range with equal score intervals',()=>{
  const rows=relationshipMapNodes([80,78,76,74,72,70].map(score=>({score})));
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
  assert.equal(relationshipMapNodes(Array.from({length:30},()=>({score:80}))).length,30);
});

test('narrow, low, and tied score groups retain honest relative positions',()=>{
  for(const scores of [[79,78,77],[31,20,4],[100,99,98]]){
    const rows=relationshipMapNodes(scores.map(score=>({score})));
    assert.equal(rows[0].distance,owner.innerRadius);
    assert.ok(rows[2].distance > rows[1].distance && rows[2].distance <= owner.outerRadius);
  }
  const tied=relationshipMapNodes([{score:80},{score:80}]);
  assert.ok(tied.every(row=>row.distance===owner.innerRadius));
  const before=relationshipMapNodes([{score:80},{score:75},{score:70}]);
  const after=relationshipMapNodes([{score:80},{score:75}]);
  assert.equal(before[1].distance,(owner.innerRadius+owner.outerRadius)/2);
  assert.equal(after[1].distance,before[1].distance,'the same decade keeps its scale');
});


test('zoom groups crowded neighbors without losing or repeating participants', () => {
  const entries=Array.from({length:30},(_,index)=>({entryId:String(index),score:100-index*3}));
  const nodes=relationshipMapNodes(entries);
  const overview=projectRelationshipMap(nodes,0);
  assert.equal(overview.count,30);
  assert.deepEqual(overview.points.flatMap(p=>p.members).sort((a,b)=>b.score-a.score),entries);
  assert.ok(overview.points.some(p=>p.members.length>1));
  assert.equal(projectRelationshipMap(nodes,initialMapZoom(nodes)).count,6);
  let previous=30;
  for(let zoom=0;zoom<=100;zoom++){
    const {points,count}=projectRelationshipMap(nodes,zoom);
    assert.equal(points.length,30);
    assert.ok(count<=previous);
    assert.equal(points.flatMap(p=>p.members).length,count);
    previous=count;
  }
  assert.equal(previous,1);
  const ties=relationshipMapNodes(entries.map(e=>({...e,score:80})));
  assert.equal(projectRelationshipMap(ties,100).count,30);
  assert.deepEqual(relationshipMapNodes([{score:NaN},{score:null}]),[]);
});

test('slow zoom-out keeps visible people on the same bearing and in the same stack', () => {
  const nodes = relationshipMapNodes(Array.from({ length: 30 }, (_, i) => ({
    entryId: String(i), score: 100 - i * 3,
  })));
  let previous = new Map();
  for (let zoom = 100; zoom >= 0; zoom--) {
    const current = new Map();
    for (const point of projectRelationshipMap(nodes, zoom).points) {
      for (const member of point.members) current.set(member.entryId, point);
    }
    for (const [id, before] of previous) {
      const after = current.get(id);
      assert.equal(after?.entry.entryId, before.entry.entryId);
      const dx = before.x - owner.x, dy = before.y - owner.y;
      const x = after.x - owner.x, y = after.y - owner.y;
      assert.ok(Math.abs(dx * y - dy * x) < 1e-6);
      assert.ok(Math.hypot(x, y) <= Math.hypot(dx, dy) + 1e-6);
      assert.ok(Math.hypot(x - dx, y - dy) < 2.1);
    }
    previous = current;
  }
  assert.equal(previous.size, nodes.length);
  const visible = [...new Set(previous.values())];
  assert.ok(visible.length >= 20);
  for (const [i, point] of visible.entries()) {
    for (const other of visible.slice(i + 1)) {
      assert.ok(Math.hypot(point.x - other.x, point.y - other.y) >= 50 - 1e-6);
    }
  }
});

test('tied scores spread evenly around the same ring without premature stacking', () => {
  const nodes = relationshipMapNodes(Array.from({ length: 14 }, (_, i) => ({
    entryId: String(i), score: 80,
  })));
  const { points } = projectRelationshipMap(nodes, 0);
  assert.ok(points.every(point => point.diameter === 42));
  for (const [i, point] of points.entries()) {
    assert.equal(point.members.length, 1);
    const next = points[(i + 1) % points.length];
    const radius = Math.hypot(point.x - owner.x, point.y - owner.y);
    assert.ok(Math.abs(radius - nodes[0].distance) < 1e-6);
    const expectedGap = 2 * radius * Math.sin(Math.PI / points.length);
    assert.ok(Math.abs(Math.hypot(point.x - next.x, point.y - next.y) - expectedGap) < 1e-6);
  }
});

test('guides step down by ten from the best score without rounding participants', () => {
  const nodes = relationshipMapNodes([87, 80, 70, 60, 52].map(score => ({ score })));
  const guides = relationshipMapGuides(nodes);
  assert.deepEqual(guides.map(g => g.score), [80, 70, 60, 50]);
  assert.equal(nodes[0].distance, owner.innerRadius);
  assert.ok(nodes[0].distance < guides[0].radius);
  assert.ok(nodes.at(-1).distance < guides.at(-1).radius);
  for (const [i, node] of nodes.slice(1, 4).entries()) {
    assert.equal(node.distance, guides[i].radius);
  }
  assert.deepEqual(nodes.map(node => node.entry.score), [87, 80, 70, 60, 52]);
});

test('face diameters follow the score range and keep their proportions while zooming', () => {
  const nodes = relationshipMapNodes([72, 82, 62, 72].map((score, id) => ({ id, score })));
  assert.deepEqual(nodes.map(node => node.diameter), [48, 40, 40, 32]);
  assert.deepEqual(relationshipMapNodes([{score: 70}, {score: 70}]).map(n => n.diameter), [42, 42]);
  for (const zoom of [0, 25, 50, 75, 100]) {
    const { points, scale } = projectRelationshipMap(nodes, zoom);
    points.forEach((point, i) => assert.equal(point.diameter, nodes[i].diameter * scale));
  }
});
