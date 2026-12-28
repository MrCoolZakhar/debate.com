'use client';
// Gavelling Crisis: the "there is more below" sign of a delegate home column. From a laptop up each column scrolls inside itself with no
// scroll bar, so a card cut by the bottom edge looked like a fault (28 Dec 2026). While something is hidden below, the column fades out
// at its end and a small button names it and scrolls there. On a phone the page itself scrolls and this draws nothing.

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { CK } from '../../crisisKit';

export const COLUMN_MORE_CSS = `
.dh-more { display: none; }
@media (min-width: 1280px) and (min-height: 620px) {
  .dh-more { display: flex; position: sticky; bottom: -3px; z-index: 4; flex: none; height: 0; margin: -16px -3px 0; align-items: flex-end; justify-content: center; pointer-events: none; opacity: 0; transition: opacity 180ms cubic-bezier(0.23, 1, 0.32, 1); }
  .dh-more::before { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 72px; background: linear-gradient(to bottom, rgba(239,226,217,0), rgba(239,226,217,0.96) 78%); }
  .dh-more[data-on] { opacity: 1; }
  .dh-more[data-on] > button { pointer-events: auto; }
  .dh-more:not([data-on]) > button { visibility: hidden; }
}
@media (prefers-reduced-motion: reduce) { .dh-more { transition: none; } }
`;

export default function ColumnMore({ label }: { label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const col = box.current?.parentElement;
    if (!col) return undefined;
    // A sliver of padding below the last card is not worth a sign.
    const look = () => setMore(col.scrollHeight - col.clientHeight - col.scrollTop > 28);
    const sizes = new ResizeObserver(look);
    sizes.observe(col);
    for (const child of Array.from(col.children)) if (child !== box.current) sizes.observe(child);
    col.addEventListener('scroll', look, { passive: true });
    return () => { sizes.disconnect(); col.removeEventListener('scroll', look); };
  }, []);

  const down = () => {
    const col = box.current?.parentElement;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    col?.scrollBy({ top: col.clientHeight * 0.7, behavior: calm ? 'auto' : 'smooth' });
  };

  return (
    <div ref={box} className="dh-more" data-on={more ? '' : undefined}>
      <button type="button" onClick={down}
        className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
        style={{ position: 'relative', gap: 5, marginBottom: 8, border: 0, borderRadius: 12, padding: '6px 10px 6px 13px', cursor: 'pointer', background: CK.card, color: CK.red, boxShadow: CK.shadow, fontFamily: CK.font, fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}>
        {label}<ChevronDown size={15} strokeWidth={1.8} aria-hidden />
      </button>
    </div>
  );
}
