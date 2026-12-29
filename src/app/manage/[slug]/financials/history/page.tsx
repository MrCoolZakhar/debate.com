'use client';

/**
 * Financials → Transactions: the payments ledger for this conference, every
 * row in `payments` whose invoice belongs here, newest first. This is the
 * money log (who paid what, how, and when), as opposed to Invoices, which is
 * the current state of what's owed. Each row says what happened in words
 * (Payment, Proof approved, Marked paid, Marked unpaid, Refund, Dispute lost)
 * with ONE chip for how (Card or Manual), and the amount signed and coloured:
 * money in green with "+", money out red with "−" before the currency.
 *
 * Prompt 78: a started payment that died (a payer who reached the last step
 * and left: status expired, or its batch cancelled) is not money and is not
 * listed. "Proof approved" is only a proof whose payment succeeded; a proof
 * still waiting, refused or expired is "Proof sent".
 *
 * Prompt 91: a transaction is the payment, not the ticket. Rows are grouped by
 * batch, else Stripe checkout session, else (refunds and reversals made in one
 * action) the same type, method, status, second and payer; one row per group,
 * opening to list its items. Totals are only the group's own rows added up.
 */

import { useEffect, useState, type KeyboardEvent } from 'react';
import { ChevronDown, CreditCard, Landmark } from 'lucide-react';
import { compareMoneyItems, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import GSelect from '@/components/GSelect';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { invoiceLabel } from '@/lib/invoices';
import { NEU, OUTFIT, NeuCard, NeuInset } from '@/components/neu';
import { mutedCaption, chipStyle, formatRowDate, roleLabelFull, formatCents } from '../shared';

interface PaymentInvoice {
  id: string;
  kind: string;
  label: string | null;
  application: PaymentApp | PaymentApp[] | null;
}

interface PaymentApp { id: string; role: string; invited_name: string | null; profiles: { display_name: string } | null }

interface PaymentRow {
  id: string;
  invoice_id: string;
  amount_cents: number;
  currency: string;
  type: string;
  method: string | null;
  status: string;
  note: string | null;
  reason: string | null;
  created_at: string;
  batch_id: string | null;
  stripe_checkout_session_id: string | null;
  invoice: PaymentInvoice | PaymentInvoice[] | null;
  /** The manual payment's batch: 'pending' = proof uploaded, waiting for review
   *  (what Things to Do lists); 'awaiting_proof' = started, no receipt yet. */
  batch: PaymentBatch | PaymentBatch[] | null;
}

interface PaymentBatch { status: string; expires_at: string | null; proof_path: string | null; created_at: string }

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

type What = 'payment' | 'proof' | 'proof_sent' | 'marked' | 'unmarked' | 'refund' | 'dispute' | 'waived' | 'other';
const WHAT_LABEL: Record<What, string> = {
  payment: 'Payment',
  proof: 'Proof approved',
  proof_sent: 'Proof sent',
  marked: 'Marked paid',
  unmarked: 'Marked unpaid',
  refund: 'Refund',
  dispute: 'Dispute lost',
  waived: 'Waived',
  other: 'Other',
};

function whatHappened(p: PaymentRow): What {
  if (p.type === 'reversal' || (p.note ?? '').startsWith('Reversal of ')) return 'unmarked';
  if (p.type === 'refund') return /dispute/i.test(`${p.reason ?? ''} ${p.note ?? ''}`) ? 'dispute' : 'refund';
  // Approved means the proof's payment succeeded (prompt 78, screen 50); anything else was only sent.
  if (p.type === 'manual_proof') return p.status === 'succeeded' ? 'proof' : 'proof_sent';
  if (p.type === 'manual_paid') return 'marked';
  if (p.type === 'waiver') return 'waived';
  if (p.type === 'payment') return 'payment';
  return 'other';
}

/** A started payment that died: never money in, so never listed (prompt 78). */
function deadStart(p: PaymentRow): boolean {
  const b = Array.isArray(p.batch) ? p.batch[0] ?? null : p.batch;
  return p.status === 'expired' || p.status === 'cancelled' || (b?.status === 'cancelled' && p.status !== 'succeeded');
}

/** One payment: the rows of one batch, one checkout session, or one refund / reversal action (prompt 91). */
function groupKey(p: PaymentRow): string {
  if (p.batch_id) return `b:${p.batch_id}`;
  if (p.stripe_checkout_session_id) return `s:${p.stripe_checkout_session_id}`;
  if (p.type === 'refund' || p.type === 'reversal' || (p.note ?? '').startsWith('Reversal of ')) {
    const app = first(first(p.invoice)?.application);
    return `r:${p.type}|${p.method ?? ''}|${p.status}|${p.created_at.slice(0, 19)}|${app?.id ?? ''}`;
  }
  return `p:${p.id}`;
}

interface TxGroup { key: string; rows: PaymentRow[]; total: number }

function groupRows(rows: PaymentRow[]): TxGroup[] {
  const map = new Map<string, TxGroup>();
  for (const r of rows) {
    const k = groupKey(r);
    let g = map.get(k);
    if (!g) { g = { key: k, rows: [], total: 0 }; map.set(k, g); }
    g.rows.push(r);
    g.total += r.amount_cents;
  }
  return [...map.values()];
}

function itemLabel(p: PaymentRow): string {
  const inv = first(p.invoice);
  return inv ? invoiceLabel(inv) : 'Unknown item';
}

const GREEN = '#2A5A3C';
const RED = '#8B2020';

function signed(cents: number, currency: string): { text: string; color: string } {
  if (cents > 0) return { text: `+${formatCents(cents, currency)}`, color: GREEN };
  if (cents < 0) return { text: `−${formatCents(-cents, currency)}`, color: RED };
  return { text: formatCents(0, currency), color: NEU.inkSoft };
}

export default function FinancialsHistoryPage() {
  const { conference } = useManage();
  const { session } = useAuth();

  const [payments, setPayments] = useState<PaymentRow[] | null>(null);
  const [whatFilter, setWhatFilter] = useState<string>('all');
  const [howFilter, setHowFilter] = useState<string>('all');
  const [direction, setDirection] = useState<'all' | 'in' | 'out'>('all');
  const [open, setOpen] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!conference || !session) return;
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { data } = await supabase
        .from('payments')
        .select(`
          id, invoice_id, amount_cents, currency, type, method, status, note, reason, created_at, batch_id, stripe_checkout_session_id,
          batch:payment_batches!payments_batch_id_fkey (status, expires_at, proof_path, created_at),
          invoice:invoices!inner (
            id, kind, label, conference_id,
            application:applications!invoices_application_id_fkey (id, role, invited_name, profiles (display_name))
          )
        `)
        .eq('invoice.conference_id', conference.id)
        .order('created_at', { ascending: false });
      setPayments((data ?? []) as unknown as PaymentRow[]);
    })();
  }, [conference?.id, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!conference) return null;

  const loading = payments === null;
  const rows = (payments ?? []).filter(r => !deadStart(r));
  const availableWhat = Array.from(new Set(rows.map(whatHappened)));
  const hasCard = rows.some(r => r.method === 'stripe');
  const hasManual = rows.some(r => r.method !== 'stripe');

  const groups = groupRows(rows);
  // The filters judge a group by its first row (What, How) and by the sign of its total (in or out).
  const filtered = groups.filter(g => {
    const r = g.rows[0];
    if (whatFilter !== 'all' && whatHappened(r) !== whatFilter) return false;
    if (howFilter === 'card' && r.method !== 'stripe') return false;
    if (howFilter === 'manual' && r.method === 'stripe') return false;
    if (direction === 'in' && !(g.total > 0)) return false;
    if (direction === 'out' && !(g.total < 0)) return false;
    return true;
  });
  const toggle = (k: string) => setOpen(prev => {
    const next = new Set(prev);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });

  return (
    <section>
      {/* The title ("Transactions") and its caption come from the Financials layout. */}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <GSelect<'all' | 'in' | 'out'> aria-label="Money in or out" value={direction} onChange={setDirection} style={{ width: 'auto' }}
            options={[{ value: 'all', label: 'Money in and out' }, { value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]} />
          <GSelect aria-label="What happened" value={whatFilter} onChange={setWhatFilter} style={{ width: 'auto' }}
            options={[{ value: 'all', label: 'Everything' }, ...availableWhat.map(w => ({ value: w as string, label: WHAT_LABEL[w] }))]} />
          {hasCard && hasManual && (
            <GSelect aria-label="How" value={howFilter} onChange={setHowFilter} style={{ width: 'auto' }}
              options={[{ value: 'all', label: 'Card and manual' }, { value: 'card', label: 'Card' }, { value: 'manual', label: 'Manual' }]} />
          )}
        </div>
      )}

      {loading ? (
        <div className="rounded-[22px] animate-pulse" style={{ height: 180, backgroundColor: NEU.surface, boxShadow: NEU.out }} />
      ) : rows.length === 0 ? (
        <NeuInset className="flex flex-col items-center text-center px-6 py-10">
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink }}>
            No transactions yet
          </p>
          <p className="mt-1 max-w-sm" style={{ ...mutedCaption, fontSize: 11.5 }}>
            Payments, refunds and corrections appear here as they happen
          </p>
        </NeuInset>
      ) : filtered.length === 0 ? (
        <NeuInset small className="text-center px-6 py-8">
          <p style={{ ...mutedCaption, fontSize: 12 }}>No transactions match these filters</p>
        </NeuInset>
      ) : (
        <NeuCard style={{ padding: '6px 0', overflow: 'hidden' }}>
          {filtered.map((g, i) => {
            const p = g.rows[0];
            const inv = first(p.invoice);
            const app = inv ? first(inv.application) : null;
            const name = app?.profiles?.display_name ?? app?.invited_name ?? 'Unknown';
            const what = whatHappened(p);
            const card = p.method === 'stripe';
            const settled = p.status === 'succeeded';
            // Money that has not landed carries no sign (prompt 78): only a settled row reads as money in or out.
            const amt = settled ? signed(g.total, p.currency) : { text: formatCents(Math.abs(g.total), p.currency), color: NEU.inkSoft };
            const amtColor = settled ? amt.color : NEU.inkSoft;
            // A manual payment started at checkout with no receipt uploaded yet
            // (batch 'awaiting_proof') is not a proof to review: Things to Do
            // lists only 'pending' batches. It closes on its own at expires_at.
            const batch = first(p.batch);
            const noReceipt = what === 'proof_sent' && batch?.status === 'awaiting_proof' && !batch.proof_path;
            const whatLabel = noReceipt ? 'Started checkout' : WHAT_LABEL[what];
            const expiryLine = noReceipt
              ? `Started on ${formatRowDate(batch?.created_at ?? p.created_at)}.${batch?.expires_at ? ` Closes on ${formatRowDate(batch.expires_at)} if no receipt is uploaded.` : ''}`
              : undefined;
            const n = g.rows.length;
            const summary = groupMoneyItems(g.rows, { amountOf: r => r.amount_cents, labelOf: itemLabel }).map(groupLabel).join(', ');
            const many = n > 1;
            const isOpen = many && open.has(g.key);
            const sorted = many ? [...g.rows].sort((a, b) => compareMoneyItems({ label: itemLabel(a), kind: first(a.invoice)?.kind ?? '' }, { label: itemLabel(b), kind: first(b.invoice)?.kind ?? '' })) : [];
            const rowProps = many ? {
              role: 'button' as const, tabIndex: 0, 'aria-expanded': isOpen,
              onClick: () => toggle(g.key),
              onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(g.key); } },
            } : {};
            return (
              <div key={g.key} style={i > 0 ? { borderTop: '1px solid rgba(221,212,192,0.55)' } : undefined}>
                <div
                  {...rowProps}
                  className="flex items-center gap-3 flex-wrap px-5 py-3 focus:outline-none focus-visible:ring-2"
                  style={many ? { cursor: 'pointer' } : undefined}
                >
                  <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: NEU.inkSoft, fontVariantNumeric: 'tabular-nums', minWidth: 96 }}>
                    {formatRowDate(p.created_at)}
                  </span>

                  <span className="[overflow-wrap:anywhere]" style={{ flex: '1 1 160px', minWidth: 140 }}>
                    <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: NEU.ink }}>{name}</span>
                    <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>
                      {n} {n === 1 ? 'item' : 'items'}
                    </span>
                    <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>
                      {summary}
                      {!many && app?.role ? ` · ${roleLabelFull(app.role)}` : ''}
                    </span>
                  </span>

                  <span title={expiryLine} style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink, minWidth: 110 }}>
                    {whatLabel}
                    {!settled && (
                      <span style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: NEU.inkSoft }}>
                        {noReceipt ? 'No receipt yet' : p.status === 'pending' ? 'Waiting' : p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                      </span>
                    )}
                    {expiryLine && (
                      <span style={{ display: 'block', fontSize: 11, fontWeight: 500, color: NEU.inkSoft, maxWidth: 260 }}>
                        {expiryLine}
                      </span>
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1" style={{ ...chipStyle, color: NEU.inkSoft }}>
                    {card ? <CreditCard size={14} strokeWidth={2.4} aria-hidden="true" /> : <Landmark size={14} strokeWidth={2.4} aria-hidden="true" />}
                    {card ? 'Card' : 'Manual'}
                  </span>

                  <span style={{
                    fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: amtColor,
                    fontVariantNumeric: 'tabular-nums', minWidth: 96, textAlign: 'right', marginLeft: 'auto',
                  }}>
                    {amt.text}
                  </span>
                  <span aria-hidden style={{ width: 18, display: 'inline-flex', justifyContent: 'center', color: NEU.inkSoft }}>
                    {many && <ChevronDown size={16} strokeWidth={1.5} style={{ transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform 160ms ease' }} />}
                  </span>
                </div>
                {isOpen && (
                  <div className="pb-3 pr-5 pl-5 sm:pl-[128px]">
                    {sorted.map(r => {
                      const rApp = first(first(r.invoice)?.application);
                      const ra = settled ? signed(r.amount_cents, r.currency) : { text: formatCents(Math.abs(r.amount_cents), r.currency), color: NEU.inkSoft };
                      return (
                        <div key={r.id} className="flex items-baseline gap-3 py-1" style={{ fontFamily: OUTFIT, fontSize: 12.5 }}>
                          <span className="[overflow-wrap:anywhere]" style={{ flex: '1 1 auto', minWidth: 0, color: NEU.ink }}>
                            {itemLabel(r)}
                            {rApp?.role && <span style={{ color: NEU.inkSoft }}> · {roleLabelFull(rApp.role)}</span>}
                          </span>
                          <span style={{ fontWeight: 700, color: ra.color, fontVariantNumeric: 'tabular-nums', marginRight: 30 }}>{ra.text}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </NeuCard>
      )}
    </section>
  );
}
