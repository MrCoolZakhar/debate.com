'use client';

// StartedPayments: "Ongoing Payments" on /pay (prompt 96; prompt 73; renamed in prompt 82), newest first.
// Only payments whose proof was sent or not accepted are listed; a payment still
// waiting for a proof is never held (owner, 9 Dec 2026: "If you don't finish the
// payment and upload the proof, we don't hold that for you. You just backed out"):
// the pay flow cancels it when the person backs out and the server drops any left.
//   pending   Waiting for the organizer to review, View proof, Replace proof
//   rejected  Proof not accepted (Payment not confirmed when there was no proof) with the organizer's reason, Upload a new proof
// `highlight` scrolls one into view and rings it (from an item's lock).
// Prompt 82: the organizer's reason shows only here (never under each item), the items are grouped
// ("Delegate Ticket x 2", "Special …" with its i), the date reads "Started 9 Dec 2026", and a payment
// that was cancelled, expired or never sent (awaiting_proof) shows nowhere.
// In-person payment (prompt 114): a pending payment sent without a proof says
// so, has no View proof, and offers "Add a proof" (replace_proof) instead.

import { PAYMENT_WAY_KIND_WORD } from '@/lib/paymentWayKind';
import { useEffect, useRef, useState } from 'react';
import { Hourglass, XCircle } from 'lucide-react';
import { DANGER, DEEP_GOLD, INK_SOFT } from './payKit';
import { money } from './payApi';
import { finishWithoutProof, type StartedPayment } from './manualApi';
import { compareMoneyItems, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import { specialFeeSentence, type SpecialFeeInfo } from '@/lib/specialFeeReason';
import SpecialFeeInfoButton from '@/components/SpecialFeeInfoButton';
import { moneyDate } from '@/lib/moneyDate';

/** "9 Dec 2026", the standard date on /pay. */
function startedOn(iso: string | null | undefined): string {
  return moneyDate(iso);
}

export default function StartedPayments({ payments: all, highlight, onViewProof, onReplace, onRestart, onChanged, inPerson, wayFor, special, conferenceName, methodName }: {
  payments: StartedPayment[];
  /** Tickets at a special price (special_fee_items), by invoice id: named "Special …" with an i. */
  special?: Map<string, SpecialFeeInfo>;
  conferenceName?: string;
  highlight: string | null;
  onViewProof: (path: string) => void;
  onReplace: (p: StartedPayment) => void;
  onRestart: (p: StartedPayment) => void;
  /** Re-reads the page after a denied in-person payment is sent again without a proof (prompt 90). */
  onChanged?: () => void;
  /** The method the payer picked, by its own name (the main method's or the extra way's); null when it has none (prompt 92). */
  methodName?: (p: StartedPayment) => string | null;
  /** The conference takes in-person payment (prompt 114). */
  inPerson?: boolean;
  /** Several payment methods (prompt 31): a payment started through an extra
   *  method gets that method's in-person rule instead. */
  wayFor?: (p: StartedPayment) => { label: string | null; inPerson: boolean } | null;
}) {
  // Sent or not accepted only: nothing waiting for a proof is held (prompt 73), and a cancelled or
  // expired payment is never listed (prompt 82).
  const payments = all.filter(p => p.status === 'pending' || p.status === 'rejected');
  const refs = useRef(new Map<string, HTMLDivElement>());
  // Finish without proof on a denied in-person payment (prompt 90): asked in place, in the card.
  const [asking, setAsking] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [sendErr, setSendErr] = useState<{ batchId: string; text: string; changed: boolean } | null>(null);
  const sendingRef = useRef(false);

  async function sendAgain(p: StartedPayment) {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(p.batch_id);
    setSendErr(null);
    const r = await finishWithoutProof(p.batch_id);
    sendingRef.current = false;
    setSending(null);
    if (!r.ok) {
      setSendErr({ batchId: p.batch_id, text: r.error, changed: r.code === 'items_changed' });
      return;
    }
    setAsking(null);
    onChanged?.();
  }

  useEffect(() => {
    if (!highlight) return;
    refs.current.get(highlight)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlight]);

  if (payments.length === 0) return null;

  return (
    <section aria-labelledby="gv-pay-started" id="started-payments">
      <p className="gv-pay-sect" id="gv-pay-started">Ongoing Payments</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {payments.map(p => {
          const lit = highlight === p.batch_id;
          const own = wayFor?.(p) ?? null;
          const inPersonHere = own ? own.inPerson : !!inPerson;
          return (
            <div
              key={p.batch_id}
              ref={el => { if (el) refs.current.set(p.batch_id, el); else refs.current.delete(p.batch_id); }}
              className="gv-pay-card"
              style={{ padding: '16px 18px', boxShadow: lit ? '0 0 0 3px var(--gv-accent-light), 0 0 0 4px color-mix(in srgb, var(--gv-accent) 50%, transparent), 0 18px 40px -26px color-mix(in srgb, var(--gv-accent) 60%, transparent)' : undefined, transition: 'box-shadow 300ms ease' }}
            >
              {/* The amount stays at the top right, on a phone too (prompt 92, screen 101). */}
              <div className="flex items-start justify-between gap-4">
                <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                  {p.status === 'pending' && (
                    <p className="gv-pay-state" style={{ margin: 0, color: DEEP_GOLD }}><Hourglass size={15} strokeWidth={2.4} aria-hidden /> {inPersonHere && !p.proof_path ? 'Waiting for the organizers to confirm. No proof uploaded' : 'Waiting for the organizer to review'}</p>
                  )}
                  {p.status === 'rejected' && (
                    <p className="gv-pay-state" style={{ margin: 0, color: DANGER }}><XCircle size={15} strokeWidth={2.4} aria-hidden /> {p.proof_path ? 'Proof not accepted' : 'Payment not confirmed'}</p>
                  )}
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: INK_SOFT }}>Started {startedOn(p.created_at)}</p>
                </div>
                <span style={{ textAlign: 'right', flexShrink: 0, maxWidth: '50%' }}>
                  <span style={{ display: 'block', fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{money(p.total_cents, p.currency)}</span>
                  {(() => {
                    // The method's own name; only a method with no name shows its type ("In person").
                    const kindWord = p.payment_way_kind ? PAYMENT_WAY_KIND_WORD[p.payment_way_kind] : undefined;
                    const via = (methodName?.(p) ?? p.payment_way_name)?.trim() || kindWord || null;
                    return via ? <span style={{ display: 'block', marginTop: 2, fontSize: 12.5, color: INK_SOFT, overflowWrap: 'anywhere' }}>Paying through {via}</span> : null;
                  })()}
                </span>
              </div>

              <div className="gv-pay-rows" style={{ marginTop: 12, background: '#FAF8F3' }}>
                {/* Same name and price as one line "Delegate Ticket x 8" with the total (prompt 68); a special price is its own line. */}
                {groupMoneyItems([...p.items].sort(compareMoneyItems), { amountOf: i => i.amount_cents, stateOf: i => (special?.has(i.invoice_id) ? 'special' : '') }).map(g => {
                  const info = special?.get(g.items[0].invoice_id);
                  return (
                    <div key={g.key} className="gv-pay-row">
                      <span style={{ overflowWrap: 'anywhere' }}>
                        {groupLabel(g)}
                        {info && <SpecialFeeInfoButton text={specialFeeSentence(info, conferenceName ?? '', (n, cur) => money(Math.round(n * 100), cur))} />}
                      </span>
                      <b>{money(g.total, p.currency)}</b>
                    </div>
                  );
                })}
              </div>

              {p.status === 'rejected' && p.review_note?.trim() && (
                <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.5, overflowWrap: 'anywhere' }}><b>Reason:</b> {p.review_note}</p>
              )}

              <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 14 }}>
                {p.status === 'pending' && (
                  <>
                    {p.proof_path && <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => onViewProof(p.proof_path!)}>View proof</button>}
                    <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => onReplace(p)}>{p.proof_path ? 'Replace proof' : 'Add a proof'}</button>
                  </>
                )}
                {p.status === 'rejected' && !inPersonHere && (
                  <button type="button" className="gv-pay-btn gv-pay-forest" onClick={() => onRestart(p)}>Upload a new proof</button>
                )}
                {/* A denied in-person payment (prompt 90): send it again without a proof, or pay again. */}
                {p.status === 'rejected' && inPersonHere && asking !== p.batch_id && (
                  <>
                    <button type="button" className="gv-pay-btn gv-pay-forest" onClick={() => { setSendErr(null); setAsking(p.batch_id); }}>Finish without proof</button>
                    <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => onRestart(p)}>Pay again</button>
                  </>
                )}
              </div>
              {p.status === 'rejected' && inPersonHere && asking === p.batch_id && (
                <div style={{ marginTop: 12 }}>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
                    Send this payment to the organizers again without a proof? They check they received {money(p.total_cents, p.currency)} from you before it counts.
                  </p>
                  <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 10 }}>
                    <button type="button" className="gv-pay-btn gv-pay-forest" disabled={sending === p.batch_id} onClick={() => { void sendAgain(p); }}>
                      {sending === p.batch_id ? 'Sending' : 'Send it'}
                    </button>
                    <button type="button" className="gv-pay-btn gv-pay-outline" disabled={sending === p.batch_id} onClick={() => { setAsking(null); setSendErr(null); }}>Cancel</button>
                  </div>
                </div>
              )}
              {sendErr?.batchId === p.batch_id && (
                <div role="alert" style={{ marginTop: 10 }}>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: DANGER, overflowWrap: 'anywhere' }}>{sendErr.text}</p>
                  {sendErr.changed && (
                    <button type="button" className="gv-pay-btn gv-pay-outline" style={{ marginTop: 10 }} onClick={() => { setSendErr(null); setAsking(null); onRestart(p); }}>Pay again</button>
                  )}
                </div>
              )}

            </div>
          );
        })}
      </div>
    </section>
  );
}
