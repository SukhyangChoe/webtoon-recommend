'use client';
import { MatchDialog } from './MatchDialog';
export function LowRatingRecommendationDialog({ works, onConfirm, onClose }: {
  works: Array<{title:string;rating:number|null}>; onConfirm:()=>void; onClose:()=>void;
}) {
  return <MatchDialog titleId="wm-low-rating-title" onClose={onClose} className="wm-low-rating-dialog">
    <h2 id="wm-low-rating-title">낮은 별점의 작품도 추천할까요?</h2>
    <ul>{works.map((work,index)=><li key={index}><strong>{work.title}</strong><span>★ {work.rating?.toFixed(1)}</span></li>)}</ul>
    <p>3점 미만의 별점을 남긴 작품이에요. 추천하면 <strong>취향 계산에는 5점 작품과 같은 비중으로 강하게 반영</strong>돼요. 남긴 별점은 그대로 유지해요.</p>
    <div className="wm-low-rating-actions"><button type="button" onClick={onClose}>돌아가기</button><button type="button" className="match-button" onClick={onConfirm}>그래도 추천하기</button></div>
  </MatchDialog>;
}
