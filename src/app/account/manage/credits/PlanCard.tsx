'use client';

// Plan and Credits: the plan (id "plan", where the old /account/manage/subscription lands). While Free: the
// Unlimited card, its price big beside the gold infinity (Peter, 29 Dec 2026). While Unlimited: when it renews
// or ends, billing, the billing portal, the cancel sheet, the "We hate to see you go" pop-up, resume and the
// renew-once path. Cancel and resume RE-READ the status.
//
// Unlimited for life (gift 20, prompt 114): while unlimited_lifetime_offer() is live the card offers
// Lifetime (first, selected) and Monthly, and a monthly or yearly member gets one line and "Get it for life".
// A lifetime member's Billing reads "Lifetime, paid once".

import { useState } from 'react';
import { Check } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { GavelIcon } from '@/components/GavelIcon';
import { LIFETIME_PLAN, useMySubscription } from '@/lib/mySubscription';
import { openUnlimitedPopup } from '@/lib/purchasePopup';
import { openBillingPortal, checkoutErrorText } from '@/lib/purchaseCheckout';
import { formatLongDate, manageErrorText, manageSubscription, notifyPlanChanged, useUnlimitedDetail, type UnlimitedDetail } from '@/lib/subscriptionManage';
import { unlimitedPricing } from '@/lib/payments';
import { formatUsd } from '@/lib/creditPricing';
import { useRunningSale } from '@/lib/storeSale';
import { useLifetimeOffer } from '@/lib/lifetimeOffer';
import { useAuth } from '@/components/AuthProvider';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import CancelUnlimitedSheet from '@/components/purchase/CancelUnlimitedSheet';
import CancelledPopup from '@/components/purchase/CancelledPopup';
import { OUTFIT } from '../../accountUi';
import { RaisedCard, DEEP_GOLD, FOREST_MID, INK, INK_SOFT } from '../../accountShell';

/** The sad Gavin for "We hate to see you go" (the one mascot file until Peter's drawing lands). */
const SAD_GAVIN_SRC = '/Otter.Tutorial.Intro.webp';

const BENEFITS = ['Every application, no credits', 'Every premium guide', 'Your applications first in line', 'Job alerts and premium roles'];

const CSS = `
.gv-plan-switch{display:inline-grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:#F0EADC}
.gv-plan-switch button{min-height:38px;padding:0 14px;border-radius:10px;border:none;cursor:pointer;background:transparent;color:${INK_SOFT};font-family:${OUTFIT};font-size:14.5px;font-weight:700;transition:background-color 150ms ease-out,color 150ms ease-out}
.gv-plan-switch button[aria-checked="true"]{background:#FFFFFF;color:${INK};box-shadow:0 1px 3px rgba(60,44,20,.26)}
.gv-plan-switch button:focus,.gv-plan-cancel:focus{outline:none}
.gv-plan-switch button:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-plan-main{display:flex;align-items:center;gap:20px;margin:16px 0 14px}
.gv-plan-price{font-size:clamp(46px,15cqi,62px);font-weight:800;line-height:1;letter-spacing:-0.045em;font-variant-numeric:tabular-nums}
.gv-plan-benefits{display:grid;grid-template-columns:1fr;gap:9px 16px;margin:0 0 20px;padding:0;list-style:none}
@container gv-pc-card (min-width:440px){.gv-plan-benefits{grid-template-columns:1fr 1fr}}
.gv-plan-facts{display:flex;flex-wrap:wrap;gap:12px 32px;margin:0 0 18px;font-family:${OUTFIT};color:${INK}}
.gv-plan-facts dt{font-size:14px;color:${INK_SOFT}}
.gv-plan-facts dd{margin:2px 0 0;font-size:17px;font-weight:700;line-height:1.3;overflow-wrap:anywhere}
.gv-plan-cancel{background:none;border:none;padding:0;cursor:pointer;font-family:${OUTFIT};font-size:15px;font-weight:700;color:#8B2020;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1.5px;min-height:44px}
.gv-plan-cancel:focus-visible{outline:2px solid #8B2020;outline-offset:2px;border-radius:4px}
@media (prefers-reduced-motion:reduce){.gv-plan-switch button{transition:none}}
`;

function Line({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: '0 0 14px', fontFamily: OUTFIT, fontSize: 16, lineHeight: 1.45, color: INK }}>{children}</p>;
}

function Head({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2" style={{ minHeight: 46 }}>
      <h2 id="gv-plan-title" className="gv-pc-h">{title}</h2>
      {children}
    </div>
  );
}

function Benefits() {
  return (
    <ul className="gv-plan-benefits">
      {BENEFITS.map((b) => (
        <li key={b} className="flex items-start gap-2" style={{ fontFamily: OUTFIT, fontSize: 15.5, fontWeight: 500, lineHeight: 1.35, color: INK }}>
          <Check size={18} strokeWidth={2.4} aria-hidden style={{ color: FOREST_MID, flexShrink: 0, marginTop: 1 }} />
          {b}
        </li>
      ))}
    </ul>
  );
}

export default function PlanCard() {
  const sub = useMySubscription();
  const { detail, loading: detailLoading } = useUnlimitedDetail();
  const { user } = useAuth();
  const [portalBusy, setPortalBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [byeOpen, setByeOpen] = useState(false);
  const [byeErr, setByeErr] = useState('');

  async function handlePortal() {
    if (portalBusy) return;
    setPortalBusy(true);
    try {
      const url = await openBillingPortal();
      window.location.assign(url);
    } catch (err) {
      notifyErr(checkoutErrorText(err));
      setPortalBusy(false);
    }
  }

  async function handleResume(fromBye = false) {
    if (resumeBusy) return;
    setResumeBusy(true);
    setByeErr('');
    try {
      await manageSubscription({ action: 'resume' });
      notifyOk('Welcome back. Unlimited renews as before.', 'purchase');
      setByeOpen(false);
      notifyPlanChanged(user?.id);
    } catch (err) {
      if (fromBye) setByeErr(manageErrorText(err, 'resume'));
      else notifyErr(manageErrorText(err, 'resume'));
    } finally {
      setResumeBusy(false);
    }
  }

  const loading = sub.loading || detailLoading;

  return (
    <RaisedCard id="plan" className="gv-pc-card" style={{ scrollMarginTop: 96 }} aria-labelledby="gv-plan-title">
      <style>{CSS}</style>
      <div aria-live="polite" className="flex flex-1 flex-col">
        {loading || !detail ? (
          <>
            <Head title="Your plan" />
            <p className="sr-only">Reading your plan</p>
            <div aria-hidden className="animate-pulse" style={{ height: 84, margin: '16px 0', borderRadius: 14, background: '#F0EADC' }} />
            <div aria-hidden className="animate-pulse mt-auto" style={{ height: 56, borderRadius: 16, background: '#F0EADC' }} />
          </>
        ) : detail.status === 'none' ? (
          <FreePlan sub={sub} detail={detail} />
        ) : (
          <UnlimitedPlan
            sub={sub}
            detail={detail}
            portalBusy={portalBusy}
            resumeBusy={resumeBusy}
            onPortal={() => { void handlePortal(); }}
            onCancel={() => setCancelOpen(true)}
            onResume={() => { void handleResume(); }}
          />
        )}
      </div>

      {cancelOpen && (
        <CancelUnlimitedSheet
          untilDate={formatLongDate(detail?.current_period_end)}
          onClose={() => setCancelOpen(false)}
          onCancelled={() => {
            setCancelOpen(false);
            setByeErr('');
            setByeOpen(true);
            notifyPlanChanged(user?.id);
          }}
        />
      )}
      {byeOpen && (
        <CancelledPopup
          untilDate={formatLongDate(detail?.current_period_end)}
          gavinSrc={SAD_GAVIN_SRC}
          busy={resumeBusy}
          err={byeErr}
          onResume={() => { void handleResume(true); }}
          onClose={() => setByeOpen(false)}
        />
      )}
    </RaisedCard>
  );
}

function FreePlan({ sub, detail }: { sub: ReturnType<typeof useMySubscription>; detail: UnlimitedDetail }) {
  const [planPick, setPlan] = useState<'lifetime' | 'yearly' | 'monthly'>('yearly');
  const prices = unlimitedPricing(null);
  const sale = useRunningSale();
  const offer = useLifetimeOffer();
  const lifeLive = offer.live && !offer.owned;
  // While the offer is live: Lifetime unless Monthly was picked; Yearly is not offered.
  const plan = lifeLive ? (planPick === 'monthly' ? 'monthly' : 'lifetime') : (planPick === 'lifetime' ? 'yearly' : planPick);
  const periods = lifeLive ? (['lifetime', 'monthly'] as const) : (['yearly', 'monthly'] as const);
  const yearGift = !!sale?.unlimited_year_gift && !lifeLive;
  const lapsedOn = detail.lapsed_plan ? formatLongDate(detail.lapsed_at) : null;
  return (
    <>
      {sub.kind === 'past_due' && (
        // The failed renewal, unchanged: the one-time year is the way back.
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4" style={{ borderRadius: 14, backgroundColor: '#FBF3D9' }}>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: INK }}>Your renewal did not go through</p>
          <CrispButton tone="gold" onClick={() => openUnlimitedPopup({ renewOnce: true })}>Renew for a year</CrispButton>
        </div>
      )}
      <Head title="Unlimited">
        <div className="gv-plan-switch" role="radiogroup" aria-label="Billing period">
          {periods.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={plan === p}
              tabIndex={plan === p ? 0 : -1}
              data-period={p}
              onClick={() => setPlan(p)}
              onKeyDown={(e) => {
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault();
                  const next = p === 'monthly' ? periods[0] : 'monthly';
                  setPlan(next);
                  e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-period="${next}"]`)?.focus();
                }
              }}
            >
              {p === 'lifetime' ? 'Lifetime' : p === 'yearly' ? 'Yearly' : 'Monthly'}
            </button>
          ))}
        </div>
      </Head>
      <div className="gv-plan-main">
        <GavelIcon name="infinity" size={112} />
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2.5" style={{ margin: 0, fontFamily: OUTFIT, color: INK }} aria-live="polite">
          <span className="gv-plan-price">
            {plan === 'lifetime' ? formatUsd(offer.priceCents) : formatUsd(Math.round((plan === 'yearly' ? prices.yearly : prices.monthly) * 100))}
          </span>
          <b style={{ fontSize: 17 }}>{plan === 'lifetime' ? 'once, for life' : plan === 'yearly' ? 'a year' : 'a month'}</b>
        </p>
      </div>
      {yearGift && plan === 'yearly' && (
        <p style={{ margin: '0 0 12px', fontFamily: OUTFIT, fontSize: 15.5, fontWeight: 700, color: DEEP_GOLD }}>Until 24 December: a second year to give away</p>
      )}
      {sub.kind !== 'past_due' && detail.lapsed_plan && (
        <Line>{lapsedOn ? `Your Unlimited plan ended on ${lapsedOn}. Come back any time.` : 'Your Unlimited plan ended. Come back any time.'}</Line>
      )}
      <Benefits />
      <CrispButton tone="forest" size={56} className="mt-auto w-full" onClick={() => openUnlimitedPopup({ plan })}>Get Unlimited</CrispButton>
    </>
  );
}

function UnlimitedPlan({ sub, detail, portalBusy, resumeBusy, onPortal, onCancel, onResume }: {
  sub: ReturnType<typeof useMySubscription>;
  detail: UnlimitedDetail;
  portalBusy: boolean;
  resumeBusy: boolean;
  onPortal: () => void;
  onCancel: () => void;
  onResume: () => void;
}) {
  const prices = unlimitedPricing(null);
  const offer = useLifetimeOffer();
  const lifetimeMember = detail.plan === LIFETIME_PLAN;
  // A monthly or yearly member while the offer is live (gift 20): one line and "Get it for life".
  const offerLife = offer.live && !offer.owned && !lifetimeMember && !detail.forever && (detail.status === 'monthly' || detail.status === 'annual');
  const date = formatLongDate(detail.current_period_end);
  const started = formatLongDate(sub.row?.created_at ?? null);
  // A plan that does not renew (paid once): "One month" / "One year" (prompt 18).
  const oneOff = !detail.renews && !detail.cancel_at_period_end;
  const billing = lifetimeMember
    ? 'Lifetime, paid once'
    : detail.status === 'trial'
    ? (detail.source === 'gift' ? 'Gift' : 'Trial')
    : detail.status === 'monthly'
      ? `${oneOff ? 'One month' : 'Monthly'}, ${formatUsd(Math.round(prices.monthly * 100))}`
      : `${oneOff ? 'One year' : 'Yearly'}, ${formatUsd(Math.round(prices.yearly * 100))}`;
  const dateTile = detail.forever
    ? { label: 'Ends on', value: 'Never' }
    : { label: detail.renews && !detail.cancel_at_period_end ? 'Renews on' : 'Ends on', value: date ?? 'Not known' };

  const portal = (size: number) => (
    <CrispButton tone="line" size={size} className={size === 56 ? 'max-sm:flex-1' : ''} onClick={onPortal} disabled={portalBusy}>{portalBusy ? 'Opening…' : 'Billing and invoices'}</CrispButton>
  );
  // The cancelled note carries the billing button itself, beside Resume.
  const resumable = !detail.forever && detail.status !== 'trial' && detail.cancel_at_period_end;

  let note: React.ReactNode = null;
  if (detail.forever) {
    note = <Line>Your Unlimited never ends. Thank you for being part of Gavelling.</Line>;
  } else if (detail.status === 'trial') {
    note = (
      <>
        <Line>
          {detail.source === 'gift'
            ? (date ? `Your gift ends on ${date}. It does not renew, so there is nothing to cancel.` : 'Your gift does not renew, so there is nothing to cancel.')
            : (date ? `Your trial ends on ${date}. It does not renew, so there is nothing to cancel.` : 'Your trial does not renew, so there is nothing to cancel.')}
        </Line>
        <div className="mb-3.5">
          <CrispButton tone="forest" onClick={() => openUnlimitedPopup()}>Get Unlimited</CrispButton>
        </div>
        {date && <Line>{`Your paid plan starts when your current Unlimited ends on ${date}`}</Line>}
      </>
    );
  } else if (detail.cancel_at_period_end) {
    note = (
      <>
        <div className="flex items-center gap-4" style={{ marginBottom: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAD_GAVIN_SRC} alt="" aria-hidden style={{ width: 84, height: 84, objectFit: 'contain', flexShrink: 0 }} />
          <div className="min-w-0" style={{ fontFamily: OUTFIT, color: INK }}>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>We hate to see you go</p>
            <p style={{ margin: '4px 0 0', fontSize: 16, lineHeight: 1.45 }}>
              {date ? `Unlimited stays on until ${date}. After that it will not renew.` : 'Unlimited stays on until the end of your period. After that it will not renew.'}
            </p>
          </div>
        </div>
        <Line>{date ? `Pick up where you left off. Your next charge is on ${date}.` : 'Pick up where you left off.'}</Line>
        <div className="mt-auto flex flex-wrap gap-2.5">
          <CrispButton tone="forest" size={56} className="flex-1" onClick={onResume} disabled={resumeBusy || !detail.can_resume}>
            {resumeBusy ? 'Resuming…' : 'Resume subscription'}
          </CrispButton>
          {detail.on_stripe && portal(56)}
        </div>
      </>
    );
  } else if (!detail.renews) {
    // A paid plan that is not a Stripe subscription: the one-time year (or a promo grant).
    note = <Line>{date ? `Paid once. Active until ${date}. Nothing renews.` : 'Paid once. Nothing renews.'}</Line>;
  }

  return (
    <>
      <Head title="You are on Unlimited" />
      <div className="gv-plan-main">
        <GavelIcon name="infinity" size={112} />
        <p className="min-w-0" style={{ margin: 0, fontFamily: OUTFIT, color: INK }}>
          <span style={{ display: 'block', fontSize: 15, color: INK_SOFT }}>{dateTile.label}</span>
          <span style={{ display: 'block', marginTop: 2, fontSize: 'clamp(24px,7.4cqi,32px)', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.03em' }}>{dateTile.value}</span>
        </p>
      </div>
      <dl className="gv-plan-facts">
        <div><dt>Billing</dt><dd>{billing}</dd></div>
        <div><dt>Started</dt><dd>{started ?? 'Not known'}</dd></div>
      </dl>
      <Benefits />
      {offerLife && (
        <>
          <Line>{`Keep Unlimited for life for ${formatUsd(offer.priceCents)}, once. Your current plan stops renewing.`}</Line>
          <div className="mb-4">
            <CrispButton tone="gold" onClick={() => openUnlimitedPopup({ plan: 'lifetime' })}>Get it for life</CrispButton>
          </div>
        </>
      )}
      {note}
      {!resumable && (detail.on_stripe || (detail.renews && detail.can_cancel && !detail.cancel_at_period_end)) && (
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1">
          {detail.on_stripe && portal(48)}
          {detail.renews && detail.can_cancel && !detail.cancel_at_period_end && (
            <button type="button" className="gv-plan-cancel" onClick={onCancel}>Cancel subscription</button>
          )}
        </div>
      )}
    </>
  );
}
