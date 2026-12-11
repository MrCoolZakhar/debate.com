'use client';

// RefundDialog — refunding whole items (1 Oct 2026). Reused by the Invoices
// page (prompt 93), so its props stay general.
//
// Two paths, decided per item by how it was paid:
//   card   -> refund-items (Stripe sends the money back; Stripe keeps its fee)
//   manual -> the organizer sends the money back themselves, then records it
//             here with record_manual_refund (method required, proof optional
//             but confirmed when missing).
// A mixed selection shows both sections, each with its own button. Whole items
// only: there is never an amount field. When every section has landed the
// dialog closes, toasts, and calls onDone; closing after only one of two
// sections landed calls onDone too, so the page behind re-reads.
//
// Prompt 93 (Christian, 10 Dec 2026): a fully refunded Delegate or Advisor
// Ticket goes back to owed in the database and nobody loses cover, so there is
// no "Who Loses Their Cover?" step any more; one line says where the tickets go.

import { useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { cents, recordManualRefund, refundCardItems, uploadRefundProof, type RefundItem } from './financialsApi';
import { Row } from './dashboardKit';
import { compareMoneyItems, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import CountStepper from '@/components/money/CountStepper';
import StepBack from './StepBack';

type Method = 'bank_transfer' | 'cash' | 'other';
const METHODS: { v: Method; label: string }[] = [
  { v: 'bank_transfer', label: 'Bank transfer' },
  { v: 'cash', label: 'Cash' },
  { v: 'other', label: 'Other' },
];
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

export default function RefundDialog({ items: allItems, countable, startCount, ticketIds, leaderName, currency, conferenceId, todoId, onDone, onClose, inline = false }: {
  items: RefundItem[];
  /** One grouped row ("Delegate Ticket x 8", prompt 68): asks "How many to refund" and refunds the first k. */
  countable?: boolean;
  /** The count the drawer's stepper showed for that row (prompt 93); the whole group when missing. */
  startCount?: number;
  /** The Delegate and Advisor Tickets among the items, for the line about where they go (prompt 93). */
  ticketIds?: string[];
  /** Whose payments page the refunded tickets go back to. */
  leaderName?: string | null;
  currency: string;
  conferenceId: string;
  todoId?: string;
  /** Called once a refund has landed (the dialog has closed by then). */
  onDone: () => void;
  /** Closed with nothing refunded. */
  onClose: () => void;
  /** Drawn inside another pop-up as a step with Back (prompt 76), never a pop-up of its own. */
  inline?: boolean;
}) {
  // How many of a grouped row to refund (prompt 68): the first k items; every other caller refunds all of them.
  const [howMany, setHowMany] = useState(startCount ?? allItems.length);
  const items = countable ? allItems.slice(0, Math.max(1, Math.min(allItems.length, howMany))) : allItems;
  const card = items.filter(i => i.paid_by_card);
  const manual = items.filter(i => !i.paid_by_card);
  const cardTotal = card.reduce((s, i) => s + i.amount_cents, 0);
  const manualTotal = manual.reduce((s, i) => s + i.amount_cents, 0);

  const [cardLanded, setCardDone] = useState(false);
  const [manualLanded, setManualDone] = useState(false);
  const cardDone = cardLanded || card.length === 0;
  const manualDone = manualLanded || manual.length === 0;
  // Groups for display only (prompt 68): what is sent is still every chosen item's id.
  const rowsOf = (list: RefundItem[]) => groupMoneyItems([...list].sort(compareMoneyItems), { amountOf: i => i.amount_cents })
    .map(g => <Row key={g.key} label={groupLabel(g)} amount={cents(g.total, currency)} />);
  const landedRef = useRef(false);

  const isTicket = (i: RefundItem) => !!ticketIds && ticketIds.includes(i.invoice_id);
  const hasTickets = items.some(isTicket);

  // Card section
  const [reason, setReason] = useState('');
  const [cardBusy, setCardBusy] = useState(false);
  const [cardErr, setCardErr] = useState('');
  const cardBusyRef = useRef(false);

  // Manual section
  const [method, setMethod] = useState<Method | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [confirmNoProof, setConfirmNoProof] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualErr, setManualErr] = useState('');
  const manualBusyRef = useRef(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const finishIfAll = (nextCard: boolean, nextManual: boolean, message: string) => {
    landedRef.current = true;
    if (nextCard && nextManual) {
      notifyOk(message, 'financials');
      onDone();
    }
  };

  const close = () => {
    if (landedRef.current) onDone();
    else onClose();
  };

  const runCard = async () => {
    if (cardBusyRef.current || cardDone) return;
    cardBusyRef.current = true;
    setCardBusy(true);
    setCardErr('');
    try {
      const res = await refundCardItems(card.map(i => i.invoice_id), reason, todoId);
      if (!res.ok) {
        setCardErr(res.error);
        if (res.partial) landedRef.current = true;
        return;
      }
      setCardDone(true);
      landedRef.current = true;
      finishIfAll(true, manualDone, `${cents(cardTotal, currency)} is on its way back to their card`);
    } finally {
      cardBusyRef.current = false;
      setCardBusy(false);
    }
  };

  const runManual = async () => {
    if (manualBusyRef.current || manualDone) return;
    if (!method) { setManualErr('Choose how you sent the money back.'); return; }
    if (!file && !confirmNoProof) { setConfirmNoProof(true); setManualErr(''); return; }
    manualBusyRef.current = true;
    setManualBusy(true);
    setManualErr('');
    try {
      let path: string | null = null;
      if (file) {
        const up = await uploadRefundProof(conferenceId, file);
        if ('error' in up) { setManualErr(up.error); return; }
        path = up.path;
      }
      const res = await recordManualRefund(manual.map(i => i.invoice_id), method, path, note, todoId);
      if (!res.ok) { setManualErr(res.error); return; }
      setManualDone(true);
      landedRef.current = true;
      finishIfAll(cardDone, true, `Refund of ${cents(manualTotal, currency)} recorded`);
    } finally {
      manualBusyRef.current = false;
      setManualBusy(false);
    }
  };

  const pickFile = (f: File | null) => {
    setManualErr('');
    if (!f) { setFile(null); return; }
    const ok = f.type.startsWith('image/') || f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (!ok) { setManualErr('Attach an image or a PDF.'); return; }
    if (f.size > MAX_PROOF_BYTES) { setManualErr('That file is over 10 MB. Attach a smaller one.'); return; }
    setFile(f);
    setConfirmNoProof(false);
  };

  const nothingLanded = !cardLanded && !manualLanded;
  const askCount = countable && allItems.length > 1 && nothingLanded;
  const busyAny = cardBusy || manualBusy;

  const body = (
      <div className="gv-fd-pop">
        {inline && <StepBack onBack={close} disabled={busyAny} />}
        <h2 className="gv-fd-pop-title">Refund</h2>
        {askCount && (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="gv-fd-label" style={{ margin: 0 }}>How many to refund</span>
            <CountStepper value={items.length} max={allItems.length} label="How many to refund" onChange={setHowMany} />
          </div>
        )}

        {hasTickets && (
          <p className="gv-fd-note" style={{ overflowWrap: 'anywhere' }}>
            Refunded tickets go back to owed on {leaderName ? `${leaderName}'s` : "the leader's"} payments page. The delegates they cover stay owed by the delegation.
          </p>
        )}

        {card.length > 0 && (
          <section aria-label="Card refund" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {manual.length > 0 && <p className="gv-fd-sect">Paid by card</p>}
            <div className="gv-fd-rows">
              {rowsOf(card)}
            </div>
            {cardDone ? (
              <p className="gv-st-ok" role="status">Sent back to their card</p>
            ) : (
              <>
                <p className="gv-fd-note">This sends {cents(cardTotal, currency)} back to their card through Stripe. Stripe keeps its fee</p>
                <div>
                  <label className="gv-fd-label" htmlFor="gv-fd-refund-reason">Reason (optional)</label>
                  <textarea id="gv-fd-refund-reason" className="gv-fd-text max-sm:text-[16px]!" style={{ minHeight: 72 }} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
                </div>
                {cardErr && <p className="gv-st-err" role="alert">{cardErr}</p>}
                <div>
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { void runCard(); }} disabled={cardBusy}>
                    {cardBusy ? 'Refunding' : `Refund ${cents(cardTotal, currency)}`}
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {manual.length > 0 && (
          <section aria-label="Manual refund" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {card.length > 0 && <p className="gv-fd-sect">Paid manually</p>}
            <div className="gv-fd-rows">
              {rowsOf(manual)}
            </div>
            {manualDone ? (
              <p className="gv-st-ok" role="status">Refund recorded</p>
            ) : (
              <>
                <p className="gv-fd-note">Send the money back yourself first, then record it here</p>
                <div>
                  <span className="gv-fd-label" id="gv-fd-refund-how">How did you send it?</span>
                  <div className="gv-fd-seg" role="radiogroup" aria-labelledby="gv-fd-refund-how">
                    {METHODS.map(x => (
                      <button key={x.v} type="button" role="radio" aria-checked={method === x.v} onClick={() => { setMethod(x.v); setManualErr(''); }}>
                        {x.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="gv-fd-label">Proof of the refund (optional)</span>
                  <input ref={fileRef} type="file" accept="image/*,application/pdf" className="sr-only" onChange={e => pickFile(e.target.files?.[0] ?? null)} />
                  {file ? (
                    <div className="flex items-center gap-2" style={{ fontSize: 14 }}>
                      <span style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{file.name}</span>
                      <button type="button" className="gv-st-link" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }} aria-label="Remove the proof">
                        <X size={14} strokeWidth={2.4} style={{ display: 'inline', verticalAlign: '-2px' }} /> Remove
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="gv-st-btn gv-st-outline" onClick={() => fileRef.current?.click()}>
                      <FileUp size={16} strokeWidth={2.2} /> Attach a file
                    </button>
                  )}
                </div>
                <div>
                  <label className="gv-fd-label" htmlFor="gv-fd-refund-note">Note (optional)</label>
                  <textarea id="gv-fd-refund-note" className="gv-fd-text max-sm:text-[16px]!" style={{ minHeight: 72 }} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
                </div>
                {confirmNoProof && !file && (
                  <p className="gv-fd-warn" role="alert">No proof attached. Record the refund anyway?</p>
                )}
                {manualErr && <p className="gv-st-err" role="alert">{manualErr}</p>}
                <div>
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { void runManual(); }} disabled={manualBusy}>
                    {manualBusy ? 'Recording' : confirmNoProof && !file ? 'Record without proof' : 'Record refund'}
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
  );

  if (inline) return body;
  return (
    <PurchaseShell tone="light" label="Refund" onClose={close} panelClass="gv-fd-mid" testId="financials-refund">
      {body}
    </PurchaseShell>
  );
}
