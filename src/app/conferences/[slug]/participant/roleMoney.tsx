'use client';

// One money story for the role page (prompt 84, Christian's notes 24, 25, 33,
// 35 and 39). Every figure the Overview, the Payment section and the
// delegation cards show comes from my_pay_overview (the same read /pay makes),
// scoped to ONE application (the role on screen) or to the applications a
// person leads ONE delegation with. my_pay_overview's items carry no
// application id, so the application's own invoice ids are read beside it
// (invoices, the caller's own rows), the confirmation page's way.
//
//   in review   items whose proof waits for the organisers ("$185 waiting for
//               the organiser to review"); never drawn as Unpaid
//   to pay      items still owed (unpaid, not accepted, refunded, started),
//               named with groupMoneyItems ("Delegate Ticket x 3, Registration Fee")
//   paid        what was paid on these items
//   covered     the person's own ticket is covered by their delegation: owed by
//               it while their payment status is not paid, paid by it after
//
// The ways a conference takes money are read from the same answer
// (conference.method, manual_kind and the extra ways); never "by card" unless
// card is set up. Re-read on every landed delegation change.

import { useCallback, useEffect, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { UserFacingError } from '@/lib/friendlyError';
import { groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import { money, readPayOverview, type PayItem, type PayOverview } from '../pay/payApi';
import { DELEGATION_CHANGED_EVENT } from './delegation/delegationEvents';

/** Owed states, the same set my_pay_overview's totals.owed_cents sums. */
const OWED = new Set(['unpaid', 'rejected', 'refunded', 'started']);

export interface RoleMoney {
  currency: string;
  /** Still to pay on these items. */
  owedCents: number;
  /** "Delegate Ticket x 3, Registration Fee": what is still to pay. */
  owedNames: string;
  /** Waiting for the organiser to review a proof. */
  inReviewCents: number;
  /** Paid on these items. */
  paidCents: number;
  /** A second payment booked on a saved card (never To pay). */
  scheduledCents: number;
  /** The person's own ticket is covered by their delegation. */
  covered: { delegation: string; paid: boolean } | null;
  /** The person's own fee is waived by the organisers. */
  waived: boolean;
  /** Payments are set up at this conference. */
  ready: boolean;
  /** "by card or bank transfer": the ways this conference takes money; '' when none is set up. */
  ways: string;
  /** The earliest due date the organisers set on what is still to pay (YYYY-MM-DD), else null. */
  dueDate: string | null;
  /** The items in scope, for counts ("Advisor Tickets"). */
  items: PayItem[];
}

const WAY_WORDS: Record<string, string> = {
  card: 'by card',
  bank: 'by bank transfer',
  qr: 'with a QR code',
  link: 'through a payment link',
  phone: 'by phone',
  in_person: 'in person',
};

/** The ways this conference takes money, in words; '' while payments are not set up. */
export function paymentWaysWords(conf: PayOverview['conference']): string {
  if (!conf.ready) return '';
  const kinds: string[] = [];
  if (conf.method === 'stripe') kinds.push('card');
  else if (conf.method === 'manual') kinds.push(conf.manual_kind ?? 'link');
  for (const w of conf.ways ?? []) kinds.push(w.manual_kind);
  const words = [...new Set(kinds.map(k => WAY_WORDS[k]).filter(Boolean))];
  if (words.length === 0) return '';
  if (words.length === 1) return words[0];
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`;
}

/** Names what is owed: "Delegate Ticket x 3, Registration Fee". */
export function owedItemNames(items: PayItem[]): string {
  return groupMoneyItems(items, { amountOf: () => 0 }).map(groupLabel).join(', ');
}

/** What a read is scoped to: one application, or the applications the caller leads one delegation with. */
export interface MoneyScope { applicationId?: string | null; societyId?: string | null }

/**
 * my_pay_overview cut down to one application or one delegation: its items
 * only, and its totals summed from those items (the same states the
 * database's totals sum). Payments stay as read (receipts are listed on
 * /pay). Throws like readPayOverview; a scope with no application of the
 * caller answers the overview with no items.
 */
export async function readScopedPayOverview(conferenceId: string, scope: MoneyScope): Promise<{ overview: PayOverview; appIds: string[]; dueDates: Map<string, string> }> {
  const o = await readPayOverview(conferenceId);
  const appIds = scope.applicationId
    ? [scope.applicationId]
    : o.me.filter(m => !!scope.societyId && m.society_id === scope.societyId && m.is_leader).map(m => m.application_id);
  let ids = new Set<string>();
  const dueDates = new Map<string, string>();
  if (appIds.length > 0) {
    const client = await getFreshAuthedClient();
    if (!client) throw new UserFacingError('Your session has expired. Please sign in again.');
    const { data, error } = await client.from('invoices').select('id, due_date').in('application_id', appIds);
    if (error) throw error;
    const rows = (data ?? []) as { id: string; due_date: string | null }[];
    ids = new Set(rows.map(r => r.id));
    for (const r of rows) if (r.due_date) dueDates.set(r.id, r.due_date);
  }
  const items = o.items.filter(i => ids.has(i.invoice_id));
  const live = items.filter(i => i.state !== 'refund_closed');
  const sum = (list: PayItem[], f: (i: PayItem) => number) => list.reduce((s, i) => s + f(i), 0);
  const cur = o.conference.currency;
  const others = [...new Set(live.filter(i => i.paid_cents > 0 && i.currency.toUpperCase() !== cur.toUpperCase()).map(i => i.currency.toUpperCase()))];
  return {
    appIds,
    dueDates,
    overview: {
      ...o,
      items,
      totals: {
        owed_cents: sum(live.filter(i => OWED.has(i.state)), i => i.due_cents),
        paid_cents: sum(live, i => i.paid_cents),
        paid_cents_in_currency: sum(live.filter(i => i.currency.toUpperCase() === cur.toUpperCase()), i => i.paid_cents),
        other_currencies: others,
        in_review_cents: sum(live.filter(i => i.state === 'in_review'), i => i.due_cents),
        scheduled_cents: sum(live.filter(i => i.state === 'scheduled'), i => i.due_cents),
      },
    },
  };
}

function summarise(o: PayOverview, appIds: string[], dueDates: Map<string, string>): RoleMoney {
  const items = o.items.filter(i => i.state !== 'refund_closed');
  const owedItems = items.filter(i => OWED.has(i.state) && i.due_cents > 0);
  const me = o.me.filter(m => appIds.includes(m.application_id));
  const own = items.filter(i => i.kind === 'role_fee');
  const coveredItem = own.find(i => i.state === 'covered');
  const coveredMe = coveredItem ? me[0] : null;
  return {
    currency: items[0]?.currency ?? o.conference.currency,
    owedCents: o.totals.owed_cents,
    owedNames: owedItemNames(owedItems),
    inReviewCents: o.totals.in_review_cents,
    paidCents: o.totals.paid_cents_in_currency ?? o.totals.paid_cents,
    scheduledCents: o.totals.scheduled_cents ?? 0,
    covered: coveredItem
      ? { delegation: coveredMe?.delegation?.trim() || 'your delegation', paid: coveredMe?.payment_status === 'paid' }
      : null,
    waived: own.some(i => i.state === 'waived'),
    ready: o.conference.ready === true,
    ways: paymentWaysWords(o.conference),
    dueDate: owedItems.map(i => dueDates.get(i.invoice_id)).filter((d): d is string => !!d).sort()[0]?.slice(0, 10) ?? null,
    items,
  };
}

/**
 * The money of one application (`applicationId`), or of the applications the
 * caller leads one delegation with (`societyId`, leaders only). Null before
 * the first answer and after a failed first read; a failed re-read keeps
 * what is shown.
 */
export function useRoleMoney(conferenceId: string, scope: MoneyScope, userId: string | null): RoleMoney | null {
  const appScope = scope.applicationId ?? null;
  const socScope = scope.societyId ?? null;
  const key = userId && (appScope || socScope) ? `${userId}|${conferenceId}|${appScope ?? ''}|${socScope ?? ''}` : null;
  const [loaded, setLoaded] = useState<{ key: string; money: RoleMoney } | null>(null);

  const reload = useCallback(async () => {
    if (!key) return;
    try {
      const { overview, appIds, dueDates } = await readScopedPayOverview(conferenceId, { applicationId: appScope, societyId: socScope });
      if (appIds.length === 0) return;
      setLoaded({ key, money: summarise(overview, appIds, dueDates) });
    } catch {
      // A failed read keeps what is shown (nothing on the first read).
    }
  }, [key, conferenceId, appScope, socScope]);

  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);

  useEffect(() => {
    if (!key) return;
    const again = () => { void reload(); };
    window.addEventListener(DELEGATION_CHANGED_EVENT, again);
    return () => window.removeEventListener(DELEGATION_CHANGED_EVENT, again);
  }, [key, reload]);

  return key && loaded?.key === key ? loaded.money : null;
}

/** "$185 waiting for the organiser to review". */
export function inReviewWords(m: RoleMoney): string | null {
  return m.inReviewCents > 0 ? `${money(m.inReviewCents, m.currency)} waiting for the organiser to review` : null;
}

/** "$45 to pay". */
export function owedWords(m: RoleMoney): string | null {
  return m.owedCents > 0 ? `${money(m.owedCents, m.currency)} to pay` : null;
}

/** The covered ticket: "Your ticket: owed by {delegation}" / "Your ticket: paid by {delegation}". */
export function coveredWords(m: RoleMoney): string | null {
  if (!m.covered) return null;
  return `Your ticket: ${m.covered.paid ? 'paid' : 'owed'} by ${m.covered.delegation}`;
}

/** The person's own ticket (role fee) is still theirs to pay: no delegation covers it. */
export function ownFeeOwed(m: RoleMoney): boolean {
  return !m.covered && m.items.some(i => i.kind === 'role_fee' && OWED.has(i.state) && i.due_cents > 0);
}

/** Nothing owed and nothing in review. */
export function nothingDue(m: RoleMoney): boolean {
  return m.owedCents === 0 && m.inReviewCents === 0;
}
