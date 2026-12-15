"use client";

import Image from 'next/image';
import { useState } from 'react';
import { PERSONA_STYLES, personaImageFor } from '../config/personaImages.mjs';
import { validateMatchNickname } from '../server/nickname.mjs';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { MatchDialog } from './MatchDialog';
import { MatchIcon } from './MatchIcon';

export function ProfileEditor({ publicProfileId, nickname, genreKey, characterStyle, onClose, onSaved }: {
  publicProfileId: string; nickname: string; genreKey: string; characterStyle: string;
  onClose: () => void; onSaved: (profile: { nickname: string; characterStyle: string }) => void;
}) {
  const [name, setName] = useState(nickname);
  const [style, setStyle] = useState(characterStyle);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const portrait = personaImageFor(genreKey, 'original', style);
  const sd = personaImageFor(genreKey, 'sd', style);
  const validation = validateMatchNickname(name);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!validation.valid || saving) return;
    setSaving(true); setError('');
    try {
      const identity = ensureAnonymousId({ cookieText: document.cookie, storage: window.localStorage });
      const response = await fetch(`/api/v1/results/${publicProfileId}/profile`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ anonymousId: identity.anonymousId, nickname: validation.nickname, genreKey, characterStyle: style }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error('프로필을 저장하지 못했어요. 다시 시도해 주세요.');
      onSaved({ nickname: body.nickname, characterStyle: body.characterStyle });
    } catch (reason) { setError(reason instanceof Error ? reason.message : '프로필을 저장하지 못했어요.'); }
    finally { setSaving(false); }
  }
  return <MatchDialog sheet titleId="wm-profile-title" onClose={onClose} busy={saving} className="wm-profile-dialog">
    <form onSubmit={save}>
      <header className="wm-profile-heading"><h2 id="wm-profile-title">내 프로필 편집</h2></header>
      <div className="wm-profile-content">
        <label className="wm-profile-name"><span>닉네임</span><input type="text" aria-label="닉네임" autoComplete="nickname" minLength={2} maxLength={20} value={name} onChange={event => setName(event.target.value)} disabled={saving} aria-describedby="wm-profile-name-guide" /><small id="wm-profile-name-guide">{validation.message}</small></label>
        <h3>내 캐릭터 고르기</h3>
        <div className="wm-profile-preview"><Image key={portrait.src} src={portrait.src} alt={portrait.alt} width={300} height={400} priority /></div>
        <div className="wm-profile-pair"><Image src={sd.src} alt={sd.alt} width={50} height={60} /><span>관계도에서도 같은 캐릭터로 보여요</span></div>
        <div className="wm-profile-options" role="group" aria-label="캐릭터 외형">
          {PERSONA_STYLES.map((choice: string, index: number) => {
            const image = personaImageFor(genreKey, 'original', choice);
            return <button key={choice} type="button" aria-pressed={style === choice} disabled={saving} className={style === choice ? 'is-selected' : ''} onClick={() => setStyle(choice)}>
              <Image src={image.src} alt="" width={110} height={140} /><span>{index ? `스타일 ${choice.toUpperCase()}` : '기본'}</span>{style === choice ? <i aria-hidden="true"><MatchIcon name="check" /></i> : null}
            </button>;
          })}
        </div>
        {error ? <p className="wm-profile-error" role="alert">{error}</p> : null}
      </div>
      <footer className="wm-profile-footer"><button className="match-button" type="submit" disabled={saving || !validation.valid}>{saving ? '저장 중…' : '이 프로필로 저장'}</button></footer>
    </form>
  </MatchDialog>;
}
