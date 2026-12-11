'use client';

// MoneyPopup — the breakdown behind the Money card (1 Oct 2026): what came in
// and how, what is still owed and for what, and what was never charged. Every
// figure is from financials_dashboard, so it always matches the card. Amounts
// go through the display currency like the rest of Financials.
//
// Prompt 78: the "by type" lines are named by product, one "Delegate Tickets"
// line (a leader's own ticket, the delegation's tickets and the delegates' own
// at the same price), from readProductLines, used only when they add up to the
// dashboard's own totals; otherwise the by-kind lines as before. Payments are
// counted as payments (readPaymentCounts), never as the items they paid.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import { useFinancialsCurrency } from './shared';
import { KIND_ORDER, kindName, type ByKind, type FinancialsDashboard } from './financialsApi';
import { Row } from './dashboardKit';
import { readProductLines, type PaymentCounts, type ProductLine, type ProductLines } from './moneyLines';

export default function MoneyPopup({ d, slug, conferenceId, counts, onClose }: {
  d: FinancialsDashboard; slug: string; conferenceId: string;
  /** Distinct payments by card and by hand; null while read or when it could not be. */
  counts: PaymentCounts | null;
  onClose: () => void;
}) {
  const { disp } = useFinancialsCurrency();
  const m = (c: number) => disp((c || 0) / 100);
  const r = d.received;
  const o = d.outstanding;
  const nc = d.not_charged;

  const kindRows = (by: ByKind) => KIND_ORDER
    .filter(k => (by[k] ?? 0) !== 0)
    .map(k => <Row key={k} label={kindName(k)} amount={m(by[k] ?? 0)} />);

  const [lines, setLines] = useState<ProductLines | null>(null);
  useEffect(() => {
    let alive = true;
    void readProductLines(conferenceId, d.currency).then(l => { if (alive) setLines(l); });
    return () => { alive = false; };
  }, [conferenceId, d.currency]);

  const sum = (ls: ProductLine[]) => ls.reduce((s, l) => s + l.cents, 0);
  const kindTotal = (by: ByKind) => Object.values(by).reduce<number>((s, v) => s + (v ?? 0), 0);
  const productRows = (ls: ProductLine[]) => ls.map(l => (
    <Row key={l.name} label={l.name} sub={l.count > 1 ? `${l.count} items` : undefined} amount={m(l.cents)} />
  ));
  // The product lines only when they match the dashboard's own totals, never a second set of numbers.
  const receivedKinds = lines && sum(lines.received) === kindTotal(r.by_kind ?? {}) ? productRows(lines.received) : kindRows(r.by_kind ?? {});
  const owedKinds = lines && sum(lines.outstanding) === o.total_cents ? productRows(lines.outstanding) : kindRows(o.by_kind ?? {});
  const paymentsWord = (n: number) => `${n} payment${n === 1 ? '' : 's'}`;
  const notCharged = [
    nc.covered_people > 0 && <Row key="cov" label="Covered by their delegation" amount={`${nc.covered_people} ${nc.covered_people === 1 ? 'person' : 'people'}`} />,
    // A waived item's price is set to 0 when it is waived, so waived_cents is
    // often 0: then the count alone says it, never a misleading "$0".
    nc.waived_items > 0 && (nc.waived_cents > 0
      ? <Row key="waived" label="Waived" sub={`${nc.waived_items} item${nc.waived_items === 1 ? '' : 's'}`} amount={m(nc.waived_cents)} />
      : <Row key="waived" label="Waived" amount={`${nc.waived_items} item${nc.waived_items === 1 ? '' : 's'}`} />),
    nc.aid_cents > 0 && <Row key="aid" label="Financial aid" sub={`For ${nc.aid_people} ${nc.aid_people === 1 ? 'person' : 'people'}`} amount={m(nc.aid_cents)} />,
  ].filter(Boolean);

  return (
    <PurchaseShell tone="light" label="Money breakdown" onClose={onClose} panelClass="gv-fd-mid" testId="financials-money">
      <div className="gv-fd-pop">
        <h2 className="gv-fd-pop-title">Where the Money Is</h2>

        <div>
          <p className="gv-fd-sect">Received</p>
          <div className="gv-fd-rows">
            {r.card_cents > 0 && <Row label="Card" sub={counts ? paymentsWord(counts.card) : undefined} amount={m(r.card_cents)} />}
            {r.manual_cents > 0 && <Row label="Manual and proofs" sub={counts ? paymentsWord(counts.manual) : undefined} amount={m(r.manual_cents)} />}
            {r.refunded_cents > 0 && <Row label="Refunded or reversed" sub={`${r.refunded_count} refund${r.refunded_count === 1 ? '' : 's'}`} amount={m(r.refunded_cents)} minus />}
            <Row label="Received" amount={m(r.total_cents)} total />
          </div>
          {receivedKinds.length > 0 && (
            <>
              <p className="gv-fd-sect" style={{ marginTop: 14 }}>Received by Type</p>
              <div className="gv-fd-rows">{receivedKinds}</div>
            </>
          )}
        </div>

        <div>
          <p className="gv-fd-sect">Outstanding</p>
          <div className="gv-fd-rows">
            {owedKinds}
            <Row label="Outstanding" sub={`${o.items} item${o.items === 1 ? '' : 's'} from ${o.people} ${o.people === 1 ? 'person' : 'people'}`} amount={m(o.total_cents)} total />
          </div>
          {o.unclaimed_items > 0 && (
            <p className="gv-fd-note" style={{ marginTop: 10 }}>
              Not claimed yet: {m(o.unclaimed_cents)} on {o.unclaimed_items} imported registration{o.unclaimed_items === 1 ? '' : 's'}. Not counted until they make an account
            </p>
          )}
          {d.in_review.count > 0 && (
            <p className="gv-fd-note" style={{ marginTop: 10 }}>
              {m(d.in_review.total_cents)} waiting for your review
            </p>
          )}
        </div>

        {notCharged.length > 0 && (
          <div>
            <p className="gv-fd-sect">Not Charged</p>
            <div className="gv-fd-rows">{notCharged}</div>
          </div>
        )}

        <div className="gv-fd-footbar">
          <Link href={`/manage/${slug}/financials/invoices`} className="gv-st-btn gv-st-outline" onClick={onClose}>Open invoices</Link>
          <Link href={`/manage/${slug}/financials/history`} className="gv-st-btn gv-st-outline" onClick={onClose}>All transactions</Link>
        </div>
      </div>
    </PurchaseShell>
  );
}
