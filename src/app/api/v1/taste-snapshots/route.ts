import { characterStyleForSnapshot } from '@/features/match/config/personaImages.mjs';
import { readMatchJson } from '@/features/match/server/requestBody';
import { matchJson } from '@/features/match/server/apiResponse';
import { isAnonymousId } from "@/features/match/storage/anonymousIdentity.mjs";
import { createTasteSnapshot } from "@/features/match/server/resultStore";
import { toMatchApiFailure } from "@/features/match/server/apiErrors";
import { toPublicTasteResult } from "@/features/match/engine/resultEngine.mjs";
import type { MatchAnswers } from "@/features/match/storage/draftTypes";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await readMatchJson(request)) as { anonymousId?: string; nickname?: string; answers?: MatchAnswers };
    if (!body.anonymousId || !isAnonymousId(body.anonymousId) || !body.nickname || !body.answers) {
      return matchJson(request, { error: "INVALID_TASTE_SNAPSHOT_INPUT" }, { status: 400 });
    }
    const snapshot = await createTasteSnapshot(body.anonymousId, body.nickname, body.answers);
    return matchJson(request,
      { publicProfileId: snapshot.publicProfileId, snapshotId: snapshot.snapshotId, result: { ...toPublicTasteResult(snapshot), nickname: snapshot.profileDisplayName ?? null, characterStyle: characterStyleForSnapshot(snapshot), accuracyFeedback: null } },
      { status: 201 },
    );
  } catch (error) {
    const failure = toMatchApiFailure(error, "TASTE_SNAPSHOT_BUILD_FAILED");
    return matchJson(request, { error: failure.error }, { status: failure.status });
  }
}
