'use client';

import { useEffect,useRef,useState } from 'react';

type Item={canonicalWebtoonId:string};
export function useRecommendationReorder(items:Item[],disabled:boolean,onChange:(ids:string[])=>void,onSave:(ids:string[],previous:string[])=>Promise<void>) {
  const list=useRef<HTMLOListElement>(null),latest=useRef({items,onChange,onSave});
  const settling=useRef(new Set<{preview:HTMLElement;frame:number;animation?:Animation}>());
  const [dragging,setDragging]=useState<string|null>(null);
  useEffect(()=>{
    const previews=settling.current;
    return()=>{for(const item of previews){cancelAnimationFrame(item.frame);item.animation?.cancel();item.preview.remove();}previews.clear();};
  },[]);
  useEffect(()=>{latest.current={items,onChange,onSave};},[items,onChange,onSave]);
  useEffect(()=>{
    const root=list.current;if(!root||disabled)return;
    let candidate:{id:string;x:number;y:number;pointer?:number;touch?:number}|null=null;
    let drag:{id:string;before:string[];order:string[]}|null=null,ghost:HTMLElement|null=null;
    let hold:ReturnType<typeof setTimeout>|null=null,suppressClick=false,lift:Animation|null=null;
    const tile=(target:EventTarget|null)=>target instanceof Element?target.closest<HTMLElement>('[data-reorder-id]'):null;
    const clearHold=()=>{if(hold!==null)clearTimeout(hold);hold=null;};
    const returnPreview=(id:string)=>{
      const preview=ghost;if(!preview)return;
      const from=preview.getBoundingClientRect(),opacity=getComputedStyle(preview).opacity;
      ghost=null;lift?.cancel();lift=null;
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){preview.remove();return;}
      // Freeze the current visual frame, including an unfinished lift. React may
      // commit the new order before the next frame; land in that final slot.
      Object.assign(preview.style,{left:`${from.left}px`,top:`${from.top}px`,width:`${from.width}px`,height:`${from.height}px`,transform:'none',opacity});
      const item:{preview:HTMLElement;frame:number;animation?:Animation}={preview,frame:0};
      const remove=()=>{preview.remove();settling.current.delete(item);};
      settling.current.add(item);
      item.frame=requestAnimationFrame(()=>{
        const target=[...root.children].find(el=>(el as HTMLElement).dataset.reorderId===id)?.querySelector('.wm-work-cover');
        if(!root.isConnected||!target||!from.width||!from.height){remove();return;}
        const to=target.getBoundingClientRect();
        item.animation=preview.animate([
          {transform:'translate(0,0) scale(1)',opacity},
          {transform:`translate(${to.left-from.left}px,${to.top-from.top}px) scale(${to.width/from.width},${to.height/from.height})`,opacity:0},
        ],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)',fill:'forwards'});
        item.animation.onfinish=remove;item.animation.oncancel=remove;
      });
    };
    const cleanup=()=>{clearHold();lift?.cancel();lift=null;ghost?.remove();ghost=null;candidate=null;setDragging(null);};
    const begin=(id:string,x:number,y:number)=>{
      const ids=latest.current.items.map(item=>item.canonicalWebtoonId);if(ids.length<2)return;
      drag={id,before:ids,order:ids};setDragging(id);suppressClick=true;
      const source=[...root.children].find(el=>(el as HTMLElement).dataset.reorderId===id)?.querySelector('.wm-work-cover');
      if(source){
        const rect=source.getBoundingClientRect(),style=getComputedStyle(source);
        ghost=source.cloneNode(true) as HTMLElement;ghost.classList.add('wm-library-drag-preview');ghost.setAttribute('aria-hidden','true');
        const target=`translate(-47px,-39.48px) scale(${94/rect.width},${141/rect.height})`;
        Object.assign(ghost.style,{left:`${x}px`,top:`${y}px`,width:`${rect.width}px`,height:`${rect.height}px`,border:style.border,borderRadius:style.borderRadius,transform:target});
        document.body.appendChild(ghost);
        if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
          lift=ghost.animate([
            {transform:`translate(${rect.left-x}px,${rect.top-y}px) scale(1)`,opacity:1},
            {transform:target,opacity:.95},
          ],{duration:220,easing:'cubic-bezier(.2,.7,.2,1)'});
        }
      }
    };
    const move=(x:number,y:number)=>{
      if(!drag)return;
      if(ghost){ghost.style.left=`${x}px`;ghost.style.top=`${y}px`;}
      const target=tile(document.elementFromPoint(x,y));if(!target||!root.contains(target))return;
      const to=drag.order.indexOf(target.dataset.reorderId!),from=drag.order.indexOf(drag.id);
      if(to>=0&&to!==from){const next=[...drag.order];next.splice(to,0,next.splice(from,1)[0]);drag.order=next;latest.current.onChange(next);}
      if(y>innerHeight-64)window.scrollBy(0,16);else if(y<110)window.scrollBy(0,-16);
    };
    const finish=()=>{
      const saved=drag;drag=null;if(saved)returnPreview(saved.id);cleanup();
      if(saved&&saved.order.some((id,index)=>id!==saved.before[index]))void latest.current.onSave(saved.order,saved.before);
    };
    const cancel=()=>{if(drag){latest.current.onChange(drag.before);returnPreview(drag.id);}drag=null;cleanup();};
    const down=(event:PointerEvent)=>{
      if(!event.isPrimary||event.pointerType==='mouse'&&event.button!==0)return;
      const source=tile(event.target);if(!source)return;
      const handle=event.target instanceof Element&&event.target.closest('[data-reorder-handle]');
      if(event.pointerType==='touch'&&!handle)return;
      suppressClick=false;candidate={id:source.dataset.reorderId!,x:event.clientX,y:event.clientY,pointer:event.pointerId};
      if(handle){event.preventDefault();begin(candidate.id,event.clientX,event.clientY);root.setPointerCapture(event.pointerId);}
    };
    const pointerMove=(event:PointerEvent)=>{
      if(!candidate||candidate.pointer!==event.pointerId)return;
      if(!drag&&Math.hypot(event.clientX-candidate.x,event.clientY-candidate.y)>=8){begin(candidate.id,event.clientX,event.clientY);root.setPointerCapture(event.pointerId);}
      if(drag){event.preventDefault();move(event.clientX,event.clientY);}
    };
    const up=(event:PointerEvent)=>{if(candidate?.pointer!==event.pointerId)return;if(root.hasPointerCapture(event.pointerId))root.releasePointerCapture(event.pointerId);finish();};
    const touchStart=(event:TouchEvent)=>{
      if(event.touches.length!==1){cancel();return;}
      if(event.target instanceof Element&&event.target.closest('[data-reorder-handle]'))return;
      const source=tile(event.target);if(!source)return;
      const touch=event.touches[0];suppressClick=false;candidate={id:source.dataset.reorderId!,x:touch.clientX,y:touch.clientY,touch:touch.identifier};
      hold=setTimeout(()=>{if(candidate)begin(candidate.id,candidate.x,candidate.y);},380);
    };
    const touchMove=(event:TouchEvent)=>{
      if(candidate?.touch===undefined)return;
      const touch=[...event.touches].find(t=>t.identifier===candidate?.touch);if(!touch)return;
      if(!drag){if(Math.hypot(touch.clientX-candidate.x,touch.clientY-candidate.y)>7){clearHold();candidate=null;}return;}
      event.preventDefault();move(touch.clientX,touch.clientY);
    };
    const touchEnd=()=>{if(candidate?.touch!==undefined)finish();};
    const click=(event:MouseEvent)=>{if(suppressClick&&event.detail){event.preventDefault();event.stopPropagation();suppressClick=false;}};
    const nativeDrag=(event:DragEvent)=>event.preventDefault();
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'&&drag){event.preventDefault();cancel();return;}
      if(!(event.target instanceof Element)||!event.target.closest('[data-reorder-handle]'))return;
      const source=tile(event.target),ids=latest.current.items.map(item=>item.canonicalWebtoonId),from=ids.indexOf(source?.dataset.reorderId??'');
      const offsets:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-3,ArrowDown:3};
      if(from<0||offsets[event.key]===undefined)return;
      event.preventDefault();const to=Math.max(0,Math.min(ids.length-1,from+offsets[event.key]));if(from===to)return;
      const next=[...ids];next.splice(to,0,next.splice(from,1)[0]);latest.current.onChange(next);
      void latest.current.onSave(next,ids).then(()=>requestAnimationFrame(()=>root.querySelector<HTMLElement>(`[data-reorder-id="${source!.dataset.reorderId}"] [data-reorder-handle]`)?.focus()));
    };
    root.addEventListener('pointerdown',down);root.addEventListener('pointermove',pointerMove);root.addEventListener('pointerup',up);root.addEventListener('pointercancel',cancel);
    root.addEventListener('touchstart',touchStart,{passive:true});root.addEventListener('touchmove',touchMove,{passive:false});root.addEventListener('touchend',touchEnd);root.addEventListener('touchcancel',cancel);
    root.addEventListener('click',click,true);root.addEventListener('dragstart',nativeDrag);root.addEventListener('keydown',key);window.addEventListener('blur',cancel);
    return()=>{if(drag)latest.current.onChange(drag.before);drag=null;cleanup();root.removeEventListener('pointerdown',down);root.removeEventListener('pointermove',pointerMove);root.removeEventListener('pointerup',up);root.removeEventListener('pointercancel',cancel);root.removeEventListener('touchstart',touchStart);root.removeEventListener('touchmove',touchMove);root.removeEventListener('touchend',touchEnd);root.removeEventListener('touchcancel',cancel);root.removeEventListener('click',click,true);root.removeEventListener('dragstart',nativeDrag);root.removeEventListener('keydown',key);window.removeEventListener('blur',cancel);};
  },[disabled,items.length]);
  return {list,dragging};
}
