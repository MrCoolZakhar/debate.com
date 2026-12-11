'use client';

// BalanceHeader — what this person owes, paid and has waiting (prompt 95).
// "To pay" is never a bare total: its lines are summed underneath, tickets by
// name like the list's rows ("Delegate Tickets", prompt 65), the rest by kind.
// A leader also sees their delegation's tickets in words (delegation_cover, prompt 73): the delegates
// they owe tickets for, else the delegates they paid for; nothing when nobody is covered.
// The three figures (To pay, Paid, Waiting for review) are my_pay_overview's totals and nothing else;
// the pay bar shows the same To pay (prompt 82). The lines under To pay only break it down.

import { DEEP_GOLD, FOREST, INK, INK_SOFT } from './payKit';
import { KIND_GROUP, KIND_ORDER, money, planDate, type DelegationCoverMember, type PayOverview } from './payApi';
import { isTicketItem } from './payGroups';
import { displayName } from '@/lib/moneyItemOrder';

const OWED_STATES = new Set(['unpaid', 'rejected', 'refunded', 'started']);

/** The currency most of this person's items are in, owed items first. */
export function itemsCurrency(o: PayOverview): string | null {
  const count = new Map<string, number>();
  const owed = o.items.filter(it => OWED_STATES.has(it.state) && it.due_cents > 0);
  for (const it of owed.length > 0 ? owed : o.items) {
    const c = (it.currency || '').toUpperCase();
    if (c) count.set(c, (count.get(c) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [c, n] of count) if (best === null || n > (count.get(best) ?? 0)) best = c;
  return best;
}

export default function BalanceHeader({ o, cover }: {
  o: PayOverview;
  /** Tickets at a special price (special_fee_items), by invoice id. Kept for callers: since prompt 90 a special
   *  fee's item already carries the organiser's own name, so the line is its label like any other. */
  special?: Map<string, unknown>;
  /** Leaders only: delegation_cover's members and the delegation's name. Omitted when unread. */
  cover?: { members: DelegationCoverMember[]; delegation: string | null } | null;
}) {
  // The items' own currency wins over the conference's (OAKMUN, 14 Oct 2026:
  // fees in INR on a conference still saved as GBP drew "£1,800" over "₹1,800"
  // lines). Invoices carry the currency the person is really charged in.
  const cur = itemsCurrency(o) ?? o.conference.currency;
  const t = o.totals;
  // One line per ticket name (the own ticket and bought tickets together), one per other kind.
  const rank = (k: string) => { const i = KIND_ORDER.indexOf(k); return i < 0 ? 99 : i; };
  const byLine = new Map<string, { label: string; cents: number; count: number }>();
  for (const it of [...o.items].sort((a, b) => rank(a.kind) - rank(b.kind))) {
    if (!OWED_STATES.has(it.state) || it.due_cents <= 0) continue;
    const base = displayName(it.label);
    const ticket = isTicketItem(it.kind, base);
    // A special fee is shown under the organiser's own name (prompt 90), never "Special {name}".
    const name = base;
    const key = ticket ? `t:${name}` : `k:${it.kind}`;
    const line = byLine.get(key) ?? { label: ticket ? name : (KIND_GROUP[it.kind] ?? 'Other'), cents: 0, count: 0 };
    line.cents += it.due_cents;
    line.count += 1;
    byLine.set(key, line);
  }
  // Two-part payments (prompt 64): payment 2 is booked, never "To pay"; the earliest date shows.
  const scheduledCents = t.scheduled_cents ?? 0;
  const nextOn = o.items.map(i => i.scheduled?.on).filter((d): d is string => !!d).sort()[0] ?? null;
  const lines = [...byLine.entries()].map(([key, l]) => ({
    key,
    label: key.startsWith('t:') && l.count > 1 && /Ticket$/.test(l.label) ? `${l.label}s` : l.label,
    cents: l.cents,
  }));

  // The delegation's tickets in plain words (owner, 9 Dec 2026: "2 of 2 Delegates covered confused me").
  const who = cover?.delegation?.trim() || 'your delegation';
  const covered = (cover?.members ?? []).filter(m => m.covered);
  const owe = covered.filter(m => !m.paid_by_delegation).length;
  const paidFor = covered.length - owe;
  const coverLine = !cover ? null
    // One is singular (prompt 82, screen 90: "1 Delegates").
    : owe > 0 ? { n: owe, caption: owe === 1 ? `Delegate of ${who} you owe a ticket for` : `Delegates of ${who} you owe tickets for` }
    : paidFor > 0 ? { n: paidFor, caption: paidFor === 1 ? `Delegate of ${who} you paid for` : `Delegates of ${who} you paid for` }
    : null;

  return (
    <section className="gv-pay-card" aria-label="Your balance">
      <div className="gv-pay-bal">
        <div>
          <span className="gv-pay-big" style={{ color: INK }}>{money(t.owed_cents, cur)}</span>
          <span className="gv-pay-big-cap">To pay</span>
          {lines.length > 0 && (
            <ul className="gv-pay-break">
              {lines.map(l => (
                <li key={l.key}><span>{l.label}</span><span>{money(l.cents, cur)}</span></li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <span className="gv-pay-big" style={{ color: FOREST }}>{money(t.paid_cents, cur)}</span>
          <span className="gv-pay-big-cap">Paid</span>
        </div>
        {scheduledCents > 0 && (
          <div>
            <span className="gv-pay-big" style={{ color: DEEP_GOLD }}>{money(scheduledCents, cur)}</span>
            <span className="gv-pay-big-cap">Scheduled</span>
            {nextOn && <span style={{ display: 'block', marginTop: 4, fontSize: 12.5, lineHeight: 1.4, color: INK_SOFT }}>Charged to your saved card on {planDate(nextOn)}</span>}
          </div>
        )}
        {t.in_review_cents > 0 && (
          <div>
            <span className="gv-pay-big" style={{ color: 'var(--gv-accent)' }}>{money(t.in_review_cents, cur)}</span>
            <span className="gv-pay-big-cap">Waiting for review</span>
          </div>
        )}
      </div>
      {/* The delegates line has its own row under the money (prompt 90, screen 32). */}
      {coverLine && (
        <div style={{ marginTop: 18 }}>
          <span className="gv-pay-big" style={{ color: INK }}>{coverLine.n}</span>
          <span className="gv-pay-big-cap">{coverLine.caption}</span>
        </div>
      )}
    </section>
  );
}
