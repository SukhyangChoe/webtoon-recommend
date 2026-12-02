"use client";

import { MatchLoading } from './MatchLoading';

import { BackIcon } from '@/components/layout/BackIcon';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { WorkDetail, WorkFit } from '../server/workDetailStore';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { safeWorkReturnPath, workFitAxisBand } from '../config/workDetailPresentation.mjs';
import { WorkCover } from './RecommendationWork';
import { WorkFeatureIcon } from './WorkFeatureIcon';
import { MatchIcon } from './MatchIcon';
import { useWorkDetailSheet } from './useWorkDetailSheet';
import { WorkTasteTestButton } from './WorkTasteTestButton';
import { loadWorkResource } from '../api/loadWorkResource.mjs';
import { recommendationFitDisplayScore } from '../config/recommendationFitDisplay.mjs';
import { TasteAvoidanceWarning } from './TasteAvoidanceWarning';
import { FitScoreGuide } from './FitScoreGuide';
import { PlatformMark } from './PlatformMark';
import { MatchDialog } from './MatchDialog';
import { FIT_SCORE_GUIDE_BANDS } from '../config/recommendationFitDisplay.mjs';

type FitAxis = NonNullable<WorkDetail['fit']>['axes'][number];

export function WorkDetailView({ id, returnTo }: { id: string; returnTo?: string }) {
  const router = useRouter();
  const [work, setWork] = useState<WorkDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selectedAxis, setSelectedAxis] = useState<FitAxis | null>(null);
  const [slow, setSlow] = useState(false);
  const [fitLoading, setFitLoading] = useState(true);
  const [fitSlow, setFitSlow] = useState(false);
  const [fitError, setFitError] = useState('');
  const [fitRetry, setFitRetry] = useState(0);
  const infoRun = useRef(0);
  const [infoRevision, setInfoRevision] = useState(0);
  const workReady = Boolean(work && work.canonicalWebtoonId === id && !loading);
  const hasInfo = Boolean(work && (work.creators.length || work.mainGenreLabel || work.platform || work.statusLabel || work.ageRating));
  const hasReading = Boolean(work && (hasInfo || work.introduction || work.fit?.reasons.length || work.avoidanceWarnings?.length));
  const { stage, root, sheet, summary, header, body, info, footer, handle, openPanel } = useWorkDetailSheet(!loading && Boolean(work), 'reasons');
  const expanded = stage !== 'collapsed';
  const back = safeWorkReturnPath(returnTo);

  useEffect(() => {
    const revision = ++infoRun.current;
    const controller = new AbortController();
    const slowTimer = window.setTimeout(() => setSlow(true), 3000);
    let active = true;
    void loadWorkResource(`/api/v1/webtoons/${encodeURIComponent(id)}?view=info`, { signal: controller.signal, onRetry: () => { if (active) setSlow(true); } })
      .then(item => { if (active) {
        setWork({ ...item, fit: null, fitStatus: 'pending' } as WorkDetail); setError('');
        setFitLoading(true); setFitError(''); setFitSlow(false); setInfoRevision(revision);
      } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : '작품 정보를 불러오지 못했어요.'); })
      .finally(() => { window.clearTimeout(slowTimer); if (active) setLoading(false); });
    return () => { active = false; controller.abort(); window.clearTimeout(slowTimer); };
  }, [id, retry]);

  useEffect(() => {
    // Next's retained pages can reactivate effects: only the newly loaded work
    // revision may start fit loading, never an older restored page snapshot.
    if (!workReady || infoRevision !== infoRun.current) return;
    const controller = new AbortController();
    let active = true, anonymousId: string | undefined;
    const slowTimer = window.setTimeout(() => setFitSlow(true), 3000);
    try { anonymousId = ensureAnonymousId({ cookieText: document.cookie, storage: window.localStorage }).anonymousId; } catch { /* Public work details work without storage. */ }
    void loadWorkResource(`/api/v1/webtoons/${encodeURIComponent(id)}/fit`, { signal: controller.signal, headers: anonymousId ? { 'x-match-anonymous-id': anonymousId } : {}, onRetry: () => { if (active) setFitSlow(true); } })
      .then(item => { if (active) { setWork(previous => previous ? { ...previous, ...item as WorkFit } : previous); setFitError(''); } })
      .catch(() => { if (active) setFitError('핏점수를 불러오지 못했어요. 작품 정보는 계속 볼 수 있어요.'); })
      .finally(() => { window.clearTimeout(slowTimer); if (active) setFitLoading(false); });
    return () => { active = false; controller.abort(); window.clearTimeout(slowTimer); };
  }, [id, workReady, infoRevision, fitRetry]);

  function goBack() {
    try {
      const entry = JSON.parse(sessionStorage.getItem('wm-work-entry') ?? 'null');
      if (entry?.href === location.pathname + location.search && Date.now() - entry.at < 30 * 60 * 1000 && history.length > 1) {
        sessionStorage.removeItem('wm-work-entry'); router.back(); return;
      }
    } catch { /* Use the safe in-app fallback. */ }
    router.push(back);
  }

  const backControl = <button className="wm-work-back site-back-control" type="button" onClick={goBack} aria-label="이전 화면으로 돌아가기"><BackIcon /></button>;
  if (loading) return <main className="wm-work-page wm-work-state">{backControl}<MatchLoading message={slow ? '작품 정보를 불러오는 데 시간이 걸리고 있어요. 연결을 다시 확인하고 있어요.' : '작품을 불러오는 중…'} /><Link href={back}>이전 화면으로 돌아가기</Link></main>;
  if (error || !work) return <main className="wm-work-page wm-work-state">{backControl}<h1>{error || '작품을 찾지 못했어요.'}</h1><button type="button" onClick={() => { setLoading(true); setSlow(false); setFitLoading(true); setFitError(''); setFitSlow(false); setRetry(value => value + 1); }}>다시 시도</button><Link href={back}>이전 화면으로 돌아가기</Link></main>;

  const credits = work.creators.map(creator => `${creator.roles.join('·')}${creator.roles.length ? ' ' : ''}${creator.name}`).join(' · ');
  // Re-derive from raw data, never from legacy percent or a previously corrected score.
  const displayFitScore = recommendationFitDisplayScore(work.fit?.rawScore);
  const cta = work.officialUrl ? <a className="wm-work-watch" href={work.officialUrl} target="_blank" rel="noopener noreferrer">지금 바로 감상하기 <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></a> : null;

  return <main ref={root} className="wm-work-page" data-stage={stage}>
    {backControl}
    <div className="wm-work-hero">
      <div className="wm-work-cover-backdrop" aria-hidden="true"><WorkCover item={work} eager decorative /></div>
      <div className="wm-work-cover-foreground"><WorkCover item={work} eager /></div>
    </div>
    <button className="wm-work-cover-close" type="button" aria-label="표지를 눌러 작품 정보 접기" hidden={!expanded} />
    <section ref={sheet} className="wm-work-sheet" role={expanded ? 'dialog' : undefined} aria-modal={expanded ? false : undefined} aria-labelledby={expanded ? 'wm-work-detail-title' : undefined}>
      <button ref={handle} type="button" className="wm-work-grab" disabled={!hasReading && !hasInfo} aria-controls="wm-work-reading" aria-expanded={expanded} aria-label={expanded ? '누르거나 아래로 드래그하여 작품 정보 접기' : '누르거나 위로 드래그하여 작품 소개 열기'}><span /></button>
      <div className="wm-work-header-clip" aria-hidden={!expanded} inert={!expanded}><div ref={header}>
        <header className="wm-work-sheet-header"><div><WorkTitleMeta work={work} /><div className="wm-work-title-line"><h2 id="wm-work-detail-title" tabIndex={-1}>{work.title}</h2><PlatformMark platform={work.platform} officialUrl={work.officialUrl} /></div></div>{displayFitScore !== null ? <WorkFitBadge score={displayFitScore} /> : null}</header>
      </div></div>
      <div ref={body} className="wm-work-dialog-body" tabIndex={expanded ? 0 : -1} aria-label="작품 상세 세로 스크롤">
    <div ref={summary} className="wm-work-summary" aria-hidden={expanded} inert={expanded}>
      <div className="wm-work-summary-heading"><div className="wm-work-summary-title"><WorkTitleMeta work={work} /><div className="wm-work-title-line"><h1>{work.title}</h1><PlatformMark platform={work.platform} officialUrl={work.officialUrl} /></div></div>
        {displayFitScore !== null ? <WorkFitBadge score={displayFitScore} /> : fitLoading ? <div className="wm-work-fit wm-work-fit-pending" ><MatchLoading compact message="핏점수 확인 중…" /></div> : null}
      </div>
      <TasteAvoidanceWarning warnings={work.avoidanceWarnings ?? []} compact />
      {fitLoading && fitSlow ? <p className="wm-work-fit-note" role="status">핏점수 확인에 시간이 걸리고 있어요. 작품 정보는 먼저 볼 수 있어요.</p> : null}
      {fitError ? <div className="wm-work-fit-error" role="alert"><p>{fitError}</p><button type="button" onClick={() => { setFitLoading(true); setFitSlow(false); setFitError(''); setFitRetry(value => value + 1); }}>핏점수 다시 불러오기</button></div> : !fitLoading && displayFitScore === null ? work.fitStatus === 'test_required' ? <WorkTasteTestButton workId={id} returnTo={back} /> : <p className="wm-work-fit-note">비교할 취향 정보가 부족해 핏점수를 표시하지 않아요.</p> : null}
      {hasReading ? <button className="wm-work-open" type="button" onClick={() => openPanel('reasons')} aria-controls="wm-work-reading" aria-expanded={expanded}><strong>{work.fit?.reasons.length ? '잘 맞는 이유 보기' : '작품 소개 보기'}</strong><MatchIcon name="chevron" /></button> : null}
    </div>
    <div className="wm-work-reading" id="wm-work-reading" role="region" aria-labelledby="wm-work-detail-title" aria-hidden={!expanded} inert={!expanded}>
        <TasteAvoidanceWarning warnings={work.avoidanceWarnings ?? []} />
        {hasReading ? <div className="wm-work-sheet-page" id="wm-work-reasons">
          {work.introduction ? <section className="wm-work-section"><h3>{work.introductionKind === 'official' ? '작품 소개' : '어떤 작품인가요?'}</h3><p>{work.introduction}</p></section> : null}
          {work.fit ? <section className="wm-work-reasons"><h3>이런 점이 잘 맞아요</h3>
            {work.fit.axes?.length ? <div className="wm-work-axis-fits">{work.fit.axes.map(axis => <div key={axis.key} className={axis.score === null ? 'is-unavailable' : undefined} data-band={workFitAxisBand(axis.score)}>
              <button type="button" className="wm-work-axis-button" onClick={() => setSelectedAxis(axis)} aria-haspopup="dialog" aria-label={`${axis.label} ${axis.score === null ? '비교 정보 부족' : `${axis.score}점`} 근거 보기`}>
                <span className="wm-work-axis-heading"><span>{axis.label}<span className="wm-work-axis-hint" aria-hidden="true">?</span></span><strong>{axis.score === null ? '비교 정보 부족' : `${axis.score}점`}</strong></span>
                {axis.score === null ? null : <span className="wm-work-axis-track" role="meter" aria-label={`${axis.label} 핏점수`} aria-valuenow={axis.score} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${axis.score}%`}} /></span>}
              </button>
            </div>)}</div> : null}
            {work.fit.reasons.slice(0,3).map(item => <div className="wm-work-reason" key={item.key}><span><WorkFeatureIcon name={item.icon} /></span><div><strong>{item.label}</strong>{item.description ? <p>{item.description}</p> : null}</div></div>)}
          </section> : null}
          {hasInfo ? <section ref={info} className="wm-work-info wm-work-section" id="wm-work-info">
            <h3 tabIndex={-1}>작품 정보</h3><dl className="wm-work-facts">{work.platform?<div><dt>플랫폼</dt><dd>{work.platform}</dd></div>:null}{work.mainGenreLabel?<div><dt>장르</dt><dd>{work.mainGenreLabel}</dd></div>:null}{credits ? <div><dt>제작진</dt><dd>{credits}</dd></div> : null}{work.statusLabel ? <div><dt>연재 상태</dt><dd>{work.statusLabel}</dd></div> : null}{work.ageRating ? <div><dt>이용등급</dt><dd>{work.ageRating}</dd></div> : null}</dl>
          </section> : null}
        </div> : null}
      </div>
      </div>
    </section>
    {selectedAxis ? <WorkAxisEvidence axis={selectedAxis} onClose={() => setSelectedAxis(null)} /> : null}
    {cta ? <footer ref={footer} className="wm-work-action">{cta}</footer> : null}
  </main>;
}

function WorkTitleMeta({work}:{work:WorkDetail}) {
  return work.wellMade ? <div className="wm-work-title-meta">{work.wellMade?<span className="wm-work-badge wm-work-badge--quality"><span aria-hidden="true">👑</span>웰메이드</span>:null}</div> : null;
}

function WorkFitBadge({score}:{score:number}) {
  return <div className="wm-work-fit-group">{score >= 70 ? <TasteMedallion /> : null}<div className="wm-work-fit"><div><div className="wm-fit-label-row"><span>핏점수</span><FitScoreGuide /></div><strong>{score}<small>점</small></strong></div><div className="wm-work-fit-track" role="meter" aria-label="핏점수" aria-valuenow={score} aria-valuetext={`${score}점 / 100점`} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${score}%`}} /></div></div></div>;
}

function TasteMedallion() {
  const points = Array.from({length:24}, (_, index) => {
    const angle = index * Math.PI / 12 - Math.PI / 2, radius = index % 2 ? 21 : 24;
    return `${26 + Math.cos(angle) * radius},${25 + Math.sin(angle) * radius}`;
  }).join(' ');
  return <div className="wm-work-badge--taste wm-work-taste-seal" aria-label="내 취향에 잘 맞는 취향작">
    <svg viewBox="0 0 52 64" fill="none" aria-hidden="true"><path d="m13 39-3 23 16-7 16 7-3-23" fill="#007f91" /><path d="m16 42-2 14 12-5 12 5-2-14" fill="#6bd7dd" /><polygon points={points} fill="#e0faf7" stroke="#007f91" strokeWidth="1.5" /><circle cx="26" cy="25" r="17.5" stroke="#8bd6cd" /><path d="m22 14 3 3 6-7" stroke="#007f91" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <span>취향</span>
  </div>;
}

function WorkAxisEvidence({axis, onClose}:{axis:FitAxis; onClose:()=>void}) {
  const evidence = axis.evidence;
  const band = axis.score === null ? null : FIT_SCORE_GUIDE_BANDS.find(item => axis.score! >= item.min && axis.score! <= item.max);
  return <MatchDialog sheet titleId="wm-axis-evidence-title" onClose={onClose}><div className="wm-axis-evidence" data-band={workFitAxisBand(axis.score)}>
    <p className="wm-axis-evidence-eyebrow">내 취향 × 이 작품</p>
    <h2 id="wm-axis-evidence-title">{axis.label} 점수 근거</h2>
    <div className="wm-axis-evidence-score"><strong>{axis.score === null ? '비교 정보 부족' : `${axis.score}점`}</strong>{band ? <span>{band.label}</span> : null}</div>
    {evidence?.comparable ? <>
      <FitCalculationEvidence key={axis.key} evidence={evidence} />
    </> : <p className="wm-axis-evidence-note">{axis.score === null ? '내 취향 또는 작품에 이 축을 비교할 정보가 부족해요. 전체 핏점수에서는 이 축을 제외했어요.' : '이 축의 요소와 비중을 비교한 점수예요. 상세 근거를 불러오지 못했어요. 다시 열어 확인해 주세요.'}</p>}
  </div></MatchDialog>;
}

const shareFormatter = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });
function shareLabel(share:number) {
  return share > 0 && share < .001 ? '0.1% 미만' : `${shareFormatter.format(share * 100)}%`;
}

type CalculationComponent = {value:number;weight:number};
function FitCalculationEvidence({evidence}:{evidence:NonNullable<FitAxis['evidence']>}) {
  const components = evidence.components;
  const matches: Array<{label:string}> = evidence.matchingElements ?? [];
  if (!components) return <p className="wm-axis-evidence-note">계산 근거를 다시 불러와 주세요. 새로고침 후 확인할 수 있어요.</p>;
  return <section className="wm-fit-calculation" aria-label="축 점수의 두 계산 기준">
    <FitCalculationGauge label="주요 취향 일치" component={components.primary} kind="primary" />
    <FitCalculationGauge label="전체 비중 겹침" component={components.overlap} kind="overlap" />
    <details className="wm-fit-calculation-details"><summary><span>상세 보기</span><MatchIcon name="chevron" /></summary>
      <div className="wm-fit-calculation-expanded"><h3>주로 일치하는 취향</h3>
        {matches.length ? <ul>{matches.map(item => <li key={item.label}>{item.label}</li>)}</ul> : <p>{components.primary.value > 0 ? '공통 요소의 이름 정보가 없어요.' : '이 축에서 함께 나타나는 요소가 없어요.'}</p>}
        <p className="wm-fit-calculation-note">두 값을 70:30으로 반영한 뒤, 기존 핏점수 기준으로 환산해요.</p>
      </div>
    </details>
  </section>;
}

function FitCalculationGauge({label,component,kind}:{label:string;component:CalculationComponent;kind:'primary'|'overlap'}) {
  const percent = component.value * 100;
  return <div className={`wm-fit-calculation-gauge is-${kind}`}>
    <div className="wm-fit-calculation-label"><div><strong>{label}</strong><small>반영 {Math.round(component.weight * 100)}%</small></div><span>{shareLabel(component.value)}</span></div>
    <div className="wm-fit-calculation-track" role="meter" aria-label={label} aria-valuenow={percent} aria-valuetext={`${shareLabel(component.value)}, ${Math.round(component.weight * 100)}% 반영`} aria-valuemin={0} aria-valuemax={100}><span style={{width:`${percent}%`}} /></div>
  </div>;
}
