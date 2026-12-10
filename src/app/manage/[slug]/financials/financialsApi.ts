// financialsApi.ts — every read and write of the Financials dashboard (1 Oct 2026).
//
// Reads:  financials_dashboard, money_things_to_do (money_things_to_do_count is
//         the rail badge's, read in the manage layout)
// Writes: review_proof, close_money_todo, match_stripe_refund,
//         record_manual_refund, and the refund-items edge function.
//
// Every write is a VERIFIED write: a transport error, ok:false, or nothing
// returned is a failure, shown as the server's own sentence (plainOrFallback)
// or a plain fallback, and nothing on screen changes. All amounts are minor
// units (cents) in the stated currency.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback, UserFacingError } from '@/lib/friendlyError';
import { extractFunctionErrorMessage } from '@/lib/payments';
import { formatCents } from './shared';

export type MoneyKind = 'role_fee' | 'pledge_spot' | 'advisor_spot' | 'app_fee' | 'addon' | 'surcharge';
export const KIND_ORDER: MoneyKind[] = ['role_fee', 'pledge_spot', 'advisor_spot', 'app_fee', 'addon', 'surcharge'];
export const KIND_NAME: Record<MoneyKind, string> = {
  role_fee: 'Tickets',
  pledge_spot: 'Delegate tickets',
  advisor_spot: 'Advisor tickets',
  app_fee: 'Registration fee',
  addon: 'Add-ons',
  surcharge: 'Ticket differences',
};
export function kindName(k: string): string {
  return (KIND_NAME as Record<string, string>)[k] ?? 'Other';
}

export type ByKind = Partial<Record<MoneyKind, number>>;

export interface FinancialsDashboard {
  currency: string;
  received: {
    total_cents: number; card_cents: number; card_count: number; manual_cents: number; manual_count: number;
    refunded_cents: number; refunded_count: number; by_kind: ByKind;
  };
  outstanding: { total_cents: number; items: number; people: number; by_kind: ByKind; unclaimed_cents: number; unclaimed_items: number };
  in_review: { total_cents: number; count: number };
  not_charged: { covered_people: number; waived_cents: number; waived_items: number; aid_cents: number; aid_people: number };
  other_currencies: string[];
  todo_count: number;
  people_billed: number;
  settings: {
    payment_method: 'stripe' | 'manual' | null;
    connect_status: string | null;
    platform_collects: boolean;
    has_external_url: boolean;
    /** Prompt 106: "It's free" in the wizard; a QR uploaded; bank details saved; the manual kind. */
    is_free?: boolean;
    has_qr?: boolean;
    has_bank?: boolean;
    manual_kind?: 'link' | 'qr' | 'bank' | 'in_person' | 'phone' | null;
    /** Prompt 114: the conference has payment instructions (what in-person payment needs). */
    has_instructions?: boolean;
    registration_fee: null | { label: string | null; amount_cents: number; currency: string; applies_to: string | null; independents_pay?: boolean; active: boolean };
    addons_active: number; addons_sold: number; vouchers_active: number; vouchers_used: number;
  };
}

export interface ProofItem {
  invoice_id: string; label: string; kind: string; amount_cents: number;
  /** Who the line is for. On a delegation or advisor ticket (pledge_spot, advisor_spot) the person that
   *  ticket covers by the delegation's cover rule, null when it covers nobody yet (prompt 87). */
  for_name: string | null;
  /** The application a delegation or advisor ticket covers, null when nobody yet (prompt 87). */
  covers_application_id?: string | null;
}
export interface ProofThing {
  kind: 'proof';
  batch_id: string;
  payer_name: string | null;
  payer_email: string | null;
  delegation: string | null;
  total_cents: number;
  currency: string;
  proof_path: string | null;
  proof_is_pdf: boolean;
  replaced_count: number;
  uploaded_at: string;
  items: ProofItem[];
  /** Prompt 114: an in-person payment finished without a file. */
  no_proof?: boolean;
  /** Prompt 31: the payment method it was paid through, null when the conference has one method. */
  payment_way_name?: string | null;
  /** The manual kind of the method used (money_things_to_do, prompt 12): link, bank, qr, phone, in_person. */
  payment_way_kind?: string | null;
  /** The payer's own application at this conference (prompt 72), or null. */
  payer_app?: { id: string; status: string; role: string; society_id: string | null } | null;
}

export type TodoKind = 'refund_request' | 'refund_not_received' | 'stripe_refund_to_match' | 'dispute' | 'refund_due';
export interface TodoItem { invoice_id: string; label: string; kind: string; amount_cents: number; paid_cents: number; status: string; paid_by_card: boolean }
export interface CardItem { invoice_id: string; label: string; kind: string; net_cents: number; for_name: string | null }
export interface TodoThing {
  id: string;
  kind: TodoKind;
  status: string;
  application_id: string | null;
  invoice_ids: string[] | null;
  amount_cents: number | null;
  currency: string | null;
  stripe_ref: string | null;
  payload: Record<string, unknown> | null;
  note: string | null;
  created_at: string;
  person_name: string | null;
  person_email: string | null;
  items: TodoItem[];
  card_items?: CardItem[];
}

/** Prompt 114: the payment setup is missing or incomplete (upcoming or undated, never free conferences). */
export interface SetupThing { kind: string; message: string }

/** A special fee whose rule broke (prompt 63): its question or answer was deleted or changed, so it matches nobody. */
export interface SpecialFeeFix {
  fee_id: string; fee_name: string; role: string; question: string | null; answer: string | null;
  reason: string; changed_at: string | null;
}
/** A two-payment plan whose second payment failed while the ticket is still open (prompt 63). */
export interface PlanFailure {
  plan_id: string; application_id: string; invoice_id: string; person_name: string | null; person_email: string | null;
  second_cents: number; currency: string; failed_at: string | null;
}

export interface ThingsToDo {
  proofs: ProofThing[]; todos: TodoThing[]; setup: SetupThing | null;
  special_fee_fixes: SpecialFeeFix[]; plan_failures: PlanFailure[];
}

/** A refundable item, as the refund dialog takes it (kept general for Invoices). */
export interface RefundItem { invoice_id: string; label: string; amount_cents: number; paid_by_card: boolean }

async function client() {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError('Your session has expired. Please sign in again.');
  return c;
}

/** A write's answer: ok, or the sentence to show (and the field it is about). */
export type WriteResult = { ok: true; data: Record<string, unknown> } | { ok: false; error: string; field?: string; partial?: boolean };

async function rpcWrite(fn: string, args: Record<string, unknown>, fallback: string): Promise<WriteResult> {
  try {
    const c = await client();
    const { data, error } = await c.rpc(fn, args);
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) {
      return { ok: false, error: plainOrFallback(a?.error ?? a?.message, fallback), field: typeof a?.field === 'string' ? a.field : undefined };
    }
    return { ok: true, data: a };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** One person a delegation's tickets may cover (delegation_cover, the leader card's read). */
export interface CoverMember { application_id: string; name: string; role: string; status: string; covered: boolean; picked: boolean }
export interface DelegationCover { mode: string | null; tickets: number; covered: number; unassigned: number; members: CoverMember[] }

/** The delegation's tickets and who they cover now, members in cover (join) order (prompt 77). Null when it cannot be read. */
export async function readDelegationCover(societyId: string): Promise<DelegationCover | null> {
  try {
    const c = await client();
    const { data, error } = await c.rpc('delegation_cover', { p_society_id: societyId });
    const a = (data ?? null) as Record<string, unknown> | null;
    if (error || !a || a.ok !== true) return null;
    return {
      mode: typeof a.mode === 'string' ? a.mode : null,
      tickets: Number(a.tickets) || 0,
      covered: Number(a.covered) || 0,
      unassigned: Number(a.unassigned) || 0,
      members: Array.isArray(a.members) ? (a.members as CoverMember[]) : [],
    };
  } catch {
    return null;
  }
}

/** Which of these invoices are delegation tickets (pledge_spot) and the ONE delegation they belong to (prompt 77).
 *  Null when none is a delegation ticket, when they span several delegations, or when it cannot be read. */
export async function readRefundDelegation(invoiceIds: string[]): Promise<{ societyId: string; ticketIds: string[] } | null> {
  if (invoiceIds.length === 0) return null;
  try {
    const c = await client();
    const { data, error } = await c.from('invoices')
      .select('id, kind, application:applications!invoices_application_id_fkey (society_id)')
      .in('id', invoiceIds);
    if (error || !data) return null;
    const tickets = (data as unknown as { id: string; kind: string; application: { society_id: string | null } | { society_id: string | null }[] | null }[])
      .filter(r => r.kind === 'pledge_spot');
    const societies = new Set(tickets.map(r => (Array.isArray(r.application) ? r.application[0] : r.application)?.society_id ?? null));
    if (tickets.length === 0 || societies.size !== 1) return null;
    const societyId = [...societies][0];
    return societyId ? { societyId, ticketIds: tickets.map(r => r.id) } : null;
  } catch {
    return null;
  }
}

/** After delegation tickets are refunded: the delegation covers exactly these people, in this order (prompt 77). */
export function setCoverAfterRefund(societyId: string, keep: string[]) {
  return rpcWrite('organiser_set_cover_after_refund', { p_society_id: societyId, p_keep: keep },
    'The cover could not be updated. Try again in a moment.');
}

export async function readDashboard(conferenceId: string): Promise<FinancialsDashboard> {
  const c = await client();
  const { data, error } = await c.rpc('financials_dashboard', { p_conference_id: conferenceId });
  if (error) throw error;
  const a = (data ?? {}) as Record<string, unknown>;
  if (a.ok !== true) throw new UserFacingError(plainOrFallback(a.error, 'Your Financials could not be read. Try again in a moment.'));
  return a as unknown as FinancialsDashboard;
}

export async function readThingsToDo(conferenceId: string): Promise<ThingsToDo> {
  const c = await client();
  const { data, error } = await c.rpc('money_things_to_do', { p_conference_id: conferenceId });
  if (error) throw error;
  const a = (data ?? {}) as Record<string, unknown>;
  if (a.ok !== true) throw new UserFacingError(plainOrFallback(a.error, 'Your things to do could not be read. Try again in a moment.'));
  return {
    proofs: Array.isArray(a.proofs) ? (a.proofs as ProofThing[]) : [],
    todos: Array.isArray(a.todos) ? (a.todos as TodoThing[]) : [],
    setup: a.setup && typeof a.setup === 'object' && !Array.isArray(a.setup) && typeof (a.setup as SetupThing).message === 'string'
      ? { kind: String((a.setup as SetupThing).kind ?? ''), message: (a.setup as SetupThing).message }
      : null,
    special_fee_fixes: Array.isArray(a.special_fee_fixes) ? (a.special_fee_fixes as SpecialFeeFix[]) : [],
    plan_failures: Array.isArray(a.plan_failures) ? (a.plan_failures as PlanFailure[]) : [],
  };
}

export function reviewProof(batchId: string, approve: boolean, reason?: string) {
  return rpcWrite('review_proof', { p_batch_id: batchId, p_approve: approve, p_reason: reason ?? null },
    approve ? 'This proof could not be accepted. Try again in a moment.' : 'This proof could not be denied. Try again in a moment.');
}

export function closeMoneyTodo(todoId: string, outcome: 'done' | 'dismissed', note?: string) {
  return rpcWrite('close_money_todo', { p_todo_id: todoId, p_outcome: outcome, p_note: note?.trim() || null },
    'This could not be saved. Try again in a moment.');
}

export function matchStripeRefund(todoId: string, invoiceIds: string[]) {
  return rpcWrite('match_stripe_refund', { p_todo_id: todoId, p_invoice_ids: invoiceIds },
    'The refund could not be matched. Try again in a moment.');
}

export function recordManualRefund(invoiceIds: string[], method: 'bank_transfer' | 'cash' | 'other', proofPath: string | null, note: string, todoId?: string) {
  return rpcWrite('record_manual_refund', {
    p_invoice_ids: invoiceIds, p_method: method, p_proof_path: proofPath, p_note: note.trim() || null, p_todo_id: todoId ?? null,
  }, 'The refund could not be recorded. Try again in a moment.');
}

/** refund-items: card items back through Stripe (Stripe keeps its fee). */
export async function refundCardItems(invoiceIds: string[], reason: string, todoId?: string): Promise<WriteResult> {
  const fallback = 'The refund could not be sent. Try again in a moment.';
  try {
    const c = await client();
    const { data, error } = await c.functions.invoke('refund-items', {
      body: { invoiceIds, reason: reason.trim() || null, todoId: todoId ?? null },
    });
    if (error) return { ok: false, error: plainOrFallback(await extractFunctionErrorMessage(error), fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) {
      // One Stripe refund per card payment: some can land while another fails.
      const refunds = Array.isArray(a?.refunds) ? (a!.refunds as Array<{ error?: string }>) : [];
      const partial = refunds.some((r) => !r.error);
      const msg = plainOrFallback(a?.error, fallback);
      return partial
        ? { ok: false, partial: true, error: `Some of these were refunded, but not all. ${msg}` }
        : { ok: false, error: msg };
    }
    return { ok: true, data: a };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** A signed link to a proof in payment-proofs, good for 5 minutes. */
export async function signedProofUrl(path: string): Promise<string | null> {
  try {
    const c = await client();
    const { data, error } = await c.storage.from('payment-proofs').createSignedUrl(path, 300);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/** Uploads a refund proof to payment-proofs/<conference>/refunds/ and returns its path. */
export async function uploadRefundProof(conferenceId: string, file: File): Promise<{ path: string } | { error: string }> {
  try {
    const c = await client();
    const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80) || 'proof';
    const path = `${conferenceId}/refunds/${Date.now()}-${safe}`;
    const { error } = await c.storage.from('payment-proofs').upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (error) return { error: friendlyError(error, 'The proof could not be uploaded. Try again, or record the refund without it.') };
    return { path };
  } catch (e) {
    return { error: friendlyError(e, 'The proof could not be uploaded. Try again, or record the refund without it.') };
  }
}

/** Minor units as money in a currency, for amounts that are not converted. */
export function cents(value: number | null | undefined, currency: string): string {
  return formatCents(value, currency);
}

/** Tells the rail badge to re-read after a money action. */
export function notifyMoneyTodoChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('gv-financials-todo-changed'));
}

// ── Marking paid and unpaid (prompt 93) ────────────────────────────────────
// The ONE way an organizer records money that came in outside Gavelling, and
// takes it back: used by the Invoices page and the Applications page alike.
// mark_invoices_paid writes a manual payment line per item, settles it (the
// delegation pool and coverage follow on the server) and emails each payer one
// itemized receipt. mark_invoices_unpaid adds a minus line per manual payment
// and reopens the items; it refuses card-paid items. Nothing on the client
// writes applications.payment_status.

export type ManualMethod = 'bank_transfer' | 'cash' | 'other';

export function markInvoicesPaid(invoiceIds: string[], method: ManualMethod, note: string, proofPath: string | null) {
  return rpcWrite('mark_invoices_paid', {
    p_invoice_ids: invoiceIds, p_method: method, p_note: note.trim() || null, p_proof_path: proofPath,
  }, 'These could not be marked paid. Try again in a moment.');
}

export function markInvoicesUnpaid(invoiceIds: string[], note: string) {
  return rpcWrite('mark_invoices_unpaid', { p_invoice_ids: invoiceIds, p_note: note.trim() || null },
    'These could not be marked unpaid. Try again in a moment.');
}

/** Uploads a proof attached while marking paid to payment-proofs/<conference>/marked/. */
export async function uploadMarkedProof(conferenceId: string, file: File): Promise<{ path: string } | { error: string }> {
  const fallback = 'The proof could not be uploaded. Try again, or mark them paid without it.';
  try {
    const c = await client();
    const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80) || 'proof';
    const path = `${conferenceId}/marked/${Date.now()}-${safe}`;
    const { error } = await c.storage.from('payment-proofs').upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (error) return { error: friendlyError(error, fallback) };
    return { path };
  } catch (e) {
    return { error: friendlyError(e, fallback) };
  }
}

/** An image or a PDF, up to 10 MB: the one rule for every proof an organizer attaches. */
export function proofFileProblem(f: File): string | null {
  const ok = f.type.startsWith('image/') || f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  if (!ok) return 'Attach an image or a PDF.';
  if (f.size > 10 * 1024 * 1024) return 'That file is over 10 MB. Attach a smaller one.';
  return null;
}

// ── Refunding the difference after a move to a cheaper ticket (prompt 94) ──
// The server keeps the ticket paid and drops its price to the new role's,
// refunds only the difference, emails the payer and closes the to-do.

/** Card-paid ticket: refund-items with { todoId, difference: true }. */
export async function refundDifferenceByCard(todoId: string): Promise<WriteResult> {
  const fallback = 'The refund could not be sent. Try again in a moment.';
  try {
    const c = await client();
    const { data, error } = await c.functions.invoke('refund-items', { body: { todoId, difference: true } });
    if (error) return { ok: false, error: plainOrFallback(await extractFunctionErrorMessage(error), fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) return { ok: false, error: plainOrFallback(a?.error, fallback) };
    return { ok: true, data: a };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** Any other way the ticket was paid: the organizer sent it, now records it. */
export function recordRefundDifference(todoId: string, method: ManualMethod, proofPath: string | null, note: string) {
  return rpcWrite('record_refund_difference', {
    p_todo_id: todoId, p_method: method, p_proof_path: proofPath, p_note: note.trim() || null,
  }, 'The refund could not be recorded. Try again in a moment.');
}
