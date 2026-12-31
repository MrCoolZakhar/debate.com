'use client';

// ── Credits and Unlimited (/store/credits, prompt 86, 27 Nov 2026) ──────────
//
// The approved "Credits and Unlimited" board of the canvas "Motion to Save:
// Store and Black Friday", in the black Store shell: the sale hero (only
// during a buy one, get one free sale; otherwise a short header) and its
// ticker, the sticky StoreBar, Pick Your Bundle, Gavelling Unlimited (id
// "unlimited"; ?plan=unlimited scrolls to it once), Questions. The layout
// closes with the Got a question box. What credits do is on /store.
//
// Prices: the credit bundles from the server price table (StoreBundlePicker),
// Unlimited from unlimitedPricing() and the sale row's
// unlimited_year_first_cents. The doubling is display only (a database
// trigger adds the free credits after a purchase).
//
// Unlimited for life (gift 20, prompt 114): while unlimited_lifetime_offer() is live the switch is Lifetime
// (first, selected) and Monthly; no screen sells the yearly plan then. Every line promising "a year to give"
// reads sale.unlimited_year_gift, never the Christmas key alone (the database ends it when the offer starts).

import ChristmasDiscountStrip from '@/components/store/ChristmasDiscountStrip';
import { Suspense, useEffect, useRef, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { ArrowRight, Check } from 'lucide-react';
import { MotionPlacard } from '@/components/store/MotionPlacards';
import { ChristmasPresents } from '@/components/store/ChristmasPresents';
import { CHRISTMAS_SALE_KEY, XmasDecor, XmasLights } from '@/components/store/christmasStore';
import StoreBundlePicker from '@/components/store/StoreBundlePicker';
import { Countdown, HeroScrollCue, Skel, StoreBar } from '@/components/store/storeKit';
import FaqList from '@/components/pricing/FaqList';
import RenewOnceOpener from '@/components/pricing/RenewOnceOpener';
import { formatUsd } from '@/lib/creditPricing';
import { unlimitedPricing } from '@/lib/payments';
import { faqForStoreCredits } from '@/lib/pricingFaq';
import { openCreditsPopup, openUnlimitedPopup } from '@/lib/purchasePopup';
import { saleEndLabel, useRunningSale, useStoreSaleKnown } from '@/lib/storeSale';
import { isUnlimited, useUnlimitedStatus } from '@/lib/unlimitedStatus';
import { useMySubscription } from '@/lib/mySubscription';
import { useLifetimeOffer } from '@/lib/lifetimeOffer';

const JOBS_ROUTE = '/explore/jobs';

// The lists from the old subscription page, kept in step with BENEFITS in the Unlimited pop-up.
const INCLUDED: { label: string; href?: string; soon?: boolean }[] = [
  { label: 'Apply to as many conferences as you like', href: '/explore' },
  { label: 'Premium MUN guides', href: '/guides' },
  { label: 'Your MUN archive', soon: true },
  { label: 'Your applications show first to organizers' },
  { label: "Insights on every role: who's applying and how fast it fills", href: JOBS_ROUTE },
  { label: 'Job alerts by email when new roles match', href: JOBS_ROUTE },
  { label: 'Premium-only roles on the Job Board', href: JOBS_ROUTE },
];
const FREE_LIST = ['Run and join sessions', 'Find and apply to conferences', 'Browse and apply on the Job Board', 'Your MUN CV'];

type Period = 'lifetime' | 'yearly' | 'monthly';

export default function CreditsUnlimitedClient() {
  const sale = useRunningSale();
  // Until store_sale_now() answers, neither look is drawn (prompt 94: no flash of the plain page).
  const known = useStoreSaleKnown();
  const bogo = !!sale?.credits_bogo;
  // Motion to Gift (prompt 15): the Christmas hero, copy and decor; every other sale draws as before.
  const xmas = sale?.key === CHRISTMAS_SALE_KEY;
  const status = useUnlimitedStatus();
  // A member whose plan has an end date can add a year (prompt 21); forever members keep the link.
  const mySub = useMySubscription();
  const canAddYear = !!mySub.endsAt && !mySub.forever;
  const onUnlimited = isUnlimited(status);
  const [periodPick, setPeriod] = useState<Period>('yearly');
  // A year to give comes only from the sale row's flag (prompt 114), never from the Christmas key alone.
  const yearGift = !!sale?.unlimited_year_gift;
  const lifetime = useLifetimeOffer();
  const lifeLive = lifetime.live;
  const life = formatUsd(lifetime.priceCents);
  // While the offer is live: Lifetime unless Monthly was picked; Yearly is not offered.
  const period: Period = lifeLive ? (periodPick === 'monthly' ? 'monthly' : 'lifetime') : (periodPick === 'lifetime' ? 'yearly' : periodPick);
  const periods: Period[] = lifeLive ? ['lifetime', 'monthly'] : ['yearly', 'monthly'];

  const prices = unlimitedPricing(null);
  const yearlyCents = prices.yearly * 100;
  const firstCents = sale?.unlimited_year_first_cents ?? null;
  const saleYear = firstCents !== null && firstCents < yearlyCents;
  const yearly = formatUsd(yearlyCents);
  const monthly = formatUsd(prices.monthly * 100);
  const first = formatUsd(saleYear ? firstCents : yearlyCents);
  const ends = sale ? saleEndLabel(sale.ends_at) : '';

  // ?plan=unlimited (the /pricing/subscription and /account/unlimited redirects): scroll once, URL untouched.
  const unlimitedRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let plan: string | null = null;
    try { plan = new URLSearchParams(window.location.search).get('plan'); } catch { plan = null; }
    if (plan !== 'unlimited') return;
    const id = window.requestAnimationFrame(() => unlimitedRef.current?.scrollIntoView({ block: 'start' }));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const tickerPhrase = xmas
    ? `For you or to give · Gift credits to your delegation · ${lifeLive ? `Unlimited for life for ${life} · ` : yearGift ? 'Buy a year, give a year · ' : ''}A new gift every day · `
    : `Double your MUN · A year of Unlimited for ${first} · No expiry on free credits · Ends ${ends} · `;

  return (
    <>
      <style>{CSS}</style>
      <ChristmasDiscountStrip />
      <Suspense fallback={null}>
        <RenewOnceOpener />
      </Suspense>

      {!known ? (
        // The sale hero's own height rules, with grey bars where the words go.
        <section className="gv-cu-hero" aria-busy="true">
          <div className="gv-s-wrap gv-cu-hero-in">
            <div className="gv-cu-hero-copy">
              <h1 className="sr-only">Credits and Unlimited</h1>
              <Skel w={260} h={14} />
              <Skel w="60%" h={96} style={{ borderRadius: 14 }} />
              <Skel w="80%" h={96} style={{ borderRadius: 14 }} />
              <Skel w={360} h={20} />
            </div>
            <div className="gv-cu-hero-art" aria-hidden />
          </div>
        </section>
      ) : sale && xmas ? (
        <section id="gv-cu-hero" className="gv-cu-hero gv-xmas-hero" aria-labelledby="gv-cu-h1">
          <XmasLights count={16} height={70} bulb={1.5} className="gv-xmas-hero-lights" />
          <div className="gv-s-wrap gv-cu-hero-in">
            <div className="gv-cu-hero-copy">
              <p className="gv-s-label">Motion to gift · Christmas</p>
              <h1 id="gv-cu-h1" className="gv-s-caps gv-cu-h1"><span className="gv-cu-h1-line">For you</span><span className="gv-cu-h1-line">or to give</span></h1>
              <p className="gv-s-line gv-hero-line" style={{ color: '#FFF8EE', maxWidth: 560 }}>
                Buy credits and Unlimited for yourself, or wrap them for a friend or your whole delegation
              </p>
              <Countdown endsAt={sale.ends_at} />
            </div>
            <div className="gv-cu-hero-art">
              <ChristmasPresents />
            </div>
          </div>
          <HeroScrollCue heroId="gv-cu-hero" />
        </section>
      ) : sale && bogo ? (
        <section id="gv-cu-hero" className="gv-cu-hero" aria-labelledby="gv-cu-h1">
          <span className="gv-cu-hero-glow" aria-hidden />
          <div className="gv-s-wrap gv-cu-hero-in">
            <div className="gv-cu-hero-copy">
              <p className="gv-s-label">Motion to save · {sale.title || 'Black Friday'}</p>
              <h1 id="gv-cu-h1" className="gv-s-caps gv-cu-h1"><span className="gv-cu-h1-line">Double</span><span className="gv-cu-h1-line">your MUN</span></h1>
              <p className="gv-s-line gv-hero-line" style={{ color: '#F6F2E8', maxWidth: 560 }}>
                Buy one, get one free on all credit purchases, with no expiry on usage. Until {ends}.
              </p>
              <Countdown endsAt={sale.ends_at} />
            </div>
            <div className="gv-cu-hero-art">
              <MotionPlacard text="×2" sub="CREDITS" label="A placard raised: double credits" />
            </div>
          </div>
          <HeroScrollCue heroId="gv-cu-hero" />
        </section>
      ) : (
        <header className="gv-s-wrap gv-cu-head">
          <h1 className="gv-s-caps gv-cu-h1 gv-cu-h1-plain">Credits and Unlimited</h1>
          <p className="gv-s-line" style={{ fontSize: 19 }}>One currency for everything on Gavelling</p>
        </header>
      )}

      {known && sale && (bogo || xmas) && (
        <div className="gv-cu-ticker" aria-hidden>
          <div className="gv-cu-ticker-track">
            <span>{tickerPhrase.repeat(4)}</span>
            <span>{tickerPhrase.repeat(4)}</span>
          </div>
        </div>
      )}

      <StoreBar />

      <div className="gv-s-wrap gv-cu-body">
        {/* ── Pick your bundle ── */}
        <section aria-labelledby="gv-cu-bundle">
          <div className="gv-s-head gv-cu-head-stack">
            <h2 id="gv-cu-bundle" className="gv-s-caps gv-s-h2">Pick your bundle</h2>
            <p className="gv-s-line gv-cu-head-line">
              {!known
                ? <Skel w="90%" h={18} />
                : bogo
                ? <>Bigger bundles cost less a credit, and every bundle is doubled this weekend. Use them in the <Link href="/store" className="gv-s-a">Gavelling Store</Link>.</>
                : <>Bigger bundles cost less a credit. Use them in the <Link href="/store" className="gv-s-a">Gavelling Store</Link>.</>}
            </p>
          </div>
          <StoreBundlePicker bogo={bogo} known={known} christmas={known && xmas} />
        </section>

        {/* ── Gavelling Unlimited ── */}
        <section id="unlimited" ref={unlimitedRef} aria-labelledby="gv-cu-unl" className="gv-cu-unlimited">
          <div className="gv-s-head">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
              <h2 id="gv-cu-unl" className="gv-s-caps gv-s-h2">Gavelling Unlimited</h2>
              <p className="gv-s-line gv-cu-head-line">{!known ? <Skel w={320} h={18} /> : lifeLive ? 'Never spend a credit to apply again. Pay once, keep it for life.' : yearGift ? 'Never spend a credit to apply again. Every yearly plan comes with a second year to give.' : saleYear ? 'Never spend a credit to apply again. Now at a discount.' : 'Never spend a credit to apply again.'}</p>
            </div>
            <div className="gv-cu-switch" role="radiogroup" aria-label="Billing period">
              {periods.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={period === p}
                  tabIndex={period === p ? 0 : -1}
                  data-period={p}
                  className="gv-cu-seg"
                  onClick={() => setPeriod(p)}
                  onKeyDown={(e) => {
                    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                      e.preventDefault();
                      const next: Period = p === 'monthly' ? periods[0] : 'monthly';
                      setPeriod(next);
                      e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-period="${next}"]`)?.focus();
                    }
                  }}
                >
                  <span className="gv-cu-seg-w">{p === 'lifetime' ? 'Lifetime' : p === 'yearly' ? 'Yearly' : 'Monthly'}</span>
                  <small>{p === 'lifetime' ? `${life} once` : p === 'yearly' ? (!known ? <Skel w={96} h={12} inline /> : saleYear ? `${first} the first year` : `${yearly} a year`) : `${monthly} a month`}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="gv-cu-plans">
            <article className="gv-s-card gv-cu-plan" aria-labelledby="gv-cu-free">
              <h3 id="gv-cu-free" className="gv-s-caps gv-cu-plan-t">Free</h3>
              <p className="gv-cu-plan-line">Everything you need to take part in MUN</p>
              <div className="gv-cu-price"><b>{formatUsd(0)}</b><span>to start</span></div>
              <ul className="gv-cu-list">
                {FREE_LIST.map((item) => (
                  <li key={item}><span className="gv-cu-tick" aria-hidden><Check size={14} strokeWidth={2.6} /></span>{item}</li>
                ))}
              </ul>
              <div className="gv-cu-plan-cta">
                <button type="button" className="gv-s-btn gv-s-outline" onClick={() => openCreditsPopup({ context: 'pricing' })}>Top up credits</button>
              </div>
            </article>

            <article className={`gv-cu-plan gv-cu-plan-unl${known && xmas ? ' gv-xmas-decked' : ''}`} aria-labelledby="gv-cu-unl-t">
              {known && xmas && <XmasDecor />}
              <div className="gv-cu-unl-bg" aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="gv-cu-unl-photo" src="/onboarding/hall-01.webp" alt="" width={800} height={1000} loading="lazy" decoding="async" draggable={false} />
                <span className="gv-cu-unl-glass" />
              </div>
              <div className="gv-cu-plan-top">
                <h3 id="gv-cu-unl-t" className="gv-s-caps gv-cu-plan-t">Unlimited</h3>
                {known && sale && <span className="gv-cu-chip">{xmas ? 'Motion to gift' : 'Motion to save'}</span>}
              </div>
              <p className="gv-cu-plan-line">Unlimited applications. Unlimited guides. Unlimited MUN. Never spend a credit to apply again.</p>
              <div aria-live="polite">
                {period === 'lifetime' ? (
                  <div className="gv-cu-price"><b>{life}</b><span>once, for life</span></div>
                ) : period === 'yearly' && !known ? (
                  <>
                    <div className="gv-cu-price"><Skel w={160} h={64} /></div>
                    <Skel w={240} h={16} style={{ marginTop: 10 }} />
                  </>
                ) : period === 'yearly' && yearGift ? (
                  <>
                    <div className="gv-cu-price"><b>{yearly}</b><span>a year, plus a year to give</span></div>
                  </>
                ) : period === 'yearly' && saleYear ? (
                  <div className="gv-cu-price"><b>{first}</b><span>the first year</span><s className="gv-cu-was"><span className="sr-only">instead of </span>{yearly}</s></div>
                ) : period === 'yearly' ? (
                  <>
                    <div className="gv-cu-price"><b>{yearly}</b><span>a year</span></div>
                    <p className="gv-cu-note">2 months free</p>
                  </>
                ) : (
                  <div className="gv-cu-price"><b>{monthly}</b><span>a month</span></div>
                )}
              </div>
              <ul className="gv-cu-list">
                {INCLUDED.map((item) => (
                  <li key={item.label}>
                    <span className="gv-cu-tick gv-cu-tick-on" aria-hidden><Check size={14} strokeWidth={2.6} /></span>
                    <span className="gv-cu-inc">
                      {item.label}
                      {item.href ? (
                        <Link href={item.href} className="gv-cu-go" aria-label={`${item.label}: go there`}>
                          <ArrowRight size={15} strokeWidth={2.2} aria-hidden />
                        </Link>
                      ) : item.soon ? (
                        <span className="gv-cu-soon">Coming soon</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="gv-cu-plan-cta">
                {lifeLive && lifetime.owned ? (
                  <Link href="/account/manage/credits#plan" className="gv-s-btn gv-s-big gv-s-cream">You have Unlimited for life</Link>
                ) : lifeLive && mySub.forever ? (
                  <Link href="/account/manage/credits#plan" className="gv-s-btn gv-s-big gv-s-cream">You&apos;re on Unlimited</Link>
                ) : lifeLive && (period === 'lifetime' || onUnlimited) ? (
                  // Gift 20: members who can buy it get the same button (their current plan stops renewing).
                  <button type="button" className="gv-s-btn gv-s-big gv-s-cream" onClick={() => openUnlimitedPopup({ plan: 'lifetime' })}>Get Unlimited for life</button>
                ) : onUnlimited && canAddYear ? (
                  <button type="button" className="gv-s-btn gv-s-big gv-s-cream" onClick={() => openUnlimitedPopup({ plan: 'yearly' })}>
                    {yearGift ? 'Add a year, get one to give' : 'Add a year'}
                  </button>
                ) : onUnlimited ? (
                  <Link href="/account/manage/credits#plan" className="gv-s-btn gv-s-big gv-s-cream">You&apos;re on Unlimited</Link>
                ) : (
                  <button type="button" className="gv-s-btn gv-s-big gv-s-cream" onClick={() => openUnlimitedPopup({ plan: period })}>
                    {period === 'yearly' && !known ? <Skel w={150} h={16} inline style={{ background: 'rgba(14,15,13,0.12)' }} /> : period === 'yearly' && yearGift ? 'Get a year, give a year' : period === 'yearly' && saleYear ? `Get a year for ${first}` : 'Go Unlimited'}
                  </button>
                )}
              </div>
            </article>
          </div>

          <p className="gv-s-line" style={{ marginTop: 24, fontSize: 16 }}>
            Have a promo code? Redeem it in <Link href="/account/manage/gifts" className="gv-s-a">Gifts and codes</Link>
          </p>
        </section>

        {/* ── Questions ── */}
        <section aria-labelledby="gv-cu-q" id="questions" style={{ scrollMarginTop: 100 }}>
          <div className="gv-s-head" style={{ borderBottom: 'none', marginBottom: 8 }}>
            <h2 id="gv-cu-q" className="gv-s-caps gv-s-h2">Questions</h2>
          </div>
          <div className="gv-cu-faq">
            {/* The sale question comes first during a sale: drawn once the read has answered. */}
            {known ? <FaqList entries={faqForStoreCredits(bogo)} context="pricing" /> : <Skel w="100%" h={180} style={{ borderRadius: 14 }} />}
          </div>
        </section>
      </div>
    </>
  );
}

const CSS = `
.gv-cu-head{display:flex;flex-direction:column;gap:16px;padding-top:clamp(40px,5vw,72px);padding-bottom:clamp(32px,4vw,56px)}
.gv-cu-h1{font-size:clamp(64px,7.4vw,124px)}
/* Prompt 21: the title as before prompt 19 on normal screens; the compact sizes only on short windows. */
@media (min-width:1024px){.gv-cu-hero .gv-cu-h1{font-size:clamp(64px,min(7.4vw,12.5svh),124px)}}
@media (min-width:1024px) and (max-height:760px){.gv-cu-hero .gv-cu-h1{font-size:clamp(48px,min(7.4vw,9svh),124px)}.gv-cu-hero .gv-hero-line{font-size:clamp(16px,2.6svh,19px)}.gv-cu-hero-copy{gap:10px!important}}
.gv-hero-line{font-size:19px}
.gv-cu-h1-line{display:block;white-space:nowrap}
.gv-cu-head-stack{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:12px}
.gv-cu-head-line{max-width:60ch;text-align:left}
.gv-cu-h1-plain{font-size:clamp(56px,7.4vw,124px)}

.gv-cu-hero{position:relative;overflow:hidden;border-top:1px solid #22251F;border-bottom:1px solid #22251F}
.gv-cu-hero-glow{position:absolute;right:-10%;bottom:-40%;width:70%;height:90%;pointer-events:none;background:radial-gradient(closest-side,rgba(42,90,60,0.55),rgba(27,56,40,0.18) 55%,rgba(14,15,13,0) 100%)}
.gv-cu-hero-in{position:relative;display:grid;grid-template-columns:1fr;gap:24px}
.gv-cu-hero-copy{display:flex;flex-direction:column;gap:16px;padding-top:clamp(28px,3.4vw,48px);padding-bottom:8px;min-width:0}
.gv-cu-hero-art{height:300px;display:flex;align-items:flex-end;justify-content:center;min-width:0}
@media (min-width:1024px){
  /* The nav band, the whole hero and the ticker on the first screen (prompt 19). */
  .gv-cu-hero{height:calc(100svh - 72px - var(--gv-sale-bar-offset, 0px) - 50px);min-height:460px}
  .gv-cu-hero-in{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:40px;align-items:end;height:100%}
  .gv-cu-hero-copy{gap:16px;padding-bottom:24px;justify-content:center;height:100%;box-sizing:border-box}
  .gv-cu-hero-art{height:100%;min-height:0}
  .gv-cu-hero-art>svg{max-height:100%;width:auto;max-width:100%}
}

.gv-cu-ticker{overflow:hidden;background:#F6F2E8;color:#0E0F0D;white-space:nowrap;border-bottom:1px solid #22251F}
.gv-cu-ticker-track{display:inline-flex;animation:gvCuTicker 60s linear infinite;will-change:transform}
.gv-cu-ticker-track span{display:inline-block;padding:14px 0;font-size:15px;font-weight:900;letter-spacing:.14em;text-transform:uppercase}
@keyframes gvCuTicker{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.gv-cu-ticker-track{animation:none}}

.gv-cu-body{display:flex;flex-direction:column;gap:clamp(56px,6vw,96px);padding-top:clamp(28px,3vw,44px);padding-bottom:clamp(40px,4vw,64px)}
.gv-cu-unlimited{scroll-margin-top:100px}

.gv-cu-switch{display:inline-grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;border:1px solid #2A2D27;background:#161815}
.gv-cu-seg{min-width:140px;min-height:56px;padding:6px 18px;border-radius:10px;border:none;background:transparent;color:#BDB7A8;font:inherit;cursor:pointer;text-align:center;transition:background-color 160ms ease-out,color 160ms ease-out}
.gv-cu-seg:hover{color:#F6F2E8}
.gv-cu-seg:focus{outline:none}
.gv-cu-seg:focus-visible{outline:2px solid #F6F2E8;outline-offset:2px}
.gv-cu-seg[aria-checked="true"]{background:#F6F2E8;color:#0E0F0D}
.gv-cu-seg-w{display:block;font-size:13px;font-weight:900;letter-spacing:.1em;text-transform:uppercase}
.gv-cu-seg small{display:block;margin-top:3px;font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums}

.gv-cu-plans{display:grid;grid-template-columns:1fr;gap:20px;align-items:stretch}
@media (min-width:900px){.gv-cu-plans{grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr)}}
.gv-cu-plan{display:flex;flex-direction:column;padding:clamp(20px,2vw,28px);box-sizing:border-box;min-width:0}
.gv-cu-plan-unl{position:relative;overflow:hidden;isolation:isolate;border-radius:18px;background:#1B3828;border:1px solid #0E0F0D;box-shadow:0 0 0 1px #2A5A3C inset}
.gv-cu-plan-unl>:not(.gv-cu-unl-bg){position:relative;z-index:1}
.gv-cu-unl-bg{position:absolute;inset:0;z-index:0;pointer-events:none}
.gv-cu-unl-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:52% 62%;filter:blur(6px) saturate(0.8);transform:scale(1.1)}
.gv-cu-unl-glass{position:absolute;inset:0;background:linear-gradient(165deg,rgba(27,56,40,0.80) 0%,rgba(14,30,20,0.92) 100%);box-shadow:0 0 0 1px #2A5A3C inset;border-radius:inherit}
.gv-cu-plan-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.gv-cu-plan-t{font-size:clamp(30px,3vw,44px);line-height:.9}
.gv-cu-chip{display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:8px;background:#0E0F0D;color:#F6F2E8;font-size:11.5px;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
.gv-cu-plan-line{margin:10px 0 0;font-size:15px;line-height:1.5;color:#BDB7A8}
.gv-cu-plan-unl .gv-cu-plan-line{color:#E8E3D6}
.gv-cu-price{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:16px}
.gv-cu-price b{font-size:clamp(40px,4vw,60px);font-weight:900;letter-spacing:-0.05em;line-height:.9;color:#F6F2E8;font-variant-numeric:tabular-nums}
.gv-cu-price span{font-size:18px;font-weight:700;color:#BDB7A8}
.gv-cu-plan-unl .gv-cu-price span{color:#E8E3D6}
.gv-cu-was{font-size:20px;font-weight:800;color:#BDB7A8;text-decoration-thickness:2px;font-variant-numeric:tabular-nums}
.gv-cu-note{margin:10px 0 0;font-size:15px;font-weight:800;color:#A8C9B2}
.gv-cu-list{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:8px}
@media (min-width:1100px){.gv-cu-plan-unl .gv-cu-list{grid-template-columns:1fr 1fr;column-gap:16px}}
.gv-cu-list li{display:grid;grid-template-columns:24px minmax(0,1fr);gap:10px;align-items:start;font-size:14.5px;line-height:1.4;font-weight:600;color:#F6F2E8}
.gv-cu-tick{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:rgba(168,201,178,.14);color:#A8C9B2}
.gv-cu-tick-on{background:#F6F2E8;color:#1B3828}
.gv-cu-inc{display:block}
.gv-cu-go{display:inline-flex;margin-left:6px;vertical-align:middle;align-items:center;justify-content:center;width:26px;height:26px;border-radius:999px;background:rgba(246,242,232,.14);color:#F6F2E8;transition:background-color 140ms ease,transform 140ms ease}
.gv-cu-go:hover{background:rgba(246,242,232,.26);transform:translateX(2px)}
.gv-cu-go:focus{outline:none}
.gv-cu-go:focus-visible{outline:2px solid #F6F2E8;outline-offset:2px}
.gv-cu-soon{display:inline-flex;margin-left:6px;vertical-align:middle;font-size:11.5px;font-weight:900;letter-spacing:.1em;text-transform:uppercase;color:#A8C9B2}
.gv-cu-plan-cta{margin-top:auto;padding-top:16px;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
@media (max-width:639px){.gv-cu-plan{padding:24px}.gv-cu-seg{min-width:0}}
@media (prefers-reduced-motion:reduce){.gv-cu-seg,.gv-cu-go{transition:none}}

/* FaqList, restyled for black (its own rules stay for /help). */
.gv-cu-faq .gv-faq{border-top:1px solid #2A2D27;font-family:var(--font-brand),sans-serif}
.gv-cu-faq .gv-faq-row{border-bottom:1px solid #2A2D27}
.gv-cu-faq .gv-faq-q{color:#F6F2E8;font-family:inherit;font-size:18px;font-weight:700;padding:20px 0}
.gv-cu-faq .gv-faq-q svg{color:#BDB7A8}
.gv-cu-faq .gv-faq-q:focus-visible{box-shadow:0 0 0 2px #F6F2E8}
.gv-cu-faq .gv-faq-a p{color:#BDB7A8;font-size:16px}
.gv-cu-faq .gv-faq-act{background:#F6F2E8;color:#0E0F0D;font-family:inherit;border-radius:10px;letter-spacing:0;text-transform:none;font-size:14px;font-weight:800}
.gv-cu-faq .gv-faq-act:hover{background:#FFFFFF}
.gv-cu-faq .gv-faq-act:focus-visible{box-shadow:0 0 0 2px #0E0F0D,0 0 0 4px #F6F2E8}
`;
