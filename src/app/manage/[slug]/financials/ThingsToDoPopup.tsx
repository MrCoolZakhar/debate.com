'use client';

// ThingsToDoPopup — the organizer's money queue, ONE ITEM AT A TIME (1 Oct 2026).
// money_things_to_do gives proofs waiting for review and open money_todos;
// proofs come first, then todos, each oldest first. After an action lands the
// pop-up moves on by itself; Skip moves on and leaves the item for later. Every
// landed action fires 'gv-financials-todo-changed' so the rail badge re-reads,
// and closing re-reads the dashboard (the page does that in onClose).
// Since prompt 114: a missing or incomplete payment setup is the FIRST item
// ("Finish Your Payment Setup", the server's sentence, "Choose how people
// pay"), and a proof step for an in-person payment finished without a file
// shows a calm gold "No Proof Uploaded" panel where the file would be.
// Since prompt 63: a special fee whose rule broke (one step per fee, after the
// setup item: Delete fee, or Move to a new question in Special Fees) and a
// two-payment plan whose second payment failed (after the todos, Skip only).

import { paymentWayLabel } from '@/lib/paymentWayKind';
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleAlert, CreditCard, ExternalLink, Landmark, Wallet } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import PdfViewer, { type PdfZoom } from '@/components/documents/PdfViewer';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { notifyOk } from '@/lib/appNotify';
import {
  cents, closeMoneyTodo, recordRefundDifference, refundDifferenceByCard, uploadRefundProof, proofFileProblem, type ManualMethod, matchStripeRefund, notifyMoneyTodoChanged, readThingsToDo, reviewProof, signedProofUrl,
  type PlanFailure, type ProofItem, type ProofThing, type RefundItem, type SetupThing, type SpecialFeeFix, type TodoThing,
} from './financialsApi';
import { READ_ONLY_LINE, Row, formatDate } from './dashboardKit';
import RefundDialog from './RefundDialog';
import { acceptBeforeMoney, needsAccept } from './acceptFirst';
import { compareMoneyItems, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import CountStepper from '@/components/money/CountStepper';
import { HoverHint } from '@/components/HoverHint';

/** "For {name}" only when every item of a group is for the same person (prompt 68). */
function sharedFor(items: { for_name?: string | null }[]): string | undefined {
  const first = items[0]?.for_name ?? null;
  return first && items.every(i => (i.for_name ?? null) === first) ? `For ${first}` : undefined;
}

type Thing = { type: 'setup'; key: string; s: SetupThing } | { type: 'proof'; key: string; p: ProofThing } | { type: 'todo'; key: string; t: TodoThing }
  | { type: 'fee'; key: string; f: SpecialFeeFix } | { type: 'plan'; key: string; pf: PlanFailure };

const REASON_MAX = 500;

/** Delegation tickets (prompt 79): who one covers is decided by the delegation, not stored on the item. */
const DELEGATION_TICKET_KINDS = new Set(['pledge_spot', 'advisor_spot']);

/** Each proof line's application (prompt 79), read once for the step: its status and the payment's delegation. */
interface ProofLineInfo {
  statusByInvoice: Record<string, string | null>; appByInvoice: Record<string, string | null>; delegation: string | null;
  /** Status of every application read, the people delegation tickets cover included (prompt 87). */
  statusByApp: Record<string, string | null>;
}

async function readProofLines(p: ProofThing): Promise<ProofLineInfo | null> {
  const ids = (p.items ?? []).map(i => i.invoice_id);
  if (ids.length === 0) return null;
  const c = await getFreshAuthedClient();
  if (!c) return null;
  const inv = await c.from('invoices').select('id, application_id').in('id', ids);
  if (inv.error || !inv.data) return null;
  // The lines' own applications and the people the delegation tickets cover (prompt 87), in one read.
  const appIds = [...new Set([
    ...inv.data.map(r => r.application_id as string | null),
    ...(p.items ?? []).map(i => i.covers_application_id ?? null),
  ].filter((x): x is string => !!x))];
  const apps = appIds.length ? await c.from('applications').select('id, status, society_id').in('id', appIds) : { data: [], error: null };
  if (apps.error || !apps.data) return null;
  const appById = new Map(apps.data.map(a => [a.id as string, a as { id: string; status: string | null; society_id: string | null }]));
  const statusByInvoice: Record<string, string | null> = {};
  const appByInvoice: Record<string, string | null> = {};
  for (const r of inv.data) {
    const appId = (r.application_id as string | null) ?? null;
    appByInvoice[r.id as string] = appId;
    statusByInvoice[r.id as string] = appId ? (appById.get(appId)?.status ?? null) : null;
  }
  // The delegation of the application this payment is for: the payer's own application in this
  // payment first, else the first line whose application has one. Never the payer's first society.
  const societyId = p.payer_app?.society_id
    ?? (p.items ?? []).map(i => appByInvoice[i.invoice_id]).map(a => (a ? appById.get(a)?.society_id ?? null : null)).find(Boolean)
    ?? null;
  let delegation: string | null = null;
  if (societyId) {
    const soc = await c.from('societies').select('name').eq('id', societyId).maybeSingle();
    delegation = (soc.data?.name as string | undefined) ?? null;
  }
  const statusByApp: Record<string, string | null> = {};
  for (const [id, a] of appById) statusByApp[id] = a.status ?? null;
  return { statusByInvoice, appByInvoice, delegation, statusByApp };
}

export default function ThingsToDoPopup({ conferenceId, readOnly, onClose, onOpenPaymentMethod, startAtBatchId, onProofReviewed, onFixSpecialFee, onChanged }: {
  conferenceId: string; readOnly: boolean; onClose: () => void;
  /** Called after every action that landed (approve, refuse, clear), so the page can re-read (prompt 79). */
  onChanged?: () => void;
  /** A broken special fee's "Move to a new question": Financials opens Special Fees on that fee. Hidden when left out. */
  onFixSpecialFee?: (feeId: string) => void;
  /** A proof was accepted (true) or not accepted (false): Applications' Accept payment (prompt 12). */
  onProofReviewed?: (batchId: string, accepted: boolean) => void;
  /** Applications' Not paid view (prompt 8): open on this one proof only. Every other caller leaves it out. */
  startAtBatchId?: string;
  /** Closes this pop-up and opens the payment set-up (the setup item, prompt 114). */
  onOpenPaymentMethod: () => void;
}) {
  const [queue, setQueue] = useState<Thing[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [index, setIndex] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [refund, setRefund] = useState<{ items: RefundItem[]; currency: string; todoId: string } | null>(null);

  useEffect(() => {
    let alive = true;
    readThingsToDo(conferenceId).then(r => {
      if (!alive) return;
      const byDate = <T,>(a: T[], at: (x: T) => string) => [...a].sort((x, y) => at(x).localeCompare(at(y)));
      setQueue(startAtBatchId
        ? r.proofs.filter(p => p.batch_id === startAtBatchId).map(p => ({ type: 'proof' as const, key: `p:${p.batch_id}`, p }))
        : [
          ...(r.setup ? [{ type: 'setup' as const, key: `s:${r.setup.kind}`, s: r.setup }] : []),
          // One step per broken fee: its first broken rule's question and answer.
          ...[...new Map(r.special_fee_fixes.map(f => [f.fee_id, f] as const)).keys()]
            .map(id => r.special_fee_fixes.find(f => f.fee_id === id)!)
            .map(f => ({ type: 'fee' as const, key: `f:${f.fee_id}`, f })),
          ...byDate(r.proofs, p => p.uploaded_at ?? '').map(p => ({ type: 'proof' as const, key: `p:${p.batch_id}`, p })),
          ...byDate(r.todos, t => t.created_at ?? '').map(t => ({ type: 'todo' as const, key: `t:${t.id}`, t })),
          ...byDate(r.plan_failures, pf => pf.failed_at ?? '').map(pf => ({ type: 'plan' as const, key: `pl:${pf.plan_id}`, pf })),
        ]);
      setLoadErr('');
    }).catch(e => {
      if (alive) setLoadErr(friendlyError(e, 'Your things to do could not be read. Try again in a moment.'));
    });
    return () => { alive = false; };
  }, [conferenceId, attempt, startAtBatchId]);

  const done = () => { notifyMoneyTodoChanged(); onChanged?.(); setIndex(i => i + 1); };
  const skip = () => { setSkipped(n => n + 1); setIndex(i => i + 1); };

  const current = queue && index < queue.length ? queue[index] : null;

  return (
    <>
      <PurchaseShell tone="light" label="Things to do" onClose={onClose} panelClass={queue && !current ? 'gv-fd-small' : current && current.type !== 'proof' ? 'gv-fd-mid gv-fd-fit' : 'gv-fd-wide'} testId="financials-todo">
        <div className="gv-fd-pop">
          {queue && current && (
            <p className="gv-fd-sect" aria-live="polite" style={{ margin: 0 }}>{index + 1} of {queue.length}</p>
          )}
          {!queue && !loadErr && <p className="gv-st-quiet" aria-live="polite">Reading your things to do</p>}
          {loadErr && (
            <p className="gv-st-err" role="alert">
              {loadErr} <button type="button" className="gv-st-link" onClick={() => { setLoadErr(''); setAttempt(a => a + 1); }}>Try again</button>
            </p>
          )}
          {queue && !current && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 14, padding: '8px 0 0' }}>
              <span className="gv-fd-clear-disc" aria-hidden><CheckCircle2 size={24} strokeWidth={2.2} /></span>
              <h2 className="gv-fd-pop-title" style={{ padding: '0 36px' }}>
                {queue.length === 0 ? 'You\'re all caught up' : 'You\'ve cleared your things to do'}
              </h2>
              {skipped > 0 && (
                <p className="gv-fd-note">{skipped} skipped for later. They stay on your list</p>
              )}
              <button type="button" className="gv-st-btn gv-st-forest" onClick={onClose}>Close</button>
            </div>
          )}
          {current && (
            <div key={current.key}>
              {current.type === 'setup'
                ? <SetupStep s={current.s} readOnly={readOnly} onOpen={onOpenPaymentMethod} onSkip={skip} />
                : current.type === 'fee'
                ? <FeeFixStep f={current.f} readOnly={readOnly} onDone={done} onSkip={skip} onFix={onFixSpecialFee} />
                : current.type === 'plan'
                ? <PlanFailStep pf={current.pf} readOnly={readOnly} onSkip={skip} />
                : current.type === 'proof'
                ? <ProofStep p={current.p} conferenceId={conferenceId} readOnly={readOnly} onDone={done} onSkip={skip} onReviewed={onProofReviewed} />
                : <TodoStep t={current.t} conferenceId={conferenceId} readOnly={readOnly} onDone={done} onSkip={skip}
                    onRefund={(items) => setRefund({ items, currency: current.t.currency ?? 'USD', todoId: current.t.id })} />}
            </div>
          )}
        </div>
      </PurchaseShell>
      {refund && (
        <RefundDialog
          items={refund.items}
          currency={refund.currency}
          conferenceId={conferenceId}
          todoId={refund.todoId}
          onClose={() => setRefund(null)}
          onDone={() => { setRefund(null); done(); }}
        />
      )}
    </>
  );
}

// ── Shared bits ────────────────────────────────────────────────────────────

function Actions({ children, readOnly, onSkip }: { children?: React.ReactNode; readOnly: boolean; onSkip: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 18 }}>
      {readOnly && <p className="gv-fd-note">{READ_ONLY_LINE}</p>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {!readOnly && children}
        <button type="button" className="gv-st-link" onClick={onSkip}>{readOnly ? 'Next' : 'Skip'}</button>
      </div>
    </div>
  );
}

/** A reason field that opens in place: the label, 500 characters, the field error under it. */
function ReasonField({ id, label, value, onChange, error }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string;
}) {
  return (
    <div style={{ marginTop: 14 }}>
      <label className="gv-fd-label" htmlFor={id}>{label}</label>
      <textarea id={id} className="gv-fd-text" maxLength={REASON_MAX} value={value} onChange={e => onChange(e.target.value)} autoFocus aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
      <p className="gv-fd-count">{value.length} / {REASON_MAX}</p>
      {error && <p id={`${id}-err`} className="gv-st-err" role="alert" style={{ marginTop: 2 }}>{error}</p>}
    </div>
  );
}

/** Every action that changes something asks once, in place inside the card (prompt 9 of the
 *  Things to Do pass): "{question}? {line}", Confirm runs the action, Back returns unchanged. */
function ConfirmInPlace({ question, line, busy, busyLabel, onConfirm, onBack, confirmDisabled, focus = true, danger }: {
  question: string; line: React.ReactNode; busy: boolean; busyLabel: string; onConfirm: () => void; onBack: () => void;
  confirmDisabled?: boolean; focus?: boolean; danger?: boolean;
}) {
  return (
    <div role="alertdialog" aria-label={`${question}?`} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 18 }}>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55, overflowWrap: 'anywhere' }}><strong>{question}?</strong> {line}</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" className={danger ? 'gv-st-btn' : 'gv-st-btn gv-st-forest'} style={danger ? DELETE_BTN : undefined}
          disabled={busy || confirmDisabled} onClick={onConfirm} autoFocus={focus}>{busy ? busyLabel : 'Confirm'}</button>
        <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

function useBusy() {
  const ref = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (ref.current) return;
    ref.current = true;
    setBusy(true);
    try { await fn(); } finally { ref.current = false; setBusy(false); }
  };
  return { busy, run };
}

function Who({ name, email, extra }: { name: string | null; email?: string | null; extra?: React.ReactNode }) {
  return (
    <div>
      <p className="gv-fd-who-name" style={{ margin: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{name || 'Someone'}</p>
      {email && <p className="gv-fd-note" style={{ overflowWrap: 'anywhere' }}>{email}</p>}
      {extra}
    </div>
  );
}

function PaidBy({ card }: { card: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      {card ? <CreditCard size={13} strokeWidth={2.2} aria-hidden /> : <Landmark size={13} strokeWidth={2.2} aria-hidden />}
      {card ? 'Paid by card' : 'Paid manually'}
    </span>
  );
}

// ── 0. The payment setup (prompt 114) ─────────────────────────────────────

function SetupStep({ s, readOnly, onOpen, onSkip }: { s: SetupThing; readOnly: boolean; onOpen: () => void; onSkip: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Wallet size={24} strokeWidth={1.5} aria-hidden style={{ alignSelf: 'flex-start', color: '#1C1410' }} />
      <h2 className="gv-fd-pop-title" style={{ paddingRight: 36 }}>Finish Your Payment Setup</h2>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55 }}>{s.message}</p>
      <Actions readOnly={readOnly} onSkip={onSkip}>
        <button type="button" className="gv-st-btn gv-st-forest" onClick={onOpen}>Choose how people pay</button>
      </Actions>
    </div>
  );
}

// ── A special fee whose rule broke (prompt 63) ─────────────────────────────

function feeFixLine(f: SpecialFeeFix): string {
  const q = f.question || 'a question';
  const a = f.answer ?? '';
  if (f.reason === 'answer_deleted') return `"${f.fee_name}" was set for the answer "${a}", which was removed from "${q}", so nobody gets this fee now.`;
  if (f.reason === 'answer_changed') return `"${f.fee_name}" was set for the answer "${a}" to "${q}", and that answer was changed, so nobody gets this fee now.`;
  return `"${f.fee_name}" was set for people who answered "${a}" to "${q}" before that question was deleted, so nobody gets this fee now.`;
}

/** Destructive, like QuestionBuilder's FeeDeleteWarning: white, dark red text and ring (prompt 65). */
const DELETE_BTN: React.CSSProperties = { background: '#FFFFFF', color: '#8B2020', boxShadow: 'inset 0 0 0 1.5px #8B2020' };

function FeeFixStep({ f, readOnly, onDone, onSkip, onFix }: {
  f: SpecialFeeFix; readOnly: boolean; onDone: () => void; onSkip: () => void; onFix?: (feeId: string) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState('');
  const { busy, run } = useBusy();
  const fallback = 'The special fee could not be deleted.';
  const remove = () => run(async () => {
    setErr('');
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setErr('Your session has expired. Please sign in again.'); return; }
      const { data, error } = await c.rpc('special_fee_remove', { p_fee_id: f.fee_id });
      const d = (data ?? {}) as { ok?: boolean; error?: string };
      if (error || d.ok !== true) { setErr(error ? friendlyError(error, fallback) : plainOrFallback(d.error, fallback)); return; }
      notifyOk('Special fee deleted');
      onDone();
    } catch (e) {
      setErr(friendlyError(e, fallback));
    }
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <AlertTriangle size={24} strokeWidth={1.5} aria-hidden style={{ alignSelf: 'flex-start', color: '#1C1410' }} />
      <h2 className="gv-fd-pop-title" style={{ paddingRight: 36 }}>Special Fee No Longer Applies</h2>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55, overflowWrap: 'anywhere' }}>{feeFixLine(f)}</p>
      <p className="gv-fd-note">Unpaid items are back at the normal price. Paid items stay as they are.</p>
      {asking && !readOnly ? (
        <>
          {err && <p className="gv-st-err" role="alert">{err}</p>}
          <ConfirmInPlace danger question="Delete this fee" line={`${f.fee_name} is deleted for good. This cannot be undone.`}
            busy={busy} busyLabel="Deleting" onConfirm={() => { void remove(); }} onBack={() => { setAsking(false); setErr(''); }} />
        </>
      ) : (
        <Actions readOnly={readOnly} onSkip={onSkip}>
          <button type="button" className="gv-st-btn" style={DELETE_BTN} onClick={() => setAsking(true)}>Delete fee</button>
          {onFix && <button type="button" className="gv-st-btn gv-st-outline" onClick={() => onFix(f.fee_id)}>Move to a new question</button>}
        </Actions>
      )}
    </div>
  );
}

// ── A failed second payment of a two-payment plan (prompt 63) ──────────────

function PlanFailStep({ pf, readOnly, onSkip }: { pf: PlanFailure; readOnly: boolean; onSkip: () => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <CreditCard size={24} strokeWidth={1.5} aria-hidden style={{ alignSelf: 'flex-start', color: '#1C1410' }} />
      <h2 className="gv-fd-pop-title" style={{ paddingRight: 36 }}>Second Payment Did Not Go Through</h2>
      <Who name={pf.person_name} email={pf.person_email} />
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
        Their second payment of {cents(pf.second_cents, pf.currency)} was declined{pf.failed_at ? ` on ${formatDate(pf.failed_at)}` : ''}. We emailed them to pay the rest on their pay page.
      </p>
      <p className="gv-fd-note">This leaves your list once they pay or you mark it paid in Invoices.</p>
      <Actions readOnly={readOnly} onSkip={onSkip} />
    </div>
  );
}

// ── 1. A proof ─────────────────────────────────────────────────────────────

function ProofStep({ p, conferenceId, readOnly, onDone, onSkip, onReviewed }: {
  p: ProofThing; conferenceId: string; readOnly: boolean; onDone: () => void; onSkip: () => void;
  onReviewed?: (batchId: string, accepted: boolean) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [urlFailed, setUrlFailed] = useState(false);
  const [zoom, setZoom] = useState<PdfZoom>('fit');
  const [denying, setDenying] = useState(false);
  const [askAccept, setAskAccept] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState('');
  const { busy, run } = useBusy();
  // Money is never accepted for someone not accepted yet (prompt 72): Accept accepts the payer first.
  // Not when opened from the Applications page's Accept payment (onReviewed), which accepts after the proof itself.
  const payerName = p.payer_name || 'The payer';
  const acceptPayer = !onReviewed && !!p.payer_app && needsAccept(p.payer_app.status);
  // The batch whose payer this step already accepted, so a retry only accepts the proof.
  const [acceptedFor, setAcceptedFor] = useState<string | null>(null);
  // No file attached (prompt 79): the refuse button reads "Deny payment" instead of the proof wording.
  const noFile = !p.proof_path;
  const [lines, setLines] = useState<ProofLineInfo | null>(null);

  useEffect(() => {
    let alive = true;
    readProofLines(p).then(r => { if (alive) setLines(r); }).catch(() => { /* lines stay without tags */ });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.batch_id]);

  /** "For {name}": a delegation or advisor ticket names the person it covers (money_things_to_do, prompt 87),
   *  else "Not assigned yet"; an own fee keeps its person. */
  const forLine = (i: ProofItem): string | undefined =>
    DELEGATION_TICKET_KINDS.has(i.kind)
      ? (i.for_name ? `For ${i.for_name}` : 'Not assigned yet')
      : (i.for_name ? `For ${i.for_name}` : undefined);
  /** The line's person waits to be accepted: its own application, or on a delegation ticket the person it
   *  covers (prompt 87). Not on the payer's own line when Accept accepts them (the warning says so). */
  const lineNotAccepted = (i: ProofItem): boolean => {
    if (!lines) return false;
    const appId = DELEGATION_TICKET_KINDS.has(i.kind) ? (i.covers_application_id ?? null) : lines.appByInvoice[i.invoice_id];
    if (!appId) return false;
    if (acceptPayer && p.payer_app && appId === p.payer_app.id) return false;
    return needsAccept(DELEGATION_TICKET_KINDS.has(i.kind) ? lines.statusByApp[appId] : lines.statusByInvoice[i.invoice_id]);
  };

  useEffect(() => {
    let alive = true;
    if (!p.proof_path) return;
    signedProofUrl(p.proof_path).then(u => {
      if (!alive) return;
      if (u) setUrl(u); else setUrlFailed(true);
    });
    return () => { alive = false; };
  }, [p.proof_path]);

  const accept = () => run(async () => {
    setErr('');
    let accepted = acceptedFor === p.batch_id;
    if (acceptPayer && p.payer_app && !accepted) {
      const problem = await acceptBeforeMoney(conferenceId, { appId: p.payer_app.id, name: payerName, role: p.payer_app.role, societyId: p.payer_app.society_id });
      if (problem) { setErr(problem); return; }
      accepted = true;
      setAcceptedFor(p.batch_id);
    }
    const r = await reviewProof(p.batch_id, true);
    if (!r.ok) { setErr(acceptPayer && accepted ? `${payerName} is accepted, but the proof could not be accepted. Try again.` : r.error); return; }
    onReviewed?.(p.batch_id, true);
    onDone();
  });
  const deny = () => run(async () => {
    setErr(''); setFieldErr('');
    const r = await reviewProof(p.batch_id, false, reason.trim());
    if (!r.ok) {
      if (r.field === 'reason') setFieldErr(r.error); else setErr(r.error);
      return;
    }
    onReviewed?.(p.batch_id, false);
    onDone();
  });

  return (
    <div className="grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div style={{ position: 'relative', height: 'min(560px, calc(100dvh - 220px))', minHeight: 320, borderRadius: 16, background: '#FFFFFF', overflow: 'hidden' }}>
          {p.no_proof ? (
            <div role="note" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12, padding: 'clamp(20px, 4vw, 36px)', background: 'rgba(238,217,138,0.28)', boxShadow: 'inset 0 0 0 1.5px rgba(182,135,31,0.35)', borderRadius: 16 }}>
              <span aria-hidden style={{ width: 48, height: 48, borderRadius: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(238,217,138,0.7)', color: '#6B4E0E' }}>
                <CircleAlert size={24} strokeWidth={2.2} />
              </span>
              <h3 style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: '-0.01em', color: '#1C1410' }}>No Proof Uploaded</h3>
              <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55, color: '#1C1410', overflowWrap: 'anywhere' }}>
                {p.payer_name || 'The payer'} says they paid {cents(p.total_cents, p.currency)} in person. Check that you received it before you accept
              </p>
            </div>
          ) : !p.proof_path || urlFailed ? (
            <p className="gv-fd-note" style={{ padding: 20 }}>{!p.proof_path ? 'No file was attached to this payment.' : 'The proof could not be opened. Try again in a moment.'}</p>
          ) : !url ? (
            <div className="gv-fd-ph" style={{ position: 'absolute', inset: 0, boxShadow: 'none' }} aria-label="Opening the proof" />
          ) : p.proof_is_pdf ? (
            <PdfViewer url={url} title={`Payment proof from ${p.payer_name ?? 'the payer'}`} zoom={zoom} onZoomChange={setZoom} compact className="absolute inset-0" />
          ) : (
            <a href={url} target="_blank" rel="noopener noreferrer" title="Open full size" style={{ position: 'absolute', inset: 0, display: 'block', background: '#F3EEE2' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Payment proof from ${p.payer_name ?? 'the payer'}`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              <span style={{ position: 'absolute', right: 10, bottom: 10, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.92)', fontSize: 12.5, fontWeight: 700 }}>
                <ExternalLink size={13} strokeWidth={2.4} aria-hidden /> Open full size
              </span>
            </a>
          )}
        </div>

        <div>
          <Who name={p.payer_name} email={p.payer_email} extra={lines?.delegation ? <p className="gv-fd-note" style={{ overflowWrap: 'anywhere' }}>{lines.delegation}</p> : null} />
          <p className="gv-fd-note" style={{ marginTop: 8 }}>
            Sent {formatDate(p.uploaded_at)}
            {p.replaced_count > 0 ? ` · Replaced ${p.replaced_count} time${p.replaced_count === 1 ? '' : 's'}` : ''}
          </p>
          {paymentWayLabel(p.payment_way_kind, p.payment_way_name) && (
            <p className="gv-fd-note" style={{ marginTop: 4, fontWeight: 700, overflowWrap: 'anywhere' }}>
              Paid through: {paymentWayLabel(p.payment_way_kind, p.payment_way_name)}
            </p>
          )}
          <div className="gv-fd-rows" style={{ marginTop: 14 }}>
            {/* Grouped (prompt 68): "Delegate Ticket x 3"; the review still covers the whole batch.
                Lines for different people or acceptance stay apart (prompt 79); a delegation ticket
                that covers someone is always its own line, only tickets covering nobody group (prompt 87). */}
            {groupMoneyItems([...(p.items ?? [])].sort(compareMoneyItems), {
              amountOf: i => i.amount_cents,
              stateOf: i => `${forLine(i) ?? ''}|${lineNotAccepted(i) ? 'wait' : ''}|${DELEGATION_TICKET_KINDS.has(i.kind) && i.covers_application_id ? i.covers_application_id : ''}`,
            }).map(g => (
              <Row
                key={g.key}
                label={<>
                  {groupLabel(g)}
                  {lineNotAccepted(g.items[0]) && (
                    <HoverHint text="Approving this payment does not accept them. Accept them in Applications.">
                      <span tabIndex={0} style={{ marginLeft: 8, display: 'inline-block', padding: '1px 8px', borderRadius: 999, background: '#ECE8E0', color: '#5A5046', fontSize: 12, fontWeight: 600, verticalAlign: 'middle', whiteSpace: 'nowrap' }}>Not accepted yet</span>
                    </HoverHint>
                  )}
                </>}
                sub={forLine(g.items[0])}
                amount={cents(g.total, p.currency)}
              />
            ))}
            <Row label="Total" amount={cents(p.total_cents, p.currency)} total />
          </div>

          {denying && !readOnly && (
            <ReasonField id={`gv-fd-deny-${p.batch_id}`} label="Why can't you accept it? The payer reads this" value={reason} onChange={v => { setReason(v); setFieldErr(''); }} error={fieldErr} />
          )}
          {acceptPayer && acceptedFor !== p.batch_id && !readOnly && !denying && (
            <p className="gv-fd-warn" style={{ marginTop: 14 }}>{payerName} has not been accepted to this conference. Accepting the payment will accept them.</p>
          )}
          {err && <p className="gv-st-err" role="alert">{err}</p>}

          {denying && !readOnly ? (
            <ConfirmInPlace
              question={noFile ? 'Deny this payment' : 'Deny this proof'}
              line={noFile ? `${payerName} is told why and can pay again.` : `${payerName} is told why and can upload a new proof or pay again.`}
              busy={busy} busyLabel="Denying" confirmDisabled={!reason.trim()} focus={false}
              onConfirm={() => { void deny(); }} onBack={() => { setDenying(false); setFieldErr(''); }} />
          ) : askAccept && !readOnly ? (
            <ConfirmInPlace
              question={acceptPayer && acceptedFor !== p.batch_id ? 'Accept this payment and applicant' : 'Accept this payment'}
              line={`You received ${cents(p.total_cents, p.currency)} from ${p.payer_name || 'the payer'}.${acceptPayer && acceptedFor !== p.batch_id ? ` ${payerName} is accepted to this conference too.` : ''}`}
              busy={busy} busyLabel="Accepting"
              onConfirm={() => { void accept(); }} onBack={() => { setAskAccept(false); setErr(''); }} />
          ) : (
            <Actions readOnly={readOnly} onSkip={onSkip}>
              <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { setAskAccept(true); setErr(''); }} disabled={busy}>{acceptPayer && acceptedFor !== p.batch_id ? 'Accept payment and applicant' : 'Accept'}</button>
              <button type="button" className="gv-st-btn gv-st-outline" onClick={() => { setDenying(true); setErr(''); }} disabled={busy}>{noFile ? 'Deny payment' : 'Deny'}</button>
            </Actions>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 2 to 6. Todos ──────────────────────────────────────────────────────────

const DISPUTE_STATUS: Record<string, string> = {
  warning_needs_response: 'Waiting for your answer',
  needs_response: 'Waiting for your answer',
  warning_under_review: 'Stripe is reviewing it',
  under_review: 'Stripe is reviewing it',
  warning_closed: 'Closed',
  won: 'You won it',
  lost: 'You lost it',
};
const DISPUTE_REASON: Record<string, string> = {
  fraudulent: 'They say they did not make this payment',
  duplicate: 'They say they were charged twice',
  product_not_received: 'They say they did not get what they paid for',
  product_unacceptable: 'They say it was not what was described',
  credit_not_processed: 'They say a refund they were promised never arrived',
  subscription_canceled: 'They say they had cancelled',
  unrecognized: 'They do not recognise the payment',
  general: 'No reason given',
};

function str(v: unknown): string { return typeof v === 'string' ? v : ''; }

function TodoStep({ t, conferenceId, readOnly, onDone, onSkip, onRefund }: {
  t: TodoThing; conferenceId: string; readOnly: boolean; onDone: () => void; onSkip: () => void; onRefund: (items: RefundItem[]) => void;
}) {
  const cur = t.currency ?? 'USD';
  const [mode, setMode] = useState<'none' | 'decline' | 'sorted' | 'match'>('none');
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  // How many of a grouped card item row a tick takes, by group key (prompt 68). Missing = all of it.
  const [counts, setCounts] = useState<Record<string, number>>({});
  const { busy, run } = useBusy();

  const items = t.items ?? [];
  const cardItems = t.card_items ?? [];
  const refundable: RefundItem[] = items
    .filter(i => (i.paid_cents ?? 0) > 0)
    .map(i => ({ invoice_id: i.invoice_id, label: i.label, amount_cents: i.paid_cents, paid_by_card: i.paid_by_card }));
  const tickedTotal = cardItems.filter(i => ticked.has(i.invoice_id)).reduce((s, i) => s + (i.net_cents || 0), 0);

  const close = (outcome: 'done' | 'dismissed') => run(async () => {
    setErr('');
    const r = await closeMoneyTodo(t.id, outcome, text);
    if (!r.ok) { setErr(r.error); return; }
    onDone();
  });
  const match = () => run(async () => {
    setErr('');
    const r = await matchStripeRefund(t.id, [...ticked]);
    if (!r.ok) { setErr(r.error); return; }
    onDone();
  });

  // Display only (prompt 68): tickets are never numbered; the same name, amount and way of paying is one
  // row "{name} x {N}". What each action sends (refundable, ticked) is still every item's own id.
  const shownAmount = (i: { paid_cents: number; amount_cents: number }) => (i.paid_cents > 0 ? i.paid_cents : i.amount_cents);
  const shownGroups = groupMoneyItems([...items].sort(compareMoneyItems), { amountOf: shownAmount, stateOf: i => (i.paid_by_card ? 'card' : 'hand') });
  const itemRows = groupMoneyItems([...items].sort(compareMoneyItems), { amountOf: shownAmount }).map(g => (
    <Row key={g.key} label={groupLabel(g)} sub={undefined} amount={cents(g.total, cur)} />
  ));
  const itemRowsWithPay = shownGroups.map(g => (
    <div key={g.key} className="gv-fd-row">
      <span className="gv-fd-row-label">{groupLabel(g)}<small><PaidBy card={g.items[0].paid_by_card} /></small></span>
      <span className="gv-fd-row-amt">{cents(g.total, cur)}</span>
    </div>
  ));
  const cardGroups = groupMoneyItems([...cardItems].sort(compareMoneyItems), { amountOf: i => i.net_cents });
  const cardRows = cardGroups.map(g => (
    <Row key={g.key} label={groupLabel(g)} sub={sharedFor(g.items)} amount={cents(g.total, cur)} />
  ));

  const sortedButton = (
    mode === 'sorted' ? (
      <ConfirmInPlace question="Mark this as sorted" line="It leaves your things to do. No money moves and nobody is emailed."
        busy={busy} busyLabel="Saving" focus={false} onConfirm={() => { void close('done'); }} onBack={() => { setMode('none'); setErr(''); }} />
    ) : (
      <button type="button" className="gv-st-btn gv-st-outline" onClick={() => { setMode('sorted'); setText(''); }}>Mark as sorted</button>
    )
  );

  const body = (() => {
    switch (t.kind) {
      case 'refund_request':
        return (
          <>
            <p className="gv-fd-sect">Refund request</p>
            <Who name={t.person_name} email={t.person_email} />
            {t.note && <p style={{ margin: '12px 0 0', fontSize: 17, lineHeight: 1.55, overflowWrap: 'anywhere' }}>&ldquo;{t.note}&rdquo;</p>}
            <div className="gv-fd-rows" style={{ marginTop: 14 }}>{itemRowsWithPay}</div>
            {mode === 'decline' && !readOnly && (
              <ReasonField id={`gv-fd-decline-${t.id}`} label="Tell them why. They receive this by email" value={text} onChange={v => { setText(v); setErr(''); }} />
            )}
            {err && <p className="gv-st-err" role="alert">{err}</p>}
            {mode === 'decline' && !readOnly ? (
              <ConfirmInPlace question="Decline this refund" line={`${t.person_name || 'The payer'} is emailed your reason and no money is sent back.`}
                busy={busy} busyLabel="Declining" confirmDisabled={!text.trim()} focus={false}
                onConfirm={() => { void close('dismissed'); }} onBack={() => { setMode('none'); setErr(''); }} />
            ) : (
              <Actions readOnly={readOnly} onSkip={onSkip}>
                <button type="button" className="gv-st-btn gv-st-forest" onClick={() => onRefund(refundable)} disabled={refundable.length === 0}>Refund</button>
                <button type="button" className="gv-st-btn gv-st-outline" onClick={() => { setMode('decline'); setText(''); setErr(''); }}>Decline</button>
              </Actions>
            )}
          </>
        );

      case 'refund_not_received':
        return (
          <>
            <p className="gv-fd-sect">Refund not received</p>
            <Who name={t.person_name} email={t.person_email} />
            <p className="gv-fd-note" style={{ marginTop: 10 }}>They say a refund you recorded has not reached them</p>
            {t.note && <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.55, overflowWrap: 'anywhere' }}>&ldquo;{t.note}&rdquo;</p>}
            <div className="gv-fd-rows" style={{ marginTop: 14 }}>{itemRows}</div>
            {mode === 'sorted' && !readOnly && (
              <ReasonField id={`gv-fd-sorted-${t.id}`} label="Note (optional)" value={text} onChange={setText} />
            )}
            {err && <p className="gv-st-err" role="alert">{err}</p>}
            {mode === 'sorted' && !readOnly ? sortedButton : <Actions readOnly={readOnly} onSkip={onSkip}>{sortedButton}</Actions>}
          </>
        );

      case 'stripe_refund_to_match': {
        const target = t.amount_cents ?? 0;
        // A partial refund (match_stripe_refund): ONE ticked item paid more than the refund is recorded as a
        // partial refund of it, and the item stays paid at the lower price.
        const exact = ticked.size > 0 && tickedTotal === target;
        const partial = ticked.size === 1 && target > 0 && tickedTotal > target;
        const canMatch = exact || partial;
        return (
          <>
            <p className="gv-fd-sect">Refund to match</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.35 }}>
              A refund of {cents(target, cur)} was made in your Stripe dashboard. Tick the items it was for
            </p>
            {t.person_name && <p className="gv-fd-note" style={{ marginTop: 6 }}>Paid by {t.person_name}</p>}
            <div className="gv-fd-rows" style={{ marginTop: 14 }}>
              {cardItems.length === 0 ? (
                <p className="gv-fd-note" style={{ padding: '10px 0' }}>No items from that card payment could be found</p>
              ) : cardGroups.map(g => {
                // One row per group (prompt 68): the box ticks the first k of its items (k = the stepper, else all).
                const ids = g.items.map(i => i.invoice_id);
                const k = Math.max(1, Math.min(g.count, counts[g.key] ?? g.count));
                const anyTicked = ids.some(id => ticked.has(id));
                const tickFirst = (n: number) => {
                  const next = new Set(ticked);
                  ids.forEach((id, idx) => { if (idx < n) next.add(id); else next.delete(id); });
                  setTicked(next);
                  setErr('');
                };
                const forLine = sharedFor(g.items);
                return (
                  <label key={g.key} className="gv-fd-check">
                    <input
                      type="checkbox"
                      checked={anyTicked}
                      disabled={readOnly || busy || mode === 'match'}
                      onChange={e => tickFirst(e.target.checked ? k : 0)}
                    />
                    {!readOnly && mode !== 'match' && g.count > 1 && (
                      <CountStepper value={k} max={g.count} label={`How many ${g.name} to tick`}
                        onChange={n => { setCounts(c => ({ ...c, [g.key]: n })); if (anyTicked) tickFirst(n); }} />
                    )}
                    <span className="gv-fd-row-label" style={{ flex: 1 }}>
                      {groupLabel(g)}{forLine ? <small style={{ display: 'block', fontSize: 12.5, color: '#5A5046' }}>{forLine}</small> : null}
                    </span>
                    <span className="gv-fd-row-amt">{cents(g.total, cur)}</span>
                  </label>
                );
              })}
            </div>
            <p className="gv-fd-note" style={{ marginTop: 10, fontVariantNumeric: 'tabular-nums' }} aria-live="polite">
              {partial
                ? `Ticked ${cents(tickedTotal, cur)} · ${cents(target, cur)} will be recorded as a partial refund, the rest stays paid`
                : ticked.size > 1 && !exact
                ? `Tick the items that add up to ${cents(target, cur)}, or one item it was part of`
                : `Ticked ${cents(tickedTotal, cur)} of ${cents(target, cur)}`}
            </p>
            {err && <p className="gv-st-err" role="alert">{err}</p>}
            {mode === 'match' && !readOnly && canMatch ? (
              <ConfirmInPlace question="Match this refund"
                line={partial
                  ? `${cents(target, cur)} is recorded as a partial refund of the item you ticked, and the rest stays paid.`
                  : `${cents(target, cur)} is recorded as refunded for the items you ticked.`}
                busy={busy} busyLabel="Matching" onConfirm={() => { void match(); }} onBack={() => { setMode('none'); setErr(''); }} />
            ) : (
              <Actions readOnly={readOnly} onSkip={onSkip}>
                <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { setMode('match'); setErr(''); }} disabled={busy || !canMatch}>Match</button>
              </Actions>
            )}
          </>
        );
      }

      case 'dispute': {
        const status = DISPUTE_STATUS[str(t.payload?.status)] ?? 'Open';
        const reason = DISPUTE_REASON[str(t.payload?.reason)] ?? 'Another reason';
        return (
          <>
            <p className="gv-fd-sect">Dispute</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
              {t.person_name || 'A payer'} disputed a card payment of {cents(t.amount_cents ?? 0, cur)}
            </p>
            <div className="gv-fd-rows" style={{ marginTop: 14 }}>
              <Row label="Status" amount={status} />
              <Row label="Their reason" amount={reason} />
            </div>
            {cardRows.length > 0 && (
              <>
                <p className="gv-fd-sect" style={{ marginTop: 14 }}>The payment covered</p>
                <div className="gv-fd-rows">{cardRows}</div>
              </>
            )}
            <p className="gv-fd-note" style={{ marginTop: 12 }}>Stripe decides disputes. Answer it in your Stripe dashboard. If you lose, these items go back to owed</p>
            <Actions readOnly={false} onSkip={onSkip} />
          </>
        );
      }

      case 'refund_due':
      default:
        return (
          <>
            <p className="gv-fd-sect">Refund due</p>
            <Who name={t.person_name} email={t.person_email} />
            <p style={{ margin: '12px 0 0', fontSize: 16, fontWeight: 700 }}>
              They moved to a cheaper ticket. {cents(Math.abs(t.amount_cents ?? 0), cur)} is due back to them
            </p>
            {t.note && <p className="gv-fd-note" style={{ marginTop: 8, overflowWrap: 'anywhere' }}>{t.note}</p>}
            {items.length > 0 && <div className="gv-fd-rows" style={{ marginTop: 14 }}>{itemRowsWithPay}</div>}
            {mode !== 'sorted' && !readOnly && (
              <RefundDifference
                todoId={t.id}
                conferenceId={conferenceId}
                amountLabel={cents(Math.abs(t.amount_cents ?? 0), cur)}
                byCard={items.some(i => i.paid_by_card)}
                onDone={onDone}
              />
            )}
            {mode === 'sorted' && !readOnly && (
              <ReasonField id={`gv-fd-due-${t.id}`} label="Note (optional)" value={text} onChange={setText} />
            )}
            {err && <p className="gv-st-err" role="alert">{err}</p>}
            {mode === 'sorted' && !readOnly ? sortedButton : <Actions readOnly={readOnly} onSkip={onSkip}>{sortedButton}</Actions>}
          </>
        );
    }
  })();

  // A money to-do fills its pop-up (gv-fd-mid gv-fd-fit, prompt 104) with bigger type and buttons.
  return <div className="gv-fd-todo-body">{body}</div>;
}

// ── Refund the difference (prompt 94) ──────────────────────────────────────
// A move to a cheaper ticket: only the difference goes back, the ticket stays
// paid at the new price, the payer is emailed and the to-do closes, all on
// the server. By card it goes through refund-items; any other way, the
// organizer sends it themselves and records it here.

const DIFF_METHODS: { v: ManualMethod; label: string }[] = [
  { v: 'bank_transfer', label: 'Bank transfer' },
  { v: 'cash', label: 'Cash' },
  { v: 'other', label: 'Other' },
];

function RefundDifference({ todoId, conferenceId, amountLabel, byCard, onDone }: {
  todoId: string; conferenceId: string; amountLabel: string; byCard: boolean; onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<ManualMethod | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  // The manual form's last press asks in place first (it also says when no proof is attached).
  const [confirming, setConfirming] = useState(false);
  const [err, setErr] = useState('');
  const [methodErr, setMethodErr] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const { busy, run } = useBusy();

  const go = () => run(async () => {
    setErr('');
    if (byCard) {
      const r = await refundDifferenceByCard(todoId);
      if (!r.ok) { setErr(r.error); return; }
      notifyOk(`${amountLabel} is on its way back to their card`, 'financials');
      onDone();
      return;
    }
    if (!method) { setMethodErr('Choose how you sent the money back.'); setConfirming(false); return; }
    let path: string | null = null;
    if (file) {
      const up = await uploadRefundProof(conferenceId, file);
      if ('error' in up) { setErr(up.error); return; }
      path = up.path;
    }
    const r = await recordRefundDifference(todoId, method, path, note);
    if (!r.ok) {
      if (r.field === 'method') setMethodErr(r.error); else setErr(r.error);
      setConfirming(false);
      return;
    }
    notifyOk(`Refund of ${amountLabel} recorded`, 'financials');
    onDone();
  });

  if (!open) {
    return (
      <div style={{ marginTop: 16 }}>
        <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setOpen(true)}>
          Refund the difference ({amountLabel})
        </button>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 16, padding: 16, borderRadius: 14, background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {!byCard && (
        <>
          <p className="gv-fd-note">Send {amountLabel} back yourself first, then record it here</p>
          <div>
            <span className="gv-fd-label" id={`gv-rd-how-${todoId}`}>How did you send it?</span>
            <div className="gv-fd-seg" role="radiogroup" aria-labelledby={`gv-rd-how-${todoId}`}>
              {DIFF_METHODS.map(m => (
                <button key={m.v} type="button" role="radio" aria-checked={method === m.v} disabled={busy}
                  onClick={() => { setMethod(m.v); setMethodErr(''); }}>{m.label}</button>
              ))}
            </div>
            {methodErr && <p className="gv-st-err" role="alert">{methodErr}</p>}
          </div>
          <div>
            <span className="gv-fd-label">Proof of the refund (optional)</span>
            <input ref={fileRef} type="file" accept="image/*,application/pdf" className="sr-only"
              onChange={e => {
                const f = e.target.files?.[0] ?? null;
                if (!f) { setFile(null); return; }
                const problem = proofFileProblem(f);
                if (problem) { setErr(problem); return; }
                setErr(''); setFile(f);
              }} />
            {file ? (
              <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 14 }}>
                <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{file.name}</span>
                <button type="button" className="gv-st-link" disabled={busy} onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }}>Remove</button>
              </div>
            ) : (
              <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => fileRef.current?.click()}>Attach a file</button>
            )}
          </div>
          <div>
            <label className="gv-fd-label" htmlFor={`gv-rd-note-${todoId}`}>Note (optional)</label>
            <textarea id={`gv-rd-note-${todoId}`} className="gv-fd-text" style={{ minHeight: 64 }} maxLength={500} value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
          </div>
        </>
      )}
      {err && <p className="gv-st-err" role="alert">{err}</p>}
      {byCard ? (
        <ConfirmInPlace question="Refund the difference" line={`${amountLabel} goes back to their card through Stripe.`}
          busy={busy} busyLabel="Refunding" onConfirm={() => { void go(); }} onBack={() => { setOpen(false); setErr(''); }} />
      ) : confirming && method ? (
        <ConfirmInPlace question="Record this refund"
          line={`You sent ${amountLabel} back ${method === 'other' ? 'another way' : `by ${method === 'cash' ? 'cash' : 'bank transfer'}`}${file ? '' : ', with no proof attached'}.`}
          busy={busy} busyLabel="Recording" onConfirm={() => { void go(); }} onBack={() => { setConfirming(false); setErr(''); }} />
      ) : (
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" className="gv-st-btn gv-st-forest" disabled={busy}
            onClick={() => { setErr(''); if (!method) { setMethodErr('Choose how you sent the money back.'); return; } setConfirming(true); }}>
            Record refund
          </button>
          <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => { setOpen(false); setConfirming(false); setErr(''); }}>Back</button>
        </div>
      )}
    </div>
  );
}
