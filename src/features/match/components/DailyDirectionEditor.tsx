'use client';
import { useEffect, useState } from 'react';
import { ensureAnonymousId } from '../storage/anonymousIdentity.mjs';
import { loadWorkResource } from '../api/loadWorkResource.mjs';
import { emptyDailyDirection } from '../config/dailyDirection.mjs';
import { WorkCover } from './RecommendationWork';
import { ScrollingWorkTitle } from './ScrollingWorkTitle';
import { MatchLoading } from './MatchLoading';
import { MatchIcon } from './MatchIcon';

export type DailyDirectionPreferences={anchorIds:string[];platformKeys:string[];lessKeys:string[];onlyPlatforms:boolean;remember:boolean};
export type DailyDirectionSummary=DailyDirectionPreferences&{labels:string[]};
type Option={key:string;label:string};
type DirectionOptions={preferences:DailyDirectionPreferences;revision:number;references:Array<{canonicalWebtoonId:string;title:string;platform:string;coverUrl:string|null}>;platforms:Option[];elements:Option[];suggestedKeys:string[];labels:string[]};

export function DailyDirectionEditor({publicProfileId,onApplied,onSavingChange}:{publicProfileId:string;onApplied:(value:DailyDirectionSummary|null)=>void;onSavingChange:(value:boolean)=>void}) {
  const [options,setOptions]=useState<DirectionOptions|null>(null),[preferences,setPreferences]=useState<DailyDirectionPreferences>(emptyDailyDirection),[saving,setSaving]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0),[expanded,setExpanded]=useState(false),[query,setQuery]=useState('');
  useEffect(()=>{
    let active=true;const controller=new AbortController();
    const identity=ensureAnonymousId({cookieText:document.cookie,storage:localStorage});
    void loadWorkResource(`/api/v1/results/${encodeURIComponent(publicProfileId)}/daily-direction`,{headers:{'x-match-anonymous-id':identity.anonymousId},signal:controller.signal}).then(body=>{
      if(!active)return;const result=body as DirectionOptions;setOptions(result);setPreferences(result.preferences);
    }).catch(()=>{if(active)setError('추천 방향을 불러오지 못했어요. 다시 시도해 주세요.');});
    return()=>{active=false;controller.abort();};
  },[publicProfileId,retry]);
  function toggle(field:'anchorIds'|'platformKeys'|'lessKeys',key:string,max:number){
    const values=preferences[field];
    if(!values.includes(key)&&values.length>=max){setError(field==='anchorIds'?'기준 작품은 최대 2편까지 고를 수 있어요.':'덜 보고 싶은 요소는 최대 6개까지 고를 수 있어요.');return;}
    setError('');setPreferences(previous=>{
      const values=previous[field];
      const next=values.includes(key)?values.filter(value=>value!==key):[...values,key];
      return {...previous,[field]:next,...(field==='platformKeys'&&!next.length?{onlyPlatforms:false}:{})};
    });
  }
  async function apply(){
    if(!options||saving)return;
    if(preferences.onlyPlatforms&&!preferences.platformKeys.length){setError('추천받을 플랫폼을 골라주세요.');return;}
    setSaving(true);onSavingChange(true);setError('');
    const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),15000);
    try{
      const identity=ensureAnonymousId({cookieText:document.cookie,storage:localStorage});
      const response=await fetch(`/api/v1/results/${encodeURIComponent(publicProfileId)}/daily-direction`,{method:'PUT',headers:{'content-type':'application/json','x-match-anonymous-id':identity.anonymousId},body:JSON.stringify({preferences,revision:options.revision}),signal:controller.signal});
      const body=await response.json();
      if(!response.ok){
        if(response.status===409){setOptions(null);setRetry(value=>value+1);throw Error('추천작이나 설정이 바뀌어 최신 상태를 불러왔어요. 다시 확인해 주세요.');}
        throw Error('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
      const result=body as DirectionOptions;
      onApplied(result.labels.length?{...result.preferences,labels:result.labels}:null);
    }catch(error){setError(error instanceof Error&&error.name!=='AbortError'?error.message:'저장이 지연되고 있어요. 다시 열면 최신 저장 상태를 확인할 수 있어요.');}
    finally{window.clearTimeout(timeout);setSaving(false);onSavingChange(false);}
  }
  if(!options)return <div className="wm-direction-state">{error?<><p role="alert">{error}</p><button type="button" onClick={()=>{setError('');setRetry(value=>value+1);}}>다시 불러오기</button></>:<MatchLoading message="내 취향에 맞는 선택지를 불러오고 있어요…"/>}</div>;
  const keys=new Set([...options.suggestedKeys,...preferences.lessKeys]);
  const choices=expanded?options.elements.filter(item=>item.label.includes(query.trim())).slice(0,30):options.elements.filter(item=>keys.has(item.key));
  return <div className="wm-direction-editor" aria-busy={saving}>
    <fieldset disabled={saving}>
      <section><header><h3>이 작품 쪽으로</h3><span>선택 · 최대 2편</span></header>
      {options.references.length?<div className="wm-direction-reference-rail">{options.references.map(work=><button type="button" key={work.canonicalWebtoonId} aria-pressed={preferences.anchorIds.includes(work.canonicalWebtoonId)} onClick={()=>toggle('anchorIds',work.canonicalWebtoonId,2)}><span className="wm-direction-reference-cover"><WorkCover item={work} decorative compact sizes="96px"/>{preferences.anchorIds.includes(work.canonicalWebtoonId)?<span className="wm-direction-selected-mark" aria-hidden="true">✓</span>:null}</span><ScrollingWorkTitle title={work.title}/></button>)}</div>:<p className="wm-direction-help">기준으로 삼고 싶은 작품을 내 추천작에 등록해 주세요.</p>}
      <p className="wm-direction-help">내 추천작 중 지금 더 끌리는 작품을 골라요.</p></section>
      <section><header><h3>이 플랫폼 위주로</h3><span>선택</span></header><div className="wm-direction-chips">{options.platforms.map(item=><button type="button" key={item.key} aria-pressed={preferences.platformKeys.includes(item.key)} onClick={()=>toggle('platformKeys',item.key,8)}>{item.label}</button>)}</div>
      <label className="wm-direction-check"><input type="checkbox" checked={preferences.onlyPlatforms} disabled={!preferences.platformKeys.length} onChange={e=>setPreferences(value=>({...value,onlyPlatforms:e.target.checked}))}/>선택한 플랫폼에서만 추천받기</label></section>
      <section><header><h3 className="wm-direction-less-title"><MatchIcon name="ban"/>요즘은 덜 보고 싶어요</h3><span>선택 · 최대 6개</span></header>
      {expanded?<div className="wm-direction-search"><input aria-label="덜 보고 싶은 요소 찾기" value={query} onChange={e=>setQuery(e.target.value)} placeholder="소재나 이야기 요소 찾기"/></div>:null}
      <div className="wm-direction-chips is-less">{choices.map(item=><button type="button" key={item.key} aria-pressed={preferences.lessKeys.includes(item.key)} onClick={()=>toggle('lessKeys',item.key,6)}>{preferences.lessKeys.includes(item.key)?<MatchIcon name="ban"/>:null}{item.label}</button>)}</div>
      {!expanded?<button type="button" className="wm-direction-more" onClick={()=>setExpanded(true)}>다른 요소 찾기 <MatchIcon name="search"/></button>:<div>{!choices.length?<p className="wm-direction-help">일치하는 요소가 없어요.</p>:null}<button type="button" className="wm-direction-more" onClick={()=>{setExpanded(false);setQuery('');}}>접기</button></div>}
      <p className="wm-direction-help">평소 취향은 유지하고, 이번 추천에서 덜 골라요.</p></section>
      <div className="wm-direction-editor-footer"><label className="wm-direction-check"><input type="checkbox" checked={preferences.remember} onChange={e=>setPreferences(value=>({...value,remember:e.target.checked}))}/>바꾸기 전까지 계속 적용</label>
      <div className="wm-direction-save-row"><button type="button" className="match-button match-button--secondary wm-direction-reset" onClick={()=>{setPreferences(emptyDailyDirection());setError('');}}>초기화</button><button type="button" className="match-button wm-direction-apply" aria-label={saving?'추천 조건 저장 중':'이 조건으로 추천받기'} onClick={()=>void apply()}>{saving?'저장 중…':'추천받기'}</button></div></div>
    </fieldset>
    {error?<p className="wm-direction-error" role="alert">{error}</p>:null}
  </div>;
}
