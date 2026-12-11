// moneyLines.ts — two display reads for the Financials dashboard (prompt 78).
// Neither changes a total: every total on the dashboard is still
// financials_dashboard's.
//
//   readPaymentCounts  financials_dashboard counts payment ROWS (one per item a
//                      payment paid). A payment is one checkout or one manual
//                      payment however many items it paid, so this counts the
//                      distinct payments (the batch, else the Stripe payment
//                      intent, else the row, the same key as financials_person)
//                      among the same rows: succeeded, money in, this
//                      conference, its currency. A payment whose money was
//                      all marked unpaid (reversal rows naming its rows in
//                      refund_of_payment_id) is left out (prompt 93); a refunded
//                      one still counts, money did move.
//   readProductLines   the breakdown's "by type" lines named by product
//                      ("Delegate Tickets", never "Tickets" beside "Delegate
//                      tickets"), grouped with groupMoneyItems. The lines are
//                      used ONLY when they add up to the dashboard's own totals;
//                      otherwise the caller keeps the by-kind lines.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { displayName, groupMoneyItems, compareMoneyItems } from '@/lib/moneyItemOrder';
import { itemName } from './invoices/invoicesApi';

const PAGE = 1000;

export interface PaymentCounts { card: number; manual: number }

export async function readPaymentCounts(conferenceId: string, currency: string): Promise<PaymentCounts | null> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return null;
    // Per payment key: its method, the money in, and the row ids (to match reversals).
    const keys = new Map<string, { card: boolean; cents: number }>();
    const keyOfRow = new Map<string, string>();
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await c.from('payments')
        .select('id, batch_id, stripe_payment_intent_id, method, currency, amount_cents, invoice:invoices!inner (conference_id)')
        .eq('invoice.conference_id', conferenceId)
        .eq('status', 'succeeded')
        .gt('amount_cents', 0)
        .order('id')
        .range(from, from + PAGE - 1);
      if (error || !data) return null;
      for (const p of data as { id: string; batch_id: string | null; stripe_payment_intent_id: string | null; method: string | null; currency: string | null; amount_cents: number }[]) {
        if ((p.currency ?? '').toUpperCase() !== currency.toUpperCase()) continue;
        const key = p.batch_id ?? p.stripe_payment_intent_id ?? p.id;
        const k = keys.get(key) ?? { card: p.method === 'stripe', cents: 0 };
        k.cents += p.amount_cents ?? 0;
        keys.set(key, k);
        keyOfRow.set(p.id, key);
      }
      if (data.length < PAGE) break;
    }
    // Mark unpaid: succeeded reversal rows, each naming the row it undoes.
    const undone = new Map<string, number>();
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await c.from('payments')
        .select('id, amount_cents, refund_of_payment_id, invoice:invoices!inner (conference_id)')
        .eq('invoice.conference_id', conferenceId)
        .eq('status', 'succeeded')
        .eq('type', 'reversal')
        .not('refund_of_payment_id', 'is', null)
        .order('id')
        .range(from, from + PAGE - 1);
      if (error || !data) return null;
      for (const r of data as { amount_cents: number; refund_of_payment_id: string | null }[]) {
        const key = r.refund_of_payment_id ? keyOfRow.get(r.refund_of_payment_id) : undefined;
        if (key) undone.set(key, (undone.get(key) ?? 0) + Math.abs(r.amount_cents ?? 0));
      }
      if (data.length < PAGE) break;
    }
    let card = 0, manual = 0;
    for (const [key, k] of keys) {
      if ((undone.get(key) ?? 0) >= k.cents) continue;
      if (k.card) card += 1; else manual += 1;
    }
    return { card, manual };
  } catch {
    return null;
  }
}

export interface ProductLine { name: string; count: number; cents: number }
export interface ProductLines { received: ProductLine[]; outstanding: ProductLine[] }

interface InvRow {
  kind: string; label: string | null; amount_cents: number; amount_paid_cents: number; status: string; currency: string;
  application: { role: string; status: string; user_id: string | null } | { role: string; status: string; user_id: string | null }[] | null;
}

const ACCEPTED = new Set(['accepted', 'assigned', 'checked-in']);

/** "Delegate Ticket" reads "Delegate Tickets" on a line that sums several. */
function plural(name: string, count: number): string {
  return count > 1 && /Ticket$/.test(name) ? `${name}s` : name;
}

export async function readProductLines(conferenceId: string, currency: string): Promise<ProductLines | null> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return null;
    const rows: InvRow[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await c.from('invoices')
        .select('kind, label, amount_cents, amount_paid_cents, status, currency, application:applications!invoices_application_id_fkey (role, status, user_id)')
        .eq('conference_id', conferenceId)
        .neq('status', 'void')
        .order('id')
        .range(from, from + PAGE - 1);
      if (error || !data) return null;
      rows.push(...(data as unknown as InvRow[]));
      if (data.length < PAGE) break;
    }
    const mine = rows.filter(r => (r.currency ?? '').toUpperCase() === currency.toUpperCase());
    const appOf = (r: InvRow) => (Array.isArray(r.application) ? r.application[0] ?? null : r.application);
    // A Head Delegate Ticket at a Delegate Ticket's price is the same product (prompt 78, note 2).
    const delegatePrices = new Set(mine.filter(r => r.kind === 'pledge_spot' || displayName(r.label) === 'Delegate Ticket').map(r => r.amount_cents));
    const nameOf = (r: InvRow) => {
      const n = displayName(itemName(r.label, r.kind, appOf(r)?.role ?? ''));
      return n === 'Head Delegate Ticket' && delegatePrices.has(r.amount_cents) ? 'Delegate Ticket' : n;
    };
    const lines = (list: InvRow[], amount: (r: InvRow) => number): ProductLine[] => {
      // Same name and price fold first (groupMoneyItems), then one line per name.
      const groups = groupMoneyItems([...list].sort(compareMoneyItems), { labelOf: nameOf, amountOf: r => r.amount_cents });
      const byName = new Map<string, ProductLine>();
      for (const g of groups) {
        const cents = g.items.reduce((s, r) => s + amount(r), 0);
        if (cents === 0) continue;
        const l = byName.get(g.name) ?? { name: g.name, count: 0, cents: 0 };
        l.count += g.count; l.cents += cents;
        byName.set(g.name, l);
      }
      return [...byName.values()].map(l => ({ ...l, name: plural(l.name, l.count) }));
    };
    const received = lines(mine.filter(r => r.amount_paid_cents !== 0), r => r.amount_paid_cents);
    const owed = mine.filter(r => {
      const a = appOf(r);
      return (r.status === 'open' || r.status === 'partial') && !!a && ACCEPTED.has(a.status) && !!a.user_id && r.amount_cents - r.amount_paid_cents > 0;
    });
    const outstanding = lines(owed, r => Math.max(0, r.amount_cents - r.amount_paid_cents));
    return { received, outstanding };
  } catch {
    return null;
  }
}
