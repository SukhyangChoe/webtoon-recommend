'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LibraryItem } from './PersonalLibrary';
import { lowRatingRecommendation } from '../config/collectionTastePolicy.mjs';
import { LowRatingRecommendationDialog } from './LowRatingRecommendationDialog';
import { MatchDialog } from './MatchDialog';
import { MatchIcon } from './MatchIcon';
import { ScrollingWorkTitle } from './ScrollingWorkTitle';
import { WorkCover } from './RecommendationWork';
import { WorkDetailLink } from './WorkDetailLink';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { recommendationGenreLabel } from '../config/recommendationPresentation.mjs';
import { LIBRARY_ENJOYMENT_AXES, LIBRARY_HIGHLIGHTS, LIBRARY_IMPRESSION_AXES } from '../config/libraryPolicy.mjs';
import { visibleLibraryHighlights } from '../config/libraryHighlights.mjs';
import { RECOMMENDATION_COMMENT_MAX_LENGTH } from '../config/recommendationPolicy.mjs';

const statuses = [['reading', '읽는 중'], ['finished', '다 봄'], ['paused', '잠시 쉼'], ['dropped', '중단']] as const;
function saveError(code: string) {
  return ({ RESULT_OWNER_MISMATCH: '내 컬렉션만 관리할 수 있어요.', OWNER_AUTH_REQUIRED: '내 결과를 만든 브라우저에서 열어주세요.', RECOMMENDATION_LIMIT_REACHED: '추천작은 최대 10편까지 등록할 수 있어요.', LOW_RATING_CONFIRMATION_REQUIRED: '별점이 변경됐어요. 낮은 별점 작품의 추천 여부를 다시 확인해 주세요.', WEBTOON_NOT_AVAILABLE: '지금은 이 작품을 등록할 수 없어요.' } as Record<string, string>)[code] ?? '저장하지 못했어요. 다시 시도해 주세요.';
}

export type CollectionRecordDraft = { record: LibraryItem; review: string; memoOpen: boolean; detailsOpen: boolean; scrollTop: number };

export function CollectionRecordEditor({ item, existing, endpoint, returnTo, publicProfileId, recommendationCount, restoredDraft, onOpenWork, onClose, onSaved }: {
  item: LibraryItem; existing: boolean; endpoint: string; returnTo: string; publicProfileId: string;
  recommendationCount: number; restoredDraft?: CollectionRecordDraft; onOpenWork: (draft: CollectionRecordDraft) => void; onClose: () => void; onSaved: (removed: boolean) => Promise<void>;
}) {
  const [record, setRecord] = useState(restoredDraft?.record ?? item);
  const [memoOpen, setMemoOpen] = useState(restoredDraft?.memoOpen ?? Boolean(item.privateMemo || item.privateMemoTitle));
  const [detailsOpen, setDetailsOpen] = useState(restoredDraft?.detailsOpen ?? false);
  const [allHighlights, setAllHighlights] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const memoPanel = useRef<HTMLElement>(null), memoTitle = useRef<HTMLInputElement>(null);
  const focusMemo = useRef(false);
  const [review, setReview] = useState(restoredDraft?.review ?? item.recommendationComment ?? '');
  const [confirmLowRating, setConfirmLowRating] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false), [discard, setDiscard] = useState(false);
  const inFlight = useRef(false), persistedRecommendation = useRef(item.recommended);
  const discardRef = useRef<HTMLDivElement>(null), feedbackRef = useRef<HTMLDivElement>(null);
  const revealDiscard = useCallback(() => {
    const confirmation = discardRef.current;
    confirmation?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    confirmation?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, []);
  useEffect(() => { if (discard) revealDiscard(); }, [discard, revealDiscard]);
  useEffect(() => { if (error || confirmDelete) feedbackRef.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }, [error, confirmDelete]);
  useEffect(() => {
    if (!memoOpen || !focusMemo.current) return;
    focusMemo.current = false;
    const frame = requestAnimationFrame(() => {
      memoPanel.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      memoTitle.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [memoOpen]);
  useEffect(() => {
    if (!restoredDraft) return;
    const frame = requestAnimationFrame(() => { if (bodyRef.current) bodyRef.current.scrollTop = restoredDraft.scrollTop; });
    return () => cancelAnimationFrame(frame);
  }, [restoredDraft]);
  const dirty = JSON.stringify(record) !== JSON.stringify(item) || review !== (item.recommendationComment ?? '');
  const finished = record.status === 'completed' || record.status === 'caught_up';
  const limitReached = recommendationCount >= 10 && !item.recommended && !record.recommended;
  const ratingFill = record.rating === null ? 0 : (record.rating - .5) / 4.5 * 100;
  const negativePoints = lowRatingRecommendation(record.rating);
  const pointsField = negativePoints ? 'drawbacks' : 'highlights';
  const selectedPoints = record[pointsField] ?? [];
  const highlightOptions = visibleLibraryHighlights(item.highlightOptions, selectedPoints, allHighlights);

  function close() {
    if (busy) return;
    if (dirty) { if (discard) revealDiscard(); else setDiscard(true); return; }
    onClose();
  }
  async function save(remove = false, confirmed = false) {
    if (inFlight.current) return;
    if (!remove && record.recommended && lowRatingRecommendation(record.rating) && (!item.recommended || item.rating !== record.rating) && !confirmed) { setConfirmLowRating(true); return; }
    if (remove && !confirmDelete) { setConfirmDelete(true); return; }
    inFlight.current = true; setBusy(true); setError('');
    let recordSaved = false;
    try {
      const anonymousId = ensureAnonymousId({ cookieText: document.cookie, storage: window.localStorage }).anonymousId;
      const response = await fetch(`${endpoint}/${encodeURIComponent(item.canonicalWebtoonId)}`, {
        method: remove ? 'DELETE' : 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ anonymousId, record, recommendationComment: review, removeRecommendation: persistedRecommendation.current && !record.recommended, ...(confirmed ? { lowRatingConfirmed: record.rating } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) throw Error(saveError(body.error));
      recordSaved = true;
      window.dispatchEvent(new CustomEvent('match-library-changed', { detail: { profileId: publicProfileId, tasteChanged: body.tasteChanged !== false } }));
      let membershipChanged = Boolean(body.recommendationRemoved || remove && persistedRecommendation.current);
      if (body.recommendationRemoved) persistedRecommendation.current = false;
      if (!remove && record.recommended !== persistedRecommendation.current) {
        const recommendation = await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/recommendations/${encodeURIComponent(item.canonicalWebtoonId)}`, {
          method: record.recommended ? 'POST' : 'DELETE', headers: { 'content-type': 'application/json' },
          // The server reads the public review just saved above; private memo stays in the library.
          body: JSON.stringify({ anonymousId, ...(confirmed ? { lowRatingConfirmed: record.rating } : {}) }),
        });
        const result = await recommendation.json();
        if (!recommendation.ok) throw Error(saveError(result.error));
        persistedRecommendation.current = record.recommended; membershipChanged = true;
      }
      window.dispatchEvent(new CustomEvent('match-recommendations-changed', { detail: { profileId: publicProfileId, membershipChanged } }));
      await onSaved(remove);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : '다시 시도해 주세요.';
      if (recordSaved) {
        window.dispatchEvent(new CustomEvent('match-recommendations-changed', { detail: { profileId: publicProfileId, membershipChanged: false } }));
        setError(`감상 기록은 저장했지만 추천 설정을 반영하지 못했어요. ${message}`);
      } else setError(message);
    } finally { inFlight.current = false; setBusy(false); }
  }
  function gauge(group: 'enjoyment' | 'impressions', key: string, value: number | null) {
    setRecord(previous => {
      const values = { ...previous[group] };
      if (value === null) delete values[key]; else values[key] = value;
      return { ...previous, [group]: values };
    });
  }
  return <><MatchDialog sheet className="wm-collection-record-dialog" titleId="wm-library-editor-title" onClose={close} busy={busy}>
    <form className={`wm-library-editor wm-collection-record-form${existing ? '' : ' is-add'}`} onSubmit={event => { event.preventDefault(); void save(); }}>
      <header className={existing ? "wm-collection-record-heading" : "wm-sr-only"}><h2 id="wm-library-editor-title">{existing ? '나의 기록' : '컬렉션에 담기'}</h2></header>
      <div ref={bodyRef} className="wm-collection-record-body">
        {discard ? <div ref={discardRef} className="wm-editor-discard" role="status"><p>변경한 감상 기록을 저장하지 않고 닫을까요?</p><div><button type="button" onClick={() => setDiscard(false)}>계속 작성</button><button type="button" onClick={onClose}>저장하지 않고 닫기</button></div></div> : null}
        <div className="wm-editor-work wm-collection-record-work"><WorkCover item={item} compact/><div><WorkDetailLink id={item.canonicalWebtoonId} returnTo={returnTo} onOpen={() => onOpenWork({ record, review, memoOpen, detailsOpen, scrollTop: bodyRef.current?.scrollTop ?? 0 })} className="wm-editor-work-title"><strong><ScrollingWorkTitle title={item.title}/></strong><MatchIcon name="chevron"/></WorkDetailLink><p>{recommendationGenreLabel(item.mainGenre)}</p></div></div>
        <fieldset disabled={busy}><legend className="wm-sr-only">감상 기록</legend>
          <div className="wm-collection-record-recommend"><div><MatchIcon name="thumbsUp"/><span id="wm-record-recommend-label">이 작품 추천하기</span>{limitReached ? <small>최대 10편</small> : null}</div><button type="button" role="switch" aria-labelledby="wm-record-recommend-label" aria-checked={record.recommended} disabled={limitReached} onClick={() => setRecord({ ...record, recommended: !record.recommended })}><span/></button></div>
          <div className="wm-collection-record-field">
            <div className="wm-collection-field-heading"><span id="wm-record-status-title">읽기 상태</span>{record.status ? <button type="button" onClick={() => setRecord({ ...record, status: null })}>선택 해제</button> : null}</div>
            <div className="wm-collection-status-pills" role="group" aria-labelledby="wm-record-status-title">{statuses.map(([value, text]) => <button key={value} type="button" aria-pressed={value === 'finished' ? finished : record.status === value} onClick={() => setRecord({ ...record, status: value === 'finished' ? (finished ? record.status : 'caught_up') : value })}>{text}</button>)}</div>
            {record.status === 'reading' ? <div className="wm-collection-episode wm-record-expansion"><label htmlFor="wm-library-episode">읽은 회차</label><input id="wm-library-episode" type="number" min="0" max="100000" step="1" value={record.episode ?? ''} onChange={event => setRecord({ ...record, episode: event.target.value === '' ? null : Number(event.target.value) })} placeholder="예: 42"/><span>화까지 (선택)</span></div> : null}
            {finished ? <div className="wm-collection-finish-scope" role="group" aria-label="다 본 범위">{[['caught_up', '최신화까지'], ['completed', '완결까지']].map(([value, text]) => <button key={value} type="button" aria-pressed={record.status === value} onClick={() => setRecord({ ...record, status: value })}><span aria-hidden="true">{record.status === value ? '◉' : '○'}</span>{text}</button>)}</div> : null}
          </div>
          <div className="wm-collection-record-field">
            <div className="wm-collection-field-heading wm-record-rating-heading"><label htmlFor="wm-library-rating">내 별점</label><div className="wm-record-rating-tools"><small>선택 · 0.5점 단위</small>{record.rating !== null ? <button type="button" onClick={() => setRecord({ ...record, rating: null })}>별점 지우기</button> : null}</div></div>
            <div className={`wm-collection-rating-input${record.rating === null ? ' is-unrated' : ''}`}>
              <input id="wm-library-rating" type="range" min=".5" max="5" step=".5" value={record.rating ?? 3} aria-valuetext={record.rating === null ? '미기록' : `${record.rating.toFixed(1)}점`} style={{ background: `linear-gradient(to right, ${record.rating === null ? '#ccdce1' : '#dca943'} ${ratingFill}%, #edf1f3 ${ratingFill}%)` }} onChange={event => setRecord({ ...record, rating: Number(event.target.value) })} onPointerUp={event => { if (record.rating === null) setRecord({ ...record, rating: Number(event.currentTarget.value) }); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setRecord({ ...record, rating: Number(event.currentTarget.value) }); } }}/>
              <output htmlFor="wm-library-rating">{record.rating === null ? '미기록' : `★ ${record.rating.toFixed(1)}`}</output>
            </div>
          </div>
          <div className="wm-record-detail-disclosure">
            <button type="button" className="wm-record-expand-link" aria-expanded={detailsOpen} aria-controls="wm-record-detail-panel" onClick={() => setDetailsOpen(!detailsOpen)}><MatchIcon name="sliders"/><span>{detailsOpen ? '세부 감상 접기' : '세부 감상 매기기'}</span><MatchIcon name="down"/></button>
          <div id="wm-record-detail-panel" className="wm-shelf-details wm-collection-record-details wm-record-expansion" hidden={!detailsOpen}>
            <h3>내가 좋았던 정도</h3><p>전체 별점과 별도로 기록해요.</p>{Object.entries(LIBRARY_ENJOYMENT_AXES).map(([key, text]) => <LibraryGauge key={key} id={`wm-enjoyment-${key}`} label={text} value={record.enjoyment[key]} onChange={value => gauge('enjoyment', key, value)}/>)}<div className="wm-shelf-scale"><span>아쉬웠어요</span><span>아주 좋았어요</span></div>
            <h3>느껴진 작품의 특징</h3><p>좋고 나쁨과는 별개인 내 인상이에요.</p>{Object.entries(LIBRARY_IMPRESSION_AXES).map(([key, text]) => <LibraryGauge key={key} id={`wm-impression-${key}`} label={text} value={record.impressions[key]} onChange={value => gauge('impressions', key, value)} endpoints={key === 'pace' ? ['느린 편', '빠른 편'] : ['사건 중심', '관계 중심']}/>)}
          </div>
          </div>
          <div className={`wm-collection-record-field wm-record-highlights${negativePoints ? ' is-negative' : ''}`}>
            <div className="wm-collection-field-heading"><span id="wm-library-highlights-title">{negativePoints ? '특히 안 좋았던 점' : '특히 좋았던 점'}</span><small>선택</small></div>
            <div className="wm-shelf-tags" role="group" aria-labelledby="wm-library-highlights-title">{highlightOptions.map(text => <button key={text} type="button" aria-pressed={selectedPoints.includes(text)} onClick={() => setRecord(previous => { const values=previous[pointsField]??[]; return { ...previous, [pointsField]: values.includes(text) ? values.filter(value => value !== text) : [...values, text] }; })}>{text}</button>)}</div>
            {!allHighlights && highlightOptions.length < LIBRARY_HIGHLIGHTS.length ? <button type="button" className="wm-record-highlight-more" onClick={() => setAllHighlights(true)}>다른 항목도 보기 <MatchIcon name="plus"/></button> : null}
          </div>
          <div className="wm-collection-record-field wm-record-review-card">
            <div className="wm-collection-field-heading"><label htmlFor="wm-library-review">작품 후기</label><span className="wm-record-review-public">공개</span></div>
            <p id="wm-library-review-help">추천 한마디와 함께 사용해요.</p>
            <textarea id="wm-library-review" aria-describedby="wm-library-review-help" rows={3} maxLength={RECOMMENDATION_COMMENT_MAX_LENGTH} value={review} onChange={event => setReview(event.target.value)} placeholder="다른 독자에게 이 작품을 소개해주세요."/><small className="wm-shelf-counter">{[...review].length} / {RECOMMENDATION_COMMENT_MAX_LENGTH}</small>
          </div>
          <div className="wm-record-memo-disclosure">
            <button type="button" className="wm-record-expand-link" aria-expanded={memoOpen} aria-controls="wm-record-memo-panel" onClick={() => { focusMemo.current = !memoOpen; setMemoOpen(!memoOpen); }}><MatchIcon name="edit"/><span>{memoOpen ? '나만의 메모 접기' : '나만의 메모 등록하기'}</span><small>비공개</small><MatchIcon name="down"/></button>
            {memoOpen ? <section ref={memoPanel} id="wm-record-memo-panel" className="wm-record-note-paper wm-record-expansion" aria-label="비공개 메모지">
              <div className="wm-record-note-heading"><MatchIcon name="eyeOff"/><span>나만 보는 메모</span></div>
              <label className="wm-sr-only" htmlFor="wm-library-memo-title">메모 제목</label><input ref={memoTitle} id="wm-library-memo-title" type="text" maxLength={60} value={record.privateMemoTitle ?? ''} onChange={event => setRecord({ ...record, privateMemoTitle: event.target.value })} placeholder="메모 제목 (선택)"/>
              <label className="wm-sr-only" htmlFor="wm-library-memo">나만의 메모</label><textarea id="wm-library-memo" rows={3} maxLength={1000} value={record.privateMemo} onChange={event => setRecord({ ...record, privateMemo: event.target.value })} placeholder="나중에 기억하고 싶은 이야기를 짧게 남겨보세요."/>
            </section> : null}
          </div>

        </fieldset>
        <div ref={feedbackRef}>{error ? <p role="alert" className="wm-editor-error">{error}</p> : null}{confirmDelete ? <p className="wm-editor-remove-note">컬렉션 기록과 공개 후기를 삭제하고 추천 목록에서도 빼요. 한 번 더 누르면 삭제돼요.</p> : null}</div>
      </div>
      <footer className={`wm-editor-actions wm-collection-record-footer${existing ? '' : ' is-add'}`}>{existing ? <button type="button" className="wm-collection-record-delete" disabled={busy} onClick={() => void save(true)}>{confirmDelete ? '컬렉션에서 삭제' : '기록 삭제'}</button> : null}<button className="match-button" disabled={busy}>{busy ? '저장 중…' : existing ? '저장' : '내 컬렉션에 담기'}</button></footer>
    </form>
  </MatchDialog>{confirmLowRating ? <LowRatingRecommendationDialog works={[{title:item.title,rating:record.rating}]} onClose={() => setConfirmLowRating(false)} onConfirm={() => {setConfirmLowRating(false);void save(false,true);}}/> : null}</>;
}

function LibraryGauge({ id, label, value, onChange, endpoints }: { id: string; label: string; value: number | undefined; onChange: (value: number | null) => void; endpoints?: [string, string] }) {
  const recorded = value !== undefined;
  return <div className="wm-shelf-gauge"><label htmlFor={id}>{label}</label><div className="wm-shelf-gauge-rail"><input id={id} type="range" min="1" max="5" step="1" value={value ?? 3} className={recorded ? '' : 'is-unrecorded'} aria-valuetext={recorded ? `${value}/5` : '선택 안 함'} onChange={event => onChange(Number(event.target.value))} onPointerUp={event => { if (!recorded) onChange(Number(event.currentTarget.value)); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onChange(Number(event.currentTarget.value)); } }}/>{endpoints ? <div className="wm-shelf-gauge-scale"><span>{endpoints[0]}</span><span>{endpoints[1]}</span></div> : null}</div><div className={`wm-shelf-gauge-value${recorded ? ' is-recorded' : ''}`}>{recorded ? <button type="button" aria-label={`${label} 값 지우기`} onClick={() => onChange(null)}>값 지우기</button> : null}<span aria-live="polite">{recorded ? `${value}/5` : '선택 안 함'}</span></div></div>;
}
