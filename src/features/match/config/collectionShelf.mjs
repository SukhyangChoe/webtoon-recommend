const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const smooth = value => value * value * (3 - 2 * value);

/** Continuous fan geometry: changing focus never changes the cards' stacking order. */
export function collectionShelfFrames(count, position, width, step) {
  if (!count) return [];
  const focus = Array.from({ length: count }, (_, i) => smooth(clamp(1 - Math.abs(i - position) / 2, 0, 1)));
  const scale = focus.map((value, i) => .43 + .57 * value + (.10 + (i > position ? .05 : 0)) * smooth(clamp(Math.abs(i - position) - 1, 0, 1)));
  const anchor = clamp(Math.floor(position), 0, count - 1), overlap = width * .115;
  const x = Array(count).fill(0);
  x[anchor] = -(position - anchor) * (width * (scale[anchor] + (scale[anchor + 1] ?? scale[anchor])) / 2 - overlap);
  for (let i = anchor + 1; i < count; i++) x[i] = x[i - 1] + width * (scale[i - 1] + scale[i]) / 2 - overlap;
  for (let i = anchor - 1; i >= 0; i--) x[i] = x[i + 1] - width * (scale[i + 1] + scale[i]) / 2 + overlap;
  return focus.map((value, i) => {
    const delta = i - position, angle = clamp(delta * .255, -1.1, 1.1);
    const inward = delta < 0 ? width * .17 * Math.min(-delta, 2) : -width * .17 * Math.min(Math.max(delta - 1, 0), 1);
    const rawRotation = angle * 180 / Math.PI * (1 - value), knee = .255 * 180 / Math.PI * .5;
    const rotation = delta > 1 ? knee + (16 - knee) * (1 - Math.exp(-(rawRotation - knee) / (16 - knee))) : rawRotation;
    return { x: x[i] + inward - delta * step, y: 160 * (1 - Math.cos(angle)) - 60 + 20 * value, scale: scale[i], rotation, visible: Math.abs(delta) <= 2.7 };
  });
}
