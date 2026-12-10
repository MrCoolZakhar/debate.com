'use client';

// ReceiptsList and ReceiptPopup — every payment as a receipt (prompt 95):
// the date, how it was paid, the total and what was refunded; opening one
// shows each item and the total they add up to. Since prompt 98 the receipt
// offers "Download receipt (PDF)" once the conference has its invoice details.
// Since prompt 102 Paid lists ONLY these receipts: a card says when something
// happened to its items (Refund requested, Refunded, Partly refunded, Disputed),
// and refunds are asked for from the receipt pop-up ("Request a refund", and
// "I haven't received it" beside a line refunded by hand). Since prompt 109
// the pop-up lists each refund of the payment with "Download refund receipt",
// and every download says "Making the PDF..." then "Downloaded".

import { ChevronRight, CreditCard, Download, Landmark, ReceiptText } from 'lucide-react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { DANGER, GREEN, INK_SOFT } from './payKit';
import { money, shortDate, type PayItem, type PayPayment, type PayRefund } from './payApi';
import { DownloadStatus, refundLine, type DownloadPhase } from './PayDocuments';
import { refundVia } from './ItemList';
import { compareMoneyItems, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import { specialFeeSentence, type SpecialFeeInfo } from '@/lib/specialFeeReason';
import SpecialFeeInfoButton from '@/components/SpecialFeeInfoButton';

export function howWords(how: PayPayment['how']): string {
  if (how === 'card') return 'Card';
  if (how === 'proof') return 'Proof approved';
  return 'Recorded by the organizers';
}

/** What happened to a payment's items since, in two words; null when nothing did. */
export function receiptEvent(p: PayPayment, itemsById: Map<string, PayItem>): string | null {
  const states = p.items.map(i => itemsById.get(i.invoice_id)?.state);
  if (states.includes('disputed')) return 'Disputed';
  if (states.includes('refund_requested')) return 'Refund requested';
  const refunded = p.refunded_cents ?? 0;
  if (refunded > 0) return refunded >= p.total_cents ? 'Refunded' : 'Partly refunded';
  // A Mark unpaid moved no money (prompt 105): said plainly, never as a refund.
  if ((p.undone_cents ?? 0) > 0) return 'Marked unpaid by the organizers';
  return null;
}

export default function ReceiptsList({ payments, itemsById, onOpen }: {
  payments: PayPayment[];
  /** The overview's items, so a card can say what happened to its own. */
  itemsById: Map<string, PayItem>;
  onOpen: (key: string) => void;
}) {
  if (payments.length === 0) return null;
  return (
    <section aria-labelledby="gv-pay-paid">
      <p className="gv-pay-sect" id="gv-pay-paid">Paid</p>
      <div className="gv-pay-receipts">
        {payments.map(p => (
          <button key={p.key} type="button" className="gv-pay-receipt" onClick={() => onOpen(p.key)} aria-label={`Receipt from ${shortDate(p.at)}, ${money(p.total_cents, p.currency)}`}>
            <span style={{ display: 'inline-flex', color: GREEN }} aria-hidden>
              {p.how === 'card' ? <CreditCard size={18} strokeWidth={2.2} /> : <Landmark size={18} strokeWidth={2.2} />}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{howWords(p.how)}</span>
              <span style={{ display: 'block', fontSize: 13, color: INK_SOFT }}>{shortDate(p.at)}</span>
              {receiptEvent(p, itemsById) && (
                <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: receiptEvent(p, itemsById) === 'Disputed' ? DANGER : INK_SOFT }}>{receiptEvent(p, itemsById)}</span>
              )}
            </span>
            <span style={{ textAlign: 'right' }}>
              <span style={{ display: 'block', fontSize: 16, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{money(p.total_cents, p.currency)}</span>
              {(p.refunded_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, color: DANGER, fontVariantNumeric: 'tabular-nums' }}>{money(p.refunded_cents!, p.currency)} refunded</span>}
            </span>
            <ChevronRight size={18} strokeWidth={2.2} aria-hidden style={{ color: INK_SOFT }} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function ReceiptPopup({ payment, conferenceName, onClose, pdf, itemsById, onRequestRefund, onNotReceived, special, specialConferenceName }: {
  /** Tickets at a special price (special_fee_items), by invoice id: named "Special …" with an i (prompt 82). */
  special?: Map<string, SpecialFeeInfo>;
  /** The conference's short name for the special fee's sentence. */
  specialConferenceName?: string;
  payment: PayPayment; conferenceName: string; onClose: () => void;
  /** Only when the conference has set up its invoice details (prompt 98). */
  pdf?: {
    /** The download being made now and the one just done: 'receipt' or 'refund:<key>' (prompt 109). */
    busy: string | null; done: string | null; error: string;
    onDownload: () => void; onRefund: (r: PayRefund) => void;
  } | null;
  /** The overview's items: which of this payment's lines can be refunded, or were refunded by hand. */
  itemsById: Map<string, PayItem>;
  /** Opens the refund request with this payment's refundable items, all ticked. */
  onRequestRefund: (items: PayItem[]) => void;
  /** "I haven't received it" for a line refunded by hand: every item of that line (prompt 68). */
  onNotReceived: (items: PayItem[]) => void;
}) {
  const refundable = payment.items.map(i => itemsById.get(i.invoice_id)).filter((i): i is PayItem => !!i && i.can_request_refund);
  // The payment's own recorded total (prompt 88), never its items added up again.
  const sum = payment.total_cents;
  const phaseOf = (slot: string): DownloadPhase => (pdf?.busy === slot ? 'making' : pdf?.done === slot ? 'done' : 'idle');
  const refunds = payment.refunds ?? [];
  return (
    <>
      <style>{PURCHASE_CSS}</style>
      <PurchaseShell tone="light" label="Receipt" onClose={onClose} panelClass="gv-pay-mid" testId="pay-receipt">
        <div style={{ padding: '28px 26px 26px', display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>
          <div style={{ paddingRight: 40 }}>
            <span style={{ display: 'inline-flex', width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: 'color-mix(in srgb, var(--gv-accent-light) 45%, transparent)', color: 'var(--gv-main)' }} aria-hidden>
              <ReceiptText size={22} strokeWidth={2.2} />
            </span>
            <h2 style={{ margin: '12px 0 0', fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', color: '#1C1410' }}>Receipt</h2>
            <p style={{ margin: '4px 0 0', fontSize: 14.5, color: INK_SOFT, overflowWrap: 'anywhere' }}>{conferenceName}</p>
          </div>
          <div className="gv-pay-rows">
            <div className="gv-pay-row"><span>Date</span><b>{shortDate(payment.at)}</b></div>
            <div className="gv-pay-row"><span>Paid by</span><b>{howWords(payment.how)}</b></div>
          </div>
          <div className="gv-pay-rows">
            {/* Same name, price and state as one line "Delegate Ticket x 8" with the total (prompt 68). */}
            {groupMoneyItems([...payment.items].sort(compareMoneyItems), {
              amountOf: i => i.amount_cents,
              stateOf: i => {
                const it = itemsById.get(i.invoice_id);
                const manual = it?.state === 'refunded' && it.refund && refundVia(it.refund.method) !== 'card';
                return `${it?.state ?? ''}|${manual ? 'manual' : ''}|${manual && it!.not_received_reported ? 'reported' : ''}|${special?.has(i.invoice_id) ? 'special' : ''}`;
              },
            }).map(g => {
              const i = g.items[0];
              const it = itemsById.get(i.invoice_id);
              const manualRefund = it?.state === 'refunded' && it.refund && refundVia(it.refund.method) !== 'card';
              const groupItems = g.items.map(x => itemsById.get(x.invoice_id)).filter((x): x is PayItem => !!x);
              const info = special?.get(i.invoice_id);
              return (
                <div key={g.key} className="gv-pay-row" style={{ flexWrap: 'wrap' }}>
                  <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>
                    {info ? `Special ${groupLabel(g)}` : groupLabel(g)}
                    {info && <SpecialFeeInfoButton text={specialFeeSentence(info, specialConferenceName ?? conferenceName, (v, cur) => money(Math.round(v * 100), cur))} />}
                    {it?.state === 'refunded' && <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>Refunded</span>}
                    {it?.state === 'refund_requested' && <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>Refund requested</span>}
                    {it?.state === 'disputed' && <span style={{ display: 'block', fontSize: 12.5, color: DANGER }}>Disputed</span>}
                    {manualRefund && (it!.not_received_reported
                      ? <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>You told the organizers you haven&apos;t received it</span>
                      : <button type="button" className="gv-pay-link" style={{ fontSize: 13, marginTop: 2 }} onClick={() => onNotReceived(groupItems)}>I haven&apos;t received it</button>)}
                  </span>
                  <b>{money(g.total, payment.currency)}</b>
                </div>
              );
            })}
            <div className="gv-pay-row" style={{ fontWeight: 800 }}><span>Total</span><b style={{ color: 'var(--gv-main)' }}>{money(sum, payment.currency)}</b></div>
          </div>
          {(payment.refunded_cents ?? 0) > 0 && (
            <p style={{ margin: 0, fontSize: 14, color: DANGER }}>{money(payment.refunded_cents!, payment.currency)} of this was refunded</p>
          )}
          {(payment.undone_cents ?? 0) > 0 && (
            <p style={{ margin: 0, fontSize: 14, color: INK_SOFT }}>Marked unpaid by the organizers</p>
          )}
          {refundable.length > 0 && (
            <div><button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => onRequestRefund(refundable)}>Request a refund</button></div>
          )}
          {pdf && refunds.length > 0 && (
            <div className="gv-pay-rows">
              {refunds.map(r => {
                const ph = phaseOf(`refund:${r.key}`);
                return (
                  <div key={r.key} className="gv-pay-row" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ overflowWrap: 'anywhere', minWidth: 0, flex: '1 1 200px' }}>{refundLine(r, payment.currency)}</span>
                    <button type="button" className="gv-pay-link" style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      disabled={pdf.busy !== null} aria-live="polite" onClick={() => pdf.onRefund(r)}>
                      <DownloadStatus phase={ph} idle="Download refund receipt" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {pdf && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <button type="button" className="gv-pay-btn gv-pay-forest" disabled={pdf.busy !== null} aria-live="polite" onClick={pdf.onDownload}>
                  {phaseOf('receipt') === 'idle' && <Download size={16} strokeWidth={2.4} aria-hidden />}{' '}
                  <DownloadStatus phase={phaseOf('receipt')} idle="Download receipt (PDF)" />
                </button>
              </div>
              {pdf.error && <p className="gv-pay-err" role="alert">{pdf.error}</p>}
            </div>
          )}
        </div>
      </PurchaseShell>
    </>
  );
}
