export const RELATIONSHIP_MAP_PAGE_SIZE = 6;
export const RELATIONSHIP_MAP = Object.freeze({
  width: 400, height: 440, x: 200, y: 220, innerRadius: 76, outerRadius: 180,
});
export const RELATIONSHIP_MAP_RINGS = Object.freeze(Array.from({ length: 4 }, (_, index) =>
  RELATIONSHIP_MAP.innerRadius + (RELATIONSHIP_MAP.outerRadius - RELATIONSHIP_MAP.innerRadius) * index / 3));

/** Keep one scale for the entire visible group, including when paging through it. */
export function relationshipMapNodes(entries, page = 1) {
  const scored = entries.filter(entry => Number.isFinite(entry.score));
  const totalPages = Math.max(1, Math.ceil(scored.length / RELATIONSHIP_MAP_PAGE_SIZE));
  const currentPage = Math.max(1, Math.min(totalPages, Number.isFinite(page) ? Math.floor(page) : 1));
  const people = scored.slice((currentPage - 1) * RELATIONSHIP_MAP_PAGE_SIZE, currentPage * RELATIONSHIP_MAP_PAGE_SIZE);
  const scores = scored.map(entry => Math.max(0, Math.min(100, entry.score)));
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
    const angle = angles[index] * Math.PI / 180;
    return {
      entry,
      x: RELATIONSHIP_MAP.x + Math.cos(angle) * distance,
      y: RELATIONSHIP_MAP.y + Math.sin(angle) * distance,
      distance,
    };
  });
}
