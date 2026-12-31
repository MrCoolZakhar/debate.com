'use client';

// ─────────────────────────────────────────────────────────────────────────────
// createUi — the visual kit for the /create build screen, and nothing else.
//
// THE SCREEN (17 Sep 2026, owner: "It needs to be easy, in one page"; reworked the
// same day: "I don't like the massive green block"). One screen, no page scroll
// from lg up (1280x800 and larger), two columns:
//
//   Left   1. Committee: the emblem in a WHITE DISC with the live acronym / name,
//          topic and chairs beside it (LiveCommitteeIdentity), then the name,
//          topic and chairs fields (name | topic side by side, chairs beneath).
//          2. Delegations: the heading beside the add bar, the quick bundles on ONE row
//          (Peter, 29 Dec 2026), then Paste a list filling the
//          rest of the column (18 Sep 2026, owner: the box "must be genuinely big": 245px
//          at 1280x800, 505 at 1920x1080), with Auto-match inside the field's lower corner.
//   Right  the delegations only: a large count (DelegationCount, plain type, no
//          pill), ONE column of countries that scrolls inside, and Start session
//          (StartSessionButton, gold) pinned at the foot.
//
// Design rule (CLAUDE.md §8): no count or status pills. Counts are typography,
// observer status is the megaphone icon.
// Below lg the panels stack and the page scrolls normally (phones).
// Presentational only: no data, no routing, no state beyond a failed-image set.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Loader2, Megaphone, Plus, X } from 'lucide-react';
import { DEFAULT_EMBLEM, emblemMonogram } from '@/components/CommitteeIdentityBadge';
import CrispButton from '@/components/CrispButton';
import { C as JOIN, OUTFIT } from '@/app/join/joinUi';

// The site's present colours (Peter, 29 Dec 2026: keep this page, only its colours and buttons were old):
// white cards with a soft brown shadow on sand, ink headings, gold for the one main action.
export const C = { ...JOIN, page: '#E9E1D1', surface: '#FFFFFF', surfaceAlt: '#FBF7EE' } as const;
export const SHADOW = {
  card: '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)',
  panel: '0 2px 6px rgba(60,44,20,.12), 0 24px 60px -12px rgba(60,44,20,.38)',
} as const;
export { OUTFIT };

/** One input look for every field on the page. 16px on phones so iOS never zooms. */
export const INPUT_CLS =
  'w-full h-[48px] lg:h-[42px] rounded-[14px] bg-white px-4 text-base sm:text-[15px] text-[#1C1410] placeholder-[#8A7C6B] ' +
  'shadow-[inset_0_0_0_1px_rgba(28,20,16,0.18)] focus:outline-none ' +
  'focus:shadow-[inset_0_0_0_2px_#1B3828,0_0_0_4px_rgba(27,56,40,0.08)] transition-[box-shadow] duration-150';

/** Keyframes for the live preview. Off under reduced motion. */
export function CreateStyles() {
  return (
    <style>{`
      @keyframes create-emblem-in { from { opacity: 0; transform: scale(0.94); filter: blur(4px); } to { opacity: 1; transform: scale(1); filter: blur(0); } }
      .create-emblem-in { animation: create-emblem-in 260ms cubic-bezier(0.2,0,0,1) both; }
      @keyframes create-count-in { from { opacity: 0; transform: translateY(6px); filter: blur(3px); } to { opacity: 1; transform: none; filter: blur(0); } }
      .create-count-in { animation: create-count-in 220ms cubic-bezier(0.2,0,0,1) both; }
      .create-start { transition-property: transform, box-shadow, background-color; transition-duration: 180ms; transition-timing-function: cubic-bezier(0.2,0,0,1); }
      @media (hover: hover) {
        .create-start.is-ready:hover { background-color: #F3E3A1 !important; }
      }
      .create-start.is-ready:active { transform: scale(0.96); }
      /* One screen needs about 680px of height (18 Sep 2026: the paste field runs to the foot
         of the panel and needs at least 120px). On a shorter lg window the page scrolls instead
         of cutting the paste field off below the fold. */
      @media (min-width: 1024px) and (max-height: 679px) { .create-root { height: auto !important; min-height: 100dvh !important; overflow: visible !important; } }
      @media (prefers-reduced-motion: reduce) { .create-emblem-in, .create-count-in { animation: none; } .create-start { transition: none; } }
    `}</style>
  );
}

/** A panel: the surface card that holds one step. Never clips, so typeaheads can hang out. */
export function Panel({ step, title, labelledBy, aside, children, className = '' }: {
  step: number;
  title: string;
  labelledBy: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={`relative flex flex-col p-4 sm:p-5 ${className}`}
      style={{ borderRadius: 20, backgroundColor: C.surface, boxShadow: SHADOW.card }}
    >
      <StepHeading step={step} title={title} labelledBy={labelledBy} aside={aside} />
      {children}
    </section>
  );
}

/** The numbered step heading: the numeral on gold, then the title. */
export function StepHeading({ step, title, labelledBy, aside, className = '' }: {
  step: number;
  title: string;
  labelledBy: string;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`mb-2 ${className} flex min-h-[32px] flex-shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5`}>
      <span
        aria-hidden
        className="flex flex-shrink-0 items-center justify-center tabular-nums"
        style={{
          width: 28, height: 28, borderRadius: 999, backgroundColor: C.gold, color: C.ink,
          fontFamily: OUTFIT, fontSize: 14, fontWeight: 800,
        }}
      >
        {step}
      </span>
      <h2
        id={labelledBy}
        className="me-auto"
        style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, letterSpacing: '-0.025em', color: C.ink, lineHeight: 1.2, margin: 0 }}
      >
        {title}
      </h2>
      {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
    </header>
  );
}

/** The label above a field, in sentence case. */
export function SmallLabel({ children, htmlFor, id }: { children: ReactNode; htmlFor?: string; id?: string }) {
  const style = { fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, lineHeight: '17px', color: C.ink, marginBottom: 4 } as const;
  return htmlFor
    ? <label id={id} htmlFor={htmlFor} className="block" style={style}>{children}</label>
    : <p id={id} style={style}>{children}</p>;
}

// ── The live committee identity ─────────────────────────────────────────────
// (17 Sep 2026, owner: "I don't like the massive green block. Rather have the
// committee logo in a white circle".) Slightly larger since 18 Sep 2026 (owner: "make the
// emblem and top section slightly bigger": disc up to 112px, name 30px). A compact row: the emblem in a white disc,
// resolved by the caller (matchPresetEmblem), then the UN emblem, then forest
// initials, never a broken image; beside it the acronym with the full name
// beneath, the topic and the chairs, exactly as the chair masthead will state them.
export function LiveCommitteeIdentity({ src, primary, secondary, placeholder, topic, topicLabel, topicEmpty, chairsLine }: {
  src: string | null;
  primary: string;
  secondary: string | null;
  /** Shown instead of `primary` while no name is typed. */
  placeholder: string;
  topic: string;
  topicLabel: string;
  topicEmpty: string;
  chairsLine: string | null;
}) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const shown = [src, DEFAULT_EMBLEM].find((s): s is string => !!s && !failed.has(s)) ?? null;
  const hasName = !!primary;
  const monogram = emblemMonogram(primary || placeholder);

  return (
    <div aria-hidden className="flex flex-shrink-0 items-center gap-5">
      {/* The white disc. The artwork is re-keyed, so a new match fades in instead of snapping. */}
      <span
        className="relative flex flex-shrink-0 items-center justify-center rounded-full bg-white"
        style={{
          width: 'clamp(84px, 11.5vh, 112px)', aspectRatio: '1', containerType: 'size',
          boxShadow: '0 1px 2px rgba(27,56,40,0.10), 0 8px 22px rgba(27,56,40,0.14), inset 0 0 0 1px rgba(0,0,0,0.06)',
        }}
      >
        <span key={shown ?? `mono:${monogram}`} className="create-emblem-in flex h-full w-full items-center justify-center" style={{ padding: '15%' }}>
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={shown}
              alt=""
              draggable={false}
              decoding="async"
              onError={() => setFailed((prev) => { const n = new Set(prev); n.add(shown); return n; })}
              className="block h-full w-full object-contain"
            />
          ) : (
            <span style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: '26cqw', letterSpacing: '0.02em', color: C.forest }}>{monogram}</span>
          )}
        </span>
      </span>

      <div className="min-w-0 flex-1">
        <p
          className="[overflow-wrap:anywhere]"
          title={primary || placeholder}
          style={{
            fontFamily: OUTFIT, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.12,
            fontSize: (primary || placeholder).length > 22 ? 23 : 30,
            color: hasName ? C.ink : C.muted,
          }}
        >
          {primary || placeholder}
        </p>
        {secondary && (
          <p className="mt-0.5 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 500, lineHeight: 1.35, color: C.inkSoft }}>
            {secondary}
          </p>
        )}
        <p className="mt-1 line-clamp-2" title={topic || undefined} style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.4, color: topic ? C.ink : C.muted, textWrap: 'pretty' }}>
          <span style={{ fontWeight: 700, color: C.ink }}>{topicLabel}</span>{' '}
          <span style={{ fontWeight: 500 }}>{topic || topicEmpty}</span>
        </p>
        {chairsLine && (
          <p className="mt-0.5 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: C.inkSoft, lineHeight: 1.3 }}>
            {chairsLine}
          </p>
        )}
      </div>
    </div>
  );
}

// ── The delegation count ─────────────────────────────────────────────────────
// Plain typography, never a pill (CLAUDE.md §8): a large tabular numeral with its
// word beside it, and the observers in a quiet line beneath. The numeral re-keys
// on change so it settles in with a short rise (off under reduced motion).
export function DelegationCount({ count, word, observersLine, liveLabel }: {
  count: number;
  word: string;
  observersLine: string | null;
  /** The full sentence ("15 delegations, 2 observers") for screen readers. */
  liveLabel: string;
}) {
  return (
    <div className="flex min-w-0 items-end gap-3">
      <span className="sr-only" aria-live="polite">{liveLabel}</span>
      <span
        aria-hidden
        key={count}
        className="create-count-in flex-shrink-0 tabular-nums"
        style={{ fontFamily: OUTFIT, fontSize: 52, fontWeight: 800, lineHeight: 0.9, letterSpacing: '-0.04em', color: count > 0 ? C.ink : C.muted }}
      >
        {count}
      </span>
      <span aria-hidden className="flex min-w-0 flex-col pb-0.5">
        <span className="truncate" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 700, lineHeight: 1.15, color: C.ink }}>{word}</span>
        <span className="flex min-w-0 items-center gap-1.5 truncate" style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: observersLine ? '#8A6414' : 'transparent' }}>
          {observersLine ? <><Megaphone size={13} strokeWidth={2.2} className="flex-shrink-0" />{observersLine}</> : '\u00A0'}
        </span>
      </span>
    </div>
  );
}

// ── Start session ────────────────────────────────────────────────────────────
// The one primary action, gold like every main action on the site (Peter, 29 Dec 2026).
// The sub line only says what is MISSING, never the count. When the form is incomplete the
// button is pale but stays focusable (aria-disabled), so a press takes the chair to the missing field.
export function StartSessionButton({ label, sub, state, onClick }: {
  label: string;
  sub: string | null;
  state: 'ready' | 'blocked' | 'creating';
  onClick: () => void;
}) {
  const ready = state === 'ready';
  const creating = state === 'creating';
  const blocked = state === 'blocked';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={!ready || undefined}
      aria-busy={creating || undefined}
      disabled={creating}
      className={`create-start flex w-full items-center justify-center gap-2.5 px-6 py-2 text-center focus:outline-none focus-visible:shadow-[0_0_0_3px_#FFFFFF,0_0_0_5px_#B6871F] ${ready ? 'is-ready' : ''}`}
      style={{
        minHeight: 64, borderRadius: 18, fontFamily: OUTFIT, color: C.ink,
        backgroundColor: blocked ? '#F8F0D6' : C.gold,
        boxShadow: blocked
          ? 'none'
          : 'inset 0 1px 0 rgba(255,255,255,0.6), 0 1px 2px rgba(90,66,10,0.28), 0 14px 28px -10px rgba(182,135,31,0.55)',
        cursor: blocked ? 'default' : creating ? 'progress' : 'pointer',
      }}
    >
      {creating && <Loader2 size={18} strokeWidth={2.6} className="shrink-0 animate-spin" aria-hidden />}
      <span className="flex min-w-0 flex-col items-center">
        <span className="max-w-full [overflow-wrap:anywhere]" style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2, opacity: blocked ? 0.55 : 1 }}>{label}</span>
        {/* Wraps, never cut: it names what is missing. */}
        {sub && <span className="max-w-full [overflow-wrap:anywhere] [text-wrap:balance]" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, marginTop: 2, color: C.inkSoft }}>{sub}</span>}
      </span>
    </button>
  );
}

// ── Chairs: a token field ────────────────────────────────────────────────────
// Committed names are chips, the draft is the text after them. The creator is the
// first name. The draft counts even if it was never turned into a chip, so typing
// one name and pressing Start behaves exactly as the old single field did.
export function ChairTokenField({ id, chairs, draft, onDraft, onCommit, onRemove, onPopLast, max, placeholder, morePlaceholder, addLabel, removeLabel }: {
  id: string;
  chairs: string[];
  draft: string;
  onDraft: (v: string) => void;
  onCommit: () => void;
  onRemove: (index: number) => void;
  onPopLast: () => void;
  max: number;
  placeholder: string;
  morePlaceholder: string;
  addLabel: string;
  removeLabel: (name: string) => string;
}) {
  const full = chairs.length >= max;
  // Chips scroll sideways inside the field; keep the text caret in view after each add.
  const inputRef = useRef<HTMLInputElement>(null);
  const seenCount = useRef(chairs.length);
  useEffect(() => {
    if (chairs.length > seenCount.current) inputRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    seenCount.current = chairs.length;
  }, [chairs.length]);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && draft.trim()) { e.preventDefault(); onCommit(); }
    else if (e.key === 'Enter') e.preventDefault();
    else if (e.key === 'Backspace' && !draft && chairs.length > 0) { e.preventDefault(); onPopLast(); }
  };
  return (
    <div
      className="flex h-[48px] items-center gap-1.5 rounded-[14px] bg-white ps-1.5 pe-1.5 shadow-[inset_0_0_0_1px_rgba(28,20,16,0.18)] transition-[box-shadow] duration-150 focus-within:shadow-[inset_0_0_0_2px_#1B3828,0_0_0_4px_rgba(27,56,40,0.08)] lg:h-[42px]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chairs.map((name, i) => (
          <span
            key={`${name}-${i}`}
            className="flex min-h-[32px] flex-shrink-0 items-center gap-1 rounded-[10px] ps-3 pe-1"
            style={{ backgroundColor: '#F8F0D6', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: C.ink }}
          >
            <span className="max-w-[160px] leading-[1.1] [overflow-wrap:anywhere]" title={name}>{name}</span>
            <button
              type="button"
              onClick={() => onRemove(i)}
              aria-label={removeLabel(name)}
              title={removeLabel(name)}
              className="flex h-6 w-6 items-center justify-center rounded-full transition-[background-color,color,transform] duration-150 hover:bg-[#8B2020]/[0.10] hover:text-[#8B2020] active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
              style={{ color: C.inkSoft }}
            >
              <X size={13} strokeWidth={2.4} />
            </button>
          </span>
        ))}
        {!full && (
          <input
            ref={inputRef}
            id={id}
            type="text"
            autoComplete="off"
            value={draft}
            onChange={(e) => onDraft(e.target.value.replace(/,/g, ''))}
            onKeyDown={onKeyDown}
            placeholder={chairs.length === 0 ? placeholder : morePlaceholder}
            className="h-full min-w-[120px] flex-1 bg-transparent px-2 text-base text-[#1C1410] placeholder-[#8A7C6B] focus:outline-none sm:text-[15px]"
          />
        )}
      </div>
      {!full && (
        <CrispButton tone="line" size={34} onClick={onCommit} disabled={!draft.trim()} ariaLabel={addLabel}>
          <Plus size={14} strokeWidth={2.6} aria-hidden />
          <span className="hidden sm:inline">{addLabel}</span>
        </CrispButton>
      )}
    </div>
  );
}

const CAPTION_STYLE = { fontFamily: OUTFIT, fontSize: 9.5, fontWeight: 700, lineHeight: 1 } as const;

/** Square icon button used on roster rows: 36px, tinted on hover, scale on press.
 *  `caption` (18 Sep 2026, owner: "when clicking observer, add little observer text below the
 *  megaphone") draws the word under the icon. The button then grows sideways
 *  to fit the word (24 Sep 2026: it used to overhang the 36px box, so "OBSERVER" ran out
 *  of the gold fill); the row height never changes. */
export function RowIconButton({ onClick, label, pressed, tone = 'neutral', caption, sizeTo, children }: {
  onClick: () => void;
  label: string;
  pressed?: boolean;
  tone?: 'neutral' | 'danger' | 'gold';
  caption?: string;
  /** A caption this button may carry later: it takes that width now, so a column of these
   *  buttons (and everything after them in the row) lines up whether or not it is shown. */
  sizeTo?: string;
  children: ReactNode;
}) {
  const hover =
    tone === 'danger'
      ? 'hover:text-[#8B2020] hover:bg-[#8B2020]/[0.08]'
      : 'hover:text-[#1B3828] hover:bg-[#1B3828]/[0.07]';
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      className={`relative flex h-9 flex-shrink-0 items-center justify-center rounded-[10px] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828] active:scale-[0.96] transition-[color,background-color,transform] duration-150 ${caption || sizeTo ? 'min-w-9 flex-col px-1.5' : 'w-9'} ${hover}`}
      style={{ color: tone === 'gold' ? '#6E500F' : C.inkSoft, backgroundColor: tone === 'gold' ? 'rgba(238,217,138,0.62)' : undefined }}
    >
      {caption ? (
        <>
          {/* In the flow, not absolutely placed: the button grows to fit the word, so
              "OBSERVER" (and the longer es / fr words) stays inside the gold box. */}
          <span className="flex">{children}</span>
          <span aria-hidden className="pointer-events-none mt-[2px] whitespace-nowrap" style={{ ...CAPTION_STYLE, color: tone === 'gold' ? '#6E500F' : C.inkSoft }}>
            {caption}
          </span>
        </>
      ) : sizeTo ? (
        <>
          {children}
          {/* Zero-height sizer: gives the button the captioned width, draws nothing. */}
          <span aria-hidden className="pointer-events-none invisible h-0 overflow-hidden whitespace-nowrap" style={CAPTION_STYLE}>{sizeTo}</span>
        </>
      ) : children}
    </button>
  );
}
