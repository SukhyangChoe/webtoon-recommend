import { COLLECTION_TEST_PRIOR_WEIGHT } from '../config/collectionTastePolicy.mjs';
import { MATCH_VERSIONS } from "../config/versions.mjs";

export const MATCH_TASTE_VECTOR_VERSION = MATCH_VERSIONS.tasteVector;

const round = (value, digits = 6) => Number(value.toFixed(digits));
const sum = (values) => values.reduce((total, value) => total + value, 0);
const isPositiveNumber = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;
const MAX_VECTOR_SCORE = 3;

function numericMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([, score]) => isPositiveNumber(score))
    .map(([key, score]) => [key, round(score)]));
}

function boundedScoreMap(value) {
  return Object.fromEntries(Object.entries(numericMap(value))
    .map(([key, score]) => [key, round(Math.min(MAX_VECTOR_SCORE, score))]));
}

function scalePeakToMax(value) {
  const clean = numericMap(value);
  const peak = Math.max(0, ...Object.values(clean));
  if (!peak) return {};
  return Object.fromEntries(Object.entries(clean)
    .map(([key, score]) => [key, round(score / peak * MAX_VECTOR_SCORE)]));
}

function addScore(target, keys, score) {
  const uniqueKeys = [...new Set((keys ?? []).filter(Boolean))];
  if (!uniqueKeys.length || !isPositiveNumber(score)) return;
  for (const key of uniqueKeys) {
    target[key] = round(Math.min(MAX_VECTOR_SCORE, (target[key] ?? 0) + score));
  }
}

function parentGenreForType(typeKey) {
  if (typeKey.startsWith("thriller_")) return "thriller_horror";
  if (typeKey.startsWith("drama_")) return "drama_daily";
  if (typeKey.startsWith("romance_")) return "romance_ropan";
  if (typeKey.startsWith("fantasy_")) return "fantasy";
  if (typeKey.startsWith("murim_")) return "murim";
  return "other";
}

export function flattenTypeScores(typeScores) {
  const flat = {};
  for (const [genreKey, scores] of Object.entries(typeScores ?? {})) {
    for (const [typeKey, score] of Object.entries(numericMap(scores))) flat[`${genreKey}.${typeKey}`] = score;
  }
  return flat;
}

export function nestTypeScores(flatScores) {
  const nested = {};
  for (const [compoundKey, score] of Object.entries(numericMap(flatScores))) {
    const separator = compoundKey.indexOf(".");
    const genreKey = separator > 0 ? compoundKey.slice(0, separator) : "other";
    const typeKey = separator > 0 ? compoundKey.slice(separator + 1) : compoundKey;
    nested[genreKey] ??= {};
    nested[genreKey][typeKey] = score;
  }
  return nested;
}

function canonicalTypeScores(typeScores) {
  const canonical = {};
  for (const scores of Object.values(typeScores ?? {})) {
    for (const [typeKey, score] of Object.entries(boundedScoreMap(scores))) {
      const parentGenre = parentGenreForType(typeKey);
      canonical[parentGenre] ??= {};
      canonical[parentGenre][typeKey] = Math.max(
        canonical[parentGenre][typeKey] ?? 0,
        score,
      );
    }
  }
  return canonical;
}

function compatibilityFor(seed, featureKey, catalogKey) {
  return (seed[catalogKey] ?? []).find((item) => item.featureKey === featureKey)?.webtoonFitCompatibility ?? null;
}

function addPositiveFeature(target, featureKey, score, seed) {
  const mapping = compatibilityFor(seed, featureKey, "positiveFeatureCatalog");
  if (!mapping || mapping.mappingType === "webtoon_match_only") return;
  addScore(target.tagScores, mapping.positiveTagKeys, score);
  addScore(target.contentAxisScores, mapping.contentAxisKeys, score);
  const typeHints = mapping.typeHints ?? [];
  if (typeHints.length) {
    for (const typeKey of typeHints) {
      const parent = parentGenreForType(typeKey);
      target.typeScores[parent] ??= {};
      target.typeScores[parent][typeKey] = round(Math.min(
        MAX_VECTOR_SCORE,
        (target.typeScores[parent][typeKey] ?? 0) + score,
      ));
    }
  }
}

export function buildProfileTasteVector(snapshot, seed) {
  const vector = {
    vectorVersion: MATCH_TASTE_VECTOR_VERSION,
    genreScores: boundedScoreMap(snapshot.rawGenreAffinity),
    typeScores: {},
    tagScores: {},
    avoidanceTagScores: {},
    contentAxisScores: {},
    artStyleScores: scalePeakToMax(snapshot.artPreferenceScores),
  };

  const positiveGroups = snapshot.positiveTasteScores ?? {};
  for (const scores of Object.values(positiveGroups)) {
    for (const [featureKey, score] of Object.entries(scalePeakToMax(scores))) {
      addPositiveFeature(vector, featureKey, score, seed);
    }
  }
  for (const [featureKey, score] of Object.entries(scalePeakToMax(snapshot.avoidanceTasteScores))) {
    const mapping = compatibilityFor(seed, featureKey, "avoidanceFeatureCatalog");
    addScore(vector.avoidanceTagScores, mapping?.avoidanceTagKeys, score);
  }
  return vector;
}

function maxScore(scoreMap, keys) {
  return Math.max(0, ...(keys ?? []).map((key) => scoreMap?.[key] ?? 0));
}

function maxTypeScore(typeScores, predicate) {
  return Math.max(0, ...Object.entries(flattenTypeScores(typeScores))
    .filter(([key]) => predicate(key))
    .map(([, score]) => score));
}

export function projectRecommendationGenreScores(recommendation, seed) {
  const direct = numericMap(recommendation?.genreScores);
  const tags = numericMap(recommendation?.tagScores);
  const content = numericMap(recommendation?.contentAxisScores);
  const projected = {};
  const policies = seed.publicGenrePolicy.publicGenres;

  for (const genre of policies) {
    if (isPositiveNumber(direct[genre.genreKey])) projected[genre.genreKey] = direct[genre.genreKey];
  }

  const combinedRomance = direct.romance_ropan ?? 0;
  if (combinedRomance > 0) {
    const romancePolicy = policies.find((item) => item.genreKey === "romance")?.webtoonFitCompatibility;
    const ropanPolicy = policies.find((item) => item.genreKey === "ropan")?.webtoonFitCompatibility;
    const romanceEvidence = maxScore(content, romancePolicy?.contentAxisExamples);
    const ropanEvidence = maxScore(content, ropanPolicy?.contentAxisExamples);
    const evidenceTotal = romanceEvidence + ropanEvidence;
    const romanceShare = evidenceTotal ? romanceEvidence / evidenceTotal : 0.5;
    projected.romance = round(combinedRomance * romanceShare);
    projected.ropan = round(combinedRomance * (1 - romanceShare));
  }

  for (const genreKey of ["action", "comedy", "sports"]) {
    if (isPositiveNumber(projected[genreKey])) continue;
    const policy = policies.find((item) => item.genreKey === genreKey)?.webtoonFitCompatibility;
    const contentAxisKeys = genreKey === "comedy"
      ? ["comedy_sitcom"]
      : genreKey === "sports"
        ? ["sports_competition", "sports_professional", "tournament_rank"]
        : policy?.contentAxisExamples;
    let evidence = Math.max(
      maxScore(tags, policy?.positiveTagKeys),
      maxScore(content, contentAxisKeys),
    );
    if (genreKey === "comedy") {
      evidence = Math.max(evidence, maxTypeScore(recommendation?.typeScores, (key) => key.includes("comedy") || key.includes("romcom")));
    }
    if (evidence > 0) {
      projected[genreKey] = round(evidence);
      // 구 DB의 넓은 장르 점수에서 세부 장르 신호를 분리한다.
      // 예: drama_daily 5 + humor_comedy 3 => drama_daily 2 + comedy 3.
      const parentKeys = (policy?.legacyGenreKeys ?? []).flatMap((key) =>
        key === "romance_ropan" ? ["romance", "ropan"] : [key]);
      let remaining = evidence;
      for (const parentKey of [...parentKeys].sort((a, b) => (projected[b] ?? 0) - (projected[a] ?? 0))) {
        if (remaining <= 0) break;
        const deduction = Math.min(projected[parentKey] ?? 0, remaining);
        projected[parentKey] = round((projected[parentKey] ?? 0) - deduction);
        remaining -= deduction;
      }
    }
  }
  return Object.fromEntries(Object.entries(projected).filter(([, score]) => score > 0));
}

export function matchingRecommendationGenreKeys(recommendation, targetGenreKeys, seed, minimumPeakRatio = 0.6) {
  const projected = projectRecommendationGenreScores(recommendation, seed);
  const peakScore = Math.max(0, ...Object.values(projected));
  if (!peakScore) return [];
  const threshold = peakScore * minimumPeakRatio;
  return [...new Set(targetGenreKeys ?? [])]
    .filter((genreKey) => (projected[genreKey] ?? 0) >= threshold);
}

export function recommendationToTasteVector(recommendation, seed) {
  return {
    vectorVersion: MATCH_TASTE_VECTOR_VERSION,
    genreScores: scalePeakToMax(projectRecommendationGenreScores(recommendation, seed)),
    // 일부 카탈로그 레코드는 교차 장르 타입을 작품의 대표 장르 버킷에
    // 저장한다. 비교 벡터에서는 타입 키 접두사 기준의 canonical 버킷으로
    // 재배치해 같은 타입이 서로 다른 경로로 분리되지 않게 한다.
    typeScores: canonicalTypeScores(recommendation?.typeScores),
    tagScores: boundedScoreMap(recommendation?.tagScores),
    avoidanceTagScores: boundedScoreMap(recommendation?.avoidanceTagScores),
    contentAxisScores: boundedScoreMap(recommendation?.contentAxisScores),
    artStyleScores: boundedScoreMap(recommendation?.artStyleScores),
  };
}

function averageScoreMaps(vectors, weights = vectors.map(() => 1)) {
  if (!vectors.length) return {};
  const entries = vectors.map((vector, index) => ({ map: boundedScoreMap(vector), weight: weights[index] ?? 0 }))
    .filter(item => item.weight > 0 && Object.values(item.map).some(value => value > 0));
  const clean = entries.map(item => item.map);
  const total = sum(entries.map(item => item.weight));
  if (!total) return {};
  const keys = [...new Set(clean.flatMap((item) => Object.keys(item)))];
  return Object.fromEntries(keys.map((key) => [
    key,
    round(sum(entries.map((item) => (item.map[key] ?? 0) * item.weight)) / total),
  ]).filter(([, score]) => score > 0));
}

function blendMap(base, recommendationAverage, recommendationWeight) {
  const baseClean = boundedScoreMap(base);
  const keys = [...new Set([...Object.keys(baseClean), ...Object.keys(recommendationAverage)])];
  const testWeight = 1 - recommendationWeight;
  return Object.fromEntries(keys.map((key) => [
    key,
    round(Math.min(
      MAX_VECTOR_SCORE,
      (baseClean[key] ?? 0) * testWeight + (recommendationAverage[key] ?? 0) * recommendationWeight,
    )),
  ]).filter(([, score]) => score > 0));
}

export function blendTasteVectors(baseVector, recommendations, recommendationWeight, seed, weights) {
  const workVectors = recommendations.map((item) => recommendationToTasteVector(item, seed));
  const axisMaps = key => workVectors.map(item => key === 'typeScores' ? flattenTypeScores(item[key]) : item[key]);
  const average = Object.fromEntries(['genreScores', 'tagScores', 'contentAxisScores', 'artStyleScores', 'typeScores']
    .map(key => [key, averageScoreMaps(axisMaps(key), weights)]));
  const axisWeight = key => {
    if (!weights) return recommendationWeight;
    const total = sum(axisMaps(key).map((map, i) => Object.values(map ?? {}).some(value => value > 0) ? weights[i] : 0));
    return total > 0 ? total / (total + COLLECTION_TEST_PRIOR_WEIGHT) : 0;
  };
  return {
    vectorVersion: MATCH_TASTE_VECTOR_VERSION,
    genreScores: blendMap(baseVector.genreScores, average.genreScores, axisWeight('genreScores')),
    typeScores: nestTypeScores(blendMap(flattenTypeScores(baseVector.typeScores), average.typeScores, axisWeight('typeScores'))),
    tagScores: blendMap(baseVector.tagScores, average.tagScores, axisWeight('tagScores')),
    // 작품의 avoidance는 작품의 부담 요소다. 추천했다고 사용자의 불호가 되지는 않으므로 직접 응답만 유지한다.
    avoidanceTagScores: numericMap(baseVector.avoidanceTagScores),
    contentAxisScores: blendMap(baseVector.contentAxisScores, average.contentAxisScores, axisWeight('contentAxisScores')),
    artStyleScores: blendMap(baseVector.artStyleScores, average.artStyleScores, axisWeight('artStyleScores')),
  };
}
