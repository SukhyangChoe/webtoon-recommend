export const RELATIONSHIP_MAP = Object.freeze({
  width: 400, height: 440, x: 200, y: 220, innerRadius: 66, outerRadius: 168,
});

const clampScore = score => Math.max(0, Math.min(100, score));

// Keep the actual scores continuous and put only the guides on 10% boundaries.
function scoreScale(high, low, count) {
  const first = Math.floor(high / 10) * 10;
  const last = Math.floor(low / 10) * 10;
  const { innerRadius, outerRadius } = RELATIONSHIP_MAP;
  // Leave room around the owner if everyone shares the same score.
  const start = high === low && count >= 6 ? (innerRadius + outerRadius) / 2 : innerRadius;
  const span = Math.max(high - last, 10);
  const distanceFor = score => start + (high - score) / span * (outerRadius - start);
  return { first, last, distanceFor };
}

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const degree = Math.PI / 180;

export function relationshipMapGuides(nodes) {
  if (!nodes.length) return [];
  const { first, last, distanceFor } = scoreScale(
    clampScore(nodes[0].entry.score), clampScore(nodes.at(-1).entry.score), nodes.length,
  );
  const anchors = nodes.filter((node, index) => node.anchorIndex === index);
  const guides = [];
  for (let score = first; score >= last; score -= 10) {
    const radius = distanceFor(score);
    // Pick a clear spot once, so zooming never moves a label around its ring.
    let angle = -60;
    let best = -Infinity;
    for (let i = 0; i < 360; i += 3) {
      const a = (i - 60) * degree;
      const x = RELATIONSHIP_MAP.x + radius * Math.cos(a);
      const y = RELATIONSHIP_MAP.y + radius * Math.sin(a);
      const clearance = Math.min(...anchors.map(node => Math.hypot(x - node.x, y - node.y) - (node.diameter - avatarDiameter) / 2));
      const crowded = guides.some(g => Math.abs(x - RELATIONSHIP_MAP.x - g.dx) < 40
        && Math.abs(y - RELATIONSHIP_MAP.y - g.dy) < 18);
      const quality = Math.min(clearance, 56) - Math.min(i, 360 - i) * 0.04 - (crowded ? 100 : 0);
      if (quality > best) {
        best = quality;
        angle = i - 60;
      }
    }
    guides.push({ radius, score, dx: radius * Math.cos(angle * degree), dy: radius * Math.sin(angle * degree) });
  }
  return guides;
}

const avatarDiameter = 42;
const minSpacing = avatarDiameter + 8;
const farDiameter = 32;
const nearDiameter = farDiameter * 1.5;

function spacingBetween(a, b) {
  return Math.max(minSpacing, (a + b) / 2 + 8);
}

// Preserve the score radius. Prefer distinct bearings, but use any open
// part of the ring before combining people into a stack.
function freePosition(anchors, distance, preferred, diameter) {
  let fallback = null;
  for (let i = 0; i < 360; i++) {
    const angle = preferred + (i % 2 ? i + 1 : -i) * degree / 2;
    const x = RELATIONSHIP_MAP.x + Math.cos(angle) * distance;
    const y = RELATIONSHIP_MAP.y + Math.sin(angle) * distance;
    if (anchors.some(anchor => Math.hypot(x - anchor.x, y - anchor.y) < spacingBetween(anchor.diameter, diameter))) continue;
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
  if (!people.length) return [];
  const scores = people.map(entry => clampScore(entry.score));
  const { distanceFor } = scoreScale(scores[0], scores.at(-1), scores.length);
  let ringStart = 0;
  let ringEnd = 0;
  const anchors = [];
  const lowestScore = scores.at(-1);
  const scoreRange = scores[0] - lowestScore;
  return people.map((entry, index) => {
    const distance = distanceFor(scores[index]);
    const diameter = scoreRange === 0 ? avatarDiameter
      : farDiameter + (nearDiameter - farDiameter) * (scores[index] - lowestScore) / scoreRange;
    if (index === ringEnd) {
      ringStart = index;
      while (ringEnd < scores.length && scores[ringEnd] === scores[index]) ringEnd++;
    }
    // Space ties uniformly and rotate the starting point between rings.
    const capacity = Math.floor(Math.PI / Math.asin(spacingBetween(diameter, diameter) / (2 * distance)));
    const slots = Math.min(ringEnd - ringStart, capacity);
    const preferred = ringStart * goldenAngle - Math.PI / 2 + 2 * Math.PI * (index - ringStart) / slots;
    const position = freePosition(anchors, distance, preferred, diameter);
    if (position) {
      anchors.push({ ...position, index, distance, diameter, extras: 0 });
      return { entry, x: position.x, y: position.y, distance, diameter, anchorIndex: index };
    }
    // Prefer a similar score, distributing ties among equally close stacks.
    const cost = anchor => distance - anchor.distance + anchor.extras * 8;
    const anchor = anchors.reduce((best, next) => cost(next) < cost(best) ? next : best);
    anchor.extras++;
    return { entry, x: anchor.x, y: anchor.y, distance, diameter, anchorIndex: anchor.index };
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
      diameter: node.diameter * scale,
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
  return { points, scale, count };
}
