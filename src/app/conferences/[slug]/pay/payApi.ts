// payApi.ts — the /pay page's reads and writes (prompt 95).
//
// my_pay_overview is the ONE read of what the signed-in person pays: the items
// on their OWN applications only (since 8 Oct 2026 a delegation's tickets and
// registration fee belong to the leader who bought them), each with a state in
// words, the payments as receipts, totals, and for leaders `delegation`: what
// every leader of the delegation has requested.
// Card payments run inside Gavelling through create-checkout's embedded path;
// the Stripe webhook settles the items a few seconds after the payment, so
// the page waits for it (see useSettleWait in CardPayPopup).

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback, UserFacingError } from '@/lib/friendlyError';
import { extractFunctionErrorMessage } from '@/lib/payments';
import { moneyDate } from '@/lib/moneyDate';

export type ItemState =
  | 'unpaid' | 'started' | 'in_review' | 'paid' | 'rejected' | 'refunded'
  | 'disputed' | 'refund_requested' | 'covered' | 'waived'
  /** Two-part payment (prompt 64): payment 2 is booked on the saved card. Not payable, not owed. */
  | 'scheduled'
  /** Refunded in full and closed (prompt 104): a ticket or add-on the owner's
   *  refund rule cancelled. Not payable, not owed, listed under Refunded. */
  | 'refund_closed';

export interface PayItem {
  invoice_id: string;
  label: string;
  kind: string;
  amount_cents: number;
  paid_cents: number;
  due_cents: number;
  aid_cents: number;
  currency: string;
  status: string;
  state: ItemState;
  rejected: { reason: string | null; at: string } | null;
  refund: { at: string; method: string | null; note: string | null; proof_path: string | null; amount_cents: number } | null;
  not_received_reported: boolean;
  payment_key: string | null;
  paid_by_card: boolean;
  for_name: string | null;
  owner_is_me: boolean;
  payable: boolean;
  removable: boolean;
  can_request_refund: boolean;
  /** Waived or covered items (prompt 102): the ticket's real name, its price today and who took it off. */
  not_charged?: { label: string; cents: number; by: 'organizers' | 'delegation' } | null;
  /** State 'scheduled': payment 2's amount and its date (ISO). */
  scheduled?: { cents: number; on: string } | null;
}

export interface PayPayment {
  key: string;
  at: string;
  how: 'card' | 'proof' | 'marked';
  total_cents: number;
  /** refunded_cents + undone_cents; kept for older readers. */
  returned_cents: number;
  /** Refunds and disputes only: money that really went back (prompt 105). */
  refunded_cents?: number;
  /** Mark unpaid only: the organizers undid a record and no money moved. Never a refund. */
  undone_cents?: number;
  currency: string;
  items: { invoice_id: string; label: string; amount_cents: number }[];
  /** The refunds made against this payment (prompt 109). document_id is the latest refund receipt made for it, or null. */
  refunds?: PayRefund[];
}

/** One refund of a payment (prompt 109). `key` is the refund payment's id, what a refund receipt is made from. */
export interface PayRefund { key: string; at: string; amount_cents: number; label: string; method: string | null; document_id: string | null }

/** One delegation the caller leads (prompt 101): what every leader has requested, and who is in it now. */
export interface PayDelegation {
  society_id: string;
  name: string | null;
  delegate_tickets: number;
  advisor_tickets: number;
  delegates: number;
  advisors: number;
  leaders: { name: string | null; role: string; is_me: boolean; delegate_tickets: number; advisor_tickets: number }[];
  /** Prompt 99: the delegation's one Expected size, how many the caller pays for under Some, and who holds the tickets. */
  expected_size?: number | null;
  cover_count?: number | null;
  holder_name?: string | null;
  holder_is_me?: boolean | null;
}

/** An extra payment method payers can pick (prompt 31). Its phone number is read on its own (payment_way_phone). */
export interface PayWay {
  id: string;
  name: string;
  manual_kind: 'link' | 'qr' | 'bank' | 'in_person' | 'phone';
  payment_url: string | null;
  instructions: string | null;
  qr_path: string | null;
  bank: { account_name?: string; account_number?: string; swift?: string; bank_name?: string; reference?: string } | null;
}

export interface PayOverview {
  conference: {
    id: string; slug: string; acronym: string | null; full_name: string; currency: string;
    method: 'stripe' | 'manual' | null; manual_kind: 'link' | 'qr' | 'bank' | 'in_person' | 'phone' | null;
    payment_url: string | null; instructions: string | null; qr_path: string | null;
    bank: { account_name?: string; account_number?: string; swift?: string; bank_name?: string; reference?: string } | null;
    ready: boolean; aid_open: boolean; contact_email: string | null;
    /** Several payment methods (prompt 31): the main method's name, and the extra usable methods ([] for most conferences). */
    main_name: string | null;
    ways: PayWay[];
  };
  me: { application_id: string; role: string; status: string; payment_status: string; society_id: string | null; delegation: string | null; is_leader: boolean }[];
  items: PayItem[];
  payments: PayPayment[];
  totals: { owed_cents: number; paid_cents: number; in_review_cents: number; paid_cents_in_currency?: number; other_currencies?: string[]; scheduled_cents?: number };
  /** null, or one entry per delegation the caller leads. */
  delegation: PayDelegation[] | null;
}

export async function readPayOverview(conferenceId: string): Promise<PayOverview> {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError('Your session has expired. Please sign in again.');
  const { data, error } = await c.rpc('my_pay_overview', { p_conference_id: conferenceId });
  if (error) throw error;
  const a = (data ?? {}) as Record<string, unknown>;
  if (a.ok !== true) throw new UserFacingError(plainOrFallback(a.error, 'Your payments could not be read. Try again in a moment.'));
  const conf = (a.conference ?? {}) as PayOverview['conference'];
  return {
    conference: { ...conf, main_name: typeof conf.main_name === 'string' ? conf.main_name : null, ways: Array.isArray(conf.ways) ? conf.ways : [] },
    me: Array.isArray(a.me) ? (a.me as PayOverview['me']) : [],
    items: Array.isArray(a.items) ? (a.items as PayItem[]) : [],
    payments: Array.isArray(a.payments) ? (a.payments as PayPayment[]) : [],
    totals: (a.totals as PayOverview['totals']) ?? { owed_cents: 0, paid_cents: 0, in_review_cents: 0 },
    delegation: Array.isArray(a.delegation) ? (a.delegation as PayDelegation[]) : null,
  };
}

export type Result = { ok: true } | { ok: false; error: string };

/** A delegate or advisor ticket the leader added: remove_pledged_spot_invoice. */
export async function removePledgedTicket(invoiceId: string): Promise<Result> {
  const fallback = 'This could not be removed. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data, error } = await c.rpc('remove_pledged_spot_invoice', { p_invoice_id: invoiceId });
    const r = data as { ok?: boolean; error?: string } | null;
    if (error || !r?.ok) return { ok: false, error: r?.error ? plainOrFallback(r.error, fallback) : friendlyError(error, fallback) };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** An add-on: set_addon_selection with every OTHER unpaid add-on kept as it is. */
export async function removeAddon(applicationId: string, invoiceId: string): Promise<Result> {
  const fallback = 'This add-on could not be removed. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data: rows, error: readErr } = await c
      .from('invoices')
      .select('id, config_id, quantity, status')
      .eq('application_id', applicationId)
      .eq('kind', 'addon')
      .in('status', ['open', 'partial']);
    if (readErr) return { ok: false, error: friendlyError(readErr, fallback) };
    const keep = ((rows ?? []) as { id: string; config_id: string | null; quantity: number | null }[])
      .filter(r => r.id !== invoiceId && r.config_id)
      .map(r => ({ addon_id: r.config_id as string, quantity: r.quantity || 1 }));
    const { data, error } = await c.rpc('set_addon_selection', { p_application_id: applicationId, p_selections: keep });
    const r = data as { ok?: boolean; error?: string } | null;
    if (error || (r && r.ok === false)) return { ok: false, error: r?.error ? plainOrFallback(r.error, fallback) : friendlyError(error, fallback) };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

export type CheckoutAnswer =
  | { ok: true; embedded: true; clientSecret: string; sessionId: string; stripeAccount: string | null }
  | { ok: true; embedded: false; url: string }
  | { ok: false; error: string };

/** create-checkout's invoiceIds path; embedded when a publishable key exists.
 *  `applicationId`: a Pay when they apply application (apply/finish), so the
 *  checkout can add the Gavelling Credit line; /pay never sends it. */
export async function startCheckout(invoiceIds: string[], embedded: boolean, applicationId?: string): Promise<CheckoutAnswer> {
  const fallback = "We couldn't open the card payment. Try again in a moment.";
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const body: Record<string, unknown> = embedded ? { invoiceIds, embedded: true } : { invoiceIds };
    if (applicationId) body.applicationId = applicationId;
    const { data, error } = await c.functions.invoke('create-checkout', { body });
    if (error) return { ok: false, error: plainOrFallback(await extractFunctionErrorMessage(error), fallback) };
    const r = data as { ok?: boolean; url?: string; client_secret?: string; session_id?: string; stripe_account?: string | null; error?: string } | null;
    if (!r?.ok) return { ok: false, error: plainOrFallback(r?.error, fallback) };
    if (embedded && r.client_secret) {
      return { ok: true, embedded: true, clientSecret: r.client_secret, sessionId: r.session_id ?? '', stripeAccount: r.stripe_account ?? null };
    }
    if (r.url) return { ok: true, embedded: false, url: r.url };
    return { ok: false, error: fallback };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

export const KIND_GROUP: Record<string, string> = {
  role_fee: 'Tickets',
  pledge_spot: 'Delegate tickets',
  advisor_spot: 'Advisor tickets',
  app_fee: 'Registration fee',
  addon: 'Add-ons',
  surcharge: 'Ticket differences',
};
export const KIND_ORDER = ['role_fee', 'pledge_spot', 'advisor_spot', 'app_fee', 'addon', 'surcharge'];

const formatters = new Map<string, Intl.NumberFormat>();
/** Minor units in a currency, with separators in the reader's locale. */
export function money(cents: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  const amount = (cents || 0) / 100;
  const whole = Math.abs(amount - Math.round(amount)) < 0.005;
  const key = `${cur}:${whole ? 0 : 1}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(undefined, whole
        ? { style: 'currency', currency: cur, maximumFractionDigits: 0, minimumFractionDigits: 0 }
        : { style: 'currency', currency: cur });
    } catch {
      return `${cur} ${amount.toFixed(2)}`;
    }
    formatters.set(key, f);
  }
  return f.format(amount);
}

/** "9 Dec 2026" in UTC (prompt 80). */
export function shortDate(iso: string | null | undefined): string {
  return moneyDate(iso);
}

// ── Discount codes at checkout (prompt 107) ─────────────────────────────────
// Behind store_flags.fin_checkout_vouchers: checkout_discounts_available is
// false while it is off, and nothing about codes is drawn. A % code comes off
// every ticked item; a fixed code comes off the total once, spread over the
// items. Items that already carry a voucher are not discounted again (their
// labels come back in `skipped`). Ticket vouchers (VoucherPanel) are separate.

export interface DiscountQuote {
  code: string;
  kind: 'percent' | 'flat';
  amount: number;
  currency: string;
  total_before_cents: number;
  discount_cents: number;
  total_after_cents: number;
  skipped: string[];
  lines: { invoice_id: string; label: string; due_cents: number; discount_cents: number; after_cents: number; eligible: boolean }[];
}

export type DiscountResult<T> = { ok: true; data: T } | { ok: false; error: string; field?: string; code?: string };

async function discountCall<T>(fn: string, args: Record<string, unknown>, fallback: string): Promise<DiscountResult<T>> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data, error } = await c.rpc(fn, args);
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) {
      return {
        ok: false,
        error: plainOrFallback(a?.error, fallback),
        field: typeof a?.field === 'string' ? a.field : undefined,
        code: typeof a?.code === 'string' ? a.code : undefined,
      };
    }
    return { ok: true, data: a as T };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** Whether this conference offers checkout codes right now (the switch is on and a % or fixed code is live). */
export async function discountsAvailable(conferenceId: string): Promise<boolean> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return false;
    const { data, error } = await c.rpc('checkout_discounts_available', { p_conference_id: conferenceId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** Read only: what a code would take off these items. */
export function quoteDiscount(invoiceIds: string[], code: string) {
  return discountCall<DiscountQuote>('checkout_discount_quote', { p_invoice_ids: invoiceIds, p_code: code.trim() },
    'This code could not be checked. Try again in a moment.');
}

/** Card conferences: lowers and holds the prices (2 hours); free = nothing left to pay. */
export function applyDiscount(invoiceIds: string[], code: string) {
  return discountCall<DiscountQuote & { hold_id: string | null; free: boolean }>('checkout_discount_apply',
    { p_invoice_ids: invoiceIds, p_code: code.trim() }, 'Your code could not be applied. Try again in a moment.');
}

/** The card pop-up closed unpaid: give the old prices back now. */
export async function cancelDiscount(holdId: string): Promise<void> {
  await discountCall('checkout_discount_cancel', { p_hold_id: holdId }, 'The discount could not be released.');
}

// ── Who a delegation's tickets cover (prompt 60) ────────────────────────────

export interface DelegationCoverMember {
  application_id: string; name: string | null; role: string; status: string; covered: boolean; picked: boolean; pays_own: boolean;
  /** The delegation's ticket covering them is paid (prompt 73); a missing value reads as false. */
  paid_by_delegation: boolean;
}
export interface DelegationCover {
  mode: 'all' | 'some' | 'none'; tickets: number; covered: number; unassigned: number; members: DelegationCoverMember[];
  /** Prompt 99: the delegation's Expected size and, under Some, how many the leader pays for; null when not sent. */
  expected_size: number | null; cover_count: number | null;
}

function coverFrom(a: Record<string, unknown>): DelegationCover {
  const n = (v: unknown) => { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; };
  const mode = a.mode === 'all' || a.mode === 'some' || a.mode === 'none' ? a.mode : 'all';
  return {
    mode,
    tickets: n(a.tickets),
    covered: n(a.covered),
    unassigned: n(a.unassigned),
    members: Array.isArray(a.members)
      ? (a.members as DelegationCoverMember[]).map(m => ({ ...m, paid_by_delegation: m.paid_by_delegation === true }))
      : [],
    expected_size: a.expected_size === null || a.expected_size === undefined ? null : n(a.expected_size),
    cover_count: a.cover_count === null || a.cover_count === undefined ? null : n(a.cover_count),
  };
}

/** delegation_cover: who the delegation's tickets cover. Null when it could not be read. */
export async function readDelegationCover(societyId: string): Promise<DelegationCover | null> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return null;
    const { data, error } = await c.rpc('delegation_cover', { p_society_id: societyId });
    const a = (data ?? null) as Record<string, unknown> | null;
    if (error || !a || a.ok !== true) return null;
    return coverFrom(a);
  } catch {
    return null;
  }
}

/** set_delegation_cover: re-covers the delegation (sends nothing). A refusal carries its sentence. */
export async function setDelegationCover(societyId: string, mode: 'all' | 'some' | 'none', picks: string[] | null, count: number | null = null): Promise<{ ok: true; data: DelegationCover } | { ok: false; error: string }> {
  const fallback = 'Who the tickets cover could not be saved. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data, error } = await c.rpc('set_delegation_cover', { p_society_id: societyId, p_mode: mode, p_picks: picks, p_count: count });
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) return { ok: false, error: plainOrFallback(a?.error, fallback) };
    return { ok: true, data: coverFrom(a) };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

// ── Two-part payments (prompt 62; AUMUN X only, set by the chat) ────────────

/** One ticket of the caller that a card payment would charge in two parts. */
export interface PlanQuote { invoice_id: string; first_cents: number; second_cents: number; currency: string; second_on: string }
/** One running plan of the caller. */
export interface MyPlan { invoice_id: string; status: 'active' | 'charging' | 'completed' | 'failed' | 'cancelled'; first_cents: number; second_cents: number; currency: string; second_on: string }

async function planRpc<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return [];
    const { data, error } = await c.rpc(fn, args);
    return !error && Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

/** my_plan_quotes: plan tickets among these ids (others absent). A failed read is []. */
export function readPlanQuotes(invoiceIds: string[]): Promise<PlanQuote[]> {
  if (invoiceIds.length === 0) return Promise.resolve([]);
  return planRpc<PlanQuote>('my_plan_quotes', { p_invoice_ids: invoiceIds });
}

/** my_payment_plans: the caller's running plans at this conference. A failed read is []. */
export function readMyPlans(conferenceId: string): Promise<MyPlan[]> {
  return planRpc<MyPlan>('my_payment_plans', { p_conference_id: conferenceId });
}

/** "8 Jan 2027". */
export function planDate(iso: string | null | undefined): string {
  // UTC, so it matches the server's plan date and Stripe's (El Salvador read 7 Jan for an 8 Jan UTC payment).
  return moneyDate(iso);
}
