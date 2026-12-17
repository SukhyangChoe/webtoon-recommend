"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { PersonaAvatar } from "./PersonaAvatar";
import { RELATIONSHIP_MAP, initialMapZoom, projectRelationshipMap, relationshipMapGuides, relationshipMapNodes } from "../config/relationshipMapLayout.mjs";

export type RelationshipPerson = {
  entryId: string; resultId: string; nickname: string; score: number; rank: number | null;
  sharedGenres: string[]; genreKey: string | null; isViewer: boolean; isReciprocal: boolean; updatedAt: string;
  displayRank?: number; characterStyle?: string;
};

export function RelationshipMap({ ownerNickname, ownerGenreKey, ownerCharacterStyle, entries, selectedId, busy=false, onSelect }: {
  ownerNickname: string; ownerGenreKey: string | null; ownerCharacterStyle?: string; entries: RelationshipPerson[]; selectedId?: string; busy?: boolean;
  onSelect: (entry: RelationshipPerson) => void;
}) {
  const nodes = useMemo(() => relationshipMapNodes(entries), [entries]);
  const guides = useMemo(() => relationshipMapGuides(nodes), [nodes]);
  const innerRingScore = guides[0]?.score ?? Infinity;
  const [manualZoom, setZoom] = useState<number | null>(null);
  const zoom = manualZoom ?? initialMapZoom(nodes);
  const { points, scale, count, diameter }: {
    diameter: number;
    points: Array<{ entry: RelationshipPerson; x: number; y: number; members: RelationshipPerson[] }>;
    scale: number;
    count: number;
  } = projectRelationshipMap(nodes, zoom);
  const [groupId, setGroupId] = useState<string | null>(null);
  const group = points.find(point => point.entry.entryId === groupId && point.members.length > 1);
  const groupTrigger = useRef<HTMLButtonElement | null>(null);
  const popover = useRef<HTMLElement | null>(null);
  const focusList = useRef(false);
  const groupListId = useId();
  useEffect(() => {
    if (!groupId) return;
    if (focusList.current) {
      popover.current?.querySelector("button")?.focus({ preventScroll: true });
      focusList.current = false;
    }
    const outside = (event: Event) => {
      if (event.target instanceof Node && !popover.current?.contains(event.target)
        && !groupTrigger.current?.contains(event.target)) setGroupId(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setGroupId(null);
      groupTrigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [groupId]);
  const [preview,setPreview]=useState<{id:string;via:"hover"|"focus"|"hold"}|null>(null);
  const tipId=useId(),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const touch=useRef<{id:string;x:number;y:number;held:boolean}|null>(null);
  const suppressClick=useRef<string|null>(null);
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
  const changeZoom = (next: number) => {
    cancelTimer();
    touch.current = null;
    suppressClick.current = null;
    setPreview(null);
    setGroupId(null);
    setZoom(Math.max(0, Math.min(100, next)));
  };
  const startHold=(event:PointerEvent<HTMLButtonElement>,id:string,clustered=false)=>{
    suppressClick.current=null;
    if(event.pointerType!=='touch'||busy)return;
    const trigger = event.currentTarget;
    trigger.setPointerCapture(event.pointerId);
    cancelTimer();touch.current={id,x:event.clientX,y:event.clientY,held:false};setPreview(null);
    timer.current=setTimeout(()=>{
      timer.current=null;
      if (touch.current?.id !== id || !trigger.isConnected) return;
      touch.current.held = true;
      if (clustered) {
        groupTrigger.current = trigger;
        setGroupId(id);
      } else setPreview({id,via:'hold'});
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
    <div className="wm-map-scene" style={{
      "--map-face-size": `${diameter / 4}%`,
      "--map-owner-size": `${18 + 6 * (scale - 1)}%`,
    } as React.CSSProperties}>
    <svg className="wm-relationship-lines" viewBox="0 0 400 440" aria-hidden="true">
      {points.map(({entry,x,y,members}) => {
        if (entry.score < innerRingScore) return null;
        const middleX=(RELATIONSHIP_MAP.x+x)/2,middleY=(RELATIONSHIP_MAP.y+y)/2;
        return <path style={{opacity: members.length ? 1 : 0}} key={entry.entryId} className={preview?.id===entry.entryId||selectedId===entry.entryId ? "is-selected" : ""} d={`M200 220 Q${middleX+8} ${middleY-8}, ${x} ${y}`} />;
      })}
      <g className="wm-relationship-orbits">
        {guides.map(({ radius, score, dx, dy }) => (
          <g key={radius} opacity={Math.min(1, Math.max(0, (186 - radius * scale) / 18))}>
            <circle cx="200" cy="220" r={radius * scale}/>
            <g transform={`translate(${200 + dx * scale} ${220 + dy * scale})`}>
              <rect x="-19" y="-8" width="38" height="16" rx="8" />
              <text textAnchor="middle" dominantBaseline="central">{`${Math.round(score)}%`}</text>
            </g>
          </g>
        ))}
      </g>
    </svg>
    <div className="wm-relationship-owner" aria-label={`${ownerNickname}님, 관계도 주인장`} style={{ "--node-x": "50%", "--node-y": "50%" } as CSSProperties}>
      <PersonaAvatar genreKey={ownerGenreKey} characterStyle={ownerCharacterStyle} priority /><span>주인장</span>
    </div>
    {points.map(({entry,x,y,members}) => {
      const clustered = members.length > 1;
      const inspecting = members.length === 1 && preview?.id === entry.entryId;
      return <div key={entry.entryId} inert={!members.length} data-relationship-person={entry.entryId} className={`wm-relationship-person${inspecting?' is-inspecting':''}`} data-side={x<120?'left':x>280?'right':'center'} data-tooltip={y<220?'above':'below'} style={{ "--node-x": `${x/4}%`, "--node-y": `${y/4.4}%` } as CSSProperties}
        onPointerEnter={event=>{if(!group && !clustered && event.pointerType==='mouse'&&!busy)setPreview({id:entry.entryId,via:'hover'});}}
        onPointerLeave={event=>{if(event.pointerType==='mouse')setPreview(current=>current?.id===entry.entryId&&current.via==='hover'?null:current);}}>
      {clustered ? <button type="button" className="wm-map-cluster" disabled={busy}
        aria-label={`겹친 참여자 ${members.length}명 보기`}
        aria-expanded={groupId === entry.entryId} aria-controls={groupId === entry.entryId ? groupListId : undefined}
        onPointerDown={event=>startHold(event,entry.entryId,true)}
        onPointerMove={event=>{if(touch.current&&Math.hypot(event.clientX-touch.current.x,event.clientY-touch.current.y)>12)endHold(true);}}
        onPointerUp={()=>endHold()} onPointerCancel={()=>endHold(true)} onContextMenu={event=>event.preventDefault()}
        onClick={event => {
          if (event.detail && suppressClick.current === entry.entryId) {
            suppressClick.current = null;
            return;
          }
          setPreview(null);
          groupTrigger.current = event.currentTarget;
          focusList.current = event.detail === 0;
          setGroupId(groupId === entry.entryId ? null : entry.entryId);
        }}>
        {members.slice(0, 5).map((member, index, faces) => {
          const offset = index / (faces.length - 1) - 0.5;
          return <span key={member.entryId} className="wm-map-stack-face" aria-hidden="true"
            style={{ left: `${50 + offset * 32}%`, top: `${50 + offset * 22}%` }}>
            <PersonaAvatar genreKey={member.genreKey} characterStyle={member.characterStyle} priority />
          </span>;
        })}
      </button> : <button type="button" className={`wm-relationship-node${inspecting||selectedId===entry.entryId?' is-selected':''}${entry.isViewer?' is-viewer':''}`} disabled={busy}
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
      </button>}
      {inspecting?<div className="wm-relationship-tooltip" id={tipId} role="tooltip"><strong>{entry.nickname}{entry.isViewer?' (나)':''}</strong><span>궁합 <b>{entry.score}<small>%</small></b></span></div>:null}
      </div>;
    })}
    </div>
    {group && <section className="wm-map-popover" ref={popover} id={groupListId}
      aria-label={`겹친 참여자 ${group.members.length}명`} data-placement={group.y < 220 ? "below" : "above"}
      style={{ "--anchor-x": `${group.x/4}cqw`, "--anchor-y": `${group.y/4.4}%` } as CSSProperties}>
      <div className="wm-map-group-list">
        {group.members.map(member => <button key={member.entryId} type="button" disabled={busy}
          aria-label={`${member.nickname}님과의 궁합 ${member.score}%, 요약 보기`} onClick={() => { setGroupId(null); onSelect(member); }}>
          <PersonaAvatar genreKey={member.genreKey} characterStyle={member.characterStyle} />
          <span>{member.nickname}{member.isViewer ? " (나)" : ""}</span>
          <b>{member.score}%</b>
        </button>)}
      </div>
    </section>}
  </div>
  {nodes.length > 1 && <div className="wm-map-zoom">
    <button type="button" aria-label="관계도 축소" disabled={busy || zoom === 0} onClick={() => changeZoom(zoom - 10)}>−</button>
    <input type="range" min={0} max={100} value={zoom} aria-label="관계도 확대 정도" disabled={busy}
      aria-valuetext={`전체 ${nodes.length}명 중 ${count}명 표시`} onChange={event => changeZoom(event.currentTarget.valueAsNumber)} />
    <button type="button" aria-label="관계도 확대" disabled={busy || zoom === 100} onClick={() => changeZoom(zoom + 10)}>+</button>
    <output>{nodes.length}명 중 {count}명 표시</output>
  </div>}
  {entries.length?<p className="wm-relationship-map-hint"><span>가까울수록 취향이 잘 맞아요</span><span className="is-pointer">캐릭터에 마우스를 올려보세요</span><span className="is-touch">캐릭터를 꾹 눌러보세요</span></p>:<p className="wm-map-empty">아직 연결된 참여자가 없어요.<br/>초대 링크로 함께 취향을 알아보세요.</p>}
  </section>;
}
