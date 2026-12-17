'use client';

// ─────────────────────────────────────────────────────────────────────────────
// SidebarFlagRail: the chair sidebar, collapsed (15 Sep 2026).
//
// A narrow card with the committee emblem at the top, then the round flags of the queue in speaking order,
// the delegation holding the floor first (gold ring + microphone), then the list with
// small order numbers. Every item is a button that reopens the sidebar, and so is the
// emblem; the divider beside the column (SidebarResizer) drags it back open too.
//
// Reads the SAME committee object the expanded RollCallPanel is given (the GSL, or the
// caucus queue with `currentSpeaker: null` and the caucus speaker in `caucus`), so the two
// views can never disagree about the order. Memoised on the fields it reads, so a timer
// tick on the chair page does not re-render it.
//
// ── REORDER (15 Sep 2026) ────────────────────────────────────────────────────
// With `onReorderList` (the Moderator, session not ended) the QUEUED flags can be dragged
// up and down, exactly like the expanded list: the speaker holding the floor is never
// draggable and never a drop target. A mouse or pen lifts a flag after ROW_SLOP px; a
// finger lifts it after a LONG_PRESS_MS hold (moving first scrolls instead). A click with
// no movement still reopens the sidebar. ArrowUp / ArrowDown on a focused flag moves it one
// place. The drop is committed through the SAME `onReorderList` the expanded list uses
// (handleReorderSpeakersList / handleReorderCaucusQueue -> updateLocal + the chained
// reorderSpeakersList RPC), with the full list built the same way. Per-move work writes
// the DOM through a ref; React state changes only when the drop slot changes. Nothing here
// touches the committee object directly, updateLocal or localUpdateTime (RULES 3/4).
//
// R5Rail (29 Nov 2026): a floating forest card that FILLS its parent box (the shell sets the
// gutters). The emblem and the committee's short name sit on top, every queued delegation is
// drawn in one scrollable column (no cap, no connecting line), and a compact quorum readout and
// the gold reopen button sit under it. It no longer reads `--floor-bar-h`.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, Mic } from 'lucide-react';
import type { Committee } from '@/lib/types';
import { getCountryDisplayName } from '@/lib/countries';
import { SeatCircleFlag, RAIL_MONOGRAM } from '@/components/CircleFlag';
import { CommitteeEmblem } from '@/components/CommitteeIdentityBadge';
import { liveCaucus } from '@/components/FeedbackLogPanel';
import { useLanguage, useT } from '@/contexts/LanguageContext';

const FLAG = 48;
const SPEAKER_FLAG = 56;
/** Mouse / pen movement before a flag lifts (below it, the press is a click). */
const ROW_SLOP = 5;
/** Touch: hold this long without moving to lift a flag. */
const LONG_PRESS_MS = 350;
/** Touch: moving further than this before the hold completes scrolls instead. */
const TOUCH_CANCEL = 8;
/** How far a lifted flag moves toward the floor, clear of the drop line. 10 keeps it and its
 *  number badge inside the column, which clips (overflow-y: auto). */
const LIFT_NUDGE = 10;
type ListEntry = { delegateId: string; country: string };

interface DragState {
  id: string;
  pointerId: number;
  touch: boolean;
  startY: number;
  startX: number;
  lastY: number;
  active: boolean;
  slot: number;
  el: HTMLElement | null;
  scale: number;
  timer: number | null;
  /** Horizontal offset of the lifted flag, toward the inline end (px). */
  nudge: number;
}

function SidebarFlagRailInner({
  committee,
  emblem,
  onExpand,
  onReorderList,
  readyDelegateId = null,
  label: shortName,
  present,
}: {
  committee: Committee;
  emblem: { src: string | null; monogram: string; alt: string };
  onExpand: () => void;
  /** The expanded list's reorder handler. Omit for a Commenter, an ended session, or a
   *  list that is not reorderable (the unmoderated caucus). Must be stable (memo key). */
  onReorderList?: (next: ListEntry[]) => void;
  /** The first GSL delegate drawn "Ready to speak" on an empty floor (chair page `onDeck`).
   *  Presentation only: #1, still draggable, a quiet gold ring, no microphone. */
  readyDelegateId?: string | null;
  /** The committee's short name, drawn in gold under the emblem. Nothing when absent. */
  label?: string;
  /** Delegations present (observers included, like QuorumRings). No readout when undefined. */
  present?: number;
}) {
  const t = useT();
  const { language } = useLanguage();
  // The latest onExpand without making it a memo key: the chair page passes an inline arrow
  // and re-renders every second while a clock runs.
  const expandRef = useRef(onExpand);
  useEffect(() => { expandRef.current = onExpand; });
  const expand = () => expandRef.current();
  const caucus = liveCaucus(committee);
  const byId = new Map(committee.delegates.map((d) => [d.id, d]));
  const speaker = committee.currentSpeaker?.delegateId
    ? byId.get(committee.currentSpeaker.delegateId) ?? null
    : (caucus?.currentSpeaker ? committee.delegates.find((d) => d.country === caucus.currentSpeaker) ?? null : null);
  const queue = (committee.speakersList ?? [])
    .map((s) => byId.get(s.delegateId))
    .filter((d): d is NonNullable<typeof d> => !!d && d.id !== speaker?.id);
  const entries = [
    ...(speaker ? [{ d: speaker, speaking: true }] : []),
    ...queue.map((d) => ({ d, speaking: false })),
  ];
  const expandLabel = t('sidebar_expand');

  // ── Reorder ────────────────────────────────────────────────────────────────
  const canReorder = !!onReorderList;
  // Every queued delegation behind the floor, in order (the drop maths); all of them are drawn.
  const reorderIds = canReorder ? queue.map((d) => d.id) : [];

  /** The full list with `id` placed in front of `beforeId` (or after the last queued
   *  delegation when null), built exactly like RollCallPanel's. Null when nothing changes. */
  const buildList = (id: string, beforeId: string | null, ids: string[]): ListEntry[] | null => {
    const list = committee.speakersList ?? [];
    const moved = list.find((s) => s.delegateId === id);
    if (!moved) return null;
    const rest = list.filter((s) => s.delegateId !== id);
    let at: number;
    if (beforeId) {
      at = rest.findIndex((s) => s.delegateId === beforeId);
      if (at < 0) return null;
    } else {
      const others = ids.filter((x) => x !== id);
      const last = others.length ? rest.findIndex((s) => s.delegateId === others[others.length - 1]) : -1;
      at = last >= 0 ? last + 1 : rest.length;
    }
    const next = [...rest.slice(0, at), moved, ...rest.slice(at)];
    return next.every((s, i) => s.delegateId === list[i]?.delegateId) ? null : next;
  };

  const listRef = useRef<HTMLOListElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const justDraggedRef = useRef(false);
  const [drag, setDrag] = useState<{ id: string; slot: number } | null>(null);
  const [armedPointer, setArmedPointer] = useState<number | null>(null);
  const latestRef = useRef({ reorderIds, buildList, onReorderList });
  useEffect(() => { latestRef.current = { reorderIds, buildList, onReorderList }; });

  // Every drag step lives inside this effect, attached while a press may become a drag
  // (layout effect: attached in the same flush as the pointerdown, so even a very fast
  // click's pointerup is seen). It reads the latest list through latestRef.
  useLayoutEffect(() => {
    if (armedPointer === null) return;
    const paint = () => {
      const st = dragRef.current;
      const list = listRef.current;
      if (!st || !st.active || !list) return;
      // Nudged toward the floor while lifted, so the flag never hides the drop line or the
      // flag it would land in front of (the column is only one flag wide).
      if (st.el) st.el.style.transform = `translate(${st.nudge}px, ${(st.lastY - st.startY) / st.scale}px)`;
      // Slot = how many other queued flags (drawn ones) have their centre above the pointer.
      let slot = 0;
      for (const id of latestRef.current.reorderIds) {
        if (id === st.id) continue;
        const li = list.querySelector<HTMLElement>(`[data-rail-id="${CSS.escape(id)}"]`);
        if (!li) break;
        const r = li.getBoundingClientRect();
        if (st.lastY > r.top + r.height / 2) slot++;
      }
      if (slot !== st.slot) { st.slot = slot; setDrag({ id: st.id, slot }); }
    };
    const lift = (st: DragState) => {
      const list = listRef.current;
      if (!list) return;
      st.active = true;
      window.getSelection()?.removeAllRanges();
      st.el = list.querySelector<HTMLElement>(`[data-rail-id="${CSS.escape(st.id)}"]`);
      st.slot = latestRef.current.reorderIds.indexOf(st.id);
      setDrag({ id: st.id, slot: st.slot });
      if (st.touch && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(8); } catch {}
      }
    };
    const endDrag = (commit: boolean) => {
      const st = dragRef.current;
      dragRef.current = null;
      setArmedPointer(null);
      if (!st) return;
      if (st.timer !== null) window.clearTimeout(st.timer);
      if (st.el) st.el.style.transform = '';
      if (!st.active) return;
      // A lifted flag never ends in a click (which would reopen the sidebar).
      justDraggedRef.current = true;
      window.setTimeout(() => { justDraggedRef.current = false; }, 400);
      setDrag(null);
      const { reorderIds: ids, buildList: build, onReorderList: commitList } = latestRef.current;
      if (!commit || !commitList) return;
      const others = ids.filter((x) => x !== st.id);
      const next = build(st.id, others[st.slot] ?? null, ids);
      // Optimistic + chained write, owned by the chair page (reorderSpeakersList).
      if (next) commitList(next);
    };

    const pressed = dragRef.current;
    if (pressed?.touch && pressed.timer === null && !pressed.active) {
      pressed.timer = window.setTimeout(() => {
        if (dragRef.current !== pressed) return;
        pressed.timer = null;
        lift(pressed);
        paint();
      }, LONG_PRESS_MS);
    }

    const onMove = (e: PointerEvent) => {
      const st = dragRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      st.lastY = e.clientY;
      if (!st.active) {
        const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY) / st.scale;
        if (st.touch) {
          // Moved before the hold completed: this is a scroll, not a drag.
          if (dist > TOUCH_CANCEL) endDrag(false);
          return;
        }
        if (dist < ROW_SLOP) return;
        lift(st);
      }
      if (e.cancelable) e.preventDefault();
      paint();
    };
    // A lifted touch must not pan the column: without this the browser takes the gesture
    // and sends pointercancel.
    const onTouchMove = (e: TouchEvent) => { if (dragRef.current?.active && e.cancelable) e.preventDefault(); };
    const onUp = (e: PointerEvent) => { if (dragRef.current?.pointerId === e.pointerId) endDrag(true); };
    const onCancel = (e: PointerEvent) => { if (dragRef.current?.pointerId === e.pointerId) endDrag(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && dragRef.current) endDrag(false); };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    };
  }, [armedPointer]);

  // While a flag is lifted the page shows the grabbing cursor and selects no text.
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const body = document.body;
    const prevCursor = body.style.cursor;
    const prevSelect = body.style.userSelect;
    body.style.cursor = 'grabbing';
    body.style.userSelect = 'none';
    return () => { body.style.cursor = prevCursor; body.style.userSelect = prevSelect; };
  }, [dragging]);
  // Unmount mid-press (the sidebar reopened, the phase changed): drop the hold timer and
  // any transform left on a lifted flag.
  useEffect(() => () => {
    const st = dragRef.current;
    if (st?.timer) window.clearTimeout(st.timer);
    if (st?.el) st.el.style.transform = '';
  }, []);

  const startPress = (e: React.PointerEvent<HTMLElement>, id: string) => {
    if (!canReorder || e.button !== 0 || dragRef.current || !listRef.current) return;
    const list = listRef.current;
    const scale = (list.getBoundingClientRect().height / (list.offsetHeight || 1)) || 1;
    dragRef.current = {
      id, pointerId: e.pointerId, touch: e.pointerType === 'touch',
      startY: e.clientY, startX: e.clientX, lastY: e.clientY,
      active: false, slot: -1, el: null, scale, timer: null,
      nudge: getComputedStyle(list).direction === 'rtl' ? -LIFT_NUDGE : LIFT_NUDGE,
    };
    setArmedPointer(e.pointerId);
  };

  const keyMove = (e: React.KeyboardEvent<HTMLElement>, id: string) => {
    if (!canReorder || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const i = reorderIds.indexOf(id);
    if (i < 0) return;
    const others = reorderIds.filter((x) => x !== id);
    const slot = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (slot < 0 || slot > others.length) return;
    const next = buildList(id, others[slot] ?? null, reorderIds);
    if (next) onReorderList?.(next);
  };

  // Drop indicator, same look as the expanded list (gold dot + line): before the flag the
  // slot points at, or after the last drawn queued flag.
  const dropBefore = (() => {
    if (!drag) return null;
    const origin = reorderIds.indexOf(drag.id);
    if (drag.slot === origin) return null;
    const others = reorderIds.filter((x) => x !== drag.id);
    const target = others[drag.slot];
    if (target) return { id: target, where: 'before' as const };
    const last = others[others.length - 1];
    return last ? { id: last, where: 'after' as const } : null;
  })();

  const hasPresent = typeof present === 'number';
  const two = hasPresent ? Math.ceil((present as number) * 2 / 3) : 0;
  const maj = hasPresent ? Math.floor((present as number) / 2) + 1 : 0;

  return (
    <nav
      aria-label={t('sidebar_rail_label')}
      className="relative h-full w-full flex flex-col items-center overflow-hidden"
      style={{
        borderRadius: 26,
        padding: '16px 0 14px',
        background: 'radial-gradient(120% 55% at 50% 0%, #30654A 0%, #1B3828 58%), #1B3828',
        boxShadow: '0 22px 48px rgba(27,56,40,.38), 0 6px 14px rgba(27,56,40,.22), inset 0 1px 0 rgba(255,255,255,.10)',
      }}
    >
      {/* The faint gold gavel mark, as a mask (same cut-out the floor emblem uses). */}
      <span
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          bottom: -34, left: '50%', width: 180, height: 180, transform: 'translateX(-50%)',
          background: 'rgba(238,217,138,.07)',
          WebkitMask: 'url(/gavelling-mark-mask.webp) center/contain no-repeat',
          mask: 'url(/gavelling-mark-mask.webp) center/contain no-repeat',
        }}
      />
      <button
        type="button"
        onClick={expand}
        aria-label={expandLabel}
        title={expandLabel}
        aria-expanded={false}
        className="relative shrink-0 flex flex-col items-center rounded-2xl transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]"
      >
        <CommitteeEmblem src={emblem.src} monogram={emblem.monogram} alt="" size={52} />
        {shortName ? (
          <span className="mt-1.5 max-w-[88px] text-center leading-tight [overflow-wrap:anywhere]" style={{ fontSize: 13, fontWeight: 900, color: '#EED98A' }}>
            {shortName}
          </span>
        ) : null}
      </button>
      <ol
        ref={listRef}
        className="relative m-0 list-none flex flex-col items-center w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          marginTop: 16, gap: 14, padding: '10px 0 30px',
          WebkitMask: 'linear-gradient(to bottom, #000 calc(100% - 30px), transparent)',
          mask: 'linear-gradient(to bottom, #000 calc(100% - 30px), transparent)',
        }}
      >
        {entries.map(({ d, speaking }, i) => {
          // Same numbering as the expanded list: the floor is #1, the queue follows.
          const n = i + 1;
          const name = getCountryDisplayName(d.country, language);
          const draggable = canReorder && !speaking;
          const ready = !speaker && i === 0 && !!readyDelegateId && readyDelegateId === d.id;
          const baseLabel = speaking ? `${name}, ${t('rollcall_speaking')}`
            : ready ? `${t('sidebar_rail_item', { country: name, n })}, ${t('gsl_on_deck')}`
            : t('sidebar_rail_item', { country: name, n });
          const label = draggable ? `${baseLabel}. ${t('rollcall_reorder_hint')}` : baseLabel;
          const px = speaking ? SPEAKER_FLAG : FLAG;
          const lifted = drag?.id === d.id;
          const line = dropBefore?.id === d.id ? dropBefore.where : null;
          return (
            <li
              key={d.id}
              data-rail-id={draggable ? d.id : undefined}
              className="relative shrink-0"
              style={lifted ? { zIndex: 20, willChange: 'transform' } : undefined}
            >
              {line && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute flex items-center"
                  style={{ insetInline: -14, height: 3, zIndex: 30, ...(line === 'before' ? { top: -9 } : { bottom: -9 }) }}
                >
                  <span className="shrink-0 w-2 h-2 rounded-full" style={{ backgroundColor: '#EED98A', marginInlineStart: -1 }} />
                  <span className="flex-1 h-[2.5px] rounded-full" style={{ backgroundColor: '#EED98A' }} />
                </span>
              )}
              <button
                type="button"
                onClick={() => { if (justDraggedRef.current || drag) return; expand(); }}
                onPointerDown={draggable ? (e) => startPress(e, d.id) : undefined}
                onKeyDown={draggable ? (e) => keyMove(e, d.id) : undefined}
                // A long-press lifts the flag; the touch context menu must not open over it.
                onContextMenu={draggable ? (e) => { if (dragRef.current) e.preventDefault(); } : undefined}
                aria-label={`${label}. ${expandLabel}`}
                title={label}
                className={`relative flex items-center justify-center rounded-full transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B3828] [-webkit-touch-callout:none] ${
                  lifted ? 'scale-[1.08] cursor-grabbing' : `hover:scale-[1.06] active:scale-[0.96] ${draggable ? 'cursor-grab' : ''}`
                }`}
                style={{ width: px, height: px }}
              >
                <SeatCircleFlag
                  country={d.country}
                  size={px}
                  decorative
                  fallback="initials"
                  monogramColors={RAIL_MONOGRAM}
                  ring={false}
                  style={{
                    boxShadow: speaking
                      ? '0 0 0 3px #EED98A, 0 0 18px rgba(238,217,138,.45)'
                      : lifted
                        ? '0 0 0 2px #EED98A, 0 8px 18px rgba(0,0,0,.4)'
                        : ready
                          ? '0 0 0 2px rgba(238,217,138,.7), 0 1px 2px rgba(0,0,0,.3), 0 2px 7px rgba(0,0,0,.22)'
                          : 'inset 0 0 0 1px rgba(255,255,255,.18), 0 1px 2px rgba(0,0,0,.3), 0 2px 7px rgba(0,0,0,.22)',
                    opacity: d.status === 'absent' ? 0.55 : 1,
                  }}
                />
                {speaking ? (
                  <span
                    aria-hidden
                    className="absolute flex items-center justify-center rounded-full"
                    style={{ bottom: -6, insetInlineEnd: -8, width: 22, height: 22, backgroundColor: '#EED98A', color: '#1B3828', boxShadow: '0 0 0 2px #1B3828' }}
                  >
                    <Mic size={12} strokeWidth={3} />
                  </span>
                ) : (
                  <span
                    aria-hidden
                    className="absolute flex items-center justify-center font-black leading-none tabular-nums"
                    style={{ top: -5, insetInlineEnd: -8, minWidth: 22, height: 22, padding: '0 5px', borderRadius: 11, backgroundColor: '#EDE7D8', color: '#1B3828', fontSize: 11.5, boxShadow: '0 1px 3px rgba(0,0,0,.3)' }}
                  >
                    {n}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="relative shrink-0 flex flex-col items-center" style={{ gap: 6, paddingTop: 8 }}>
        {hasPresent && (
          <div className="flex flex-col items-center" style={{ gap: 6 }} role="img" aria-label={t('cc_quorum_compact', { present: present as number, two, maj })}>
            <div className="flex items-end" style={{ gap: 3 }} aria-hidden>
              <span style={{ width: 6, height: 22, borderRadius: 3, background: '#5FA877' }} />
              <span style={{ width: 6, height: 16, borderRadius: 3, background: '#E3C166' }} />
              <span style={{ width: 6, height: 12, borderRadius: 3, background: 'rgba(237,231,216,.6)' }} />
            </div>
            <span aria-hidden className="tabular-nums" style={{ fontSize: 12, fontWeight: 800, color: '#F4EFE3' }}>
              {present} · {two} · {maj}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={expand}
          aria-label={expandLabel}
          aria-expanded={false}
          className="flex items-center justify-center rounded-full transition-transform duration-150 hover:scale-[1.05] active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EDE7D8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B3828]"
          style={{ marginTop: 4, width: 52, height: 52, backgroundColor: '#EED98A', color: '#1B3828', boxShadow: '0 6px 16px rgba(0,0,0,.3)' }}
        >
          <ChevronRight size={20} strokeWidth={2.6} className="rtl:-scale-x-100" aria-hidden />
        </button>
      </div>
    </nav>
  );
}

const SidebarFlagRail = React.memo(SidebarFlagRailInner, (a, b) =>
  a.committee.delegates === b.committee.delegates
  && a.committee.speakersList === b.committee.speakersList
  && a.committee.currentSpeaker === b.committee.currentSpeaker
  && a.committee.caucus?.currentSpeaker === b.committee.caucus?.currentSpeaker
  && a.committee.phase === b.committee.phase
  && a.onReorderList === b.onReorderList
  && a.readyDelegateId === b.readyDelegateId
  && a.label === b.label
  && a.present === b.present
  && a.emblem.src === b.emblem.src
  && a.emblem.monogram === b.emblem.monogram,
);

export default SidebarFlagRail;
