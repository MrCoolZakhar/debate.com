'use client';

// The small i beside a "Special {ticket}" line (owner, 12 Nov 2026): its
// sentence opens on hover and on tap, through Portal at fixed coordinates
// (flipped and kept inside the screen), and closes on an outside tap or Escape.
// Prompt 101: the room below ends at a sticky bar under it (/pay's pay bar,
// .gv-pay-bar), so the bubble flips upward instead of opening behind the bar,
// and it is placed again once its real height is known.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import Portal from '@/components/Portal';

const W = 280;

/** Where the bubble goes: under the button, or above it when the room below (to the screen's edge, or to the
 *  top of a sticky bar under the button) is too small. */
function placeFor(btn: HTMLElement | null, h: number): { top: number; left: number } | null {
  const r = btn?.getBoundingClientRect();
  if (!r) return null;
  const left = Math.max(8, Math.min(window.innerWidth - W - 8, r.left + r.width / 2 - W / 2));
  let floor = window.innerHeight;
  document.querySelectorAll<HTMLElement>('.gv-pay-bar').forEach(bar => {
    const b = bar.getBoundingClientRect();
    if (b.height > 0 && b.top > r.bottom && b.top < floor) floor = b.top;
  });
  const below = r.bottom + 8;
  return { top: below + h + 8 > floor ? Math.max(8, r.top - h - 8) : below, left };
}

export default function SpecialFeeInfoButton({ text }: { text: string }) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [pinned, setPinned] = useState(false);
  const closeTimer = useRef<number | null>(null);

  const place = useCallback(() => {
    const p = placeFor(btnRef.current, popRef.current?.offsetHeight ?? 90);
    if (p) setPos(p);
  }, []);
  // Once drawn, move it with its real height (the first placement guessed 90px): written to the node, no state.
  const shown = !!pos;
  useLayoutEffect(() => {
    const node = popRef.current;
    if (!shown || !node) return;
    const p = placeFor(btnRef.current, node.offsetHeight);
    if (p) node.style.top = `${p.top}px`;
  }, [shown]);

  const open = () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); place(); };
  const closeSoon = () => {
    if (pinned) return;
    closeTimer.current = window.setTimeout(() => setPos(null), 120);
  };

  useEffect(() => {
    if (!pos) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setPinned(false); setPos(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPinned(false); setPos(null); } };
    const onMove = () => place();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [pos, place]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="Why this fee"
        aria-expanded={!!pos}
        onMouseEnter={open}
        onMouseLeave={closeSoon}
        onFocus={open}
        onBlur={closeSoon}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (pos && pinned) { setPinned(false); setPos(null); } else { setPinned(true); open(); } }}
        className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main,#1B3828)]"
        style={{ border: 'none', background: 'none', padding: 2, margin: '0 0 0 4px', cursor: 'pointer', color: 'var(--gv-main, #1B3828)', verticalAlign: '-2px', lineHeight: 0 }}
      >
        <Info size={15} strokeWidth={1.75} aria-hidden />
      </button>
      {pos && (
        <Portal>
          <div
            ref={popRef}
            role="tooltip"
            onMouseEnter={open}
            onMouseLeave={closeSoon}
            style={{
              position: 'fixed', top: pos.top, left: pos.left, width: W, maxWidth: 'calc(100vw - 16px)', zIndex: 10000,
              padding: '10px 12px', borderRadius: 12, background: '#FFFFFF', color: '#1C1410',
              fontFamily: 'var(--font-brand), sans-serif', fontSize: 13, lineHeight: 1.5, fontWeight: 500,
              boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 12px 28px -12px rgba(27,56,40,0.35)', overflowWrap: 'anywhere',
            }}
          >
            {text}
          </div>
        </Portal>
      )}
    </>
  );
}
