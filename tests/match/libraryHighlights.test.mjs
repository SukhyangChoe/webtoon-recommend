import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryHighlightOptions, visibleLibraryHighlights } from '../../src/features/match/config/libraryHighlights.mjs';
import { LIBRARY_HIGHLIGHTS, normalizeLibraryRecord } from '../../src/features/match/config/libraryPolicy.mjs';

test('highlight suggestions differ by work evidence without preselecting reader opinions', () => {
  const martial = libraryHighlightOptions({tagScores:{growth:4,action_catharsis:5},contentAxisScores:{combat_growth:3}});
  const romance = libraryHighlightOptions({tagScores:{emotional_depth:5,romance_chemistry:4}});
  assert.deepEqual(martial,['전투 연출','성장 과정','작화']);
  assert.deepEqual(romance,['감정선','인물 관계','작화']);
  assert.deepEqual(normalizeLibraryRecord({highlightOptions:martial}).highlights,[]);
  for(const options of [martial,romance])assert.ok(options.every(value=>LIBRARY_HIGHLIGHTS.includes(value)));
});

test('readers can keep previous choices and expand all options regardless of catalog evidence', () => {
  const preferred=libraryHighlightOptions({tagScores:{growth:5}});
  assert.deepEqual(visibleLibraryHighlights(preferred,['유머']),['성장 과정','작화','유머']);
  assert.deepEqual(visibleLibraryHighlights(preferred,['유머'],true),LIBRARY_HIGHLIGHTS);
  assert.deepEqual(libraryHighlightOptions(null),LIBRARY_HIGHLIGHTS);
  assert.deepEqual(libraryHighlightOptions({tagScores:{growth:NaN,humor_comedy:'5',visual_appeal:-1}}),LIBRARY_HIGHLIGHTS);
});
