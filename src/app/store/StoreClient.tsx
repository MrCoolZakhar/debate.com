'use client';

// ── The Gavelling Store (/store, prompt 85, 27 Nov 2026) ────────────────────
//
// The approved canvas "Motion to Save: Store and Black Friday". Top to bottom:
// the sale hero (only while a sale runs; otherwise a short header), the
// ticker (sale only), the sticky StoreBar, the two offer cards (credits,
// Unlimited), For Delegates, Marketing and Visibility, For Organisers. The
// layout closes the page with the Got a question box.
//
// No price is typed here. Unlimited comes from unlimitedPricing() and the sale
// row (unlimited_year_first_cents), spotlights from spotlight_placements (the
// conference Store's PlacementPrice and the same read), the Job Board
// promotion from job_prices. The counts in the copy (1 credit an application,
// 100 emails for 1 credit) are the product's rules as the prompt wrote them.

import ChristmasDiscountStrip from '@/components/store/ChristmasDiscountStrip';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from '@/app/conferences/IntentLink';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { MotionPlacards } from '@/components/store/MotionPlacards';
import { ChristmasPresents } from '@/components/store/ChristmasPresents';
import { CHRISTMAS_SALE_KEY, XMAS_GREEN, XmasDecor, XmasLights } from '@/components/store/christmasStore';
import { ArrowRight, Gift, Mail, Megaphone } from 'lucide-react';
import { fetchMarketingCatalog, type MarketingBundle, type MarketingSale } from '@/lib/marketing';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { openGiftPopup } from '@/lib/giftVouchers';
import { adventIsOver, openAdventCalendar, todayDoor } from '@/lib/advent';
import { ComingSoon, Countdown, HeroScrollCue, Skel, StoreBar, StoreSectionHead, WaitlistButton, type WaitlistItem } from '@/components/store/storeKit';
import OrganiserConferencePicker, { type OrganiserAction } from '@/components/store/OrganiserConferencePicker';
import { openAuth } from '@/lib/authModal';
import { formatUsd } from '@/lib/creditPricing';
import { unlimitedPricing } from '@/lib/payments';
import { openCreditsPopup, openUnlimitedPopup } from '@/lib/purchasePopup';
import { saleEndLabel, useRunningSale, useStoreSaleKnown } from '@/lib/storeSale';
import { supabase } from '@/lib/supabase';
import { isUnlimited, useUnlimitedStatus } from '@/lib/unlimitedStatus';
import { useLifetimeOffer } from '@/lib/lifetimeOffer';
import { bundleFromCatalog, bundleParts, type PlacementPrice } from '@/app/manage/[slug]/store/storeApi';
import { useJobTopUp } from '@/app/manage/[slug]/jobs/useJobTopUp';

/** An organiser action pressed while signed out, carried on after sign-in (this tab only). */
const PENDING_KEY = 'gavelling-store-pending-action';
interface Pick { action: OrganiserAction; eyebrow: string }

function readPendingPick(): Pick | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    window.sessionStorage.removeItem(PENDING_KEY);
    const p = raw ? (JSON.parse(raw) as Pick) : null;
    return p && p.action && typeof p.eyebrow === 'string' ? p : null;
  } catch { return null; }
}

function writePendingPick(p: Pick) {
  try { window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch { /* the action is simply not carried on */ }
}

// ── Prices read once per page ───────────────────────────────────────────────

function useStorePrices() {
  const [prices, setPrices] = useState<Record<string, PlacementPrice>>({});
  const [promoFrom, setPromoFrom] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      // The conference Store's read of spotlight_placements (storeApi.useStoreData), anon here.
      supabase.from('spotlight_placements').select('placement, day_price, week_price, capacity, label'),
      supabase.from('job_prices').select('key, credits'),
    ]).then(([sp, jp]) => {
      if (cancelled) return;
      const next: Record<string, PlacementPrice> = {};
      for (const row of (sp.data ?? []) as PlacementPrice[]) next[row.placement] = row;
      setPrices(next);
      const promos = ((jp.data ?? []) as { key: string; credits: number }[])
        .filter((r) => typeof r.key === 'string' && r.key.startsWith('promo_') && typeof r.credits === 'number' && r.credits > 0)
        .map((r) => r.credits);
      setPromoFrom(promos.length ? Math.min(...promos) : null);
    }).catch(() => { /* prices stay hidden; nothing typed in their place */ });
    return () => { cancelled = true; };
  }, []);
  return { prices, promoFrom };
}

// ── Pieces ──────────────────────────────────────────────────────────────────

/** An organiser action: opens Pick a Conference (after sign-in when signed out). */
function OrganiserButton({ label, variant, onClick }: { label: string; variant: 'link' | 'button'; onClick: () => void }) {
  const cls = variant === 'link' ? 'gv-s-a gv-st-linkbtn' : 'gv-s-btn gv-s-small gv-s-cream';
  return <button type="button" className={cls} onClick={onClick}>{label}</button>;
}

function Price({ n, unit }: { n: ReactNode; unit?: string }) {
  return (
    <span className="gv-st-price">
      <b>{n}</b>{unit ? <> {unit}</> : null}
    </span>
  );
}

function PhotoCard({ name, img, line, price, action, soon, fresh }: {
  name: string; img: string; line: string; price: ReactNode; action: ReactNode; soon?: boolean;
  /** A gold NEW chip in place of COMING SOON. */
  fresh?: boolean;
}) {
  return (
    <article className="gv-st-pc">
      <div className="gv-st-pc-img">
        <Image src={img} alt="" fill sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 25vw" style={{ objectFit: 'cover' }} />
        <span className="gv-st-pc-shade" aria-hidden />
        {soon && <span className="gv-st-pc-tag"><ComingSoon /></span>}
        {fresh && <span className="gv-st-pc-tag"><span className="gv-st-new">New</span></span>}
        <h3 className="gv-st-pc-name">{name}</h3>
      </div>
      <div className="gv-st-pc-body">
        <p className="gv-st-pc-line">{line}</p>
        <div className="gv-st-pc-foot">
          {price}
          {action}
        </div>
      </div>
    </article>
  );
}

function DarkCard({ name, line, price, action, soon }: {
  name: string; line: string; price: ReactNode; action: ReactNode; soon?: boolean;
}) {
  return (
    <article className="gv-s-card gv-st-dc">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {soon && <span><ComingSoon /></span>}
        <h3 className="gv-st-dc-name">{name}</h3>
        <p className="gv-st-pc-line">{line}</p>
      </div>
      <div className="gv-st-pc-foot">
        {price}
        {action}
      </div>
    </article>
  );
}

function Waitlist({ item }: { item: WaitlistItem }) {
  return <WaitlistButton item={item} />;
}

// ── Marketing (gift 14, prompt 45) ─────────────────────────────────────────

/** The same photos as the conference Store's bundle cards (prompt 44). */
const MKT_BUNDLE_PHOTOS: Record<string, { src: string; position: string }> = {
  quick_boost: { src: '/onboarding/lecture-01.webp', position: '50% 50%' },
  campaign: { src: '/landing/organiser-desk.webp', position: '50% 50%' },
  launch: { src: '/onboarding/handshake-01.webp', position: '50% 50%' },
  serious_campaign: { src: '/onboarding/justice-01.webp', position: '50% 35%' },
  everything: { src: '/onboarding/hall-02.webp', position: '50% 50%' },
};

/** The public catalogue (marketing_catalog(null)): the bundles and whether gift 14 is live. Read once. */
function useMarketingCatalog(): { bundles: MarketingBundle[] | null; sale: MarketingSale | null } {
  const [state, setState] = useState<{ bundles: MarketingBundle[] | null; sale: MarketingSale | null }>({ bundles: null, sale: null });
  useEffect(() => {
    let cancelled = false;
    fetchMarketingCatalog(null).then(
      (c) => { if (!cancelled) setState({ bundles: c.bundles, sale: c.sale }); },
      () => { if (!cancelled) setState({ bundles: [], sale: null }); },
    );
    return () => { cancelled = true; };
  }, []);
  return state;
}

/** Instagram's glyph in the fine-line style (lucide-react has none): a rounded square, a lens and a dot. */
function InstagramGlyph({ size = 24, strokeWidth = 1.5 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function MarketingButton({ icon: Icon, name, line, pill, onClick }: {
  icon: typeof Mail | typeof InstagramGlyph; name: string; line: string; pill: string; onClick: () => void;
}) {
  return (
    <div className="gv-mk-btn" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}>
      <span className="gv-mk-ico" aria-hidden><Icon size={26} strokeWidth={1.5} /></span>
      <span className="gv-mk-txt">
        <span className="gv-mk-name">{name}</span>
        <span className="gv-mk-line">{line}</span>
      </span>
      <span className="gv-mk-pill">{pill}<ArrowRight size={16} strokeWidth={2} aria-hidden /></span>
    </div>
  );
}

// ── The page ────────────────────────────────────────────────────────────────

export default function StoreClient() {
  const sale = useRunningSale();
  // Until store_sale_now() answers, neither look is drawn (prompt 94: no flash of the plain Store).
  const known = useStoreSaleKnown();
  const { promoFrom } = useStorePrices();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const onUnlimited = isUnlimited(useUnlimitedStatus());
  // Kept here, not in the pop-up: a Job Board top-up retries after the pop-up has closed.
  const jobTopUp = useJobTopUp();
  const [pick, setPick] = useState<Pick | null>(null);
  const mkt = useMarketingCatalog();

  const organiser = useCallback((p: Pick) => {
    if (!userId) { writePendingPick(p); openAuth({}); return; }
    setPick(p);
  }, [userId]);

  // The gift 14 card's "See marketing packs" lands here with ?pick=marketing: the Pick a Conference flow
  // for the conference Store's Marketing tab. The param then leaves the URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('pick') !== 'marketing') return;
    url.searchParams.delete('pick');
    replaceUrlInPlace(url.pathname + url.search + url.hash);
    const id = window.setTimeout(() => organiser({ action: { kind: 'marketing_tab' }, eyebrow: 'Marketing' }), 0);
    return () => window.clearTimeout(id);
  }, [organiser]);

  // Signed in from the auth pop-up after pressing an organiser action: carry on with it.
  useEffect(() => {
    if (!userId) return;
    const id = window.setTimeout(() => { const p = readPendingPick(); if (p) setPick(p); }, 0);
    return () => window.clearTimeout(id);
  }, [userId]);

  const buyCredits = () => openCreditsPopup({ context: 'pricing' });
  const goUnlimited = () => {
    if (onUnlimited) { router.push('/account/manage/credits#plan'); return; }
    openUnlimitedPopup({ plan: 'yearly' });
  };
  // Unlimited for life (gift 20): while the offer is live the Unlimited card sells it, to members too.
  const lifetime = useLifetimeOffer();
  const lifeLive = lifetime.live;
  const lifePrice = formatUsd(lifetime.priceCents);
  const goLifetime = () => {
    if (lifetime.owned) { router.push('/account/manage/credits#plan'); return; }
    openUnlimitedPopup({ plan: 'lifetime' });
  };

  const yearlyCents = unlimitedPricing(null).yearly * 100;
  const firstCents = sale?.unlimited_year_first_cents ?? null;
  const saleYear = firstCents !== null && firstCents < yearlyCents;
  const yearPrice = formatUsd(saleYear ? firstCents : yearlyCents);
  const yearlyPrice = formatUsd(yearlyCents);
  const bogo = !!sale?.credits_bogo;
  const ends = sale ? saleEndLabel(sale.ends_at) : '';
  // Motion to Gift (prompt 15): the Christmas look, copy and offer cards; every other sale draws as before.
  const xmas = sale?.key === CHRISTMAS_SALE_KEY;
  const adventOver = adventIsOver();
  const door = xmas && !adventOver ? todayDoor() : null;
  // Signed out, the calendar cannot open: the button asks them to sign up first.
  const openGift = () => {
    if (user) openAdventCalendar();
    else openAuth({ step: 'signup', title: 'Sign Up to Scratch Your Card' });
  };


  const tickerPhrase = xmas
    ? `Give MUN · ${lifeLive ? `Unlimited for life for ${lifePrice}` : 'Buy a year, give a year'} · Gift credits to your delegation · ${adventOver ? '' : 'A new gift every day · Merry Crisis on the 24th · '}`
    : `Double your MUN · A year of Unlimited for ${yearPrice} · No expiry on free credits · Ends ${ends} · `;

  return (
    <>
      <style>{CSS}</style>
      <ChristmasDiscountStrip />

      {!known ? (
        // The sale hero's own height rules, with grey bars where the words go.
        <section className="gv-st-hero" aria-busy="true">
          <div className="gv-s-wrap gv-st-hero-in">
            <div className="gv-st-hero-copy">
              <h1 className="sr-only">The Gavelling Store</h1>
              <Skel w={260} h={14} />
              <Skel w="80%" h={96} style={{ borderRadius: 14 }} />
              <Skel w="60%" h={96} style={{ borderRadius: 14 }} />
              <Skel w={320} h={20} />
            </div>
            <div className="gv-st-hero-art" aria-hidden />
          </div>
        </section>
      ) : sale && xmas ? (
        <section id="gv-st-hero" className="gv-st-hero gv-xmas-hero" aria-labelledby="gv-st-h1">
          {/* The lights hang above the copy, never over it (owner: "I wouldn't overlap the lights"). */}
          <XmasLights count={16} height={70} bulb={1.5} className="gv-xmas-hero-lights" />
          <div className="gv-s-wrap gv-st-hero-in">
            <div className="gv-st-hero-copy">
              <p className="gv-s-label">Christmas on Gavelling · Until 24 December</p>
              <h1 id="gv-st-h1" className="gv-s-caps gv-st-h1"><span className="gv-st-h1-line">Motion</span><span className="gv-st-h1-line">to gift</span></h1>
              <p className="gv-s-line gv-hero-line" style={{ color: '#FFF8EE' }}>Give MUN this Christmas. Credits and Unlimited, wrapped for a friend or your whole delegation</p>
              <Countdown endsAt={sale.ends_at} />
              <div className="gv-st-hero-cta">
                <button type="button" className="gv-s-btn gv-s-big gv-s-cream" onClick={() => openGiftPopup()}>Send a gift</button>
                {lifeLive ? (
                  <button type="button" className="gv-s-btn gv-s-big gv-s-outline" onClick={goLifetime}>Unlimited for life, {lifePrice}</button>
                ) : (
                  <button type="button" className="gv-s-btn gv-s-big gv-s-outline" onClick={() => openUnlimitedPopup({ plan: 'yearly' })}>Buy a year, give a year</button>
                )}
              </div>
              {door !== null && (
                <div className="gv-xmas-advent">
                  <Gift size={22} strokeWidth={1.6} color="#F2D27A" aria-hidden style={{ flexShrink: 0 }} />
                  <p><b>Advent calendar.</b> A new gift every day until the 24th.</p>
                  <button type="button" className="gv-xmas-advent-btn" onClick={openGift}>Open gift {door}</button>
                </div>
              )}
            </div>
            <div className="gv-st-hero-art">
              <ChristmasPresents />
            </div>
          </div>
          <HeroScrollCue heroId="gv-st-hero" />
        </section>
      ) : sale ? (
        <section id="gv-st-hero" className="gv-st-hero" aria-labelledby="gv-st-h1">
          <span className="gv-st-hero-glow" aria-hidden />
          <div className="gv-s-wrap gv-st-hero-in">
            <div className="gv-st-hero-copy">
              <p className="gv-s-label">{sale.title || 'Black Friday'} · Until {ends}</p>
              <h1 id="gv-st-h1" className="gv-s-caps gv-st-h1"><span className="gv-st-h1-line">Motion</span><span className="gv-st-h1-line">to save</span></h1>
              <p className="gv-s-line gv-hero-line" style={{ color: '#F6F2E8' }}>Discounts all weekend on Gavelling</p>
              <Countdown endsAt={sale.ends_at} />
              <div className="gv-st-hero-cta">
                {bogo && <button type="button" className="gv-s-btn gv-s-big gv-s-cream" onClick={buyCredits}>Double my credits</button>}
                <button type="button" className="gv-s-btn gv-s-big gv-s-outline" onClick={goUnlimited}>Get a year for {yearPrice}</button>
              </div>
            </div>
            <div className="gv-st-hero-art">
              <MotionPlacards right={yearPrice} label={`Two placards raised: double credits and a year of Unlimited for ${yearPrice}`} />
            </div>
          </div>
          <HeroScrollCue heroId="gv-st-hero" />
        </section>
      ) : (
        <header className="gv-s-wrap gv-st-head">
          <h1 className="gv-s-caps gv-st-h1 gv-st-h1-plain">The Gavelling Store</h1>
          <p className="gv-s-line" style={{ fontSize: 19 }}>Everything you can do with credits, in one place</p>
        </header>
      )}

      {known && sale && (
        <div className="gv-st-ticker" aria-hidden>
          <div className="gv-st-ticker-track">
            <span>{tickerPhrase.repeat(4)}</span>
            <span>{tickerPhrase.repeat(4)}</span>
          </div>
        </div>
      )}

      <StoreBar />

      <div className="gv-s-wrap gv-st-body">
        {/* ── The two offers ── */}
        <section className="gv-st-offers" aria-label="Offers">
          {known && xmas ? (
            <>
              {/* At Christmas each card is an article with a real button (owner: "a button instead of a text with an underline"). */}
              <article className="gv-st-offer gv-st-offer-x gv-xmas-decked" style={{ background: '#8E1420' }} aria-labelledby="gv-st-give">
                <span className="gv-st-offer-glass" style={{ background: 'linear-gradient(165deg, rgba(142,20,32,0.86) 0%, rgba(78,10,16,0.96) 100%)', boxShadow: 'none', backdropFilter: 'none', WebkitBackdropFilter: 'none' }} aria-hidden />
                <XmasDecor />
                <span className="gv-st-offer-in">
                  <span className="gv-s-label">Gifts · New</span>
                  <span id="gv-st-give" className="gv-s-caps gv-st-offer-t">Give<br />MUN</span>
                  <span className="gv-st-offer-line">Send credits or a year of Unlimited to anyone with an email. They open it on Gavelling in one tap.</span>
                </span>
                <button type="button" className="gv-s-btn gv-s-cream gv-st-offer-btn" onClick={() => openGiftPopup()}>Send a gift</button>
              </article>
              <article className="gv-st-offer gv-st-offer-x gv-st-offer-photo gv-xmas-decked" style={{ background: XMAS_GREEN.base, boxShadow: XMAS_GREEN.inset }} aria-labelledby="gv-st-unl">
                <Image src={XMAS_GREEN.photo} alt="" fill sizes="(max-width: 1023px) 100vw, 50vw" style={{ objectFit: 'cover', filter: 'blur(6px) saturate(0.8)', transform: 'scale(1.1)' }} />
                <span className="gv-st-offer-glass" style={{ background: XMAS_GREEN.glass, boxShadow: XMAS_GREEN.inset, backdropFilter: 'none', WebkitBackdropFilter: 'none' }} aria-hidden />
                <XmasDecor />
                <span className="gv-st-offer-in">
                  {lifeLive ? (
                    <>
                      <span className="gv-s-label">Gavelling Unlimited · Lifetime</span>
                      <span id="gv-st-unl" className="gv-s-caps gv-st-offer-t">
                        {lifePrice}
                        <span className="gv-st-plus">for life</span>
                      </span>
                      <span className="gv-st-offer-line">Unlimited applications, unlimited guides and unlimited Job Board. Pay once, keep it for life.</span>
                    </>
                  ) : (
                    <>
                      <span className="gv-s-label">Gavelling Unlimited · Yearly</span>
                      <span id="gv-st-unl" className="gv-s-caps gv-st-offer-t">
                        {yearPrice}
                        <span className="gv-st-plus">+ one to give</span>
                      </span>
                      <span className="gv-st-offer-line">Unlimited applications, guides and MUN for a year, plus a second year wrapped for a friend.</span>
                    </>
                  )}
                </span>
                {lifeLive ? (
                  <button type="button" className="gv-s-btn gv-s-cream gv-st-offer-btn" onClick={goLifetime}>{lifetime.owned ? 'You have it for life' : 'Get it for life'}</button>
                ) : (
                  <button type="button" className="gv-s-btn gv-s-cream gv-st-offer-btn" onClick={goUnlimited}>{onUnlimited ? "You're on Unlimited" : 'Go Unlimited'}</button>
                )}
              </article>
            </>
          ) : (
          <>
          {/* Each card is one button: the whole card opens the pop-up (prompt 90). */}
          <button type="button" className="gv-st-offer" onClick={buyCredits}>
            <span className="gv-st-offer-in">
              {!known ? (
                <>
                  <Skel w={220} h={13} />
                  <Skel w="70%" h={52} />
                  <Skel w="85%" h={18} />
                </>
              ) : (
                <>
                  <span className="gv-s-label">{bogo ? 'Credits · Buy one, get one free' : 'Gavelling credits'}</span>
                  <span className="gv-s-caps gv-st-offer-t">{bogo ? <>Double<br />your MUN</> : <>One credit,<br />one application</>}</span>
                  <span className="gv-st-offer-line">{bogo ? 'Buy one, get one free on all credit purchases, with no expiry on usage.' : 'Bigger bundles cost less a credit.'}</span>
                </>
              )}
            </span>
            <span className="gv-s-a gv-st-offer-a">Pick a bundle</span>
          </button>
          <button type="button" className="gv-st-offer gv-st-offer-photo" onClick={lifeLive ? goLifetime : goUnlimited}>
            <Image src="/onboarding/hall-01.webp" alt="" fill sizes="(max-width: 1023px) 100vw, 50vw" style={{ objectFit: 'cover' }} />
            <span className="gv-st-offer-glass" aria-hidden />
            <span className="gv-st-offer-in">
              {!known ? (
                <>
                  <Skel w={220} h={13} />
                  <Skel w="40%" h={52} />
                  <Skel w="85%" h={18} />
                </>
              ) : lifeLive ? (
                <>
                  <span className="gv-s-label">Gavelling Unlimited · Lifetime</span>
                  <span className="gv-s-caps gv-st-offer-t">
                    {lifePrice}
                    <span className="gv-st-plus">for life</span>
                  </span>
                  <span className="gv-st-offer-line">Unlimited applications, unlimited guides and unlimited Job Board. Pay once, keep it for life.</span>
                </>
              ) : (
                <>
                  <span className="gv-s-label">Gavelling Unlimited · Yearly</span>
                  <span className="gv-s-caps gv-st-offer-t">
                    {yearPrice}
                    {saleYear && <s className="gv-st-was"><span className="sr-only">instead of </span>{yearlyPrice}</s>}
                  </span>
                  <span className="gv-st-offer-line">
                    Unlimited applications. Unlimited guides. Unlimited MUN. Never spend a credit to apply again{saleYear ? `, now ${yearPrice} for your first year.` : '.'}
                  </span>
                </>
              )}
            </span>
            <span className="gv-s-a gv-st-offer-a">{lifeLive ? (lifetime.owned ? 'You have it for life' : 'Get it for life') : onUnlimited ? "You're on Unlimited" : 'Go Unlimited'}</span>
          </button>
          </>
          )}
        </section>

        {/* ── For delegates ── */}
        <section aria-labelledby="gv-st-del">
          <StoreSectionHead
            id="gv-st-del"
            title="For delegates"
            line={<>Applications and guides are free with <Link href="/store/credits#unlimited" className="gv-s-a">Unlimited</Link></>}
          />
          <div className="gv-st-grid4">
            <PhotoCard name="Apply" img="/landing/podium-speaker.webp" line="Apply to any conference. Turned down? The credit comes back." price={<Price n="1" unit="credit" />} action={<Link href="/explore" className="gv-s-a gv-st-linkbtn">Explore</Link>} />
            <PhotoCard name="Premium Guides" img="/onboarding/campus-01.webp" line="Unlock one guide forever." price={<Price n="1" unit="credit each" />} action={<Link href="/guides" className="gv-s-a gv-st-linkbtn">See guides</Link>} />
            {/* Live since prompt 15 (owner: "credits don't cost a credit"): no price, the gift pop-up. */}
            <PhotoCard name="Gift Credits" img="/onboarding/handshake-01.webp" fresh line="Send credits to a friend or your whole delegation." price={null} action={<button type="button" className="gv-s-btn gv-s-small gv-s-cream" onClick={() => openGiftPopup({ kind: 'credits', amount: 1 })}>Gift a credit</button>} />
            <PhotoCard name="MUN Archive" img="/onboarding/hall-02.webp" soon line="Every conference, award and paper you have done, in one place." price={<span aria-hidden />} action={<Waitlist item="mun_archive" />} />
          </div>
        </section>

        {/* ── Marketing (gift 14, prompt 45) ── */}
        <section aria-labelledby="gv-st-mkt" className="gv-st-mkt">
          <StoreSectionHead id="gv-st-mkt" title="Marketing" line="For organisers: email thousands of MUNers, highlight your conference on our Instagram and get highlighted on Gavelling." />
          <div className="gv-mk-btns">
            <MarketingButton icon={Mail} name="Email packs" line="A newsletter about your conference to MUNers near you or worldwide, checked by our team" pill="Choose"
              onClick={() => organiser({ action: { kind: 'marketing_email' }, eyebrow: 'Email packs' })} />
            <MarketingButton icon={InstagramGlyph} name="Instagram packs" line="A story, post or reel about your conference on our Instagram" pill="Choose"
              onClick={() => organiser({ action: { kind: 'instagram' }, eyebrow: 'Instagram packs' })} />
            <MarketingButton icon={Megaphone} name="Spotlights" line="Your conference first on the homepage, in Explore or near you" pill="Book"
              onClick={() => organiser({ action: { kind: 'spotlight_pick' }, eyebrow: 'Spotlights' })} />
          </div>

          <p className="gv-mk-label">Bundles</p>
          <div className="gv-mk-bundles">
            {mkt.bundles === null
              ? [0, 1, 2, 3, 4].map((k) => <div key={k} className="gv-mk-bundle gv-mk-skel" aria-hidden />)
              : mkt.bundles.filter((b) => b.group === 'full').map((cb) => {
                const b = bundleFromCatalog(cb);
                const photo = MKT_BUNDLE_PHOTOS[b.kind] ?? MKT_BUNDLE_PHOTOS.everything;
                const onSale = !!mkt.sale?.live;
                const now = onSale ? Math.ceil(b.credits * 0.25) : b.credits;
                return (
                  <button key={b.kind} type="button" className="gv-mk-bundle" onClick={() => organiser({ action: { kind: 'bundle', bundle: b.kind }, eyebrow: `${b.name} bundle` })} aria-label={`${b.name} bundle, ${now} credits`}>
                    <span className="gv-mk-bimg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.src} alt="" style={{ objectPosition: photo.position }} loading="lazy" />
                      <span className="gv-mk-scrim" aria-hidden />
                      {onSale ? <span className="gv-mk-tag">75% off</span> : null}
                      <span className="gv-mk-bname">{b.name}</span>
                    </span>
                    <span className="gv-mk-bbody">
                      <span className="gv-mk-list">{bundleParts(b).map((pt) => <span key={pt}>{pt}</span>)}</span>
                      <span className="gv-mk-price">
                        <b style={{ color: onSale ? '#F2C7C0' : '#F6F2E8' }}>{now}</b> credits
                        {onSale ? <s>{b.credits}</s> : null}
                      </span>
                      {b.alone ? <span className="gv-mk-alone">{b.alone} if bought one by one</span> : null}
                      <span className="gv-mk-choose" aria-hidden>Choose<ArrowRight size={14} strokeWidth={2.4} /></span>
                    </span>
                  </button>
                );
              })}
          </div>
          {mkt.sale?.live ? <p className="gv-mk-note">75% off one whole marketing order per conference until 31 December</p> : null}

        </section>

        {/* ── For organisers ── */}
        <section aria-labelledby="gv-st-org">
          <StoreSectionHead id="gv-st-org" title="For organisers" line="Paid from your conference's credits" />
          <div className="gv-st-grid4">
            <DarkCard
              name="Job Board Promotion"
              line="Your chair and staff roles first on the Job Board and in job alerts."
              price={promoFrom !== null ? <Price n={`From ${promoFrom.toLocaleString('en-US')}`} unit={promoFrom === 1 ? 'credit' : 'credits'} /> : <span className="gv-st-price-skel" aria-hidden />}
              action={<OrganiserButton label="Pick a listing" variant="button" onClick={() => organiser({ action: { kind: 'jobs' }, eyebrow: promoFrom !== null ? `Job Board Promotion · From ${promoFrom} ${promoFrom === 1 ? 'credit' : 'credits'}` : 'Job Board Promotion' })} />}
            />
            <DarkCard name="Delegate Sponsorship" line="Your conference pays applicants' credit, so applying is free for them." price={<Price n="1" unit="credit each" />} action={<OrganiserButton label="Add credits" variant="button" onClick={() => organiser({ action: { kind: 'sponsorship' }, eyebrow: 'Delegate Sponsorship · 1 credit each' })} />} />
            <DarkCard name="Emails" line="1,000 free per conference. After that, buy a pack." price={<Price n="100" unit="for 1 credit" />} action={<OrganiserButton label="Buy emails" variant="button" onClick={() => organiser({ action: { kind: 'emails' }, eyebrow: 'Emails · 100 for 1 credit' })} />} />
            <DarkCard name="External Applications" line="Keep your conference page on Gavelling and send applicants to your own form or website to apply." price={<ComingSoon />} action={<Waitlist item="external_applications" />} />
          </div>
        </section>
      </div>

      {pick && userId && (
        <OrganiserConferencePicker action={pick.action} eyebrow={pick.eyebrow} onClose={() => setPick(null)} jobTopUp={jobTopUp} />
      )}
    </>
  );
}

const CSS = `
/* Marketing (prompt 45): three raised forest buttons, then the five bundles as dark photo cards. */
.gv-mk-btns{display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:1000px){.gv-mk-btns{grid-template-columns:repeat(3,minmax(0,1fr))}}
.gv-mk-btn{position:relative;display:flex;align-items:center;gap:14px;padding:18px;border-radius:18px;cursor:pointer;color:#F6F2E8;text-align:left;
  background:linear-gradient(180deg,#2A5A3C,#1B3828);box-shadow:0 5px 0 #0B1A11,0 14px 28px -14px rgba(0,0,0,.6);transition:transform 120ms ease,box-shadow 120ms ease}
.gv-mk-btn:active{transform:translateY(3px);box-shadow:0 2px 0 #0B1A11,0 8px 18px -12px rgba(0,0,0,.6)}
.gv-mk-btn:focus{outline:none}
.gv-mk-btn:focus-visible{outline:2px solid #EED98A;outline-offset:3px}
.gv-mk-ico{flex:none;width:52px;height:52px;border-radius:14px;display:grid;place-items:center;background:rgba(246,242,232,.1);color:#EED98A}
.gv-mk-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}
.gv-mk-name{display:inline-flex;align-items:center;gap:8px;font-size:19px;font-weight:800;line-height:1.2;white-space:nowrap}
@media (min-width:1024px) and (max-width:1279px){.gv-mk-name{font-size:18px}}
.gv-mk-choose{align-self:flex-end;display:inline-flex;align-items:center;gap:5px;font-size:14px;font-weight:800;color:#EED98A}
.gv-mk-line{font-size:14px;line-height:1.4;color:#BDB7A8}
.gv-mk-pill{flex:none;display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 16px;border-radius:999px;background:#EED98A;color:#1C1410;font-size:14px;font-weight:800}
.gv-mk-label{margin:30px 0 12px;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#8A8E87}
.gv-mk-bundles{display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:640px){.gv-mk-bundles{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1200px){.gv-mk-bundles{grid-template-columns:repeat(5,minmax(0,1fr))}}
.gv-mk-bundle{display:flex;flex-direction:column;border:1px solid #2A2D27;border-radius:18px;overflow:hidden;background:#161815;color:#F6F2E8;text-align:left;padding:0;cursor:pointer;font:inherit;transition:transform 200ms cubic-bezier(.22,1,.36,1)}
.gv-mk-bundle:hover{transform:translateY(-3px)}
.gv-mk-bundle:focus{outline:none}
.gv-mk-bundle:focus-visible{box-shadow:0 0 0 2px #0E0F0D,0 0 0 4px #F6F2E8}
.gv-mk-skel{min-height:280px;background:#1C1E1A;cursor:default}
.gv-mk-bimg{position:relative;display:block;aspect-ratio:16/10;overflow:hidden}
.gv-mk-bimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.gv-mk-scrim{position:absolute;inset:0;background:linear-gradient(to top,rgba(14,15,13,.92) 0%,rgba(14,15,13,.3) 50%,rgba(14,15,13,0) 75%)}
.gv-mk-bname{position:absolute;left:14px;right:14px;bottom:12px;font-size:17px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#FFFFFF}
.gv-mk-tag{position:absolute;top:12px;left:12px;padding:3px 9px;border-radius:7px;background:#9E2A2B;color:#FFF3EE;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.gv-mk-bbody{display:flex;flex-direction:column;gap:10px;padding:14px;flex:1 1 auto}
.gv-mk-list{display:flex;flex-direction:column;gap:4px;font-size:13.5px;line-height:1.35;color:#D6D1C4}
.gv-mk-price{margin-top:auto;font-size:13px;font-weight:600;color:#BDB7A8;font-variant-numeric:tabular-nums}
.gv-mk-price b{font-size:26px;font-weight:900;margin-right:4px}
.gv-mk-price s{margin-left:8px;color:#8A8E87}
.gv-mk-alone{font-size:12.5px;color:#8A8E87}
.gv-mk-note{margin:12px 0 0;font-size:13px;color:#BDB7A8}
.gv-st-head{display:flex;flex-direction:column;gap:16px;padding-top:clamp(40px,5vw,72px);padding-bottom:clamp(32px,4vw,56px)}
.gv-st-h1{font-size:clamp(64px,7.4vw,124px)}
/* Prompt 21: the title as before prompt 19 on normal screens; the compact sizes only on short windows. */
@media (min-width:1024px){.gv-st-hero .gv-st-h1{font-size:clamp(64px,min(7.4vw,12.5svh),124px)}}
@media (min-width:1024px) and (max-height:760px){.gv-st-hero .gv-st-h1{font-size:clamp(48px,min(7.4vw,9svh),124px)}.gv-st-hero .gv-hero-line{font-size:clamp(16px,2.6svh,19px)}.gv-st-hero-copy{gap:10px!important}}
.gv-hero-line{font-size:19px}
.gv-st-h1-line{display:block;white-space:nowrap}
.gv-st-h1-plain{font-size:clamp(56px,7.4vw,124px)}

.gv-st-hero{position:relative;overflow:hidden;border-top:1px solid #22251F;border-bottom:1px solid #22251F}
.gv-st-hero-glow{position:absolute;right:-10%;bottom:-40%;width:70%;height:90%;pointer-events:none;background:radial-gradient(closest-side,rgba(42,90,60,0.55),rgba(27,56,40,0.18) 55%,rgba(14,15,13,0) 100%)}
.gv-st-hero-in{position:relative;display:grid;grid-template-columns:1fr;gap:24px}
.gv-st-hero-copy{display:flex;flex-direction:column;gap:16px;padding-top:clamp(28px,3.4vw,48px);padding-bottom:8px;min-width:0}
.gv-st-hero-cta{display:flex;flex-wrap:wrap;gap:12px}
.gv-st-hero-art{height:300px;display:flex;align-items:flex-end;justify-content:center;min-width:0}
@media (min-width:1024px){
  /* The nav band, the whole hero and the ticker on the first screen (prompt 19). */
  .gv-st-hero{height:calc(100svh - 72px - var(--gv-sale-bar-offset, 0px) - 50px);min-height:460px}
  .gv-st-hero-in{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:40px;align-items:end;height:100%}
  .gv-st-hero-copy{gap:16px;padding-bottom:24px;justify-content:center;height:100%;box-sizing:border-box}
  .gv-st-hero-art{height:100%;min-height:0}
  .gv-st-hero-art>svg{max-height:100%;width:auto;max-width:100%}
}

.gv-st-ticker{overflow:hidden;background:#F6F2E8;color:#0E0F0D;white-space:nowrap;border-bottom:1px solid #22251F}
.gv-st-ticker-track{display:inline-flex;animation:gvStTicker 60s linear infinite;will-change:transform}
.gv-st-ticker-track span{display:inline-block;padding:14px 0;font-size:15px;font-weight:900;letter-spacing:.14em;text-transform:uppercase}
@keyframes gvStTicker{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.gv-st-ticker-track{animation:none}}

.gv-st-body{display:flex;flex-direction:column;gap:clamp(56px,6vw,96px);padding-top:clamp(28px,3vw,44px);padding-bottom:clamp(40px,4vw,64px)}

.gv-st-offers{display:grid;grid-template-columns:1fr;gap:20px}
@media (min-width:1024px){.gv-st-offers{grid-template-columns:1fr 1fr}}
.gv-st-offer{position:relative;overflow:hidden;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:20px;min-height:280px;padding:36px;border-radius:18px;background:#1B3828;border:1px solid #0E0F0D;box-shadow:0 0 0 1px #2A5A3C inset;box-sizing:border-box}
.gv-st-offer-photo{background:#1B3828}
.gv-st-offer:focus{outline:none}
.gv-st-offer:focus-visible{outline:2px solid #F6F2E8;outline-offset:3px}
.gv-st-offer:hover .gv-st-offer-a{color:#FFFFFF}
.gv-st-offer-in>span{display:block}
.gv-st-offer-in>.gv-st-offer-t{display:flex}
.gv-st-offer-glass{position:absolute;inset:0;background:linear-gradient(180deg,rgba(27,56,40,0.78),rgba(27,56,40,0.9));backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);box-shadow:0 0 0 1px #2A5A3C inset;border-radius:inherit}
.gv-st-offer-in{position:relative;display:flex;flex-direction:column;gap:14px}
.gv-st-offer-t{font-size:clamp(40px,4.4vw,64px);line-height:.9;display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 16px}
.gv-st-was{font-size:.45em;font-weight:800;letter-spacing:-0.02em;color:#BDB7A8;text-decoration-thickness:3px}
.gv-st-offer-line{margin:0;max-width:520px;font-size:16.5px;line-height:1.5;color:#E8E3D6}
.gv-st-offer-a{position:relative;align-self:flex-start;font-size:16px}
.gv-st-offer-x{cursor:default}
.gv-st-offer-btn{position:relative;z-index:1;align-self:flex-start}
.gv-st-plus{font-size:.38em;font-weight:900;letter-spacing:-0.01em;color:#F2D27A;text-transform:none;align-self:center}
.gv-st-new{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:8px;background:#F2D27A;color:#1C1410;font-size:11.5px;font-weight:900;letter-spacing:.12em;text-transform:uppercase}
@media (max-width:639px){.gv-st-offer{padding:24px}}

.gv-st-grid4{display:grid;grid-template-columns:1fr;gap:20px}
@media (min-width:640px){.gv-st-grid4{grid-template-columns:1fr 1fr}}
@media (min-width:1100px){.gv-st-grid4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.gv-st-grid3{display:grid;grid-template-columns:1fr;gap:20px}
@media (min-width:900px){.gv-st-grid3{grid-template-columns:repeat(3,minmax(0,1fr))}}

.gv-st-pc{display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:#161815;border:1px solid #2A2D27;min-width:0}
.gv-st-pc-img{position:relative;height:180px;background:#22251F}
.gv-st-pc-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,15,13,0.05) 30%,rgba(14,15,13,0.85) 100%)}
.gv-st-pc-tag{position:absolute;top:14px;left:14px}
.gv-st-pc-name{position:absolute;left:18px;right:18px;bottom:14px;margin:0;font-size:24px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:#FFFFFF;overflow-wrap:break-word}
.gv-st-pc-body{display:flex;flex-direction:column;justify-content:space-between;gap:18px;flex:1;padding:18px}
.gv-st-pc-line{margin:0;font-size:15.5px;line-height:1.5;color:#BDB7A8}
.gv-st-pc-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:14px;border-top:1px solid #2A2D27}
.gv-st-price{font-size:14.5px;color:#BDB7A8}
.gv-st-price b{font-size:20px;font-weight:900;color:#F6F2E8;font-variant-numeric:tabular-nums}
.gv-st-price-skel{display:inline-block;width:96px;height:22px;border-radius:6px;background:#22251F}
.gv-st-linkbtn{display:inline-flex;align-items:center;min-height:44px;font-size:15.5px;background:none;border:none;padding:0;cursor:pointer;font-family:inherit}
.gv-st-dc{display:flex;flex-direction:column;justify-content:space-between;gap:22px;padding:24px;min-width:0}
.gv-st-dc-name{margin:0;min-height:2.2em;font-size:24px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:#F6F2E8}
.gv-st-dc .gv-st-pc-foot{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:12px}
`;
