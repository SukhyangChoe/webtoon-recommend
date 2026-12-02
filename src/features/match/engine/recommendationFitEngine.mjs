import {
  flattenTypeScores,
  recommendationToTasteVector,
} from "./tasteVectorEngine.mjs";

import { recommendationFitHighlighted } from '../config/recommendationFitHighlight.mjs';
export { RECOMMENDATION_FIT_HIGHLIGHT_DISPLAY_THRESHOLD, RECOMMENDATION_FIT_MIN_COMPARABLE_AXES } from '../config/recommendationFitHighlight.mjs';

const AXIS_WEIGHTS = Object.freeze({
  tagScores: 0.35,
  contentAxisScores: 0.3,
  typeScores: 0.2,
  artStyleScores: 0.15,
});

const round = (value, digits = 6) => Number(value.toFixed(digits));
const sum = (values) => values.reduce((total, value) => total + value, 0);
const clamp = (value) => Math.max(0, Math.min(1, value));

function positiveScores(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, score]) => (
    typeof score === "number" && Number.isFinite(score) && score > 0
  )));
}

function normalize(scoreMap, keys) {
  const total = sum(keys.map((key) => scoreMap[key] ?? 0));
  if (!total) return Object.fromEntries(keys.map((key) => [key, 0]));
  return Object.fromEntries(keys.map((key) => [key, (scoreMap[key] ?? 0) / total]));
}

function vectorComparison(leftValue, rightValue) {
  const left = positiveScores(leftValue);
  const right = positiveScores(rightValue);
  if (!Object.keys(left).length || !Object.keys(right).length) return null;

  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  const dot = sum(keys.map((key) => (left[key] ?? 0) * (right[key] ?? 0)));
  const leftMagnitude = Math.sqrt(sum(keys.map((key) => (left[key] ?? 0) ** 2)));
  const rightMagnitude = Math.sqrt(sum(keys.map((key) => (right[key] ?? 0) ** 2)));
  const cosine = leftMagnitude && rightMagnitude
    ? dot / (leftMagnitude * rightMagnitude)
    : 0;
  const normalizedLeft = normalize(left, keys);
  const normalizedRight = normalize(right, keys);
  const overlap = sum(keys.map((key) => Math.min(
    normalizedLeft[key] ?? 0,
    normalizedRight[key] ?? 0,
  )));

  return {
    left, right, keys, normalizedLeft, normalizedRight,
    magnitudeProduct: leftMagnitude * rightMagnitude,
    cosine, overlap,
    similarity: round(clamp(cosine * 0.7 + overlap * 0.3)),
  };
}

function vectorSimilarity(leftValue, rightValue) {
  return vectorComparison(leftValue, rightValue)?.similarity ?? null;
}

/** Public explanations use the exact canonical vectors used by FIT, without exposing raw vectors. */
export function recommendationFitEvidence(userTasteVector, recommendation, seed, labelsByAxis) {
  const workVector = recommendationToTasteVector(recommendation, seed);
  return Object.fromEntries(Object.keys(AXIS_WEIGHTS).map(axis => {
    const comparison = vectorComparison(
      axis === 'typeScores' ? flattenTypeScores(userTasteVector?.[axis]) : userTasteVector?.[axis],
      axis === 'typeScores' ? flattenTypeScores(workVector[axis]) : workVector[axis],
    );
    if (!comparison) return [axis, { comparable: false, components: null, matchingElements: [], shared: [], readerEmphasis: [], workEmphasis: [], comparisons: [], readerProfile: [], workProfile: [] }];
    const { left, right, keys, normalizedLeft: a, normalizedRight: b } = comparison;
    const labels = labelsByAxis?.[axis] ?? {};
    const rankedLabels = strength => [...new Set(keys.filter(key => labels[key] && strength(key) > .000001)
      .sort((x, y) => strength(y) - strength(x) || x.localeCompare(y)).map(key => labels[key]))].slice(0, 3);
    // Normalize over the complete axis first. Truncating the visible list must
    // never inflate shares, and raw vector keys stay on the server.
    const byLabel = new Map();
    const matchingByLabel = new Map();
    for (const key of keys) {
      if (typeof labels[key] !== 'string') continue;
      const label = labels[key];
      const previous = byLabel.get(label) ?? { label, readerShare: 0, workShare: 0 };
      previous.readerShare += a[key]; previous.workShare += b[key];
      byLabel.set(label, previous);
      if (left[key] > 0 && right[key] > 0) {
        const match = matchingByLabel.get(label) ?? { label, primaryContribution: 0, overlapContribution: 0 };
        match.primaryContribution += left[key] * right[key] / comparison.magnitudeProduct;
        match.overlapContribution += Math.min(a[key], b[key]);
        matchingByLabel.set(label, match);
      }
    }
    const namedShares = [...byLabel.values()];
    const publicRow = row => ({ label: row.label, readerShare: round(row.readerShare), workShare: round(row.workShare) });
    const profile = side => [...namedShares].filter(row => row[side] > 0)
      .sort((x, y) => y[side] - x[side] || x.label.localeCompare(y.label)).slice(0, 3).map(publicRow);
    const comparisons = [...namedShares]
      .sort((x, y) => Math.max(y.readerShare, y.workShare) - Math.max(x.readerShare, x.workShare) || x.label.localeCompare(y.label))
      .slice(0, 8).map(publicRow);
    return [axis, {
      comparable: true,
      components: {
        primary: { value: clamp(comparison.cosine), weight: 0.7 },
        overlap: { value: clamp(comparison.overlap), weight: 0.3 },
      },
      matchingElements: [...matchingByLabel.values()]
        .sort((x,y) => y.primaryContribution - x.primaryContribution || y.overlapContribution - x.overlapContribution || x.label.localeCompare(y.label))
        .slice(0,6).map(item => ({ label: item.label, primaryContribution: round(item.primaryContribution), overlapContribution: round(item.overlapContribution) })),
      hasShared: keys.some(key => Math.min(a[key], b[key]) > 0),
      shared: rankedLabels(key => Math.min(a[key], b[key])),
      readerOnly: rankedLabels(key => b[key] === 0 ? a[key] : 0),
      workOnly: rankedLabels(key => a[key] === 0 ? b[key] : 0),
      readerEmphasis: rankedLabels(key => a[key] - b[key]),
      workEmphasis: rankedLabels(key => b[key] - a[key]),
      comparisons,
      readerProfile: profile('readerShare'), workProfile: profile('workShare'),
    }];
  }));
}

/**
 * 사용자 취향 벡터와 작품 벡터의 긍정 취향 적합도를 계산합니다.
 * 장르명 자체가 아니라 태그·콘텐츠축·세부 타입·그림체 축을 비교하며,
 * 어느 한쪽에 근거가 없는 축은 0점 처리하지 않고 가중치에서 제외합니다.
 */
export function calculateRecommendationFit(userTasteVector, recommendation, seed) {
  if (!userTasteVector || !recommendation) {
    return { score: 0, comparableAxes: [], highlighted: false };
  }

  const workTasteVector = recommendationToTasteVector(recommendation, seed);
  const userAxes = {
    tagScores: userTasteVector.tagScores,
    contentAxisScores: userTasteVector.contentAxisScores,
    typeScores: flattenTypeScores(userTasteVector.typeScores),
    artStyleScores: userTasteVector.artStyleScores,
  };
  const workAxes = {
    tagScores: workTasteVector.tagScores,
    contentAxisScores: workTasteVector.contentAxisScores,
    typeScores: flattenTypeScores(workTasteVector.typeScores),
    artStyleScores: workTasteVector.artStyleScores,
  };

  const comparableAxes = Object.entries(AXIS_WEIGHTS).flatMap(([axisKey, weight]) => {
    const similarity = vectorSimilarity(userAxes[axisKey], workAxes[axisKey]);
    return similarity === null ? [] : [{ axisKey, weight, similarity }];
  });
  const activeWeight = sum(comparableAxes.map((axis) => axis.weight));
  const score = activeWeight
    ? round(sum(comparableAxes.map((axis) => axis.similarity * axis.weight)) / activeWeight)
    : 0;

  return {
    score,
    comparableAxes: comparableAxes.map(({ axisKey, similarity }) => ({
      axisKey,
      similarity,
    })),
    highlighted: recommendationFitHighlighted(score, comparableAxes.length),
  };
}
