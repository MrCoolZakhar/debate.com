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
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { MotionPlacards } from '@/components/store/MotionPlacards';
import { ChristmasPresents } from '@/components/store/ChristmasPresents';
import { CHRISTMAS_SALE_KEY, XMAS_GREEN, XmasDecor, XmasLights } from '@/components/store/christmasStore';
import { Gift } from 'lucide-react';
import { openGiftPopup } from '@/lib/giftVouchers';
import { openAdventCalendar, todayDoor } from '@/lib/advent';
import { ComingSoon, Countdown, HeroScrollCue, Skel, StoreBar, StoreSectionHead, WaitlistButton, type WaitlistItem } from '@/components/store/storeKit';
import OrganiserConferencePicker, { type OrganiserAction } from '@/components/store/OrganiserConferencePicker';
import { openAuth } from '@/lib/authModal';
import { formatUsd } from '@/lib/creditPricing';
import { unlimitedPricing } from '@/lib/payments';
import { openCreditsPopup, openUnlimitedPopup } from '@/lib/purchasePopup';
import { saleEndLabel, useRunningSale, useStoreSaleKnown } from '@/lib/storeSale';
import { supabase } from '@/lib/supabase';
import { isUnlimited, useUnlimitedStatus } from '@/lib/unlimitedStatus';
import { PLACEMENTS, type Placement, type PlacementPrice } from '@/app/manage/[slug]/store/storeApi';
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

/** "25" "credits a week" when a week is the natural unit, else "1" "credit a day" (the conference Store's priceLine rule). */
function spotlightUnit(p: PlacementPrice | undefined): { n: string; unit: string } | null {
  if (!p) return null;
  if (p.day_price * 7 > p.week_price) return { n: p.week_price.toLocaleString('en-US'), unit: p.week_price === 1 ? 'credit a week' : 'credits a week' };
  return { n: p.day_price.toLocaleString('en-US'), unit: p.day_price === 1 ? 'credit a day' : 'credits a day' };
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

// ── The page ────────────────────────────────────────────────────────────────

export default function StoreClient() {
  const sale = useRunningSale();
  // Until store_sale_now() answers, neither look is drawn (prompt 94: no flash of the plain Store).
  const known = useStoreSaleKnown();
  const { prices, promoFrom } = useStorePrices();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const onUnlimited = isUnlimited(useUnlimitedStatus());
  // Kept here, not in the pop-up: a Job Board top-up retries after the pop-up has closed.
  const jobTopUp = useJobTopUp();
  const [pick, setPick] = useState<Pick | null>(null);

  const organiser = useCallback((p: Pick) => {
    if (!userId) { writePendingPick(p); openAuth({}); return; }
    setPick(p);
  }, [userId]);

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

  const yearlyCents = unlimitedPricing(null).yearly * 100;
  const firstCents = sale?.unlimited_year_first_cents ?? null;
  const saleYear = firstCents !== null && firstCents < yearlyCents;
  const yearPrice = formatUsd(saleYear ? firstCents : yearlyCents);
  const yearlyPrice = formatUsd(yearlyCents);
  const bogo = !!sale?.credits_bogo;
  const ends = sale ? saleEndLabel(sale.ends_at) : '';
  // Motion to Gift (prompt 15): the Christmas look, copy and offer cards; every other sale draws as before.
  const xmas = sale?.key === CHRISTMAS_SALE_KEY;
  const door = xmas ? todayDoor() : null;

  const spot: { key: Placement; name: string; img: string; line: string }[] = [
    { key: 'homepage', name: 'Homepage', img: '/onboarding/hall-01.jpg', line: 'The first conference everyone sees on Gavelling.' },
    { key: 'explore', name: 'Explore', img: '/onboarding/globe-01.jpg', line: 'First in the search delegates use to choose.' },
    { key: 'region', name: 'Region', img: '/onboarding/city-01.jpg', line: 'Top of the page for one region.' },
    { key: 'country', name: 'Country', img: '/onboarding/podium-01.jpg', line: 'Top of the page for one country.' },
  ];
  const spotSorted = PLACEMENTS.map((k) => spot.find((s) => s.key === k)!).filter(Boolean);

  const tickerPhrase = xmas
    ? 'Give MUN · Buy a year, give a year · Gift credits to your delegation · A new door every day · Merry Crisis on the 24th · '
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
                <button type="button" className="gv-s-btn gv-s-big gv-s-outline" onClick={() => openUnlimitedPopup({ plan: 'yearly' })}>Buy a year, give a year</button>
              </div>
              {door !== null && (
                <div className="gv-xmas-advent">
                  <Gift size={22} strokeWidth={1.6} color="#F2D27A" aria-hidden style={{ flexShrink: 0 }} />
                  <p><b>Advent calendar.</b> A new door every day until the 24th.</p>
                  <button type="button" className="gv-xmas-advent-btn" onClick={() => openAdventCalendar()}>Open door {door}</button>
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
                  <span className="gv-s-label">Gavelling Unlimited · Yearly</span>
                  <span id="gv-st-unl" className="gv-s-caps gv-st-offer-t">
                    {yearPrice}
                    <span className="gv-st-plus">+ one to give</span>
                  </span>
                  <span className="gv-st-offer-line">Unlimited applications, guides and MUN for a year, plus a second year wrapped for a friend.</span>
                </span>
                <button type="button" className="gv-s-btn gv-s-cream gv-st-offer-btn" onClick={goUnlimited}>{onUnlimited ? "You're on Unlimited" : 'Go Unlimited'}</button>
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
          <button type="button" className="gv-st-offer gv-st-offer-photo" onClick={goUnlimited}>
            <Image src="/onboarding/hall-01.jpg" alt="" fill sizes="(max-width: 1023px) 100vw, 50vw" style={{ objectFit: 'cover' }} />
            <span className="gv-st-offer-glass" aria-hidden />
            <span className="gv-st-offer-in">
              {!known ? (
                <>
                  <Skel w={220} h={13} />
                  <Skel w="40%" h={52} />
                  <Skel w="85%" h={18} />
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
            <span className="gv-s-a gv-st-offer-a">{onUnlimited ? "You're on Unlimited" : 'Go Unlimited'}</span>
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
            <PhotoCard name="Apply" img="/landing/podium-speaker.jpg" line="Apply to any conference. Turned down? The credit comes back." price={<Price n="1" unit="credit" />} action={<Link href="/conferences/explore" className="gv-s-a gv-st-linkbtn">Explore</Link>} />
            <PhotoCard name="Premium Guides" img="/onboarding/campus-01.jpg" line="Unlock one guide forever." price={<Price n="1" unit="credit each" />} action={<Link href="/guides" className="gv-s-a gv-st-linkbtn">See guides</Link>} />
            {/* Live since prompt 15 (owner: "credits don't cost a credit"): no price, the gift pop-up. */}
            <PhotoCard name="Gift Credits" img="/onboarding/handshake-01.jpg" fresh line="Send credits to a friend or your whole delegation." price={null} action={<button type="button" className="gv-s-btn gv-s-small gv-s-cream" onClick={() => openGiftPopup({ kind: 'credits', amount: 1 })}>Gift a credit</button>} />
            <PhotoCard name="MUN Archive" img="/onboarding/hall-02.jpg" soon line="Every conference, award and paper you have done, in one place." price={<span aria-hidden />} action={<Waitlist item="mun_archive" />} />
          </div>
        </section>

        {/* ── Marketing and visibility ── */}
        <section aria-labelledby="gv-st-mkt" className="gv-st-mkt">
          <StoreSectionHead id="gv-st-mkt" title="Marketing and visibility" line="Put your conference in front of people who are choosing one" />
          <div className="gv-st-grid4">
            {spotSorted.map((s) => {
              const u = spotlightUnit(prices[s.key]);
              const eyebrow = u ? `${s.name} Spotlight · ${u.n} ${u.unit}` : `${s.name} Spotlight`;
              return (
                <PhotoCard
                  key={s.key}
                  name={s.name}
                  img={s.img}
                  line={s.line}
                  price={u ? <Price n={u.n} unit={u.unit} /> : <span className="gv-st-price-skel" aria-hidden />}
                  action={<OrganiserButton label="Book" variant="link" onClick={() => organiser({ action: { kind: 'spotlight', placement: s.key }, eyebrow })} />}
                />
              );
            })}
          </div>
          <div className="gv-st-grid3" style={{ marginTop: 20 }}>
            <DarkCard
              name="Job Board Promotion"
              line="Your chair and staff roles first on the Job Board and in job alerts."
              price={promoFrom !== null ? <Price n={`From ${promoFrom.toLocaleString('en-US')}`} unit={promoFrom === 1 ? 'credit' : 'credits'} /> : <span className="gv-st-price-skel" aria-hidden />}
              action={<OrganiserButton label="Pick a listing" variant="button" onClick={() => organiser({ action: { kind: 'jobs' }, eyebrow: promoFrom !== null ? `Job Board Promotion · From ${promoFrom} ${promoFrom === 1 ? 'credit' : 'credits'}` : 'Job Board Promotion' })} />}
            />
            <DarkCard name="Social Media Feature" line="A post or story about your conference on our Instagram and LinkedIn." price={<ComingSoon />} action={<Waitlist item="social_feature" />} />
            <DarkCard name="Email Feature" line="Your conference in front of our whole mailing list." price={<ComingSoon />} action={<Waitlist item="email_feature" />} />
          </div>
        </section>

        {/* ── For organisers ── */}
        <section aria-labelledby="gv-st-org">
          <StoreSectionHead id="gv-st-org" title="For organisers" line="Paid from your conference's credits" />
          <div className="gv-st-grid3">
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
.gv-st-dc-name{margin:0;font-size:24px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:#F6F2E8}
`;
