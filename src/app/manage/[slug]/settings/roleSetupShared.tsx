'use client';

/**
 * The per-role set-up logic that Settings > Applications (settings/page.tsx)
 * and the dashboard's launch step (useRoleSetup.tsx, _launch/ApplicationsStep)
 * both use (owner, 17 Dec 2026: "the SAME set-up as Settings", never a
 * look-alike). Moved here from settings/page.tsx unchanged: the timeline plan
 * in front of every window or price write, the back-to-back price stages,
 * "Copy from another role" (sources, confirm wording, the copied questions),
 * the question form's refusal line, the final-message clamps, and the two
 * slots the role sheet renders (Questions and Final Message).
 *
 * Pure functions and presentational components only: every write stays with
 * the caller.
 */

import type { CSSProperties, FocusEvent } from 'react';
import QuestionBuilder, { type FeeDeleteAsk } from '@/components/QuestionBuilder';
import { type FormBlock, emptyQuestions, normalizeBlocks, unpublishableQuestions } from '@/lib/customQuestions';
import { constraintMessage } from '@/lib/friendlyError';
import type { FeePhase } from '@/lib/finance';
import { normaliseRoleTimeline, linkNeighbourPhase, type TimelineContext, type TimelineInput } from '@/lib/roleTimeline';
import { timelineNotice } from './timelineUi';
import { ROLE_ORDER } from './applicationsUi';
import { rolePossessive, type CopySource } from './roleCopy';
import {
  roleHasPrice, roleIsFree, rolePriceText, rolePlural, shortDate, TYPE_PX, type RoleSetupConfig,
} from './panelKit';

type TimelineFields = Pick<RoleSetupConfig, 'applications_open_at' | 'applications_close_at' | 'fee_phases'>;

export type TimelinePlan =
  | { ok: false; text: string }
  | { ok: true; updates: Partial<TimelineFields>; localOnly: Partial<TimelineFields>; note: string };

/**
 * What a write to a role's window or fee phases sends. It applies the same
 * rules as the database trigger (src/lib/roleTimeline.ts): the side the
 * organiser edited wins, the other follows, and a contradiction is not sent at
 * all (ok: false, with the sentence to show). Only the edited columns and the
 * derived window go to the database; derived prices are shown locally
 * (localOnly) and derived again by the trigger, so an organiser who may not
 * change prices can still move a closing date.
 */
export function planTimeline(
  current: TimelineFields,
  change: Partial<TimelineInput>,
  ctx: TimelineContext,
): TimelinePlan {
  const input = {
    applications_open_at: 'applications_open_at' in change ? change.applications_open_at ?? null : current.applications_open_at,
    applications_close_at: 'applications_close_at' in change ? change.applications_close_at ?? null : current.applications_close_at,
    fee_phases: 'fee_phases' in change ? change.fee_phases ?? null : current.fee_phases,
  };
  const changed = {
    phases: 'fee_phases' in change,
    open: 'applications_open_at' in change,
    close: 'applications_close_at' in change,
  };
  const res = normaliseRoleTimeline(input, changed, ctx);
  if (!res.ok) {
    return { ok: false, text: constraintMessage(res.rule) ?? "These dates don't fit together, so they were not saved." };
  }
  // fee_phases first when prices were edited: the first key names the step
  // whose "saved" tick lights up (the settings page's stepForUpdates).
  const updates: Partial<TimelineFields> = changed.phases
    ? { fee_phases: res.fee_phases, applications_open_at: res.applications_open_at, applications_close_at: res.applications_close_at }
    : { applications_open_at: res.applications_open_at, applications_close_at: res.applications_close_at };
  const localOnly: Partial<TimelineFields> = {};
  if (!changed.phases && JSON.stringify(res.fee_phases) !== JSON.stringify(current.fee_phases)) localOnly.fee_phases = res.fee_phases;
  return { ok: true, updates, localOnly, note: timelineNotice(res, ctx) };
}

/** One field of one fee phase changed. A new end date pulls the next price's
 *  start along (and a new start the previous price's end), so prices stay
 *  back to back. The whole array is then written through planTimeline. */
export function linkPhases(phases: FeePhase[], idx: number, patch: Partial<FeePhase>): FeePhase[] {
  let next = phases.map((p, i) => (i === idx ? { ...p, ...patch } : p));
  if (patch.end_date !== undefined) next = linkNeighbourPhase(next, idx, 'end_date');
  if (patch.start_date !== undefined) next = linkNeighbourPhase(next, idx, 'start_date');
  return next;
}

/** The roles "Copy from another role" offers on the role being edited: only
 *  roles that actually have that thing set up. */
export function copySourcesFor(
  configs: readonly RoleSetupConfig[],
  target: string,
  currency: string,
  now: number,
): { price: CopySource[]; questions: CopySource[]; window: CopySource[] } {
  const others = ROLE_ORDER.map(r => configs.find(rc => rc.role === r)).filter((x): x is RoleSetupConfig => !!x && x.role !== target);
  const price = !roleHasPrice(target) ? [] : others
    .filter(o => roleHasPrice(o.role) && (!roleIsFree(o) || (o.fee_phases ?? []).length > 0))
    .map(o => {
      const n = (o.fee_phases ?? []).length;
      return { role: o.role, detail: `${rolePriceText(o, currency, now)}${n > 0 ? ` · ${n} ${n === 1 ? 'price' : 'prices'} by date` : ''}` };
    });
  const questions = others
    .map(o => ({ o, n: normalizeBlocks(o.custom_questions ?? []).filter(b => b.kind === 'question' && !b.archived).length }))
    .filter(x => x.n > 0)
    .map(({ o, n }) => ({ role: o.role, detail: `${n} ${n === 1 ? 'question' : 'questions'}` }));
  const windowSources = others
    .filter(o => o.applications_open_at || o.applications_close_at)
    .map(o => ({
      role: o.role,
      detail: [o.applications_open_at ? `Opens ${shortDate(o.applications_open_at, now)}` : 'Opens when switched on', o.applications_close_at ? `closes ${shortDate(o.applications_close_at, now)}` : 'no closing date'].join(', '),
    }));
  return { price, questions, window: windowSources };
}

/** The confirm asked before "Copy from another role" replaces anything. */
export function copyConfirmText(
  what: 'price' | 'questions' | 'window',
  target: string,
  sourceRole: string,
  sourceCfg: Pick<RoleSetupConfig, 'fee_phases'>,
): { title: string; body: string; confirmLabel: string } {
  const noun = what === 'price' ? 'prices' : what === 'questions' ? 'questions' : 'dates';
  const body = what === 'price'
    ? `${rolePlural(target)} get the same price${(sourceCfg.fee_phases ?? []).length > 0 ? ', prices by date' : ''} and currency. Their dates follow the copied prices.`
    : what === 'questions'
      ? `Your ${rolePlural(target).toLowerCase()} form gets a copy of every question. Answers already given to this role's questions are kept.`
      : `${rolePlural(target)} open and close at the same times.`;
  return {
    title: `Replace This Role's ${noun.charAt(0).toUpperCase()}${noun.slice(1)} with ${rolePossessive(sourceRole)} ${noun.charAt(0).toUpperCase()}${noun.slice(1)}?`,
    body,
    confirmLabel: 'Replace',
  };
}

// Deep-copies a block with a fresh id, so the copy is fully independent of
// the source (including its options array, the only nested mutable field).
function cloneBlockWithNewId(block: FormBlock): FormBlock {
  if (block.kind === 'question') {
    return { ...block, id: crypto.randomUUID(), options: block.options ? [...block.options] : block.options };
  }
  return { ...block, id: crypto.randomUUID() };
}

/** A copy of another role's questions for a role. The target's own questions
 *  are not destroyed: they are kept ARCHIVED after the copies (the builder
 *  never shows them), so any answer already given still has its question. */
export function copiedQuestionBlocks(sourceQuestions: unknown, targetQuestions: unknown): FormBlock[] {
  const source = normalizeBlocks(sourceQuestions ?? [])
    .filter(b => !(b.kind === 'question' && b.archived));
  const kept = normalizeBlocks(targetQuestions ?? [])
    .filter((b): b is Extract<FormBlock, { kind: 'question' }> => b.kind === 'question')
    .map(b => ({ ...b, archived: true }));
  return [...source.map(cloneBlockWithNewId), ...kept];
}

/** A required choice question whose options are blank can never be answered,
 *  so it makes the whole application unsubmittable. The sentence that says the
 *  form is not saved, or '' when the form can be written. */
export function blocksRefusal(next: FormBlock[]): string {
  const broken = unpublishableQuestions(next);
  if (broken.length === 0) return '';
  const name = broken[0].label.trim();
  return broken.length === 1
    ? `${name ? `"${name}"` : 'One question'} needs at least 2 options. Your form is not saved until you add them.`
    : `${broken.length} questions need at least 2 options. Your form is not saved until you add them.`;
}

/** The final message's three fields, clamped the same way the database CHECK
 *  constraints are, so none of them can ever fire at an organiser: trims;
 *  blank becomes null; a blank link field nulls BOTH link fields (the shape
 *  rule is both-or-neither); a blank message nulls both link fields too,
 *  because a button needs words around it. */
export function clampSubmission(rawMessage: string, rawLabel: string, rawUrl: string):
  | { error: string }
  | { updates: { submission_message: string | null; submission_link_label: string | null; submission_link_url: string | null } } {
  const message = rawMessage.trim();
  let label = rawLabel.trim();
  let url = rawUrl.trim();
  if (!label || !url) { label = ''; url = ''; }
  if (!message) { label = ''; url = ''; }
  if (url && !url.startsWith('https://')) return { error: 'The link must start with https://' };
  return { updates: { submission_message: message || null, submission_link_label: label || null, submission_link_url: url || null } };
}

// ── The two slots the role sheet renders ─────────────────────────────────────

/** Questions: the refusal line and the question builder. */
export function RoleQuestionsSlot({ refusal, builderKey, blocks, onChange, hasApplications, conferenceId, feeQuestions, onFeeDeleteAsk }: {
  refusal: string;
  builderKey: string;
  blocks: FormBlock[];
  onChange: (next: FormBlock[]) => void;
  hasApplications: boolean;
  conferenceId: string | undefined;
  feeQuestions: Record<string, string[]>;
  onFeeDeleteAsk: (ask: FeeDeleteAsk | null) => void;
}) {
  const empty = emptyQuestions(blocks).length;
  return (
    <>
      {empty > 0 && (
        <p
          role="status"
          className="text-sm mb-3 rounded-lg px-3 py-2"
          style={{ color: '#6E500C', backgroundColor: '#F7E9B8', fontWeight: 600, fontFamily: "var(--font-brand), sans-serif" }}
        >
          {empty === 1 ? '1 question is empty. Applicants cannot see it until you type it' : `${empty} questions are empty. Applicants cannot see them until you type them`}
        </p>
      )}
      {refusal && (
        <p
          role="alert"
          className="text-sm mb-3 rounded-lg px-3 py-2"
          style={{ color: '#8B2020', backgroundColor: 'rgba(139,32,32,0.06)', border: '1px solid rgba(139,32,32,0.2)', fontFamily: "var(--font-brand), sans-serif" }}
        >
          {refusal}
        </p>
      )}
      <QuestionBuilder key={builderKey} alwaysOpen value={blocks} onChange={onChange} hasApplications={hasApplications} conferenceId={conferenceId} feeQuestions={feeQuestions} onFeeDeleteAsk={onFeeDeleteAsk} />
    </>
  );
}

const AFTER_INPUT: CSSProperties = {
  backgroundColor: '#FAF8F3',
  border: '1.5px solid #DDD4C0',
  borderRadius: '10px',
  padding: '10px 14px',
  fontSize: TYPE_PX.hint,
  color: '#1C1410',
  fontFamily: "var(--font-brand), sans-serif",
  outline: 'none',
  transition: 'border-color 150ms ease',
  width: '100%',
};
function fgInput(e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) { e.currentTarget.style.borderColor = '#1B3828'; }
function bgInput(e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) { e.currentTarget.style.borderColor = '#DDD4C0'; }
const AFTER_LABEL: CSSProperties = { color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.body, fontWeight: 600 };

/** Final Message: the message, the button words and the button link. Their
 *  state and the debounced save live with the caller. */
export function RoleAfterFields({ message, label, url, error, onMessage, onLabel, onUrl }: {
  message: string;
  label: string;
  url: string;
  error: string;
  onMessage: (v: string) => void;
  onLabel: (v: string) => void;
  onUrl: (v: string) => void;
}) {
  return (
    <>
      <div className="mb-4">
        <label htmlFor="role-after-message" className="mb-1.5 flex items-center gap-1.5" style={AFTER_LABEL}>
          Message
        </label>
        <textarea
          id="role-after-message"
          rows={4}
          maxLength={280}
          value={message}
          placeholder="Join our WhatsApp group so you do not miss any announcements."
          onChange={(e) => onMessage(e.target.value)}
          onFocus={fgInput}
          onBlur={bgInput}
          style={{ ...AFTER_INPUT, fontSize: TYPE_PX.body, resize: 'vertical', lineHeight: '1.6' }}
        />
        <p
          className="mt-1"
          style={{ textAlign: 'right', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint, fontWeight: 600, color: '#6E6152', fontVariantNumeric: 'tabular-nums' }}
        >
          {message.length} / 280
        </p>
      </div>
      <div className="flex gap-3 mb-2 flex-wrap">
        <div className="flex-1" style={{ minWidth: 'min(100%, 200px)' }}>
          <label htmlFor="role-after-label" className="mb-1.5 flex items-center gap-1.5" style={AFTER_LABEL}>
            Button words (optional)
          </label>
          <input
            id="role-after-label"
            type="text"
            maxLength={40}
            value={label}
            placeholder="Join the group"
            onChange={(e) => onLabel(e.target.value)}
            onFocus={fgInput}
            onBlur={bgInput}
            style={{ ...AFTER_INPUT, fontSize: TYPE_PX.body }}
          />
        </div>
        <div className="flex-1" style={{ minWidth: 'min(100%, 200px)' }}>
          <label htmlFor="role-after-url" className="mb-1.5 flex items-center gap-1.5" style={AFTER_LABEL}>
            Button link (optional)
          </label>
          <input
            id="role-after-url"
            type="text"
            value={url}
            placeholder="https://chat.whatsapp.com/..."
            onChange={(e) => onUrl(e.target.value)}
            onFocus={fgInput}
            onBlur={bgInput}
            style={{ ...AFTER_INPUT, fontSize: TYPE_PX.body }}
          />
        </div>
      </div>
      <p style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint }}>
        Fill in both to show a button, or leave both empty for a message with no button. The link must start with https://
      </p>
      {error && (
        <p role="alert" className="mt-1.5" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint }}>
          {error}
        </p>
      )}
    </>
  );
}
