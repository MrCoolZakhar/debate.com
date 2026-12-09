'use client';

// Store > Orders > one Instagram order (prompt 51, artboards AdminOrderReview and AdminOrderCancel).
// A GrowDialog; the cancel question replaces its content in place (a pop-up never opens another).
// Waiting: Accept (admin_set_social_order in_progress), Skip, Cancel and give back (admin_cancel_social_order,
// a reason the organiser reads). In progress: Mark posted, Cancel. Posted or cancelled: Close.
// After each, the parent moves to the next waiting order when walking the queue, else this closes.
// Platform admins only, enforced by the functions; raw errors are fine here (/admin).

import { useEffect, useState } from 'react';
import { ChevronLeft, ImageIcon, Undo2, X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import { OUTFIT } from '@/components/neu';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import {
  adminCancelSocialOrder, adminSetSocialOrder, signedSocialImageUrl, type AdminSocialOrder, type SocialStatus,
} from '@/lib/marketing';
import { BTN, BTN2, BTN_WINE, BUSY, EDGE, INK, INK_SOFT, IVORY, LINE, InstagramGlyph, errText, shortDate } from '../reviewKit';
export interface QueuePos { pos: number; total: number }

/** What was paid: "20 of 80 credits", "80 credits", or "From a bundle" / "From an earlier order" at 0. */
export function paidText(o: AdminSocialOrder): string {
  if (o.credits === 0) return o.from_bundle ? 'From a bundle' : 'From an earlier order';
  return o.credits < o.full_credits ? `${o.credits} of ${o.full_credits} credits` : `${o.credits} credits`;
}

export default function OrderReviewPopup({ order, queue, onClose, onAfter }: {
  order: AdminSocialOrder;
  queue: QueuePos | null;
  onClose: () => void;
  /** Called after a write or a skip; resolves true when the pop-up now shows the next order. */
  onAfter: (kind: 'write' | 'skip') => Promise<boolean>;
}) {
  const name = order.acronym || order.conference;
  return (
    <GrowDialog
      onClose={onClose}
      ariaLabel={`${name}: Instagram ${order.label}`}
      panelClassName="w-full overflow-y-auto"
      panelStyle={{ maxWidth: 980, maxHeight: '90vh', background: '#FFFFFF', borderRadius: 24, fontFamily: OUTFIT, color: INK, boxShadow: '0 28px 70px rgba(27,56,40,0.32)' }}
      backdropStyle={{ background: 'rgba(28,20,16,.45)' }}
    >
      {(requestClose) => <Body key={order.id} order={order} queue={queue} requestClose={requestClose} onAfter={onAfter} />}
    </GrowDialog>
  );
}

function Body({ order, queue, requestClose, onAfter }: {
  order: AdminSocialOrder;
  queue: QueuePos | null;
  requestClose: () => void;
  onAfter: (kind: 'write' | 'skip') => Promise<boolean>;
}) {
  const [mode, setMode] = useState<'review' | 'cancel'>('review');
  const [note, setNote] = useState(order.admin_note ?? '');
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'accept' | 'posted' | 'cancel' | 'skip'>(null);
  const [pics, setPics] = useState<(string | null)[]>([]);

  // Sign every picture once for this order.
  useEffect(() => {
    let alive = true;
    void Promise.all(order.images.map((p) => signedSocialImageUrl(p).catch(() => null))).then((urls) => { if (alive) setPics(urls); });
    return () => { alive = false; };
  }, [order.images]);

  const name = order.acronym || order.conference;
  const ordered = shortDate(order.created_at);
  const who = [order.requested_by_name, order.contact_email].filter(Boolean).join(', ');
  const sub = [queue ? `Waiting ${queue.pos} of ${queue.total}` : null, `ordered ${ordered}${who ? ` by ${who}` : ''}`].filter(Boolean).join(' · ');

  async function finish(kind: 'write' | 'skip') {
    const moved = await onAfter(kind);
    if (!moved) requestClose();
  }

  async function setStatus(status: SocialStatus, which: 'accept' | 'posted') {
    if (busy) return;
    setBusy(which);
    try {
      const a = await adminSetSocialOrder(order.id, status, note.trim() || null);
      if (a.ok === false) { notifyErr(a.message || 'That did not work. Try again.'); setBusy(null); return; }
      notifyOk(which === 'accept' ? 'Accepted' : 'Marked posted');
      await finish('write');
    } catch (e) {
      notifyErr(errText(e));
    }
    setBusy(null);
  }

  async function skip() {
    if (busy) return;
    setBusy('skip');
    await finish('skip');
    setBusy(null);
  }

  async function cancel() {
    if (busy) return;
    const r = reason.trim();
    if (!r) { setReasonErr('Write the reason the organiser will read.'); return; }
    setBusy('cancel');
    setReasonErr(null);
    try {
      const a = await adminCancelSocialOrder(order.id, r);
      if (!a.ok) {
        if (a.field === 'reason') setReasonErr(a.message || 'Check the reason.');
        else notifyErr(a.message || 'That did not work. Try again.');
        setBusy(null);
        return;
      }
      notifyOk(a.message || 'Cancelled and given back');
      await finish('write');
    } catch (e) {
      notifyErr(errText(e));
    }
    setBusy(null);
  }

  const header = (
    <div className="flex items-center gap-3.5" style={{ padding: '24px 32px 8px' }}>
      {mode === 'cancel' && (
        <button type="button" aria-label="Back" onClick={() => { setMode('review'); setReasonErr(null); }} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, width: 44, padding: 0 }}>
          <ChevronLeft size={18} strokeWidth={1.5} aria-hidden />
        </button>
      )}
      <span style={{ color: INK, display: 'inline-flex' }}><InstagramGlyph size={26} /></span>
      <div className="flex-1 min-w-0">
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, overflowWrap: 'anywhere' }}>{name}: Instagram {order.label}</h2>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>{sub}</p>
      </div>
      <button type="button" aria-label="Close" onClick={requestClose} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, width: 44, padding: 0 }}>
        <X size={18} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );

  const footer = (children: React.ReactNode) => (
    <div className="flex items-center gap-3 flex-wrap" style={{ padding: '20px 32px 28px', borderTop: `1px solid ${LINE}` }}>{children}</div>
  );

  if (mode === 'cancel') {
    const title = order.refundable ? `Cancel This Order and Give Back ${order.credits} Credits?` : 'Cancel This Order and Give the Pieces Back?';
    const line = (order.refundable
      ? `The ${order.credits} credits go back to the conference at once.`
      : 'The pieces go back to their Your purchases, so they can order again.') + ' They read the reason you write here.';
    return (
      <>
        {header}
        <div className="flex flex-col gap-4" style={{ padding: '24px 32px' }}>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{title}</h3>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: INK_SOFT }}>{line}</p>
          <label htmlFor={`cancel-reason-${order.id}`} style={{ fontSize: 13, fontWeight: 700 }}>Reason, shown to the organiser</label>
          <textarea
            id={`cancel-reason-${order.id}`}
            value={reason}
            maxLength={500}
            onChange={(e) => { setReason(e.target.value); if (reasonErr) setReasonErr(null); }}
            aria-invalid={!!reasonErr}
            aria-describedby={reasonErr ? `cancel-reason-err-${order.id}` : undefined}
            className="focus:outline-none focus-visible:ring-2"
            style={{ height: 110, border: `1px solid ${reasonErr ? '#8B2020' : EDGE}`, borderRadius: 12, padding: '12px 14px', fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.5, resize: 'none', color: INK }}
          />
          {reasonErr && <p id={`cancel-reason-err-${order.id}`} role="alert" style={{ margin: 0, fontSize: 13, color: '#8B2020' }}>{reasonErr}</p>}
        </div>
        {footer(<>
          <button type="button" onClick={() => { setMode('review'); setReasonErr(null); }} disabled={!!busy} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, marginRight: 'auto' }}>Keep the order</button>
          <button type="button" onClick={() => void cancel()} disabled={!!busy} aria-busy={busy === 'cancel'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN_WINE, ...(busy === 'cancel' ? BUSY : null) }}>
            {busy === 'cancel' ? 'Cancelling' : 'Cancel and give back'}
          </button>
        </>)}
      </>
    );
  }

  const open = order.status === 'ordered' || order.status === 'in_progress';
  const part = order.credits === 0 ? (order.from_bundle ? 'A bundle' : 'An earlier order') : null;

  return (
    <>
      {header}
      <div className="flex gap-7 flex-wrap" style={{ padding: '20px 32px 24px' }}>
        <div className="flex flex-col gap-3.5" style={{ flex: '1 1 380px', minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Caption</div>
          <div style={{ fontSize: 15, lineHeight: 1.55, padding: 16, borderRadius: 14, background: IVORY, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {order.message || <span style={{ color: INK_SOFT }}>No caption</span>}
          </div>
          {order.images.length > 0
            ? <div style={{ fontSize: 13, fontWeight: 700 }}>Pictures, {order.images.length}</div>
            : <div style={{ fontSize: 13, fontWeight: 400, color: INK_SOFT }}>No pictures</div>}
          {order.images.length > 0 && (
            <div className="flex gap-3 flex-wrap">
              {order.images.map((path, i) => {
                const url = pics[i];
                const box = { width: 120, height: 120, borderRadius: 12, background: IVORY, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } as const;
                return url ? (
                  <a key={path} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open picture ${i + 1}`} className="focus:outline-none focus-visible:ring-2" style={box}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Picture ${i + 1}`} width={120} height={120} style={{ width: 120, height: 120, objectFit: 'cover' }} />
                  </a>
                ) : (
                  <span key={path} style={box} aria-label={`Picture ${i + 1}`}>
                    <ImageIcon size={26} strokeWidth={1.5} color={INK_SOFT} aria-hidden />
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <aside className="flex flex-col gap-3" style={{ width: 280, flex: 'none' }}>
          <div className="flex flex-col gap-2" style={{ padding: 16, borderRadius: 14, border: '1px solid #E6DFCF', fontSize: 13 }}>
            <Fact k="Package" v={<b>{order.label}{order.items_text ? `, ${order.items_text}` : ''}</b>} />
            <Fact k="Paid" v={<b>{paidText(order)}</b>} />
            <Fact k="Full price" v={`${order.full_credits} credits`} />
            {part && <Fact k="Part of" v={part} />}
          </div>
          {order.status === 'cancelled' && order.cancel_reason && (
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: INK_SOFT, overflowWrap: 'anywhere' }}>Reason given: {order.cancel_reason}</p>
          )}
          <label htmlFor={`order-note-${order.id}`} style={{ fontSize: 13, fontWeight: 700 }}>Note for the team</label>
          <textarea
            id={`order-note-${order.id}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            readOnly={!open}
            placeholder="Only admins see this"
            className="focus:outline-none focus-visible:ring-2"
            style={{ height: 96, border: `1px solid ${EDGE}`, borderRadius: 12, padding: '10px 12px', fontFamily: OUTFIT, fontSize: 13, lineHeight: 1.5, resize: 'none', color: INK, background: open ? '#FFFFFF' : '#FAF8F3' }}
          />
        </aside>
      </div>
      {footer(open ? (<>
        <button type="button" onClick={() => setMode('cancel')} disabled={!!busy} className="focus:outline-none focus-visible:ring-2" style={BTN2}>
          <Undo2 size={16} strokeWidth={1.5} aria-hidden /> Cancel and give back
        </button>
        <div className="flex-1" />
        {order.status === 'ordered' ? (<>
          <button type="button" onClick={() => void skip()} disabled={!!busy} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, ...(busy === 'skip' ? BUSY : null) }}>Skip for now</button>
          <button type="button" onClick={() => void setStatus('in_progress', 'accept')} disabled={!!busy} aria-busy={busy === 'accept'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN, ...(busy === 'accept' ? BUSY : null) }}>
            {busy === 'accept' ? 'Accepting' : 'Accept and go to the next'}
          </button>
        </>) : (
          <button type="button" onClick={() => void setStatus('posted', 'posted')} disabled={!!busy} aria-busy={busy === 'posted'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN, ...(busy === 'posted' ? BUSY : null) }}>
            {busy === 'posted' ? 'Saving' : 'Mark posted'}
          </button>
        )}
      </>) : (
        <button type="button" onClick={requestClose} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, marginLeft: 'auto' }}>Close</button>
      ))}
    </>
  );
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span style={{ color: INK_SOFT }}>{k}</span>
      <span style={{ textAlign: 'right', overflowWrap: 'anywhere' }}>{v}</span>
    </div>
  );
}
