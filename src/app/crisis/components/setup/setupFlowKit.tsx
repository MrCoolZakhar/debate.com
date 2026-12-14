'use client';
// Gavelling Crisis: the small pieces every step of "Set Up Your Crisis" shares: the big heading with its one plain line,
// the soft white panel, and the "chip" that says what is still missing. Nothing here talks to the database.

import type { CSSProperties, ReactNode } from 'react';
import { CK } from '../../crisisKit';

/** The step's title (Title Case, one big line) and at most one plain sentence beneath it. */
export function StepHeading({ title, line, right }: { title: string; line?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between flex-wrap" style={{ gap: '8px 16px', margin: '2px 0 16px' }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(24px, 2.4vw, 36px)', fontWeight: 800, lineHeight: 1.1, color: CK.ink, overflowWrap: 'anywhere', textWrap: 'balance' }}>{title}</h1>
        {line && <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.45, color: CK.inkSoft, maxWidth: 640 }}>{line}</p>}
      </div>
      {right}
    </div>
  );
}

/** A white rounded panel with the crisis shadow. */
export function Panel({ children, style, className }: { children: ReactNode; style?: CSSProperties; className?: string }) {
  return (
    <section className={className} style={{ background: CK.card, borderRadius: 24, boxShadow: CK.shadow, padding: '18px 20px', minWidth: 0, ...style }}>
      {children}
    </section>
  );
}

/** A gentle "Add a bio" nudge: a soft dashed pill. A button when it can be pressed. */
export function NudgeChip({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  const style: CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 4, border: `1px dashed rgba(142,36,36,0.4)`, background: 'rgba(142,36,36,0.05)', color: CK.red,
    borderRadius: 99, padding: '2px 9px', fontSize: 11.5, fontWeight: 700, fontFamily: CK.font, cursor: onClick ? 'pointer' : 'default',
  };
  if (!onClick) return <span style={style}>{children}</span>;
  return <button type="button" onClick={onClick} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={style}>{children}</button>;
}

/** A line of small facts: "12 characters, 3 without a bio". */
export function FactLine({ children }: { children: ReactNode }) {
  return <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{children}</p>;
}
