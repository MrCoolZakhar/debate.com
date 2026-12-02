'use client';

// ── Special fees: the shared pieces (prompt 4, 30 Nov 2026) ─────────────────
// Types, target keys, styles and the small building blocks every step of the
// Special Fees pop-up uses (SpecialFeesPopup.tsx is the flow).

import { ChevronLeft, X } from 'lucide-react';

export const FONT = 'var(--font-brand), sans-serif';
export const INK = '#1C1410';
export const INK_SOFT = '#5C5140';
export const DANGER = '#8B2020';
export const LINE = '#E6DFCF';
export const FOREST = '#1B3828';

export type SpecialTarget =
  | { kind: 'application'; application_id: string; label?: string }
  | { kind: 'society'; society_id: string; label?: string }
  | { kind: 'answer'; question_id: string; answer: string; label?: string }
  // MUN level (applications.experience_level) and a committee preference (any rank), 9 Nov 2026.
  | { kind: 'level'; answer: string; label?: string }
  | { kind: 'committee'; answer: string; label?: string };

/** special_fee_answer_groups: only groups with at least one live person in the role. */
export interface AnswerGroups {
  levels: { answer: string; count: number }[];
  committees: { answer: string; name: string; full_name: string | null; count: number }[];
  answers: { question_id: string; answer: string; count: number }[];
}

export interface Reach { matched: number; already_paid: number; locked: number }
export interface Person { id: string; name: string; email: string }
export interface Society { id: string; name: string; /** This role's people in the delegation (prompt 12). */ count?: number }

/** The three ways to choose people, never mixed on a new fee. */
export type WhoKind = 'people' | 'delegations' | 'answers';
export const WHO_TITLE: Record<WhoKind, string> = { people: 'People', delegations: 'Delegations', answers: 'Application answers' };

export const kindOf = (t: SpecialTarget): WhoKind => t.kind === 'application' ? 'people'
  : t.kind === 'society' ? 'delegations' : 'answers';

export const targetKey = (t: SpecialTarget) => t.kind === 'application' ? `a:${t.application_id}`
  : t.kind === 'society' ? `s:${t.society_id}`
  : t.kind === 'level' ? `l:${t.answer}`
  : t.kind === 'committee' ? `c:${t.answer}`
  : `q:${t.question_id}:${t.answer}`;

export const stripLabel = (t: SpecialTarget): SpecialTarget => t.kind === 'application'
  ? { kind: 'application', application_id: t.application_id }
  : t.kind === 'society' ? { kind: 'society', society_id: t.society_id }
  : t.kind === 'level' ? { kind: 'level', answer: t.answer }
  : t.kind === 'committee' ? { kind: 'committee', answer: t.answer }
  : { kind: 'answer', question_id: t.question_id, answer: t.answer };

export const LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export const LEVEL_WORD: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert' };

export const countWord = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export const inputStyle: React.CSSProperties = {
  width: '100%', borderRadius: 12, padding: '10px 14px', fontSize: 16, fontFamily: FONT, color: INK,
  border: '1.5px solid #CFC5B1', background: '#FFFFFF', outline: 'none',
};
export const labelStyle: React.CSSProperties = { display: 'block', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: INK, margin: '0 0 6px' };

/** The danger outline button (Remove). */
export const dangerOutline: React.CSSProperties = { color: DANGER, boxShadow: `inset 0 0 0 1.5px ${DANGER}` };

/** Back on the left; the step counter on the same line, on the right, when there is one. */
export function BackRow({ onBack, step }: { onBack: () => void; step?: number }) {
  return (
    <div className="flex items-center justify-between gap-3" style={{ marginBottom: 14 }}>
      <button type="button" className="gv-st-link" onClick={onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
        <ChevronLeft size={16} strokeWidth={2} aria-hidden /> Back
      </button>
      {step !== undefined && (
        <span style={{ fontFamily: FONT, fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#5A5046' }}>
          Step {step} of 4
        </span>
      )}
    </div>
  );
}

/** The step's question as a heading, with one plain line under it. */
export function StepHead({ title, line }: { title: string; line: string }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <h3 className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: FONT, fontSize: 22, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.2, color: INK }}>{title}</h3>
      <p style={{ margin: '6px 0 0', fontFamily: FONT, fontSize: 14.5, lineHeight: 1.5, color: INK_SOFT }}>{line}</p>
    </div>
  );
}

export const FieldErr = ({ m }: { m?: string }) => (m ? <p role="alert" className="gv-st-err">{m}</p> : null);

/** One pickable row: the main text (and a small line), an optional count, Add / Added. */
export function PickRow({ on, onClick, main, sub, count }: {
  on: boolean; onClick: () => void; main: React.ReactNode; sub?: string; count?: number;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="flex items-center justify-between gap-3 w-full focus:outline-none"
      style={{ border: `1.5px solid ${on ? FOREST : LINE}`, borderRadius: 12, padding: '9px 12px', background: on ? 'rgba(27,56,40,0.05)' : '#FFFFFF', cursor: 'pointer', fontFamily: FONT, textAlign: 'left' }}>
      <span className="min-w-0">
        <span className="block [overflow-wrap:anywhere]" style={{ fontSize: 14, fontWeight: 700, color: INK }}>{main}</span>
        {sub ? <span className="block [overflow-wrap:anywhere]" style={{ fontSize: 12.5, color: INK_SOFT }}>{sub}</span> : null}
      </span>
      <span className="flex items-center gap-3 flex-shrink-0">
        {count !== undefined && <span style={{ fontSize: 12.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{countWord(count)}</span>}
        <span style={{ fontSize: 12.5, fontWeight: 700, color: on ? FOREST : INK_SOFT }}>{on ? 'Added' : 'Add'}</span>
      </span>
    </button>
  );
}

/** The chips of what was added, each with an X. */
export function TargetChips({ targets, label, onRemove }: {
  targets: SpecialTarget[]; label: (t: SpecialTarget) => string; onRemove: (t: SpecialTarget) => void;
}) {
  if (targets.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2" style={{ marginTop: 14 }}>
      {targets.map(t => (
        <span key={targetKey(t)} className="inline-flex items-center gap-1.5 [overflow-wrap:anywhere]"
          style={{ padding: '5px 8px 5px 12px', borderRadius: 999, background: 'rgba(27,56,40,0.07)', fontFamily: FONT, fontSize: 13, fontWeight: 600, color: INK }}>
          {label(t)}
          <button type="button" aria-label={`Remove ${label(t)}`} onClick={() => onRemove(t)} className="focus:outline-none"
            style={{ border: 'none', background: 'none', padding: 2, cursor: 'pointer', color: INK_SOFT, lineHeight: 0 }}>
            <X size={14} strokeWidth={2} aria-hidden />
          </button>
        </span>
      ))}
    </div>
  );
}
