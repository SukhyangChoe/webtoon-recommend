import test from "node:test";
import assert from "node:assert/strict";
import { denseRankEntries } from "../../src/features/match/engine/rankingPolicy.mjs";
import { relationshipGenreKeys, selectRelationshipPage } from "../../src/features/match/engine/relationshipPolicy.mjs";

test("relationship filters use only the owner's actual top three genres in result order", () => {
  assert.deepEqual(relationshipGenreKeys(["comedy", "thriller_horror", "drama_daily", "fantasy"].map((genreKey) => ({ genreKey }))), ["comedy", "thriller_horror", "drama_daily"]);
  assert.deepEqual(relationshipGenreKeys([{ genreKey: "unknown" }, { genreKey: "sports" }, { genreKey: "sports" }]), ["sports"]);
  assert.deepEqual(relationshipGenreKeys(), []);
});

const entries = () => denseRankEntries(Array.from({ length: 30 }, (_, index) => ({
  entryId: `entry-${index + 1}`, score: 100 - index * 2, genreKey: index % 2 ? "ropan" : "fantasy",
  createdAt: new Date(2026, 0, index + 1).toISOString(), hiddenByOwner: false,
})));

test("relationship map is capped at six even when thirty scores qualify", () => {
  const result = selectRelationshipPage(entries().map((entry) => ({ ...entry, score: 90 })));
  assert.equal(result.graphEntries.length, 6);
  assert.equal(result.pagination.totalItems, 30);
});

test("the list reaches all thirty people, including scores below 60", () => {
  const ranked = entries();
  const ids = Array.from({ length: 5 }, (_, index) => selectRelationshipPage(ranked, { page: index + 1 }).entries.map((entry) => entry.entryId)).flat();
  assert.equal(new Set(ids).size, 30);
  assert.equal(ids.at(-1), "entry-30");
  assert.equal(selectRelationshipPage(ranked, { page: 5 }).entries.at(-1).score, 42);
});

test("the threshold is inclusive and never silently lowered for an empty map", () => {
  const result = selectRelationshipPage([{ score: 80 }, { score: 79 }, { score: 60 }, { score: 59 }, { score: 0 }, { score: NaN }]);
  assert.deepEqual(result.graphEntries.map((entry) => entry.score), [80, 79, 60]);
  assert.equal(result.entries.length, 6);
  assert.equal(selectRelationshipPage([{ score: 59 }]).graphEntries.length, 0);
});

test("hidden people are removed from both map and pagination and restored to the same order", () => {
  const ranked = entries();
  ranked[0].hiddenByOwner = true;
  const hidden = selectRelationshipPage(ranked);
  assert.equal(hidden.graphEntries[0].entryId, "entry-2");
  assert.equal(hidden.pagination.totalItems, 29);
  assert.ok(!hidden.entries.some((entry) => entry.entryId === "entry-1"));
  ranked[0].hiddenByOwner = false;
  assert.equal(selectRelationshipPage(ranked).graphEntries[0].entryId, "entry-1");
});

test("genre filters affect both views without renumbering global dense ranks", () => {
  const result = selectRelationshipPage(entries(), { genreKey: "ropan", page: 3 });
  assert.equal(result.pagination.totalItems, 15);
  assert.equal(result.entries.length, 3);
  assert.ok(result.entries.every((entry) => entry.genreKey === "ropan"));
  assert.deepEqual(result.entries.map((entry) => entry.rank), [26, 28, 30]);
  assert.ok(result.graphEntries.every((entry) => entry.genreKey === "ropan" && entry.score >= 60));
});

test("pagination safely clamps invalid and disappearing last pages", () => {
  for (const page of [NaN, Infinity, -1, 0]) assert.equal(selectRelationshipPage(entries(), { page }).pagination.page, 1);
  assert.equal(selectRelationshipPage(entries(), { page: 1000 }).pagination.page, 5);
  assert.equal(selectRelationshipPage(entries().slice(0, 6), { page: 2 }).pagination.page, 1);
  const empty = selectRelationshipPage([], { page: 40 });
  assert.equal(empty.pagination.page, 1);
  assert.equal(empty.pagination.totalPages, 1);
  assert.equal(empty.pagination.totalItems, 0);
});

test("ties retain the original stable ranking without mutating input", () => {
  const ranked = entries();
  const before = JSON.stringify(ranked);
  selectRelationshipPage(ranked, { genreKey: "fantasy", page: 2 });
  assert.equal(JSON.stringify(ranked), before);
  const tied = denseRankEntries([{ score: 90, createdAt: "a", entryId: "a" }, { score: 90, createdAt: "b", entryId: "b" }]);
  assert.deepEqual(selectRelationshipPage(tied).graphEntries.map((entry) => [entry.entryId, entry.rank]), [["a", 1], ["b", 1]]);
});

test("podium stays on every page and the complete list includes every participant once", () => {
  const ranked = entries();
  const pages = Array.from({ length: 5 }, (_, index) => selectRelationshipPage(ranked, { layout: "podium", page: index + 1 }));
  for (const page of pages) {
    assert.deepEqual(page.podiumEntries.map(entry => entry.entryId), ["entry-1", "entry-2", "entry-3"]);
    assert.equal(page.participantCount, 30);
    assert.equal(page.pagination.totalItems, 30);
  }
  const ids = pages.flatMap(page => page.entries).map(entry => entry.entryId);
  assert.deepEqual(ids, ranked.map(entry => entry.entryId));
  assert.equal(new Set(ids).size, 30);
  assert.equal(pages.at(-1).entries.length, 6);
});

test("genre podium uses local dense ranks while retaining global ranks and input", () => {
  const ranked = entries();
  const before = JSON.stringify(ranked);
  const result = selectRelationshipPage(ranked, { layout: "podium", genreKey: "ropan" });
  assert.deepEqual(result.podiumEntries.map(entry => [entry.rank, entry.displayRank]), [[2, 1], [4, 2], [6, 3]]);
  assert.equal(result.entries[0].displayRank, 1);
  assert.equal(result.participantCount, 15);
  assert.equal(result.pagination.totalItems, 15);
  assert.ok([...result.podiumEntries, ...result.entries].every(entry => entry.genreKey === "ropan"));
  assert.equal(JSON.stringify(ranked), before);
});

test("podium handles empty, small and low-score groups without invented participants", () => {
  for (const count of [0, 1, 2, 3]) {
    const result = selectRelationshipPage(entries().slice(0, count).map(entry => ({ ...entry, score: 59 })), { layout: "podium", page: 99 });
    assert.equal(result.podiumEntries.length, count);
    assert.equal(result.entries.length, count);
    assert.deepEqual(result.pagination, { page: 1, pageSize: 6, totalItems: count, totalPages: 1 });
    assert.equal(result.participantCount, count);
  }
  assert.equal(selectRelationshipPage(entries(), { layout: "podium", genreKey: "sports" }).podiumEntries.length, 0);
});

test("podium preserves stable ties and promotes the next visible participant after hiding", () => {
  const tied = denseRankEntries(entries().slice(0, 5).map((entry, index) => ({ ...entry, score: index < 2 ? 90 : 80 })));
  const result = selectRelationshipPage(tied, { layout: "podium" });
  assert.deepEqual(result.podiumEntries.map(entry => [entry.entryId, entry.displayRank]), [["entry-1", 1], ["entry-2", 1], ["entry-3", 2]]);
  tied[0].hiddenByOwner = true;
  const hidden = selectRelationshipPage(tied, { layout: "podium" });
  assert.deepEqual(hidden.podiumEntries.map(entry => entry.entryId), ["entry-2", "entry-3", "entry-4"]);
  assert.deepEqual(hidden.entries.map(entry => entry.entryId), ["entry-2", "entry-3", "entry-4", "entry-5"]);
  assert.equal(hidden.participantCount, 4);
  const removedPage = selectRelationshipPage(entries().slice(0, 6), { layout: "podium", page: 2 });
  assert.equal(removedPage.pagination.page, 1);
});
