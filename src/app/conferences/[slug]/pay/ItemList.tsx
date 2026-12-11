'use client';

// ItemList — the payer's own items, one line each (prompt 95; since prompt 101
// my_pay_overview returns only items on the payer's own applications, and the
// page draws one list per tab). Each line says its state in words with an
// icon; one the payer added themselves (a delegate or advisor ticket, an
// add-on) has an X to remove it. Nothing says owed once the money has arrived.
// Grouped mode (prompt 60, the Outstanding list only): what can be paid now is
// one row per group ("Delegate Ticket x 4", the total, the price each), with
// no tick boxes; Pay and Generate invoice choose how many in their pop-up.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { notifyOk } from '@/lib/appNotify';
import {
  Ban, CircleCheck, Clock, ExternalLink, Gift, HandCoins, Hourglass, Minus, MoreHorizontal, RotateCcw, ShieldAlert, Undo2, X,
} from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { groupTitle, isTicketItem, type PayGroup } from './payGroups';
import type { LucideIcon } from 'lucide-react';
import { DANGER, DEEP_GOLD, GREEN, INK_SOFT } from './payKit';
import { money, planDate, shortDate, type MyPlan, type PayItem } from './payApi';
import { compareMoneyItems, displayName, groupLabel, groupMoneyItems, type MoneyGroup } from '@/lib/moneyItemOrder';
import { specialFeeSentence, type SpecialFeeInfo } from '@/lib/specialFeeReason';
import SpecialFeeInfoButton from '@/components/SpecialFeeInfoButton';

/** Remove is destructive (prompt 67): white, dark red text and ring, like Financials' Delete fee. */
const REMOVE_BTN: React.CSSProperties = { background: '#FFFFFF', color: '#8B2020', boxShadow: 'inset 0 0 0 1.5px #8B2020' };

export const PAYABLE_STATES = new Set(['unpaid', 'rejected', 'refunded']);

export function canTick(it: PayItem, locked?: Record<string, unknown>): boolean {
  return it.payable && PAYABLE_STATES.has(it.state) && it.due_cents > 0 && !(locked && locked[it.invoice_id]);
}

/** "Refund (cash)", "Refund", "cash": a refund note that only names the method. */
function repeatsMethod(note: string): boolean {
  const t = note.trim().toLowerCase().replace(/_/g, ' ');
  return /^(refund\s*)?(\(\s*(cash|bank transfer|card|stripe|other)?\s*\))?$/.test(t)
    || /^(refund\s*(via|by)?\s*)?(cash|bank transfer|card|stripe|other)$/.test(t);
}

export function refundVia(method: string | null | undefined): string {
  if (!method || method === 'stripe' || method === 'card') return 'card';
  if (method === 'bank_transfer') return 'bank transfer';
  if (method === 'cash') return 'cash';
  return 'other';
}

function stateLine(it: PayItem): { icon: LucideIcon; text: string; color: string } | null {
  switch (it.state) {
    case 'unpaid': return null;
    case 'started': return { icon: Hourglass, text: 'In a started payment', color: DEEP_GOLD };
    case 'in_review': return { icon: Hourglass, text: 'Waiting for the organizer to review', color: DEEP_GOLD };
    case 'paid': return { icon: CircleCheck, text: 'Paid', color: GREEN };
    // A denied payment's items read like owed items; its payment card says what happened (prompt 90, screen 42).
    case 'rejected': return null;
    case 'refunded':
    case 'refund_closed':
      return { icon: Undo2, text: it.refund?.at ? `Refunded on ${shortDate(it.refund.at)} via ${refundVia(it.refund.method)}` : 'Refunded', color: INK_SOFT };
    case 'disputed': return { icon: ShieldAlert, text: 'Your card company is looking into this payment. The organizers will be in touch', color: DANGER };
    case 'refund_requested': return { icon: RotateCcw, text: 'Refund requested', color: INK_SOFT };
    case 'covered': return { icon: Gift, text: 'Covered by your delegation', color: GREEN };
    case 'waived': return { icon: Ban, text: 'Fee waived', color: GREEN };
    default: return null;
  }
}

/** What the amount column says for this line, or nothing. */
function amountFor(it: PayItem): string | null {
  if (it.state === 'covered' || it.state === 'waived') return null;
  if (it.state === 'refund_closed') return it.refund ? money(it.refund.amount_cents, it.currency) : null;
  if (it.state === 'paid' || it.state === 'disputed' || it.state === 'refund_requested') return money(it.paid_cents || it.amount_cents, it.currency);
  if (it.state === 'in_review' || it.state === 'started') return money(it.due_cents || it.amount_cents, it.currency);
  // 'scheduled' (prompt 64): what payment 2 will take, in gold; PlanLine says when.
  return money(it.due_cents, it.currency);
}

/** amountFor as a number, for summing a grouped row (prompt 68). */
function amountCents(it: PayItem): number {
  if ((it.state === 'covered' || it.state === 'waived') && it.not_charged) return it.not_charged.cents;
  if (it.state === 'refund_closed') return it.refund?.amount_cents ?? 0;
  if (it.state === 'paid' || it.state === 'disputed' || it.state === 'refund_requested') return it.paid_cents || it.amount_cents;
  if (it.state === 'in_review' || it.state === 'started') return it.due_cents || it.amount_cents;
  return it.due_cents;
}

/** What must match for two items to share a grouped row: the state and everything its line says (prompt 68). */
function lineStateKey(it: PayItem): string {
  const cur = (it.currency || '').toUpperCase();
  if ((it.state === 'covered' || it.state === 'waived') && it.not_charged) return `${it.state}|${it.not_charged.by}|${cur}`;
  const r = it.refund;
  return [it.state, cur, it.for_name ?? '', r ? refundVia(r.method) : '', r?.at ? shortDate(r.at) : '', r?.note ?? '', r?.proof_path ?? '', it.not_received_reported ? 'reported' : ''].join('|');
}

/**
 * A waived or covered ticket (prompt 102): its real name and price, faded,
 * under a small WAIVED or COVERED banner. The line is a button so the note on
 * who took it off opens by hover, keyboard focus or a tap alike.
 */
function NotChargedLine({ it, label, cents }: { it: PayItem; label?: string; cents?: number }) {
  const nc = it.not_charged!;
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const word = nc.by === 'delegation' ? 'COVERED' : 'WAIVED';
  const note = nc.by === 'delegation' ? 'This ticket is covered by your delegation' : 'This ticket was waived by the organizers';
  return (
    <div className="gv-pay-item" role="listitem" style={{ position: 'relative' }}>
      <button
        type="button"
        aria-describedby={tipId}
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={{ gridColumn: '1 / -1', position: 'relative', display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 52, padding: '6px 12px 6px 0', border: 'none', background: 'none', cursor: 'default', fontFamily: 'inherit', color: 'inherit', textAlign: 'left' }}
      >
        <span style={{ flex: 1, minWidth: 0, opacity: 0.45, fontSize: 15.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{label ?? nc.label}</span>
        <span style={{ opacity: 0.45, fontSize: 16, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{money(cents ?? nc.cents, it.currency)}</span>
        <span aria-hidden style={{
          position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%) rotate(-4deg)',
          padding: '2px 12px', borderRadius: 6, border: `1.5px solid ${GREEN}`, background: 'rgba(255,255,255,0.85)',
          color: GREEN, fontSize: 11.5, fontWeight: 800, letterSpacing: '0.16em',
        }}>{word}</span>
      </button>
      <span id={tipId} role="tooltip" style={{
        position: 'absolute', left: '50%', bottom: 'calc(100% - 6px)', transform: 'translateX(-50%)', zIndex: 5,
        padding: '7px 11px', borderRadius: 10, background: '#1C1410', color: '#FFFFFF', fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap',
        boxShadow: '0 8px 20px -10px rgba(0,0,0,0.5)', opacity: open ? 1 : 0, pointerEvents: 'none', transition: 'opacity 140ms ease',
      }}>{note}</span>
    </div>
  );
}

/** A running two-part payment's line under its ticket (prompt 62); nothing once it is completed or cancelled. */
function PlanLine({ plan }: { plan: MyPlan | undefined }) {
  if (!plan) return null;
  if (plan.status === 'active' || plan.status === 'charging') {
    return (
      <p className="gv-pay-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Clock size={14} strokeWidth={2.2} aria-hidden /> Payment 2 of 2 on {planDate(plan.second_on)}, charged to your saved card
      </p>
    );
  }
  if (plan.status === 'failed') {
    return <p className="gv-pay-sub" style={{ color: DANGER, fontWeight: 600 }}>Your second payment did not go through. Pay the rest now.</p>;
  }
  return null;
}

const ITEM_ROW_CSS = `
.gv-pay-items > .gv-pay-item{grid-template-columns:minmax(0,1fr) auto 44px;padding-left:20px}
.gv-pay-items > .gv-pay-item > .gv-pay-confirm{grid-column:1 / -1}
`;

/** Delegate and Advisor Tickets a payer may take off: removable, nothing paid on them, never their own ticket (prompt 92). */
function ticketRemovable(it: PayItem): boolean {
  if (!it.removable || it.state === 'scheduled') return false;
  if (it.kind === 'role_fee') return false;
  if (it.kind === 'pledge_spot' || it.kind === 'advisor_spot') return it.paid_cents === 0;
  return it.paid_cents === 0;
}

/** Groups that differ only by the financial aid on their items become one row; its unit is the price before aid. */
function mergeAidSplit(groups: PayGroup[]): PayGroup[] {
  const out = new Map<string, PayGroup>();
  for (const g of groups) {
    const before = g.items.map(i => i.due_cents + (i.aid_cents || 0));
    const unit = before.every(v => v === before[0]) ? before[0] : g.unitCents;
    const key = `${isTicketItem(g.kind, g.base) ? 'ticket' : g.kind}|${g.base}|${unit}|${(g.currency || '').toUpperCase()}`;
    const m = out.get(key);
    if (!m) { out.set(key, { ...g, key, unitCents: unit, items: [...g.items] }); continue; }
    m.items.push(...g.items);
    m.count += g.count;
    m.totalCents += g.totalCents;
  }
  return [...out.values()];
}

/** The in-place remove question (prompt 92): a ticket says its aid goes back to what is owed. */
function removeQuestion(it: PayItem, name: string): string {
  if (it.kind === 'pledge_spot' || it.kind === 'advisor_spot') {
    const word = displayName(it.label) || (it.kind === 'advisor_spot' ? 'Advisor Ticket' : 'Delegate Ticket');
    return `Remove this ${word}? Any financial aid on it goes back to what you owe.`;
  }
  return `Remove ${name}? You can add it again later`;
}

export default function ItemList({ items, groups, grouped, plans, ticketFloor, onReceipt, onRemove, below, locked, onLock, onRequestRefund, onNotReceived, onViewProof, discounts, special, conferenceName }: {
  /** Grouped mode (the Outstanding list): what can be paid now, one row per group; every other item as before. */
  groups?: PayGroup[];
  /** Every item with the same name, price and state as one row "{name} x {N}" (prompt 68: Not Charged, Refunded). */
  grouped?: boolean;
  /** The caller's running two-part payments, by invoice id (prompt 62). */
  plans?: Map<string, MyPlan>;
  /** A leader's delegation (prompt 67): its bought Delegate Tickets and its delegates. Remove one stops at the
   *  delegates, as on the delegation card. */
  ticketFloor?: { tickets: number; delegates: number } | null;
  /** Tickets at a special price (special_fee_items), by invoice id: named "Special …" with an i. */
  special?: Map<string, SpecialFeeInfo>;
  conferenceName?: string;
  items: PayItem[];
  /** Items held by a started payment (my_started_payments.locked). */
  locked?: Record<string, { batch_id: string; status: string; mine: boolean }>;
  onLock?: (invoiceId: string) => void;
  onRequestRefund?: (it: PayItem) => void;
  /** "I haven't received it": every item of the row (prompt 68). */
  onNotReceived?: (items: PayItem[]) => void;
  onViewProof?: (path: string) => void;
  onReceipt: (paymentKey: string) => void;
  /** Removes one item; resolves with the sentence to show when it could not. */
  onRemove: (it: PayItem) => Promise<string | null>;
  /** Anything drawn under one line (the voucher discount on the person's own ticket, prompt 82: no code box here). */
  below?: (it: PayItem) => React.ReactNode;
  /** An applied checkout code (prompt 107): each discounted item's new price, by invoice id. */
  discounts?: Map<string, number>;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  const menuWrapRef = useRef<HTMLSpanElement | null>(null);
  // The in-place remove confirm opens near the sticky pay bar: bring it into view above the bar (prompt 65).
  const scrollConfirmIn = useCallback((el: HTMLDivElement | null) => {
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, []);

  // The row menu closes on a press anywhere outside it and on Escape (focus
  // goes back to its trigger), not only by tapping the trigger again.
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (menuWrapRef.current?.contains(e.target as Node)) return;
      setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      menuWrapRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded]')?.focus();
      setMenu(null);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  if (items.length === 0) {
    return (
      <div className="gv-pay-card" style={{ textAlign: 'center', padding: '28px 20px' }}>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Nothing to pay right now</p>
      </div>
    );
  }

  const remove = async (it: PayItem) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    const problem = await onRemove(it);
    busyRef.current = false; setBusy(false);
    if (problem) { setErr(problem); return; }
    setConfirming(null);
    // "1 Delegate Ticket removed", or "Add-on removed" (prompt 65).
    const base = displayName(it.label);
    notifyOk(isTicketItem(it.kind, base) ? `1 ${base} removed` : 'Add-on removed', 'pay');
  };

  /** One line; with g (grouped mode, prompt 68) it stands for every item of the group: its name "x N" and its total. */
  const row = (it: PayItem, g?: MoneyGroup<PayItem>) => {
    if ((it.state === 'waived' || it.state === 'covered') && it.not_charged) {
      return g
        ? <NotChargedLine key={g.key} it={it} label={groupLabel(g)} cents={g.total} />
        : <NotChargedLine key={it.invoice_id} it={it} />;
    }
    const lock = locked?.[it.invoice_id];
    // Held by someone else's open payment (prompt 73): said quietly, never a button, and it cannot be chosen.
    const st = lock && !lock.mine && it.state !== 'in_review' && it.state !== 'paid'
      ? { icon: Hourglass, text: 'Another leader is paying for this right now', color: INK_SOFT }
      : lock && it.state !== 'in_review' && it.state !== 'paid'
      ? { icon: Hourglass, text: 'In a started payment', color: DEEP_GOLD }
      : stateLine(it);
    const amt = g && g.count > 1 ? money(g.total, it.currency) : amountFor(it);
    const Icon = st?.icon;
    const isConfirming = confirming === it.invoice_id;
    // Ticket numbers mean nothing (owner, 8 Dec 2026): a ticket row reads "Delegate Ticket", not "Delegate Ticket 3".
    const isTicketKind = it.kind === 'role_fee' || it.kind === 'pledge_spot' || it.kind === 'advisor_spot';
    const name = g ? groupLabel(g) : isTicketKind ? displayName(it.label) : it.label;
    // Remove acts on one item, so a row of several offers none (prompt 68).
    const canRemove = ticketRemovable(it) && !(g && g.count > 1);
    return (
      <div key={g?.key ?? it.invoice_id} className="gv-pay-item" role="listitem">
        <div style={{ minWidth: 0 }}>
          <p className="gv-pay-name">
            {name}
            {special?.has(it.invoice_id) && (
              <SpecialFeeInfoButton text={specialFeeSentence(special.get(it.invoice_id)!, conferenceName ?? '', (n, cur) => money(Math.round(n * 100), cur))} />
            )}
          </p>
          {it.for_name && <p className="gv-pay-for">for {it.for_name}</p>}
          {st && Icon && (st.text === 'In a started payment' && onLock ? (
            <button type="button" className="gv-pay-state" onClick={() => onLock(it.invoice_id)}
              style={{ color: st.color, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }}>
              <Icon size={15} strokeWidth={2.4} aria-hidden /> {st.text}
            </button>
          ) : (
            <p className="gv-pay-state" style={{ color: st.color }}>
              <Icon size={15} strokeWidth={2.4} aria-hidden /> {st.text}
              {it.state === 'paid' && it.payment_key && (
                <button type="button" className="gv-pay-link" style={{ marginLeft: 8, fontSize: 13 }} onClick={() => onReceipt(it.payment_key!)}>
                  Receipt
                </button>
              )}
            </p>
          ))}
          {(it.state === 'refunded' || it.state === 'refund_closed') && it.refund && (
            <>
              {/* A note that only repeats the method ("Refund (cash)") says nothing the line above does not (prompt 98). */}
              {it.refund.note && !repeatsMethod(it.refund.note) && <p className="gv-pay-sub">{it.refund.note}</p>}
              <p className="gv-pay-sub" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {it.refund.proof_path && onViewProof && (
                  <button type="button" className="gv-pay-link" style={{ fontSize: 13 }} onClick={() => onViewProof(it.refund!.proof_path!)}>
                    <ExternalLink size={13} strokeWidth={2.4} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden /> View proof
                  </button>
                )}
                {refundVia(it.refund.method) !== 'card' && (it.not_received_reported
                  ? <span>You told the organizers you haven&apos;t received it</span>
                  : onNotReceived && <button type="button" className="gv-pay-link" style={{ fontSize: 13 }} onClick={() => onNotReceived(g ? g.items : [it])}>I haven&apos;t received it</button>)}
              </p>
            </>
          )}
          {it.aid_cents > 0 && (
            <p className="gv-pay-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <HandCoins size={14} strokeWidth={2.2} aria-hidden /> Financial aid {money(it.aid_cents, it.currency)} applied
            </p>
          )}
          {it.state === 'unpaid' && !it.payable && (
            <p className="gv-pay-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={14} strokeWidth={2.2} aria-hidden /> You can pay this once your application is accepted
            </p>
          )}
          <PlanLine plan={plans?.get(it.invoice_id)} />
          {below?.(it)}
        </div>
        <span className="gv-pay-amt" style={{ color: it.state === 'paid' ? GREEN : it.state === 'scheduled' ? DEEP_GOLD : undefined }}>
          {discounts?.has(it.invoice_id) && discounts.get(it.invoice_id)! < it.due_cents ? (
            <>
              <s style={{ display: 'block', fontSize: 13, fontWeight: 600, color: INK_SOFT }}>{amt}</s>
              {money(discounts.get(it.invoice_id)!, it.currency)}
            </>
          ) : amt}
        </span>
        <span style={{ position: 'relative' }} ref={menu === it.invoice_id ? menuWrapRef : undefined}>
          {it.state === 'paid' && it.can_request_refund && onRequestRefund && (
            <>
              <button type="button" className="gv-pay-x" aria-label={`More for ${name}`} aria-expanded={menu === it.invoice_id}
                onClick={() => setMenu(menu === it.invoice_id ? null : it.invoice_id)}>
                <MoreHorizontal size={18} strokeWidth={2.4} />
              </button>
              {menu === it.invoice_id && (
                <span role="menu" style={{ position: 'absolute', right: 0, top: 46, zIndex: 20, minWidth: 190, padding: 6, borderRadius: 12, background: '#FFFFFF', boxShadow: '0 12px 30px -10px color-mix(in srgb, var(--gv-main) 45%, transparent), 0 0 0 1px color-mix(in srgb, var(--gv-main) 8%, transparent)' }}>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); onRequestRefund(it); }}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: 'none', borderRadius: 8, background: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: '#1C1410' }}>
                    Request a refund
                  </button>
                </span>
              )}
            </>
          )}
          {canRemove && (() => {
            // The same floor as a grouped row and the delegation card's minus (prompt 98):
            // never fewer Delegate Tickets than delegates.
            const atFloor = !!ticketFloor && it.kind === 'pledge_spot' && ticketFloor.tickets <= ticketFloor.delegates;
            const floorN = ticketFloor?.delegates ?? 0;
            const floorHint = `You have ${floorN} ${floorN === 1 ? 'delegate' : 'delegates'}, so you need at least ${floorN} ${floorN === 1 ? 'ticket' : 'tickets'}`;
            return (
              <HoverHint text={atFloor ? floorHint : 'Remove'}>
                <button type="button" className="gv-pay-x" aria-label={atFloor ? `Remove ${name}. ${floorHint}` : `Remove ${name}`}
                  aria-disabled={atFloor || undefined}
                  style={atFloor ? { opacity: 0.4, cursor: 'default' } : undefined}
                  onClick={() => { if (atFloor) return; setErr(''); setConfirming(isConfirming ? null : it.invoice_id); }}>
                  <X size={18} strokeWidth={2.4} />
                </button>
              </HoverHint>
            );
          })()}
        </span>
        {isConfirming && (
          <div ref={scrollConfirmIn} className="gv-pay-confirm" role="alertdialog" aria-label={`Remove ${name}`}>
            <p style={{ margin: 0, fontSize: 14.5 }}>{removeQuestion(it, name)}</p>
            {err && <p className="gv-pay-err" role="alert">{err}</p>}
            <div className="flex items-center gap-3 flex-wrap">
              <button type="button" className="gv-pay-btn" style={{ minHeight: 40, ...REMOVE_BTN }} disabled={busy} onClick={() => { void remove(it); }}>
                {busy ? 'Removing' : 'Remove'}
              </button>
              <button type="button" className="gv-pay-btn gv-pay-outline" style={{ minHeight: 40 }} disabled={busy} onClick={() => setConfirming(null)}>Keep</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  /** One row for several of the same item: the total, the price each, and a minus for tickets the payer added. */
  const groupRow = (g: PayGroup) => {
    const removable = g.items.filter(ticketRemovable);
    // Prefer a ticket with no aid on it; one with aid can go too (its aid goes back to what is owed).
    const noAid = removable.filter(i => !(i.aid_cents > 0));
    const last = noAid[noAid.length - 1] ?? removable[removable.length - 1] ?? null;
    const aidTotal = g.items.reduce((sum, i) => sum + (i.aid_cents || 0), 0);
    const isConfirming = !!last && confirming === last.invoice_id;
    const first = g.items[0];
    const isSpecial = !!first && !!special?.has(first.invoice_id);
    // Ticket numbers mean nothing on a grouped row: "Remove one Delegate Ticket?" (prompt 63).
    const isTicket = g.kind === 'pledge_spot' || g.kind === 'advisor_spot' || g.kind === 'role_fee';
    const removeWords = `Remove one ${g.base}`;
    // The same floor as the delegation card's minus: never fewer Delegate Tickets than delegates.
    const atFloor = !!ticketFloor && g.base === 'Delegate Ticket' && g.items.some(i => i.kind === 'pledge_spot')
      && ticketFloor.tickets <= ticketFloor.delegates;
    const floorN = ticketFloor?.delegates ?? 0;
    const floorHint = `You have ${floorN} ${floorN === 1 ? 'delegate' : 'delegates'}, so you need at least ${floorN} ${floorN === 1 ? 'ticket' : 'tickets'}`;
    return (
      <div key={g.key} className="gv-pay-item" role="listitem">
        <div style={{ minWidth: 0 }}>
          <p className="gv-pay-name">
            {groupTitle(g)}
            {isSpecial && (
              <SpecialFeeInfoButton text={specialFeeSentence(special!.get(first.invoice_id)!, conferenceName ?? '', (n, cur) => money(Math.round(n * 100), cur))} />
            )}
          </p>
          <p className="gv-pay-sub">{money(g.unitCents, g.currency)} each</p>
          {aidTotal > 0 && (
            <p className="gv-pay-sub" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <HandCoins size={14} strokeWidth={2.2} aria-hidden /> Financial aid {money(aidTotal, g.currency)} applied
            </p>
          )}
          {g.items.map(i => <PlanLine key={i.invoice_id} plan={plans?.get(i.invoice_id)} />)}
          {/* The own ticket's voucher discount stays when it sits inside a grouped row (prompt 65). */}
          {g.items.map(i => <span key={`below-${i.invoice_id}`} style={{ display: 'contents' }}>{below?.(i)}</span>)}
        </div>
        <span className="gv-pay-amt">{money(g.totalCents, g.currency)}</span>
        <span style={{ position: 'relative' }}>
          {last && (
            <HoverHint text={atFloor ? floorHint : isTicket ? 'Remove one ticket (this lowers your Expected size)' : 'Remove one'}>
              <button type="button" className="gv-pay-x" aria-label={atFloor ? `${removeWords}. ${floorHint}` : removeWords}
                aria-disabled={atFloor || undefined}
                style={atFloor ? { opacity: 0.4, cursor: 'default' } : undefined}
                onClick={() => { if (atFloor) return; setErr(''); setConfirming(isConfirming ? null : last.invoice_id); }}>
                <Minus size={18} strokeWidth={2.4} />
              </button>
            </HoverHint>
          )}
        </span>
        {isConfirming && last && (
          <div ref={scrollConfirmIn} className="gv-pay-confirm" role="alertdialog" aria-label={removeWords}>
            <p style={{ margin: 0, fontSize: 14.5 }}>{isTicket && last.kind !== 'role_fee' ? removeQuestion(last, removeWords) : `${removeWords}? You can add it again later`}</p>
            {err && <p className="gv-pay-err" role="alert">{err}</p>}
            <div className="flex items-center gap-3 flex-wrap">
              <button type="button" className="gv-pay-btn" style={{ minHeight: 40, ...REMOVE_BTN }} disabled={busy} onClick={() => { void remove(last); }}>
                {busy ? 'Removing' : 'Remove'}
              </button>
              <button type="button" className="gv-pay-btn gv-pay-outline" style={{ minHeight: 40 }} disabled={busy} onClick={() => setConfirming(null)}>Keep</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Grouped mode: the groups first (a group of one is its ordinary row), then everything else in order.
  // Financial aid never splits a group (prompt 92): tickets with the same name and price before aid are one row.
  const shownGroups = mergeAidSplit(groups ?? []);
  const inGroups = new Set((groups ?? []).flatMap(g => g.items.map(i => i.invoice_id)));
  const rest = [...items].filter(it => !inGroups.has(it.invoice_id)).sort(compareMoneyItems);
  return (
    <div className="gv-pay-items" role="list" aria-label="Your items">
      {/* Nothing is drawn at the left of an item here, so no empty column: names line up with the cards above (prompt 92). */}
      <style>{ITEM_ROW_CSS}</style>
      {shownGroups.map(g => (g.count === 1 ? row(g.items[0]) : groupRow(g)))}
      {grouped
        // Same name, price and state as one row "{name} x {N}" (prompt 68).
        ? groupMoneyItems(rest, {
          amountOf: amountCents,
          stateOf: lineStateKey,
          labelOf: i => (((i.state === 'waived' || i.state === 'covered') && i.not_charged) ? i.not_charged.label : i.label),
        }).map(g => row(g.items[0], g))
        : rest.map(it => row(it))}
    </div>
  );
}
