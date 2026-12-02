'use client';
import { useState } from 'react';
import { platformMark } from '../config/platformMarks.mjs';

export function PlatformMark({platform,officialUrl}:{platform:string;officialUrl?:string|null}) {
  const mark=platformMark(platform,officialUrl);
  const [failed,setFailed]=useState<string|null>(null);
  return <span className="wm-work-platform" title={platform} role="img" aria-label={platform}>{mark&&failed!==mark.src?
    // eslint-disable-next-line @next/next/no-img-element -- Locally saved official site icon, rendered at 24px.
    <img src={mark.src} width={24} height={24} alt="" aria-hidden="true" onError={()=>setFailed(mark.src)} />
    :<span className="wm-work-platform-fallback">{platform}</span>}</span>;
}
