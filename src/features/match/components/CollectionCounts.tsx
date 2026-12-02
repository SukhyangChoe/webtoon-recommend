'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

type Counts = { totalCount: number | null; recommendationCount: number | null };
type UpdateCounts = (profileId: string, update: Partial<Counts>) => void;
const unknownCounts: Counts = { totalCount: null, recommendationCount: null };
const CollectionCountsContext = createContext<{ byProfile: Record<string, Counts>; updateCounts: UpdateCounts } | null>(null);

/** Counts live with the shared layout, rather than restarting on every collection tab. */
export function CollectionCountsProvider({ children }: { children: ReactNode }) {
  const [byProfile, setByProfile] = useState<Record<string, Counts>>({});
  const updateCounts = useCallback<UpdateCounts>((profileId, update) => {
    setByProfile(previous => {
      const current = previous[profileId] ?? unknownCounts;
      const next = { ...current };
      for (const key of ['totalCount', 'recommendationCount'] as const) {
        const value = update[key];
        if (typeof value === 'number' && Number.isInteger(value) && value >= 0) next[key] = value;
      }
      if (next.totalCount === current.totalCount && next.recommendationCount === current.recommendationCount) return previous;
      return { ...previous, [profileId]: next };
    });
  }, []);
  useEffect(() => {
    const changed = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (typeof detail?.profileId === 'string') updateCounts(detail.profileId, { recommendationCount: detail.count });
    };
    window.addEventListener('match-recommendations-changed', changed);
    return () => window.removeEventListener('match-recommendations-changed', changed);
  }, [updateCounts]);
  const value = useMemo(() => ({ byProfile, updateCounts }), [byProfile, updateCounts]);
  return <CollectionCountsContext.Provider value={value}>{children}</CollectionCountsContext.Provider>;
}

export function useCollectionCounts(profileId: string) {
  const context = useContext(CollectionCountsContext);
  if (!context) throw new Error('CollectionCountsProvider is required');
  const publish = context.updateCounts;
  const updateCounts = useCallback((update: Partial<Counts>) => publish(profileId, update), [publish, profileId]);
  return { counts: context.byProfile[profileId] ?? unknownCounts, updateCounts };
}
