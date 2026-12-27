'use client';

// ── Explore chrome: the search pill, the date tabs, the filter chips (a
// popover on desktop, a bottom sheet on phones), the place rail, the sort menu
// and the list / grid toggle (CLAUDE.md §8, "The Explore page").
// Presentation only: every control here drives a filter the page already has
// (and so the URL query the page already writes); nothing new is filtered.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search, ChevronLeft, ChevronRight, ChevronDown, Check, X, Globe, MapPin,
  LayoutGrid, Rows3, SlidersHorizontal,
} from 'lucide-react';
import Portal from '@/components/Portal';
import { CircleFlag } from '@/components/CircleFlag';
import { LogoDisc } from '@/components/LogoDisc';
import CrispButton from '@/components/CrispButton';
import MonthRange from './MonthRange';
import { DATE_OPTIONS, ROLE_OPTIONS, monthsLabel, parseDateOnly, rangeToMonths, type DateFilter, type ExploreSort, type RoleKey } from './exploreFilters';

const FONT = "var(--font-brand), sans-serif";
const INK = '#1C1410';
const INK_SOFT = '#5C5140';
const FOREST = '#1B3828';

/** The main button (taste board two): a forest gradient rounded rectangle, sentence case. */
export const PRIMARY_BUTTON: React.CSSProperties = {
  background: '#1B3828', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4)',
  color: '#FFFFFF', border: 'none', borderRadius: '12px', cursor: 'pointer',
  fontFamily: FONT, fontWeight: 700,
};
/** The second button: an ink outline rectangle. */
export const SECONDARY_BUTTON: React.CSSProperties = {
  background: '#FFFFFF', color: INK, border: 'none', boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.18), 0 1px 1px rgba(28,20,16,0.06)', borderRadius: '12px', cursor: 'pointer',
  fontFamily: FONT, fontWeight: 700,
};

/** The soft round button with a rim the owner loves: a pale disc, a lighter
 *  top highlight and a slightly darker outer rim. */
export const RIM_DISC: React.CSSProperties = {
  width: 34, height: 34, borderRadius: 9999, flexShrink: 0,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  background: 'linear-gradient(180deg, #FFFFFF 0%, #F2EDE2 100%)',
  border: '1px solid rgba(27,56,40,0.16)',
  boxShadow: 'inset 0 1px 0 #FFFFFF, 0 2px 6px rgba(27,56,40,0.14)',
  color: FOREST, cursor: 'pointer',
};

type IconType = React.ComponentType<{ size?: number; strokeWidth?: number; fill?: string; style?: React.CSSProperties; 'aria-hidden'?: boolean }>;

/** A duotone glyph: a forest line over a gold or pale green fill. */
export function DuoIcon({ icon: Icon, size = 24, tone = 'gold' }: { icon: IconType; size?: number; tone?: 'gold' | 'green' }) {
  return (
    <Icon
      size={size}
      strokeWidth={1.7}
      fill={tone === 'gold' ? 'rgba(238,217,138,0.75)' : 'rgba(191,219,199,0.85)'}
      style={{ color: FOREST, flexShrink: 0 }}
      aria-hidden
    />
  );
}

// ── A floating layer anchored to a trigger (Portal, fixed, never clipped) ────

function useAnchoredLayer(open: boolean, anchor: React.RefObject<HTMLElement | null>, width: number, align: 'start' | 'end' = 'start') {
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const w = Math.min(width, vw - 24);
      let left = align === 'end' ? r.right - w : r.left;
      left = Math.max(12, Math.min(left, vw - w - 12));
      const top = r.bottom + 10;
      setPos(prev => (prev && prev.top === top && prev.left === left && prev.width === w ? prev : { top, left, width: w }));
    }
    const raf = requestAnimationFrame(place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, anchor, width, align]);
  return open ? pos : null;
}

/** Publishes the bottom of the VISUAL viewport (its height plus its offset,
 *  in layout-viewport px) as `--vvh` on <html> while a layer is open, so a
 *  fixed popover can stop above the iPhone keyboard. rAF-coalesced; removed
 *  when the last user closes. */
let vvhUsers = 0;
export function useVisualViewportVar(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const root = document.documentElement;
    let raf = 0;
    const write = () => {
      raf = 0;
      const h = vv ? vv.height + vv.offsetTop : window.innerHeight;
      root.style.setProperty('--vvh', `${Math.round(h)}px`);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(write); };
    vvhUsers += 1;
    write();
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      vvhUsers -= 1;
      if (vvhUsers <= 0) { vvhUsers = 0; root.style.removeProperty('--vvh'); }
    };
  }, [active]);
}

/** A layer anchored at `top` never runs under the keyboard or off the screen:
 *  it scrolls inside itself instead. */
function layerMaxHeight(top: number): React.CSSProperties {
  return { maxHeight: `calc(var(--vvh, 100dvh) - ${Math.round(top) + 16}px)`, overflowY: 'auto', overscrollBehavior: 'contain' };
}

/** An invisible 44x44 hit area centred on a small control (the control's
 *  look is unchanged; its parent must be position: relative). */
export function HitArea() {
  return (
    <span
      aria-hidden
      style={{ position: 'absolute', top: '50%', left: '50%', width: 44, height: 44, minWidth: '100%', minHeight: '100%', transform: 'translate(-50%, -50%)' }}
    />
  );
}

/** Fades the scrolling side(s) of a sideways scroller, so a chip cut at the
 *  edge reads as "more this way". Written to the node on scroll and resize,
 *  never through React state. No overflow = no mask. */
export function useEdgeFade(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const write = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 2) { el.style.removeProperty('mask-image'); el.style.removeProperty('-webkit-mask-image'); return; }
      const rtl = getComputedStyle(el).direction === 'rtl';
      const pos = Math.abs(el.scrollLeft);
      const atStart = pos <= 2;
      const atEnd = pos >= max - 2;
      const startFade = !atStart, endFade = !atEnd;
      const leftFade = rtl ? endFade : startFade;
      const rightFade = rtl ? startFade : endFade;
      const mask = `linear-gradient(90deg, ${leftFade ? 'transparent 0, #000 36px' : '#000 0'}, ${rightFade ? '#000 calc(100% - 36px), transparent 100%' : '#000 100%'})`;
      el.style.setProperty('mask-image', mask);
      el.style.setProperty('-webkit-mask-image', mask);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(write); };
    write();
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('scroll', schedule);
      ro.disconnect();
    };
  }, [ref]);
}

const LAYER: React.CSSProperties = {
  position: 'fixed', zIndex: 1200,
  backgroundColor: '#FFFFFF', borderRadius: 24,
  boxShadow: '0 2px 6px rgba(27,56,40,0.08), 0 22px 48px rgba(27,56,40,0.18)',
  fontFamily: FONT,
};

// ── The search pill ──────────────────────────────────────────────────────────

type Segment = 'where' | 'when' | 'role' | null;

/** A country offered while typing in Where (any country, not only those with
 *  conferences); picking it adds a ?country= filter. */
export interface SuggestCountry { id: string; name: string; code?: string; count: number }
/** A conference whose name, acronym or city matches what is typed. */
export interface SuggestConference { id: string; slug: string; label: string; sub: string; logo_url: string | null }

const REGION_ORDER = ['africa', 'asia', 'europe', 'north-america', 'south-america', 'oceania'] as const;

function formatShort(iso: string): string {
  const d = parseDateOnly(iso);
  return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
}

export function SearchPill({
  search, onSearch,
  continents, continentLabels, onToggleContinent,
  nearCountry, nearCode, nearActive, onToggleNear,
  chosenCountryNames,
  dateFilter, dateFrom, dateTo, onDate, whenLabel, whenOptions,
  roles, onToggleRole, onClearRoles,
  onRange, resultCount, onOpenChange,
  onSubmit, onFilters, filterCount = 0, maxWidth = 940,
  countrySuggestions = [], conferenceSuggestions = [], onPickCountry, countryLimitReached = false,
}: {
  /** Opens All Filters (the button inside the pill, Peter, 22 Dec 2026). */
  onFilters: () => void;
  /** How many filters are on, beside the word. */
  filterCount?: number;
  maxWidth?: number;
  /** Five countries are chosen: country suggestions show but cannot be added. */
  countryLimitReached?: boolean;
  /** Countries matching the typed text (the page ranks them). */
  countrySuggestions?: SuggestCountry[];
  /** Conferences matching the typed text. */
  conferenceSuggestions?: SuggestConference[];
  /** Adds the country as a filter; the page clears the typed text. */
  onPickCountry?: (id: string) => void;
  /** A name for the chosen dates when the page knows one ("This week"). */
  whenLabel?: string | null;
  /** The When menu's choices, when the page has its own (This week, ...).
   *  Without them the plain DATE_OPTIONS buckets are offered. */
  whenOptions?: DateTab[];
  search: string; onSearch: (v: string) => void;
  /** Several regions at once, and countries beside them (Christian, 27 Dec 2026). */
  continents: string[]; continentLabels: Record<string, string>; onToggleContinent: (k: string) => void;
  /** Months chosen in When: the first and last day, or two empty strings. */
  onRange: (from: string, to: string) => void;
  /** Conferences matching now; null while they are read. */
  resultCount: number | null;
  /** A panel opened or closed: the opening page waits for it before it moves on. */
  onOpenChange?: (open: boolean) => void;
  nearCountry: string | null; nearCode?: string; nearActive: boolean; onToggleNear: () => void;
  /** Countries chosen in the panel, for the Where summary. */
  chosenCountryNames: string[];
  dateFilter: DateFilter; dateFrom: string; dateTo: string;
  /** Pick a date bucket (the page clears a custom range with it). */
  onDate: (v: DateFilter) => void;
  roles: ReadonlySet<RoleKey>; onToggleRole: (r: RoleKey) => void; onClearRoles: () => void;
  onSubmit: () => void;
}) {
  const [open, setOpen] = useState<Segment>(null);
  const [cursor, setCursor] = useState(-1);
  const isOpen = open !== null;
  useEffect(() => { onOpenChange?.(isOpen); }, [isOpen, onOpenChange]);
  const router = useRouter();
  const typed = search.trim().length > 0;
  const suggestCount = countrySuggestions.length + conferenceSuggestions.length;
  const active = cursor >= 0 && cursor < suggestCount ? cursor : -1;
  const pickAt = (i: number) => {
    if (i < countrySuggestions.length) {
      if (countryLimitReached) return;
      onPickCountry?.(countrySuggestions[i].id);
    } else {
      const c = conferenceSuggestions[i - countrySuggestions.length];
      if (c) router.push(`/conferences/${c.slug}`);
    }
    setOpen(null);
    setCursor(-1);
  };
  const pillRef = useRef<HTMLDivElement>(null);
  const whereRef = useRef<HTMLDivElement>(null);
  const whenRef = useRef<HTMLButtonElement>(null);
  const roleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const anchor = open === 'when' ? whenRef : open === 'role' ? roleRef : whereRef;
  const pos = useAnchoredLayer(open !== null, anchor as React.RefObject<HTMLElement | null>, open === 'where' ? 420 : open === 'when' ? 560 : 320, open === 'role' ? 'end' : 'start');
  useVisualViewportVar(open !== null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      const t = e.target as Node;
      if (pillRef.current?.contains(t) || layerRef.current?.contains(t)) return;
      setOpen(null);
    }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') setOpen(null); }
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // The chosen places show as chips under the pill, so the field itself only
  // invites the next one (several countries can be added one after another).
  const whereSummary = countryLimitReached
    ? 'Up to 5 countries'
    : continents.length > 0 || chosenCountryNames.length > 0
    ? 'Add another place'
    : 'Conferences or places';
  const whenSummary = whenLabel
    ? whenLabel
    : rangeToMonths(dateFrom, dateTo)
    ? monthsLabel(rangeToMonths(dateFrom, dateTo)!)
    : dateFrom || dateTo
    ? [dateFrom ? formatShort(dateFrom) : 'Any', dateTo ? formatShort(dateTo) : 'Any'].join(' to ')
    : DATE_OPTIONS.find(d => d.key === dateFilter && d.key !== '')?.label ?? 'Any time';
  const roleSummary = roles.size === 0
    ? 'Any role'
    : roles.size === ROLE_OPTIONS.length
      ? 'Every role'
      : ROLE_OPTIONS.filter(r => roles.has(r.key)).map(r => r.label).join(', ');

  const segBase = (active: boolean): React.CSSProperties => ({
    borderRadius: 9999, padding: '7px 20px', textAlign: 'left', minWidth: 0,
    backgroundColor: active ? '#F3EFE6' : 'transparent', border: 'none', cursor: 'pointer',
    fontFamily: FONT, transition: 'background-color 140ms ease',
  });
  const label: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 800, color: INK, lineHeight: 1.3 };
  const value: React.CSSProperties = { display: 'block', fontSize: 16, fontWeight: 500, color: INK_SOFT, lineHeight: 1.35, overflowWrap: 'anywhere' };
  const divider = <span aria-hidden className="hidden sm:block" style={{ width: 1, alignSelf: 'stretch', margin: '14px 0', backgroundColor: 'rgba(28,20,16,0.12)' }} />;

  // Several choices can be made before the panel closes: this closes it and shows them.
  const done = (
    <CrispButton size={46} onClick={() => setOpen(null)} style={{ width: '100%', marginTop: 14 }}>
      {resultCount === null ? 'Show conferences' : resultCount === 0 ? 'No conferences match' : `Show ${resultCount.toLocaleString('en-GB')} ${resultCount === 1 ? 'conference' : 'conferences'}`}
    </CrispButton>
  );

  return (
    <div
      ref={pillRef}
      role="search"
      aria-label="Search conferences"
      className="flex items-center w-full"
      style={{
        maxWidth, margin: 0, backgroundColor: '#FFFFFF', borderRadius: 9999, padding: 7,
        boxShadow: '0 1px 2px rgba(60,44,20,0.12), 0 16px 34px -14px rgba(60,44,20,0.34)',
      }}
    >
      {/* Where: the name / city / country search, and the regions */}
      <div
        ref={whereRef}
        className="flex-1"
        style={{ ...segBase(open === 'where'), flex: '1.5 1 0', cursor: 'text' }}
        onClick={() => inputRef.current?.focus()}
      >
        <label htmlFor="gv-explore-where" style={label}>Where</label>
        <input
          ref={inputRef}
          id="gv-explore-where"
          type="text"
          name="gv-explore-where-q"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={search}
          onChange={(e) => { onSearch(e.target.value); setOpen('where'); setCursor(-1); }}
          onFocus={() => setOpen('where')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && typed && suggestCount > 0) { e.preventDefault(); setOpen('where'); setCursor(Math.min(active + 1, suggestCount - 1)); }
            else if (e.key === 'ArrowUp' && typed && suggestCount > 0) { e.preventDefault(); setCursor(Math.max(active - 1, -1)); }
            else if (e.key === 'Enter') {
              if (open === 'where' && typed && active >= 0) { e.preventDefault(); pickAt(active); }
              // Enter on typed text with nothing highlighted adds the FIRST
              // country match; with no country match it is the plain search.
              else if (typed && countrySuggestions.length > 0 && !countryLimitReached) { e.preventDefault(); pickAt(0); }
              else { setOpen(null); onSubmit(); }
            }
          }}
          placeholder={whereSummary}
          aria-label="Where: search a conference, city, country or region"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open === 'where' && typed && suggestCount > 0}
          aria-controls="gv-explore-where-list"
          aria-activedescendant={open === 'where' && typed && active >= 0 ? `gv-explore-where-opt-${active}` : undefined}
          className="w-full focus:outline-none"
          style={{ ...value, border: 'none', background: 'transparent', padding: 0, color: INK, fontSize: 16 }}
        />
      </div>
      {divider}
      <button
        ref={whenRef}
        type="button"
        className="hidden sm:block focus:outline-none"
        style={{ ...segBase(open === 'when'), flex: '1 1 0' }}
        aria-expanded={open === 'when'}
        aria-haspopup="dialog"
        onClick={() => setOpen(o => (o === 'when' ? null : 'when'))}
      >
        <span style={label}>When</span>
        <span style={value}>{whenSummary}</span>
      </button>
      {divider}
      <button
        ref={roleRef}
        type="button"
        className="hidden sm:block focus:outline-none"
        style={{ ...segBase(open === 'role'), flex: '1 1 0' }}
        aria-expanded={open === 'role'}
        aria-haspopup="dialog"
        onClick={() => setOpen(o => (o === 'role' ? null : 'role'))}
      >
        <span style={label}>Role</span>
        <span style={value}>{roleSummary}</span>
      </button>
      <button
        type="button"
        data-explore-filters
        onClick={() => { setOpen(null); onFilters(); }}
        className="hidden sm:inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ gap: 8, height: 42, padding: '0 17px', marginLeft: 8, borderRadius: 9999, border: 'none', cursor: 'pointer', flexShrink: 0, backgroundColor: filterCount > 0 ? '#1B3828' : '#F1ECE0', color: filterCount > 0 ? '#FFFFFF' : INK, fontFamily: FONT, fontSize: 16, fontWeight: 700, transition: 'background-color 150ms ease' }}
      >
        <SlidersHorizontal size={18} strokeWidth={2.3} aria-hidden />
        Filters{filterCount > 0 && <span style={{ fontVariantNumeric: 'tabular-nums', color: '#EED98A' }}>{filterCount}</span>}
      </button>
      <button
        type="button"
        onClick={() => { setOpen(null); onSubmit(); }}
        aria-label="Show conferences"
        title="Show conferences"
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1B3828]"
        // The landing page hero's search button (27 Sep 2026): the pale gold
        // disc and the dark ink magnifier, lighter gold with a 1px lift on
        // hover, so the forest Organise button is the one strong green here.
        style={{
          width: 48, height: 48, borderRadius: 9999, flexShrink: 0, marginLeft: 8, padding: 0,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer',
          backgroundColor: '#EED98A', color: '#14100B',
          transition: 'transform 160ms ease, background-color 160ms ease',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.backgroundColor = '#F3E3A1'; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.backgroundColor = '#EED98A'; }}
      >
        <Search size={20} strokeWidth={2.5} aria-hidden />
      </button>

      {open && pos && (
        <Portal>
          <div ref={layerRef} role="dialog" aria-label={open === 'where' ? 'Where' : open === 'when' ? 'When' : 'Role'} style={{ ...LAYER, top: pos.top, left: pos.left, width: pos.width, padding: 18, ...layerMaxHeight(pos.top) }}>
            {open === 'where' && typed && (
              <div id="gv-explore-where-list" role="listbox" aria-label="Suggestions">
                {countrySuggestions.length > 0 && (
                  <>
                    <p style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 800, color: INK }}>Countries</p>
                    {countryLimitReached && (
                      <p style={{ margin: '0 0 6px', fontSize: 13, color: INK_SOFT }}>Remove a country to add another</p>
                    )}
                    {countrySuggestions.map((c, i) => (
                      <button
                        key={c.id}
                        id={`gv-explore-where-opt-${i}`}
                        type="button"
                        role="option"
                        aria-selected={i === active}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setCursor(i)}
                        onClick={() => pickAt(i)}
                        aria-disabled={countryLimitReached || undefined}
                        className="w-full flex items-center focus:outline-none"
                        style={{ gap: 12, padding: '7px 10px', borderRadius: 14, border: 'none', cursor: countryLimitReached ? 'default' : 'pointer', textAlign: 'left', backgroundColor: i === active && !countryLimitReached ? '#EEF3EC' : 'transparent', fontFamily: FONT, opacity: countryLimitReached ? 0.5 : 1 }}
                      >
                        {c.code ? <CircleFlag code={c.code} size={32} decorative /> : <span style={{ ...RIM_DISC, width: 32, height: 32 }}><Globe size={15} aria-hidden /></span>}
                        <span style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 700, color: INK, overflowWrap: 'anywhere' }}>{c.name}</span>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: INK_SOFT, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {c.count > 0 ? `${c.count.toLocaleString()} ${c.count === 1 ? 'conference' : 'conferences'}` : 'None yet'}
                        </span>
                      </button>
                    ))}
                  </>
                )}
                {conferenceSuggestions.length > 0 && (
                  <>
                    <p style={{ margin: countrySuggestions.length > 0 ? '12px 0 6px' : '0 0 6px', fontSize: 13, fontWeight: 800, color: INK }}>Conferences</p>
                    {conferenceSuggestions.map((c, j) => {
                      const i = countrySuggestions.length + j;
                      return (
                        <Link
                          key={c.id}
                          id={`gv-explore-where-opt-${i}`}
                          href={`/conferences/${c.slug}`}
                          role="option"
                          aria-selected={i === active}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setCursor(i)}
                          onClick={() => { setOpen(null); setCursor(-1); }}
                          className="w-full flex items-center focus:outline-none"
                          style={{ gap: 12, padding: '7px 10px', borderRadius: 14, textDecoration: 'none', backgroundColor: i === active ? '#EEF3EC' : 'transparent', fontFamily: FONT }}
                        >
                          <LogoDisc src={c.logo_url} alt="" size={32} fallbackText={c.label.slice(0, 3).toUpperCase()} />
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, color: INK, overflowWrap: 'anywhere' }}>{c.label}</span>
                            {c.sub && <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT, overflowWrap: 'anywhere' }}>{c.sub}</span>}
                          </span>
                        </Link>
                      );
                    })}
                  </>
                )}
                {suggestCount === 0 && (
                  <p style={{ margin: 0, fontSize: 14, color: INK_SOFT }}>No country or conference by that name. Press Enter to search every field.</p>
                )}
              </div>
            )}
            {open === 'where' && !typed && (
              <>
                {nearCountry && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleNear}
                      aria-pressed={nearActive}
                      className="w-full flex items-center focus:outline-none"
                      style={{ gap: 12, padding: '8px 10px', borderRadius: 14, border: 'none', cursor: 'pointer', textAlign: 'left', backgroundColor: nearActive ? '#EEF3EC' : 'transparent', fontFamily: FONT }}
                    >
                      {nearCode ? <CircleFlag code={nearCode} size={36} decorative /> : <span style={{ ...RIM_DISC, width: 36, height: 36 }}><MapPin size={16} aria-hidden /></span>}
                      <span style={{ flex: 1, fontSize: 14.5, fontWeight: 700, color: INK, overflowWrap: 'anywhere' }}><span style={{ fontWeight: 600, color: INK_SOFT }}>Near you: </span>{nearCountry}</span>
                      {nearActive && <Check size={16} strokeWidth={2.6} style={{ color: FOREST }} aria-hidden />}
                    </button>
                  </>
                )}
                <p style={{ margin: nearCountry ? '14px 0 8px' : '0 0 8px', fontSize: 13, fontWeight: 800, color: INK }}>Search by region</p>
                <div className="grid grid-cols-2 sm:grid-cols-3" style={{ gap: 8 }}>
                  {REGION_ORDER.map(k => {
                    const active = continents.includes(k);
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleContinent(k)}
                        className="flex flex-col items-center focus:outline-none"
                        style={{
                          gap: 6, padding: '12px 6px', borderRadius: 16, cursor: 'pointer', fontFamily: FONT,
                          border: active ? `1.5px solid ${FOREST}` : '1px solid rgba(27,56,40,0.12)',
                          backgroundColor: active ? '#EEF3EC' : '#FFFFFF',
                        }}
                      >
                        <DuoIcon icon={Globe} size={26} tone={k === 'europe' || k === 'asia' || k === 'oceania' ? 'green' : 'gold'} />
                        <span style={{ fontSize: 13, fontWeight: active ? 800 : 600, color: INK }}>{continentLabels[k]}</span>
                      </button>
                    );
                  })}
                </div>
                {(continents.length > 0 || chosenCountryNames.length > 0) && done}
              </>
            )}
            {open === 'when' && (
              <div className="grid grid-cols-[180px_minmax(0,1fr)]" style={{ gap: 22 }}>
                <div>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: INK }}>When</p>
                <div role="radiogroup" aria-label="When">
                  {whenOptions ? whenOptions.map(t => (
                    <button
                      key={t.key}
                      type="button"
                      role="radio"
                      aria-checked={t.active}
                      onClick={() => { t.onClick(); setOpen(null); }}
                      className="w-full flex items-center justify-between focus:outline-none"
                      style={{ padding: '10px 10px', borderRadius: 12, border: 'none', cursor: 'pointer', backgroundColor: t.active ? '#EEF3EC' : 'transparent', fontFamily: FONT, fontSize: 14.5, fontWeight: t.active ? 800 : 500, color: INK }}
                    >
                      {t.label}
                      {t.active && <Check size={16} strokeWidth={2.6} style={{ color: FOREST }} aria-hidden />}
                    </button>
                  )) : DATE_OPTIONS.map(d => {
                    const active = dateFilter === d.key && !dateFrom && !dateTo;
                    return (
                      <button
                        key={d.key || 'any'}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => { onDate(d.key); setOpen(null); }}
                        className="w-full flex items-center justify-between focus:outline-none"
                        style={{ padding: '10px 10px', borderRadius: 12, border: 'none', cursor: 'pointer', backgroundColor: active ? '#EEF3EC' : 'transparent', fontFamily: FONT, fontSize: 14.5, fontWeight: active ? 800 : 500, color: INK }}
                      >
                        {d.label}
                        {active && <Check size={16} strokeWidth={2.6} style={{ color: FOREST }} aria-hidden />}
                      </button>
                    );
                  })}
                </div>
                </div>
                <div>
                  <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: INK }}>From month to month</p>
                  <MonthRange from={whenLabel ? '' : dateFrom} to={whenLabel ? '' : dateTo} onChange={onRange} />
                  {(dateFrom || dateTo) && !whenLabel && done}
                </div>
              </div>
            )}
            {open === 'role' && (
              <>
                <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 800, color: INK }}>Applications open for</p>
                {ROLE_OPTIONS.map(r => {
                  const active = roles.has(r.key);
                  return (
                    <button
                      key={r.key}
                      type="button"
                      role="checkbox"
                      aria-checked={active}
                      onClick={() => onToggleRole(r.key)}
                      className="w-full flex items-center focus:outline-none"
                      style={{ gap: 10, padding: '10px 10px', borderRadius: 12, border: 'none', cursor: 'pointer', backgroundColor: active ? '#EEF3EC' : 'transparent', fontFamily: FONT, fontSize: 14.5, fontWeight: active ? 800 : 500, color: INK, textAlign: 'left' }}
                    >
                      <CheckBox on={active} />
                      {r.label}
                    </button>
                  );
                })}
                {roles.size > 0 && (
                  <button
                    type="button"
                    onClick={() => { onClearRoles(); setOpen(null); }}
                    className="focus:outline-none"
                    style={{ marginTop: 8, marginLeft: 10, background: 'none', border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: FOREST, textDecoration: 'underline', textUnderlineOffset: 3 }}
                  >
                    Any role
                  </button>
                )}
                {roles.size > 0 && done}
              </>
            )}
          </div>
        </Portal>
      )}
    </div>
  );
}

export function CheckBox({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      style={{
        width: 18, height: 18, borderRadius: 6, flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        border: on ? `1.5px solid ${FOREST}` : '1.5px solid rgba(28,20,16,0.35)',
        backgroundColor: on ? FOREST : '#FFFFFF',
      }}
    >
      {on && <Check size={12} strokeWidth={3.2} style={{ color: '#FFFFFF' }} />}
    </span>
  );
}

// ── Sort: a plain text menu ─────────────────────────────────────────────────

export function SortMenu({ sort, onChange, view, onView }: { sort: ExploreSort; onChange: (v: ExploreSort) => void; view: ExploreView; onView: (v: ExploreView) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const pos = useAnchoredLayer(open, btn as React.RefObject<HTMLElement | null>, 200, 'end');
  const options: { key: ExploreSort; label: string }[] = [
    { key: 'best', label: 'Recommended' },
    { key: 'asc', label: 'Soonest first' },
    { key: 'desc', label: 'Latest first' },
  ];
  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      const t = e.target as Node;
      if (btn.current?.contains(t) || menu.current?.contains(t)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } }
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const current = options.find(o => o.key === sort)!.label;
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded-md"
        style={{ position: 'relative', gap: 4, background: 'none', border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 15.5, color: INK_SOFT, padding: '6px 2px', whiteSpace: 'nowrap' }}
      >
        <HitArea />
        Sort: <span style={{ fontWeight: 800, color: INK }}>{current}</span>
        <ChevronDown size={15} strokeWidth={2.4} aria-hidden style={{ color: INK, transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 160ms ease' }} />
      </button>
      {open && pos && (
        <Portal>
          <div ref={menu} role="menu" aria-label="Sort" style={{ ...LAYER, borderRadius: 16, top: pos.top - 4, left: pos.left, width: pos.width, padding: 6 }}>
            {options.map(o => (
              <button
                key={o.key}
                type="button"
                role="menuitemradio"
                aria-checked={o.key === sort}
                onClick={() => { onChange(o.key); setOpen(false); btn.current?.focus(); }}
                className="w-full flex items-center justify-between focus:outline-none"
                style={{ padding: '9px 12px', borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: o.key === sort ? 800 : 500, color: INK, backgroundColor: o.key === sort ? '#EEF3EC' : 'transparent' }}
              >
                {o.label}
                {o.key === sort && <Check size={15} strokeWidth={2.6} style={{ color: FOREST }} aria-hidden />}
              </button>
            ))}
            {/* Photos or a list by month: kept here so the page has one control, not two. */}
            <div aria-hidden style={{ height: 1, background: 'rgba(28,20,16,0.10)', margin: '6px 10px' }} />
            {([['grid', 'Photos', LayoutGrid], ['list', 'List by month', Rows3]] as const).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                role="menuitemradio"
                aria-checked={view === k}
                onClick={() => { onView(k); setOpen(false); btn.current?.focus(); }}
                className="w-full flex items-center focus:outline-none"
                style={{ gap: 9, padding: '9px 12px', borderRadius: 10, border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: view === k ? 800 : 500, color: INK, backgroundColor: view === k ? '#EEF3EC' : 'transparent' }}
              >
                <Icon size={16} strokeWidth={2.2} aria-hidden />
                {label}
              </button>
            ))}
          </div>
        </Portal>
      )}
    </>
  );
}

// ── Grid / list ──────────────────────────────────────────────────────────────

export type ExploreView = 'grid' | 'list';

export function ViewToggle({ view, onChange }: { view: ExploreView; onChange: (v: ExploreView) => void }) {
  const options: { key: ExploreView; icon: typeof LayoutGrid; label: string }[] = [
    // The grid is the default, so its icon comes first (27 Sep 2026).
    { key: 'grid', icon: LayoutGrid, label: 'Grid view' },
    { key: 'list', icon: Rows3, label: 'List view' },
  ];
  return (
    <div
      className="flex items-center flex-shrink-0"
      role="group"
      aria-label="View"
      style={{ backgroundColor: '#FFFFFF', borderRadius: 12, padding: 3, gap: 2, boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 4px 12px rgba(27,56,40,0.06)' }}
    >
      {options.map(({ key, icon: Icon, label }) => {
        const active = view === key;
        return (
          <button
            key={key}
            type="button"
            aria-label={label}
            aria-pressed={active}
            title={label}
            onClick={() => onChange(key)}
            className="flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{
              position: 'relative', width: 36, height: 30, borderRadius: 9, border: 'none', cursor: 'pointer',
              backgroundColor: active ? '#EEF3EC' : 'transparent',
              color: active ? FOREST : '#6B5F52',
            }}
          >
            <HitArea />
            <Icon size={16} strokeWidth={2.25} />
          </button>
        );
      })}
    </div>
  );
}


// ── Narrow screens: popovers become bottom sheets ──────────────────────────

export function useIsNarrow(maxWidth = 639): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [maxWidth]);
  return narrow;
}

// ── Date tabs (Eventbrite / Luma): each tab is one existing date filter ────

export interface DateTab { key: string; label: string; active: boolean; onClick: () => void }

export function DateTabs({ tabs }: { tabs: DateTab[] }) {
  return (
    <div
      role="radiogroup"
      aria-label="When"
      className="gv-explore-scroll flex items-end"
      style={{ gap: 'clamp(18px, 2.4vw, 30px)', overflowX: 'auto', scrollbarWidth: 'none', padding: '2px 2px 0' }}
    >
      {tabs.map(t => (
        <button
          key={t.key}
          type="button"
          role="radio"
          aria-checked={t.active}
          onClick={t.onClick}
          className="flex flex-col items-center flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded-md"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px 2px 0', fontFamily: FONT }}
        >
          <span style={{ fontSize: 15, fontWeight: t.active ? 800 : 600, color: t.active ? INK : INK_SOFT, whiteSpace: 'nowrap' }}>{t.label}</span>
          <span aria-hidden style={{ width: '100%', minWidth: 24, height: 2.5, borderRadius: 2, marginTop: 8, backgroundColor: t.active ? FOREST : 'transparent' }} />
        </button>
      ))}
    </div>
  );
}

// ── Filter chips: a slim bar, each chip opens a small popover ──────────────

const CHIP: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7, flexShrink: 0,
  height: 40, padding: '0 15px', borderRadius: 9999, cursor: 'pointer',
  fontFamily: FONT, fontSize: 14, color: INK, whiteSpace: 'nowrap',
  transition: 'background-color 140ms ease, box-shadow 140ms ease',
};

function chipLook(active: boolean): React.CSSProperties {
  return active
    ? { ...CHIP, fontWeight: 800, backgroundColor: '#EEF3EC', border: `1.5px solid ${FOREST}`, boxShadow: '0 1px 2px rgba(27,56,40,0.08)' }
    : { ...CHIP, fontWeight: 600, backgroundColor: '#FFFFFF', border: '1px solid rgba(28,20,16,0.14)', boxShadow: '0 1px 2px rgba(27,56,40,0.06), 0 3px 8px rgba(27,56,40,0.05)' };
}

/** A chip that opens a popover (a bottom sheet on phones). `summary` names
 *  what is chosen; nothing chosen shows the plain label. */
export function FilterChip({
  label, summary, active, icon, title, children, onClear,
}: {
  label: string;
  summary?: string | null;
  active: boolean;
  icon?: IconType;
  /** The popover's own heading. */
  title: string;
  children: React.ReactNode;
  /** Clears this one filter; shown in the popover when it is on. */
  onClear?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => { setOpen(false); btn.current?.focus(); }, []);
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
        style={chipLook(active)}
      >
        {icon && <DuoIcon icon={icon} size={17} tone={active ? 'green' : 'gold'} />}
        {active && summary ? summary : label}
        <ChevronDown size={15} strokeWidth={2.4} aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 160ms ease' }} />
      </button>
      <ChipLayer open={open} anchor={btn} onClose={close} title={title} onClear={active ? onClear : undefined}>
        {children}
      </ChipLayer>
    </>
  );
}

/** A chip that is simply on or off (Credit sponsored). */
export function ToggleChip({ label, active, icon, onClick }: { label: string; active: boolean; icon?: IconType; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
      style={chipLook(active)}
    >
      {icon && <DuoIcon icon={icon} size={17} tone={active ? 'green' : 'gold'} />}
      {label}
      {active && <Check size={15} strokeWidth={2.6} aria-hidden style={{ color: FOREST }} />}
    </button>
  );
}

/** The layer behind a chip: anchored under it on desktop, a bottom sheet on
 *  phones. A backdrop takes the outside click, so a DatePicker calendar
 *  (its own Portal, above this layer) can be used inside it. */
export function ChipLayer({
  open, anchor, onClose, title, onClear, children, width = 340,
}: {
  open: boolean;
  anchor: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  title: string;
  onClear?: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  const narrow = useIsNarrow();
  const pos = useAnchoredLayer(open && !narrow, anchor, width, 'start');
  useVisualViewportVar(open && !narrow);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => panel.current?.focus(), 0);
    let prev = '';
    if (narrow) { prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    return () => {
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(t);
      if (narrow) document.body.style.overflow = prev;
    };
  }, [open, narrow, onClose]);
  if (!open) return null;

  const head = (
    <div className="flex items-center justify-between" style={{ gap: 12, marginBottom: 10 }}>
      <span style={{ fontSize: 16, fontWeight: 800, color: INK }}>{title}</span>
      {narrow ? (
        <button type="button" onClick={onClose} aria-label="Close" className="focus:outline-none" style={{ ...RIM_DISC, width: 38, height: 38 }}>
          <X size={16} strokeWidth={2.4} aria-hidden />
        </button>
      ) : onClear ? (
        <button
          type="button"
          onClick={onClear}
          className="focus:outline-none"
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: FOREST, textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          Clear
        </button>
      ) : null}
    </div>
  );

  if (narrow) {
    return (
      <Portal>
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200, fontFamily: FONT }}>
          <div aria-hidden onClick={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(20,16,12,0.42)' }} />
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className="focus:outline-none"
            style={{
              position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '82dvh', display: 'flex', flexDirection: 'column',
              backgroundColor: '#FFFFFF', borderRadius: '24px 24px 0 0', boxShadow: '0 -12px 40px rgba(27,56,40,0.22)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8 }}>
              <span aria-hidden style={{ width: 40, height: 4, borderRadius: 4, backgroundColor: 'rgba(28,20,16,0.18)' }} />
            </div>
            <div style={{ padding: '8px 18px 0' }}>{head}</div>
            <div style={{ flex: '1 1 auto', overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 18px 12px' }}>{children}</div>
            <div
              className="flex items-center justify-between"
              style={{ gap: 12, padding: '12px 18px', paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', borderTop: '1px solid rgba(28,20,16,0.08)' }}
            >
              <button
                type="button"
                onClick={onClear}
                disabled={!onClear}
                className="focus:outline-none"
                style={{ minHeight: 44, minWidth: 44, padding: '0 6px', margin: '0 -6px', background: 'none', border: 'none', cursor: onClear ? 'pointer' : 'default', fontFamily: FONT, fontSize: 15, fontWeight: 700, color: onClear ? INK : '#A89C8C', textDecoration: 'underline', textUnderlineOffset: 3 }}
              >
                Clear
              </button>
              <button type="button" onClick={onClose} className="focus:outline-none" style={{ ...PRIMARY_BUTTON, padding: '12px 26px', fontSize: 15 }}>
                Done
              </button>
            </div>
          </div>
        </div>
      </Portal>
    );
  }

  if (!pos) return null;
  return (
    <Portal>
      <div aria-hidden onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1199 }} />
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        className="focus:outline-none"
        style={{ ...LAYER, top: pos.top, left: pos.left, width: pos.width, padding: 18, ...layerMaxHeight(pos.top) }}
      >
        {head}
        {children}
      </div>
    </Portal>
  );
}

/** One option row inside a chip's popover: a radio or a checkbox look. */
export function ChoiceRow({
  label, active, onClick, kind = 'radio', icon, note,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  kind?: 'radio' | 'check';
  icon?: IconType;
  note?: string;
}) {
  return (
    <button
      type="button"
      role={kind === 'radio' ? 'radio' : 'checkbox'}
      aria-checked={active}
      onClick={onClick}
      className="w-full flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
      style={{
        gap: 10, padding: '11px 10px', borderRadius: 12, border: 'none', cursor: 'pointer',
        backgroundColor: active ? '#EEF3EC' : 'transparent', fontFamily: FONT, fontSize: 15, fontWeight: active ? 800 : 500, color: INK,
      }}
    >
      {kind === 'check' ? <CheckBox on={active} /> : <RadioDot on={active} />}
      {icon && <DuoIcon icon={icon} size={18} tone="green" />}
      <span className="flex-1 min-w-0" style={{ overflowWrap: 'anywhere' }}>{label}</span>
      {note && <span style={{ fontSize: 12.5, fontWeight: 600, color: INK_SOFT }}>{note}</span>}
    </button>
  );
}

function RadioDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      style={{
        width: 18, height: 18, borderRadius: 9999, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        border: on ? `1.5px solid ${FOREST}` : '1.5px solid rgba(28,20,16,0.35)', backgroundColor: '#FFFFFF',
      }}
    >
      {on && <span style={{ width: 9, height: 9, borderRadius: 9999, backgroundColor: FOREST }} />}
    </span>
  );
}

// ── Place rail: Near you, the six regions and the countries, as round discs ─

export interface PlaceItem {
  key: string;
  label: string;
  /** How many conferences sit behind it under the other filters. */
  count?: number;
  /** ISO code: a round flag. Without one, `icon` in a rimmed disc. */
  code?: string;
  icon?: IconType;
  /** A small word above the label ("Near you"). */
  kicker?: string;
  /** An active chip that a press removes: it shows an X (chosen countries). */
  removable?: boolean;
  active: boolean;
  onClick: () => void;
}

export function PlaceRail({ items, trailing }: { items: PlaceItem[]; trailing?: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges(prev => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', measure); };
  }, [measure, items.length]);
  const nudge = (dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.7), behavior: 'smooth' });
  };
  const mask = `linear-gradient(90deg, ${edges.left ? 'transparent 0, #000 48px' : '#000 0'}, ${edges.right ? '#000 calc(100% - 48px), transparent 100%' : '#000 100%'})`;

  return (
    <div className="relative flex items-center" style={{ gap: 10 }}>
      {edges.left && (
        <span className="hidden sm:inline-flex">
          <button type="button" onClick={() => nudge(-1)} aria-label="Scroll places back" className="focus:outline-none" style={RIM_DISC}>
            <ChevronLeft size={17} strokeWidth={2.4} aria-hidden />
          </button>
        </span>
      )}
      <div
        ref={scroller}
        role="group"
        aria-label="Browse by place"
        className="gv-explore-scroll flex-1 flex items-start"
        style={{ overflowX: 'auto', scrollbarWidth: 'none', gap: 'clamp(10px, 1.4vw, 18px)', WebkitMaskImage: mask, maskImage: mask, padding: '6px 4px 4px' }}
      >
        {items.map(it => (
          <button
            key={it.key}
            type="button"
            aria-pressed={it.active}
            onClick={it.onClick}
            className="flex flex-col items-center flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded-xl"
            style={{ width: 84, gap: 6, padding: '2px 0 4px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: FONT }}
          >
            <span
              style={{
                width: 64, height: 64, borderRadius: 9999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                padding: 3, background: 'linear-gradient(180deg, #FFFFFF 0%, #F2EDE2 100%)',
                boxShadow: it.active
                  ? `0 0 0 2.5px ${FOREST}, 0 6px 14px rgba(27,56,40,0.20)`
                  : 'inset 0 1px 0 #FFFFFF, 0 0 0 1px rgba(27,56,40,0.14), 0 3px 8px rgba(27,56,40,0.12)',
                transition: 'box-shadow 160ms ease',
              }}
            >
              {it.code ? (
                <CircleFlag code={it.code} size={58} decorative />
              ) : it.icon ? (
                <DuoIcon icon={it.icon} size={28} tone={it.active ? 'green' : 'gold'} />
              ) : null}
            </span>
            {it.kicker && <span style={{ fontSize: 10.5, fontWeight: 800, color: '#8A6414', lineHeight: 1 }}>{it.kicker}</span>}
            <span style={{ fontSize: 13, fontWeight: it.active ? 800 : 600, color: INK, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere' }}>{it.label}</span>
            {typeof it.count === 'number' && (
              <span style={{ fontSize: 12, fontWeight: 600, color: INK_SOFT, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{it.count.toLocaleString()}</span>
            )}
          </button>
        ))}
        {trailing}
      </div>
      {edges.right && (
        <span className="hidden sm:inline-flex">
          <button type="button" onClick={() => nudge(1)} aria-label="Scroll places forward" className="focus:outline-none" style={RIM_DISC}>
            <ChevronRight size={17} strokeWidth={2.4} aria-hidden />
          </button>
        </span>
      )}
    </div>
  );
}

/** The chip look, for a caller's own chip (the "Another country" chip). */
export function chipStyle(active: boolean): React.CSSProperties { return chipLook(active); }

/** The compact place strip: the same places as chips (a small round flag or
 *  glyph disc, the name, the count) that scroll sideways. It sits on the
 *  filter chips' band; from 1024px it takes the rest of the row and scrolls
 *  on its own (a fade marks the side with more), below that it is part of
 *  the band's one sideways scroll. */
export function PlaceStrip({ items, trailing }: { items: PlaceItem[]; trailing?: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges(prev => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', measure); };
  }, [measure, items.length]);
  const mask = `linear-gradient(90deg, ${edges.left ? 'transparent 0, #000 36px' : '#000 0'}, ${edges.right ? '#000 calc(100% - 36px), transparent 100%' : '#000 100%'})`;
  return (
    <div
      ref={scroller}
      role="group"
      aria-label="Places"
      className="gv-explore-scroll gv-place-strip flex items-center"
      style={{ gap: 8, WebkitMaskImage: mask, maskImage: mask }}
    >
      {items.map(it => (
        <button
          key={it.key}
          type="button"
          aria-pressed={it.active}
          onClick={it.onClick}
          title={it.active && it.removable ? `Remove ${it.label}` : it.kicker ? `${it.kicker}: ${it.label}` : it.label}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
          style={{ ...chipLook(it.active), paddingLeft: 5, gap: 8 }}
        >
          <span
            aria-hidden
            style={{
              width: 30, height: 30, borderRadius: 9999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0, background: 'linear-gradient(180deg, #FFFFFF 0%, #F2EDE2 100%)',
              boxShadow: 'inset 0 1px 0 #FFFFFF, 0 0 0 1px rgba(27,56,40,0.12)',
            }}
          >
            {it.code ? (
              <CircleFlag code={it.code} size={28} decorative />
            ) : it.icon ? (
              <DuoIcon icon={it.icon} size={16} tone={it.active ? 'green' : 'gold'} />
            ) : null}
          </span>
          {it.kicker && <span style={{ fontSize: 12, fontWeight: 800, color: '#8A6414' }}>{it.kicker}</span>}
          <span>{it.label}</span>
          {typeof it.count === 'number' && (
            <span style={{ fontSize: 13, fontWeight: 600, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{it.count.toLocaleString()}</span>
          )}
          {it.active && it.removable && <X size={15} strokeWidth={2.6} aria-hidden style={{ color: FOREST, marginLeft: -2 }} />}
        </button>
      ))}
      {trailing}
    </div>
  );
}

export const SCROLL_CSS = '.gv-explore-scroll::-webkit-scrollbar{display:none}';
