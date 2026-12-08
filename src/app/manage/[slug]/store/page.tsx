'use client';

// /manage/[slug]/store — the Conference Store. Conference credits buy
// Gavelling Spotlights, delegate sponsorship, email packs and bundles.
// Four tabs (gift 14, 6 Dec 2026): Marketing and visibility (the default), Delegate Sponsorship, Emails and
// Your purchases, in ?tab=; ?open=email|instagram|bundle:<kind>|spotlight:<placement> opens the marketing order
// on that pack on arrival, then leaves the URL. Every marketing card opens the order pop-up (prompt 52,
// order/OrderPopup.tsx): pick, set up now or later, add more, pay once. Every marketing price and bundle comes from marketing_catalog. The
// page is thin: data in storeApi.ts, the look in storeKit.tsx, the pop-ups in
// SpotlightPopup / SponsorshipPopup / EmailsPopup, the list in YourSpotlights.
// A person without Store access is stopped by the manage layout (SECTION_PERMS
// store) before this renders; my_store answering can_use:false shows the
// same sentence as a backstop.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Gift, Mail, Megaphone, Store } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import { NEU, NEU_GRADIENTS, OUTFIT, NeuIconDisc } from '@/components/neu';
import { GoldWord } from '@/components/BrandHeading';
import { InfoHint } from '../settings/applicationsUi';
import { PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import {
  authedClient, bundleFromCatalog, bundleParts, credits as creditsWord, messageOf, PLACEMENTS, priceLine, readStoreState,
  useStoreData, type BundleDef, type Placement, type StoreAnswer, type StoreState,
} from './storeApi';
import { Balances, Big, SalePrice, StoreCard, STORE_CSS, TransferDialog, INK_SOFT } from './storeKit';
import { fetchMarketingCatalog, salePrice, type Entitlement, type MarketingCatalog } from '@/lib/marketing';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import InstagramPopup from './InstagramPopup';
import MarketingEmailPopup from './MarketingEmailPopup';
import YourAnnouncements from './YourAnnouncements';
import YourSocialOrders from './YourSocialOrders';
import SpotlightPopup from './SpotlightPopup';
import { PopupOfferDialog } from './SpotlightPopupEditor';
import SponsorshipPopup from './SponsorshipPopup';
import EmailsPopup from './EmailsPopup';
import YourSpotlights from './YourSpotlights';
import YourPurchases from './YourPurchases';
import OrderPopup, { type OrderStart, type SpotlightRequest } from './order/OrderPopup';
import OrderButton from './order/OrderButton';
import { releaseOrderHolds, useMarketingOrder, withoutHolds } from '@/lib/marketingOrder';
import EmailPacks from './EmailPacks';
import JobBoardStoreCard from './JobBoardStoreCard';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { useOrganiserVisit } from '@/lib/organiserVisits';

// Pictures from the site's own library for now; public/store/<placement>.jpg
// would be the owner's replacements (see the report).
const PHOTOS: Record<Placement, { src: string; position: string }> = {
  homepage: { src: '/landing/podium-speaker.jpg', position: '30% 45%' },
  explore: { src: '/onboarding/globe-01.jpg', position: '50% 55%' },
  region: { src: '/onboarding/city-01.jpg', position: '50% 50%' },
  country: { src: '/onboarding/hall-01.jpg', position: '52% 62%' },
};
const BUNDLE_PHOTOS: Record<string, { src: string; position: string }> = {
  boost: { src: '/onboarding/podium-01.jpg', position: '46% 42%' },
  local_boost: { src: '/onboarding/campus-01.jpg', position: '50% 50%' },
  quick_boost: { src: '/onboarding/lecture-01.jpg', position: '50% 50%' },
  campaign: { src: '/landing/organiser-desk.jpg', position: '50% 50%' },
  launch: { src: '/onboarding/handshake-01.jpg', position: '50% 50%' },
  serious_campaign: { src: '/onboarding/justice-01.jpg', position: '50% 35%' },
  everything: { src: '/onboarding/hall-02.jpg', position: '50% 50%' },
};
const BUNDLE_PHOTO_FALLBACK = { src: '/onboarding/hall-01.jpg', position: '50% 50%' };

type Tab = 'marketing' | 'sponsorship' | 'emails' | 'purchases';
const TABS: { key: Tab; label: string }[] = [
  { key: 'marketing', label: 'Marketing and visibility' },
  { key: 'sponsorship', label: 'Delegate Sponsorship' },
  { key: 'emails', label: 'Emails' },
  { key: 'purchases', label: 'Your purchases' },
];

const PAGE_CSS = `
.gv-st-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 0 26px;padding:4px;border-radius:14px;background:rgba(27,56,40,0.06);width:max-content;max-width:100%}
.gv-st-tabs::-webkit-scrollbar{display:none}
.gv-st-tab{flex:none;min-height:42px;padding:0 16px;border-radius:10px;border:none;background:transparent;color:#5A5046;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
.gv-st-tab[aria-selected="true"]{background:#FFFFFF;color:#1C1410;box-shadow:0 1px 0 rgba(27,56,40,0.08),0 6px 16px -10px rgba(27,56,40,0.5)}
.gv-st-tab:focus{outline:none}
.gv-st-tab:focus-visible{outline:2px solid #1B3828;outline-offset:2px}
.gv-st-tartan{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 18px;border-radius:16px;color:#FFF8EE;font-size:14px;font-weight:700;
  background:repeating-linear-gradient(0deg,rgba(238,217,138,.16) 0 3px,transparent 3px 22px),repeating-linear-gradient(90deg,rgba(158,42,43,.42) 0 5px,transparent 5px 22px),#1E5A3A}
.gv-st-tartan.quiet{opacity:.78;font-weight:600}
.gv-st-tartan b{font-variant-numeric:tabular-nums;color:#EED98A;margin-left:auto}
.gv-st-wide{display:grid;grid-template-columns:1fr;gap:14px}
.gv-st-wide .gv-st-product-img{aspect-ratio:16/6}
.gv-st-wide .gv-st-product-line{padding:0 16px 14px;background:#FFFFFF;font-size:13.5px;line-height:1.5;color:#5A5046}
.gv-st-bundles{display:grid;grid-template-columns:1fr;gap:14px}
.gv-st-ready{display:flex;flex-direction:column;gap:10px}
.gv-st-ready ul{margin:0;padding:0 0 0 2px;list-style:none;display:flex;flex-direction:column;gap:6px}
.gv-st-ready li{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600}
@media (min-width:700px){.gv-st-wide{grid-template-columns:1fr 1fr}.gv-st-bundles{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:1100px){.gv-st-bundles{grid-template-columns:repeat(4,minmax(0,1fr))}.gv-st-bundles .span2{grid-column:span 2}}
`;

/** "3 days 4 hours" until the gift 14 discount closes; re-read every minute. */
function useCountdown(endsAt: string | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [endsAt]);
  const end = endsAt ? Date.parse(endsAt) : NaN;
  if (!Number.isFinite(end)) return '';
  const left = Math.max(0, end - now);
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  return d > 0 ? `${d} ${d === 1 ? 'day' : 'days'} ${h} ${h === 1 ? 'hour' : 'hours'}` : `${h}h ${String(m).padStart(2, '0')}m`;
}

/** What the gift 14 discount was used on, in words (F9): by the used kind's prefix. */
function usedOnWords(kind: string | null, catalog: MarketingCatalog | null): string {
  if (!kind) return 'a marketing purchase';
  if (kind.startsWith('social_')) {
    const label = catalog?.social.find((x) => x.package === kind.slice(7))?.label;
    return label ? `an Instagram ${label.toLowerCase()}` : 'a marketing purchase';
  }
  if (kind.startsWith('bundle_')) {
    const label = catalog?.bundles.find((x) => x.kind === kind.slice(7))?.label;
    return label ? `the ${label} bundle` : 'a marketing purchase';
  }
  if (kind.startsWith('email_')) {
    const scope = kind.slice(6);
    return scope === 'city' ? 'an email to your city' : scope === 'country' ? 'an email to your country' : scope === 'world' ? 'an email to the whole world' : 'a marketing purchase';
  }
  if (kind.startsWith('spotlight_')) {
    const pl = kind.slice(10);
    return pl === 'homepage' ? 'a Homepage spotlight' : pl === 'explore' ? 'an Explore spotlight' : pl === 'region' ? 'a Region spotlight' : pl === 'country' ? 'a Country spotlight' : 'a marketing purchase';
  }
  return 'a marketing purchase';
}

/** The first email this conference can send, selected when the order opens on Emails. */
function firstEmail(c: MarketingCatalog | null): string | undefined {
  const o = c?.email.find((x) => x.available);
  return o ? `email:${o.scope}` : undefined;
}

function readTab(): Tab {
  if (typeof window === 'undefined') return 'marketing';
  const t = new URLSearchParams(window.location.search).get('tab');
  return t === 'sponsorship' || t === 'emails' || t === 'purchases' ? t : 'marketing';
}
const PLACEMENT_HINT: Record<Placement, string> = {
  homepage: 'Your conference in the featured row on the gavelling.com homepage, the first page every visitor sees. For reaching people who have not started looking yet.',
  explore: 'Your conference at the top of Explore and in the Conference Spotlight visitors see when they land there. For reaching people at the moment they choose a conference.',
  region: 'First when Explore is filtered to your region. For delegates who already know where they want to go.',
  country: 'First in Explore’s filter for your country. For the delegates most likely to come.',
};

type Popup =
  | { kind: 'transfer' }
  | { kind: 'spotlight'; placement: Placement }
  | { kind: 'bundle'; bundle: BundleDef }
  | { kind: 'sponsorship' }
  | { kind: 'emails'; initial?: '100' | '500' | 'unlimited' }
  | { kind: 'instagram'; entitlement?: Entitlement | null }
  | { kind: 'marketingEmail'; entitlement?: Entitlement | null }
  | { kind: 'order'; start: OrderStart }
  | { kind: 'orderSpotlight'; req: SpotlightRequest }
  | null;

export default function StorePage() {
  const { conference } = useManage();
  // Checklist step "Visit the Store": stamped once per page load, silently.
  useOrganiserVisit(conference?.id, 'store');
  const { data, loading, error, reload } = useStoreData(conference?.id ?? null, conference?.country ?? null);
  const [popup, setPopup] = useState<Popup>(null);
  // After a Country or Region booking: "Add your pop-up" (29 Sep 2026).
  const [popupOffer, setPopupOffer] = useState<{ purchaseId: string; placements: Placement[] } | null>(null);
  const [state, setState] = useState<StoreState | null>(null);
  const shown = state ?? data.state;

  const [backText, setBackText] = useState('');
  const [backBusy, setBackBusy] = useState(false);
  const [backErr, setBackErr] = useState('');
  const [backOpen, setBackOpen] = useState(false);
  // Bumped after any purchase, so the email packs list re-reads.
  const [packsKey, setPacksKey] = useState(0);
  const [tab, setTabState] = useState<Tab>('marketing');
  const [catalog, setCatalog] = useState<MarketingCatalog | null>(null);
  const confId = conference?.id ?? null;
  const order = useMarketingOrder(confId);

  const loadCatalog = useCallback(async () => {
    if (!confId) return null;
    try {
      const c = await fetchMarketingCatalog(confId);
      setCatalog(c);
      return c;
    } catch {
      return null;
    }
  }, [confId]);

  const afterBuy = useCallback((a?: StoreAnswer) => {
    const s = a ? readStoreState(a) : null;
    if (s) setState(s);
    refreshCreditsEverywhere();
    setPacksKey(k => k + 1);
    void loadCatalog();
    void reload().then(() => setState(null));
  }, [reload, loadCatalog]);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', t);
    replaceUrlInPlace(url.pathname + url.search + url.hash);
  }, []);

  // The tab from ?tab=, and ?open= once the catalogue is read (then it leaves the URL).
  useEffect(() => { setTabState(readTab()); }, []);
  useEffect(() => {
    if (!confId) return undefined;
    let cancelled = false;
    void loadCatalog().then((c) => {
      if (cancelled || !c) return;
      const url = new URL(window.location.href);
      const open = url.searchParams.get('open');
      if (!open) return;
      // Every deep link opens the marketing order on that pack (prompt 52).
      if (open === 'email') setPopup({ kind: 'order', start: { chip: 'email', select: firstEmail(c) } });
      else if (open === 'instagram') setPopup({ kind: 'order', start: { chip: 'social', select: 'social:post' } });
      else if (open === 'bundle' || open.startsWith('bundle:')) {
        const b = c.bundles.find((x) => x.kind === open.slice(7));
        setPopup({ kind: 'order', start: { chip: 'bundle', select: b ? `bundle:${b.kind}` : undefined } });
      } else if (open === 'spotlight' || open.startsWith('spotlight:')) {
        const pl = open.slice(10) as Placement;
        setPopup({ kind: 'order', start: { chip: 'spotlight', select: PLACEMENTS.includes(pl) ? `spotlight:${pl}` : undefined } });
      }
      url.searchParams.delete('open');
      replaceUrlInPlace(url.pathname + url.search + url.hash);
    });
    return () => { cancelled = true; };
  }, [confId, loadCatalog]);

  const sale = catalog?.sale ?? null;
  const countdown = useCountdown(sale?.open ? sale.ends_at : null);

  const sendBack = async () => {
    if (!conference || !shown || backBusy) return;
    const qty = Math.max(1, Math.min(shown.sponsorship.available, parseInt(backText, 10) || 0));
    setBackBusy(true);
    setBackErr('');
    try {
      const client = await authedClient();
      const { data: d, error: e } = await client.rpc('store_remove_sponsorship', { p_conf: conference.id, p_qty: qty });
      if (e) throw e;
      const a = d as StoreAnswer;
      const next = readStoreState(a);
      if (!next) { setBackErr(messageOf(a, 'Those credits could not be sent back.')); return; }
      notifyOk(`${creditsWord(qty)} back in conference credits.`, 'store');
      setBackOpen(false);
      setBackText('');
      afterBuy(a);
    } catch (err2) {
      setBackErr(friendlyError(err2, 'Those credits could not be sent back.'));
    } finally {
      setBackBusy(false);
    }
  };

  if (!conference) return null;

  const email = data.email;
  const emailCap = email ? (email.unlimited ? null : email.free + email.extra) : null;
  const emailPct = email && emailCap ? Math.min(100, Math.round((email.used / emailCap) * 100)) : 0;

  return (
    <div className="gv-st px-6 md:px-10 py-8">
      <style>{STORE_CSS + PAGE_CSS}</style>
      {popup ? <style>{PURCHASE_CSS}</style> : null}

      <div className="flex items-start justify-between gap-4 flex-wrap mb-7">
        <div className="flex items-center gap-3.5">
          <NeuIconDisc gradient={NEU_GRADIENTS.gold} icon={Store} emoji="Shopping bags" size={46} />
          <div>
            <p className="mb-1" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', color: NEU.deepGold, textTransform: 'uppercase' }}>
              {conference.acronym} · Store
            </p>
            <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 30, color: NEU.ink, letterSpacing: '-0.02em', margin: 0 }}>
              Conference <GoldWord tone="light">Store</GoldWord>
            </h1>
          </div>
        </div>
        {shown && shown.can_use && (
          <div className="flex items-center gap-3 flex-wrap">
          <OrderButton count={order.items.length} onOpen={() => setPopup({ kind: 'order', start: { step: 'more' } })} />
          <Balances
            state={shown}
            onTransfer={() => setPopup({ kind: 'transfer' })}
            onAdd={(where) => openCreditsPopup({
              context: 'organizer',
              destination: { conferenceId: conference.id, initial: where },
              onComplete: () => afterBuy(),
            })}
          />
          </div>
        )}
      </div>

      {loading && !shown ? (
        <p className="gv-st-quiet" aria-live="polite">Reading your Store</p>
      ) : error && !shown ? (
        <p className="gv-st-err" role="alert">{error} <button type="button" className="gv-st-link" onClick={() => { void reload(); }}>Try again</button></p>
      ) : shown && !shown.can_use ? (
        <p className="gv-st-quiet">Your organizer role for this conference doesn&apos;t include the Store. Ask the conference owner to grant it.</p>
      ) : shown ? (
        <>
          <div className="gv-st-tabs" role="tablist" aria-label="Store sections">
            {TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="gv-st-tab" onClick={() => setTab(t.key)}>{t.label}</button>
            ))}
          </div>

          {tab === 'marketing' ? (
        <div className="flex flex-col gap-8">
          {/* Gift 14: 75% off one marketing purchase for this conference. */}
          {sale?.open ? (
            <div className="gv-st-tartan" role="note">
              <Gift size={18} strokeWidth={1.8} aria-hidden />
              <span>Gift 14: 75% off one marketing purchase for this conference, until 24 December</span>
              {countdown ? <b>{countdown} left</b> : null}
            </div>
          ) : sale?.used && sale.live ? (
            <div className="gv-st-tartan quiet" role="note">
              <Gift size={18} strokeWidth={1.8} aria-hidden />
              <span>Your 75% off was used on {usedOnWords(sale.used_kind, catalog)}</span>
            </div>
          ) : null}

          {/* What a bundle left to use: the email and the Instagram pieces. */}
          {catalog && catalog.entitlements.length > 0 ? (() => {
            const ent = catalog.entitlements;
            const firstEmail = ent.find((e) => e.kind === 'email') ?? null;
            const firstSocial = ent.find((e) => e.kind === 'social') ?? null;
            return (
              <StoreCard title={`Ready to use from your ${ent[0].source_label ?? 'bundle'} bundle`} hint="Your bundle included these. Use them whenever you are ready: each is free and used once.">
                <div className="gv-st-ready">
                  <ul>
                    {ent.map((e) => (
                      <li key={e.id}>
                        <Check size={14} strokeWidth={3} aria-hidden />
                        {e.kind === 'email'
                          ? (e.scope === 'world' ? 'An email to the whole world' : e.scope === 'country' ? 'An email to your country' : 'An email to your city')
                          : `${e.items_text ? e.items_text.charAt(0).toUpperCase() + e.items_text.slice(1) : 'Instagram pieces'} on Instagram`}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2">
                    {firstEmail && catalog.demo ? (
                      <span className="gv-st-quiet" style={{ alignSelf: 'center' }}>Demo conferences cannot send emails</span>
                    ) : firstEmail ? <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setPopup({ kind: 'marketingEmail', entitlement: firstEmail })}>Write the email</button> : null}
                    {firstSocial ? <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setPopup({ kind: 'instagram', entitlement: firstSocial })}>Order the Instagram pieces</button> : null}
                  </div>
                </div>
              </StoreCard>
            );
          })() : null}

          {/* Spotlight */}
          <section aria-labelledby="gv-st-spot">
            <div className="flex items-center gap-2">
              <h2 id="gv-st-spot" className="gv-st-sec">Gavelling Spotlight</h2>
              <InfoHint label="About Gavelling Spotlight" text="A spotlight puts your conference where people are already looking: the homepage, Explore, your region or your country. Booked by the day or the week, with a report of views and clicks." size={16} />
            </div>
            <p className="gv-st-sec-line">Put your conference in front of people who are choosing one</p>
            <div className="gv-st-products">
              {PLACEMENTS.map(p => (
                <button key={p} type="button" className="gv-st-product" onClick={() => setPopup({ kind: 'order', start: { chip: 'spotlight', select: `spotlight:${p}` } })} aria-label={`${p} spotlight, ${priceLine(data.prices[p])}`}>
                  <div className="gv-st-product-img">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={PHOTOS[p].src} alt="" style={{ objectPosition: PHOTOS[p].position }} loading="lazy" />
                    <span className="gv-st-product-scrim" aria-hidden />
                    <span className="gv-st-product-name">{p}</span>
                    <span className="gv-st-product-hint" onClick={(e) => e.stopPropagation()}><InfoHint label={`About the ${p} spotlight`} text={PLACEMENT_HINT[p]} size={20} /></span>
                  </div>
                  <div className="gv-st-product-foot">
                    <span className="gv-st-product-price">
                      {data.prices[p] ? (() => {
                        const pr = data.prices[p];
                        const week = pr.day_price * 7 > pr.week_price;
                        const full = week ? pr.week_price : pr.day_price;
                        const now = sale?.open ? salePrice(full, sale) : full;
                        return <SalePrice price={now} credits={full} unit={`${now === 1 ? 'credit' : 'credits'} ${week ? 'a week' : 'a day'}`} size={15} />;
                      })() : priceLine(data.prices[p])}
                    </span>
                    <span className="gv-st-link" aria-hidden>Book</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Email and Instagram packs */}
          {catalog ? (
            <section aria-labelledby="gv-st-mkt">
              <h2 id="gv-st-mkt" className="gv-st-sec">Email and Instagram</h2>
              <p className="gv-st-sec-line">Tell thousands of MUNers about your conference</p>
              <div className="gv-st-wide">
                {([
                  { key: 'email', name: 'Email packs', icon: Mail, src: '/store/email-packs.jpg', line: 'A newsletter about your conference to thousands of MUNers, in your city, your country or the whole world.', hint: 'Gavelling sends a newsletter about your conference to MUNers who chose to hear about conferences. Our team checks every email before it goes out.', offers: catalog.email },
                  { key: 'instagram', name: 'Instagram packs', icon: Megaphone, src: '/store/instagram-packs.jpg', line: 'A story, post or reel about your conference on our Instagram, designed with you.', hint: 'A story, a post or a reel about your conference on Gavelling\u2019s Instagram. We design every piece with you and agree the date it goes up.', offers: catalog.social },
                ] as const).map((t) => {
                  const lowest = [...t.offers].sort((a, b) => a.price - b.price)[0];
                  return (
                    <button key={t.key} type="button" className="gv-st-product" onClick={() => setPopup({ kind: 'order', start: t.key === 'email' ? { chip: 'email', select: firstEmail(catalog) } : { chip: 'social', select: 'social:post' } })} aria-label={t.name}>
                      <div className="gv-st-product-img">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.src} alt="" loading="lazy" />
                        <span className="gv-st-product-scrim" aria-hidden />
                        <span className="gv-st-product-name">{t.name}</span>
                        <span className="gv-st-product-hint" onClick={(e) => e.stopPropagation()}><InfoHint label={`About ${t.name.toLowerCase()}`} text={t.hint} size={20} /></span>
                      </div>
                      <p className="gv-st-product-line" style={{ margin: 0, paddingTop: 12 }}>{t.line}</p>
                      <div className="gv-st-product-foot">
                        <span className="gv-st-product-price">
                          {lowest ? <SalePrice price={lowest.price} credits={lowest.credits} unit={lowest.price === 1 ? 'credit' : 'credits'} prefix="From" size={15} /> : '…'}
                        </span>
                        <span className="gv-st-link" aria-hidden>Choose</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Bundles, from the catalogue, cheapest first. */}
          {catalog ? (
            <section aria-labelledby="gv-st-bundles">
              <div className="flex items-center gap-2">
                <h2 id="gv-st-bundles" className="gv-st-sec">Bundles</h2>
                <InfoHint label="About bundles" text="Spotlights, emails and Instagram pieces together, for less than their separate prices. Boost and Local Boost can be cancelled up to 2 days before they start; the others cannot be cancelled." size={16} />
              </div>
              <p className="gv-st-sec-line">Everything together, for less</p>
              <div className="gv-st-bundles">
                {catalog.bundles.filter((b) => b.group === 'full' || b.group === 'visibility').map((cb) => {
                  const b = bundleFromCatalog(cb);
                  const photo = BUNDLE_PHOTOS[b.kind] ?? BUNDLE_PHOTO_FALLBACK;
                  return (
                    <button key={b.kind} type="button" className={`gv-st-bundle${b.best ? ' span2' : ''}`} data-best={b.best || undefined} onClick={() => setPopup({ kind: 'order', start: { chip: 'bundle', select: `bundle:${b.kind}` } })} aria-label={`${b.name} bundle, ${b.price} credits`}>
                      <div className="gv-st-bundle-img">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo.src} alt="" style={{ objectPosition: photo.position }} loading="lazy" />
                        <span className="gv-st-product-scrim" aria-hidden />
                        {b.best && <span className="gv-st-flag">Best value</span>}
                        <span className="gv-st-product-name">{b.name}</span>
                      </div>
                      <div className="gv-st-bundle-body">
                        <p className="gv-st-bundle-price" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <SalePrice price={b.price} credits={b.credits} unit="credits" size={26} wasSize={14} />
                          {b.alone ? <span style={{ fontSize: 12.5 }}>{b.alone} credits if bought one by one</span> : null}
                        </p>
                        <ul className="gv-st-bundle-list">
                          {bundleParts(b).map((pt) => (
                            <li key={pt}><Check size={14} strokeWidth={3} aria-hidden />{pt}</li>
                          ))}
                        </ul>
                        <span style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 11, fontStyle: 'italic', color: INK_SOFT }}>{b.cancellable ? '' : 'Non-refundable'}</span>
                          <span className="gv-st-link" aria-hidden>Choose</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Promote on the Job Board: its own full-width section (24 Nov 2026). */}
          <JobBoardStoreCard conferenceId={conference.id} slug={conference.slug} onChanged={() => afterBuy()} />
        </div>
          ) : tab === 'sponsorship' ? (
          <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
            <StoreCard
              title="Delegate Sponsorship"
              line="Your conference pays applicants' credit, so applying is free for them"
              hint="Conference credits set aside to cover your applicants' Gavelling credit. Delegates, head delegates, faculty advisors and observers apply for free, your page carries the Credit sponsored heart, and Explore lists you under that filter. A rejected or withdrawn applicant's credit comes back."
            >
              <div className="flex flex-wrap gap-x-8 gap-y-3 mb-4">
                <Big n={shown.sponsorship.available} cap={shown.sponsorship.available === 1 ? 'applicant covered' : 'applicants covered'} />
                <Big n={shown.sponsorship.used} cap="used so far" />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setPopup({ kind: 'sponsorship' })}>Add credits</button>
                {shown.sponsorship.available > 0 && !backOpen && (
                  <button type="button" className="gv-st-link" onClick={() => { setBackOpen(true); setBackText(String(shown.sponsorship.available)); }}>Send unused credits back</button>
                )}
              </div>
              {backOpen && (
                <div className="mt-4 pt-4" style={{ borderTop: '1px solid rgba(27,56,40,0.12)' }}>
                  <label htmlFor="gv-st-back" className="gv-st-quiet" style={{ display: 'block', marginBottom: 6 }}>How many to send back to conference credits, up to {shown.sponsorship.available}</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input id="gv-st-back" type="number" inputMode="numeric" min={1} max={shown.sponsorship.available} value={backText} onChange={(e) => setBackText(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} className="gv-st-field" style={{ width: 96, height: 44, fontSize: 17 }} />
                    <button type="button" className="gv-st-btn gv-st-outline" disabled={backBusy || !(parseInt(backText, 10) > 0)} onClick={() => { void sendBack(); }}>{backBusy ? 'Sending' : 'Send back'}</button>
                    <button type="button" className="gv-st-link" onClick={() => { setBackOpen(false); setBackErr(''); }}>Keep them</button>
                  </div>
                  {backErr ? <p className="gv-st-err" role="alert">{backErr}</p> : null}
                </div>
              )}
            </StoreCard>

          </div>
          ) : tab === 'emails' ? (
          <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
            <StoreCard
              title="Emails"
              line="Designed emails to your applicants from the email builder"
              hint="Every conference sends 1,000 bulk emails free from the email builder. Buy more here when you need them. Automatic notifications (confirmations, acceptances, allocations, reminders) are always free and never count."
            >
              {email ? (
                <>
                  <p style={{ margin: '0 0 8px', fontFamily: OUTFIT, fontSize: 15, fontWeight: 700 }}>
                    {email.unlimited
                      ? <>{email.used.toLocaleString('en-US')} sent, <span style={{ color: NEU.deepGold }}>Unlimited</span></>
                      : <>{email.used.toLocaleString('en-US')} of {(emailCap ?? 1000).toLocaleString('en-US')}{email.extra > 0 ? '' : ' free'}</>}
                  </p>
                  <div className="gv-st-meter mb-4" role="meter" aria-valuemin={0} aria-valuemax={emailCap ?? undefined} aria-valuenow={email.used} aria-label="Emails used">
                    <span style={{ width: email.unlimited ? '100%' : `${emailPct}%`, opacity: email.unlimited ? 0.35 : 1 }} />
                  </div>
                  <EmailPacks conferenceId={conference.id} refreshKey={packsKey} onChanged={(a) => afterBuy(a)} />
                </>
              ) : (
                <p className="gv-st-quiet mb-4">Your email count could not be read</p>
              )}
              <div className="flex flex-wrap gap-2">
                <Link href={`/manage/${conference.slug}/communications`} className="gv-st-btn gv-st-outline">Explore email builder</Link>
                <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setPopup({ kind: 'emails', initial: '500' })}>Buy more</button>
              </div>
            </StoreCard>

          </div>
          ) : (
          <div className="flex flex-col gap-5">
            <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
              <YourSpotlights spotlights={data.spotlights} stats={data.stats} jobPromotions={data.jobPromotions} onChanged={() => afterBuy()} />
              <YourPurchases conferenceId={conference.id} refreshKey={packsKey} />
            </div>
            <StoreCard title="Marketing" line="Your emails to MUNers and your Instagram orders" hint="Every newsletter you asked Gavelling to send about your conference, and every Instagram piece you ordered, with where each one is.">
              <div className="flex flex-col gap-5">
                <YourAnnouncements conferenceId={conference.id} refreshKey={packsKey} />
                <YourSocialOrders conferenceId={conference.id} refreshKey={packsKey} />
              </div>
            </StoreCard>
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 12.5, color: INK_SOFT }}>
              Spotlight prices come from the Store&rsquo;s price list; credits are bought at the site&rsquo;s bundle prices.
            </p>
          </div>
          )}
        </>
      ) : null}

      {popup?.kind === 'transfer' && shown && (
        <TransferDialog conferenceId={conference.id} state={shown} onClose={() => setPopup(null)} onChanged={(s) => { setState(s); afterBuy(); }} />
      )}
      {(popup?.kind === 'spotlight' || popup?.kind === 'bundle') && shown && (
        <SpotlightPopup
          conference={{
            id: conference.id, full_name: conference.full_name, acronym: conference.acronym, banner_url: conference.banner_url,
            country: conference.country, start_date: conference.start_date, end_date: conference.end_date,
            dates_tbd: conference.dates_tbd, is_public: conference.is_public,
          }}
          continent={data.continent}
          prices={data.prices}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          placement={popup.kind === 'spotlight' ? popup.placement : undefined}
          bundle={popup.kind === 'bundle' ? popup.bundle : undefined}
          sale={sale}
          onClose={() => setPopup(null)}
          onBooked={(b) => {
            afterBuy();
            if (b.purchaseId && b.placements.some(p => p === 'country' || p === 'region')) {
              setPopupOffer({ purchaseId: b.purchaseId, placements: b.placements });
            }
          }}
        />
      )}
      {popupOffer && (
        <PopupOfferDialog
          purchaseId={popupOffer.purchaseId}
          placements={popupOffer.placements}
          onClose={() => setPopupOffer(null)}
          onSaved={() => afterBuy()}
        />
      )}
      {popup?.kind === 'sponsorship' && shown && (
        <SponsorshipPopup
          conferenceId={conference.id}
          available={shown.sponsorship.available}
          used={shown.sponsorship.used}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          onClose={() => setPopup(null)}
          onDone={afterBuy}
        />
      )}
      {popup?.kind === 'instagram' && shown && catalog && (
        <InstagramPopup
          conferenceId={conference.id}
          conferenceName={conference.acronym || conference.full_name}
          catalog={catalog}
          entitlement={popup.entitlement ?? null}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          onClose={() => setPopup(null)}
          onOrdered={() => afterBuy()}
          onSeeOrder={() => { setPopup(null); setTab('purchases'); }}
        />
      )}
      {popup?.kind === 'marketingEmail' && shown && catalog && (
        <MarketingEmailPopup
          conference={{ id: conference.id, slug: conference.slug, full_name: conference.full_name, acronym: conference.acronym }}
          catalog={catalog}
          entitlement={popup.entitlement ?? null}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          onClose={() => setPopup(null)}
          onSent={() => afterBuy()}
          onPickBundle={(b) => setPopup({ kind: 'bundle', bundle: bundleFromCatalog(b) })}
        />
      )}
      {popup?.kind === 'order' && shown && catalog && (
        <OrderPopup
          conference={{ id: conference.id, slug: conference.slug, full_name: conference.full_name, acronym: conference.acronym }}
          catalog={catalog}
          prices={data.prices}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          order={order}
          start={popup.start}
          onClose={() => setPopup(null)}
          onSpotlight={(req) => {
            // An item opened again lets its old holds go first, so its own days are free to pick again.
            if (req.initial) { void releaseOrderHolds(req.initial); order.update(withoutHolds(req.initial)); }
            setPopup({ kind: 'orderSpotlight', req });
          }}
          afterBuy={afterBuy}
          onSetUpLater={() => { setPopup(null); setTab('purchases'); }}
        />
      )}
      {popup?.kind === 'orderSpotlight' && shown && (
        <SpotlightPopup
          conference={{
            id: conference.id, full_name: conference.full_name, acronym: conference.acronym, banner_url: conference.banner_url,
            country: conference.country, start_date: conference.start_date, end_date: conference.end_date,
            dates_tbd: conference.dates_tbd, is_public: conference.is_public,
          }}
          continent={data.continent}
          prices={data.prices}
          conferenceCredits={shown.conference_credits}
          yourCredits={shown.your_credits}
          placement={popup.req.placement}
          bundle={popup.req.bundle}
          sale={sale}
          onClose={() => setPopup(null)}
          onBooked={() => { /* order mode books nothing */ }}
          orderMode={{
            initial: popup.req.initial,
            takenDays: popup.req.takenDays,
            message: popup.req.message,
            onAdd: (item) => { order.update(item); setPopup({ kind: 'order', start: { step: 'more' } }); },
            onBack: () => setPopup({ kind: 'order', start: popup.req.initial ? { step: 'more' } : { chip: popup.req.bundle ? 'bundle' : 'spotlight', select: popup.req.bundle ? `bundle:${popup.req.bundle.kind}` : popup.req.placement ? `spotlight:${popup.req.placement}` : undefined } }),
          }}
        />
      )}
      {popup?.kind === 'emails' && shown && (
        <EmailsPopup conferenceId={conference.id} email={email} yourCredits={shown.your_credits} initial={popup.initial} onClose={() => setPopup(null)} onDone={afterBuy} />
      )}
    </div>
  );
}
