'use client';

// Friendly calendar date picker, a drop-in replacement for <input type="date">.
// Shows a readable trigger ("12 Mar 2026") and a click-to-open month grid so
// picking a date never means fighting a native OS date control. Forest/ivory
// neumorphic styling. Value in/out is an ISO date string (YYYY-MM-DD).

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Clock, X as XIcon } from 'lucide-react';
import Portal from '@/components/Portal';
import GSelect from '@/components/GSelect';

const OUTFIT = "var(--font-brand), sans-serif";
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function parseISO(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function toISO(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
/** The trigger's date in unbreakable pieces ("22 Oct", "2026"): a narrow field
 *  wraps between them, never inside one, and never cuts the date with '…'. */
function DateText({ d }: { d: Date }) {
  return (
    <>
      <span style={{ whiteSpace: 'nowrap' }}>{d.getDate()} {MONTHS[d.getMonth()].slice(0, 3)}</span>{' '}
      <span style={{ whiteSpace: 'nowrap' }}>{d.getFullYear()}</span>
    </>
  );
}

// ── Time mode ──────────────────────────────────────────────────────────────
// With `withTime`, value/onChange speak 'YYYY-MM-DDTHH:mm' (the same local,
// zone-free shape <input type="datetime-local"> used) instead of 'YYYY-MM-DD'.
// The calendar is unchanged; a clock row is added under the grid, and the
// trigger prints "16 Jul 2026 · 09:00".

/** 'HH:mm' out of a datetime-local string, defaulting to 09:00. */
function timeOf(value: string | null | undefined): { h: number; m: number } {
  const t = /T(\d{2}):(\d{2})/.exec(value ?? '');
  return t ? { h: Number(t[1]), m: Number(t[2]) } : { h: 9, m: 0 };
}
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}
function fmtTime(h: number, m: number): string {
  return `${pad2(h)}:${pad2(m)}`;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function DatePicker({
  value, onChange, min, max, placeholder = 'Select a date', disabled, initialView,
  id, describedBy, invalid = false, variant = 'default',
  withTime = false, clearable = false, zoneNote, futureOnly = false, anyYear = false, yearsBack = 100,
  pickAll = false,
}: {
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  // Seeds the visible month when there is no value yet (ISO 'YYYY-MM-DD').
  // Handy for far-past pickers like date of birth so the calendar doesn't
  // open on today and force a long trek backwards.
  initialView?: string;
  /**
   * Date of birth (owner, 15 Dec 2026): an empty picker suggests nothing. Month
   * and year start blank and the days appear only once both are picked, so a
   * person picks all three themselves (people were keeping the suggested
   * June 2005).
   */
  pickAll?: boolean;
  // ── Additive, all optional. Every pre-existing call site omits them and
  // renders byte-identically to before. ─────────────────────────────────────
  /** DOM id for the trigger, so an external <label htmlFor> actually binds. */
  id?: string;
  /** id list for help/error copy, announced with the trigger. */
  describedBy?: string;
  /** Paints the danger boundary and sets aria-invalid. */
  invalid?: boolean;
  /**
   * 'well' seats the trigger in the pressed-in input well used by the apply
   * wizard's question cards: 16px type (the iOS no-zoom floor), radius 14,
   * inset shadow and a focus ring. 'default' is the original inline trigger.
   */
  variant?: 'default' | 'well';
  /**
   * Datetime mode. `value` / `onChange` become 'YYYY-MM-DDTHH:mm' (local,
   * zone-free — exactly what <input type="datetime-local"> carried), the
   * popover grows a time row, and the trigger reads "16 Jul 2026 · 09:00".
   */
  withTime?: boolean;
  /** Adds a clear (×) affordance for optional dates. Emits ''. */
  clearable?: boolean;
  /** Small line printed under the time row, e.g. the organiser's timezone. */
  zoneNote?: string;
  /**
   * Something that can only happen from now on (a deadline, a release, a due
   * date, an opening; prompt 139): days before today are dimmed and cannot be
   * picked, an empty picker opens on the current month with today as the
   * pending day (nothing is saved by opening), and the year list starts at the
   * current year. A value already saved in the past still shows as it is.
   */
  futureOnly?: boolean;
  /**
   * A date that can be any year, past or future (a conference's own Date
   * question on an application form; prompt 17): the year list runs from the
   * current year plus 20 down to the current year minus 100, an empty picker
   * opens on the current month with nothing chosen, and no day is dimmed.
   * Pass it without min, max or futureOnly.
   */
  anyYear?: boolean;
  /** With `anyYear`: how many years back the list reaches (default 100). A crisis's in-world date can be centuries ago. */
  yearsBack?: number;
}) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(() => parseISO(value), [value]);
  // The time the user has dialled in while there is still no day. Held here
  // rather than emitted: falling back to "whatever month the calendar happens
  // to be showing" meant touching the hour on an empty field silently saved a
  // date nobody chose — and, on an application window, opened the role.
  const [pendingTime, setPendingTime] = useState<{ h: number; m: number } | null>(null);
  const stored = useMemo(() => timeOf(value), [value]);
  const hour = selected ? stored.h : (pendingTime?.h ?? stored.h);
  const minute = selected ? stored.m : (pendingTime?.m ?? stored.m);

  /** Emit in whichever shape this instance speaks. */
  const emit = useCallback((iso: string, h: number, m: number) => {
    onChange(withTime ? `${iso}T${fmtTime(h, m)}` : iso);
  }, [onChange, withTime]);

  /** A time change: writes through once a day exists, otherwise parks the
   *  choice until one is picked. */
  const setTime = useCallback((h: number, m: number) => {
    if (selected) emit(toISO(selected), h, m);
    else setPendingTime({ h, m });
  }, [selected, emit]);
  // Today's date-only string, read once per open picker instance.
  const [todayIso] = useState(() => toISO(new Date()));
  const effectiveMin = futureOnly ? (min && min > todayIso ? min : todayIso) : min;
  const minDate = useMemo(() => parseISO(effectiveMin), [effectiveMin]);
  // An empty future-only picker shows today as the pending day: a click on a
  // day saves it (date only), Done saves it with the time (with time).
  const pendingDay = futureOnly && !selected ? todayIso : null;
  const maxDate = useMemo(() => parseISO(max), [max]);
  const [view, setView] = useState<Date>(() => selected ?? parseISO(initialView) ?? new Date());
  // pickAll: which of month / year the person has chosen on an empty picker.
  const [monthPicked, setMonthPicked] = useState(false);
  const [yearPicked, setYearPicked] = useState(false);
  const blankMonthYear = pickAll && !selected;
  const daysReady = !blankMonthYear || (monthPicked && yearPicked);

  // Selectable years for the header dropdown.
  //
  // This used to be <input type="number" value={view.getFullYear()} onChange={...}>
  // whose handler only called setView for a value ALREADY in 1900..2100. Typing
  // "1998" starts as "1", which failed that test, so state never moved and the
  // controlled input snapped straight back to the old year. Typing a year was
  // impossible. Desktop still had the number spinners, so it merely looked
  // tedious; a phone has no spinners, so the control was completely dead and
  // every mobile user entering a date of birth at sign-up was stuck.
  //
  // A dropdown cannot have an intermediate state, so it cannot reproduce that
  // class of bug, and it is one tap on touch instead of twenty on a spinner.
  // The range follows min/max when they are given (date of birth passes
  // max = today, so it offers a real birth-year span) and always includes the
  // year currently in view, so there is never a selected value with no option.
  // Since prompt 139 the list always STARTS at the current year: a past-only
  // picker (a birthday: max up to today, no min) counts down from it, every
  // other picker counts up from it. The year in view is always included.
  // A third range, `anyYear` (a form's own Date question): newest first, from
  // the current year plus 20 down to the current year minus 100, so the open
  // list lands on this year with future years above it and past years below.
  const years = useMemo(() => {
    const viewYear = view.getFullYear();
    const nowYear = new Date().getFullYear();
    if (anyYear) {
      const hi = Math.max(nowYear + 20, viewYear);
      const lo = Math.min(nowYear - yearsBack, viewYear);
      return Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
    }
    const pastOnly = !futureOnly && !!maxDate && !minDate && maxDate.getFullYear() <= nowYear;
    if (pastOnly) {
      const hi = Math.max(nowYear, viewYear);
      const lo = Math.min(nowYear - 100, viewYear);
      return Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
    }
    const lo = Math.min(nowYear, viewYear);
    const hi = Math.max(maxDate ? maxDate.getFullYear() : nowYear + 20, viewYear, nowYear);
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }, [view, minDate, maxDate, futureOnly, anyYear, yearsBack]);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; compact: boolean } | null>(null);
  // The calendar's natural height in its normal layout, measured whenever it
  // is drawn that way; it decides when the compact layout is needed.
  const normalHeightRef = useRef<number | null>(null);

  // Follow a new value to its month: the "previous value in state" pattern
  // (compared during render), not an effect.
  const [seenSelected, setSeenSelected] = useState(selected);
  if (seenSelected !== selected) {
    setSeenSelected(selected);
    if (selected) setView(selected);
  }

  // Opening one picker closes every other. Two calendars floating side by side
  // reads as a glitch, and it is genuinely reachable here: Opens and Closes sit
  // next to each other. They are portalled siblings with no common parent, so a
  // window-level broadcast is the only thing they share.
  // Random once per instance (a lazy initial state, not a render-time call).
  const [instanceId] = useState(() => Math.random().toString(36).slice(2));
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent('gv-datepicker-open', { detail: instanceId }));
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== instanceId) setOpen(false);
    };
    window.addEventListener('gv-datepicker-open', onOther);
    return () => window.removeEventListener('gv-datepicker-open', onOther);
  }, [open, instanceId]);

  // The calendar is rendered through a Portal at fixed viewport coordinates so
  // it can never be clipped by an ancestor's overflow (e.g. a scrollable filter
  // popover or an overflow-hidden card) or run off the viewport. It NEVER
  // scrolls (prompt 135): measured at its natural height, it opens below the
  // trigger when it fits there, else above when it fits there, else it is
  // clamped fully on screen even if it then covers the trigger. On a viewport
  // shorter than the whole calendar (a short phone in landscape) it switches to
  // a compact layout (smaller day cells, a tighter time row) so it still fits.
  const place = useCallback(() => {
    const b = btnRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const margin = 8;
    const width = 300;
    const vh = window.innerHeight;
    const el = menuRef.current;
    const drawnCompact = el?.dataset.compact === 'true';
    const measured = el ? el.scrollHeight : null;
    if (measured && !drawnCompact) normalHeightRef.current = measured;
    const normal = normalHeightRef.current ?? (withTime ? 440 : 372);
    const compact = normal > vh - margin * 2;
    // The height to place: what is drawn when it matches the layout wanted,
    // else an estimate until the next frame measures it.
    const height = measured && drawnCompact === compact ? measured : compact ? Math.round(normal * 0.78) : normal;
    let left = r.left;
    if (left + width > window.innerWidth - margin) left = window.innerWidth - margin - width;
    left = Math.max(margin, left);

    let top: number;
    if (r.bottom + 8 + height <= vh - margin) top = r.bottom + 8;
    else if (r.top - 8 - height >= margin) top = r.top - 8 - height;
    else top = Math.max(margin, Math.min(r.bottom + 8, vh - margin - height));
    setPos(prev => (prev && prev.top === top && prev.left === left && prev.compact === compact ? prev : { top, left, compact }));
  }, [withTime]);

  // A change of layout changes the height: place it again once it is drawn.
  const compactNow = pos?.compact ?? false;
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, [compactNow, open, place]);

  useEffect(() => {
    // The position is cleared where the picker opens (the trigger's onClick),
    // so a reopen never draws at the old spot for a frame.
    if (!open) return;
    // Measured on the next frame (effects run after paint anyway), so the
    // position is set from a callback, not synchronously in the effect.
    const raf = requestAnimationFrame(place);
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      // The month, year, hour and minute dropdowns (GSelect) portal their own panel.
      if ((t as Element).closest?.('[data-gsel-popover]')) return;
      setOpen(false);
    }
    // Escape closes the calendar only (ModalOverlay leaves it alone while this is open).
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.querySelector('[data-gsel-popover]')) return;
      e.stopPropagation();
      setOpen(false);
      setPendingTime(null);
      btnRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  const grid = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const startDow = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(view.getFullYear(), view.getMonth(), d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [view]);

  function disabledDay(d: Date): boolean {
    const day = startOfDay(d);
    if (minDate && day < startOfDay(minDate)) return true;
    if (maxDate && day > startOfDay(maxDate)) return true;
    return false;
  }

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <button
        ref={btnRef}
        id={id}
        type="button"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => { setPos(null); setOpen((v) => { if (v) setPendingTime(null); return !v; }); }}
        className={`w-full flex items-center gap-2.5 text-left focus:outline-none ${variant === 'well' ? '' : 'rounded-xl px-4 py-3'}`}
        style={{
          fontFamily: OUTFIT,
          // 16px in the well: it sits among real text inputs in the apply
          // wizard and a 15px neighbour would read as a different control.
          fontSize: variant === 'well' ? 16 : 15,
          // #8C7E68 clears WCAG 1.4.11 (3:1 non-text contrast) against the ivory
          // page, the card surface and this trigger's own fill; #DDD4C0 was
          // 1.19:1 and the control boundary read as no boundary at all.
          backgroundColor: variant === 'well' ? '#EDE7D8' : '#FAF8F3',
          border: `${variant === 'well' ? 1.5 : 1}px solid ${invalid ? '#8B2020' : open ? '#1B3828' : '#8C7E68'}`,
          // #5B4F42 === NEU.inkSoft (6.44:1 on the ivory page). #9A8A78 was 3.15:1.
          color: selected ? '#1C1410' : '#5B4F42', cursor: disabled ? 'default' : 'pointer',
          transition: 'border-color 180ms cubic-bezier(0.22,1,0.36,1), box-shadow 220ms cubic-bezier(0.22,1,0.36,1)',
          fontVariantNumeric: 'tabular-nums',
          ...(variant === 'well' ? {
            minHeight: 52, padding: '6px 16px', borderRadius: 14,
            // NEU.in, plus the same 3px focus ring the other wells use.
            boxShadow: open
              ? 'inset 3px 3px 8px rgba(27,56,40,0.14), inset -3px -3px 8px rgba(255,255,255,0.7), 0 0 0 3px rgba(27,56,40,0.13)'
              : 'inset 3px 3px 8px rgba(27,56,40,0.14), inset -3px -3px 8px rgba(255,255,255,0.7)',
          } : null),
        }}
      >
        <CalendarDays size={17} style={{ color: '#B6871F', flexShrink: 0 }} />
        {/* Never cut a date with '…' (owner, 22 Oct 2026): the text wraps
            instead, only between whole pieces ("22 Oct", "2026", "· 09:00"),
            and the trigger grows. */}
        <span className="flex-1 min-w-0" style={{ whiteSpace: 'normal', lineHeight: 1.3 }}>
          {selected ? (
            withTime ? (
              <>
                <DateText d={selected} />{' '}
                <span style={{ whiteSpace: 'nowrap' }}>· {fmtTime(hour, minute)}</span>
              </>
            ) : <DateText d={selected} />
          ) : placeholder}
        </span>
        {clearable && selected && !disabled && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => { e.stopPropagation(); onChange(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); onChange(''); } }}
            className="flex items-center justify-center flex-shrink-0 rounded-full"
            style={{ width: 20, height: 20, color: '#9A8A78', cursor: 'pointer' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.08)'; (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; (e.currentTarget as HTMLElement).style.color = '#9A8A78'; }}
          >
            <XIcon size={13} strokeWidth={2.6} />
          </span>
        )}
      </button>

      {open && (
        <Portal>
        <div
          ref={menuRef}
          data-datepicker-popover=""
          data-compact={compactNow ? 'true' : 'false'}
          className={`rounded-2xl ${compactNow ? 'p-2' : 'p-3'}`}
          style={{
            // Drawn hidden until placed, so its natural height can be measured.
            position: 'fixed', top: pos?.top ?? 0, left: pos?.left ?? 0, zIndex: 9999,
            visibility: pos ? 'visible' : 'hidden',
            width: 300,
            backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0',
            boxShadow: '0 20px 48px rgba(27,56,40,0.18), 0 2px 8px rgba(27,56,40,0.08)',
          }}
        >
          <div className={`flex items-center justify-between ${compactNow ? 'mb-1' : 'mb-2'} px-1`}>
            <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
              className="rounded-lg p-1.5 focus:outline-none" style={{ color: '#1B3828', visibility: daysReady ? 'visible' : 'hidden' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}>
              <ChevronLeft size={18} />
            </button>
            {/* 16px selects: anything smaller makes iOS zoom the page on tap. */}
            <div className="flex items-center gap-2" style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 14, color: '#1C1410' }}>
              <GSelect aria-label="Month" value={blankMonthYear && !monthPicked ? '' : String(view.getMonth())} placeholder="Month" onChange={(v) => { setMonthPicked(true); setView(new Date(view.getFullYear(), Number(v), 1)); }}
                panelMinWidth={170}
                style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: '#1C1410', background: 'transparent', border: 'none', width: 'auto', minHeight: 32, padding: '2px 4px 2px 6px' }}
                options={MONTHS.map((m, i) => ({ value: String(i), label: m }))} />
              <GSelect aria-label="Year" value={blankMonthYear && !yearPicked ? '' : String(view.getFullYear())} placeholder="Year" onChange={(v) => { setYearPicked(true); setView(new Date(Number(v), view.getMonth(), 1)); }}
                searchable={false} panelMinWidth={120}
                style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: '#1C1410', background: 'transparent', border: 'none', width: 'auto', minHeight: 32, padding: '2px 4px 2px 6px', fontVariantNumeric: 'tabular-nums' }}
                options={years.map((y) => ({ value: String(y), label: String(y) }))} />
            </div>
            <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
              className="rounded-lg p-1.5 focus:outline-none" style={{ color: '#1B3828', visibility: daysReady ? 'visible' : 'hidden' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}>
              <ChevronRight size={18} />
            </button>
          </div>

          {!daysReady && (
            <p className="text-center" style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: '#6B5F52', padding: '18px 8px 14px' }}>
              Pick the month and year, then the day
            </p>
          )}
          {daysReady && (<>
          <div className="grid grid-cols-7 gap-1 mb-1">
            {DOW.map((d) => (
              <div key={d} className="text-center" style={{ fontFamily: OUTFIT, fontSize: 10, fontWeight: 700, color: '#9A8A78', letterSpacing: '0.04em' }}>{d}</div>
            ))}
          </div>
          <div className={`grid grid-cols-7 ${compactNow ? 'gap-0.5' : 'gap-1'}`}>
            {grid.map((d, i) => {
              if (!d) return <div key={i} />;
              const isSel = selected ? toISO(d) === toISO(selected) : pendingDay === toISO(d);
              const off = disabledDay(d);
              return (
                <button key={i} type="button" disabled={off}
                  onClick={() => { emit(toISO(d), hour, minute); if (!withTime) setOpen(false); }}
                  className={`${compactNow ? '' : 'aspect-square '}rounded-lg flex items-center justify-center focus:outline-none`}
                  style={{
                    height: compactNow ? 26 : undefined,
                    fontFamily: OUTFIT, fontSize: compactNow ? 12 : 13, fontWeight: isSel ? 800 : 500, fontVariantNumeric: 'tabular-nums',
                    backgroundColor: isSel ? '#1B3828' : 'transparent',
                    color: off ? '#CFC6B4' : isSel ? '#EED98A' : '#1C1410',
                    cursor: off ? 'default' : 'pointer', transition: 'background-color 140ms',
                  }}
                  onMouseEnter={(e) => { if (!isSel && !off) (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.07)'; }}
                  onMouseLeave={(e) => { if (!isSel) (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          </>)}

          {/* Time row. Only in datetime mode: the calendar alone cannot answer
              "9am or midnight?", and an application window that silently opens
              at 00:00 is the bug this replaces. */}
          {withTime && (
            <div className={compactNow ? 'mt-1.5 pt-1.5' : 'mt-3 pt-3'} style={{ borderTop: '1px solid #DDD4C0' }}>
              <div className="flex items-center gap-2">
                <Clock size={15} strokeWidth={2.2} style={{ color: '#B6871F', flexShrink: 0 }} />
                <GSelect
                  aria-label="Hour"
                  value={String(hour)}
                  onChange={(v) => setTime(Number(v), minute)}
                  searchable={false}
                  panelMinWidth={96}
                  style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: '#1C1410', backgroundColor: '#EDE7D8', border: '1px solid #DDD4C0', borderRadius: 8, width: 'auto', minHeight: 32, padding: '4px 6px 4px 8px', fontVariantNumeric: 'tabular-nums' }}
                  options={HOURS.map(h => ({ value: String(h), label: pad2(h) }))}
                />
                <span style={{ fontFamily: OUTFIT, fontWeight: 800, color: '#9A8A78' }}>:</span>
                {/* A stored minute off the 5-minute grid (anything written
                    before this control existed) gets its own option, so the
                    dropdown never reads :00 while the field says :07. */}
                <GSelect
                  aria-label="Minute"
                  value={String(minute)}
                  onChange={(v) => setTime(hour, Number(v))}
                  searchable={false}
                  panelMinWidth={96}
                  style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: '#1C1410', backgroundColor: '#EDE7D8', border: '1px solid #DDD4C0', borderRadius: 8, width: 'auto', minHeight: 32, padding: '4px 6px 4px 8px', fontVariantNumeric: 'tabular-nums' }}
                  options={(MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort((a, b) => a - b))
                    .map(m => ({ value: String(m), label: pad2(m) }))}
                />
                <button
                  type="button"
                  onClick={() => {
                    // An empty future-only picker: Done saves the pending day (today) with the time.
                    if (!selected && pendingDay) emit(pendingDay, hour, minute);
                    setOpen(false);
                  }}
                  className="ml-auto rounded-lg px-3 py-1.5 focus:outline-none"
                  style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 12, backgroundColor: '#1B3828', color: '#EED98A', border: 'none', cursor: 'pointer' }}
                >
                  Done
                </button>
              </div>
              {zoneNote && (
                <p style={{ fontFamily: OUTFIT, fontSize: 11, color: '#9A8A78', margin: '8px 0 0' }}>{zoneNote}</p>
              )}
            </div>
          )}
        </div>
        </Portal>
      )}
    </div>
  );
}
