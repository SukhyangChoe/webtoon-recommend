export const RELATIONSHIP_MAP = Object.freeze({
  width: 400, height: 440, x: 200, y: 220, innerRadius: 76, outerRadius: 180,
});
export const RELATIONSHIP_MAP_RINGS = Object.freeze(Array.from({ length: 4 }, (_, index) =>
  RELATIONSHIP_MAP.innerRadius + (RELATIONSHIP_MAP.outerRadius - RELATIONSHIP_MAP.innerRadius) * index / 3));

/** A person's direction and relative distance stay fixed across all zoom levels. */
export function relationshipMapNodes(entries) {
  const people = entries.filter(entry => Number.isFinite(entry.score)).sort((a,b) => b.score - a.score);
  const scores = people.map(entry => Math.max(0, Math.min(100, entry.score)));
  const minimum = Math.min(...scores), maximum = Math.max(...scores);
  const angles = people.length === 1 ? [-90] : people.length === 2 ? [-145, -35]
    : people.length === 3 ? [-90, 30, 150]
      : people.length === 4 ? [-135, -45, 45, 135]
        : people.length === 5 ? [-90, -18, 54, 126, 198]
          : [-90, -30, 210, 30, 150, 90];
  return people.map((entry, index) => {
    const score = Math.max(0, Math.min(100, entry.score));
    const progress = maximum > minimum ? (maximum - score) / (maximum - minimum) : .5;
    const distance = RELATIONSHIP_MAP.innerRadius + progress * (RELATIONSHIP_MAP.outerRadius - RELATIONSHIP_MAP.innerRadius);
    const angle = (angles[index % 6] + Math.floor(index / 6) * 23) * Math.PI / 180;
    return {
      entry,
      x: RELATIONSHIP_MAP.x + Math.cos(angle) * distance,
      y: RELATIONSHIP_MAP.y + Math.sin(angle) * distance,
      distance,
    };
  });
}

export function initialMapZoom(nodes) {
  if (nodes.length <= 6 || nodes[0].distance === nodes.at(-1).distance) return 0;
  const edge = (nodes[5].distance + nodes[6].distance) / 2;
  return Math.floor(100 * (RELATIONSHIP_MAP.outerRadius - edge) /
    (RELATIONSHIP_MAP.outerRadius - nodes[0].distance));
}

/** Project onto concentric rings, grouping only neighbours inside the current view. */
export function projectRelationshipMap(nodes, zoom) {
  const { x, y, outerRadius } = RELATIONSHIP_MAP;
  const radius = outerRadius - (outerRadius - (nodes[0]?.distance ?? outerRadius)) * zoom / 100;
  const scale = outerRadius / radius;
  const groups = [];
  let count = 0;
  const points = nodes.map(node => {
    const point = {
      entry: node.entry,
      x: Math.max(32, Math.min(368, x + (node.x - x) * scale)),
      y: Math.max(40, Math.min(400, y + (node.y - y) * scale)),
      members: [],
    };
    if (node.distance > radius + 1e-6) return point;
    count++;
    let nearest = null, separation = 68;
    for (const group of groups) {
      const distance = Math.hypot(group.x - point.x, group.y - point.y);
      if (distance < separation) {
        nearest = group;
        separation = distance;
      }
    }
    if (nearest) nearest.members.push(node.entry);
    else {
      point.members.push(node.entry);
      groups.push(point);
    }
    return point;
  });
  return { points, scale, count };
}
