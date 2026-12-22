'use client';

// The Moderator's pop-up for a new cabinet directive (Peter, 22 Dec 2026): the backroom's "New Cabinet Directive!" pop-up, in the live room.
//   - Never over a speech. `hold` is true while a delegate's clock runs (and in roll call, a break, a right of reply); the pop-up comes
//     2 seconds after it turns false. Those are press-driven values, so nothing here runs per second.
//   - It also waits for any other dialog, and while the chair is typing somewhere (one check every 1.5 s, only while a directive waits).
//   - "Decide later", X, Escape or a click beside it puts every waiting directive away: they stay in Documents > Directives, counted on the
//     Documents tab, and pop up again only when their author sends them again.
// z 55 like the full-screen reader, over the floor and its panels. Reads and writes only through useCrisisRoom.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ScrollText, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { CK } from '@/app/crisis/crisisKit';
import PopBanner from '@/app/crisis/components/directives/PopBanner';
import type { CrisisRoom } from './useCrisisRoom';
import RoomDirectiveCard from './RoomDirectiveCard';

const AFTER_SPEECH_MS = 2000;
const RETRY_MS = 1500;

/** Something else has the chair's attention: a visible dialog, or a field they have typed in. An EMPTY field never counts: the
 *  "Add to speakers list" field holds the cursor most of the time. */
function busyElsewhere(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (el?.isContentEditable) return true;
  if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value.trim() !== '') return true;
  return Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"], [role="dialog"][aria-modal]')).some((x) => x.getClientRects().length > 0);
}

export default function RoomDirectivePopup({ room, hold }: { room: CrisisRoom; hold: boolean }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { isPutAway, putAway } = room;

  const pending = useMemo(
    () => (room.data?.directives ?? [])
      .filter((d) => d.kind === 'committee' && d.status === 'awaiting_chair' && !isPutAway(d))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [room.data, isPutAway],
  );
  const has = pending.length > 0;
  // A clock that starts again takes the pop-up away; it waits its 2 seconds again after it stops.
  if (open && (hold || !has)) setOpen(false);

  useEffect(() => {
    if (open || hold || !has) return;
    let t = window.setTimeout(function look() {
      if (document.visibilityState === 'visible' && !busyElsewhere()) setOpen(true);
      else t = window.setTimeout(look, RETRY_MS);
    }, AFTER_SPEECH_MS);
    return () => window.clearTimeout(t);
  }, [open, hold, has]);

  const current = pending.find((d) => d.id === pinned) ?? pending[0] ?? null;
  const shown = open && !!current && !room.stage;

  const later = () => { putAway(pending); setOpen(false); };
  const laterRef = useRef(later);
  useEffect(() => { laterRef.current = later; });
  useEffect(() => {
    if (!shown) return;
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented || document.querySelector('[data-image-lightbox]')) return;
        e.preventDefault();
        laterRef.current();
        return;
      }
      // The session's own shortcuts (Start, Next) never act behind the pop-up.
      if (!panel.current?.contains(e.target as Node)) return;
      e.stopPropagation();
      if (e.key !== 'Tab') return;
      const nodes = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])')).filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0]; const last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, [shown]);

  if (!shown || !current) return null;
  const at = pending.indexOf(current);
  const step = (by: number) => setPinned(pending[(at + by + pending.length) % pending.length].id);
  const round = { border: 0, background: CK.well, color: CK.inkSoft, borderRadius: 999, width: 32, height: 32, cursor: 'pointer', flex: 'none' } as const;
  const cls = 'grid place-items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]';

  return (
    <Portal>
      <div style={{ position: 'fixed', inset: 0, zIndex: 55, display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto', fontFamily: CK.font }}>
        <style>{`
          @keyframes rdp-in { from { opacity: 0; transform: translateY(16px) scale(0.97); } to { opacity: 1; transform: none; } }
          @keyframes rdp-fade { from { opacity: 0; } to { opacity: 1; } }
          .rdp { animation: rdp-in 240ms cubic-bezier(0.22,1,0.36,1); }
          .rdp-back { animation: rdp-fade 200ms ease-out; }
          @media (prefers-reduced-motion: reduce) { .rdp, .rdp-back { animation: none; } }
        `}</style>
        <div aria-hidden className="rdp-back" onMouseDown={() => { if (!panel.current?.querySelector('textarea')?.value.trim()) later(); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(42,10,12,0.62)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)' }} />
        <div ref={panel} role="dialog" aria-modal="true" aria-label="New cabinet directive" tabIndex={-1} className="rdp focus:outline-none" style={{ position: 'relative', width: 'min(660px, 100%)' }}>
          <PopBanner icon={<ScrollText size={26} strokeWidth={1.6} />}>New Cabinet Directive!</PopBanner>
          <RoomDirectiveCard
            key={current.id}
            room={room}
            d={current}
            role="moderator"
            onDone={() => setPinned(null)}
            topBar={
              <div className="flex items-center" style={{ gap: 4 }}>
                {pending.length > 1 && (<>
                  <button type="button" onClick={() => step(-1)} aria-label="Previous waiting directive" className={cls} style={round}><ChevronLeft size={16} strokeWidth={1.5} aria-hidden /></button>
                  <span style={{ fontSize: 13, fontWeight: 700, color: CK.inkSoft, fontVariantNumeric: 'tabular-nums', padding: '0 2px' }}>{at + 1} of {pending.length}</span>
                  <button type="button" onClick={() => step(1)} aria-label="Next waiting directive" className={cls} style={round}><ChevronRight size={16} strokeWidth={1.5} aria-hidden /></button>
                </>)}
                <button type="button" onClick={later} className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                  style={{ ...round, width: 'auto', gap: 5, padding: '0 12px 0 10px', marginLeft: 4, fontFamily: CK.font, fontSize: 13, fontWeight: 700 }}>
                  <X size={16} strokeWidth={1.5} aria-hidden />Decide later
                </button>
              </div>
            }
          />
        </div>
      </div>
    </Portal>
  );
}
