'use client';

// ReceiptsPersonPopup — one person's payments on the Receipts page (prompt 89,
// 10 Dec 2026). Opened from a row: every payment as a card (newest first) with
// the items it paid, a tick each, and "Generate receipt" for the ticked ones
// (create_money_document 'receipt'). A payment with refunds offers "Generate
// refund receipt" (create_money_document 'refund' with its refund keys), or the
// number of the refund receipt already made. "Receipts made" lists their
// receipts and refund receipts.
//
// Pop-ups never stack: the document editor and the invoice details form are
// steps drawn inside this pop-up with Back. A no_settings answer opens the
// invoice details form as a step, and once saved the same document is made.
// Closing from anywhere closes everything and the page re-reads its list.

import { useRef, useState } from 'react';
import { CreditCard, Landmark } from 'lucide-react';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import { friendlyError } from '@/lib/friendlyError';
import { compareMoneyItems, displayName, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import DelegationPopupLink from '@/app/manage/[slug]/DelegationPopupLink';
import { READ_ONLY_LINE, formatDate } from '../dashboardKit';
import { cents } from '../financialsApi';
import StepBack from '../StepBack';
import DocumentEditor from './DocumentEditor';
import InvoiceDetailsPopup from './InvoiceDetailsPopup';
import { DOCS_CSS } from './docsKit';
import { createDocument, readInvoiceSettings, type InvoiceSettings, type MoneyPayment } from './documentsApi';
import { netOf, type ReceiptPerson } from './DocsLists';

const DANGER = '#8B2020';
const INK_SOFT = '#5A5046';

/** What to make once the invoice details are saved. */
type Make = { kind: 'receipt' | 'refund'; keys: string[] };
type Step = { kind: 'doc'; id: string } | { kind: 'details'; make: Make };

function howWords(p: MoneyPayment): string {
  return p.how === 'card' ? 'Card' : p.how === 'proof' ? 'Proof approved' : 'Recorded by the organisers';
}

export default function ReceiptsPersonPopup({ person, conferenceId, readOnly, onClose, onChanged }: {
  person: ReceiptPerson;
  conferenceId: string;
  readOnly: boolean;
  /** Closed; the page re-reads its list. */
  onClose: () => void;
  /** A document was made: the page re-reads its list, so this pop-up's receipts catch up. */
  onChanged: () => void;
}) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [settingsErr, setSettingsErr] = useState('');

  const payments = person.payments;
  const currency = person.currency;
  const chosen = payments.filter(p => ticked.has(p.key));
  const chosenTotal = chosen.reduce((s, p) => s + netOf(p), 0);
  const docNumber = new Map<string, string>();
  for (const d of person.docs) docNumber.set(d.document_id, d.number);
  for (const p of payments) for (const d of p.documents) if (!docNumber.has(d.document_id)) docNumber.set(d.document_id, d.number);

  const openDetails = (make: Make) => {
    setSettings(null); setSettingsErr('');
    setStep({ kind: 'details', make });
    readInvoiceSettings(conferenceId)
      .then(setSettings)
      .catch(e => setSettingsErr(friendlyError(e, 'Your invoice details could not be read. Try again in a moment.')));
  };

  /** Make a receipt or a refund receipt, then open it as a step. */
  const make = async (m: Make, busyKey: string) => {
    if (busyRef.current || m.keys.length === 0) return;
    busyRef.current = true; setBusy(busyKey); setErr('');
    const r = await createDocument(conferenceId, m.kind, person.applicationId, m.keys, null);
    busyRef.current = false; setBusy(null);
    if (!r.ok) {
      if (r.code === 'no_settings') { openDetails(m); return; }
      setStep(null);
      setErr(r.error);
      return;
    }
    if (m.kind === 'receipt') setTicked(new Set());
    onChanged();
    setStep({ kind: 'doc', id: r.data.document_id });
  };

  const toggle = (key: string) => {
    setErr('');
    setTicked(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const closeAll = () => { onChanged(); onClose(); };
  const back = () => setStep(null);

  const stepBody = !step ? null
    : step.kind === 'doc' ? (
      <DocumentEditor inline documentId={step.id} payerName={person.name} readOnly={readOnly}
        onClose={() => { setStep(null); onChanged(); }} onChanged={onChanged} />
    ) : settings ? (
      <InvoiceDetailsPopup inline conferenceId={conferenceId} initial={settings} readOnly={readOnly}
        onClose={back} onSaved={() => { void make(step.make, step.make.kind === 'receipt' ? 'receipt' : 'refund'); }} />
    ) : (
      <div className="gv-md-left" style={{ paddingBottom: 30 }}>
        <StepBack onBack={back} />
        {settingsErr
          ? <p className="gv-st-err" role="alert">{settingsErr} <button type="button" className="gv-st-link" onClick={() => openDetails(step.make)}>Try again</button></p>
          : <p className="gv-st-quiet" aria-live="polite">Reading your invoice details</p>}
      </div>
    );

  const docLink = (id: string, text: string) => (
    <button key={id} type="button" className="gv-st-link" style={{ fontSize: 13 }} onClick={() => setStep({ kind: 'doc', id })}>{text}</button>
  );

  return (
    <>
      <style>{DOCS_CSS}</style>
      <PurchaseShell tone="light" label={step ? (step.kind === 'doc' ? 'Document' : 'Your invoice details') : `${person.name}: receipts`}
        onClose={closeAll} panelClass={step ? 'gv-md-studio' : 'gv-fd-wide'} testId="financials-receipts-person">
        {stepBody ?? (
          <div className="gv-fd-pop">
            {/* Header */}
            <div className="flex items-start justify-between gap-5 flex-wrap" style={{ paddingRight: 40 }}>
              <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                <h2 className="gv-fd-pop-title" style={{ paddingRight: 0, overflowWrap: 'anywhere' }}>{person.name}</h2>
                {person.delegation && (
                  <p className="gv-fd-note" style={{ marginTop: 4, overflowWrap: 'anywhere' }}>
                    <DelegationPopupLink societyName={person.delegation} tab="payments">{person.delegation}</DelegationPopupLink>
                  </p>
                )}
              </div>
              <div className="flex items-start gap-6 flex-wrap">
                <Num label="Paid" value={cents(person.net, currency)} color="#1B3828" />
                {person.refunded > 0 && <Num label="Refunded" value={cents(person.refunded, currency)} color={DANGER} />}
              </div>
            </div>

            {readOnly && <p className="gv-fd-note">{READ_ONLY_LINE}</p>}

            {/* Payments */}
            <section aria-labelledby="gv-rc-pay" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="gv-fd-sect" id="gv-rc-pay">Payments</p>
              {payments.map(p => {
                const on = ticked.has(p.key);
                const groups = groupMoneyItems([...p.items].sort(compareMoneyItems), {
                  labelOf: i => displayName(i.label),
                  amountOf: i => i.amount_cents,
                  stateOf: i => i.kind,
                });
                const refunds = p.refunds ?? [];
                const refundDocIds = [...new Set(refunds.map(r => r.document_id).filter((x): x is string => !!x))];
                const allRefundsHaveDoc = refunds.length > 0 && refunds.every(r => !!r.document_id);
                // The payment's receipts, without its refund receipts (those show by the refund line).
                const receiptDocs = p.documents.filter(d => !refundDocIds.includes(d.document_id));
                return (
                  <div key={p.key} style={{ borderRadius: 14, background: '#FFFFFF', padding: '12px 14px', boxShadow: on ? 'inset 0 0 0 2px #1B3828' : undefined }}>
                    <div className="flex items-start gap-3 flex-wrap">
                      <label className="flex items-start gap-3" style={{ flex: '1 1 220px', minWidth: 0, cursor: readOnly ? 'default' : 'pointer' }}>
                        {!readOnly && (
                          <input type="checkbox" checked={on} onChange={() => toggle(p.key)}
                            aria-label={`Select the payment on ${formatDate(p.at)}`}
                            style={{ width: 20, height: 20, accentColor: '#1B3828', flexShrink: 0, marginTop: 1 }} />
                        )}
                        <span style={{ display: 'inline-flex', color: '#2A5A3C', marginTop: 2 }} aria-hidden>
                          {p.how === 'card' ? <CreditCard size={16} strokeWidth={2.2} /> : <Landmark size={16} strokeWidth={2.2} />}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{howWords(p)}</span>
                          <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>{formatDate(p.at)}</span>
                        </span>
                      </label>
                      <span style={{ textAlign: 'right', marginLeft: 'auto' }}>
                        <span style={{ display: 'block', fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{cents(p.total_cents, p.currency)}</span>
                        {(p.refunded_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, color: DANGER, fontVariantNumeric: 'tabular-nums' }}>{cents(p.refunded_cents!, p.currency)} refunded</span>}
                        {(p.undone_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{cents(p.undone_cents!, p.currency)} marked unpaid</span>}
                      </span>
                    </div>

                    {groups.length > 0 && (
                      <div className="gv-fd-rows" style={{ marginTop: 8 }}>
                        {groups.map(g => (
                          <div key={g.key} className="gv-fd-row">
                            <span className="gv-fd-row-label" style={{ overflowWrap: 'anywhere' }}>{groupLabel(g)}</span>
                            <span className="gv-fd-row-amt">{cents(g.total, p.currency)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(receiptDocs.length > 0 || refunds.length > 0) && (
                      <div className="flex items-center flex-wrap" style={{ gap: '6px 14px', marginTop: 8 }}>
                        {receiptDocs.map(d => docLink(d.document_id, d.number))}
                        {refundDocIds.map(id => docLink(id, docNumber.get(id) ?? 'Refund receipt'))}
                        {refunds.length > 0 && !allRefundsHaveDoc && !readOnly && (
                          <button type="button" className="gv-st-btn gv-st-outline" disabled={busy !== null}
                            onClick={() => { void make({ kind: 'refund', keys: refunds.map(r => r.key) }, `refund:${p.key}`); }}>
                            {busy === `refund:${p.key}` ? 'Making it' : 'Generate refund receipt'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Receipts made */}
            {person.docs.length > 0 && (
              <section aria-labelledby="gv-rc-made">
                <p className="gv-fd-sect" id="gv-rc-made">Receipts Made</p>
                <div className="gv-fd-rows">
                  {person.docs.map(d => (
                    <button key={d.document_id} type="button" className="gv-fd-row focus:outline-none"
                      onClick={() => setStep({ kind: 'doc', id: d.document_id })}
                      style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }}>
                      <span className="gv-fd-row-label">
                        {d.kind === 'refund' ? 'Refund receipt' : 'Receipt'} {d.number}
                        <small>{formatDate(d.created_at)}{d.sent_to_payer_at ? ' · Sent to them' : ''}</small>
                      </span>
                      <span className="gv-fd-row-amt">{cents(d.kind === 'refund' ? d.paid_cents : d.subtotal_cents, d.currency)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {err && <p className="gv-st-err" role="alert">{err}</p>}

            {/* Generate receipt for the ticked payments */}
            {!readOnly && (
              <div className="gv-inv-bulk" role="region" aria-label="Make a receipt for the selected payments" style={{ bottom: 0 }}>
                <span className="gv-inv-bulk-count">
                  {chosen.length} payment{chosen.length === 1 ? '' : 's'} selected · {cents(chosenTotal, currency)}
                </span>
                <button type="button" className="gv-st-btn gv-st-forest" disabled={busy !== null || chosen.length === 0}
                  onClick={() => { void make({ kind: 'receipt', keys: chosen.map(p => p.key) }, 'receipt'); }}>
                  {busy === 'receipt' ? 'Making the receipt' : 'Generate receipt'}
                </button>
                <button type="button" className="gv-st-link" onClick={() => { setTicked(new Set(payments.map(p => p.key))); setErr(''); }}>Select all</button>
                <button type="button" className="gv-st-link" onClick={() => { setTicked(new Set()); setErr(''); }}>Clear</button>
              </div>
            )}
          </div>
        )}
      </PurchaseShell>
    </>
  );
}

function Num({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div>
      <span style={{ display: 'block', fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em', color, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: INK_SOFT }}>{label}</span>
    </div>
  );
}
