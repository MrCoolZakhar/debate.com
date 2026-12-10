'use client';

// The /pay page's small pop-ups (prompt 96):
//   RefundRequestPopup   ask for a refund of paid items (whole items, a reason required)
//   NotReceivedPopup     "I haven't received it" for a manual refund, an optional note
//   LockPopup            why an item in a started payment cannot be ticked
//   HowItWorksPopup      "How Paying for Your Delegation Works", leaders only (prompt 73)

import { useMemo, useRef, useState } from 'react';
import { CreditCard, Lock, Ticket, UserCheck, Users } from 'lucide-react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { DANGER, INK_SOFT } from './payKit';
import { money, type PayItem } from './payApi';
import { reportRefundNotReceived, requestRefund } from './manualApi';
import { compareMoneyItems, displayName, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import CountStepper from '@/components/money/CountStepper';

const REASON_MAX = 500;

function Shell({ label, children, onClose, busyRef, small }: {
  label: string; children: React.ReactNode; onClose: () => void; busyRef?: React.RefObject<boolean>;
  /** As tall as its content, at most 440px wide (gv-pay-small in payKit). */
  small?: boolean;
}) {
  return (
    <>
      <style>{PURCHASE_CSS}</style>
      <PurchaseShell tone="light" label={label} onClose={() => { if (!busyRef?.current) onClose(); }} panelClass={small ? 'gv-pay-small' : 'gv-pay-mid'} testId="pay-small">
        <div style={{ padding: '28px 26px 26px', display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}>{children}</div>
      </PurchaseShell>
    </>
  );
}

export function RefundRequestPopup({ items, preselect, onClose, onDone }: {
  /** The paid items that can be refunded (from a receipt: that payment's). */
  items: PayItem[];
  /** Ticked when it opens. */
  preselect: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  // One row per name, price and person (prompt 68): "Delegate Ticket x 8". A ticked row sends its first k items.
  const groups = useMemo(() => groupMoneyItems([...items].sort(compareMoneyItems), {
    amountOf: i => i.paid_cents,
    stateOf: i => `${(i.currency || '').toUpperCase()}|${i.for_name ?? ''}`,
  }), [items]);
  const [ticked, setTicked] = useState<Set<string>>(() => {
    const pre = new Set(preselect);
    return new Set(groups.filter(g => g.items.some(i => pre.has(i.invoice_id))).map(g => g.key));
  });
  const [howMany, setHowMany] = useState<Record<string, number>>(() => {
    const pre = new Set(preselect);
    return Object.fromEntries(groups.map(g => [g.key, g.items.filter(i => pre.has(i.invoice_id)).length || g.count]));
  });
  const countOf = (key: string, max: number) => Math.max(1, Math.min(max, howMany[key] ?? max));
  const pickedIds = groups.filter(g => ticked.has(g.key)).flatMap(g => g.items.slice(0, countOf(g.key, g.count)).map(i => i.invoice_id));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);

  const send = async () => {
    if (busyRef.current || pickedIds.length === 0 || !reason.trim()) return;
    busyRef.current = true; setBusy(true); setErr('');
    const r = await requestRefund(pickedIds, reason);
    busyRef.current = false; setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    notifyOk('Refund request sent to the organizers', 'pay');
    onDone();
  };

  return (
    <Shell label="Request a refund" onClose={onClose} busyRef={busyRef} small>
      <h2 style={{ margin: 0, paddingRight: 40, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>Request a Refund</h2>
      <div className="gv-pay-rows">
        {groups.map(g => {
          const first = g.items[0];
          const k = countOf(g.key, g.count);
          return (
            <div key={g.key} className="gv-pay-row" style={{ alignItems: 'center', gap: 10 }}>
              <label className="flex items-center gap-3" style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}>
                <input type="checkbox" checked={ticked.has(g.key)} disabled={busy} style={{ width: 20, height: 20, accentColor: 'var(--gv-main)' }}
                  onChange={e => { const n = new Set(ticked); if (e.target.checked) n.add(g.key); else n.delete(g.key); setTicked(n); }} />
                <span style={{ overflowWrap: 'anywhere' }}>{groupLabel(g)}{first.for_name ? ` (for ${first.for_name})` : ''}</span>
              </label>
              {g.count > 1 && !busy && (
                <CountStepper value={k} max={g.count} label={`How many ${g.name} to refund`}
                  onChange={n => { setHowMany(h => ({ ...h, [g.key]: n })); setTicked(t => new Set(t).add(g.key)); }} />
              )}
              <b>{money(g.unit * (g.count > 1 ? k : 1), first.currency)}</b>
            </div>
          );
        })}
      </div>
      <div>
        <label htmlFor="gv-refund-why" style={{ display: 'block', margin: '0 0 6px', fontSize: 14, fontWeight: 700 }}>Reason for Refund</label>
        <textarea id="gv-refund-why" value={reason} maxLength={REASON_MAX} disabled={busy} onChange={e => setReason(e.target.value)}
          style={{ width: '100%', minHeight: 84, padding: '12px 14px', borderRadius: 12, border: '1.5px solid color-mix(in srgb, var(--gv-main) 28%, transparent)', background: '#FFFFFF', fontFamily: 'inherit', fontSize: 16, lineHeight: 1.5 }} />
        <p style={{ margin: '4px 0 0', fontSize: 12, color: INK_SOFT, textAlign: 'right' }}>{reason.length} / {REASON_MAX}</p>
      </div>
      {err && <p role="alert" style={{ margin: 0, fontSize: 14, color: DANGER }}>{err}</p>}
      <div>
        <button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy || pickedIds.length === 0 || !reason.trim()} onClick={() => { void send(); }}>
          {busy ? 'Sending' : 'Send request'}
        </button>
      </div>
    </Shell>
  );
}

export function NotReceivedPopup({ items, onClose, onDone }: {
  /** Every item of the row (prompt 68: a grouped row reports each of its items). */
  items: PayItem[]; onClose: () => void; onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);

  const send = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    // One report per item, in turn; stop at the first that fails (prompt 68).
    for (const it of items) {
      if (it.not_received_reported) continue;
      const r = await reportRefundNotReceived(it.invoice_id, note);
      if (!r.ok) { busyRef.current = false; setBusy(false); setErr(r.error); return; }
    }
    busyRef.current = false; setBusy(false);
    notifyOk('We told the organizers', 'pay');
    onDone();
  };

  return (
    <Shell label="I haven't received it" onClose={onClose} busyRef={busyRef}>
      <h2 style={{ margin: 0, paddingRight: 40, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em' }}>Refund Not Received</h2>
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>We&apos;ll tell the organizers you haven&apos;t received the refund for {groupLabel({ name: displayName(items[0]?.label), count: items.length })}</p>
      <div>
        <label htmlFor="gv-notrec-note" style={{ display: 'block', margin: '0 0 6px', fontSize: 14, fontWeight: 700 }}>Anything they should know? (optional)</label>
        <textarea id="gv-notrec-note" value={note} maxLength={REASON_MAX} disabled={busy} onChange={e => setNote(e.target.value)}
          style={{ width: '100%', minHeight: 80, padding: '12px 14px', borderRadius: 12, border: '1.5px solid color-mix(in srgb, var(--gv-main) 28%, transparent)', background: '#FFFFFF', fontFamily: 'inherit', fontSize: 16, lineHeight: 1.5 }} />
      </div>
      {err && <p role="alert" style={{ margin: 0, fontSize: 14, color: DANGER }}>{err}</p>}
      <div><button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy} onClick={() => { void send(); }}>{busy ? 'Sending' : 'Tell the organizers'}</button></div>
    </Shell>
  );
}

export function LockPopup({ mine, onGo, onClose }: { mine: boolean; onGo: () => void; onClose: () => void }) {
  return (
    <Shell label="In a started payment" onClose={onClose} small>
      <span style={{ width: 44, height: 44, borderRadius: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'color-mix(in srgb, var(--gv-accent-light) 45%, transparent)', color: 'var(--gv-main)' }} aria-hidden>
        <Lock size={22} strokeWidth={2.2} />
      </span>
      <h2 style={{ margin: 0, paddingRight: 40, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>In a Started Payment</h2>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.55 }}>
        This item is already in one of your started payments. Complete that one or cancel it to continue.
      </p>
      <div className="flex items-center gap-3 flex-wrap">
        {mine && <button type="button" className="gv-pay-btn gv-pay-forest" onClick={onGo}>Go to that payment</button>}
        <button type="button" className="gv-pay-btn gv-pay-outline" onClick={onClose}>Close</button>
      </div>
    </Shell>
  );
}

const HOW_IT_WORKS: { icon: typeof Ticket; text: string }[] = [
  { icon: Ticket, text: 'Expected size is how many delegate tickets you buy, not counting you or other leaders.' },
  { icon: Users, text: 'Who you pay for: All covers every delegate who joins, Some lets you pick, None means everyone pays their own ticket.' },
  { icon: UserCheck, text: 'A delegate you cover pays nothing. Their row says Delegation owes ticket until you pay it, then Paid by delegation.' },
  { icon: CreditCard, text: 'To pay, choose what to pay, choose who the tickets cover, then pay by card or upload your proof.' },
];

/** Leaders only (prompt 73): how paying for a delegation works, in four lines. */
export function HowItWorksPopup({ onClose }: { onClose: () => void }) {
  return (
    <Shell label="How paying for your delegation works" onClose={onClose}>
      <h2 style={{ margin: 0, paddingRight: 40, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>How Paying for Your Delegation Works</h2>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {HOW_IT_WORKS.map((l, i) => (
          <li key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span aria-hidden style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 44, fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#1C1410' }}>
              {i + 1}<l.icon size={18} strokeWidth={1.5} />
            </span>
            <span style={{ fontSize: 15, lineHeight: 1.55, color: '#1C1410' }}>{l.text}</span>
          </li>
        ))}
      </ol>
      <div><button type="button" className="gv-pay-btn gv-pay-forest" onClick={onClose} autoFocus>Got it</button></div>
    </Shell>
  );
}
