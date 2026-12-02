"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BackIcon } from '@/components/layout/BackIcon';
import { MatchLoading } from './MatchLoading';
import { MatchIcon } from './MatchIcon';
import { WorkCover, type RecommendationWorkItem } from './RecommendationWork';
import { RecommendationEditor } from './RecommendationEditor';
import { isRecommendationRegistrationBlocked } from '../config/recommendationPolicy.mjs';
import { WorkSearchDropdown, WorkSearchResultContent } from './WorkSearchResults';
import { LibraryTabs } from './LibraryTabs';
import { CollectionHeader } from './CollectionHeader';
import { useCollectionCounts } from './CollectionCounts';
import { useWorkSearchDropdown } from './useWorkSearchDropdown';
import { recommendationManagerHref, recommendationReturnLabel, recommendationReturnPath } from '../config/recommendationOnboarding.mjs';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { useRecommendationReorder } from './useRecommendationReorder';

type Webtoon = RecommendationWorkItem & { recommendationRegistrationBlocked?: boolean };

export function RecommendationManager({ publicProfileId, returnTo, initialSelected, initialLoadFailed = false }: {
  publicProfileId: string; returnTo?: string; initialSelected: Webtoon[]; initialLoadFailed?: boolean;
}) {
  const destination = recommendationReturnPath(returnTo, publicProfileId);
  const returnLabel = recommendationReturnLabel(destination);
  const managerHref = recommendationManagerHref(publicProfileId, returnTo);
  const [selected, setSelected] = useState<Webtoon[]>(initialSelected);
  const { counts, updateCounts } = useCollectionCounts(publicProfileId);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Webtoon[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<{ item: Webtoon; mode: 'add' | 'edit' } | null>(null);
  const [orderSaving,setOrderSaving] = useState(false);
  const orderPending = useRef(false);
  const searchAnchor = useWorkSearchDropdown(searchOpen, () => setSearchOpen(false));
  const searchInput = useRef<HTMLInputElement>(null);
  const searchController = useRef<AbortController | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const resetAfterAdd = useRef(false);
  const libraryTitle = useRef<HTMLHeadingElement>(null);
  const {list:collection,dragging} = useRecommendationReorder(selected,initialLoadFailed||orderSaving||Boolean(editor),applyOrder,saveOrder);

  function applyOrder(ids:string[]) {
    setSelected(previous=>ids.flatMap(id=>{const item=previous.find(work=>work.canonicalWebtoonId===id);return item?[item]:[];}));
  }
  async function saveOrder(ids:string[],previous:string[]) {
    if(orderPending.current)return;
    orderPending.current=true;setOrderSaving(true);setMessage('');setNotice('');
    let anonymousId:string|undefined;
    try {
      anonymousId=ensureAnonymousId({cookieText:document.cookie,storage:window.localStorage}).anonymousId;
      const response=await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/recommendation-order`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({anonymousId,canonicalWebtoonIds:ids})});
      const body=await response.json();
      if(!response.ok||!Array.isArray(body.items))throw Error(body.error==='RECOMMENDATION_ORDER_CHANGED'?'다른 화면에서 목록이 바뀌었어요. 최신 목록을 확인해 주세요.':'순서를 저장하지 못했어요. 다시 시도해 주세요.');
      setSelected(body.items);setNotice('추천작 순서를 저장했어요.');
      window.dispatchEvent(new CustomEvent('match-recommendations-changed',{detail:{profileId:publicProfileId,count:body.items.length,membershipChanged:false}}));
    } catch(error) {
      applyOrder(previous);setMessage(error instanceof Error?error.message:'순서를 저장하지 못했어요.');
      try {
        if(!anonymousId)throw Error('OWNER_AUTH_REQUIRED');
        const response=await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/recommendations`,{headers:{'x-match-anonymous-id':anonymousId},cache:'no-store'});
        const body=await response.json();if(response.ok&&Array.isArray(body.items))setSelected(body.items);
      } catch { /* Keep the last local list; a failed reorder never changes membership. */ }
    } finally { orderPending.current=false;setOrderSaving(false); }
  }

  useEffect(() => {
    if (counts.totalCount !== null) return;
    const controller=new AbortController();
    const anonymousId=ensureAnonymousId({cookieText:document.cookie,storage:window.localStorage}).anonymousId;
    void fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/library`,{headers:{'x-match-anonymous-id':anonymousId},cache:'no-store',signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error('LIBRARY_LOAD_FAILED');const body=await response.json();if(!Array.isArray(body.items))throw Error('LIBRARY_LOAD_FAILED');if(!controller.signal.aborted)updateCounts({totalCount:body.items.length});})
      .catch(()=>{ /* Keep an unknown count instead of displaying an empty collection. */ });
    return()=>controller.abort();
  },[publicProfileId,counts.totalCount,updateCounts]);
  useEffect(() => () => searchController.current?.abort(), []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function changeQuery(value: string) {
    searchController.current?.abort(); searchController.current = null;
    setQuery(value); setResults([]); setSearched(false); setSearching(false); setSearchOpen(false);
  }
  function closeSearch() {
    setSearchOpen(false); searchInput.current?.focus({ preventScroll: true });
  }
  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (!query.trim() || searching) return;
    setSearching(true); setSearched(false); setSearchOpen(true); setSearchTerm(query.trim()); setResults([]); setMessage('');
    searchController.current?.abort();
    const controller = new AbortController(); searchController.current = controller;
    try {
      const anonymousId=ensureAnonymousId({cookieText:document.cookie,storage:window.localStorage}).anonymousId;
      const response = await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/library?q=${encodeURIComponent(query.trim())}`, {
        headers:{'x-match-anonymous-id':anonymousId},
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), cache: 'no-store',
      });
      const body = await response.json();
      if (controller.signal.aborted || searchController.current !== controller) return;
      if (!response.ok || !Array.isArray(body.items)) throw Error('SEARCH_FAILED');
      setResults(body.items.filter((item: Webtoon) => !isRecommendationRegistrationBlocked(item))); setSearched(true);
    } catch {
      if (controller.signal.aborted || searchController.current !== controller) return;
      setSearchOpen(false); setMessage('작품을 검색하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      if (searchController.current === controller) { searchController.current = null; setSearching(false); }
    }
  }
  function openEditor(item: Webtoon, trigger: HTMLElement, fromSearch = false) {
    if (initialLoadFailed || orderSaving || dragging) return;
    const existing = selected.find(work => work.canonicalWebtoonId === item.canonicalWebtoonId);
    if (!existing && (selected.length >= 10 || isRecommendationRegistrationBlocked(item))) return;
    returnFocus.current = fromSearch ? searchInput.current : trigger;
    setSearchOpen(false); setMessage(''); setNotice('');
    setEditor({ item: existing ?? item, mode: existing ? 'edit' : 'add' });
  }
  function closeEditor() {
    const added = resetAfterAdd.current;
    resetAfterAdd.current = false;
    setEditor(null);
    requestAnimationFrame(() => {
      if (added) {
        // Restore focus without reopening the mobile keyboard, after modal cleanup.
        libraryTitle.current?.focus({ preventScroll: true });
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        return;
      }
      const target = returnFocus.current?.isConnected ? returnFocus.current : searchInput.current;
      target?.focus({ preventScroll: true });
    });
  }

  return <main className="match-page match-recommendation-manager wm-screen wm-manager-screen wm-library-manager">
    <nav className="wm-local-nav" aria-label="추천작 관리 화면 이동"><Link className="site-back-control" href={destination} aria-label={`${returnLabel}${destination.startsWith('/match/c/') ? '으로' : '로'} 돌아가기`}><BackIcon /></Link></nav>
    <div className="wm-library-toolbar">
    <CollectionHeader publicProfileId={publicProfileId} titleRef={libraryTitle} />
    <LibraryTabs publicProfileId={publicProfileId} active="recommendations" recommendationsHref={managerHref} totalCount={counts.totalCount} recommendationCount={initialLoadFailed?null:selected.length} />
    <section className="wm-manager-section wm-search-section" aria-labelledby="wm-library-search-title">
      <h2 id="wm-library-search-title" className="wm-sr-only">작품 검색</h2>
      <div ref={searchAnchor} className="wm-manager-search-anchor" onKeyDown={event => {
        if (event.key === 'Escape' && searchOpen) { event.preventDefault(); event.stopPropagation(); closeSearch(); }
      }}>
        <form className="wm-search-form" onSubmit={search}>
          <div className="wm-search-input"><MatchIcon name="search" /><input ref={searchInput} type="search" value={query} onChange={event => changeQuery(event.target.value)} onClick={() => { if (searched || searching) setSearchOpen(true); }} onKeyDown={event => {
            if (event.key !== 'ArrowDown' || !searched && !searching) return;
            event.preventDefault(); setSearchOpen(true);
            requestAnimationFrame(() => searchAnchor.current?.querySelector<HTMLButtonElement>('[data-search-work]:not(:disabled)')?.focus());
          }} placeholder="컬렉션에서 추천할 작품 찾기" aria-label="컬렉션에서 추천할 웹툰 검색" aria-controls={searchOpen ? 'wm-manager-search-results' : undefined} aria-haspopup="dialog" />{query ? <button type="button" aria-label="검색어 지우기" onClick={() => { changeQuery(''); searchInput.current?.focus(); }}>×</button> : null}</div>
          <button className="match-button" type="submit" aria-haspopup="dialog" aria-controls={searchOpen ? 'wm-manager-search-results' : undefined} aria-expanded={searchOpen} disabled={searching || !query.trim()}>{searching ? '검색 중' : '검색'}</button>
        </form>
        {searchOpen ? <WorkSearchDropdown id="wm-manager-search-results" titleId="wm-search-dropdown-title" loading={searching} count={searched ? results.length : undefined} onClose={closeSearch}>
            {searching ? <MatchLoading message="추천할 작품을 찾고 있어요…" /> : null}
            {searched && results.length ? <ul className="wm-library-search-results">{results.map(item => {
              const added = selected.some(work => work.canonicalWebtoonId === item.canonicalWebtoonId);
              return <li key={item.canonicalWebtoonId}><button data-search-work className="wm-search-result" type="button" disabled={initialLoadFailed || !added && selected.length >= 10} aria-label={`${item.title} ${added ? '추천 한마디 수정' : '추천작 담기'}`} onClick={event => openEditor(item, event.currentTarget, true)}>
                <WorkSearchResultContent item={item} recommended={added} action={added ? 'edit' : 'add'} />
              </button></li>;
            })}</ul> : searched && !searching ? <p className="wm-empty">내 컬렉션에 ‘{searchTerm}’ 작품이 없어요.<br /><Link href={`/match/result/${publicProfileId}/library`}>컬렉션에 작품 담기</Link></p> : null}
        </WorkSearchDropdown> : null}
      </div>
      <span className="wm-sr-only" role="status">{searched ? `검색 결과 ${results.length}편. 작품을 누르면 추천 한마디를 작성할 수 있어요.` : ''}</span>
    </section>
    </div>
    <section className="wm-manager-section wm-library-collection" aria-labelledby="wm-library-title">
      <span id="wm-library-order-help" className="wm-sr-only">표지를 길게 누르거나 이동 손잡이를 끌어 순서를 바꿀 수 있어요. 손잡이에서 방향키로도 이동할 수 있어요.</span>
      {initialLoadFailed ? <p className="wm-load-error" role="alert">추천작을 불러오지 못했어요. 기존 목록을 보호하기 위해 수정을 잠시 막았어요. <button type="button" onClick={() => window.location.reload()}>다시 불러오기</button></p> : selected.length ? <ol ref={collection} className="wm-library-grid" aria-busy={orderSaving}>
        {selected.map(item => <li key={item.canonicalWebtoonId} data-reorder-id={item.canonicalWebtoonId} className={`${!item.recommendationComment?.trim()?'is-comment-missing ':''}${dragging===item.canonicalWebtoonId?'is-reordering':''}`}>
          <button type="button" disabled={orderSaving} aria-label={`${item.title} 추천작 편집`} title={item.title} onClick={event => openEditor(item, event.currentTarget)}><span className="wm-library-cover-wrap"><WorkCover item={item} sizes="(max-width: 540px) 30vw, 160px" decorative /></span></button>
          <div className="wm-library-item-title-row"><button type="button" className="wm-library-title-edit" disabled={orderSaving} aria-label={`${item.title} 추천 수정`} title={item.title} onClick={event=>openEditor(item,event.currentTarget)}><span className="wm-library-work-title">{item.title}</span></button>{selected.length>1?<button type="button" data-reorder-handle className="wm-library-drag-handle" disabled={orderSaving} aria-label={`${item.title} 순서 변경`} aria-describedby="wm-library-order-help"><MatchIcon name="grip" /></button>:null}</div>
          {!item.recommendationComment?.trim()?<button type="button" className="wm-library-comment-needed" disabled={orderSaving} aria-label={`${item.title} 추천 한마디 입력`} onClick={event=>openEditor(item,event.currentTarget)}><b aria-hidden="true">!</b><span>추천 한마디</span></button>:null}
        </li>)}
      </ol> : <div className="wm-library-empty"><span className="wm-library-empty-icon" aria-hidden="true"><MatchIcon name="book" /></span><p>등록한 추천작이 없어요.</p></div>}
      <p className="wm-library-footnote">최대 10편까지 저장할 수 있어요.</p>
    </section>
    {message || notice ? <div className={`wm-floating-toast${message ? ' is-error' : ''}`} role={message ? 'alert' : 'status'}><span>{message || notice}</span><button type="button" aria-label="알림 닫기" onClick={() => { setMessage(''); setNotice(''); }}>×</button></div> : null}
    {editor ? <RecommendationEditor key={editor.item.canonicalWebtoonId} item={editor.item} mode={editor.mode} publicProfileId={publicProfileId} returnTo={managerHref} confirmUnsaved onClose={closeEditor} onSaved={items => {
      resetAfterAdd.current = editor.mode === 'add';
      setSelected(items); setMessage('');
      setNotice(items.length < selected.length ? '추천 목록에서 뺐어요. 컬렉션 기록과 후기는 그대로예요.' : editor.mode === 'add' ? '추천작에 담았어요.' : '컬렉션 후기와 추천 한마디를 함께 저장했어요.');
    }} /> : null}
  </main>;
}
