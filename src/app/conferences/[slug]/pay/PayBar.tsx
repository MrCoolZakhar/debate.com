'use client';

// PayBar: under the To pay rows (prompt 95; prompt 60 redesign). The total
// still owed on the left, and two buttons on the right: Generate invoice and
// Pay. Both open the stepped pop-up (PayFlowPopup), which chooses how many of
// each item. Sticky at the bottom of the screen while there is something to pay.

import { CreditCard, FileText } from 'lucide-react';
import LockedPayButton from '../participant/PaymentsLocked';

const BAR_CSS = `
.gv-pay-bar-btns{display:inline-flex;flex-wrap:wrap;align-items:center;gap:10px}
.gv-pay-bar-cap{display:block;font-size:12.5px;font-weight:700;color:#5A5046}
@media (max-width:639px){
  .gv-pay-bar{flex-wrap:wrap!important}
  .gv-pay-bar-btns{width:100%}
  .gv-pay-bar-btns > *{flex:1 1 auto}
}
`;

export default function PayBar({ totalLabel, onPay, onInvoice, busy, notice, extra, lockedSlug }: {
  /** my_pay_overview's totals.owed_cents, the same To pay as the header (prompt 82); never summed here. */
  totalLabel: string;
  onPay: () => void;
  /** Opens the pop-up in invoice mode; omitted when invoices are not set up. */
  onInvoice?: () => void;
  busy: boolean;
  /** One quiet line, e.g. why a payment could not start. */
  notice?: string;
  /** A second action beside Pay (manual conferences: Upload proof). */
  extra?: React.ReactNode;
  /** Payments are not set up yet (prompt 108): Pay is drawn locked, with a note
   *  and a way to ask the organizers. The conference slug for that link. */
  lockedSlug?: string;
}) {
  return (
    <div className="gv-pay-bar" role="region" aria-label="Pay what you owe">
      <style>{BAR_CSS}</style>
      <span className="gv-pay-bar-sum" aria-live="polite">
        {totalLabel}
        <span className="gv-pay-bar-cap">To pay</span>
        {notice && <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#8B2020' }}>{notice}</span>}
      </span>
      <span className="gv-pay-bar-btns">
        {extra}
        {onInvoice && (
          <button type="button" className="gv-pay-btn gv-pay-outline" disabled={busy} onClick={onInvoice}>
            <FileText size={17} strokeWidth={2.2} aria-hidden /> Generate invoice
          </button>
        )}
        {lockedSlug ? (
          <LockedPayButton slug={lockedSlug} className="gv-pay-btn gv-pay-forest" label="Pay" />
        ) : (
          <button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy} onClick={onPay}>
            <CreditCard size={17} strokeWidth={2.2} aria-hidden /> Pay
          </button>
        )}
      </span>
    </div>
  );
}
