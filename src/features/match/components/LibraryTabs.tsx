'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useCollectionCounts } from './CollectionCounts';

export function LibraryTabs({ publicProfileId, active, recommendationsHref, totalCount, recommendationCount }: {
  publicProfileId: string;
  active: 'library' | 'recommendations';
  recommendationsHref?: string;
  totalCount: number | null;
  recommendationCount: number | null;
}) {
  const { counts, updateCounts } = useCollectionCounts(publicProfileId);
  useEffect(() => { updateCounts({ totalCount, recommendationCount }); }, [totalCount, recommendationCount, updateCounts]);
  const base = `/match/result/${publicProfileId}`;
  return <nav className="wm-shelf-tabs" aria-label="컬렉션 보기 선택">
    <Link href={`${base}/library`} aria-current={active === 'library' ? 'page' : undefined}><span>전체 작품</span><small>{totalCount ?? counts.totalCount ?? '…'}</small></Link>
    <Link href={recommendationsHref ?? `${base}/recommendations`} aria-current={active === 'recommendations' ? 'page' : undefined}><span>추천 모아보기</span><small>{recommendationCount ?? counts.recommendationCount ?? '…'}/10</small></Link>
  </nav>;
}
