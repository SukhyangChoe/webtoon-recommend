import { randomBytes, randomUUID } from "node:crypto";
import questionSeed from "../data/questionSeed.v0.4.json";
import { applyCollectionTaste } from "../engine/recommendationTasteEngine.mjs";
import { buildTasteSnapshot, toPublicTasteResult } from "../engine/resultEngine.mjs";
import type { MatchAnswers } from "../storage/draftTypes";
import { getMatchDatabase } from "./database";
import { sanitizeMatchNickname } from "./nickname.mjs";
import type { WorkReadContext } from './workReadDeadline';
import { characterStyleForSnapshot, isPersonaChoice } from '../config/personaImages.mjs';

export type AccuracyFeedback = "almost_exact" | "mostly_right" | "slightly_off" | "very_off";
export type RecommendationInfluence = { workCount: number; recommendationPercent: number; testPercent: number };
export type StoredSnapshot = ReturnType<typeof buildTasteSnapshot> & {
  accuracyFeedback?: AccuracyFeedback;
  profileDisplayName?: string | null;
  recommendationInfluence?: RecommendationInfluence;
  characterChoices?: Record<string, string>;
};

type RecommendationVectorRow = { profile_id: string; canonical_webtoon_id: string; rating: number | string | null; recommended: boolean; raw_data: { recommendation?: Record<string, unknown> } | null };
const COLLECTION_EVIDENCE_SQL = `
  select p.profile_id::text, e.canonical_webtoon_id, l.rating,
    r.canonical_webtoon_id is not null as recommended,
    jsonb_build_object('recommendation',w.raw_data->'recommendation') as raw_data
  from public.match_profiles p
  join lateral (
    select canonical_webtoon_id from public.match_library_entries where profile_id=p.profile_id
    union select canonical_webtoon_id from public.match_profile_recommendations where profile_id=p.profile_id
  ) e on true
  join public.webtoons w using(canonical_webtoon_id)
  left join public.match_library_entries l on l.profile_id=p.profile_id and l.canonical_webtoon_id=e.canonical_webtoon_id
  left join public.match_profile_recommendations r on r.profile_id=p.profile_id and r.canonical_webtoon_id=e.canonical_webtoon_id
  where p.profile_id=any($1::uuid[]) and (r.canonical_webtoon_id is not null or l.rating>=3) and w.catalog_status='active' and public.webtoon_is_public_safe(w.raw_data)
  order by p.profile_id,e.canonical_webtoon_id`;
const tasteWork = (row: RecommendationVectorRow) => ({ canonicalWebtoonId: row.canonical_webtoon_id,
  rating: row.rating == null ? null : Number(row.rating), recommended: row.recommended,
  recommendation: row.raw_data?.recommendation });

type SnapshotRow = {
  snapshot_id: string;
  profile_id: string;
  public_profile_id: string;
  anonymous_id: string;
  display_name: string | null;
  test_version: string;
  question_set_version: string;
  profile_result_copy_version: string;
  completed_at: string;
  snapshot_data: Omit<StoredSnapshot, "profileId" | "snapshotId" | "publicProfileId" | "anonymousId" | "testVersion" | "questionSetVersion" | "profileResultCopyVersion" | "completedAt" | "accuracyFeedback" | "profileDisplayName">;
  accuracy_feedback: AccuracyFeedback | null;
};

function snapshotData(snapshot: StoredSnapshot) {
  const data = { ...snapshot } as Partial<StoredSnapshot>;
  delete data.profileId;
  delete data.snapshotId;
  delete data.publicProfileId;
  delete data.anonymousId;
  delete data.testVersion;
  delete data.questionSetVersion;
  delete data.profileResultCopyVersion;
  delete data.completedAt;
  delete data.accuracyFeedback;
  delete data.profileDisplayName;
  return data as SnapshotRow["snapshot_data"];
}

function storedSnapshot(row: SnapshotRow): StoredSnapshot {
  return {
    ...row.snapshot_data,
    profileId: row.profile_id,
    snapshotId: row.snapshot_id,
    publicProfileId: row.public_profile_id,
    anonymousId: row.anonymous_id,
    profileDisplayName: row.display_name,
    testVersion: row.test_version,
    questionSetVersion: row.question_set_version,
    profileResultCopyVersion: row.profile_result_copy_version,
    completedAt: row.completed_at,
    ...(row.accuracy_feedback ? { accuracyFeedback: row.accuracy_feedback } : {}),
  } as StoredSnapshot;
}

async function withCurrentRecommendationTaste(snapshot: StoredSnapshot, read?: WorkReadContext, includeExplanation = false) {
  const database = getMatchDatabase();
  const rows = read ? await read.query<RecommendationVectorRow[]>('recommendations', COLLECTION_EVIDENCE_SQL, [`{${snapshot.profileId}}`])
    : await database.unsafe<RecommendationVectorRow[]>(COLLECTION_EVIDENCE_SQL, [`{${snapshot.profileId}}`]);
  const blend = () => {
    const recommendations = rows.filter(row => row.recommended).map((row) => row.raw_data?.recommendation).filter(Boolean);
    const blended = applyCollectionTaste(snapshot, rows.map(tasteWork), questionSeed) as StoredSnapshot;
    // Reuse this read. No new queries, persistence or changes to the scoring engine.
    return includeExplanation ? { ...blended, readerExplanation: toPublicTasteResult(blended, { recommendations, seed: questionSeed }).readerExplanation } : blended;
  };
  return read ? read.measure('taste_blend', blend) : blend();
}

const SNAPSHOT_SELECT = `
  select
    snapshots.snapshot_id::text,
    snapshots.profile_id::text,
    snapshots.public_profile_id,
    profiles.anonymous_id::text,
    profiles.display_name,
    snapshots.test_version,
    snapshots.question_set_version,
    snapshots.profile_result_copy_version,
    snapshots.completed_at::text,
    snapshots.snapshot_data,
    snapshots.accuracy_feedback
  from public.match_taste_snapshots snapshots
  join public.match_profiles profiles on profiles.profile_id = snapshots.profile_id
`;

export async function createTasteSnapshot(anonymousId: string, nickname: string, answers: MatchAnswers) {
  const database = getMatchDatabase();
  const displayName = sanitizeMatchNickname(nickname);

  return database.begin(async (sql) => {
      const profiles = await sql<{ profile_id: string }[]>`
        insert into public.match_profiles (profile_id, anonymous_id, display_name)
        values (${randomUUID()}::uuid, ${anonymousId}::uuid, ${displayName})
        on conflict (anonymous_id) do update set display_name = excluded.display_name
        returning profile_id::text
      `;
      const profileId = profiles[0]?.profile_id;
      if (!profileId) throw new Error("MATCH_PROFILE_CREATE_FAILED");
      const previous = await sql<{ choices: Record<string, string> | null }[]>`
        select snapshot_data->'characterChoices' as choices from public.match_taste_snapshots
        where profile_id=${profileId}::uuid order by completed_at desc, snapshot_id desc limit 1`;

      await sql`
        select challenges.challenge_id
        from public.match_challenges challenges
        where challenges.owner_profile_id = ${profileId}::uuid
           or exists (
             select 1 from public.match_challenge_entries entries
             where entries.challenge_id = challenges.challenge_id
               and entries.challenger_profile_id = ${profileId}::uuid
           )
        for update
      `;
      await sql`update public.match_challenges set owner_nickname = ${displayName} where owner_profile_id = ${profileId}::uuid`;
      await sql`update public.match_challenge_entries set challenger_nickname = ${displayName}, updated_at = now() where challenger_profile_id = ${profileId}::uuid`;

      const snapshot = {
        ...buildTasteSnapshot({
          seed: questionSeed,
          answers,
          anonymousId,
          profileId,
          snapshotId: randomUUID(),
          publicProfileId: randomBytes(12).toString("base64url"),
        }),
        profileDisplayName: displayName,
        characterChoices: previous[0]?.choices ?? {},
      } as StoredSnapshot;

      await sql`
        insert into public.match_taste_snapshots (
          snapshot_id,
          profile_id,
          public_profile_id,
          test_version,
          question_set_version,
          profile_result_copy_version,
          completed_at,
          snapshot_data
        ) values (
          ${snapshot.snapshotId}::uuid,
          ${snapshot.profileId}::uuid,
          ${snapshot.publicProfileId},
          ${snapshot.testVersion},
          ${snapshot.questionSetVersion},
          ${snapshot.profileResultCopyVersion},
          ${snapshot.completedAt}::timestamptz,
          ${sql.json(snapshotData(snapshot))}
        )
      `;

    return snapshot;
  });
}

export async function getTasteSnapshot(publicProfileId: string) {
  const database = getMatchDatabase();
  const rows = await database.unsafe<SnapshotRow[]>(`${SNAPSHOT_SELECT} where snapshots.public_profile_id = $1 limit 1`, [publicProfileId]);
  return rows[0] ? withCurrentRecommendationTaste(storedSnapshot(rows[0]), undefined, true) : null;
}

/** Work details always follow this viewer's newest test and current recommendations. */
export async function getLatestTasteSnapshotForAnonymousId(anonymousId: string, read?: WorkReadContext) {
  const database = getMatchDatabase();
  const statement = `${SNAPSHOT_SELECT} where profiles.anonymous_id = $1::uuid order by snapshots.completed_at desc, snapshots.snapshot_id desc limit 1`;
  const rows = read ? await read.query<SnapshotRow[]>('taste_snapshot', statement, [anonymousId]) : await database.unsafe<SnapshotRow[]>(statement, [anonymousId]);
  return rows[0] ? withCurrentRecommendationTaste(storedSnapshot(rows[0]), read) : null;
}

export async function getTasteSnapshotById(snapshotId: string) {
  const database = getMatchDatabase();
  const rows = await database.unsafe<SnapshotRow[]>(`${SNAPSHOT_SELECT} where snapshots.snapshot_id = $1::uuid limit 1`, [snapshotId]);
  return rows[0] ? withCurrentRecommendationTaste(storedSnapshot(rows[0])) : null;
}

/** Batch the relationship avatars' live taste results, rather than two queries per person. */
export async function getTasteSnapshotsByIds(snapshotIds: string[], { latestForProfile = false }: { latestForProfile?: boolean } = {}): Promise<Record<string, StoredSnapshot>> {
  const ids = [...new Set(snapshotIds)];
  if (!ids.length) return {};
  const database = getMatchDatabase();
  const rows = await database.unsafe<SnapshotRow[]>(
    `${SNAPSHOT_SELECT} where snapshots.snapshot_id = any($1::uuid[])`,
    [database.array(ids)],
  );
  // Active relationships follow a profile's latest completed test, not the test
  // pinned when its invite was created. Historical public-result URLs stay pinned.
  const currentRows = latestForProfile && rows.length ? await database.unsafe<SnapshotRow[]>(`
    ${SNAPSHOT_SELECT} where snapshots.snapshot_id in (
      select distinct on (profile_id, question_set_version) snapshot_id
      from public.match_taste_snapshots
      where (profile_id, question_set_version) in (
        select profile_id, question_set_version from public.match_taste_snapshots
        where snapshot_id = any($1::uuid[])
      )
      order by profile_id, question_set_version, completed_at desc, snapshot_id desc
    )
  `, [database.array(ids)]) : rows;
  const profileIds = [...new Set(rows.map((row) => row.profile_id))];
  if (!profileIds.length) return {};
  const evidence = await database.unsafe<RecommendationVectorRow[]>(COLLECTION_EVIDENCE_SQL, [`{${profileIds.join(',')}}`]);
  const processed = currentRows.map((row) => applyCollectionTaste(
    storedSnapshot(row), evidence.filter(work => work.profile_id === row.profile_id).map(tasteWork), questionSeed,
  ) as StoredSnapshot);
  if (!latestForProfile) return Object.fromEntries(processed.map(snapshot => [snapshot.snapshotId, snapshot]));
  const byProfileVersion: Record<string, StoredSnapshot> = Object.fromEntries(processed.map(snapshot => [`${snapshot.profileId}:${snapshot.questionSetVersion}`, snapshot]));
  return Object.fromEntries(rows.flatMap(row => {
    const snapshot = byProfileVersion[`${row.profile_id}:${row.question_set_version}`];
    return snapshot ? [[row.snapshot_id, snapshot]] : [];
  }));
}

export async function getPublicTasteResult(publicProfileId: string) {
  const snapshot = await getTasteSnapshot(publicProfileId);
  return snapshot ? { ...toPublicTasteResult(snapshot), nickname: snapshot.profileDisplayName ?? null, characterStyle: characterStyleForSnapshot(snapshot) } : null;
}

/** Resolve result ownership and its one navigation destination in the same snapshot read.
 * Unlike the full challenge endpoint, this needs no participant counts or owner-taste reload.
 */
export async function getPublicTasteResultForViewer(publicProfileId: string, anonymousId: string | null) {
  const database = getMatchDatabase();
  const rows = await database.unsafe<Array<SnapshotRow & { active_challenge_code: string | null }>>(`
    select snapshot.*, case when snapshot.anonymous_id = $2::text then (
      select challenge_code from public.match_challenges
      where owner_profile_id = snapshot.profile_id::uuid and status = 'active'
      limit 1
    ) end as active_challenge_code
    from (${SNAPSHOT_SELECT} where snapshots.public_profile_id = $1 limit 1) snapshot
  `, [publicProfileId, anonymousId]);
  const row = rows[0];
  if (!row) return null;
  const snapshot = await withCurrentRecommendationTaste(storedSnapshot(row), undefined, true);
  const canManage = anonymousId !== null && row.anonymous_id.toLowerCase() === anonymousId.toLowerCase();
  return { ...toPublicTasteResult(snapshot), nickname: snapshot.profileDisplayName ?? null, characterStyle: characterStyleForSnapshot(snapshot), canManage,
    activeChallengeCode: canManage ? row.active_challenge_code : null };
}

export async function isTasteResultOwner(publicProfileId: string, anonymousId: string) {
  const database = getMatchDatabase();
  const rows = await database<{ is_owner: boolean }[]>`
    select exists (
      select 1
      from public.match_taste_snapshots snapshots
      join public.match_profiles profiles on profiles.profile_id = snapshots.profile_id
      where snapshots.public_profile_id = ${publicProfileId}
        and profiles.anonymous_id = ${anonymousId}::uuid
    ) as is_owner
  `;
  return Boolean(rows[0]?.is_owner);
}

export async function updateProfileNickname(publicProfileId: string, anonymousId: string, nickname: string, characterChoice?: { genreKey: string; style: string }) {
  const displayName = sanitizeMatchNickname(nickname);
  if (characterChoice && !isPersonaChoice(characterChoice.genreKey, characterChoice.style)) throw new Error("INVALID_CHARACTER_CHOICE");
  const database = getMatchDatabase();
  return database.begin(async (sql) => {
      const profiles = await sql<{ profile_id: string }[]>`
        select profiles.profile_id::text
        from public.match_profiles profiles
        join public.match_taste_snapshots snapshots on snapshots.profile_id = profiles.profile_id
        where snapshots.public_profile_id = ${publicProfileId}
          and profiles.anonymous_id = ${anonymousId}::uuid
        limit 1
        for update of profiles
      `;
      const profileId = profiles[0]?.profile_id;
      if (!profileId) throw new Error("RESULT_OWNER_MISMATCH");

      await sql`
        select challenges.challenge_id
        from public.match_challenges challenges
        where challenges.owner_profile_id = ${profileId}::uuid
           or exists (
             select 1 from public.match_challenge_entries entries
             where entries.challenge_id = challenges.challenge_id
               and entries.challenger_profile_id = ${profileId}::uuid
           )
        for update
      `;

      await sql`update public.match_profiles set display_name = ${displayName} where profile_id = ${profileId}::uuid`;
      // Profile lock serializes edits and retests. Update every pinned result so
      // old relationship links and new results use the same chosen identity.
      if (characterChoice) await sql`
        update public.match_taste_snapshots set snapshot_data=jsonb_set(snapshot_data, '{characterChoices}',
          coalesce(snapshot_data->'characterChoices', '{}'::jsonb) || ${sql.json({ [characterChoice.genreKey]: characterChoice.style })})
        where profile_id=${profileId}::uuid`;
      await sql`update public.match_challenges set owner_nickname = ${displayName} where owner_profile_id = ${profileId}::uuid`;
      await sql`update public.match_challenge_entries set challenger_nickname = ${displayName}, updated_at = now() where challenger_profile_id = ${profileId}::uuid`;
    return { nickname: displayName, ...(characterChoice ? { characterStyle: characterChoice.style } : {}) };
  });
}

export async function saveAccuracyFeedback(publicProfileId: string, anonymousId: string, feedback: AccuracyFeedback) {
  const database = getMatchDatabase();
  const rows = await database<{ public_profile_id: string }[]>`
    update public.match_taste_snapshots snapshots
    set accuracy_feedback = ${feedback}
    from public.match_profiles profiles
    where snapshots.profile_id = profiles.profile_id
      and snapshots.public_profile_id = ${publicProfileId}
      and profiles.anonymous_id = ${anonymousId}::uuid
    returning snapshots.public_profile_id
  `;
  return rows.length > 0;
}
