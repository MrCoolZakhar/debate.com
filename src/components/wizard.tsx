'use client';

/**
 * wizard.tsx, shared step-questionnaire kit for onboarding flows
 * (conference creation, auth onboarding). Neumorphism-inspired,
 * forest/ivory, Outfit, built on the NEU tokens from neu.tsx.
 *
 * Exports:
 *   WizardShell , centered column with progress dots, big title, back arrow
 *   TwoTabPick  , two large side-by-side pick cards (binary choice)
 *   CardSelect  , grid of select cards, every option has an icon/image slot;
 *                  supports multiple + searchable
 */

import { useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Lock, Search } from 'lucide-react';
import { NEU, OUTFIT, EASE } from '@/components/neu';

// ── Shared types ───────────────────────────────────────────────────────────

export interface WizardOption {
  key: string;
  label: string;
  /** Small/large glyph slot, lucide icon, Emoji3D, flag <img>, anything. */
  icon?: React.ReactNode;
  /** Image URL (e.g. /onboarding/hall-01.webp), used as a large picture on the card. */
  image?: string;
  /** Muted secondary line under the label. */
  sub?: string;
  /**
   * TwoTabPick only: the option is shown but cannot be chosen. It is drawn
   * greyed out, skipped by the arrow keys, and `disabledHint` (which may hold
   * a link) is revealed over its picture on hover, keyboard focus or a tap.
   */
  disabled?: boolean;
  disabledHint?: React.ReactNode;
}

// ── WizardShell ────────────────────────────────────────────────────────────

export function WizardShell({
  step,
  total,
  title,
  sub,
  onBack,
  labels,
  subStep,
  minBodyHeight,
  extraChrome = 0,
  maxWidth = 720,
  children,
}: {
  /** 1-based current step. */
  step: number;
  total: number;
  title: string;
  sub?: string;
  onBack?: () => void;
  /**
   * OPT-IN. Floor (in px) for the title block + body TOGETHER, turning them
   * into one flex column of at least that height.
   *
   * WHY: every step's content is a different height, so the primary action at
   * the bottom of the column landed somewhere different on each one and moved
   * out from under the pointer between steps. With this set, a caller whose
   * footer carries `margin-top: auto` gets that footer parked at the BOTTOM of
   * a fixed-height column instead — same y on every step short enough to fit.
   *
   * The title block is inside the measured column on purpose: a one-line vs
   * two-line H1 would otherwise shift everything below it by a line.
   *
   * Capped at the viewport (`min(Npx, calc(100dvh - 200px))`) so a short
   * phone screen never gains a scrollbar it did not have before.
   *
   * Omit it (the default, and what every pre-existing caller does) and the
   * markup is byte-for-byte what it was: title block and body as plain
   * siblings, no wrapper, no flex, no min-height.
   */
  minBodyHeight?: number;
  /** Extra fixed chrome above the shell, in px, that the viewport cap must
   *  also subtract. The preview banner in the apply flow is the only caller
   *  today. Defaults to 0 so every existing call site is unchanged. */
  extraChrome?: number;
  /**
   * OPT-IN. Names for each step, same length and order as `total`. Supplying
   * them swaps the anonymous dots for the named segmented rail. Omit (the
   * default, and what every pre-existing caller does) and the dots render
   * exactly as before — no existing flow changes.
   */
  labels?: string[];
  /**
   * OPT-IN, only meaningful alongside `labels`. Sub-divides the CURRENT
   * segment into `total` ticks, for a step that is itself paginated (the
   * apply flow's Questions step splits on the organiser's section blocks).
   * Without this the rail is frozen while the applicant moves between pages.
   */
  subStep?: { index: number; total: number };
  /** OPT-IN. The column's max width in px. Defaults to 720, what every
   *  pre-existing caller gets. The conference wizard's first step widens it for
   *  its two-column preview + fields layout. */
  maxWidth?: number;
  children: React.ReactNode;
}) {
  const [backHover, setBackHover] = useState(false);
  const pinned = typeof minBodyHeight === 'number';
  return (
    <div
      className="w-full flex flex-col items-center"
      style={{ maxWidth, margin: '0 auto', padding: '8px 4px 32px' }}
    >
      {labels && labels.length === total ? (
        <StepRail step={step} total={total} labels={labels} subStep={subStep} />
      ) : (
      /* Progress dots */
      <div className="flex items-center gap-2" style={{ marginBottom: 28 }} aria-label={`Step ${step} of ${total}`}>
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          const active = n === step;
          const done = n < step;
          return (
            <span
              key={n}
              aria-hidden
              style={{
                width: active ? 26 : 8,
                height: 8,
                borderRadius: 999,
                background: active
                  ? `linear-gradient(135deg, ${NEU.gold}, ${NEU.deepGold})`
                  : done
                    ? NEU.forest
                    : 'color-mix(in srgb, var(--gv-main) 16%, transparent)',
                boxShadow: active ? `0 2px 6px color-mix(in srgb, ${NEU.deepGold} 33%, transparent)` : undefined,
                transition: `width 320ms ${EASE}, background 320ms ${EASE}, box-shadow 320ms ${EASE}`,
              }}
            />
          );
        })}
      </div>
      )}

      {/* Back arrow + title block. When `minBodyHeight` is set this and the
          body share one min-height flex column, so a caller footer with
          `margin-top: auto` lands at the same y on every step. */}
      <PinWrap pinned={pinned} minHeight={minBodyHeight} extraChrome={extraChrome}>
      <div className="w-full relative" style={{ marginBottom: 26 }}>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            onMouseEnter={() => setBackHover(true)}
            onMouseLeave={() => setBackHover(false)}
            className="absolute flex items-center justify-center focus:outline-none"
            style={{
              left: 0,
              top: 2,
              // 44 is the thumb minimum. The title block already reserves
              // '0 48px' for this button, so nothing moves.
              width: 44,
              height: 44,
              borderRadius: 999,
              border: 'none',
              backgroundColor: NEU.surface,
              color: backHover ? NEU.forest : NEU.muted,
              boxShadow: backHover ? NEU.outSmHover : NEU.outSm,
              transform: backHover ? 'translateY(-1px)' : 'translateY(0)',
              transition: `background-color 220ms ${EASE}, color 220ms ${EASE}, box-shadow 220ms ${EASE}, transform 220ms ${EASE}`,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={17} strokeWidth={2.4} />
          </button>
        )}
        <div style={{ padding: onBack ? '0 48px' : 0, textAlign: 'center' }}>
          <h1
            style={{
              fontFamily: OUTFIT,
              fontWeight: 900,
              fontSize: 'clamp(24px, 4.5vw, 34px)',
              lineHeight: 1.12,
              color: NEU.ink,
              letterSpacing: '-0.01em',
            }}
          >
            {title}
          </h1>
          {sub && (
            <p
              style={{
                fontFamily: OUTFIT,
                fontSize: 14,
                fontWeight: 500,
                color: NEU.muted,
                marginTop: 8,
                lineHeight: 1.55,
                whiteSpace: 'pre-wrap',
              }}
            >
              {sub}
            </p>
          )}
        </div>
      </div>

      <div className={pinned ? 'w-full flex flex-col flex-1' : 'w-full'}>{children}</div>
      </PinWrap>
    </div>
  );
}

/**
 * Wraps the title block + body in one min-height flex column when
 * `minBodyHeight` was supplied, and renders them as bare siblings (a fragment,
 * so ZERO extra DOM) when it was not. Existing callers therefore keep exactly
 * the markup they had.
 */
function PinWrap({
  pinned, minHeight, extraChrome = 0, children,
}: {
  pinned: boolean;
  minHeight?: number;
  extraChrome?: number;
  children: React.ReactNode;
}) {
  if (!pinned) return <>{children}</>;
  return (
    <div
      className="w-full flex flex-col"
      // Capped at the viewport so a short screen never gains a scrollbar that
      // the natural content did not already need.
      style={{ minHeight: `min(${minHeight}px, calc(100dvh - ${200 + extraChrome}px))` }}
    >
      {children}
    </div>
  );
}

// ── StepRail, the NAMED segmented progress rail ────────────────────────────
// Opt-in via WizardShell's `labels` prop. Anonymous dots tell an applicant
// nothing: they cannot see which stage they are in, what is left, or that a
// stage is itself paginated. The rail names the current stage, ticks off the
// finished ones, and sub-divides the active segment when the caller passes
// `subStep`.
function StepRail({
  step, total, labels, subStep,
}: {
  step: number;
  total: number;
  labels: string[];
  subStep?: { index: number; total: number };
}) {
  const current = labels[step - 1] ?? '';
  return (
    <div
      className="w-full"
      style={{ marginBottom: 26 }}
      role="group"
      aria-label={`Step ${step} of ${total}: ${current}${subStep ? `, part ${subStep.index + 1} of ${subStep.total}` : ''}`}
    >
      <div className="flex items-center gap-1.5" aria-hidden>
        {labels.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const active = n === step;
          const ticks = active && subStep && subStep.total > 1 ? subStep.total : 1;
          return (
            <div
              key={label + i}
              className="flex items-center gap-[3px]"
              style={{ flex: active ? 1.6 : 1, minWidth: 0 }}
            >
              {Array.from({ length: ticks }, (_, t) => {
                const tickDone = done || (active && subStep ? t < subStep.index : false);
                const tickActive = active && (subStep ? t === subStep.index : true);
                return (
                  <span
                    key={t}
                    style={{
                      flex: 1,
                      height: 6,
                      borderRadius: 999,
                      background: tickActive
                        ? `linear-gradient(90deg, ${NEU.gold}, ${NEU.deepGold})`
                        : tickDone
                          ? NEU.forest
                          : 'color-mix(in srgb, var(--gv-main) 14%, transparent)',
                      boxShadow: tickActive ? `0 2px 6px color-mix(in srgb, ${NEU.deepGold} 33%, transparent)` : NEU.inSm,
                      transition: `background 320ms ${EASE}, box-shadow 320ms ${EASE}`,
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Desktop: every stage name, the current one lit. Narrow: just the
          current stage plus its position, because six labels do not fit in
          319px and a truncated rail is worse than a clear sentence. */}
      <div className="hidden sm:flex items-center gap-1.5" style={{ marginTop: 8 }} aria-hidden>
        {labels.map((label, i) => {
          const n = i + 1;
          const active = n === step;
          const done = n < step;
          return (
            <span
              key={label + i}
              className="truncate"
              style={{
                flex: active ? 1.6 : 1,
                minWidth: 0,
                fontFamily: OUTFIT,
                fontWeight: 800,
                fontSize: 10.5,
                letterSpacing: '0.13em',
                textTransform: 'uppercase',
                // NEU.muted is a 2.71:1 wash — future steps are decorative
                // here, but anything the applicant must READ uses inkSoft.
                color: active ? NEU.forest : done ? NEU.inkSoft : 'color-mix(in srgb, var(--gv-main) 34%, transparent)',
                transition: `color 320ms ${EASE}`,
              }}
            >
              {label}
            </span>
          );
        })}
      </div>
      <p
        className="sm:hidden"
        style={{
          marginTop: 8, fontFamily: OUTFIT, fontWeight: 800, fontSize: 11,
          letterSpacing: '0.12em', textTransform: 'uppercase', color: NEU.forest,
          textAlign: 'center', fontVariantNumeric: 'tabular-nums',
        }}
      >
        {current} · {step} of {total}
        {subStep && subStep.total > 1 ? ` · part ${subStep.index + 1}/${subStep.total}` : ''}
      </p>
    </div>
  );
}

// ── Selection card internals (shared by TwoTabPick + CardSelect) ───────────

function GoldCheck({ visible }: { visible: boolean }) {
  return (
    <span
      aria-hidden
      className="absolute flex items-center justify-center"
      style={{
        top: 10,
        right: 10,
        // Over the card's picture: the picture's CSS filter makes it its own
        // stacking layer, which painted it over this check (12 Oct 2026).
        zIndex: 2,
        width: 24,
        height: 24,
        borderRadius: 999,
        background: `linear-gradient(135deg, ${NEU.gold}, ${NEU.deepGold})`,
        boxShadow: `0 2px 7px color-mix(in srgb, ${NEU.deepGold} 40%, transparent)`,
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1)' : 'scale(0.25)',
        filter: visible ? 'blur(0px)' : 'blur(4px)',
        transition: `opacity 260ms ${EASE}, transform 260ms ${EASE}, filter 260ms ${EASE}`,
        pointerEvents: 'none',
      }}
    >
      <Check size={14} strokeWidth={3.2} style={{ color: NEU.forest }} />
    </span>
  );
}

// Floating card look: a soft forest-tinted drop shadow lifts every option off
// the ivory page; hover grows the card and deepens the shadow so it reads as
// picked-up. Selected stays clearly distinct (forest border + gold check
// overlay). Motion rides the house cubic-bezier easing.
const CARD_FLOAT = 'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(27,56,40,0.07), 6px 9px 22px color-mix(in srgb, var(--gv-main) 15%, transparent), 0 1px 2px color-mix(in srgb, var(--gv-main) 6%, transparent)';
// Hovered: a larger, softer drop shadow that also blooms a gold-tinted glow, so
// the lifted card glints warm against the ivory page.
const CARD_LIFT_GLASS =
  'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(27,56,40,0.07), 12px 20px 46px color-mix(in srgb, var(--gv-main) 22%, transparent), 0 12px 44px color-mix(in srgb, var(--gv-accent) 24%, transparent)';

function cardBaseStyle(selected: boolean, hovered: boolean, pressed = false): React.CSSProperties {
  return {
    position: 'relative',
    // On hover the card turns glassy — a soft light border reads as a frosted
    // rim; selected keeps its forest border for a legible active state.
    border: hovered
      ? '2px solid rgba(255,255,255,0.8)'
      : selected
        ? `2px solid ${NEU.forest}`
        : '2px solid color-mix(in srgb, var(--gv-main) 10%, transparent)',
    borderRadius: 22,
    // Glassmorphism on hover: a whitish semi-transparent fill + backdrop blur,
    // so the card frosts over the ivory ground. Selected (unhovered) keeps the
    // solid surface; the default rests on the base tone.
    backgroundColor: hovered
      ? 'rgba(255,255,255,0.6)'
      : selected
        ? NEU.surface
        : NEU.base,
    backdropFilter: hovered ? 'blur(16px) saturate(1.2)' : undefined,
    WebkitBackdropFilter: hovered ? 'blur(16px) saturate(1.2)' : undefined,
    boxShadow: hovered ? CARD_LIFT_GLASS : selected ? NEU.out : CARD_FLOAT,
    // Scale-on-press: a pressed card depresses (from its lifted hover state, or
    // to 0.97 at rest) for tactile feedback — never below 0.95.
    transform: pressed
      ? hovered
        ? 'translateY(-6px) scale(1.0)'
        : selected
          ? 'translateY(-2px) scale(0.99)'
          : 'scale(0.97)'
      : hovered
        ? 'translateY(-6px) scale(1.05)'
        : selected
          ? 'translateY(-2px) scale(1.01)'
          : 'translateY(0) scale(1)',
    transition: `transform 200ms ${EASE}, box-shadow 320ms ${EASE}, border-color 320ms ${EASE}, background-color 320ms ${EASE}`,
    transformOrigin: 'center',
    // will-change only while actually animating, not permanently on every card.
    willChange: hovered || pressed ? 'transform' : 'auto',
    cursor: 'pointer',
    fontFamily: OUTFIT,
    textAlign: 'center',
    outline: 'none',
  };
}

// ── TwoTabPick, two LARGE side-by-side cards ──────────────────────────────

/**
 * Phone rule for the two big cards. Side by side, a 375px screen leaves each
 * card ~144px, and the 25px label is a flex item with `min-width: auto`, so
 * "Independent" measured ~158px and the card's `overflow: hidden` simply cut
 * it: the first question of the apply flow read "ndependen". Below 560px the
 * pair stacks, and the picture and the card's floor shrink so both options
 * still fit on one phone screen. From 560px up nothing changes — the template
 * is the same `repeat(2, minmax(0, 1fr))` and every inline style stands.
 */
const TWO_TAB_CSS = `
.gv-twotab{display:grid;gap:24px;padding:4px;grid-template-columns:repeat(var(--gv-twotab-n,2),minmax(0,1fr))}
.gv-twotab[data-n="3"]{gap:18px}
@media (max-width:559px){
  .gv-twotab{grid-template-columns:1fr;gap:14px}
  .gv-twotab>*{min-height:0!important}
  .gv-twotab .gv-twotab-art{height:150px!important;margin-bottom:18px!important}
  .gv-twotab .gv-twotab-glyph{font-size:64px!important;height:84px!important;margin-bottom:14px!important}
  .gv-twotab[data-compact="true"] .gv-twotab-glyph{font-size:44px!important;height:52px!important;margin-bottom:10px!important}
}
`;

export function TwoTabPick({
  options,
  value,
  onChange,
  compact = false,
}: {
  /** Two options side by side; a third (e.g. "Both") makes three columns. */
  options: WizardOption[];
  value: string | null;
  onChange: (key: string) => void;
  /** As tall as the content, with less padding (prompt 136: the apply page's "Paying for Your Delegation?"). */
  compact?: boolean;
}) {
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pressKey, setPressKey] = useState<string | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const hintBase = useId();
  // A disabled option's explanation, pinned open by a tap (touch has no hover).
  const [tapKey, setTapKey] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);

  // Arrow keys move between the options that can be chosen; a disabled one is
  // still reachable with Tab, so its explanation can be read.
  function step(idx: number, dir: 1 | -1) {
    for (let n = 1; n <= options.length; n++) {
      const j = (idx + dir * n + options.length * n) % options.length;
      if (!options[j].disabled) return j;
    }
    return idx;
  }

  function onKeyDown(e: React.KeyboardEvent, idx: number) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      refs.current[step(idx, 1)]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      refs.current[step(idx, -1)]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== e.currentTarget) return; // a link inside a hint
      e.preventDefault();
      if (options[idx].disabled) setTapKey(k => (k === options[idx].key ? null : options[idx].key));
      else onChange(options[idx].key);
    } else if (e.key === 'Escape' && tapKey) {
      setTapKey(null);
    }
  }

  return (
    <div role="radiogroup" className="gv-twotab" data-n={options.length} data-compact={compact ? 'true' : undefined} style={{ ['--gv-twotab-n' as string]: options.length } as React.CSSProperties}>
      <style>{TWO_TAB_CSS}</style>
      {options.map((opt, idx) => {
        if (opt.disabled) {
          const hintId = `${hintBase}-${opt.key}`;
          const open = hoverKey === opt.key || focusKey === opt.key || tapKey === opt.key;
          return (
            <div
              key={opt.key}
              ref={(el) => { refs.current[idx] = el as unknown as HTMLButtonElement; }}
              role="radio"
              aria-checked={false}
              aria-disabled="true"
              aria-describedby={opt.disabledHint ? hintId : undefined}
              tabIndex={0}
              onKeyDown={(e) => onKeyDown(e, idx)}
              onMouseEnter={() => setHoverKey(opt.key)}
              onMouseLeave={() => setHoverKey(null)}
              onFocus={() => setFocusKey(opt.key)}
              onBlur={(e) => {
                const next = e.relatedTarget as Node | null;
                if (next && e.currentTarget.contains(next)) return;
                setFocusKey(null);
              }}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('a')) return;
                setTapKey(k => (k === opt.key ? null : opt.key));
              }}
              className="flex flex-col items-center justify-start focus-visible:ring-2"
              style={{
                ...cardBaseStyle(false, false),
                cursor: 'not-allowed',
                backgroundColor: NEU.base,
                boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gv-main) 8%, transparent)',
                border: '2px dashed color-mix(in srgb, var(--gv-main) 16%, transparent)',
                minHeight: 400,
                padding: opt.image ? '0 0 34px' : '56px 26px 44px',
                overflow: 'hidden',
              }}
            >
              <span
                aria-hidden
                className="absolute flex items-center justify-center"
                style={{
                  top: 10, right: 10, width: 26, height: 26, borderRadius: 999, zIndex: 2,
                  background: 'rgba(255,255,255,0.85)',
                  boxShadow: '0 2px 7px color-mix(in srgb, var(--gv-main) 18%, transparent)',
                }}
              >
                <Lock size={13} strokeWidth={2.6} style={{ color: NEU.inkSoft }} />
              </span>

              {opt.image ? (
                <span
                  className="gv-twotab-art"
                  style={{ position: 'relative', display: 'block', width: '100%', height: 248, marginBottom: 26 }}
                >
                  <span
                    aria-hidden
                    style={{
                      position: 'absolute', inset: 0,
                      backgroundImage: `url(${opt.image})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      filter: 'grayscale(1)',
                      opacity: 0.45,
                    }}
                  />
                  {opt.disabledHint && (
                    <span
                      id={hintId}
                      className="flex items-center justify-center"
                      style={{
                        position: 'absolute', inset: 0, padding: '18px 20px',
                        background: 'rgba(255,255,255,0.72)',
                        backdropFilter: 'blur(10px)',
                        WebkitBackdropFilter: 'blur(10px)',
                        opacity: open ? 1 : 0,
                        transition: `opacity 200ms ${EASE}`,
                        pointerEvents: open ? 'auto' : 'none',
                        cursor: 'default',
                        fontFamily: OUTFIT,
                        fontSize: 15,
                        fontWeight: 500,
                        lineHeight: 1.5,
                        color: NEU.ink,
                        textAlign: 'center',
                      }}
                    >
                      <span>{opt.disabledHint}</span>
                    </span>
                  )}
                </span>
              ) : null}

              <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 25, color: NEU.inkSoft, opacity: 0.7, padding: '0 14px', maxWidth: '100%', overflowWrap: 'anywhere' }}>
                {opt.label}
              </span>
              {opt.sub && (
                <span style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 500, color: NEU.inkSoft, opacity: 0.7, marginTop: 9, padding: '0 20px', lineHeight: 1.5 }}>
                  {opt.sub}
                </span>
              )}
              {!opt.image && opt.disabledHint && (
                <span id={hintId} style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 500, color: NEU.ink, marginTop: 14, padding: '0 20px', lineHeight: 1.5, opacity: open ? 1 : 0, transition: `opacity 200ms ${EASE}` }}>
                  {opt.disabledHint}
                </span>
              )}
            </div>
          );
        }
        const selected = value === opt.key;
        const hovered = hoverKey === opt.key;
        const pressed = pressKey === opt.key;
        return (
          <button
            key={opt.key}
            ref={(el) => { refs.current[idx] = el; }}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.key)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            onMouseEnter={() => setHoverKey(opt.key)}
            onMouseLeave={() => { setHoverKey(null); setPressKey(null); }}
            onPointerDown={() => setPressKey(opt.key)}
            onPointerUp={() => setPressKey(null)}
            className="flex flex-col items-center justify-start focus-visible:ring-2"
            style={{
              ...cardBaseStyle(selected, hovered, pressed),
              minHeight: compact ? 0 : 400,
              padding: opt.image ? '0 0 34px' : compact ? '26px 20px 24px' : '56px 26px 44px',
              overflow: 'hidden',
            }}
          >
            <GoldCheck visible={selected} />

            {opt.image ? (
              <span
                aria-hidden
                className="gv-twotab-art"
                style={{
                  display: 'block',
                  width: '100%',
                  height: 248,
                  marginBottom: 26,
                  backgroundImage: `url(${opt.image})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  filter: selected ? 'saturate(1.05)' : 'saturate(0.82)',
                  opacity: selected ? 1 : 0.9,
                  transition: `filter 300ms ${EASE}, opacity 300ms ${EASE}`,
                }}
              />
            ) : opt.icon ? (
              <span
                aria-hidden
                className="gv-twotab-glyph flex items-center justify-center"
                style={compact ? { fontSize: 48, height: 56, marginBottom: 12 } : { fontSize: 100, height: 124, marginBottom: 24 }}
              >
                {opt.icon}
              </span>
            ) : null}

            <span
              style={{
                fontFamily: OUTFIT,
                fontWeight: 800,
                fontSize: 25,
                color: selected ? NEU.forest : NEU.ink,
                padding: '0 14px',
                // A flex item's automatic minimum size is its content, so a
                // label longer than the card used to be clipped by the card's
                // `overflow: hidden` rather than wrapping. Belt to the phone
                // stacking rule's braces.
                maxWidth: '100%',
                overflowWrap: 'anywhere',
              }}
            >
              {opt.label}
            </span>
            {opt.sub && (
              <span
                style={{
                  fontFamily: OUTFIT,
                  fontSize: 15,
                  fontWeight: 500,
                  color: NEU.muted,
                  marginTop: 9,
                  padding: '0 20px',
                  lineHeight: 1.5,
                }}
              >
                {opt.sub}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── CardSelect, grid of select cards ──────────────────────────────────────

/**
 * Phone rule for the card grid, the same move TwoTabPick already makes.
 *
 * `columns` was written for the 720px wizard shell and was then applied
 * verbatim at 375px: `columns={4}` gave four ~62px cards, and every label was
 * an ellipsis after three characters ("50-…", "100…"). The organiser could not
 * read the option they were choosing — the creation wizard's step 6 was the
 * worst of it, but every `columns >= 3` step had the same shape.
 *
 * Below 560px a grid of three or more columns therefore drops to TWO, and the
 * label and sub wrap instead of truncating. Nothing above 560px changes: the
 * template is still `repeat(columns, minmax(0, 1fr))` and every inline style
 * stands, so the desktop wizard is byte-for-byte what it was.
 *
 * It is done with custom properties rather than an inline `gridTemplateColumns`
 * because an inline style beats a media query; the property is inline, the
 * template that reads it is not.
 *
 * A caller that passes `minColumnWidth` opts out: its grid is already
 * `auto-fit`, which reflows on its own.
 */
const CARD_SELECT_CSS = `
.gv-cardsel{grid-template-columns:repeat(var(--gv-cols,3),minmax(0,1fr))}
@media (max-width:559px){
  .gv-cardsel{grid-template-columns:repeat(var(--gv-cols-phone,2),minmax(0,1fr))}
  .gv-cardsel .gv-cardsel-line{white-space:normal;overflow:visible;text-overflow:clip;text-wrap:balance;line-height:1.25}
  .gv-cardsel .gv-cardsel-sub{text-wrap:pretty;line-height:1.35}
}
`;

export function CardSelect({
  options,
  value,
  onChange,
  multiple = false,
  searchable = false,
  columns = 3,
  size = 'default',
  wrapText = false,
  minColumnWidth,
}: {
  /** Every option must carry an icon or image, never text-only. */
  options: WizardOption[];
  /** Single mode: selected key (or null). Multiple mode: array of selected keys. */
  value: string | string[] | null;
  /** Fires with the clicked key; in multiple mode the caller toggles membership. */
  onChange: (key: string) => void;
  multiple?: boolean;
  searchable?: boolean;
  columns?: number;
  /**
   * Card scale. `'default'` is the compact list tile (countries, venues).
   * `'lg'` renders big, generous cards with an oversized icon/image — for
   * short pick-one/pick-few choices that should feel as bold as step 1's
   * TwoTabPick (e.g. the experience-level question).
   */
  size?: 'default' | 'lg';
  /**
   * OPT-IN. Let the label and sub wrap onto as many lines as they need instead
   * of truncating to one.
   *
   * Truncation is right for a list tile whose text is a country or a head-count
   * range, and wrong for a card whose label is two or three words and whose sub
   * is a short sentence — those simply disappeared mid-word. Off by default, so
   * every pre-existing caller keeps the single-line tile exactly as it was.
   */
  wrapText?: boolean;
  /**
   * OPT-IN. Minimum column width in px. With it the grid becomes
   * `auto-fit`/`minmax`, so the card count per row DROPS on a narrow screen
   * instead of squeezing `columns` cards into 375px. On a wide screen the row
   * fills to whatever the 720px shell fits, so pick a floor that lands on the
   * column count you want there. Omit it (the default) and the grid is the
   * fixed `repeat(columns, 1fr)` every existing caller already has.
   */
  minColumnWidth?: number;
}) {
  const big = size === 'lg';
  const [query, setQuery] = useState('');
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [pressKey, setPressKey] = useState<string | null>(null);
  const [searchFocus, setSearchFocus] = useState(false);

  const selectedKeys = useMemo(
    () => new Set(Array.isArray(value) ? value : value ? [value] : []),
    [value],
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.sub ?? '').toLowerCase().includes(q),
    );
  }, [options, query, searchable]);

  return (
    <div>
      {searchable && (
        <div className="relative" style={{ marginBottom: 14 }}>
          <span
            className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: NEU.muted }}
          >
            <Search size={16} strokeWidth={2.4} />
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearchFocus(true)}
            onBlur={() => setSearchFocus(false)}
            placeholder="Search…"
            style={{
              width: '100%',
              padding: '12px 16px 12px 42px',
              borderRadius: 14,
              border: searchFocus ? `1.5px solid ${NEU.forest}` : '1.5px solid transparent',
              backgroundColor: NEU.base,
              boxShadow: NEU.inSm,
              fontFamily: OUTFIT,
              fontSize: 14,
              color: NEU.ink,
              outline: 'none',
              transition: `border-color 180ms ${EASE}`,
            }}
          />
        </div>
      )}

      {multiple && selectedKeys.size > 0 && (
        <p
          style={{
            fontFamily: OUTFIT,
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.1em',
            color: NEU.deepGold,
            marginBottom: 10,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {selectedKeys.size} SELECTED
        </p>
      )}

      <style>{CARD_SELECT_CSS}</style>
      <div
        role={multiple ? 'group' : 'radiogroup'}
        className={`gv-cardsel ${big ? 'grid gap-5' : 'grid gap-4'}`}
        style={{
          // An inline template beats the phone media query, so it is only set
          // for the opt-in auto-fit grid, which is responsive by itself.
          ...(minColumnWidth
            // min(100%, …) so a card can still shrink below the floor on a
            // phone narrower than the floor itself, rather than overflowing.
            ? { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minColumnWidth}px), 1fr))` }
            : {
                '--gv-cols': columns,
                '--gv-cols-phone': Math.min(columns, 2),
              } as React.CSSProperties),
          maxHeight: searchable ? 360 : undefined,
          overflowY: searchable ? 'auto' : undefined,
          padding: '6px',
        }}
      >
        {shown.map((opt) => {
          const selected = selectedKeys.has(opt.key);
          const hovered = hoverKey === opt.key;
          const pressed = pressKey === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role={multiple ? 'checkbox' : 'radio'}
              aria-checked={selected}
              onClick={() => onChange(opt.key)}
              onMouseEnter={() => setHoverKey(opt.key)}
              onMouseLeave={() => { setHoverKey(null); setPressKey(null); }}
              onPointerDown={() => setPressKey(opt.key)}
              onPointerUp={() => setPressKey(null)}
              className="flex flex-col items-center justify-center"
              style={{
                ...cardBaseStyle(selected, hovered, pressed),
                minHeight: big ? 218 : 156,
                padding: opt.image
                  ? big ? '0 0 26px' : '0 0 18px'
                  : big ? '44px 20px 34px' : '28px 14px 22px',
                overflow: 'hidden',
              }}
            >
              <GoldCheck visible={selected} />
              {opt.image ? (
                <span
                  aria-hidden
                  style={{
                    display: 'block',
                    width: '100%',
                    height: big ? 150 : 110,
                    marginBottom: big ? 22 : 15,
                    backgroundImage: `url(${opt.image})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: selected ? 'saturate(1.05)' : 'saturate(0.82)',
                    transition: `filter 300ms ${EASE}`,
                  }}
                />
              ) : (
                <span
                  aria-hidden
                  className="flex items-center justify-center"
                  style={{
                    fontSize: big ? 76 : 46,
                    height: big ? 96 : 58,
                    marginBottom: big ? 20 : 13,
                  }}
                >
                  {opt.icon}
                </span>
              )}
              <span
                className={`gv-cardsel-line ${wrapText ? 'w-full' : 'truncate w-full'}`}
                style={{
                  fontFamily: OUTFIT,
                  fontWeight: big ? 800 : 700,
                  fontSize: big ? 20 : 14.5,
                  color: selected ? NEU.forest : NEU.ink,
                  padding: '0 10px',
                  // `balance` so a two-word label breaks into two even lines
                  // rather than one full line and an orphan.
                  textWrap: wrapText ? 'balance' : undefined,
                  lineHeight: wrapText ? 1.2 : undefined,
                }}
              >
                {opt.label}
              </span>
              {opt.sub && (
                <span
                  className={`gv-cardsel-line gv-cardsel-sub ${wrapText ? 'w-full' : 'truncate w-full'}`}
                  style={{
                    fontFamily: OUTFIT,
                    fontSize: big ? 14.5 : 12,
                    fontWeight: 500,
                    // NEU.muted is a 2.71:1 wash. A wrapped sub is a sentence
                    // the reader is meant to read, so it takes the readable ink.
                    color: wrapText ? NEU.inkSoft : NEU.muted,
                    marginTop: big ? 7 : 4,
                    padding: '0 10px',
                    fontVariantNumeric: 'tabular-nums',
                    textWrap: wrapText ? 'pretty' : undefined,
                    lineHeight: wrapText ? 1.4 : undefined,
                  }}
                >
                  {opt.sub}
                </span>
              )}
            </button>
          );
        })}
        {shown.length === 0 && (
          <p
            style={{
              gridColumn: '1 / -1',
              fontFamily: OUTFIT,
              fontSize: 13,
              color: NEU.muted,
              textAlign: 'center',
              padding: '22px 0',
            }}
          >
            No matches.
          </p>
        )}
      </div>
    </div>
  );
}
