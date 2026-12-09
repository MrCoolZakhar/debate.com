'use client';

// PayFlowPopup (prompt 60): ONE stepped pop-up behind Pay, Generate invoice and
// Upload proof. Each step replaces the content, with a back button; nothing
// opens on top of it.
//   1 What Are You Paying For?     how many of each group (every mode)
//   2 Got a Discount Code?          Pay only, while codes are on and payments are set up
//   3 Who Do These Tickets Cover?   Pay only, a leader whose delegation covers "Some" and who is paying Delegate Tickets
//   4 How Do You Want to Pay?       Pay and Upload proof, when the conference has extra payment methods
// The last button runs the page's own path (card, the main manual method or an
// extra way) inside the click, so a payment link's tab still opens first.
// Invoice mode stops after step 1 and hands the chosen items to MakeDocPopup.
// Two-part payments (prompt 62, AUMUN X only): when the last step pays by card
// and a chosen ticket is a plan ticket (my_plan_quotes), the amount and the
// button are the first parts, with "Payment 1 of 2" lines under them.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Lock, Minus, Plus } from 'lucide-react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { HoverHint } from '@/components/HoverHint';
import { DANGER, INK, INK_SOFT } from './payKit';
import { money, planDate, quoteDiscount, readPlanQuotes, setDelegationCover, type DelegationCover, type DiscountQuote, type PayWay, type PlanQuote } from './payApi';
import { groupPlural, type PayGroup } from './payGroups';
import { KIND_LABEL } from './PaymentMethodPicker';

export type FlowMode = 'pay' | 'invoice' | 'upload';

/** my_plan_quotes for these ids, read once whenever the set changes while enabled; [] otherwise or on a failed read. */
export function usePlanQuotes(ids: string[], enabled: boolean): PlanQuote[] {
  const key = enabled ? [...ids].sort().join(',') : '';
  const [state, setState] = useState<{ key: string; quotes: PlanQuote[] }>({ key: '', quotes: [] });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void readPlanQuotes(key.split(',')).then(q => { if (alive) setState({ key, quotes: q }); });
    return () => { alive = false; };
  }, [key]);
  return key && state.key === key ? state.quotes : [];
}

/** What a card charges today: the first part of each plan ticket, the full due of the rest. */
export function planFirstTotal(items: { invoice_id: string; due_cents: number }[], quotes: PlanQuote[]): number {
  const byId = new Map(quotes.map(q => [q.invoice_id, q] as const));
  return items.reduce((t, i) => t + (byId.get(i.invoice_id)?.first_cents ?? i.due_cents), 0);
}

/** "Payment 1 of 2. EUR 27.50 more will be charged to this card on 8 Jan 2027." One line per plan ticket. */
export function PlanLines({ quotes }: { quotes: PlanQuote[] }) {
  if (quotes.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {quotes.map(q => (
        <p key={q.invoice_id} style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45, fontWeight: 600, color: 'var(--gv-main)', overflowWrap: 'anywhere' }}>
          Payment 1 of 2. {money(Number(q.second_cents) || 0, q.currency)} more will be charged to this card on {planDate(q.second_on)}.
        </p>
      ))}
    </div>
  );
}
export type FlowPick = { kind: 'main' } | { kind: 'way'; way: PayWay };
type Step = 'items' | 'code' | 'cover' | 'method';

const FLOW_CSS = `
.gv-pf{padding:24px 24px 24px;display:flex;flex-direction:column;gap:16px;width:100%}
.gv-pf-top{display:flex;align-items:center;gap:10px;padding-right:40px;min-height:24px}
.gv-pf-back{width:40px;height:40px;margin:-8px 0 -8px -8px;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:999px;background:none;color:${INK};cursor:pointer}
.gv-pf-back:hover{background:color-mix(in srgb, var(--gv-main) 8%, transparent)}
.gv-pf-back:focus{outline:none}
.gv-pf-back:focus-visible{box-shadow:0 0 0 2px var(--gv-main)}
.gv-pf-count{font-size:12.5px;font-weight:700;color:${INK_SOFT};letter-spacing:0.02em}
.gv-pf h2{margin:0;font-size:24px;font-weight:800;letter-spacing:-0.02em;color:${INK}}
.gv-pf-line{margin:-8px 0 0;font-size:14.5px;line-height:1.5;color:${INK_SOFT}}
.gv-pf-rows{display:flex;flex-direction:column;gap:10px}
.gv-pf-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:#FFFFFF;box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-main) 14%, transparent)}
.gv-pf-row[data-off] .gv-pf-name{opacity:0.45}
.gv-pf-name{flex:1;min-width:0}
.gv-pf-name b{display:block;font-size:15.5px;font-weight:800;overflow-wrap:anywhere}
.gv-pf-name small{display:block;margin-top:2px;font-size:13px;color:${INK_SOFT}}
.gv-pf-step{display:inline-flex;align-items:center;gap:2px;flex-shrink:0}
.gv-pf-step button{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:999px;background:none;color:var(--gv-main);cursor:pointer}
.gv-pf-step button:disabled{color:color-mix(in srgb, var(--gv-main) 25%, transparent);cursor:default}
.gv-pf-step button:focus{outline:none}
.gv-pf-step button:focus-visible{box-shadow:0 0 0 2px var(--gv-main)}
.gv-pf-step output{min-width:28px;text-align:center;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.gv-pf-lock{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;color:${INK_SOFT};border-radius:999px}
.gv-pf-lock:focus{outline:none}
.gv-pf-lock:focus-visible{box-shadow:0 0 0 2px var(--gv-main)}
.gv-pf-total{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding-top:12px;border-top:1px solid color-mix(in srgb, var(--gv-main) 12%, transparent);font-size:15px;font-weight:700}
.gv-pf-total b{font-size:20px;font-weight:900;font-variant-numeric:tabular-nums}
.gv-pf-err{margin:0;font-size:13.5px;line-height:1.45;color:${DANGER}}
.gv-pf-btns{display:flex;flex-wrap:wrap;gap:10px}
.gv-pf-pick{display:flex;align-items:center;gap:12px;width:100%;padding:14px 16px;border-radius:14px;border:none;background:#FFFFFF;color:${INK};font-family:inherit;text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-main) 14%, transparent)}
.gv-pf-pick[aria-checked="true"]{box-shadow:inset 0 0 0 2px var(--gv-main)}
.gv-pf-pick:disabled{cursor:default;opacity:0.55}
.gv-pf-pick:focus{outline:none}
.gv-pf-pick:focus-visible{box-shadow:0 0 0 3px var(--gv-main)}
.gv-pf-dot{width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-main) 40%, transparent);color:#FFFFFF}
.gv-pf-pick[aria-checked="true"] .gv-pf-dot{background:var(--gv-main);box-shadow:none}
`;

export default function PayFlowPopup({
  mode, groups, codes, leaderSocietyId, cover, onCoverSaved, methods, cardMain, busy, onClose, onInvoice, onFinish,
}: {
  mode: FlowMode;
  /** The conference's main method is card (Stripe): the main pick pays by card. */
  cardMain: boolean;
  /** What can be paid now, grouped (payGroups.ts). */
  groups: PayGroup[];
  /** Pay mode: the conference offers checkout codes and payments are set up. */
  codes: boolean;
  /** The delegation this leader leads, or null. */
  leaderSocietyId: string | null;
  /** delegation_cover, read by the page; null when unread or not a leader. */
  cover: DelegationCover | null;
  onCoverSaved: (c: DelegationCover) => void;
  /** Extra payment methods (prompt 31): show = the conference has some. */
  methods: { show: boolean; mainName: string | null; mainKind: string; showMain: boolean; ways: PayWay[] };
  busy: boolean;
  onClose: () => void;
  /** Invoice mode: the chosen items, for MakeDocPopup. */
  onInvoice: (ids: string[]) => void;
  /** Pay and Upload proof: called inside the last click, before any await. */
  onFinish: (ids: string[], code: string | null, pick: FlowPick) => void;
}) {
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(groups.map(g => [g.key, g.count])));
  const [index, setIndex] = useState(0);
  const [err, setErr] = useState('');
  // The discount code step.
  const [codeInput, setCodeInput] = useState('');
  const [applied, setApplied] = useState<{ code: string; quote: DiscountQuote; forKey: string } | null>(null);
  const [codeBusy, setCodeBusy] = useState(false);
  // Who the tickets cover: null until changed, then the ticked members.
  const [ticks, setTicks] = useState<Set<string> | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  // The ticks were saved on the last step: the next press pays (inside its own click).
  const [coverSaved, setCoverSaved] = useState(false);
  const busyRef = useRef(false);
  // How to pay.
  const [pick, setPick] = useState<FlowPick | null>(null);

  const countOf = (g: PayGroup) => Math.max(0, Math.min(g.count, counts[g.key] ?? g.count));
  const chosen = useMemo(
    () => groups.flatMap(g => g.items.slice(0, Math.max(0, Math.min(g.count, counts[g.key] ?? g.count)))),
    [groups, counts],
  );
  const ids = chosen.map(i => i.invoice_id);
  const idsKey = [...ids].sort().join(',');
  const currency = chosen[0]?.currency ?? groups[0]?.currency ?? 'USD';
  const chosenTotal = chosen.reduce((s, i) => s + i.due_cents, 0);
  const quote = applied && applied.forKey === idsKey ? applied.quote : null;
  const payTotal = quote ? quote.total_after_cents : chosenTotal;
  const payingDelegateTickets = chosen.some(i => i.kind === 'pledge_spot');

  const planAny = usePlanQuotes(ids, mode === 'pay' && cardMain && !quote);
  const steps: Step[] = ['items'];
  if (mode === 'pay' && codes) steps.push('code');
  // Only when there is someone to pick (an empty delegation showed "0 of 3 tickets given" and nothing to tick).
  // Pay and Upload proof alike: tickets paid by proof also choose who they cover (prompt 65).
  if ((mode === 'pay' || mode === 'upload') && leaderSocietyId && cover?.mode === 'some' && payingDelegateTickets
    && (cover?.members ?? []).some(m => !m.pays_own)) steps.push('cover');
  // Two-part tickets are paid by card (prompt 64): with one among the chosen items there is no method step.
  if (mode !== 'invoice' && methods.show && planAny.length === 0) steps.push('method');
  const at = Math.min(index, steps.length - 1);
  const step = steps[at];
  const isLast = at === steps.length - 1;

  const options: FlowPick[] = [
    ...(methods.showMain ? [{ kind: 'main' } as FlowPick] : []),
    ...methods.ways.map(w => ({ kind: 'way', way: w }) as FlowPick),
  ];
  const chosenPick = pick ?? options[0] ?? null;
  const pickKey = (p: FlowPick | null) => (!p ? '' : p.kind === 'main' ? 'main' : p.way.id);

  // Two-part payments: only when the last step pays by card and no code is applied.
  const paysByCard = mode === 'pay' && cardMain && (!steps.includes('method') || chosenPick?.kind === 'main');
  const planQuotes = paysByCard && isLast && !quote ? planAny : [];
  const planOn = planQuotes.length > 0;
  const dueTotal = planOn ? planFirstTotal(chosen, planQuotes) : payTotal;

  const ticked = ticks ?? new Set((cover?.members ?? []).filter(m => m.picked && !m.pays_own).map(m => m.application_id));
  const maxTicks = cover?.tickets ?? 0;

  const go = (n: number) => { setErr(''); setIndex(n); };
  const back = () => { if (!busyRef.current && at > 0) go(at - 1); };

  // The last button: runs the page's path inside this click.
  const finish = () => {
    if (busy || busyRef.current) return;
    if (ids.length === 0) { setErr('Choose at least one item'); return; }
    if (steps.includes('method') && !chosenPick) { setErr('Choose how you want to pay'); return; }
    onFinish(ids, quote ? applied!.code : null, chosenPick ?? { kind: 'main' });
  };

  const nextFromItems = () => {
    if (ids.length === 0) { setErr('Choose at least one item'); return; }
    if (new Set(chosen.map(i => i.currency.toUpperCase())).size > 1) { setErr('Items in different currencies are paid separately'); return; }
    if (mode === 'invoice') { onInvoice(ids); return; }
    if (isLast) { finish(); return; }
    go(at + 1);
  };

  const nextFromCode = async () => {
    if (busyRef.current) return;
    const c = codeInput.trim().toUpperCase();
    // Nothing typed, or the code already applied to these items: go on.
    if (!c || (quote && applied!.code === c)) { if (isLast) finish(); else go(at + 1); return; }
    busyRef.current = true; setCodeBusy(true); setErr('');
    const r = await quoteDiscount(ids, c);
    busyRef.current = false; setCodeBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setApplied({ code: r.data.code || c, quote: r.data, forKey: idsKey });
  };

  // Unchanged ticks on the last step pay straight away, inside this click (a payment link's tab must
  // open before any await). Changed ticks are saved first; on the last step the person then presses Pay.
  const pressCover = () => {
    if (ticks === null && isLast) { finish(); return; }
    if (ticks === null) { go(at + 1); return; }
    void saveCover();
  };
  const saveCover = async () => {
    if (busyRef.current || !leaderSocietyId) return;
    busyRef.current = true; setCoverBusy(true); setErr(''); setCoverSaved(false);
    const r = await setDelegationCover(leaderSocietyId, 'some', [...ticked]);
    busyRef.current = false; setCoverBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    onCoverSaved(r.data);
    setTicks(null);
    if (isLast) setCoverSaved(true); else go(at + 1);
  };

  const lastLabel = mode === 'upload' ? 'Upload proof' : `Pay ${money(dueTotal, currency)}`;
  const planBlock = isLast && planOn ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <p className="gv-pf-line" style={{ margin: 0, fontSize: 13.5 }}>Two-part tickets are paid by card</p>
      <PlanLines quotes={planQuotes} />
    </div>
  ) : null;
  const title = step === 'items' ? 'What Are You Paying For?'
    : step === 'code' ? 'Got a Discount Code?'
    : step === 'cover' ? 'Who Do These Tickets Cover?'
    : 'How Do You Want to Pay?';
  const label = mode === 'invoice' ? 'Generate invoice' : mode === 'upload' ? 'Upload proof' : 'Pay';

  return (
    <>
      <style>{PURCHASE_CSS}</style>
      <style>{FLOW_CSS}</style>
      <PurchaseShell tone="light" label={label} onClose={() => { if (!busyRef.current) onClose(); }} panelClass="gv-pay-pop" testId="pay-flow">
        <div className="gv-pf">
          {(at > 0 || steps.length > 1) && (
            <div className="gv-pf-top">
              {at > 0 && (
                <button type="button" className="gv-pf-back" aria-label="Back" onClick={back}>
                  <ArrowLeft size={18} strokeWidth={2.4} aria-hidden />
                </button>
              )}
              {steps.length > 1 && <span className="gv-pf-count">Step {at + 1} of {steps.length}</span>}
            </div>
          )}
          <h2>{title}</h2>

          {step === 'items' && (
            <>
              <p className="gv-pf-line">Choose how many of each item.</p>
              <div className="gv-pf-rows">
                {groups.map(g => {
                  const n = countOf(g);
                  const name = g.count > 1 ? groupPlural(g) : (g.items[0]?.label ?? g.base);
                  return (
                    <div key={g.key} className="gv-pf-row" data-off={n === 0 || undefined}>
                      <span className="gv-pf-name">
                        <b>{name}</b>
                        <small>{n === 0 ? 'Not now' : `${money(g.unitCents, g.currency)}${g.count > 1 ? ' each' : ''}`}</small>
                      </span>
                      <span className="gv-pf-step">
                        <button type="button" aria-label={`One fewer ${name}`} disabled={n === 0}
                          onClick={() => { setErr(''); setCounts(c => ({ ...c, [g.key]: Math.max(0, n - 1) })); }}>
                          <Minus size={16} strokeWidth={2.4} aria-hidden />
                        </button>
                        <output aria-live="polite" aria-label={`${n} ${name}`}>{n}</output>
                        <button type="button" aria-label={`One more ${name}`} disabled={n >= g.count}
                          onClick={() => { setErr(''); setCounts(c => ({ ...c, [g.key]: Math.min(g.count, n + 1) })); }}>
                          <Plus size={16} strokeWidth={2.4} aria-hidden />
                        </button>
                        {n >= g.count && (
                          <HoverHint text="That's all of them">
                            <span className="gv-pf-lock" tabIndex={0} aria-label="That's all of them"><Lock size={14} strokeWidth={2.2} aria-hidden /></span>
                          </HoverHint>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
              {leaderSocietyId && <p className="gv-pf-line" style={{ margin: 0, fontSize: 13.5 }}>Need more tickets? Raise your Expected size on your delegation card.</p>}
              <div className="gv-pf-total"><span>{planBlock ? 'To pay now' : 'Total'}</span><b>{money(planBlock ? dueTotal : chosenTotal, currency)}</b></div>
              {planBlock}
              {err && <p className="gv-pf-err" role="alert">{err}</p>}
              <div className="gv-pf-btns">
                <button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy} onClick={nextFromItems}>
                  {mode === 'invoice' || !isLast ? 'Next' : lastLabel}
                </button>
              </div>
            </>
          )}

          {step === 'code' && (
            <>
              <p className="gv-pf-line">Enter it here, or skip this step.</p>
              <form onSubmit={e => { e.preventDefault(); void nextFromCode(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label htmlFor="gv-pf-code" className="sr-only">Discount code</label>
                  <input
                    id="gv-pf-code"
                    value={codeInput}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={60}
                    placeholder="Enter your code"
                    aria-invalid={!!err}
                    disabled={codeBusy}
                    onChange={e => { setCodeInput(e.target.value.toUpperCase()); if (err) setErr(''); if (applied) setApplied(null); }}
                    style={{
                      width: '100%', height: 50, padding: '0 14px', borderRadius: 12,
                      border: `1.5px solid ${err ? DANGER : 'color-mix(in srgb, var(--gv-main) 28%, transparent)'}`, background: '#FFFFFF',
                      fontFamily: 'inherit', fontSize: 16, fontWeight: 700, letterSpacing: '0.04em', color: INK,
                    }}
                  />
                </div>
                {quote && (
                  <div className="gv-pf-total" style={{ borderTop: 'none', paddingTop: 0 }}>
                    <span>{applied!.code} applied</span>
                    <span><s style={{ fontSize: 14, fontWeight: 600, color: INK_SOFT }}>{money(quote.total_before_cents, currency)}</s> <b>{money(quote.total_after_cents, currency)}</b></span>
                  </div>
                )}
                {quote && quote.skipped.length > 0 && (
                  <p className="gv-pf-line" style={{ margin: 0, fontSize: 13.5 }}>{quote.skipped.join(', ')} already {quote.skipped.length === 1 ? 'has' : 'have'} a discount</p>
                )}
                {planBlock}
                {err && <p className="gv-pf-err" role="alert">{err}</p>}
                <div className="gv-pf-btns">
                  <button type="button" className="gv-pay-btn gv-pay-outline" disabled={codeBusy || busy}
                    onClick={() => { setApplied(null); setCodeInput(''); if (isLast) { onFinish(ids, null, chosenPick ?? { kind: 'main' }); } else go(at + 1); }}>
                    Skip
                  </button>
                  <button type="submit" className="gv-pay-btn gv-pay-forest" disabled={codeBusy || busy}>
                    {codeBusy ? 'Checking' : quote && isLast ? lastLabel : codeInput.trim() && !quote ? 'Apply' : 'Next'}
                  </button>
                </div>
              </form>
            </>
          )}

          {step === 'cover' && cover && (
            <>
              <p className="gv-pf-line">The people you tick pay nothing themselves. Spare tickets stay Unassigned until you give them out from your delegation card.</p>
              <div className="gv-pf-rows">
                {cover.members.map(m => {
                  const on = ticked.has(m.application_id);
                  const full = !on && ticked.size >= maxTicks;
                  return (
                    <button key={m.application_id} type="button" role="checkbox" aria-checked={on} className="gv-pf-pick"
                      disabled={m.pays_own || full || coverBusy}
                      onClick={() => {
                        setErr('');
                        const next = new Set(ticked);
                        if (on) next.delete(m.application_id); else next.add(m.application_id);
                        setTicks(next);
                        setCoverSaved(false);
                      }}>
                      <span className="gv-pf-dot" aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>
                      <span className="gv-pf-name">
                        <b>{m.name || 'A delegate'}</b>
                        <small>{m.pays_own ? 'Paid their own fee' : m.role === 'head-delegate' ? 'Head delegate' : 'Delegate'}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="gv-pf-line" style={{ margin: 0, fontSize: 13.5 }}>{ticked.size} of {maxTicks} tickets given</p>
              {ticked.size < maxTicks && (
                <p className="gv-pf-line" style={{ margin: 0, fontSize: 13.5 }}>
                  {maxTicks - ticked.size} spare {maxTicks - ticked.size === 1 ? 'ticket stays' : 'tickets stay'} Unassigned until someone joins your delegation
                </p>
              )}
              {coverSaved && <p className="gv-pf-line" role="status" style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--gv-main)' }}>Saved. Now press Pay</p>}
              {planBlock}
              {err && <p className="gv-pf-err" role="alert">{err}</p>}
              <div className="gv-pf-btns">
                <button type="button" className="gv-pay-btn gv-pay-forest" disabled={coverBusy || busy} onClick={pressCover}>
                  {coverBusy ? 'Saving' : isLast && ticks === null ? lastLabel : isLast ? 'Save' : 'Next'}
                </button>
              </div>
            </>
          )}

          {step === 'method' && (
            <>
              <p className="gv-pf-line">Pick one of the ways this conference takes payments.</p>
              <div className="gv-pf-rows" role="radiogroup" aria-label="How do you want to pay?">
                {options.map(o => {
                  const on = pickKey(o) === pickKey(chosenPick);
                  return (
                    <button key={pickKey(o)} type="button" role="radio" aria-checked={on} className="gv-pf-pick" disabled={busy}
                      onClick={() => { setErr(''); setPick(o); }}>
                      <span className="gv-pf-dot" aria-hidden>{on && <Check size={14} strokeWidth={3} />}</span>
                      <span className="gv-pf-name">
                        <b>{o.kind === 'main' ? (methods.mainName || 'Main payment method') : o.way.name}</b>
                        <small>{o.kind === 'main' ? methods.mainKind : KIND_LABEL[o.way.manual_kind]}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              {planBlock}
              {err && <p className="gv-pf-err" role="alert">{err}</p>}
              <div className="gv-pf-btns">
                <button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy || !chosenPick} onClick={finish}>{lastLabel}</button>
              </div>
            </>
          )}
        </div>
      </PurchaseShell>
    </>
  );
}
