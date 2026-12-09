'use client';

// CountStepper (prompt 68): minus, the number, plus, from 1 to max. Used wherever a grouped money row
// ("Delegate Ticket x 8") can act on part of the group: the first k of its items are sent.

import { Minus, Plus } from 'lucide-react';

const BTN: React.CSSProperties = {
  width: 32, height: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  border: 'none', borderRadius: 999, background: 'none', color: 'var(--gv-main, #1B3828)', cursor: 'pointer',
};

export default function CountStepper({ value, max, onChange, label }: {
  value: number;
  max: number;
  onChange: (n: number) => void;
  /** What is counted, for screen readers ("How many to refund"). */
  label?: string;
}) {
  const v = Math.max(1, Math.min(max, value));
  return (
    <span role="group" aria-label={label ?? 'How many'} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, flexShrink: 0 }}
      onClick={e => e.stopPropagation()}>
      <button type="button" className="focus:outline-none focus-visible:ring-2" aria-label="Fewer" disabled={v <= 1}
        style={{ ...BTN, opacity: v <= 1 ? 0.35 : 1, cursor: v <= 1 ? 'default' : 'pointer' }}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (v > 1) onChange(v - 1); }}>
        <Minus size={15} strokeWidth={2.4} aria-hidden />
      </button>
      <output aria-live="polite" style={{ minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{v}</output>
      <button type="button" className="focus:outline-none focus-visible:ring-2" aria-label="More" disabled={v >= max}
        style={{ ...BTN, opacity: v >= max ? 0.35 : 1, cursor: v >= max ? 'default' : 'pointer' }}
        onClick={e => { e.preventDefault(); e.stopPropagation(); if (v < max) onChange(v + 1); }}>
        <Plus size={15} strokeWidth={2.4} aria-hidden />
      </button>
    </span>
  );
}
