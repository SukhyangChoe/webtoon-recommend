'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** A fixed resting height with direct-manipulation drag-to-dismiss on the grab area. */
export function useDailyPickSheet(open:boolean, dialog:RefObject<HTMLDialogElement|null>, onClose:()=>void, busy=false) {
  const grab=useRef<HTMLDivElement>(null),busyRef=useRef(busy);
  const closeRef=useRef(onClose),actions=useRef({close:()=>{}});
  useEffect(()=>{closeRef.current=onClose;busyRef.current=busy;},[onClose,busy]);
  useLayoutEffect(()=>{
    const sheet=dialog.current,handle=grab.current;
    if(!open||!sheet||!handle)return;
    let disposed=false,closing=false;
    let animation:Animation|null=null;
    let gesture:{id:number;x:number;y:number;base:number;lastY:number;at:number;velocity:number}|null=null;
    const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const offset=()=>Math.max(0,new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42);
    const release=()=>{
      const id=gesture?.id;gesture=null;delete sheet.dataset.dragging;
      if(id!==undefined&&handle.hasPointerCapture(id))handle.releasePointerCapture(id);
    };
    const restore=()=>{
      const y=offset();animation?.cancel();sheet.style.transform='';
      if(!reduced())animation=sheet.animate([{transform:`translateY(${y}px)`},{transform:'translateY(0)'}],{duration:240,easing:'cubic-bezier(.2,.8,.25,1)'});
    };
    const close=()=>{
      if(closing||busyRef.current)return;
      const y=offset();closing=true;release();animation?.cancel();
      if(reduced()){closeRef.current();return;}
      animation=sheet.animate([{transform:`translateY(${y}px)`},{transform:`translateY(${Math.max(y,sheet.offsetHeight+40)}px)`}],{duration:220,easing:'cubic-bezier(.4,0,.8,.6)',fill:'forwards'});
      void animation.finished.then(()=>{if(!disposed)closeRef.current();}).catch(()=>{});
    };
    const down=(event:PointerEvent)=>{
      if(closing||busyRef.current||gesture||!event.isPrimary||event.button!==0)return;
      event.preventDefault();
      const y=offset();animation?.cancel();sheet.style.transform=`translateY(${y}px)`;
      gesture={id:event.pointerId,x:event.clientX,y:event.clientY,base:y,lastY:event.clientY,at:performance.now(),velocity:0};
      handle.setPointerCapture(event.pointerId);
    };
    const move=(event:PointerEvent)=>{
      if(!gesture||event.pointerId!==gesture.id)return;
      if(busyRef.current){release();restore();return;}
      const dy=event.clientY-gesture.y;
      if(Math.abs(event.clientX-gesture.x)>Math.max(12,Math.abs(dy)))return;
      event.preventDefault();
      const now=performance.now(),dt=now-gesture.at;
      if(dt>0)gesture.velocity=(event.clientY-gesture.lastY)/dt;
      gesture.lastY=event.clientY;gesture.at=now;
      const y=Math.max(0,gesture.base+dy);
      sheet.style.transform=`translateY(${y}px)`;
      if(y>3)sheet.dataset.dragging='true';
    };
    const finish=(event:PointerEvent)=>{
      if(!gesture||event.pointerId!==gesture.id)return;
      const y=offset(),velocity=performance.now()-gesture.at<100?gesture.velocity:0;
      const dismiss=event.type==='pointerup'&&!busyRef.current&&(y>=Math.min(160,sheet.offsetHeight*.25)||(y>40&&velocity>.7));
      release();
      if(dismiss)close();else restore();
    };
    const lost=()=>{if(gesture){release();restore();}};
    handle.addEventListener('pointerdown',down);
    handle.addEventListener('pointermove',move);
    handle.addEventListener('pointerup',finish);
    handle.addEventListener('pointercancel',finish);
    handle.addEventListener('lostpointercapture',lost);
    actions.current={close};
    if(!reduced())animation=sheet.animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:280,easing:'cubic-bezier(.2,.8,.25,1)'});
    return()=>{
      disposed=true;release();animation?.cancel();sheet.style.transform='';actions.current={close:()=>{}};
      handle.removeEventListener('pointerdown',down);
      handle.removeEventListener('pointermove',move);
      handle.removeEventListener('pointerup',finish);
      handle.removeEventListener('pointercancel',finish);
      handle.removeEventListener('lostpointercapture',lost);
    };
  },[open,dialog]);
  return {grab,close:useCallback(()=>actions.current.close(),[])};
}
