'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** Fixed-height sheet: keep entrance/exit motion without resize gestures. */
export function useDailyPickSheet(open:boolean, dialog:RefObject<HTMLDialogElement|null>, onClose:()=>void) {
  const closeRef=useRef(onClose),actions=useRef({close:()=>{}});
  useEffect(()=>{closeRef.current=onClose;},[onClose]);
  useLayoutEffect(()=>{
    const sheet=dialog.current;
    if(!open||!sheet)return;
    let disposed=false,closing=false;
    let animation:Animation|null=null;
    const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const close=()=>{
      if(closing)return;
      closing=true;animation?.cancel();
      if(reduced()){closeRef.current();return;}
      animation=sheet.animate([{transform:'translateY(0)'},{transform:'translateY(105%)'}],{duration:220,easing:'cubic-bezier(.4,0,.8,.6)',fill:'forwards'});
      void animation.finished.then(()=>{if(!disposed)closeRef.current();}).catch(()=>{});
    };
    actions.current={close};
    if(!reduced())animation=sheet.animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:280,easing:'cubic-bezier(.2,.8,.25,1)'});
    return()=>{
      disposed=true;animation?.cancel();actions.current={close:()=>{}};
    };
  },[open,dialog]);
  return {close:useCallback(()=>actions.current.close(),[])};
}
