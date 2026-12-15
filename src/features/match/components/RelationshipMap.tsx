"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { MatchIcon } from "./MatchIcon";
import { PersonaAvatar } from "./PersonaAvatar";
import { RELATIONSHIP_MAP, RELATIONSHIP_MAP_PAGE_SIZE, RELATIONSHIP_MAP_RINGS, relationshipMapNodes } from "../config/relationshipMapLayout.mjs";

export type RelationshipPerson = {
  entryId: string; resultId: string; nickname: string; score: number; rank: number | null;
  sharedGenres: string[]; genreKey: string | null; isViewer: boolean; isReciprocal: boolean; updatedAt: string;
  displayRank?: number; characterStyle?: string;
};

export function RelationshipMap({ ownerNickname, ownerGenreKey, ownerCharacterStyle, entries, selectedId, busy=false, onSelect }: {
  ownerNickname: string; ownerGenreKey: string | null; ownerCharacterStyle?: string; entries: RelationshipPerson[]; selectedId?: string; busy?: boolean;
  onSelect: (entry: RelationshipPerson) => void;
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(entries.length / RELATIONSHIP_MAP_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const [preview,setPreview]=useState<{id:string;via:"hover"|"focus"|"hold"}|null>(null);
  const tipId=useId(),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const touch=useRef<{id:string;x:number;y:number;held:boolean}|null>(null);
  const suppressClick=useRef<string|null>(null);
  const points:Array<{entry:RelationshipPerson;x:number;y:number;distance:number}>=relationshipMapNodes(entries, currentPage);
  const cancelTimer=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;}};
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  useEffect(()=>{
    if(!preview)return;
    const outside=(event:globalThis.PointerEvent)=>{
      if(!(event.target instanceof Element)||event.target.closest('[data-relationship-person]')?.getAttribute('data-relationship-person')!==preview.id)setPreview(null);
    };
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setPreview(null);};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[preview]);
  const changePage = (next: number) => {
    cancelTimer();
    touch.current = null;
    suppressClick.current = null;
    setPreview(null);
    setPage(next);
  };
  const startHold=(event:PointerEvent<HTMLButtonElement>,id:string)=>{
    suppressClick.current=null;
    if(event.pointerType!=='touch'||busy)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    cancelTimer();touch.current={id,x:event.clientX,y:event.clientY,held:false};setPreview(null);
    timer.current=setTimeout(()=>{
      timer.current=null;
      if(touch.current?.id===id){touch.current.held=true;setPreview({id,via:'hold'});}
    },450);
  };
  const endHold=(cancelled=false)=>{
    cancelTimer();
    if(touch.current?.held){
      suppressClick.current=touch.current.id;
      if(cancelled)setPreview(null);
    }
    touch.current=null;
  };
  return <section className="wm-relationship-explore" aria-label={`${ownerNickname}님과의 취향 관계도`}>
  <div className={`wm-relationship-map${entries.length ? "" : " is-empty"}`}>
    <svg className="wm-relationship-lines" viewBox="0 0 400 440" aria-hidden="true">
      {entries.length ? <g className="wm-relationship-orbits">{RELATIONSHIP_MAP_RINGS.map(radius=><circle key={radius} cx="200" cy="220" r={radius}/>)}</g> : null}
      {points.map(({entry,x,y}) => {
        const middleX=(RELATIONSHIP_MAP.x+x)/2,middleY=(RELATIONSHIP_MAP.y+y)/2;
        return <path key={entry.entryId} className={preview?.id===entry.entryId||selectedId===entry.entryId ? "is-selected" : ""} d={`M200 220 Q${middleX+8} ${middleY-8}, ${x} ${y}`} />;
      })}
    </svg>
    <div className="wm-relationship-owner" aria-label={`${ownerNickname}님, 관계도 주인장`} style={{ "--node-x": "50%", "--node-y": "50%" } as CSSProperties}>
      <PersonaAvatar genreKey={ownerGenreKey} characterStyle={ownerCharacterStyle} priority /><span>주인장</span>
    </div>
    {points.map(({entry,x,y}) => {
      const inspecting=preview?.id===entry.entryId;
      return <div key={entry.entryId} data-relationship-person={entry.entryId} className={`wm-relationship-person${inspecting?' is-inspecting':''}`} data-side={x<120?'left':x>280?'right':'center'} data-tooltip={y<220?'above':'below'} style={{ "--node-x": `${x/4}%`, "--node-y": `${y/4.4}%` } as CSSProperties}
        onPointerEnter={event=>{if(event.pointerType==='mouse'&&!busy)setPreview({id:entry.entryId,via:'hover'});}}
        onPointerLeave={event=>{if(event.pointerType==='mouse')setPreview(current=>current?.id===entry.entryId&&current.via==='hover'?null:current);}}>
      <button type="button" className={`wm-relationship-node${inspecting||selectedId===entry.entryId?' is-selected':''}${entry.isViewer?' is-viewer':''}`} disabled={busy}
        aria-label={`${entry.nickname}님과의 궁합 ${entry.score}%, 요약 보기`} aria-describedby={inspecting?tipId:undefined}
        onPointerDown={event=>startHold(event,entry.entryId)}
        onPointerMove={event=>{if(touch.current&&Math.hypot(event.clientX-touch.current.x,event.clientY-touch.current.y)>12)endHold(true);}}
        onPointerUp={()=>endHold()} onPointerCancel={()=>endHold(true)} onContextMenu={event=>event.preventDefault()}
        onFocus={event=>{if(event.currentTarget.matches(':focus-visible'))setPreview({id:entry.entryId,via:'focus'});}}
        onBlur={()=>setPreview(current=>current?.via==='focus'?null:current)}
        onKeyDown={()=>{suppressClick.current=null;}}
        onClick={event=>{
          if(suppressClick.current===entry.entryId){suppressClick.current=null;event.preventDefault();return;}
          setPreview(null);onSelect(entry);
        }}>
        <PersonaAvatar genreKey={entry.genreKey} characterStyle={entry.characterStyle} priority />
      </button>
      {inspecting?<div className="wm-relationship-tooltip" id={tipId} role="tooltip"><strong>{entry.nickname}{entry.isViewer?' (나)':''}</strong><span>궁합 <b>{entry.score}<small>%</small></b></span></div>:null}
      </div>;
    })}
  </div>
  {totalPages > 1 ? <nav className="wm-map-pagination" aria-label="관계도 참여자 페이지">
    <button type="button" aria-label="이전 관계도 참여자" disabled={busy || currentPage === 1} onClick={() => changePage(currentPage - 1)}><MatchIcon name="chevron" style={{ transform: "rotate(180deg)" }} /></button>
    <span aria-live="polite">{currentPage} / {totalPages}</span>
    <button type="button" aria-label="다음 관계도 참여자" disabled={busy || currentPage === totalPages} onClick={() => changePage(currentPage + 1)}><MatchIcon name="chevron" /></button>
  </nav> : null}
  {entries.length?<p className="wm-relationship-map-hint"><span>가까울수록 취향이 잘 맞아요</span><span className="is-pointer">캐릭터에 마우스를 올려보세요</span><span className="is-touch">캐릭터를 꾹 눌러보세요</span></p>:<p className="wm-map-empty">아직 연결된 참여자가 없어요.<br/>초대 링크로 함께 취향을 알아보세요.</p>}
  </section>;
}
