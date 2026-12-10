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
// Prompt 77 (Christian, 10 Dec 2026): refunding delegation tickets (pledge_spot)
// of one delegation takes spare tickets first, with no extra step. Only when it
// takes away more tickets than there are spares does the organiser tick who
// loses their cover ("Who Loses Their Cover?", after How many); once the refund
// lands, organiser_set_cover_after_refund keeps exactly the others, in their
// cover order. A refund a leader asked for (todoId) never asks and never calls it.

import { useEffect, useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import {
  cents, readDelegationCover, readRefundDelegation, recordManualRefund, refundCardItems, setCoverAfterRefund, uploadRefundProof,
  type CoverMember, type DelegationCover, type RefundItem,
} from './financialsApi';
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
/** Faculty advisors first, then head delegates, then delegates (CLAUDE.md §8, rule 17). */
const ROLE_RANK: Record<string, number> = { 'faculty-advisor': 0, 'head-delegate': 1, delegate: 2 };
const ROLE_WORD: Record<string, string> = { 'faculty-advisor': 'Faculty advisor', 'head-delegate': 'Head delegate', delegate: 'Delegate' };

export default function RefundDialog({ items: allItems, countable, currency, conferenceId, todoId, onDone, onClose, inline = false }: {
  items: RefundItem[];
  /** One grouped row ("Delegate Ticket x 8", prompt 68): asks "How many to refund" and refunds the first k. */
  countable?: boolean;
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
  const [howMany, setHowMany] = useState(allItems.length);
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

  // Who loses their cover (prompt 77). undefined while read; null when it does not apply.
  const [tickets, setTickets] = useState<{ societyId: string; ticketIds: string[] } | null | undefined>(todoId ? null : undefined);
  const [cover, setCover] = useState<DelegationCover | null | undefined>(todoId ? null : undefined);
  useEffect(() => {
    if (todoId) return;
    let alive = true;
    void readRefundDelegation(allItems.map(i => i.invoice_id)).then(async t => {
      if (!alive) return;
      setTickets(t);
      // Cannot be read: the refund goes as today (the last people in cover order lose it).
      const c = t ? await readDelegationCover(t.societyId) : null;
      if (alive) setCover(c);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isTicket = (i: RefundItem) => !!tickets && tickets.ticketIds.includes(i.invoice_id);
  // Covered people in their current cover order (delegation_cover lists them in it).
  const coveredNow: CoverMember[] = (cover?.members ?? []).filter(x => x.covered);
  const spare = cover ? Math.max(0, cover.tickets - coveredNow.length) : 0;
  const lose = Math.min(coveredNow.length, items.filter(isTicket).length - spare);
  const needsWho = !todoId && !!tickets && !!cover && lose > 0;
  const coverReady = tickets === null || cover !== undefined;
  const [step, setStep] = useState<'count' | 'who'>('count');
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const whoReady = !needsWho || ticked.size === lose;
  const [coverErr, setCoverErr] = useState('');
  const [coverBusy, setCoverBusy] = useState(false);
  const shownPeople = [...coveredNow].sort((a, b) => (ROLE_RANK[a.role] ?? 3) - (ROLE_RANK[b.role] ?? 3));

  /** After a section with delegation tickets landed: keep exactly the people not ticked. The refund is never undone. */
  const updateCover = async (): Promise<boolean> => {
    if (!needsWho || !tickets) return true;
    const keep = coveredNow.filter(x => !ticked.has(x.application_id)).map(x => x.application_id);
    const res = await setCoverAfterRefund(tickets.societyId, keep);
    if (!res.ok) { setCoverErr(`The refund went through, but the cover could not be updated: ${res.error}`); return false; }
    setCoverErr('');
    return true;
  };
  const retryCover = async () => {
    if (coverBusy) return;
    setCoverBusy(true);
    try {
      if (await updateCover() && cardDone && manualDone) { notifyOk('Cover updated', 'financials'); onDone(); }
    } finally {
      setCoverBusy(false);
    }
  };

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
      if (card.some(isTicket) && !(await updateCover())) return;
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
      if (manual.some(isTicket) && !(await updateCover())) return;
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
  // The How many step comes first when someone will lose their cover; Who comes after it (prompt 77).
  const askCount = countable && allItems.length > 1 && nothingLanded;
  const onCount = needsWho && askCount && step === 'count';
  const onWho = needsWho && !onCount;
  const busyAny = cardBusy || manualBusy || coverBusy;
  const toggle = (id: string) => setTicked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else if (next.size < lose) next.add(id);
    return next;
  });

  const countBody = (
      <div className="gv-fd-pop">
        {inline && <StepBack onBack={close} />}
        <h2 className="gv-fd-pop-title">Refund</h2>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="gv-fd-label" style={{ margin: 0 }}>How many to refund</span>
          <CountStepper value={items.length} max={allItems.length} label="How many to refund" onChange={n => { setHowMany(n); setTicked(new Set()); }} />
        </div>
        <div className="gv-fd-rows">{rowsOf(items)}</div>
        <p className="gv-fd-note">{lose === 1 ? '1 person loses their cover' : `${lose} people lose their cover`}. You choose who next</p>
        <div>
          <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setStep('who')}>Continue</button>
        </div>
      </div>
  );

  const body = onCount ? countBody : (
      <div className="gv-fd-pop">
        {onWho && askCount
          ? <StepBack onBack={() => { setStep('count'); setTicked(new Set()); }} disabled={busyAny} />
          : inline && <StepBack onBack={close} disabled={busyAny} />}
        <h2 className="gv-fd-pop-title">{onWho && nothingLanded ? 'Who Loses Their Cover?' : 'Refund'}</h2>
        {onWho && (
          <section aria-label="Who loses their cover" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="gv-fd-note">Tick {lose} {lose === 1 ? 'person' : 'people'}. They will owe their own ticket again.</p>
            <div className="gv-fd-rows">
              {shownPeople.map(x => {
                const on = ticked.has(x.application_id);
                return (
                  <label key={x.application_id} className="gv-fd-row" style={{ alignItems: 'center', cursor: nothingLanded ? 'pointer' : 'default' }}>
                    <span className="gv-fd-row-label" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input type="checkbox" checked={on} disabled={!nothingLanded || (!on && ticked.size >= lose)}
                        onChange={() => toggle(x.application_id)}
                        style={{ width: 20, height: 20, accentColor: '#1B3828', flexShrink: 0 }} />
                      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        {x.name}
                        <small style={{ display: 'block', fontSize: 12.5, color: '#5A5046' }}>{ROLE_WORD[x.role] ?? 'Delegate'}</small>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        )}
        {coverErr && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p className="gv-st-err" role="alert">{coverErr}</p>
            <div>
              <button type="button" className="gv-st-btn gv-st-outline" disabled={coverBusy} onClick={() => { void retryCover(); }}>
                {coverBusy ? 'Updating' : 'Try again'}
              </button>
            </div>
          </div>
        )}
        {askCount && !needsWho && (
          <div className="flex items-center gap-3 flex-wrap">
            <span className="gv-fd-label" style={{ margin: 0 }}>How many to refund</span>
            <CountStepper value={items.length} max={allItems.length} label="How many to refund" onChange={setHowMany} />
          </div>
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
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { void runCard(); }} disabled={cardBusy || !coverReady || !whoReady}>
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
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { void runManual(); }} disabled={manualBusy || !coverReady || !whoReady}>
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
