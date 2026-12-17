'use client';

// Plan and Credits: Your Plan (prompt 16, 2 Dec 2026; id "plan", where the old
// /account/manage/subscription now lands). While Free: "Your plan is Free", what
// Free gives, and the green Unlimited panel (an owner exception to the
// no-forest-card rule, for this panel only: Christian, 2 Dec 2026). While
// Unlimited: everything the old subscription page did, unchanged in behaviour
// (useMySubscription, useUnlimitedDetail, the billing portal, the cancel sheet,
// the "We hate to see you go" pop-up, resume, the renew-once path), drawn as
// three small tiles and the benefits. Cancel and resume RE-READ the status.
//
// Unlimited for life (gift 20, prompt 114): while unlimited_lifetime_offer() is live the green panel offers
// Lifetime (first, selected) and Monthly, and a monthly or yearly member gets one line and "Get it for life"
// under the tiles. A lifetime member's Billing tile reads "Lifetime, paid once".

import { useState } from 'react';
import { Check, Infinity as InfinityIcon } from 'lucide-react';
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
import { Emoji3D } from '@/components/neu';
import CancelUnlimitedSheet from '@/components/purchase/CancelUnlimitedSheet';
import CancelledPopup from '@/components/purchase/CancelledPopup';
import { OUTFIT, T, W } from '../../accountUi';
import { CardHead, RaisedCard, FOREST, FOREST_MID, INK, INK_SOFT, IVORY, RAISED } from '../../accountShell';

/** The sad Gavin for "We hate to see you go" (the one mascot file until Peter's drawing lands). */
const SAD_GAVIN_SRC = '/Otter.Tutorial.Intro.webp';

const BENEFITS = ['Every application, no credits', 'Every premium guide', 'Your applications first in line', 'Job alerts and premium roles'];

const FREE_LIST: { title: string; line?: string }[] = [
  { title: 'Apply to any conference', line: '1 credit per application, back if you are turned down' },
  { title: 'Run a committee session', line: 'Free forever, no account needed' },
  { title: 'Your MUN CV and Games' },
  { title: 'The Job Board', line: 'Apply for chair and staff roles' },
  { title: 'Free guides' },
];

const CSS = `
.gv-plan{container-type:inline-size}
.gv-plan-split{display:grid;grid-template-columns:1fr;gap:24px;margin-top:20px}
@container (min-width:600px){.gv-plan-split{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:28px}}
.gv-plan-tiles{display:grid;grid-template-columns:1fr;gap:10px;margin-top:20px}
@container (min-width:460px){.gv-plan-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
.gv-unl{border-radius:20px;padding:24px;color:#FFFFFF;background:linear-gradient(160deg,#24503A 0%,#132A1C 100%);box-shadow:${RAISED}}
.gv-unl-switch{display:inline-grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:999px;background:rgba(255,255,255,0.12);margin-top:20px}
.gv-unl-switch button{min-height:40px;padding:0 16px;border-radius:999px;border:none;cursor:pointer;background:transparent;color:#FFFFFF;font-family:${OUTFIT};font-size:14px;font-weight:700;transition:background-color 150ms ease-out,color 150ms ease-out}
.gv-unl-switch button[aria-checked="true"]{background:#FFFFFF;color:${FOREST}}
.gv-unl-switch button:focus{outline:none}
.gv-unl-switch button:focus-visible{outline:2px solid #EED98A;outline-offset:2px}
.gv-unl-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 22px;border-radius:10px;border:none;cursor:pointer;background:#FFFFFF;color:${FOREST};font-family:${OUTFIT};font-size:${T.body + 1}px;font-weight:700;white-space:nowrap;box-shadow:0 8px 18px -8px rgba(0,0,0,0.45);transition:filter 150ms ease-out,transform 150ms ease-out}
.gv-unl-btn:hover{filter:brightness(0.96)}
.gv-unl-btn:active{transform:scale(0.98)}
.gv-unl-btn:focus{outline:none}
.gv-unl-btn:focus-visible{outline:2px solid #EED98A;outline-offset:3px}
.gv-plan-cancel{background:none;border:none;padding:0;cursor:pointer;font-family:${OUTFIT};font-size:${T.body}px;font-weight:800;color:#8B2020;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px;min-height:44px}
.gv-plan-cancel:focus{outline:none}
.gv-plan-cancel:focus-visible{outline:2px solid #8B2020;outline-offset:2px;border-radius:4px}
.gv-plan-bye{display:inline-flex;align-items:center;gap:10px;margin-top:14px;padding:6px 14px 6px 6px;border-radius:999px;background:${IVORY};box-shadow:inset 0 0 0 1px rgba(27,56,40,0.12);font-family:${OUTFIT};font-size:13px;font-weight:700;color:${INK}}
.gv-plan-bye img{width:36px;height:36px;object-fit:contain;display:block}
.gv-plan-resume{margin-top:16px;padding:18px 20px;border-radius:18px;background:${IVORY};box-shadow:inset 0 0 0 1px rgba(27,56,40,0.12)}
@media (prefers-reduced-motion:reduce){.gv-unl-switch button,.gv-unl-btn{transition:none}}
`;

function Line({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: '10px 0 0', fontFamily: OUTFIT, fontSize: T.body, lineHeight: 1.5, color: INK_SOFT, maxWidth: '52ch' }}>{children}</p>;
}

function PlanWord({ word, mark }: { word: string; mark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {mark && <Emoji3D name="Infinity" size={40} fallback={InfinityIcon} fallbackColor={FOREST} />}
      <p style={{ margin: 0, fontFamily: OUTFIT, color: INK }}>
        <span style={{ display: 'block', fontSize: T.body, color: INK_SOFT }}>Your plan is</span>
        <span style={{ display: 'block', fontSize: 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.02em' }}>{word}</span>
      </p>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] px-4 py-3" style={{ background: IVORY, boxShadow: 'inset 0 0 0 1px rgba(27,56,40,0.10)' }}>
      <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.caption, fontWeight: W.section, color: INK_SOFT }}>{label}</p>
      <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: T.body + 1, fontWeight: 800, color: INK, overflowWrap: 'anywhere' }}>{value}</p>
    </div>
  );
}

function Benefits({ onGreen = false }: { onGreen?: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5" style={{ margin: '18px 0 0', padding: 0, listStyle: 'none' }}>
      {BENEFITS.map((b) => (
        <li key={b} className="flex items-center gap-2.5" style={{ fontFamily: OUTFIT, fontSize: T.body, fontWeight: 600, lineHeight: 1.4, color: onGreen ? '#FFFFFF' : INK }}>
          <Check size={18} strokeWidth={1.6} aria-hidden style={{ color: onGreen ? '#FFFFFF' : FOREST_MID, flexShrink: 0 }} />
          {b}
        </li>
      ))}
    </ul>
  );
}

/** The green Unlimited panel shown beside the Free plan. */
function UnlimitedPanel() {
  const [planPick, setPlan] = useState<'lifetime' | 'yearly' | 'monthly'>('yearly');
  const prices = unlimitedPricing(null);
  const sale = useRunningSale();
  const offer = useLifetimeOffer();
  const lifeLive = offer.live && !offer.owned;
  // While the offer is live: Lifetime unless Monthly was picked; Yearly is not offered.
  const plan = lifeLive ? (planPick === 'monthly' ? 'monthly' : 'lifetime') : (planPick === 'lifetime' ? 'yearly' : planPick);
  const periods = lifeLive ? (['lifetime', 'monthly'] as const) : (['yearly', 'monthly'] as const);
  const yearGift = !!sale?.unlimited_year_gift && !lifeLive;
  return (
    <div className="gv-unl">
      <Emoji3D name="Infinity" size={40} fallback={InfinityIcon} fallbackColor="#FFFFFF" />
      <p style={{ margin: '10px 0 0', fontFamily: OUTFIT, fontSize: 24, fontWeight: 800, color: '#FFFFFF' }}>Unlimited</p>
      <p style={{ margin: '6px 0 0', fontFamily: OUTFIT, fontSize: T.body, lineHeight: 1.5, color: '#DCE7DF' }}>Everything in Free, and you never spend a credit to apply</p>
      <Benefits onGreen />
      <div className="gv-unl-switch" role="radiogroup" aria-label="Billing period">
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
      <p className="flex items-baseline gap-2" style={{ margin: '16px 0 0', fontFamily: OUTFIT, color: '#FFFFFF' }} aria-live="polite">
        <span style={{ fontSize: 40, fontWeight: 800, lineHeight: 1, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
          {plan === 'lifetime' ? formatUsd(offer.priceCents) : formatUsd(Math.round((plan === 'yearly' ? prices.yearly : prices.monthly) * 100))}
        </span>
        <span style={{ fontSize: T.body + 1, fontWeight: 600, color: '#DCE7DF' }}>{plan === 'lifetime' ? 'once, for life' : plan === 'yearly' ? 'a year' : 'a month'}</span>
      </p>
      {yearGift && plan === 'yearly' && (
        <p style={{ margin: '8px 0 0', fontFamily: OUTFIT, fontSize: T.body, fontWeight: 700, color: '#EED98A' }}>Until 24 December: a second year to give away</p>
      )}
      <div style={{ marginTop: 18 }}>
        <button type="button" className="gv-unl-btn" onClick={() => openUnlimitedPopup({ plan })}>Get Unlimited</button>
      </div>
    </div>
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
    <RaisedCard id="plan" className="gv-plan" style={{ scrollMarginTop: 96 }} aria-labelledby="gv-plan-title">
      <style>{CSS}</style>
      <CardHead title={<span id="gv-plan-title">Your Plan</span>} />
      <div aria-live="polite">
        {loading || !detail ? (
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>Reading your plan</p>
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
  const lapsedOn = detail.lapsed_plan ? formatLongDate(detail.lapsed_at) : null;
  return (
    <>
      <PlanWord word="Free" />
      {sub.kind === 'past_due' && (
        // The failed renewal, unchanged: the one-time year is the way back.
        <div className="mt-4 rounded-2xl p-5" style={{ backgroundColor: '#EED98A' }}>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.section, fontWeight: W.section, lineHeight: 1.25, color: INK }}>
            Your renewal did not go through
          </p>
          <div className="mt-4">
            <button type="button" className="gv-acct-btn" onClick={() => openUnlimitedPopup({ renewOnce: true })}>Renew for a year</button>
          </div>
        </div>
      )}
      {sub.kind !== 'past_due' && detail.lapsed_plan && (
        <Line>{lapsedOn ? `Your Unlimited plan ended on ${lapsedOn}. Come back any time.` : 'Your Unlimited plan ended. Come back any time.'}</Line>
      )}
      <div className="gv-plan-split">
        <div>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body + 1, fontWeight: 800, color: INK }}>What Free gives you</p>
          <ul className="flex flex-col gap-3.5" style={{ margin: '14px 0 0', padding: 0, listStyle: 'none' }}>
            {FREE_LIST.map((f) => (
              <li key={f.title} className="flex items-start gap-2.5" style={{ fontFamily: OUTFIT }}>
                <Check size={18} strokeWidth={1.6} aria-hidden style={{ color: FOREST_MID, flexShrink: 0, marginTop: 2 }} />
                <span>
                  <span style={{ display: 'block', fontSize: T.body, fontWeight: 700, color: INK, lineHeight: 1.4 }}>{f.title}</span>
                  {f.line && <span style={{ display: 'block', fontSize: T.caption + 1, color: INK_SOFT, lineHeight: 1.4 }}>{f.line}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <UnlimitedPanel />
      </div>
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
        <div className="mt-4">
          <button type="button" className="gv-acct-btn" onClick={() => openUnlimitedPopup()}>Get Unlimited</button>
        </div>
        {date && <Line>{`Your paid plan starts when your current Unlimited ends on ${date}`}</Line>}
      </>
    );
  } else if (detail.cancel_at_period_end) {
    note = (
      <>
        <span className="gv-plan-bye">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SAD_GAVIN_SRC} alt="" aria-hidden />
          We hate to see you go
        </span>
        <Line>{date ? `Unlimited stays on until ${date}. After that it will not renew.` : 'Unlimited stays on until the end of your period. After that it will not renew.'}</Line>
        <div className="gv-plan-resume">
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.section, fontWeight: W.section, lineHeight: 1.25, color: INK }}>Resume Subscription</p>
          <p style={{ margin: '8px 0 0', fontFamily: OUTFIT, fontSize: T.body, lineHeight: 1.5, color: INK_SOFT }}>
            {date ? `Pick up where you left off. Your next charge is on ${date}.` : 'Pick up where you left off.'}
          </p>
          <div className="mt-4">
            <button type="button" className="gv-acct-btn" onClick={onResume} disabled={resumeBusy || !detail.can_resume}>
              {resumeBusy ? 'Resuming…' : 'Resume subscription'}
            </button>
          </div>
        </div>
      </>
    );
  } else if (!detail.renews) {
    // A paid plan that is not a Stripe subscription: the one-time year (or a promo grant).
    note = <Line>{date ? `Paid once. Active until ${date}. Nothing renews.` : 'Paid once. Nothing renews.'}</Line>;
  }

  return (
    <>
      <PlanWord word="Unlimited" mark />
      <div className="gv-plan-tiles">
        <Tile label="Billing" value={billing} />
        <Tile label={dateTile.label} value={dateTile.value} />
        <Tile label="Started" value={started ?? 'Not known'} />
      </div>
      {offerLife && (
        <>
          <Line>{`Keep Unlimited for life for ${formatUsd(offer.priceCents)}, once. Your current plan stops renewing.`}</Line>
          <div className="mt-4">
            <button type="button" className="gv-acct-btn" onClick={() => openUnlimitedPopup({ plan: 'lifetime' })}>Get it for life</button>
          </div>
        </>
      )}
      <Benefits />
      {note}
      {(detail.on_stripe || (detail.renews && detail.can_cancel && !detail.cancel_at_period_end)) && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          {detail.on_stripe && (
            <button type="button" className="gv-acct-btn2" onClick={onPortal} disabled={portalBusy}>
              {portalBusy ? 'Opening…' : 'Billing and invoices'}
            </button>
          )}
          {detail.renews && detail.can_cancel && !detail.cancel_at_period_end && (
            <button type="button" className="gv-plan-cancel" onClick={onCancel}>Cancel subscription</button>
          )}
        </div>
      )}
    </>
  );
}
