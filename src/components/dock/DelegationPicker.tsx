'use client';

// ─────────────────────────────────────────────────────────────────────────────
// src/components/dock/DelegationPicker.tsx
//
// A SMALL FILTERABLE LIST OF DELEGATIONS, for the comment dock (Dec 2026): who raised a point of
// information, and which delegation an unmoderated-caucus note is about.
//
// A Portal popover at fixed coordinates, converted into #fit-root's scaled space (`anchorBox` /
// `place`, which flips above the trigger near the bottom edge), so it is never clipped by the
// dock's own overflow. Presentation only: it holds a query and an active row, it writes nothing.
// A typed filter matches the name as the surface shows it and the stored name; Enter picks the
// active row, the arrows move, Escape closes (and stops there, so it never also closes a dialog
// underneath). Round flags go through SeatCircleFlag and names through <SeatName>: never an
// ellipsis (CLAUDE.md §8 rule 11).
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Portal from '@/components/Portal';
import { SeatCircleFlag } from '@/components/CircleFlag';
import SeatName from '@/components/SeatName';
import { getCountryDisplayName } from '@/lib/countries';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import { anchorBox, place } from '@/components/voting/anchorPosition';

const W = 244;
const MAX_H = 268;

export default function DelegationPicker({ anchor, options, onPick, onClose, placeholder }: {
  /** The trigger the list hangs from. */
  anchor: HTMLElement | null;
  /** Stored delegation names to choose from, in the order to show. */
  options: string[];
  onPick: (country: string) => void;
  onClose: () => void;
  placeholder?: string;
}) {
  const { language } = useLanguage();
  const t = useT();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .map((c) => ({ country: c, label: getCountryDisplayName(c, language) }))
      .filter((o) => !q || o.label.toLowerCase().includes(q) || o.country.toLowerCase().includes(q))
      .sort((a, b) => {
        // A name that STARTS with the query first, then the alphabet.
        const sa = q && a.label.toLowerCase().startsWith(q) ? 0 : 1;
        const sb = q && b.label.toLowerCase().startsWith(q) ? 0 : 1;
        return sa - sb || a.label.localeCompare(b.label, language);
      });
  }, [options, query, language]);

  const reposition = useCallback(() => {
    if (!anchor) return;
    const box = anchorBox(anchor);
    const h = Math.min(MAX_H, boxRef.current?.offsetHeight ?? MAX_H);
    const p = place(box, W, h, 'start');
    setPos((prev) => (prev && prev.left === p.left && prev.top === p.top ? prev : p));
  }, [anchor]);

  useLayoutEffect(() => {
    // The Portal mounts its target one effect later, and the list height changes as it filters:
    // measure now (in a frame callback, so no state is set synchronously) and once more after.
    let raf2 = 0;
    const raf = requestAnimationFrame(() => { reposition(); raf2 = requestAnimationFrame(reposition); });
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(raf2); };
  }, [reposition, shown.length]);

  useEffect(() => {
    const onScroll = () => reposition();
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (boxRef.current?.contains(target) || anchor?.contains(target)) return;
      onClose();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [anchor, onClose, reposition]);

  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>(`[data-pick-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, shown.length]);

  const pick = (country: string) => {
    onPick(country);
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  };

  return (
    <Portal>
      <div
        ref={boxRef}
        role="dialog"
        aria-label={placeholder ?? t('fb_pick_search')}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
        }}
        className="fixed z-[80] flex flex-col overflow-hidden rounded-2xl"
        style={{
          left: pos?.left ?? -9999, top: pos?.top ?? -9999, width: W, maxHeight: MAX_H,
          backgroundColor: '#FAF8F3', fontFamily: 'var(--font-brand), sans-serif',
          boxShadow: '0 12px 32px rgba(27,56,40,0.28), 0 2px 6px rgba(27,56,40,0.16), inset 0 0 0 1px rgba(27,56,40,0.10)',
        }}
      >
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(shown.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); if (shown[active]) pick(shown[active].country); }
          }}
          placeholder={placeholder ?? t('fb_pick_search')}
          aria-label={placeholder ?? t('fb_pick_search')}
          autoComplete="off"
          spellCheck={false}
          className="shrink-0 bg-transparent px-3.5 py-2.5 text-[13px] font-semibold outline-none"
          style={{ color: '#1C1410', borderBottom: '1px solid rgba(27,56,40,0.12)' }}
        />
        <div role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
          {shown.length === 0 ? (
            <p className="m-0 px-3.5 py-3 text-center text-[12.5px]" style={{ color: '#6A5A4A' }}>{t('fb_pick_none')}</p>
          ) : shown.map((o, i) => (
            <button
              key={o.country}
              type="button"
              role="option"
              aria-selected={i === active}
              data-pick-index={i}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o.country)}
              className="flex w-full items-center gap-2.5 px-3.5 py-1.5 text-start focus:outline-none"
              style={{ backgroundColor: i === active ? 'rgba(27,56,40,0.08)' : 'transparent', cursor: 'pointer' }}
            >
              <SeatCircleFlag country={o.country} size={20} decorative className="shrink-0" />
              <SeatName
                name={o.label}
                max={22}
                className="min-w-0 flex-1 text-[13px] font-semibold leading-tight"
                style={{ color: '#1C1410' }}
              />
            </button>
          ))}
        </div>
      </div>
    </Portal>
  );
}
