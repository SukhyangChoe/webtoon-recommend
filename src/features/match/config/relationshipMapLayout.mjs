export const RELATIONSHIP_MAP = Object.freeze({
  width: 400, height: 440, x: 200, y: 220, innerRadius: 76, outerRadius: 168,
});
export const RELATIONSHIP_MAP_RINGS = Object.freeze(Array.from({ length: 4 }, (_, index) =>
  RELATIONSHIP_MAP.innerRadius + (RELATIONSHIP_MAP.outerRadius - RELATIONSHIP_MAP.innerRadius) * index / 3));

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const degree = Math.PI / 180;

export function relationshipMapGuides(nodes) {
  if (!nodes.length) return [];
  const high = nodes[0].entry.score;
  const low = nodes[nodes.length - 1].entry.score;
  const anchors = nodes.filter((node, index) => node.anchorIndex === index);
  const radii = high === low ? [nodes[0].distance] : RELATIONSHIP_MAP_RINGS;
  return radii.map((radius, index) => {
    const score = high - (high - low) * index / 3;
    // Pick a clear spot once, so zooming never moves a label around its ring.
    let angle = -60;
    let best = -Infinity;
    for (let i = 0; i < 360; i += 3) {
      const a = (i - 60) * degree;
      const x = RELATIONSHIP_MAP.x + radius * Math.cos(a);
      const y = RELATIONSHIP_MAP.y + radius * Math.sin(a);
      const clearance = Math.min(...anchors.map(node => Math.hypot(x - node.x, y - node.y)));
      const quality = Math.min(clearance, 56) - Math.min(i, 360 - i) * 0.04;
      if (quality > best) {
        best = quality;
        angle = i - 60;
      }
    }
    return { radius, score, dx: radius * Math.cos(angle * degree), dy: radius * Math.sin(angle * degree) };
  });
}

const avatarDiameter = 42;
const minSpacing = avatarDiameter + 8;

// Preserve the score radius. Prefer distinct bearings, but use any open
// part of the ring before combining people into a stack.
function freePosition(anchors, distance, preferred) {
  let fallback = null;
  for (let i = 0; i < 360; i++) {
    const angle = preferred + (i % 2 ? i + 1 : -i) * degree / 2;
    const x = RELATIONSHIP_MAP.x + Math.cos(angle) * distance;
    const y = RELATIONSHIP_MAP.y + Math.sin(angle) * distance;
    if (anchors.some(anchor => Math.hypot(x - anchor.x, y - anchor.y) < minSpacing)) continue;
    if (anchors.every(anchor => Math.cos(angle - anchor.angle) <= Math.cos(10 * degree))) {
      return { x, y, angle };
    }
    fallback ??= { x, y, angle };
  }
  return fallback;
}

/** Place the whole map once. Zoom must never change a person's group or bearing. */
export function relationshipMapNodes(entries) {
  const people = entries.filter(entry => Number.isFinite(entry.score)).sort((a,b) => b.score - a.score);
  const scores = people.map(entry => Math.max(0, Math.min(100, entry.score)));
  const minimum = Math.min(...scores), maximum = Math.max(...scores);
  let ringStart = 0;
  let ringEnd = 0;
  const anchors = [];
  return people.map((entry, index) => {
    const progress = maximum > minimum ? (maximum - scores[index]) / (maximum - minimum) : .5;
    const distance = RELATIONSHIP_MAP.innerRadius + progress * (RELATIONSHIP_MAP.outerRadius - RELATIONSHIP_MAP.innerRadius);
    if (index === ringEnd) {
      ringStart = index;
      while (ringEnd < scores.length && scores[ringEnd] === scores[index]) ringEnd++;
    }
    // Space ties uniformly and rotate the starting point between rings.
    const capacity = Math.floor(Math.PI / Math.asin(minSpacing / (2 * distance)));
    const slots = Math.min(ringEnd - ringStart, capacity);
    const preferred = ringStart * goldenAngle - Math.PI / 2 + 2 * Math.PI * (index - ringStart) / slots;
    const position = freePosition(anchors, distance, preferred);
    if (position) {
      anchors.push({ ...position, index, distance, extras: 0 });
      return { entry, x: position.x, y: position.y, distance, anchorIndex: index };
    }
    // Prefer a similar score, distributing ties among equally close stacks.
    const cost = anchor => distance - anchor.distance + anchor.extras * 8;
    const anchor = anchors.reduce((best, next) => cost(next) < cost(best) ? next : best);
    anchor.extras++;
    return { entry, x: anchor.x, y: anchor.y, distance, anchorIndex: anchor.index };
  });
}

export function initialMapZoom(nodes) {
  if (nodes.length <= 6 || nodes[0].distance === nodes.at(-1).distance) return 0;
  const edge = (nodes[5].distance + nodes[6].distance) / 2;
  return Math.floor(100 * (RELATIONSHIP_MAP.outerRadius - edge) /
    (RELATIONSHIP_MAP.outerRadius - nodes[0].distance));
}

/** Reveal members at the edge without regrouping people who are already visible. */
export function projectRelationshipMap(nodes, zoom) {
  const { x, y, outerRadius } = RELATIONSHIP_MAP;
  const radius = outerRadius - (outerRadius - (nodes[0]?.distance ?? outerRadius)) * zoom / 100;
  // Keep room for the avatars at the edge, including the spread of a stack.
  const scale = (outerRadius + 32) / (radius + 32);
  const points = nodes.map(node => {
    const factor = scale * Math.min(1, radius / node.distance);
    return {
      entry: node.entry,
      x: x + (node.x - x) * factor,
      y: y + (node.y - y) * factor,
      members: [],
    };
  });
  let count = 0;
  for (const node of nodes) {
    if (node.distance > radius + 1e-6) continue;
    points[node.anchorIndex].members.push(node.entry);
    count++;
  }
  return { points, scale, count, diameter: avatarDiameter * scale };
}
