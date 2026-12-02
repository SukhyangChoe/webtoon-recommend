import Link from 'next/link';
import type { Ref } from 'react';
import { MatchIcon } from './MatchIcon';

export function CollectionHeader({ publicProfileId, onAdd, addDisabled = false, addRef, titleRef }: {
  publicProfileId: string;
  onAdd?: () => void;
  addDisabled?: boolean;
  addRef?: Ref<HTMLButtonElement>;
  titleRef?: Ref<HTMLHeadingElement>;
}) {
  return <header className="wm-collection-heading">
    <h1 id="wm-library-title" ref={titleRef} tabIndex={-1}>내 컬렉션</h1>
    {onAdd ? <button ref={addRef} type="button" className="wm-collection-add" disabled={addDisabled} onClick={onAdd}><MatchIcon name="plus" />작품 담기</button>
      : <Link className="wm-collection-add" href={`/match/result/${publicProfileId}/library?add=1`}><MatchIcon name="plus" />작품 담기</Link>}
  </header>;
}
