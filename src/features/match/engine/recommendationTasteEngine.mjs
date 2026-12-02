import { MATCH_SCORING_CONFIG } from "../config/scoring.mjs";
import { allocateGenreStars } from "./resultEngine.mjs";
import { MATCH_TASTE_VECTOR_VERSION, blendTasteVectors, buildProfileTasteVector } from "./tasteVectorEngine.mjs";

import { collectionWorkWeight, collectionTasteWeight } from '../config/collectionTastePolicy.mjs';
import { recommendationToTasteVector } from './tasteVectorEngine.mjs';

const round = (value, digits = 6) => Number(value.toFixed(digits));
const sum = (values) => values.reduce((total, value) => total + value, 0);
const isPositiveNumber = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

function normalize(scoreMap, keys) {
  const total = sum(keys.map((key) => scoreMap[key] ?? 0));
  if (!total) return Object.fromEntries(keys.map((key) => [key, 0]));
  return Object.fromEntries(keys.map((key) => [key, round((scoreMap[key] ?? 0) / total)]));
}

function featureGroup(featureKey) {
  if (featureKey.startsWith("setting_")) return "setting";
  if (featureKey.startsWith("appeal_")) return "appeal";
  return "character_relationship";
}

function tagCandidates(featureKey) {
  if (featureKey.startsWith("setting_")) return [featureKey, featureKey.slice("setting_".length)];
  if (featureKey.startsWith("appeal_")) return [featureKey, featureKey.slice("appeal_".length)];
  if (featureKey.startsWith("character_")) return [featureKey, featureKey.slice("character_".length)];
  if (featureKey.startsWith("relationship_")) return [featureKey, featureKey.slice("relationship_".length)];
  return [featureKey];
}

function flattenNumericScores(value, target = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return target;
  for (const [key, nested] of Object.entries(value)) {
    if (isPositiveNumber(nested)) target[key] = Math.max(target[key] ?? 0, nested);
    else flattenNumericScores(nested, target);
  }
  return target;
}

function recommendationFeatureDistribution(recommendations, featureKeys, weights) {
  const mapped = Object.fromEntries(featureKeys.map((key) => [key, 0]));
  for (const [index, recommendation] of recommendations.entries()) {
    const signals = {
      ...flattenNumericScores(recommendation?.typeScores),
      ...flattenNumericScores(recommendation?.tagScores),
    };
    for (const featureKey of featureKeys) {
      const candidates = tagCandidates(featureKey);
      const value = Math.max(0, ...Object.entries(signals).map(([key, score]) => (
        candidates.some((candidate) => key === candidate || key.endsWith(`_${candidate}`)) ? score : 0
      )));
      mapped[featureKey] += value * weights[index];
    }
  }
  return normalize(mapped, featureKeys);
}

function blendPositiveTasteScores(snapshot, recommendations, recommendationWeight, positiveFeatureKeys, weights) {
  const groups = ["setting", "appeal", "character_relationship"];
  return Object.fromEntries(groups.map((group) => {
    const featureKeys = positiveFeatureKeys.filter((key) => featureGroup(key) === group);
    const baseScores = snapshot.positiveTasteScores?.[group] ?? {};
    const baseDistribution = normalize(baseScores, featureKeys);
    const recommendationDistribution = recommendationFeatureDistribution(recommendations, featureKeys, weights);
    const groupWeight = Object.values(recommendationDistribution).some(value => value > 0) ? recommendationWeight : 0;
    const testWeight = 1 - groupWeight;
    return [group, Object.fromEntries(featureKeys
      .map((key) => [key, round((baseDistribution[key] ?? 0) * testWeight + (recommendationDistribution[key] ?? 0) * groupWeight)])
      .filter(([, value]) => value > 0))];
  }));
}

export function recommendationTasteWeight(workCount) {
  return collectionTasteWeight(Number(workCount));
}

/** Legacy callers explicitly supply recommendation-only vectors. */
export function applyRecommendationTaste(snapshot, recommendationVectors, seed) {
  return applyCollectionTaste(snapshot, (recommendationVectors ?? []).map((recommendation, index) => ({ canonicalWebtoonId: `legacy:${index}`, recommendation, recommended: true })), seed);
}

export function applyCollectionTaste(snapshot, works, seed) {
  const genres = seed.publicGenrePolicy.publicGenres;
  const genreKeys = genres.map((genre) => genre.genreKey);
  const unique = new Map();
  for (const work of Array.isArray(works) ? works : []) {
    if (typeof work?.canonicalWebtoonId !== 'string' || !work.canonicalWebtoonId) continue;
    const previous = unique.get(work.canonicalWebtoonId);
    unique.set(work.canonicalWebtoonId, { ...previous, ...work, recommended: Boolean(previous?.recommended || work.recommended) });
  }
  const evidence = [...unique.values()].filter(work => {
    if (!collectionWorkWeight(work) || !work.recommendation) return false;
    const vector = recommendationToTasteVector(work.recommendation, seed);
    return ['genreScores','tagScores','contentAxisScores','artStyleScores'].some(key => Object.values(vector[key] ?? {}).some(value => value > 0))
      || Object.values(vector.typeScores ?? {}).some(map => Object.values(map).some(value => value > 0));
  });
  const recommendations = evidence.map(work => work.recommendation);
  const weights = evidence.map(collectionWorkWeight);
  const recommendationWeight = collectionTasteWeight(sum(weights));
  // v0.1 stored distribution ratios in several dimensions. Rebuild old snapshots
  // from their original test scores so the persisted vector always means 0..3 points.
  const baseTasteVector = snapshot.tasteVector?.vectorVersion === MATCH_TASTE_VECTOR_VERSION
    ? snapshot.tasteVector
    : buildProfileTasteVector(snapshot, seed);
  if (!recommendationWeight) {
    return {
      ...snapshot,
      tasteVector: baseTasteVector,
      recommendationInfluence: { workCount: 0, recommendationPercent: 0, testPercent: 100 },
    };
  }

  const tasteVector = blendTasteVectors(baseTasteVector, recommendations, recommendationWeight, seed, weights);
  const testWeight = 1 - recommendationWeight;
  const rawGenreAffinity = Object.fromEntries(genreKeys.map((key) => [key, tasteVector.genreScores[key] ?? 0]));
  const allocated = allocateGenreStars({
    genres,
    rawGenreAffinity,
    totalStars: MATCH_SCORING_CONFIG.totalStars,
  });
  const positiveFeatureKeys = seed.positiveFeatureCatalog.map((item) => item.featureKey);

  return {
    ...snapshot,
    tasteVector,
    rawGenreAffinity,
    genreStars: allocated.genreStars,
    displayGenres: allocated.displayGenres,
    positiveTasteScores: blendPositiveTasteScores(snapshot, recommendations, recommendationWeight, positiveFeatureKeys, weights),
    recommendationInfluence: {
      workCount: recommendations.length,
      recommendationPercent: Math.round(recommendationWeight * 100),
      testPercent: Math.round(testWeight * 100),
    },
  };
}
