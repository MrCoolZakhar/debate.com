'use client';

// BalanceHeader — what this person owes, paid and has waiting (prompt 95).
// "To pay" is never a bare total: its lines are summed underneath, tickets by
// name like the list's rows ("Delegate Tickets", prompt 65), the rest by kind.
// A leader also sees "Delegates covered", N of M (delegation_cover, prompt 60).

import { DEEP_GOLD, FOREST, INK, INK_SOFT } from './payKit';
import { KIND_GROUP, KIND_ORDER, money, planDate, type PayOverview } from './payApi';
import { isTicketItem } from './payGroups';

/** The label without a trailing ticket number, as payGroups names its rows. */
const nameBase = (label: string) => (label ?? '').trim().replace(/\s+#?\d+\s*$/, '').trim() || (label ?? '').trim();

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
  /** Leaders only: members covered by the delegation's tickets, of all members. Omitted when unread. */
  cover?: { covered: number; members: number } | null;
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
    const base = nameBase(it.label);
    const ticket = isTicketItem(it.kind, base);
    const key = ticket ? `t:${base}` : `k:${it.kind}`;
    const line = byLine.get(key) ?? { label: ticket ? base : (KIND_GROUP[it.kind] ?? 'Other'), cents: 0, count: 0 };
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

  return (
    <section className="gv-pay-card" aria-label="Your balance">
      <div className="gv-pay-bal">
        <div style={{ minWidth: 180 }}>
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
        {cover && (
          <div>
            <span className="gv-pay-big" style={{ color: INK }}>{cover.covered} of {cover.members}</span>
            <span className="gv-pay-big-cap">Delegates covered</span>
          </div>
        )}
      </div>
    </section>
  );
}
