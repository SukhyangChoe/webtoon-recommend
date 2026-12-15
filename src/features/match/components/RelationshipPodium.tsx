import Image from "next/image";
import { personaImageFor } from "../config/personaImages.mjs";
import type { RelationshipPerson } from "./RelationshipMap";

export function RelationshipPodium({ entries, selectedId, busy, onSelect }: {
  entries: RelationshipPerson[];
  selectedId?: string;
  busy: boolean;
  onSelect: (entry: RelationshipPerson) => void;
}) {
  if (!entries.length) return null;
  // DOM and keyboard order stay in score order; CSS places second / first / third.
  return <section className="wm-relationship-podium" aria-label="나와 궁합이 가까운 상위 세 명">
    <div className="wm-podium-stage" data-count={entries.length}>
      {entries.map((entry, index) => {
        const image = personaImageFor(entry.genreKey, "sd", entry.characterStyle);
        return <div key={entry.entryId} className={`wm-podium-person wm-podium-person--${index + 1}${selectedId === entry.entryId ? " is-selected" : ""}`}>
          <button className="wm-podium-select" type="button" disabled={busy} onClick={() => onSelect(entry)} aria-label={`${entry.nickname}님과의 궁합 ${entry.score}%, 요약 보기`}>
            <span className="wm-podium-character"><Image src={image.src} alt="" width={240} height={240} sizes="(max-width: 360px) 170px, 210px" priority /></span>
            <span className="wm-podium-base" aria-hidden="true"><b>{entry.displayRank ?? entry.rank ?? index + 1}</b></span>
            <span className="wm-podium-caption"><strong title={entry.nickname}>{entry.nickname}{entry.isViewer ? " (나)" : ""}</strong><b>{entry.score}<small>%</small></b><span>{entry.sharedGenres.slice(0, 2).join(" · ") || "새로운 취향"}</span></span>
          </button>
        </div>;
      })}
    </div>
  </section>;
}
