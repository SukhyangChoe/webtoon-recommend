'use client';

import { useEffect, useRef, useState } from 'react';
import type { LibraryItem } from './PersonalLibrary';
import { WorkCover } from './RecommendationWork';
import { MatchIcon } from './MatchIcon';
import { ScrollingWorkTitle } from './ScrollingWorkTitle';
import { recommendationGenreLabel } from '../config/recommendationPresentation.mjs';
import { LIBRARY_STATUSES } from '../config/libraryPolicy.mjs';
import { collectionShelfFrames, collectionShelfReleaseTarget, collectionShelfSpring } from '../config/collectionShelf.mjs';

export function CollectionShelf({ items, onEdit, onRemove, disabled, onAdd, initialSelectedId }: {
  items: LibraryItem[]; onEdit: (item: LibraryItem, trigger: HTMLElement) => void;
  onRemove: (item: LibraryItem) => void; disabled: boolean; onAdd: () => void; initialSelectedId?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId ?? null);
  const [menu, setMenu] = useState(false);
  const rail = useRef<HTMLDivElement>(null), menuRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(initialSelectedId ?? null);
  const latest = useRef(items);
  useEffect(() => { latest.current = items; }, [items]);
  const signature = items.map(item => item.canonicalWebtoonId).join('|');
  const selected = items.find(item => item.canonicalWebtoonId === selectedId) ?? items[0];

  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenu(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenu(false); menuRef.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [menu]);

  useEffect(() => {
    const stage = rail.current, count = latest.current.length;
    if (!stage || !count) return;
    const slots = Array.from(stage.children) as HTMLElement[];
    const buttons = slots.map((slot, index) => {
      slot.style.zIndex = String(20 + index);
      const button = slot.firstElementChild as HTMLButtonElement;
      button.tabIndex = -1;
      button.setAttribute('aria-current', 'false');
      return button;
    });
    const supportsScrollEnd = 'onscrollend' in stage;
    let frame = 0, timer: ReturnType<typeof setTimeout> | undefined, motion = 0;
    let step = 116, width = 210, suppressUntil = 0, keyboardNavigation = false, nativeTouch = false, touchStartLeft = 0;
    let currentIndex = -1, measuredWidth = -1, measuredHeight = -1;
    let gesture: { id: number; x: number; y: number; left: number; lastX: number; at: number; velocity: number; dragging: boolean } | null = null;
    const paint = () => {
      const raw = Math.max(0, Math.min(count - 1, stage.scrollLeft / step));
      const frames = collectionShelfFrames(slots.length, raw, width, step);
      frames.forEach((value, index) => {
        const button = buttons[index], visible = String(value.visible);
        if (button.dataset.visible !== visible) {
          button.dataset.visible = visible;
          button.setAttribute('aria-hidden', String(!value.visible));
        }
        // Only the five or six visible covers need new transforms/layers.
        if (!value.visible) return;
        button.style.transform = `translate3d(calc(-50% + ${value.x}px), ${value.y}px, 0) rotate(${value.rotation}deg) scale(${value.scale})`;
        button.style.setProperty('--collection-cover-opacity', String(value.opacity));
      });
      const nextIndex = Math.round(raw);
      if (nextIndex !== currentIndex) {
        if (buttons[currentIndex]) { buttons[currentIndex].tabIndex = -1; buttons[currentIndex].setAttribute('aria-current', 'false'); }
        if (buttons[nextIndex]) { buttons[nextIndex].tabIndex = 0; buttons[nextIndex].setAttribute('aria-current', 'true'); }
        currentIndex = nextIndex;
      }
    };
    const selectCurrent = () => {
      const index = Math.round(stage.scrollLeft / step);
      const id = latest.current[Math.max(0, Math.min(count - 1, index))]?.canonicalWebtoonId;
      if (id && id !== selectedRef.current) { selectedRef.current = id; setSelectedId(id); setMenu(false); }
    };
    const jump = (left: number) => {
      cancelAnimationFrame(motion); motion = 0; cancelAnimationFrame(frame); frame = 0;
      stage.scrollLeft = left; paint();
    };
    const settle = () => {
      if (gesture || nativeTouch || motion) return;
      const raw = stage.scrollLeft / step, index = Math.round(raw);
      if (Math.abs(raw - index) > .01) { animate(index * step); return; }
      // Changing long captions during a finger/fling gesture reflows the page.
      selectCurrent();
      stage.dataset.moving = 'false';
      if (keyboardNavigation) { keyboardNavigation = false; (slots[Math.round(stage.scrollLeft / step)]?.firstElementChild as HTMLButtonElement)?.focus({ preventScroll: true }); }
    };
    const animate = (left: number, velocity = 0) => {
      stage.dataset.moving = 'true';
      cancelAnimationFrame(motion); clearTimeout(timer); cancelAnimationFrame(frame); frame = 0;
      const start = stage.scrollLeft, target = Math.max(0, Math.min((slots.length - 1) * step, left));
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { jump(target); settle(); return; }
      const started = performance.now();
      const tick = (now: number) => {
        const value = collectionShelfSpring(start, target, velocity, now - started);
        stage.scrollLeft = value.done ? target : value.position; paint();
        if (value.done) { motion = 0; settle(); }
        else motion = requestAnimationFrame(tick);
      };
      motion = requestAnimationFrame(tick);
    };
    const queueSettle = () => {
      clearTimeout(timer);
      // Native scrollend includes momentum; a short timer can interrupt a fling.
      if (!supportsScrollEnd) timer = setTimeout(settle, 240);
    };
    const scroll = () => {
      if (motion) return; // The spring already paints once per animation frame.
      stage.dataset.moving = 'true';
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); });
      queueSettle();
    };
    const resize = () => {
      if (stage.clientWidth === measuredWidth && stage.clientHeight === measuredHeight) return;
      measuredWidth = stage.clientWidth; measuredHeight = stage.clientHeight;
      const style = getComputedStyle(stage);
      step = parseFloat(style.getPropertyValue('--collection-step')) || 116;
      width = parseFloat(style.getPropertyValue('--collection-cover')) || 210;
      const index = Math.max(0, latest.current.findIndex(item => item.canonicalWebtoonId === selectedRef.current));
      jump(index * step);
      selectCurrent();
      stage.dataset.moving = 'false';
    };
    const down = (event: PointerEvent) => {
      // Touch uses native scrolling/inertia. Pointer-capturing fingers competes
      // with mobile panning, especially when a swipe is slightly diagonal.
      if (event.pointerType === 'touch' || !event.isPrimary || event.button !== 0 || count < 2) return;
      cancelAnimationFrame(motion); motion = 0; clearTimeout(timer);
      stage.dataset.moving = 'true';
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, left: stage.scrollLeft, lastX: event.clientX, at: performance.now(), velocity: 0, dragging: false };
    };
    const move = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (!gesture.dragging) {
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) { gesture = null; return; }
        if (Math.abs(dx) < 7) return;
        gesture.dragging = true; stage.classList.add('is-dragging'); stage.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
      const now = performance.now();
      gesture.velocity = -(event.clientX - gesture.lastX) / Math.max(now - gesture.at, 1);
      gesture.lastX = event.clientX; gesture.at = now;
      stage.scrollLeft = gesture.left - dx;
    };
    const finish = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const saved = gesture; gesture = null; stage.classList.remove('is-dragging');
      if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      if (saved.dragging) {
        suppressUntil = performance.now() + 350;
        const velocity = performance.now() - saved.at < 100 ? saved.velocity : 0;
        animate(collectionShelfReleaseTarget(stage.scrollLeft, event.type === 'pointercancel' ? 0 : velocity, step), event.type === 'pointercancel' ? 0 : velocity);
      } else settle();
    };
    const click = (event: MouseEvent) => {
      if (performance.now() < suppressUntil) { event.preventDefault(); event.stopPropagation(); return; }
      const target = (event.target as Element).closest<HTMLButtonElement>('[data-shelf-index]');
      if (!target) return;
      const index = Number(target.dataset.shelfIndex);
      if (index !== Math.round(stage.scrollLeft / step)) {
        event.preventDefault(); event.stopPropagation(); animate(index * step);
      }
    };
    const key = (event: KeyboardEvent) => {
      if (count < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault(); keyboardNavigation = true; animate((Math.round(stage.scrollLeft / step) + (event.key === 'ArrowRight' ? 1 : -1)) * step);
    };
    const wheel = () => { cancelAnimationFrame(motion); motion = 0; queueSettle(); };
    const touchStart = () => {
      stage.dataset.moving = 'true';
      nativeTouch = true; touchStartLeft = stage.scrollLeft;
      cancelAnimationFrame(motion); motion = 0; clearTimeout(timer);
    };
    const touchEnd = (event: TouchEvent) => {
      if (event.touches.length) return;
      nativeTouch = false;
      if (Math.abs(stage.scrollLeft - touchStartLeft) > 3) suppressUntil = performance.now() + 350;
      queueSettle();
      // A tap can interrupt a spring without producing a new native scrollend.
      if (Math.abs(stage.scrollLeft - touchStartLeft) <= 3) timer = setTimeout(settle, 180);
    };
    const preventDrag = (event: DragEvent) => event.preventDefault();
    stage.addEventListener('scroll', scroll, { passive: true }); stage.addEventListener('scrollend', settle);
    stage.addEventListener('touchstart', touchStart, { passive: true });
    stage.addEventListener('touchend', touchEnd, { passive: true }); stage.addEventListener('touchcancel', touchEnd, { passive: true });
    stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move, { passive: false });
    stage.addEventListener('pointerup', finish); stage.addEventListener('pointercancel', finish);
    stage.addEventListener('click', click, true); stage.addEventListener('keydown', key); stage.addEventListener('dragstart', preventDrag);
    stage.addEventListener('wheel', wheel, { passive: true });
    const observer = new ResizeObserver(resize); observer.observe(stage); resize();
    return () => {
      cancelAnimationFrame(frame); cancelAnimationFrame(motion); clearTimeout(timer); observer.disconnect();
      stage.removeEventListener('scroll', scroll); stage.removeEventListener('scrollend', settle);
      stage.removeEventListener('touchstart', touchStart); stage.removeEventListener('touchend', touchEnd); stage.removeEventListener('touchcancel', touchEnd);
      stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', finish); stage.removeEventListener('pointercancel', finish);
      stage.removeEventListener('click', click, true); stage.removeEventListener('keydown', key); stage.removeEventListener('dragstart', preventDrag);
      stage.removeEventListener('wheel', wheel);
    };
  }, [signature, initialSelectedId]);

  if (!selected) return <div className="wm-collection-empty"><MatchIcon name="book"/><h2>좋아하는 이야기를 진열해 보세요</h2><p>담은 작품에서 추천한 작품이 여기에 모여요.</p><button type="button" onClick={onAdd}>담은 작품 보기 <MatchIcon name="chevron"/></button></div>;
  return <>
    <div ref={rail} className="wm-collection-fan" role="region" aria-label="좌우로 넘기는 추천 작품 진열대" aria-roledescription="캐러셀">
      {items.map((item, index) => <div className="wm-collection-slot" key={item.canonicalWebtoonId}><button type="button" className={`wm-collection-fan-cover${!item.recommendationComment?.trim() ? ' is-comment-missing' : ''}`} data-shelf-index={index} aria-label={`${item.title} 감상 기록 수정`} onClick={event => onEdit(item, event.currentTarget)}><WorkCover item={item} decorative eager sizes="210px"/></button></div>)}
    </div>
    <article className="wm-collection-caption">
      <div className="wm-collection-caption-heading"><h2><button type="button" className="wm-collection-caption-title" aria-label={`${selected.title} 감상 기록 수정`} onClick={event => onEdit(selected, event.currentTarget)}><ScrollingWorkTitle title={selected.title}/></button></h2><button type="button" className="wm-collection-own-rating" aria-label={`${selected.title} 별점 수정`} onClick={event => onEdit(selected, event.currentTarget)}>{selected.rating === null ? '별점 미기록' : `★ ${selected.rating.toFixed(1)}`}</button></div>
      <div className="wm-collection-caption-meta"><span>{recommendationGenreLabel(selected.mainGenre)} · {selected.status ? (LIBRARY_STATUSES as Record<string,string>)[selected.status] : '상태 미기록'}</span><small>{String(items.indexOf(selected) + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}</small></div>
      {selected.recommendationComment?.trim() ? <button type="button" className="wm-collection-review" aria-label={`${selected.title} 작품 후기 수정`} onClick={event => onEdit(selected, event.currentTarget)}>{selected.recommendationComment}{selected.recommendationCommentEdited ? <small>수정됨</small> : null}</button> : <button type="button" className="wm-collection-review-needed" onClick={event => onEdit(selected, event.currentTarget)}><b>!</b> 추천 한마디</button>}
      <div className="wm-collection-caption-tools"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg> 나만의 메모</span><div ref={menuRef} className="wm-collection-caption-menu"><button type="button" aria-label="선택한 작품 관리" aria-expanded={menu} aria-controls="wm-shelf-actions" onClick={() => setMenu(!menu)}><MatchIcon name="more"/></button>{menu ? <div id="wm-shelf-actions"><button type="button" onClick={event => { setMenu(false); onEdit(selected, event.currentTarget); }}><MatchIcon name="edit"/>감상 기록 수정</button><button type="button" disabled={disabled} onClick={() => { setMenu(false); onRemove(selected); }}><MatchIcon name="close"/>진열대에서 빼기</button></div> : null}</div></div>
      <button type="button" className="wm-collection-memo" aria-label={`${selected.title} 나만의 메모 수정`} onClick={event => onEdit(selected, event.currentTarget)}>{selected.privateMemoTitle?<strong>{selected.privateMemoTitle}</strong>:null}<span>{selected.privateMemo}</span></button>
    </article>
  </>;
}
