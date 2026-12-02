// Version every change to weights: daily selections must never reuse old taste.
export const COLLECTION_TASTE_VERSION = 'collection-rating-weighted-v1';
export const COLLECTION_TEST_PRIOR_WEIGHT = 4;
export function collectionWorkWeight({ rating, recommended = false, affectsTaste = true } = {}) {
  if (affectsTaste === false) return 0;
  if (recommended) return 1;
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating < 3 || rating > 5 || !Number.isInteger(rating * 2)) return 0;
  return Math.round((rating - 2.5) / 2.5 * 10) / 10;
}
export function collectionTasteWeight(weightSum) {
  return Number.isFinite(weightSum) && weightSum > 0 ? weightSum / (weightSum + COLLECTION_TEST_PRIOR_WEIGHT) : 0;
}
export function lowRatingRecommendation(rating) {
  return typeof rating === 'number' && Number.isFinite(rating) && rating >= .5 && rating < 3;
}
// Backward-compatible input for pinned tools. Production always supplies collection.
export function collectionTasteSources(input) {
  return Array.isArray(input.collection) ? input.collection : (input.recommendations ?? []).map(item => ({ ...item, recommended: true }));
}
