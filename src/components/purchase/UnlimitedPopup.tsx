'use client';

// ── The Unlimited pop-up ─────────────────────────────────────────────────────
//
// Its own world: forest and gold on both sides, so the switch from Credits
// is felt. LEFT: "Gavelling Unlimited" with the Infinity beside it and the
// benefit list. RIGHT: Monthly / Yearly (the caller's plan opens selected,
// Yearly by default; $30 a year is two months free), plain words that it
// renews until cancelled and can be cancelled any time, then the payment,
// exactly as in the Credits pop-up. Opened with `renewOnce` (the
// failed-renewal email's /pricing/subscription?renew=once) it offers only
// "PAY $30 ONCE", the single place `renew: false` is ever sent.
//
// Who may buy (owner, 25 Sep 2026): someone on a TRIAL or promo Unlimited may
// pay now; the line above the button says the paid plan starts when the
// current one ends. Someone on a PAID plan is told they already have it.
// renewOnce ignores both.
//
// Unlimited for life (gift 20, 20 Dec 2026 to 1 Jan 2027): while
// useLifetimeOffer().live (and not owned) the choice is Lifetime (first,
// selected) and Monthly; Yearly is not sold, both cost the same. A paid member
// with an end date sees Lifetime in place of Add a Year. renewOnce, resume,
// come back and every screen while the offer is not live are unchanged.

import { useCallback, useRef, useState } from 'react';
import { formatLongDate, manageErrorText, manageSubscription, notifyPlanChanged, useUnlimitedDetail } from '@/lib/subscriptionManage';
import Link from '@/app/conferences/IntentLink';
import { BarChart3, Bell, BookOpen, Gift, Infinity as InfinityIcon, Loader2, Archive, Rocket } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { Emoji3D } from '@/components/neu';
import { openAuth } from '@/lib/authModal';
import { unlimitedPricing } from '@/lib/payments';
import { formatUsd } from '@/lib/creditPricing';
import { closePurchasePopup, swapToCredits, type UnlimitedPopupRequest } from '@/lib/purchasePopup';
import { EMBEDDED_CHECKOUT_AVAILABLE, checkoutErrorText, startLifetimeCheckout, startUnlimitedCheckout, type UnlimitedPlan } from '@/lib/purchaseCheckout';
import { waitForLifetime, waitForUnlimited } from '@/lib/unlimitedStatus';
import { useLifetimeOffer } from '@/lib/lifetimeOffer';
import { formatPlanDate, useMySubscription } from '@/lib/mySubscription';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { notifyOk } from '@/lib/appNotify';
import { useRunningSale } from '@/lib/storeSale';
import { StripeEmbeddedForm } from './StripeEmbedded';
import { BenefitList, BrandTitle, ErrorLine, Eyebrow, GOLD, GoldButton, PurchaseShell, SwapLine, type Benefit } from './purchaseKit';

// Only what is real, as titles (owner, 25 Sep 2026): no caption under any
// of them, so the pop-up fits a 1280x800 screen. Kept in step with INCLUDED
// on /pricing/subscription and BENEFITS on /account/manage (the plan card).
const BENEFITS: Benefit[] = [
  { emoji: 'Infinity', fallback: InfinityIcon, title: 'Apply to as many conferences as you like', live: true },
  { emoji: 'Books', fallback: BookOpen, title: 'Premium MUN guides', live: true },
  { emoji: 'Rocket', fallback: Rocket, title: 'Your applications show first to organizers', live: true },
  { emoji: 'Bar chart', fallback: BarChart3, title: 'Advanced insights on Job Board roles', live: true },
  { emoji: 'Bell', fallback: Bell, title: 'Job alerts for role listings', live: true },
  { emoji: 'File cabinet', fallback: Archive, title: 'Your MUN archive', live: false },
];

// Six benefit lines (prompt 71: the premium-only roles line removed, the archive
// last with its Soon tag): a tighter list so the pop-up still fits 1280 x 800
// with no scroll and no captions (owner rule, 25 Sep 2026). Scoped to this
// pop-up; the kit is unchanged elsewhere.
// Buy mode (prompt 71): on desktop the plan choice and pay block sit centred
// in the right panel. Auto margins on the first and last child centre it and
// fall back to 0 when the panel is taller than the pop-up, so it still scrolls
// and the top is never clipped. Phones (stacked) stay top-aligned.
// Resume mode: the benefits a touch more prominent, and the one sentence-case button.
const RESUME_CSS = `
[data-testid="unlimited-popup"] .gv-buy-left{gap:16px}
[data-testid="unlimited-popup"] .gv-buy-benefits{gap:9px}
[data-testid="unlimited-popup"] .gv-buy-benefit{gap:12px}
[data-testid="unlimited-popup"] .gv-buy-benefit-disc{width:40px;height:40px;border-radius:12px}
[data-testid="unlimited-popup"] .gv-buy-benefit-disc img,[data-testid="unlimited-popup"] .gv-buy-benefit-disc svg{width:22px;height:22px}
[data-testid="unlimited-popup"] .gv-buy-benefit-text{font-size:15px!important;line-height:1.3}
.gv-buy-benefits-hl .gv-buy-benefit-disc{background:rgba(238,217,138,0.16);border-color:rgba(238,217,138,0.5)}
.gv-buy-benefits-hl .gv-buy-benefit-text{color:#FFFFFF;font-size:16px!important;font-weight:700}
.gv-buy-benefits-hl .gv-buy-benefits{gap:11px}
[data-testid="unlimited-resume"]{text-transform:none;letter-spacing:0.01em}
@media (min-width:860px){
  [data-testid="unlimited-popup"] .gv-un-center>:first-child{margin-top:auto}
  [data-testid="unlimited-popup"] .gv-un-center>:last-child{margin-bottom:auto}
}
`;

type Choice = UnlimitedPlan | 'lifetime';

export default function UnlimitedPopup({ request }: { request: UnlimitedPopupRequest }) {
  const { renewOnce = false } = request;
  const { user, loading: authLoading } = useAuth();
  const sub = useMySubscription();
  const price = unlimitedPricing(null);
  const monthlyCents = Math.round(price.monthly * 100);
  const yearlyCents = Math.round(price.yearly * 100);
  // Motion to Save (prompt 87): the first year of the yearly plan at the sale
  // price. Display only: create-subscription-checkout reads the same sale and
  // charges it; nothing about the price is sent from here. Never on renewOnce.
  const sale = useRunningSale();
  const saleFirst = sale?.unlimited_year_first_cents ?? null;
  const firstYearCents = !renewOnce && saleFirst !== null && saleFirst < yearlyCents ? saleFirst : null;
  // Motion to Gift (prompt 15): a yearly plan bought during the sale comes with a year to give.
  // Unlimited for life (gift 20): sold only while the server says the offer is live.
  const offer = useLifetimeOffer();
  const lifetimeLive = !renewOnce && offer.live && !offer.owned;
  const lifetimeCents = offer.priceCents;
  // While the offer is live the year to give is not sold either (the database ends it at the same moment).
  const yearGift = !!sale?.unlimited_year_gift && !lifetimeLive;

  const [planPick, setPlan] = useState<Choice>(request.plan ?? 'yearly');
  // While the offer is live: Lifetime unless Monthly was picked. Otherwise a 'lifetime' request falls back to yearly.
  const plan: Choice = lifetimeLive
    ? (planPick === 'monthly' ? 'monthly' : 'lifetime')
    : (planPick === 'lifetime' ? 'yearly' : planPick);
  const [stage, setStage] = useState<'choose' | 'pay'>('choose');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [checkout, setCheckout] = useState<{ clientSecret: string; plan: Choice; recurring: boolean } | null>(null);

  // Resume mode (25 Sep 2026): a plan cancelled at period end can be resumed
  // here, wherever the pop-up was opened from, with no checkout and no plan
  // picker. "Come Back to Unlimited" is the normal buy flow after a lapse.
  const { detail } = useUnlimitedDetail();
  // The plan as it was before paying: the poll waits for it to change.
  const planBeforeRef = useRef(detail?.status ?? null);
  if (detail && planBeforeRef.current === null) planBeforeRef.current = detail.status;
  // Unlimited Forever (no period end, ambassadors): the benefits and one line,
  // never a purchase, a resume or a date.
  const forever = !!detail?.forever || sub.forever;
  const resumeMode = !forever && !renewOnce && !!detail?.can_resume;
  const comeBack = !forever && !renewOnce && !!detail && detail.status === 'none' && !!detail.lapsed_plan;
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeErr, setResumeErr] = useState('');

  async function resume() {
    if (resumeBusy) return;
    setResumeBusy(true);
    setResumeErr('');
    try {
      await manageSubscription({ action: 'resume' });
      // Re-read the status, then continue exactly as a purchase would.
      notifyPlanChanged(user?.id);
      closePurchasePopup();
      notifyOk('Welcome back. Unlimited renews as before.', 'purchase');
      refreshCreditsEverywhere();
      request.onComplete?.();
    } catch (e) {
      setResumeErr(manageErrorText(e, 'resume'));
    } finally {
      setResumeBusy(false);
    }
  }

  const effectivePlan: Choice = renewOnce ? 'yearly' : plan;
  const amountCents = effectivePlan === 'monthly' ? monthlyCents : effectivePlan === 'lifetime' ? lifetimeCents : (firstYearCents ?? yearlyCents);

  async function pay(forPlan?: Choice) {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      if ((forPlan ?? effectivePlan) === 'lifetime') {
        const life = await startLifetimeCheckout(EMBEDDED_CHECKOUT_AVAILABLE);
        if (life.kind === 'hosted') {
          window.location.assign(life.url);
          return;
        }
        setCheckout({ clientSecret: life.clientSecret, plan: 'lifetime', recurring: false });
        setStage('pay');
        return;
      }
      const result = await startUnlimitedCheckout((forPlan ?? effectivePlan) as UnlimitedPlan, !renewOnce, EMBEDDED_CHECKOUT_AVAILABLE);
      if (result.kind === 'hosted') {
        window.location.assign(result.url);
        return;
      }
      setCheckout({ clientSecret: result.clientSecret, plan: result.plan, recurring: result.recurring });
      setStage('pay');
    } catch (e) {
      setErr(checkoutErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const onComplete = useCallback(() => {
    closePurchasePopup();
    if (checkout?.plan === 'lifetime') {
      notifyOk('Unlimited is yours for life', 'purchase');
      // A yearly member's status stays 'annual': wait for the plan itself.
      void waitForLifetime(user?.id);
      refreshCreditsEverywhere();
      request.onComplete?.();
      return;
    }
    notifyOk(
      yearGift && checkout?.plan !== 'monthly'
        ? 'Welcome to Gavelling Unlimited. Your year to give is waiting in Gifts and codes'
        : 'Welcome to Gavelling Unlimited.',
      'purchase',
    );
    // The webhook writes the plan a few seconds after the payment: poll until
    // it lands, then every reader (this page, the rail, the menu, guides)
    // updates at once. `before` is the plan the popup opened with.
    void waitForUnlimited(user?.id, planBeforeRef.current);
    refreshCreditsEverywhere();
    request.onComplete?.();
  }, [request, user?.id, yearGift, checkout?.plan]);

  const signedOut = !authLoading && !user;
  // While the subscription row is still on its way we show nothing to buy, so
  // someone already on a paid plan never sees a pay button flash first.
  const checkingPlan = !renewOnce && !signedOut && sub.loading;
  const alreadyOn = !renewOnce && sub.kind === 'paid';
  const onTrial = !renewOnce && sub.kind === 'trial';
  const trialLine = onTrial && sub.endsAt
    ? <p className="gv-buy-renew">Your paid plan starts when your current Unlimited ends on <strong>{formatPlanDate(sub.endsAt)}</strong></p>
    : null;

  return (
    <PurchaseShell tone="dark" label={resumeMode ? 'Resume Unlimited' : comeBack ? 'Come back to Gavelling Unlimited' : 'Get Gavelling Unlimited'} onClose={closePurchasePopup} testId="unlimited-popup">
      <style>{RESUME_CSS}</style>
      <div className="gv-buy-left">
        {resumeMode || comeBack ? (
          <div>
            <span className="gv-buy-title-icon" aria-hidden><Emoji3D name="Infinity" size={44} fallback={InfinityIcon} fallbackColor={GOLD} /></span>
            <h2 className="gv-buy-title">
              <span className="gv-buy-title-text">
                {resumeMode ? 'Resume Unlimited' : 'Come Back to Unlimited'}
              </span>
            </h2>
            {resumeMode ? (
              <p className="gv-buy-sub">
                {formatLongDate(detail?.current_period_end)
                  ? `You still have Unlimited until ${formatLongDate(detail?.current_period_end)}. Resume now and keep everything.`
                  : 'You still have Unlimited until the end of your period. Resume now and keep everything.'}
              </p>
            ) : null}
          </div>
        ) : (
          <BrandTitle
            word="Unlimited"
            tone="dark"
            icon={<Emoji3D name="Infinity" size={44} fallback={InfinityIcon} fallbackColor={GOLD} />}
          />
        )}
        <div className={resumeMode || forever ? 'gv-buy-benefits-hl' : undefined}>
          <Eyebrow>{resumeMode || forever ? 'What you keep' : 'What you get'}</Eyebrow>
          <BenefitList items={BENEFITS} tone="dark" />
        </div>
      </div>

      {/* Resume mode: the title, the line and the button sit in the middle of
          the panel, not stuck to its top (26 Sep 2026). */}
      <div
        className={`gv-buy-right${!resumeMode && !forever && !signedOut && !checkingPlan && !alreadyOn && !(stage === 'pay' && checkout) ? ' gv-un-center' : ''}`}
        style={resumeMode || forever ? { justifyContent: 'center' } : undefined}
      >
        {forever ? (
          <>
            <h3 className="gv-buy-rtitle">You have Unlimited forever</h3>
            <p className="gv-buy-note">
              Your Unlimited never ends. Thank you for being part of Gavelling.
            </p>
          </>
        ) : resumeMode ? (
          <>
            <h3 className="gv-buy-rtitle">Pick Up Where You Left Off</h3>
            <p className="gv-buy-renew">
              Your plan renews again on <strong>{formatLongDate(detail?.current_period_end) ?? 'its usual date'}</strong>, as before. Nothing to pay today.
            </p>
            {resumeErr ? <ErrorLine>{resumeErr}</ErrorLine> : null}
            <GoldButton onClick={() => { void resume(); }} busy={resumeBusy} busyText="Resuming…" testId="unlimited-resume">Resume subscription</GoldButton>
          </>
        ) : signedOut ? (
          <>
            <h3 className="gv-buy-rtitle">Log in to go Unlimited</h3>
            <p className="gv-buy-sub" style={{ margin: 0 }}>Unlimited lives on your account, so we need to know whose it is.</p>
            <GoldButton onClick={() => { closePurchasePopup(); openAuth(); }}>Log in or sign up</GoldButton>
          </>
        ) : checkingPlan ? (
          <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Checking your plan…</p>
        ) : alreadyOn && !(stage === 'pay' && checkout) ? (
          <>
            <h3 className="gv-buy-rtitle">You&apos;re already on Unlimited</h3>
            <p className="gv-buy-note">
              Every application is covered. Your plan and its renewal date are in{' '}
              <Link href="/account/manage/credits#plan" onClick={closePurchasePopup}>Manage subscription</Link>.
            </p>
            {sub.endsAt && !sub.forever && lifetimeLive ? (
              // Gift 20: a member with an end date can keep Unlimited for life in place of adding a year.
              <>
                <div className="gv-buy-plans" style={{ gridTemplateColumns: '1fr' }} role="radiogroup" aria-label="Plan">
                  <button type="button" role="radio" aria-checked className="gv-buy-plan">
                    <span className="gv-buy-plan-name">Lifetime</span>
                    <span className="gv-buy-plan-price">{formatUsd(lifetimeCents)}</span>
                    <span className="gv-buy-plan-per">once</span>
                    <span className="gv-buy-plan-note">Your current plan stops renewing. You will never be charged again.</span>
                  </button>
                </div>
                {err ? <ErrorLine>{err}</ErrorLine> : null}
                <GoldButton onClick={() => { setPlan('lifetime'); void pay('lifetime'); }} busy={busy} busyText="Preparing your payment…" testId="unlimited-lifetime">
                  {`Pay ${formatUsd(lifetimeCents)}, keep it for life`}
                </GoldButton>
                {busy && !EMBEDDED_CHECKOUT_AVAILABLE ? <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Taking you to Stripe…</p> : null}
              </>
            ) : sub.endsAt && !sub.forever && (
              // Members can add a year (prompt 21, owner Christian, 2 Dec 2026): paid now, it starts
              // when the current plan ends and renews yearly; the server refuses a monthly while active.
              <>
                {yearGift && (
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', margin: '16px 0', borderRadius: 14, border: '2px solid #E2B84E', background: 'rgba(0,0,0,0.22)' }}>
                    <Gift size={24} strokeWidth={1.5} aria-hidden style={{ color: '#F2D27A', flexShrink: 0, marginTop: 2 }} />
                    <div>
                      <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.25 }}>Buy a Year, Give a Year</p>
                      <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, opacity: 0.85 }}>
                        Add a yearly plan and you also get a second year of Unlimited to give to anyone. It waits for you in Gifts and Codes, ready to send.
                      </p>
                    </div>
                  </div>
                )}
                <div className="gv-buy-plans" role="radiogroup" aria-label="Plan">
                  <button type="button" role="radio" aria-checked className="gv-buy-plan">
                    <span className="gv-buy-plan-name">Add a Year</span>
                    <span className="gv-buy-plan-price">{formatUsd(yearlyCents)}</span>
                    <span className="gv-buy-plan-per">a year</span>
                    <span className="gv-buy-plan-note">Starts when your current plan ends on {formatPlanDate(sub.endsAt)}, then renews every year</span>
                    {yearGift && <span className="gv-buy-plan-note" style={{ color: '#F2D27A', fontWeight: 700 }}>Comes with a year to give</span>}
                  </button>
                </div>
                {err ? <ErrorLine>{err}</ErrorLine> : null}
                <GoldButton onClick={() => { setPlan('yearly'); void pay('yearly'); }} busy={busy} busyText="Preparing your payment…" testId="unlimited-add-year">
                  {yearGift ? `Pay ${formatUsd(yearlyCents)}, add a year and get one to give` : `Pay ${formatUsd(yearlyCents)}, add a year`}
                </GoldButton>
                {busy && !EMBEDDED_CHECKOUT_AVAILABLE ? <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Taking you to Stripe…</p> : null}
              </>
            )}
            <SwapLine lead="Looking for credits?" action="Top up here" onClick={() => swapToCredits('header')} />
          </>
        ) : stage === 'pay' && checkout ? (
          <>
            <h3 className="gv-buy-rtitle">Pay with Card</h3>
            <div className="gv-buy-change">
              {checkout.plan === 'lifetime' ? (
                <span><strong>Unlimited, for life</strong>, for <strong>{formatUsd(lifetimeCents)}</strong>, once.</span>
              ) : (
              <span>
                <strong>Unlimited, {checkout.plan === 'monthly' ? 'monthly' : 'yearly'}</strong> for <strong>{formatUsd(amountCents)}</strong>
                {checkout.recurring
                  ? (checkout.plan === 'monthly' ? ' a month' : firstYearCents !== null ? ' for your first year' : ' a year')
                  : ', once'}
              </span>
              )}
              <button type="button" className="gv-buy-changebtn" onClick={() => { setStage('choose'); setCheckout(null); }}>Change</button>
            </div>
            {checkout.plan === 'lifetime' ? null : trialLine}
            <div className="gv-buy-formwell">
              <div className="gv-buy-form">
                <StripeEmbeddedForm clientSecret={checkout.clientSecret} onComplete={onComplete} />
              </div>
            </div>
          </>
        ) : renewOnce ? (
          <>
            <h3 className="gv-buy-rtitle">Pay Once for a Year</h3>
            <div className="gv-buy-plans" style={{ gridTemplateColumns: '1fr' }} role="radiogroup" aria-label="Plan">
              <button type="button" role="radio" aria-checked className="gv-buy-plan">
                <span className="gv-buy-plan-name">One year</span>
                <span className="gv-buy-plan-price">{formatUsd(yearlyCents)}</span>
                <span className="gv-buy-plan-per">for a year of Unlimited</span>
                <span className="gv-buy-plan-note">Nothing automatic. It ends after the year unless you come back</span>
              </button>
            </div>
            <p className="gv-buy-renew">Your renewal did not go through, so this is a single payment: <strong>{formatUsd(yearlyCents)}, once</strong>, for the next twelve months.</p>
            {err ? <ErrorLine>{err}</ErrorLine> : null}
            <GoldButton onClick={() => { void pay(); }} busy={busy} busyText="Preparing your payment…" testId="unlimited-pay">Pay {formatUsd(yearlyCents)} once</GoldButton>
            {busy && !EMBEDDED_CHECKOUT_AVAILABLE ? <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Taking you to Stripe…</p> : null}
          </>
        ) : (
          <>
            {yearGift && (
              // Motion to Gift (prompt 19): the pop-up sells the sale itself.
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '14px 16px', marginBottom: 16, borderRadius: 14, border: '2px solid #E2B84E', background: 'rgba(0,0,0,0.22)' }}>
                <Gift size={24} strokeWidth={1.5} aria-hidden style={{ color: '#F2D27A', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p style={{ margin: 0, fontSize: 18, fontWeight: 800, lineHeight: 1.25 }}>Buy a Year, Give a Year</p>
                  <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.5, opacity: 0.85 }}>
                    Buy the yearly plan and you also get a second year of Unlimited to give to anyone. It waits for you in Gifts and Codes, ready to send.
                  </p>
                </div>
              </div>
            )}
            <h3 className="gv-buy-rtitle">Choose How You Pay</h3>
            <div className="gv-buy-plans" role="radiogroup" aria-label="Plan">
              {lifetimeLive ? (
                // Gift 20: Lifetime first; Yearly is not offered while it is on sale (both cost the same).
                <button type="button" role="radio" aria-checked={plan === 'lifetime'} className="gv-buy-plan" onClick={() => { setPlan('lifetime'); setErr(''); }}>
                  <span className="gv-buy-plan-name">Lifetime</span>
                  <span className="gv-buy-plan-price">{formatUsd(lifetimeCents)}</span>
                  <span className="gv-buy-plan-per">once</span>
                  <span className="gv-buy-plan-note">Pay once and keep it for life</span>
                </button>
              ) : (
              <button type="button" role="radio" aria-checked={plan === 'yearly'} className="gv-buy-plan" onClick={() => { setPlan('yearly'); setErr(''); }}>
                <span className="gv-buy-plan-badge">2 months free</span>
                <span className="gv-buy-plan-name">Yearly</span>
                {firstYearCents !== null ? (
                  <>
                    <span className="gv-buy-plan-price">
                      {formatUsd(firstYearCents)}{' '}
                      <s style={{ fontSize: '0.55em', fontWeight: 600, opacity: 0.6 }} aria-label={`normally ${formatUsd(yearlyCents)}`}>{formatUsd(yearlyCents)}</s>
                    </span>
                    <span className="gv-buy-plan-per">your first year</span>
                    <span className="gv-buy-plan-note">First year, then {formatUsd(yearlyCents)} a year</span>
                  </>
                ) : (
                  <>
                    <span className="gv-buy-plan-price">{formatUsd(yearlyCents)}</span>
                    <span className="gv-buy-plan-per">a year</span>
                    <span className="gv-buy-plan-note">{formatUsd(Math.round(yearlyCents / 12))} a month, paid once a year</span>
                  </>
                )}
                {yearGift && <span className="gv-buy-plan-note" style={{ color: '#F2D27A', fontWeight: 700 }}>Comes with a year to give</span>}
              </button>
              )}
              <button type="button" role="radio" aria-checked={plan === 'monthly'} className="gv-buy-plan" onClick={() => { setPlan('monthly'); setErr(''); }}>
                <span className="gv-buy-plan-name">Monthly</span>
                <span className="gv-buy-plan-price">{formatUsd(monthlyCents)}</span>
                <span className="gv-buy-plan-per">a month</span>
                <span className="gv-buy-plan-note">Stop whenever you like</span>
              </button>
            </div>
            <p className="gv-buy-renew">
              {plan === 'lifetime'
                ? <>One payment. It never renews and you will never be charged again.</>
                : plan === 'yearly' && firstYearCents !== null
                ? <>Renews every year at {formatUsd(yearlyCents)} until you cancel. <strong>Cancel any time</strong> and keep Unlimited until the end of the period you paid for.</>
                : <>Renews {plan === 'yearly' ? 'every year' : 'every month'} until you cancel. <strong>Cancel any time</strong> and keep Unlimited until the end of the period you paid for.</>}
            </p>
            {plan === 'lifetime' ? null : trialLine}
            {err ? <ErrorLine>{err}</ErrorLine> : null}
            <GoldButton onClick={() => { void pay(); }} busy={busy} busyText="Preparing your payment…" testId="unlimited-pay">
              {plan === 'lifetime'
                ? `Pay ${formatUsd(lifetimeCents)} once`
                : plan === 'yearly'
                ? (firstYearCents !== null ? `Pay ${formatUsd(firstYearCents)} for your first year` : yearGift ? `Pay ${formatUsd(yearlyCents)}, get a year to give` : `Pay ${formatUsd(yearlyCents)} a year`)
                : `Pay ${formatUsd(monthlyCents)} a month`}
            </GoldButton>
            {busy && !EMBEDDED_CHECKOUT_AVAILABLE ? <p className="gv-buy-wait"><Loader2 size={15} className="animate-spin" aria-hidden /> Taking you to Stripe…</p> : null}
            <SwapLine lead="Looking for credits?" action="Top up here" onClick={() => swapToCredits('header')} />
          </>
        )}
      </div>
    </PurchaseShell>
  );
}
