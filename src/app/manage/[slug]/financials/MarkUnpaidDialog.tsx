'use client';

// MarkUnpaidDialog — taking back a manual "paid" (prompt 93). One confirm with
// an optional note, then ONE mark_invoices_unpaid call: a minus line per manual
// payment on those items, the items reopen, and the delegation pool and
// coverage undo themselves on the server. Card-paid items are refused by the
// server ("... Refund it instead"); callers leave them out first.

import { useEffect, useRef, useState } from 'react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS } from './dashboardKit';
import { markInvoicesUnpaid, readDelegationCover } from './financialsApi';
import StepBack from './StepBack';

const NOTE_MAX = 500;

/** Delegation tickets in what is marked unpaid (prompt 93): who they cover goes back to owed by the delegation. */
export interface UnpaidCover { societyId: string; delegation: string; delegateTickets: number; advisorTickets: number }

function nameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export default function MarkUnpaidDialog({ invoiceIds, title, body, onDone, onClose, inline = false, cover = null, payerName = null }: {
  invoiceIds: string[];
  title: string;
  body?: string;
  /** The Delegate and Advisor Tickets among these items, to name the people they cover. */
  cover?: UnpaidCover | null;
  /** The payer, for "{payer} already got a receipt for this payment". */
  payerName?: string | null;
  onDone: () => void;
  onClose: () => void;
  /** Drawn inside another pop-up as a step with Back (prompt 76), never a pop-up of its own. */
  inline?: boolean;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  // Who the tickets cover, last ones in cover order first to go (delegation_cover). Null while read; '' when it failed.
  // The names joined and how many there are (prompt 97: one name goes, several go).
  const [coverNames, setCoverNames] = useState<{ text: string; count: number } | null>(null);
  const coverKey = cover ? `${cover.societyId}|${cover.delegateTickets}|${cover.advisorTickets}` : '';
  useEffect(() => {
    if (!cover) return;
    let alive = true;
    void readDelegationCover(cover.societyId).then(c => {
      if (!alive) return;
      if (!c) { setCoverNames({ text: '', count: 0 }); return; }
      const covered = c.members.filter(m => m.covered);
      const advisors = covered.filter(m => m.role === 'faculty-advisor');
      const delegates = covered.filter(m => m.role !== 'faculty-advisor');
      const pickLast = <T,>(list: T[], n: number) => (n > 0 ? list.slice(Math.max(0, list.length - n)) : []);
      const names = [...pickLast(delegates, cover.delegateTickets), ...pickLast(advisors, cover.advisorTickets)]
        .map(m => m.name || 'A delegate');
      setCoverNames({ text: nameList(names), count: names.length });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverKey]);
  const coverLine = !cover ? null
    : coverNames === null ? null
    : coverNames.text
      ? `${coverNames.text} ${coverNames.count === 1 ? 'goes' : 'go'} back to owed by ${cover.delegation}.`
      : `The delegates these tickets cover go back to owed by ${cover.delegation}.`;

  const go = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErr('');
    try {
      const r = await markInvoicesUnpaid(invoiceIds, note);
      if (!r.ok) { setErr(r.error); return; }
      const items = typeof r.data.items === 'number' ? r.data.items : invoiceIds.length;
      notifyOk(`${items} item${items === 1 ? '' : 's'} marked unpaid`, 'financials');
      onDone();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const close = () => { if (!busyRef.current) onClose(); };
  const content = (
        <div className="gv-fd-pop gv-st">
          {inline && <StepBack onBack={close} disabled={busy} />}
          <div>
            <h2 className="gv-fd-pop-title">{title}</h2>
            {body && <p className="gv-fd-note" style={{ marginTop: 6 }}>{body}</p>}
            {coverLine && <p className="gv-fd-note" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>{coverLine}</p>}
            {/* No email is sent for a Mark unpaid (prompt 93). */}
            <p className="gv-fd-note" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
              {payerName
                ? `${payerName} already got a receipt for this payment. They are not emailed about it.`
                : 'They already got a receipt for these payments. They are not emailed about it.'}
            </p>
          </div>
          <div>
            <label className="gv-fd-label" htmlFor="gv-fd-mu-note">Why? Only your team sees this</label>
            <textarea id="gv-fd-mu-note" className="gv-fd-text" style={{ minHeight: 72 }} maxLength={NOTE_MAX} value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
            <p className="gv-fd-count">{note.length} / {NOTE_MAX}</p>
          </div>
          {err && <p className="gv-st-err" role="alert">{err}</p>}
          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { void go(); }} disabled={busy}>
              {busy ? 'Marking unpaid' : 'Mark unpaid'}
            </button>
            <button type="button" className="gv-st-btn gv-st-outline" onClick={onClose} disabled={busy}>Cancel</button>
          </div>
        </div>
  );

  return (
    <>
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{PURCHASE_CSS}</style>
      {inline ? content : (
        <PurchaseShell tone="light" label={title} onClose={close} panelClass="gv-fd-mid" testId="financials-mark-unpaid">
          {content}
        </PurchaseShell>
      )}
    </>
  );
}
