'use client';

// ── The Credits pop-up ───────────────────────────────────────────────────────
//
// LEFT, cream: "Gavelling Credits", what they are for (the uses that fit the
// context), and at the foot "Your credits": the balance now and the balance
// after this purchase, two big numbers with an arrow between them, following
// the selection live. There is ONE balance in every context, the signed-in
// person's own.
//
// RIGHT, forest: a short title, at most five bundles plus "Another amount",
// the total with the saving (and, on a custom amount, the nudge to the next
// tier when it is cheaper), then the gold PAY button. Pressing it asks the
// edge function for an embedded Checkout session (priced server-side) and
// Stripe's own white card form takes the bundle grid's place in an inset well,
// with a "Change" link back. With no publishable key the button sends the
// person to Stripe's hosted page instead, and the site's return handler
// finishes the job when they land back.
//
// Owner's rules: no "USD 1 a credit" and no "never expires" anywhere here.

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Loader2, Minus, Plus, Sparkles, Store, Ticket } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { useCredits, pollCreditsUntilChanged, refreshCreditsEverywhere } from '@/hooks/useCredits';
import {
  CREDIT_BUNDLES, DEFAULT_BUNDLE, clampQty, discountPctFor, formatUsd, listCentsFor, nextTierNudge, priceCentsFor, useCreditPriceTable,
  type CreditsContext,
} from '@/lib/creditPricing';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { closePurchasePopup, swapToUnlimited, type CreditsPopupRequest } from '@/lib/purchasePopup';
import { EMBEDDED_CHECKOUT_AVAILABLE, checkoutErrorText, startCreditsCheckout } from '@/lib/purchaseCheckout';
import { notifyOk } from '@/lib/appNotify';
import { useRunningSale } from '@/lib/storeSale';
import { StripeEmbeddedForm } from './StripeEmbedded';
import { discountedCents, doorSixTeaserLive, useCreditDiscount } from '@/lib/creditDiscount';
import { openAdventCalendar } from '@/lib/advent';
import { DiscountTag } from '@/components/store/DiscountTag';
import { BenefitList, BrandTitle, ErrorLine, Eyebrow, FOREST, GoldButton, INK, PurchaseShell, SwapLine, type Benefit } from './purchaseKit';

// What they're for (26 Sep 2026): the same three rows in every context, all live.
const USES: Benefit[] = [
  { emoji: 'Ticket', fallback: Ticket, title: 'Applying to conferences', note: 'One credit per conference, however many times you edit.', live: true },
  { emoji: 'Shopping bags', fallback: Store, title: 'Conference Store', note: 'Spotlights, bulk emails and delegate sponsorship for your conference.', live: true },
  { emoji: 'Books', fallback: BookOpen, title: 'MUN guides', note: 'Unlock any premium guide, yours forever, for 1 credit.', live: true },
];

const RIGHT_TITLE: Record<CreditsContext, string> = {
  header: 'Pick a bundle',
  pricing: 'Pick a bundle',
  manage: 'Top up your credits',
  apply: 'Add credits and submit',
  pay: 'Credits for your delegation',
  organizer: 'Credits for your imports',
};

const plural = (n: number) => (n === 1 ? 'credit' : 'credits');

export default function CreditsPopup({ request }: { request: CreditsPopupRequest }) {
  const { context, conferenceName, preselect, purpose, delegationName, destination } = request;
  const [dest, setDest] = useState<'conference' | 'account'>(destination?.initial ?? 'account');
  // The move into the conference runs once per purchase, however often the
  // completion fires.
  const movedRef = useRef(false);
  const forImport = purpose === 'import';
  const { user, loading: authLoading } = useAuth();
  const { table, error: tableError, retry } = useCreditPriceTable();
  const { balance } = useCredits();
  const balanceRef = useRef<number | null>(null);
  balanceRef.current = balance;

  const bundles = CREDIT_BUNDLES[context];
  const initial = preselect ?? DEFAULT_BUNDLE[context];
  const [qty, setQty] = useState<number>(initial);
  const [custom, setCustom] = useState<boolean>(!bundles.includes(initial));
  const [typed, setTyped] = useState<string>(String(initial));

  const [stage, setStage] = useState<'choose' | 'pay'>('choose');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [checkout, setCheckout] = useState<{ clientSecret: string; quantity: number; amountCents: number } | null>(null);

  // The Christmas discount (advent gift 6): the person's own %, read once per session; the checkout
  // charges it on the server, the client only shows it.
  const { pct: xmasPct, known: xmasKnown } = useCreditDiscount();
  const normal = table ? priceCentsFor(qty, table) : null;
  const price = normal !== null ? discountedCents(normal, xmasPct) : null;
  const xmasOff = normal !== null && price !== null ? normal - price : 0;
  const list = table ? listCentsFor(qty, table) : null;
  const pct = table ? discountPctFor(qty, table) : 0;
  // The bundle saving only (list minus the normal price); the Christmas discount has its own line.
  const saving = normal !== null && list !== null ? list - normal : 0;
  // Only on the "Another amount" path, and only from the table.
  const nudge = custom && table ? nextTierNudge(qty, table) : null;

  const uses = USES;
  // Motion to Save (prompt 87): buy one, get one free. The price never changes;
  // the database adds the free credits after the purchase. Display only.
  const bogo = !!useRunningSale()?.credits_bogo;

  function pick(n: number) {
    setCustom(false);
    setQty(n);
    setErr('');
  }
  function pickCustom() {
    setCustom(true);
    setTyped(String(qty));
  }
  function commitTyped(raw: string) {
    setTyped(raw);
    const n = clampQty(parseInt(raw, 10), table);
    if (raw.trim() !== '') setQty(n);
  }
  function step(delta: number) {
    const n = clampQty(qty + delta, table);
    setQty(n);
    setTyped(String(n));
  }
  /** The nudge: jump to the tier's quantity, staying in custom mode. */
  function takeNudge(n: number) {
    setQty(n);
    setTyped(String(n));
    setErr('');
  }

  async function pay() {
    if (busy || !table) return;
    setBusy(true);
    setErr('');
    try {
      const result = await startCreditsCheckout(qty, EMBEDDED_CHECKOUT_AVAILABLE);
      if (result.kind === 'hosted') {
        window.location.assign(result.url);
        return; // stay busy while the page leaves
      }
      setCheckout({ clientSecret: result.clientSecret, quantity: result.quantity, amountCents: result.amountCents });
      setStage('pay');
    } catch (e) {
      setErr(checkoutErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const onComplete = useCallback(() => {
    const q = checkout?.quantity ?? qty;
    const prev = balanceRef.current;
    const free = bogo;
    closePurchasePopup();
    notifyOk(`Payment received. Adding ${q} ${plural(q)} to your account.`, 'purchase');
    void pollCreditsUntilChanged(prev).then(async (now) => {
      if (destination && dest === 'conference' && !movedRef.current) {
        movedRef.current = true;
        const client = await getFreshAuthedClient();
        const moved = client
          ? await client.rpc('store_transfer_in', { p_conf: destination.conferenceId, p_qty: q })
          : null;
        const answer = (moved?.data ?? null) as { ok?: boolean; message?: string } | null;
        if (moved && !moved.error && answer?.ok === true) {
          notifyOk(`${q} ${plural(q)} added to this conference.`, 'purchase');
        } else {
          notifyOk(`${q} ${plural(q)} are in your account. Move them into the conference with Transfer.`, 'purchase');
        }
        refreshCreditsEverywhere();
      } else if (free) {
        notifyOk(`${q * 2} credits added. ${q} of them are free and never expire.`, 'purchase');
      } else if (now !== null) {
        notifyOk(`${q} ${plural(q)} added. You now have ${now}.`, 'purchase');
      }
      request.onComplete?.();
    });
  }, [checkout, qty, request, destination, dest, bogo]);

  // The table can only fail on a network hiccup; try once more by itself.
  useEffect(() => {
    if (!tableError) return;
    const t = setTimeout(retry, 2500);
    return () => clearTimeout(t);
  }, [tableError, retry]);

  const signedOut = !authLoading && !user;
  const label = forImport
    ? (delegationName ? `Buy credits to import delegates into ${delegationName}` : 'Buy credits to import your delegates')
    : context === 'apply' && conferenceName ? `Buy credits for ${conferenceName}` : 'Buy Gavelling credits';

  return (
    <PurchaseShell tone="light" label={label} onClose={closePurchasePopup} testId="credits-popup">
      <div className="gv-buy-left">
        <BrandTitle
          word="Credits"
          tone="light"
          sub={request.line ? <>{request.line}</> : forImport || purpose === 'store'
            ? <>It seems you don&apos;t have enough credits for this</>
            : context === 'apply' && conferenceName
            ? <>For your application to <strong style={{ fontWeight: 600, color: INK }}>{conferenceName}</strong></>
            : undefined}
        />
        {bogo ? (
          <span
            data-testid="credits-sale-chip"
            style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', padding: '7px 12px', borderRadius: 999, background: '#0E0F0D', color: '#F6F2E8', fontSize: 11.5, fontWeight: 800, letterSpacing: '0.12em', marginTop: -6 }}
          >
            MOTION TO SAVE · BUY ONE, GET ONE FREE
          </span>
        ) : null}
        <div>
          <Eyebrow>What they&apos;re for</Eyebrow>
          <BenefitList items={uses} tone="light" />
        </div>
        <div className="gv-buy-balance">
          <Eyebrow>Your credits</Eyebrow>
          <div className="gv-buy-balance-row" aria-live="polite">
            <div className="gv-buy-balance-cell">
              <span className="gv-buy-balance-big">{balance === null ? '…' : balance}</span>
              <span className="gv-buy-balance-cap">now</span>
            </div>
            <ArrowRight size={24} strokeWidth={2.4} className="gv-buy-balance-arrow" style={{ color: FOREST }} aria-hidden />
            <div className="gv-buy-balance-cell">
              <span className="gv-buy-balance-big gv-buy-after">{balance === null ? '…' : balance + qty * (bogo ? 2 : 1)}</span>
              <span className="gv-buy-balance-cap">after this purchase</span>
            </div>
          </div>
        </div>
      </div>

      <div className="gv-buy-right gv-buy-dark">
        {signedOut ? (
          <>
            <h3 className="gv-buy-rtitle">Log in to buy credits</h3>
            <p className="gv-buy-sub" style={{ margin: 0 }}>Credits live on your account, so we need to know whose they are.</p>
            <GoldButton onClick={() => { closePurchasePopup(); openAuth(); }}>Log in or sign up</GoldButton>
          </>
        ) : stage === 'pay' && checkout ? (
          <>
            <h3 className="gv-buy-rtitle">Pay with Card</h3>
            <div className="gv-buy-change">
              <span><strong>{checkout.quantity} {plural(checkout.quantity)}{bogo ? ` + ${checkout.quantity} free` : ''}</strong> for <strong>{formatUsd(checkout.amountCents)}</strong></span>
              <button type="button" className="gv-buy-changebtn" onClick={() => { setStage('choose'); setCheckout(null); }}>Change</button>
            </div>
            <div className="gv-buy-formwell">
              <div className="gv-buy-form">
                <StripeEmbeddedForm clientSecret={checkout.clientSecret} onComplete={onComplete} />
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingRight: 48 }}>
              <h3 className="gv-buy-rtitle">{context === 'organizer' && purpose === 'store' ? 'Credits for your conference' : RIGHT_TITLE[context]}</h3>
              {xmasPct ? (
                <DiscountTag pct={xmasPct} size="sm" tilt={-3}>{xmasPct}% off until New Year&apos;s Eve</DiscountTag>
              ) : xmasKnown && doorSixTeaserLive() ? (
                <button
                  type="button"
                  onClick={() => {
                    closePurchasePopup();
                    if (signedOut) openAuth({ step: 'signup', title: 'Sign Up to Scratch Your Card' });
                    else openAdventCalendar();
                  }}
                  style={{ border: 0, padding: 0, background: 'none', cursor: 'pointer' }}
                  className="focus:outline-none"
                >
                  <DiscountTag pct={null} size="sm" tilt={-3}>Win up to 80% off: open gift 6</DiscountTag>
                </button>
              ) : null}
            </div>

            {destination && (
              <div className="gv-buy-plans" role="radiogroup" aria-label="Where the credits go" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <button type="button" role="radio" aria-checked={dest === 'conference'} className="gv-buy-plan" style={{ minHeight: 0, padding: '12px 14px' }} onClick={() => setDest('conference')}>
                  <span className="gv-buy-plan-name">Add to this conference</span>
                  <span className="gv-buy-plan-per">Conference credits, still yours to move back</span>
                </button>
                <button type="button" role="radio" aria-checked={dest === 'account'} className="gv-buy-plan" style={{ minHeight: 0, padding: '12px 14px' }} onClick={() => setDest('account')}>
                  <span className="gv-buy-plan-name">Add to my account</span>
                  <span className="gv-buy-plan-per">Your own credits</span>
                </button>
              </div>
            )}

            <div className="gv-buy-grid" role="radiogroup" aria-label="How many credits">
              {bundles.map((n) => {
                const on = !custom && qty === n;
                const p = table ? discountPctFor(n, table) : 0;
                return (
                  <button key={n} type="button" role="radio" aria-checked={on} className="gv-buy-chip" onClick={() => pick(n)}>
                    {p > 0 && <span className="gv-buy-save">Save {p}%</span>}
                    <span className="gv-buy-chip-qty">{n}</span>
                    <span className="gv-buy-chip-unit">{bogo ? `+ ${n} free` : plural(n)}</span>
                    <span className="gv-buy-chip-price">
                      {table ? formatUsd(discountedCents(priceCentsFor(n, table), xmasPct)) : '…'}
                      {table && xmasPct ? <span style={{ marginLeft: 4, textDecoration: 'line-through', opacity: 0.6, fontWeight: 600 }}>{formatUsd(priceCentsFor(n, table))}</span> : null}
                    </span>
                  </button>
                );
              })}
              <button type="button" role="radio" aria-checked={custom} className="gv-buy-chip" onClick={pickCustom}>
                <span className="gv-buy-chip-qty" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>Another amount</span>
                <span className="gv-buy-chip-unit">up to {table?.maxQty ?? 500}</span>
                {xmasPct ? <span className="gv-buy-chip-unit">{xmasPct}% off too</span> : null}
                <span className="gv-buy-chip-price">{custom && table ? formatUsd(discountedCents(priceCentsFor(qty, table), xmasPct)) : ' '}</span>
              </button>
            </div>

            {custom ? (
              <div className="gv-buy-stepper" style={{ justifyContent: 'center' }}>
                <button type="button" className="gv-buy-step" aria-label="Fewer credits" onClick={() => step(-1)} disabled={qty <= 1}><Minus size={15} strokeWidth={2.4} /></button>
                <input
                  className="gv-buy-stepin"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={table?.maxQty ?? 500}
                  value={typed}
                  aria-label="Number of credits"
                  onChange={(e) => commitTyped(e.target.value)}
                  onBlur={() => setTyped(String(qty))}
                />
                <button type="button" className="gv-buy-step" aria-label="More credits" onClick={() => step(1)} disabled={!!table && qty >= table.maxQty}><Plus size={15} strokeWidth={2.4} /></button>
              </div>
            ) : null}

            <div className="gv-buy-total" aria-live="polite">
              <div>
                <div className="gv-buy-total-label">{qty} {plural(qty)}{bogo ? ` + ${qty} free` : ''}</div>
                {saving > 0 && <div className="gv-buy-total-saving">Save {formatUsd(saving)} ({pct}% off)</div>}
                {xmasPct && xmasOff > 0 ? <div style={{ color: '#FF9C95', fontWeight: 800 }}>Your {xmasPct}% off: −{formatUsd(xmasOff)}</div> : null}
              </div>
              <div style={{ textAlign: 'right' }}>
                {xmasPct && normal !== null && xmasOff > 0 ? <div style={{ fontSize: 15, textDecoration: 'line-through', opacity: 0.6, fontWeight: 600 }}>{formatUsd(normal)}</div> : null}
                <div className="gv-buy-total-amount">{price === null ? '…' : formatUsd(price)}</div>
              </div>
            </div>

            {nudge ? (
              <button type="button" className="gv-buy-nudge" onClick={() => takeNudge(nudge.qty)} data-testid="credits-nudge">
                <Sparkles size={15} strokeWidth={2.2} aria-hidden />
                <span>
                  <b>{nudge.extra}</b> more {plural(nudge.extra)} {nudge.extra === 1 ? 'saves' : 'save'} you <b>{formatUsd(nudge.saves)}</b>
                </span>
              </button>
            ) : null}

            {tableError && !table ? (
              <ErrorLine>We could not load prices just now. Trying again…</ErrorLine>
            ) : null}
            {err ? <ErrorLine>{err}</ErrorLine> : null}

            <GoldButton onClick={pay} busy={busy} busyText="Preparing your payment…" disabled={!table || price === null} testId="credits-pay">
              {price === null ? 'Loading prices…' : `Pay ${formatUsd(price)}`}
            </GoldButton>
            {busy && !EMBEDDED_CHECKOUT_AVAILABLE ? (
              <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Taking you to Stripe…</p>
            ) : null}
            <SwapLine lead={xmasPct ? `Your ${xmasPct}% is on every credit purchase until New Year’s Eve. Need more Gavelling?` : 'Need more Gavelling?'} action="Go Unlimited" onClick={swapToUnlimited} />
          </>
        )}
      </div>
    </PurchaseShell>
  );
}
