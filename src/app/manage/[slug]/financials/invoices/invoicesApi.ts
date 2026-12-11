// invoicesApi.ts — the Invoices page's reads (prompt 93). Writes (mark paid,
// mark unpaid, refunds) live in ../financialsApi.ts because the Applications
// page and the Things to do pop-up use them too. All amounts are minor units.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { plainOrFallback, UserFacingError } from '@/lib/friendlyError';
import { moneyDate } from '@/lib/moneyDate';

export interface PersonRow {
  application_id: string;
  name: string;
  email: string | null;
  role: string;
  app_status: string;
  delegation: string | null;
  society_id: string | null;
  claimed: boolean;
  currency: string | null;
  owed_cents: number;
  paid_cents: number;
  in_review_cents: number;
  items_open: number;
  items_total: number;
  kinds: string[];
  /** The distinct ticket names they are billed for, numbers stripped, zero-amount rows left out (prompt 72). */
  labels: string[];
  any_card: boolean;
  to_do: number;
  open_invoice_ids: string[];
  manual_paid_invoice_ids: string[];
  last_payment_at: string | null;
  /** A two-part ticket's booked second payment (prompt 66), or null. */
  next_charge?: { cents: number; on: string } | null;
  closed: boolean;
}

/** Accepted people (prompt 69): only their open invoices count in the Outstanding total. */
const ACCEPTED_STATUSES = new Set(['accepted', 'assigned', 'checked-in']);
const CLOSED_STATUSES = new Set(['withdrawn', 'rejected', 'cancelled']);

/** Not accepted yet and not closed (closed rows already say Withdrawn or Rejected): what they owe
 *  is not counted as Outstanding, so their rows read "Not accepted yet" (owner, prompt 69). */
export function notAcceptedYet(appStatus: string, closed = false): boolean {
  return !closed && !ACCEPTED_STATUSES.has(appStatus) && !CLOSED_STATUSES.has(appStatus);
}

export interface PersonInvoice {
  invoice_id: string;
  label: string;
  kind: string;
  amount_cents: number;
  paid_cents: number;
  aid_cents: number;
  due_cents: number;
  currency: string;
  status: 'open' | 'partial' | 'settled' | 'waived';
  void_reason: string | null;
  created_at: string;
  for_name: string | null;
  price_locked: boolean;
  in_review: boolean;
  in_started_payment: boolean;
  paid_by_card: boolean;
  refundable_cents: number;
  removable: boolean;
  /** A two-part ticket's booked second payment, charged to the saved card (prompt 66), or null. */
  scheduled?: { cents: number; on: string } | null;
  /** Money sent back (refunds, disputes) vs records undone by Mark unpaid (prompt 105). */
  refunded_cents?: number;
  undone_cents?: number;
}

export interface PersonPayment {
  key: string;
  at: string;
  how: 'card' | 'proof' | 'marked';
  by: string | null;
  proof_path: string | null;
  note: string | null;
  total_cents: number;
  /** refunded_cents + undone_cents; kept for older readers. */
  returned_cents: number;
  /** Refunds and disputes only: money that really went back (prompt 105). */
  refunded_cents?: number;
  /** Mark unpaid only: a record undone, no money moved. Never shown as a refund. */
  undone_cents?: number;
  currency: string;
  items: { invoice_id: string; label: string; kind: string; amount_cents: number; refunded_cents?: number; undone_cents?: number }[];
}

export interface LedgerLine {
  at: string;
  amount_cents: number;
  currency: string;
  status: string;
  type: string;
  method: string | null;
  label: string;
  by: string | null;
  note: string | null;
  reason: string | null;
}

export interface AuditRow {
  at: string;
  action: string;
  amount_cents: number | null;
  currency: string | null;
  old: Record<string, unknown> | null;
  new: Record<string, unknown> | null;
  note: string | null;
  by: string | null;
}

export interface PersonDetail {
  person: {
    application_id: string; name: string; email: string | null; role: string; app_status: string;
    delegation: string | null; claimed: boolean; payment_status: string | null; self_paid: boolean | null;
    /** Their delegation, for accepting them first (prompt 72). */
    society_id: string | null;
  };
  invoices: PersonInvoice[];
  payments: PersonPayment[];
  ledger: LedgerLine[];
  audit: AuditRow[];
}

async function rpcRead<T>(fn: string, args: Record<string, unknown>, fallback: string): Promise<T> {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError('Your session has expired. Please sign in again.');
  const { data, error } = await c.rpc(fn, args);
  if (error) throw error;
  const a = (data ?? {}) as Record<string, unknown>;
  if (a.ok !== true) throw new UserFacingError(plainOrFallback(a.error, fallback));
  return a as T;
}

/** "Delegate Ticket", "Head Delegate Ticket": a role's ticket name in Title Case. */
export function roleTicketName(role: string): string {
  const words = (role || '').split('-').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1));
  return words.length ? `${words.join(' ')} Ticket` : 'Ticket';
}

/** A ticket name, never a raw kind (prompt 76, retest screen 88): an item with no label
 *  comes back as its kind key ("role_fee") from financials_people, or as the bare word
 *  "Ticket" from financials_person; both read as the role's ticket ("Delegate Ticket"),
 *  and the other kinds as the names the server's _invoice_label gives them. */
export function itemName(label: string | null | undefined, kind: string | null | undefined, role: string): string {
  const l = (label ?? '').trim();
  const k = kind ?? '';
  if (l === 'role_fee' || (k === 'role_fee' && (!l || l === 'Ticket'))) return roleTicketName(role);
  const named: Record<string, string> = {
    pledge_spot: 'Delegate Ticket', advisor_spot: 'Advisor Ticket', app_fee: 'Registration Fee', addon: 'Add-on', surcharge: 'Ticket difference',
  };
  if (named[l]) return named[l];
  if (!l && named[k]) return named[k];
  return l || roleTicketName(role);
}

export async function readPeople(conferenceId: string): Promise<PersonRow[]> {
  const a = await rpcRead<{ people?: PersonRow[] }>('financials_people', { p_conference_id: conferenceId },
    'The people billed could not be read. Try again in a moment.');
  return Array.isArray(a.people)
    ? a.people.map(p => ({
      ...p,
      labels: Array.from(new Set((Array.isArray(p.labels) ? p.labels : []).map(l => itemName(l, null, p.role)))),
    }))
    : [];
}

/** Who a delegation ticket covers (prompt 76): their own ticket is a waived "Covered by ..." item.
 *  'owed' while the delegation has not paid for them yet, 'paid' once it has. */
export type Coverage = 'owed' | 'paid';

/** A covered item: waived, with a "Covered by" label (the database's own wording). */
export function isCoveredItem(i: { status: string; label: string }): boolean {
  return i.status === 'waived' && /^covered by/i.test(i.label ?? '');
}

/** Who bought the tickets that cover a member (prompt 88): the delegation's accepted leaders (head
 *  delegates and faculty advisors) who pledged that kind of ticket, by display name. Plain organiser
 *  reads; null when a read fails, so the drawer keeps its plain line. */
export async function readCoveringLeaders(societyId: string, conferenceId: string, forAdvisor: boolean): Promise<string[] | null> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return null;
    const { data, error } = await c.from('applications')
      .select('user_id, invited_name, role, is_head_delegate, spots_pledged, advisors_pledged')
      .eq('conference_id', conferenceId).eq('society_id', societyId)
      .in('status', ['accepted', 'assigned', 'checked-in']);
    if (error || !data) return null;
    type Row = { user_id: string | null; invited_name: string | null; role: string; is_head_delegate: boolean | null; spots_pledged: number | null; advisors_pledged: number | null };
    const leaders = (data as Row[]).filter(a => (a.role === 'head-delegate' || a.role === 'faculty-advisor' || a.is_head_delegate === true)
      && ((forAdvisor ? a.advisors_pledged : a.spots_pledged) ?? 0) > 0);
    const ids = leaders.map(a => a.user_id).filter((x): x is string => !!x);
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const r = await c.from('profiles').select('id, display_name').in('id', ids);
      if (r.error) return null;
      for (const pr of (r.data ?? []) as { id: string; display_name: string | null }[]) if (pr.display_name) names.set(pr.id, pr.display_name);
    }
    return leaders.map(a => (a.user_id && names.get(a.user_id)) || a.invited_name || '').filter(Boolean);
  } catch { return null; }
}

/** The people on the Invoices list whose ticket a delegation ticket covers, read straight from the
 *  conference's invoices and applications (organiser reads, no RPC): financials_people does not
 *  carry it. Paid = the application's payment_status, which the delegation's payment settles for a
 *  covered member. A failed read returns an empty map, and the rows read as before. */
export async function readCoverage(conferenceId: string): Promise<Map<string, Coverage>> {
  const out = new Map<string, Coverage>();
  try {
    const c = await getFreshAuthedClient();
    if (!c) return out;
    const { data, error } = await c.from('invoices').select('application_id')
      .eq('conference_id', conferenceId).eq('status', 'waived').ilike('label', 'covered by%');
    if (error || !data) return out;
    const ids = Array.from(new Set((data as { application_id: string | null }[]).map(r => r.application_id).filter((x): x is string => !!x)));
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const r = await c.from('applications').select('id, payment_status').in('id', chunk);
      if (r.error) return new Map();
      for (const a of (r.data ?? []) as { id: string; payment_status: string | null }[]) {
        out.set(a.id, a.payment_status === 'paid' ? 'paid' : 'owed');
      }
    }
  } catch { return new Map(); }
  return out;
}

export async function readPerson(applicationId: string): Promise<PersonDetail> {
  const a = await rpcRead<Partial<PersonDetail>>('financials_person', { p_application_id: applicationId },
    'This person could not be read. Try again in a moment.');
  return {
    person: a.person as PersonDetail['person'],
    invoices: Array.isArray(a.invoices) ? a.invoices : [],
    payments: Array.isArray(a.payments) ? a.payments : [],
    ledger: Array.isArray(a.ledger) ? a.ledger : [],
    audit: Array.isArray(a.audit) ? a.audit : [],
  };
}

/** Role keys in words, for the line under a name. */
export function roleWord(role: string): string {
  const map: Record<string, string> = {
    delegate: 'Delegate', 'head-delegate': 'Head delegate', 'faculty-advisor': 'Faculty advisor',
    observer: 'Observer', chair: 'Chair', secretariat: 'Secretariat', staff: 'Staff',
  };
  return map[role] ?? (role ? role.charAt(0).toUpperCase() + role.slice(1).replace(/-/g, ' ') : '');
}

/** "8 Jan 2027", in UTC like the plan date on /pay and Stripe's (prompt 66). */
export function chargeDate(iso: string | null | undefined): string {
  return moneyDate(iso);
}

/** "today", "tomorrow" or "in 30 days": whole days from today to the charge date (UTC). */
export function chargeWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const days = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
    - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

/** The items a bulk Mark paid covers (prompt 93), for its summary: name and what is still due.
 *  Plain organiser reads of the conference's own invoices; null when a read fails. */
export interface InvoiceLine { invoice_id: string; label: string | null; kind: string; due_cents: number; currency: string }
export async function readInvoiceLines(invoiceIds: string[]): Promise<InvoiceLine[] | null> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return null;
    const out: InvoiceLine[] = [];
    for (let i = 0; i < invoiceIds.length; i += 200) {
      const { data, error } = await c.from('invoices')
        .select('id, label, kind, amount_cents, amount_paid_cents, aid_applied_cents, currency')
        .in('id', invoiceIds.slice(i, i + 200));
      if (error || !data) return null;
      for (const r of data as { id: string; label: string | null; kind: string; amount_cents: number; amount_paid_cents: number; aid_applied_cents: number | null; currency: string }[]) {
        out.push({ invoice_id: r.id, label: r.label, kind: r.kind, due_cents: Math.max(0, (r.amount_cents ?? 0) - (r.amount_paid_cents ?? 0) - (r.aid_applied_cents ?? 0)), currency: r.currency });
      }
    }
    return out;
  } catch { return null; }
}

/** The people with any refund at this conference (prompt 93, the Refunded filter): the application on
 *  each refunded item. Plain organiser reads; an empty set when a read fails. */
export async function readRefundedPeople(conferenceId: string): Promise<Set<string>> {
  const out = new Set<string>();
  try {
    const c = await getFreshAuthedClient();
    if (!c) return out;
    for (let from = 0; ; from += 1000) {
      const { data, error } = await c.from('payments')
        .select('id, invoice:invoices!inner (conference_id, application_id)')
        .eq('invoice.conference_id', conferenceId)
        .eq('type', 'refund')
        .eq('status', 'succeeded')
        .order('id')
        .range(from, from + 999);
      if (error || !data) return new Set();
      for (const r of data as unknown as { invoice: { application_id: string | null } | { application_id: string | null }[] | null }[]) {
        const inv = Array.isArray(r.invoice) ? r.invoice[0] : r.invoice;
        if (inv?.application_id) out.add(inv.application_id);
      }
      if (data.length < 1000) break;
    }
  } catch { return new Set(); }
  return out;
}
