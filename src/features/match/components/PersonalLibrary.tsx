'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackIcon } from '@/components/layout/BackIcon';
import { WorkCover, type RecommendationWorkItem } from './RecommendationWork';
import { WorkSearchDropdown, WorkSearchResultContent } from './WorkSearchResults';
import { useWorkSearchDropdown } from './useWorkSearchDropdown';
import { lowRatingRecommendation } from '../config/collectionTastePolicy.mjs';
import { LowRatingRecommendationDialog } from './LowRatingRecommendationDialog';
import { MatchDialog } from './MatchDialog';
import { MatchIcon } from './MatchIcon';
import { CollectionHeader } from './CollectionHeader';
import { CollectionShelf } from './CollectionShelf';
import { CollectionRecordEditor, type CollectionRecordDraft } from './CollectionRecordEditor';
import { ScrollingWorkTitle } from './ScrollingWorkTitle';
import { useCollectionCounts } from './CollectionCounts';
import { useRecommendationReorder } from './useRecommendationReorder';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { recommendationReturnPath, recommendationReturnLabel } from '../config/recommendationOnboarding.mjs';
import { workDetailHref } from '../config/workDetailPresentation.mjs';
import { LIBRARY_STATUSES } from '../config/libraryPolicy.mjs';

export type LibraryItem=RecommendationWorkItem & {platform?:string;status:string|null;rating:number|null;episode:number|null;privateMemo:string;privateMemoTitle?:string;enjoyment:Record<string,number>;impressions:Record<string,number>;highlights:string[];drawbacks?:string[];highlightOptions?:string[];recommended:boolean};
const identity=()=>ensureAnonymousId({cookieText:document.cookie,storage:window.localStorage}).anonymousId;
const label=(labels:Record<string,string>,key:string|null)=>key?labels[key]??'상태 미기록':'상태 미기록';
const newRecord=(item:RecommendationWorkItem):LibraryItem=>({...item,status:'reading',rating:null,episode:null,privateMemo:'',privateMemoTitle:'',enjoyment:{},impressions:{},highlights:[],drawbacks:[],recommended:false});
function errorMessage(code:string){return ({RESULT_OWNER_MISMATCH:'내 컬렉션만 관리할 수 있어요.',OWNER_AUTH_REQUIRED:'내 결과를 만든 브라우저에서 열어주세요.',LIBRARY_ENTRY_REQUIRED:'먼저 내 컬렉션에 담아주세요.',RECOMMENDATION_LIMIT_REACHED:'추천작은 최대 10편까지 등록할 수 있어요.',RECOMMENDATION_ALREADY_EXISTS:'이미 추천작에 등록되어 있어요.',LOW_RATING_CONFIRMATION_REQUIRED:'별점이 변경됐어요. 작품 기록을 다시 열어 추천 여부를 확인해 주세요.',WEBTOON_NOT_AVAILABLE:'지금은 이 작품을 등록할 수 없어요.'} as Record<string,string>)[code]??'저장하지 못했어요. 다시 시도해 주세요.';}
const readingOptions=[['all','전체'],['reading','읽는 중'],['finished','다 봄'],['paused','쉬는 중'],['dropped','중단'],['unrecorded','상태 미기록']];
const matchesStatus=(item:LibraryItem,filter:string)=>filter==='all'||filter==='finished'&&['completed','caught_up'].includes(item.status??'')||filter==='unrecorded'&&item.status===null||item.status===filter;

function RecommendMark(){return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M7 10h-4v11h4m0-11 5-7c1-1 3 0 3 2l-1 5h5a2 2 0 0 1 2 2l-2 7a3 3 0 0 1-3 2H7V10Z"/></svg>;}

export function PersonalLibrary({publicProfileId,initialAddOpen=false,initialView='display',initialRecommendationsOnly=false,returnTo}:{publicProfileId:string;initialAddOpen?:boolean;initialView?:'display'|'gallery';initialRecommendationsOnly?:boolean;returnTo?:string}){
  const [items,setItems]=useState<LibraryItem[]>([]),[order,setOrder]=useState<string[]>([]),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
  const [query,setQuery]=useState(''),[results,setResults]=useState<RecommendationWorkItem[]>([]),[searching,setSearching]=useState(false),[searchOpen,setSearchOpen]=useState(false);
  const [restoredShelfId,setRestoredShelfId]=useState<string>();
  const restoreTop=useRef<number|null>(null);
  const restoreEditor=useRef<{item:LibraryItem;draft:CollectionRecordDraft}|null>(null);
  const [editorDraft,setEditorDraft]=useState<CollectionRecordDraft>();
  const [addOpen,setAddOpen]=useState(initialAddOpen),[view,setView]=useState(initialView),[onlyRecs,setOnlyRecs]=useState(initialRecommendationsOnly);
  const [filter,setFilter]=useState('all'),[pickerOpen,setPickerOpen]=useState(false),[editor,setEditor]=useState<LibraryItem|null>(null),[notice,setNotice]=useState(''),[pending,setPending]=useState<string|null>(null);
  const [lowRatingAction,setLowRatingAction]=useState<{works:LibraryItem[];bulk:boolean}|null>(null);
  const [selecting,setSelecting]=useState(false),[selection,setSelection]=useState<Set<string>>(new Set()),[reordering,setReordering]=useState(false);
  const searchAnchor=useWorkSearchDropdown(searchOpen,()=>setSearchOpen(false));
  const pickerRef=useRef<HTMLDivElement>(null),tabsRef=useRef<HTMLDivElement>(null),titleRef=useRef<HTMLHeadingElement>(null);
  const searchController=useRef<AbortController|null>(null),searchGeneration=useRef(0),mutation=useRef(false);
  const addButton=useRef<HTMLButtonElement>(null),returnFocus=useRef<HTMLElement|null>(null);
  const {updateCounts}=useCollectionCounts(publicProfileId);
  const path=`/match/result/${publicProfileId}/library`,endpoint=`/api/v1/results/${encodeURIComponent(publicProfileId)}/library`;
  const managementPath=initialRecommendationsOnly?`/match/result/${publicProfileId}/recommendations${returnTo?`?${new URLSearchParams({returnTo})}`:''}`:path;
  const recommendationsEndpoint=`/api/v1/results/${encodeURIComponent(publicProfileId)}/recommendations`;
  const destination=recommendationReturnPath(returnTo,publicProfileId);
  const fetchRecords=useCallback(async(signal?:AbortSignal)=>{
    const headers={'x-match-anonymous-id':identity()};
    const responses=await Promise.all([fetch(endpoint,{headers,cache:'no-store',signal}),fetch(recommendationsEndpoint,{headers,cache:'no-store',signal})]);
    const bodies=await Promise.all(responses.map(response=>response.json()));
    if(responses.some((response,i)=>!response.ok||!Array.isArray(bodies[i].items)))throw Error('LIBRARY_LOAD_FAILED');
    return {items:bodies[0].items as LibraryItem[],order:(bodies[1].items as RecommendationWorkItem[]).map(item=>item.canonicalWebtoonId)};
  },[endpoint,recommendationsEndpoint]);
  const applyRecords=useCallback((data:{items:LibraryItem[];order:string[]})=>{setItems(data.items);setOrder(data.order);setFailed(false);},[]);
  async function load(){applyRecords(await fetchRecords());}
  useEffect(()=>{const controller=new AbortController();void fetchRecords(controller.signal).then(data=>{if(!controller.signal.aborted)applyRecords(data);}).catch(()=>{if(!controller.signal.aborted)setFailed(true);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[fetchRecords,applyRecords]);
  useEffect(()=>{if(!loading&&!failed)updateCounts({totalCount:items.length,recommendationCount:items.filter(item=>item.recommended).length});},[items,loading,failed,updateCounts]);
  useEffect(()=>{
    const saved=window.history.state?.webtoonCollection;
    const traversal=window.history.state?.webtoonMatchManagerWorkReturn;
    if(!traversal||saved?.profileId!==publicProfileId)return;
    if(typeof traversal.top==='number')restoreTop.current=traversal.top;
    const entry=saved.editorReturn;
    if(entry?.from===window.location.pathname+window.location.search&&typeof entry.item?.canonicalWebtoonId==='string'&&entry.item.canonicalWebtoonId===entry.draft?.record?.canonicalWebtoonId&&traversal.href===workDetailHref(entry.item.canonicalWebtoonId,managementPath))restoreEditor.current=entry;
    const frame=requestAnimationFrame(()=>{
      if(saved.view==='display'||saved.view==='gallery')setView(saved.view);
      if(typeof saved.onlyRecs==='boolean')setOnlyRecs(saved.onlyRecs);
      if(readingOptions.some(([key])=>key===saved.filter))setFilter(saved.filter);
      if(typeof saved.selectedId==='string')setRestoredShelfId(saved.selectedId);
    });
    return()=>cancelAnimationFrame(frame);
  },[publicProfileId,managementPath]);
  useEffect(()=>{
    if(loading||restoreTop.current===null)return;
    let second=0;const frame=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{
      if(restoreTop.current!==null)window.scrollTo({top:restoreTop.current,behavior:'instant'});restoreTop.current=null;
    });});return()=>{cancelAnimationFrame(frame);cancelAnimationFrame(second);};
  },[loading]);
  useEffect(()=>{
    if(loading||failed||!restoreEditor.current)return;
    const entry=restoreEditor.current;
    const frame=requestAnimationFrame(()=>{restoreEditor.current=null;setAddOpen(false);setEditorDraft(entry.draft);setEditor(entry.item);});
    return()=>cancelAnimationFrame(frame);
  },[loading,failed]);
  useEffect(()=>()=>searchController.current?.abort(),[]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    if(!pickerOpen)return;
    const outside=(event:PointerEvent)=>{if(!pickerRef.current?.contains(event.target as Node))setPickerOpen(false);};
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){setPickerOpen(false);pickerRef.current?.querySelector('button')?.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&pickerRef.current?.contains(event.target as Node)){event.preventDefault();const options=Array.from(pickerRef.current.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'));const index=options.indexOf(document.activeElement as HTMLButtonElement);const next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
  },[pickerOpen]);
  function switchView(next:'display'|'gallery'){
    setView(next);setPickerOpen(false);setReordering(false);setSelecting(false);setSelection(new Set());
    // Local tabs retain records and scroll positions; only the panels move.
    const top=tabsRef.current?.getBoundingClientRect().top??0;
    if(top<60)window.scrollBy({top:top-70,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  async function search(event:React.FormEvent){
    event.preventDefault();if(!query.trim())return;
    searchController.current?.abort();const controller=new AbortController();searchController.current=controller;const generation=++searchGeneration.current;
    setSearching(true);setSearchOpen(true);setResults([]);
    try{const response=await fetch(`/api/v1/webtoons/search?scope=catalog&q=${encodeURIComponent(query.trim())}`,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),cache:'no-store'});const body=await response.json();if(!response.ok||!Array.isArray(body.items))throw Error();if(generation===searchGeneration.current)setResults(body.items);}
    catch{if(!controller.signal.aborted){setSearchOpen(false);setNotice('작품을 찾지 못했어요. 다시 검색해 주세요.');}}
    finally{if(generation===searchGeneration.current)setSearching(false);}
  }
  async function writeRecommendation(item:LibraryItem,recommended:boolean,confirmed=false){
    const response=await fetch(`${recommendationsEndpoint}/${encodeURIComponent(item.canonicalWebtoonId)}`,{method:recommended?'POST':'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({anonymousId:identity(),...(confirmed?{lowRatingConfirmed:item.rating}:{})})});
    const body=await response.json();if(!response.ok||!Array.isArray(body.items))throw Error(errorMessage(body.error));
    // A one-work action must not replace other covers' state from the public
    // projection (which can omit archived works or belong to an older read).
    if(body.change && (body.change.canonicalWebtoonId!==item.canonicalWebtoonId || body.change.recommended!==recommended))throw Error('추천 설정을 확인하지 못했어요. 다시 시도해 주세요.');
    setOrder(previous=>[...previous.filter(id=>id!==item.canonicalWebtoonId),...(recommended?[item.canonicalWebtoonId]:[])]);
    setItems(previous=>previous.map(work=>work.canonicalWebtoonId===item.canonicalWebtoonId?{...work,recommended}:work));
    window.dispatchEvent(new CustomEvent('match-recommendations-changed',{detail:{profileId:publicProfileId,membershipChanged:true}}));
  }
  async function toggleRecommendation(item:LibraryItem,confirmed=false){
    if(!item.recommended&&lowRatingRecommendation(item.rating)&&!confirmed){setLowRatingAction({works:[item],bulk:false});return;}
    if(mutation.current)return;mutation.current=true;setPending(item.canonicalWebtoonId);
    try{await writeRecommendation(item,!item.recommended,confirmed);setNotice(item.recommended?'진열대에서 뺐어요. 컬렉션 기록은 그대로예요.':'추천작에 담았어요. 공개 후기도 함께 보여요.');}
    catch(error){setNotice(error instanceof Error?error.message:'추천작을 저장하지 못했어요.');}finally{mutation.current=false;setPending(null);}
  }
  async function bulkRecommend(recommended:boolean,confirmed=false){
    if(mutation.current)return;
    const targets=items.filter(item=>selection.has(item.canonicalWebtoonId)&&item.recommended!==recommended);
    if(recommended&&items.filter(item=>item.recommended).length+targets.length>10){setNotice('추천작은 최대 10편까지 등록할 수 있어요.');return;}
    const low=targets.filter(item=>lowRatingRecommendation(item.rating));
    if(recommended&&low.length&&!confirmed){setLowRatingAction({works:low,bulk:true});return;}
    mutation.current=true;setPending('bulk');
    try{for(const item of targets)await writeRecommendation(item,recommended,confirmed);setSelection(new Set());setSelecting(false);setNotice(recommended?'선택한 작품을 추천작에 담았어요.':'선택한 작품을 진열대에서 뺐어요.');}
    catch(error){setNotice(error instanceof Error?error.message:'저장하지 못했어요.');}finally{mutation.current=false;setPending(null);}
  }
  const recommended=items.filter(item=>item.recommended).sort((a,b)=>{const ai=order.indexOf(a.canonicalWebtoonId),bi=order.indexOf(b.canonicalWebtoonId);return (ai<0?Infinity:ai)-(bi<0?Infinity:bi);});
  const eligible=onlyRecs?recommended:items;
  const visible=eligible.filter(item=>matchesStatus(item,filter));
  const reorderEnabled=view==='gallery'&&onlyRecs&&reordering&&filter==='all'&&!pending&&!editor&&!selecting;
  const {list,dragging}=useRecommendationReorder(recommended,!reorderEnabled,ids=>setOrder(ids),async(ids,previous)=>{
    if(mutation.current)return;mutation.current=true;setPending('order');
    try{
      const response=await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/recommendation-order`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({anonymousId:identity(),canonicalWebtoonIds:ids})});
      const body=await response.json();if(!response.ok||!Array.isArray(body.items))throw Error();
      setOrder(body.items.map((item:RecommendationWorkItem)=>item.canonicalWebtoonId));
      window.dispatchEvent(new CustomEvent('match-recommendations-changed',{detail:{profileId:publicProfileId,count:body.items.length,membershipChanged:false}}));setNotice('추천 순서를 저장했어요.');
    }catch{setOrder(previous);setNotice('순서를 저장하지 못했어요. 다시 시도해 주세요.');}finally{mutation.current=false;setPending(null);}
  });
  function openEditor(item:LibraryItem,trigger:HTMLElement){
    try{window.history.replaceState({...window.history.state,webtoonCollection:{profileId:publicProfileId,view,onlyRecs,filter,selectedId:item.canonicalWebtoonId}},'');}catch{/* Optional navigation restoration. */}
    returnFocus.current=trigger;setEditorDraft(undefined);setEditor(item);
  }
  function rememberEditor(draft:CollectionRecordDraft){
    if(!editor)return;
    try{window.history.replaceState({...window.history.state,webtoonCollection:{profileId:publicProfileId,view,onlyRecs,filter,selectedId:editor.canonicalWebtoonId,editorReturn:{from:window.location.pathname+window.location.search,item:editor,draft}}},'');}catch{/* Keep drafts in this tab's history only; never send private notes to the work URL. */}
  }
  function closeEditor(){
    try{const saved=window.history.state?.webtoonCollection;if(saved?.profileId===publicProfileId){const next={...saved};delete next.editorReturn;window.history.replaceState({...window.history.state,webtoonCollection:next},'');}}catch{/* Optional navigation restoration. */}
    setEditorDraft(undefined);setEditor(null);requestAnimationFrame(()=>{const target=returnFocus.current?.isConnected?returnFocus.current:addButton.current;target?.focus({preventScroll:true});});}
  function openAdd(){setAddOpen(true);setQuery('');setResults([]);setSearchOpen(false);}
  function closeAdd(){searchController.current?.abort();searchGeneration.current++;setSearching(false);setSearchOpen(false);setAddOpen(false);if(new URLSearchParams(window.location.search).get('add')==='1')window.history.replaceState(window.history.state,'',path);}
  function selectItem(id:string){setSelection(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next;});}
  return <main className="match-page wm-screen wm-manager-screen wm-library-manager wm-personal-library wm-collection-screen">
    <nav className="wm-local-nav" aria-label="컬렉션 화면 이동"><Link className="site-back-control" href={destination} aria-label={`${recommendationReturnLabel(destination)}로 돌아가기`}><BackIcon/></Link></nav>
    <div className="wm-library-toolbar">
      <CollectionHeader publicProfileId={publicProfileId} addRef={addButton} titleRef={titleRef} addDisabled={loading||failed||pending!==null} onAdd={openAdd}/>
      <div ref={tabsRef} className="wm-collection-tabs" role="tablist" aria-label="컬렉션 보기">{([['display','진열대'],['gallery','담은 작품']] as const).map(([key,text])=><button key={key} id={`wm-collection-tab-${key}`} type="button" role="tab" aria-selected={view===key} aria-controls={`wm-collection-panel-${key}`} tabIndex={view===key?0:-1} onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?'display':event.key==='End'?'gallery':view==='display'?'gallery':'display';switchView(next);tabsRef.current?.querySelector<HTMLButtonElement>(`#wm-collection-tab-${next}`)?.focus();}}} onClick={()=>switchView(key)}>{text}<small>{loading||failed?'—':key==='display'?`${recommended.length}/10`:items.length}</small></button>)}</div>
    </div>
    {loading?<p className="wm-empty" role="status">내 컬렉션을 불러오고 있어요…</p>:failed?<div className="wm-empty" role="alert">컬렉션을 불러오지 못했어요. 내 결과를 만든 브라우저인지 확인해 주세요.<button type="button" onClick={()=>{setLoading(true);void load().catch(()=>setFailed(true)).finally(()=>setLoading(false));}}>다시 불러오기</button></div>:<div className="wm-collection-panels" data-view={view}>
      <section id="wm-collection-panel-display" className="wm-collection-panel is-display" role="tabpanel" aria-labelledby="wm-collection-tab-display" inert={view!=='display'} aria-hidden={view!=='display'}><CollectionShelf initialSelectedId={restoredShelfId} items={recommended} onEdit={openEditor} onRemove={item=>void toggleRecommendation(item)} disabled={pending!==null} onAdd={()=>switchView('gallery')}/></section>
      <section id="wm-collection-panel-gallery" className="wm-collection-panel is-gallery" role="tabpanel" aria-labelledby="wm-collection-tab-gallery" inert={view!=='gallery'} aria-hidden={view!=='gallery'}>
        <div className="wm-collection-tools">
          <div ref={pickerRef} className="wm-collection-reading-picker"><button type="button" className="wm-collection-reading-trigger" aria-expanded={pickerOpen} aria-haspopup="menu" aria-controls="wm-collection-reading-menu" onClick={()=>setPickerOpen(!pickerOpen)}><span>{readingOptions.find(([key])=>key===filter)?.[1]}</span><small>{visible.length}편</small><MatchIcon name="down"/></button>{pickerOpen?<div id="wm-collection-reading-menu" role="menu" aria-label="읽기 상태">{readingOptions.map(([key,text])=><button key={key} type="button" role="menuitemradio" aria-checked={filter===key} onClick={()=>{setFilter(key);setPickerOpen(false);setReordering(false);pickerRef.current?.querySelector('button')?.focus();}}><MatchIcon name={key==='all'?'bookClosed':key==='finished'?'bookmarkCheck':'book'}/><span>{text}</span><small>{eligible.filter(item=>matchesStatus(item,key)).length}</small><b>{key===filter?'✓':''}</b></button>)}</div>:null}</div>
          <div className="wm-collection-tool-actions"><button type="button" aria-pressed={selecting} disabled={pending!==null} onClick={()=>{setSelecting(!selecting);setSelection(new Set());setReordering(false);}}><span aria-hidden="true">{selecting?'✓':'▧'}</span>{selecting?'선택 완료':'여러 작품 선택'}</button><button type="button" className="wm-collection-recs-filter" aria-pressed={onlyRecs} onClick={()=>{setOnlyRecs(!onlyRecs);setSelection(new Set());setReordering(false);}}><RecommendMark/>추천작</button></div>
        </div>
        {onlyRecs&&recommended.length>1&&!selecting?<div className="wm-collection-order-bar"><span>추천작 {recommended.length}/10</span><button type="button" aria-pressed={reordering} disabled={pending!==null||filter!=='all'} onClick={()=>setReordering(!reordering)}><MatchIcon name={reordering?'close':'grip'}/>{reordering?'순서 변경 완료':'순서 바꾸기'}</button></div>:null}
        {selecting?<div className="wm-collection-bulk"><span>{selection.size}편 선택</span><button type="button" disabled={!selection.size||pending!==null} onClick={()=>void bulkRecommend(true)}>추천하기</button><button type="button" disabled={!selection.size||pending!==null} onClick={()=>void bulkRecommend(false)}>추천 해제</button></div>:null}
        {visible.length?<ol ref={list} className={`wm-collection-grid${reordering?' is-ordering':''}`}>{visible.map(item=><li key={item.canonicalWebtoonId} data-reorder-id={item.canonicalWebtoonId} className={`${!item.recommendationComment?.trim()?'is-comment-missing ':''}${dragging===item.canonicalWebtoonId?'is-reordering':''}`}>
          <div className="wm-collection-gallery-cover"><button type="button" className="wm-collection-record" aria-label={`${item.title} ${selecting?'선택':'감상 기록 수정'}`} aria-pressed={selecting?selection.has(item.canonicalWebtoonId):undefined} onClick={event=>selecting?selectItem(item.canonicalWebtoonId):openEditor(item,event.currentTarget)}><WorkCover item={item} decorative sizes="(max-width:540px) 30vw, 160px"/>{selecting?<span className={`wm-collection-select-dot${selection.has(item.canonicalWebtoonId)?' is-selected':''}`}>{selection.has(item.canonicalWebtoonId)?'✓':''}</span>:null}</button>
            {!selecting&&!reordering?<button type="button" className="wm-collection-recommend-mark" aria-label={`${item.title} ${item.recommended?'추천 해제':'추천 등록'}`} aria-pressed={item.recommended} disabled={pending!==null} onClick={()=>void toggleRecommendation(item)}><span><RecommendMark/></span></button>:null}
          </div>
          <div className="wm-collection-gallery-title"><button type="button" onClick={event=>selecting?selectItem(item.canonicalWebtoonId):openEditor(item,event.currentTarget)}><ScrollingWorkTitle title={item.title}/></button>{reordering?<button type="button" className="wm-library-drag-handle" data-reorder-handle aria-label={`${item.title} 순서 변경. 방향키로 이동`} disabled={pending!==null}><MatchIcon name="grip"/></button>:null}</div>
          <div className="wm-collection-gallery-meta">
            {item.rating!==null?<span className="wm-collection-gallery-rating">★ {item.rating.toFixed(1)}</span>:null}
            {item.rating!==null&&item.status?<span className="wm-collection-meta-dot" aria-hidden="true">·</span>:null}
            {item.status?<span className={`wm-collection-reading-state${item.rating===null?' is-standalone':''}`}>{item.status==='completed'||item.status==='caught_up'?'다 봄':item.status==='paused'?'잠시 쉼':label(LIBRARY_STATUSES,item.status)}</span>:null}
          </div>
          {!item.recommendationComment?.trim()&&!selecting?<button type="button" className="wm-collection-review-needed" aria-label={`${item.title} 추천 한마디 입력`} onClick={event=>openEditor(item,event.currentTarget)}><b>!</b>추천 한마디</button>:null}
        </li>)}</ol>:<div className="wm-collection-empty"><MatchIcon name="book"/><h2>{items.length?'조건에 맞는 작품이 없어요':'내가 읽은 이야기를 모아보세요'}</h2>{!items.length?<button type="button" onClick={openAdd}>첫 작품 담기 <MatchIcon name="plus"/></button>:<button type="button" onClick={()=>{setFilter('all');setOnlyRecs(false);}}>전체 작품 보기</button>}</div>}
      </section>
    </div>}
    {notice?<div className="wm-floating-toast" role="status"><span>{notice}</span><button type="button" aria-label="알림 닫기" onClick={()=>setNotice('')}>×</button></div>:null}
    {addOpen?<MatchDialog sheet titleId="wm-shelf-add-title" onClose={closeAdd}><div className="wm-shelf-add-dialog"><h2 id="wm-shelf-add-title">컬렉션에 작품 담기</h2>
      <div ref={searchAnchor} className="wm-manager-search-anchor"><form className="wm-search-form" onSubmit={search}><div className="wm-search-input"><MatchIcon name="search"/><input type="search" value={query} maxLength={100} onChange={event=>{searchController.current?.abort();searchGeneration.current++;setSearching(false);setQuery(event.target.value);setSearchOpen(false);}} placeholder="컬렉션에 담을 작품 찾기" aria-label="컬렉션에 담을 작품 검색" aria-haspopup="dialog" aria-controls={searchOpen?'wm-library-search':undefined}/></div><button className="match-button" disabled={!query.trim()||searching}>{searching?'검색 중':'검색'}</button></form>
        {searchOpen?<WorkSearchDropdown id="wm-library-search" titleId="wm-library-search-heading" loading={searching} count={searching?undefined:results.length} onClose={()=>setSearchOpen(false)}>{searching?<p role="status" className="wm-empty">작품을 찾고 있어요…</p>:results.length?<ul className="wm-library-search-results">{results.map(item=>{const existing=items.find(work=>work.canonicalWebtoonId===item.canonicalWebtoonId);return <li key={item.canonicalWebtoonId}><button type="button" className="wm-search-result" disabled={loading||failed} onClick={()=>{returnFocus.current=addButton.current;closeAdd();setEditorDraft(undefined);setEditor(existing??newRecord(item));}}><WorkSearchResultContent item={item} inLibrary={Boolean(existing)} recommended={existing?.recommended} action={existing?'edit':'add'}/></button></li>;})}</ul>:<p className="wm-empty">검색 결과가 없어요.</p>}</WorkSearchDropdown>:<p className="wm-shelf-search-guide">기록하고 싶은 작품을 검색해 보세요.</p>}
      </div>
    </div></MatchDialog>:null}
    {lowRatingAction?<LowRatingRecommendationDialog works={lowRatingAction.works} onClose={()=>setLowRatingAction(null)} onConfirm={()=>{const action=lowRatingAction;setLowRatingAction(null);if(action.bulk)void bulkRecommend(true,true);else void toggleRecommendation(action.works[0],true);}}/>:null}
    {editor?<CollectionRecordEditor restoredDraft={editorDraft} onOpenWork={rememberEditor} recommendationCount={recommended.length} key={editor.canonicalWebtoonId} item={editor} existing={items.some(item=>item.canonicalWebtoonId===editor.canonicalWebtoonId)} endpoint={endpoint} returnTo={managementPath} publicProfileId={publicProfileId} onClose={closeEditor} onSaved={async(removed)=>{const isNew=!items.some(item=>item.canonicalWebtoonId===editor.canonicalWebtoonId);closeEditor();try{await load();}catch{setNotice('저장했지만 목록을 새로 불러오지 못했어요. 다시 불러와 주세요.');return;}if(isNew){switchView('gallery');setFilter('all');setOnlyRecs(false);requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});titleRef.current?.focus({preventScroll:true});});}setNotice(removed?'컬렉션에서 삭제했어요.':'감상 기록을 저장했어요.');}}/>:null}
  </main>;
}
