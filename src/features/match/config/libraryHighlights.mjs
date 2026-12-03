import { LIBRARY_HIGHLIGHTS } from './libraryPolicy.mjs';

// Suggest existing reader-response choices using catalog evidence. These are
// choices, not assertions that the reader enjoyed them, and never affect fit.
const evidence = {
  '성장 과정': ['growth', 'system_game', 'combat_growth'],
  '전투 연출': ['action_catharsis', 'combat_growth'],
  '인물 관계': ['relationship_bond', 'romance_chemistry', 'family_parenting_romance', 'healing_companion'],
  '감정선': ['emotional_depth', 'emotional_afterglow', 'romance_chemistry'],
  '세계관': ['world_mystery', 'dungeon_adventure', 'magic', 'game_world'],
  '반전': ['mystery_investigation', 'hidden_identity_power', 'strategy_powerplay', 'conspiracy_secret', 'hidden_identity'],
  '유머': ['humor_comedy', 'comedy_sitcom'],
  '작화': ['visual_appeal'],
};

export function libraryHighlightOptions(recommendation) {
  const maps = [recommendation?.tagScores, recommendation?.contentAxisScores];
  const ranked = Object.entries(evidence).map(([label, keys]) => ({
    label, score: Math.max(0, ...maps.flatMap(map => keys.map(key => {
      const value = map?.[key];
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
    }))),
  })).filter(item => item.score > 0).sort((a, b) => b.score - a.score);
  if (!ranked.length) return [...LIBRARY_HIGHLIGHTS];
  return [...new Set([...ranked.slice(0, 4).map(item => item.label), '작화'])];
}

export function visibleLibraryHighlights(options, selected = [], expanded = false) {
  const valid = values => Array.isArray(values) ? values.filter(value => LIBRARY_HIGHLIGHTS.includes(value)) : [];
  const preferred = valid(options);
  return [...new Set([...(expanded || !preferred.length ? LIBRARY_HIGHLIGHTS : preferred), ...valid(selected)])];
}
