'use client';

// ─────────────────────────────────────────────────────────────────────────────
// SeatAddPopout: "Add a seat" in the floating chair sidebar (chair console R4b / R5, Nov 2026).
//
// A gold + with the words "Add a seat" on the same line, beside the quorum gauges. A press
// opens a white panel to the SIDE of the sidebar card (Portal, fixed coordinates converted
// into #fit-root's scaled space, clamped into the window, never clipped by the sidebar),
// holding the existing SeatAddField search in its `popout` variant: the same matching, the
// same commit and the same add (the chair page's handleDelegateAdd, every seat PRESENT).
// Escape on an empty field, a press outside, or the button again closes it.
//
// A Commenter (`locked`) sees the button dimmed; a press raises the "only the Moderator"
// notice and opens nothing. Not a security boundary (AGENTS.md rule 15).
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import Portal from '@/components/Portal';
import SeatAddField from '@/components/SeatAddField';
import { anchorBox } from '@/components/voting/anchorPosition';
import { useT } from '@/contexts/LanguageContext';

const OUTFIT = "var(--font-brand), sans-serif";
const PANEL_W = 320;
/** The caret's distance from the panel's top edge (its centre lines up with the button). */
const CARET_TOP = 30;

export default function SeatAddPopout({ delegates, onAdd, locked = null, chairNames = [], sessionCode }: {
  delegates: { country: string }[];
  onAdd: (country: string, options: { observer: boolean }) => void;
  locked?: { reason: string; onAttempt: () => void } | null;
  chairNames?: string[];
  /** The room code: names removed in Roll Call on this device come back as suggestions. */
  sessionCode?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; caret: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const reposition = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    // To the side of the sidebar CARD, not of the button: the panel must sit clear of the list.
    const card = (btn.closest('[data-sidebar-card]') as HTMLElement | null) ?? btn;
    const cardBox = anchorBox(card);
    const btnBox = anchorBox(btn);
    const h = panelRef.current?.offsetHeight ?? 240;
    const rtl = typeof document !== 'undefined' && getComputedStyle(document.documentElement).direction === 'rtl';
    const left = rtl
      ? Math.max(8, cardBox.left - 12 - PANEL_W)
      : Math.min(cardBox.right + 12, Math.max(8, cardBox.viewW - PANEL_W - 8));
    const centre = (btnBox.top + btnBox.bottom) / 2;
    const top = Math.min(Math.max(8, centre - CARET_TOP - 8), Math.max(8, cardBox.viewH - h - 8));
    const caret = centre - top - 8;
    setPos((prev) => (prev && prev.left === left && prev.top === top && prev.caret === caret ? prev : { left, top, caret }));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    // The Portal mounts its target one effect later: measure again then.
    const raf = requestAnimationFrame(reposition);
    return () => cancelAnimationFrame(raf);
  }, [open, reposition, delegates.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onMove = () => reposition();
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, reposition]);

  const close = () => { setOpen(false); btnRef.current?.focus(); };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-disabled={locked ? true : undefined}
        title={locked ? locked.reason : t('rollcall_add_seat_hint')}
        onClick={() => { if (locked) { locked.onAttempt(); return; } setOpen((v) => !v); }}
        className={`inline-flex items-center gap-[7px] ps-1 pe-3 @max-[318px]:gap-0 @max-[318px]:pe-1 rounded-full transition-[background-color,box-shadow,transform] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]/80 ${locked ? 'opacity-55 cursor-not-allowed' : 'active:scale-[0.97] hover:bg-[rgba(238,217,138,0.20)]'}`}
        style={{
          height: 34,
          backgroundColor: open ? 'rgba(238,217,138,0.22)' : 'rgba(238,217,138,0.12)',
          boxShadow: 'inset 0 0 0 1px rgba(238,217,138,0.35)',
          color: '#EED98A',
          fontFamily: OUTFIT,
          fontSize: 13,
          fontWeight: 700,
          whiteSpace: 'nowrap',
        }}
      >
        <span aria-hidden className="shrink-0 rounded-full flex items-center justify-center" style={{ width: 26, height: 26, backgroundColor: '#EED98A', color: '#1B3828' }}>
          <Plus size={14} strokeWidth={3} />
        </span>
        {/* Only the + when the sidebar is narrow (owner, 29 Nov 2026); the words stay readable to screen readers. */}
        <span className="@max-[318px]:sr-only">{t('rollcall_add_seat')}</span>
      </button>
      {open && !locked && (
        <Portal>
          <div
            ref={panelRef}
            role="dialog"
            aria-label={t('cc_add_seat_title')}
            className="fixed flex flex-col"
            style={{
              left: pos?.left ?? -9999,
              top: pos?.top ?? -9999,
              width: PANEL_W,
              // Above the floor panels (40 / 41), under every dialog (50+).
              zIndex: 48,
              padding: 14,
              gap: 6,
              borderRadius: 20,
              backgroundColor: '#FFFFFF',
              boxShadow: '0 24px 56px rgba(27,56,40,0.28), 0 4px 12px rgba(27,56,40,0.12)',
              fontFamily: OUTFIT,
              visibility: pos ? 'visible' : 'hidden',
            }}
          >
            <span
              aria-hidden
              className="absolute rtl:hidden"
              style={{ left: -7, top: pos?.caret ?? CARET_TOP, width: 16, height: 16, backgroundColor: '#FFFFFF', transform: 'rotate(45deg)', borderRadius: 3 }}
            />
            <h3 className="m-0 relative" style={{ fontSize: 16, fontWeight: 800, color: '#1C1410', padding: '2px 4px 6px' }}>{t('cc_add_seat_title')}</h3>
            <div className="relative">
              <SeatAddField delegates={delegates} onAdd={onAdd} chairNames={chairNames} variant="popout" onClose={close} sessionCode={sessionCode} />
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
