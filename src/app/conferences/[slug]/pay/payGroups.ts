// What is owed, grouped (prompt 60): "Delegate Tickets x 4" instead of Delegate Ticket 1, 2, 3, 4.
// Pure. A group is one label without its trailing ticket number (special fee names stay:
// "Hybrid Ticket 3" groups as "Hybrid Ticket"), one price still due and one currency. Tickets
// (delegate, advisor and a person's own ticket) group by name and price only, so a delegation of 8
// at one price is one row with the leader's own ticket in it (owner, 9 Dec 2026); every other kind
// keeps its kind in the key and never merges with tickets.

import { compareMoneyItems } from '@/lib/moneyItemOrder';
import { canTick } from './ItemList';
import type { PayItem } from './payApi';

export interface PayGroup {
  key: string;
  kind: string;
  /** The label without its ticket number. */
  base: string;
  unitCents: number;
  currency: string;
  /** Lowest ticket number first, then the order they came in. */
  items: PayItem[];
  count: number;
  totalCents: number;
}

const TICKET_KINDS = new Set(['pledge_spot', 'advisor_spot']);

/** A ticket: a delegate or advisor ticket, or a person's own ticket whose name ends in "Ticket". */
export function isTicketItem(kind: string, base: string): boolean {
  return TICKET_KINDS.has(kind) || (kind === 'role_fee' && /Ticket$/.test(base));
}

const TRAILING_NUMBER = /\s+#?(\d+)\s*$/;

function baseOf(label: string): string {
  return (label ?? '').trim().replace(TRAILING_NUMBER, '').trim() || (label ?? '').trim();
}

function numberOf(label: string): number | null {
  const m = (label ?? '').trim().match(TRAILING_NUMBER);
  return m ? Number(m[1]) : null;
}

/** The payable items (unpaid, rejected or refunded with something due, not in a started payment), grouped. */
export function groupPayable(items: PayItem[], locked?: Record<string, unknown>): PayGroup[] {
  const groups = new Map<string, PayGroup>();
  const order = new Map<string, number>();
  items.forEach((it, i) => order.set(it.invoice_id, i));
  // Groups come in the list's own order (Delegate Ticket 1, 2, 3... first by kind).
  for (const it of [...items].sort(compareMoneyItems)) {
    if (!canTick(it, locked)) continue;
    const base = baseOf(it.label);
    const currency = (it.currency || '').toUpperCase();
    const key = isTicketItem(it.kind, base) ? `ticket|${base}|${it.due_cents}|${currency}` : `${it.kind}|${base}|${it.due_cents}|${currency}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, kind: it.kind, base, unitCents: it.due_cents, currency: it.currency, items: [], count: 0, totalCents: 0 };
      groups.set(key, g);
    }
    g.items.push(it);
    g.count += 1;
    g.totalCents += it.due_cents;
  }
  // The person's own ticket first (lowering the count in the pop-up keeps it in what is paid), then by number.
  const byNumber = (a: PayItem, b: PayItem) => {
    const oa = a.kind === 'role_fee' ? 0 : 1;
    const ob = b.kind === 'role_fee' ? 0 : 1;
    if (oa !== ob) return oa - ob;
    const na = numberOf(a.label);
    const nb = numberOf(b.label);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na === null && nb !== null) return 1;
    if (nb === null && na !== null) return -1;
    return (order.get(a.invoice_id) ?? 0) - (order.get(b.invoice_id) ?? 0);
  };
  for (const g of groups.values()) {
    g.items.sort(byNumber);
    g.kind = g.items[0]?.kind ?? g.kind;
  }
  return [...groups.values()];
}

/** "Delegate Tickets x 4" for several, the item's own label for one. */
export function groupTitle(g: PayGroup): string {
  if (g.count <= 1) return g.items[0]?.label ?? g.base;
  return `${groupPlural(g)} x ${g.count}`;
}

/** "Delegate Tickets", "Hybrid Tickets"; any other label keeps its text. */
export function groupPlural(g: Pick<PayGroup, 'base'>): string {
  return /Ticket$/.test(g.base) ? `${g.base}s` : g.base;
}
