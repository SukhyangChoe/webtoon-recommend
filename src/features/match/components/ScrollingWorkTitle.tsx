'use client';

import { useEffect, useRef } from 'react';
import { recommendationTitleMotion } from '../config/recommendationPresentation.mjs';

/** The same measured, fixed-speed title pan in recommendations and the collection. */
export function ScrollingWorkTitle({ title, as: Heading = 'span' }: { title: string; as?: 'span' | 'h2' | 'h3' | 'h4' }) {
  const headingRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const heading = headingRef.current;
    const text = heading?.firstElementChild as HTMLSpanElement | null;
    if (!heading || !text) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const overflow = Math.max(0, text.offsetWidth - heading.clientWidth);
      const { travel, duration, moveStartPercent, moveEndPercent } = recommendationTitleMotion(overflow ? overflow + 2 : 0);
      // Keep the entire title as one accessible heading, without duplicated text.
      heading.dataset.overflow = String(heading.clientWidth > 0 && overflow > 1);
      text.style.setProperty('--wm-title-travel', `${-travel}px`);
      text.style.setProperty('--wm-title-duration', `${duration}s`);
      text.style.setProperty('--wm-title-move-start', `${moveStartPercent}%`);
      text.style.setProperty('--wm-title-move-end', `${moveEndPercent}%`);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(heading);
    resize.observe(text);
    const visibility = new IntersectionObserver(([entry]) => {
      heading.dataset.visible = String(entry.isIntersecting);
    });
    visibility.observe(heading);
    measure();
    void document.fonts.ready.then(measure);
    return () => { disposed = true; resize.disconnect(); visibility.disconnect(); };
  }, [title]);
  return <Heading ref={node => { headingRef.current = node; }} className="wm-scrolling-title" title={title}><span>{title}</span></Heading>;
}
