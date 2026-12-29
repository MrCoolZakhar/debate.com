'use client';

// The frame of the apply flow (Peter, 29 Dec 2026, drawing "A, White cards"): named steps, one big
// title, white cards on #E9E1D1. Same props as components/wizard.tsx, whose look the ambassador form keeps.

import { useEffect, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { themeCssVars } from '@/lib/theme';

const FONT = 'var(--font-brand), sans-serif';

/** The soft brown shadow of every white card here. */
export const CARD_SHADOW = '0 1px 2px rgba(60,44,20,0.10), 0 14px 30px -14px rgba(60,44,20,0.30)';

/** The conference's own colours on the site's new page and card colours (Peter, 29 Dec 2026). */
export function applySurface(theme: Parameters<typeof themeCssVars>[0]): React.CSSProperties {
  return {
    ...themeCssVars(theme),
    '--gv-bg': '#E9E1D1',
    '--gv-surface': '#FFFFFF',
    '--gv-border': '#D9CDB6',
    '--gv-muted': '#75654F',
  } as React.CSSProperties;
}

/** The main button in the conference's own colour. */
export const CONF_BUTTON: React.CSSProperties = {
  background: 'var(--gv-main)',
  color: 'var(--gv-on-main)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4), 0 14px 28px -14px rgba(60,44,20,0.55)',
};

export function WizardShell({
  step, total, title, sub, onBack, labels, subStep, minBodyHeight = 0, extraChrome = 0, children,
}: {
  step: number;
  total: number;
  title: string;
  sub?: string;
  onBack?: () => void;
  labels: string[];
  /** The page of a step that has several (the questions). */
  subStep?: { index: number; total: number };
  minBodyHeight?: number;
  /** Fixed height above the shell (the preview strip). */
  extraChrome?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full flex-col items-center pb-8" style={{ fontFamily: FONT }}>
      <StepRail step={step} total={total} labels={labels} subStep={subStep} />
      {/* One column with a floor, so Continue does not jump between short steps. */}
      <div
        className="flex w-full flex-col"
        style={{ minHeight: `min(${minBodyHeight}px, calc(100dvh - ${200 + extraChrome}px))` }}
      >
        <div className="relative mb-6 w-full sm:mb-7">
          {onBack && (
            <CrispButton
              tone="line"
              onClick={onBack}
              ariaLabel="Go back"
              className="absolute left-0 top-0"
              style={{ position: 'absolute', width: 44, padding: 0 }}
            >
              <ArrowLeft size={19} strokeWidth={2.4} aria-hidden />
            </CrispButton>
          )}
          <div className={`text-center ${onBack ? 'px-[54px]' : ''}`}>
            <h1
              className="[overflow-wrap:anywhere]"
              style={{
                fontWeight: 800, fontSize: 'clamp(27px, 4.6vw, 44px)', lineHeight: 1.08,
                letterSpacing: '-0.035em', color: 'var(--gv-on-bg)', textWrap: 'balance', paddingTop: 4,
              }}
            >
              {title}
            </h1>
            {sub && (
              <p
                className="mx-auto mt-2.5 whitespace-pre-wrap [overflow-wrap:anywhere]"
                style={{ fontSize: 16, lineHeight: 1.5, color: '#55483C', maxWidth: 620, textWrap: 'pretty' }}
              >
                {sub}
              </p>
            )}
          </div>
        </div>
        <div className="flex w-full flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}

function StepRail({
  step, total, labels, subStep,
}: {
  step: number;
  total: number;
  labels: string[];
  subStep?: { index: number; total: number };
}) {
  const parts = subStep && subStep.total > 1 ? subStep : undefined;
  const current = labels[step - 1] ?? '';
  return (
    <div
      className="mb-6 w-full sm:mb-9"
      role="group"
      aria-label={`Step ${step} of ${total}: ${current}${parts ? `, part ${parts.index + 1} of ${parts.total}` : ''}`}
    >
      <div className="flex gap-1.5" aria-hidden>
        {labels.map((label, i) => {
          const n = i + 1;
          const active = n === step;
          const ticks = active && parts ? parts.total : 1;
          return (
            <div key={label + i} className="min-w-0 flex-1">
              <div className="flex gap-[3px]">
                {Array.from({ length: ticks }, (_, t) => {
                  const done = n < step || (active && !!parts && t < parts.index);
                  const on = active && (!parts || t === parts.index);
                  return (
                    <span
                      key={t}
                      className="h-2 flex-1 rounded-lg transition-colors duration-300"
                      style={{ background: on ? 'var(--gv-accent)' : done ? 'var(--gv-main)' : '#D3C6AC' }}
                    />
                  );
                })}
              </div>
              <span
                className="mt-2 hidden leading-[1.25] sm:block"
                style={{ fontSize: labels.length > 5 ? 14.5 : 16, fontWeight: active ? 800 : 600, color: active ? 'var(--gv-on-bg)' : '#55483C' }}
              >
                {label}
                {active && parts ? ` ${parts.index + 1} of ${parts.total}` : ''}
              </span>
            </div>
          );
        })}
      </div>
      {parts && (
        <p className="mt-2 text-center text-[14px] font-bold sm:hidden" style={{ color: 'var(--gv-on-bg)' }} aria-hidden>
          {current} {parts.index + 1} of {parts.total}
        </p>
      )}
    </div>
  );
}

export interface PickOption {
  key: string;
  label: string;
  /** A picture on top of the card. */
  image?: string;
  imagePosition?: string;
  icon?: React.ReactNode;
  sub?: string;
  /** What a screen reader hears after the label, when nothing is drawn. */
  hint?: string;
}

/** Big white cards side by side, one choice. */
export function TwoTabPick({
  options, value, onChange,
}: {
  options: PickOption[];
  value: string | null;
  onChange: (key: string) => void;
}) {
  const withPictures = options.some((o) => o.image);
  return (
    <div
      className={withPictures ? 'grid gap-3 sm:gap-[18px]' : 'grid gap-3 sm:auto-cols-fr sm:grid-flow-col'}
      style={withPictures ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className="relative flex flex-col overflow-hidden rounded-[20px] border-0 p-0 text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.985] focus:outline-none focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[var(--gv-main)] motion-reduce:transform-none"
            style={{
              cursor: 'pointer', background: '#FFFFFF', fontFamily: FONT, color: 'var(--gv-on-surface)',
              boxShadow: on ? `0 0 0 3px var(--gv-accent), ${CARD_SHADOW}` : CARD_SHADOW,
            }}
          >
            {o.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={o.image}
                alt=""
                fetchPriority="high"
                className="block h-[124px] w-full object-cover sm:h-[250px]"
                style={{ objectPosition: o.imagePosition ?? '50% 50%', background: '#D9CDB6' }}
              />
            )}
            <span className={`flex w-full flex-1 items-center justify-between gap-2 ${o.image ? 'min-h-[66px] px-4 py-3 sm:min-h-[72px] sm:px-6' : 'px-5 py-5'}`}>
              <span className="min-w-0">
                {o.icon && <span className="mb-2.5 block" aria-hidden>{o.icon}</span>}
                <span
                  className={`block ${o.image ? 'text-[18px] sm:text-[25px]' : 'text-[19px]'}`}
                  style={{ fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.12 }}
                >
                  {o.label}
                </span>
                {o.sub && <span className="mt-1.5 block text-[15px] leading-[1.4]" style={{ color: '#55483C' }}>{o.sub}</span>}
                {o.hint && <span className="sr-only">{o.hint}</span>}
              </span>
              <span
                aria-hidden
                className={`grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full transition-opacity duration-200 sm:h-8 sm:w-8 ${o.image ? '' : 'self-start'}`}
                style={{ background: 'var(--gv-main)', color: 'var(--gv-on-main)', opacity: on ? 1 : 0 }}
              >
                <Check size={17} strokeWidth={3} />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Slides its content open and shut. Once open it no longer clips, so a list can hang out of it. */
export function DropDown({ open, children }: { open: boolean; children: React.ReactNode }) {
  // 'shut' draws nothing, 'moving' clips while the height changes, 'open' clips nothing.
  const [state, setState] = useState<'shut' | 'moving' | 'open'>(open ? 'open' : 'shut');
  const [tall, setTall] = useState(open);
  useEffect(() => {
    // Two frames: the starting height has to be painted before it can change.
    let b = 0;
    const a = requestAnimationFrame(() => {
      setState((s) => (s === (open ? 'open' : 'shut') ? s : 'moving'));
      b = requestAnimationFrame(() => setTall(open));
    });
    const t = setTimeout(() => setState(open ? 'open' : 'shut'), 420);
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); clearTimeout(t); };
  }, [open]);
  if (state === 'shut' && !open) return null;
  return (
    <div
      className="grid transition-[grid-template-rows,opacity] duration-[360ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
      style={{ gridTemplateRows: tall ? '1fr' : '0fr', opacity: tall ? 1 : 0 }}
      inert={!open}
    >
      <div className="min-h-0 min-w-0" style={{ overflow: state === 'open' && open ? 'visible' : 'hidden' }}>{children}</div>
    </div>
  );
}

/** The one button that moves the application on; a quiet white one when the step can be skipped. */
export function WizardFooter({
  onNext, nextLabel, primary, disabled = false,
}: {
  onNext: () => void;
  nextLabel: string;
  primary: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="mt-auto pt-7">
      <CrispButton
        tone={primary ? 'forest' : 'line'}
        large
        onClick={onNext}
        disabled={disabled}
        className={`w-full ${primary ? 'hover:brightness-110' : ''}`}
        style={{ ...(primary ? CONF_BUTTON : null), height: 58, fontSize: 18 }}
      >
        {nextLabel}
      </CrispButton>
    </div>
  );
}

/** A white card. */
export function ApplyCard({ children, className = '', style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`rounded-[20px] ${className}`} style={{ background: 'var(--gv-surface)', boxShadow: CARD_SHADOW, fontFamily: FONT, ...style }}>
      {children}
    </div>
  );
}

/** The dashed fold of the ticket, with a notch at each edge. */
export function TicketFold() {
  const notch = 'absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full';
  return (
    <div className="relative h-6" aria-hidden>
      <span className="absolute inset-x-5 top-1/2" style={{ borderTop: '2.5px dashed #D9CDB6' }} />
      <span className={`${notch} -left-3`} style={{ background: 'var(--gv-bg)', boxShadow: 'inset -2px 1px 3px rgba(60,44,20,0.16)' }} />
      <span className={`${notch} -right-3`} style={{ background: 'var(--gv-bg)', boxShadow: 'inset 2px 1px 3px rgba(60,44,20,0.16)' }} />
    </div>
  );
}

/** One part of the application read back on the ticket, with its way back to the step it came from. */
export function RecapRow({
  label, onEdit, editLabel, missing = false, children,
}: {
  label: string;
  /** Left out for what cannot be changed here (the role, a saved delegation). */
  onEdit?: () => void;
  editLabel?: string;
  missing?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative grid gap-x-7 gap-y-1 py-4 pr-16 sm:grid-cols-[minmax(0,196px)_minmax(0,1fr)]" style={{ borderTop: '1px solid #EDE5D6' }}>
      <p className="whitespace-pre-wrap text-[15px] leading-[1.4] [overflow-wrap:anywhere]" style={{ color: '#65563F' }}>{label}</p>
      <div className="min-w-0 whitespace-pre-wrap text-[17px] font-bold leading-[1.4] [overflow-wrap:anywhere]" style={{ color: missing ? '#8B2020' : 'var(--gv-on-surface)' }}>
        {children}
      </div>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={editLabel ?? `Edit ${label.toLowerCase()}`}
          className="absolute right-[-10px] top-[5px] h-11 rounded-[12px] border-0 bg-transparent px-2.5 text-[15px] font-bold underline underline-offset-4 hover:bg-[#F6F1E7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main)]"
          style={{ color: 'var(--gv-main)', cursor: 'pointer', fontFamily: FONT }}
        >
          Edit
        </button>
      )}
    </div>
  );
}
