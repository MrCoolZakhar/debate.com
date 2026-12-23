'use client';

// The marketing order (prompt 52, 8 Dec 2026; board https://claude.ai/artifact/YYjAiRDbPMCSicct4MCvBx, version A:
// Flow1-Pick, Flow2-Setup, Flow3-More, Flow4-Pay, Flow5-Done). ONE pop-up whose content changes: Pick what you
// want (switching chips keeps everything), Set it up now or later, Add more, Pay once for the whole order
// (marketing_checkout through the Store's useStoreBuy, so a short order tops up and runs once more), then
// Done. Spotlights and bundles need their days and description, so Pick hands over to SpotlightPopup in order
// mode (the page swaps the pop-ups; to the organiser it is one pop-up changing its content). Every price is
// the catalogue's or spotlightPrice / salePrice; the server charges.

import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Clock, Mail, Package, Plus, ShoppingBag, Star } from 'lucide-react';
import { OUTFIT } from '@/components/neu';
import { PurchaseShell, ErrorLine, FOREST, INK, INK_SOFT, IVORY } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { salePrice, type EmailOffer, type MarketingBundle, type MarketingCatalog, type SocialOffer } from '@/lib/marketing';
import {
  finishSetups, isSetUp, newKey, placeOrder, releaseOrderHolds,
  type CheckoutAnswer, type MarketingOrder, type OrderItem, type SetupResult,
} from '@/lib/marketingOrder';
import AnnouncementForm from '../../communications/AnnouncementForm';
import InstagramBrief, { type BriefValue } from '../InstagramBrief';
import { SalePrice, WINE } from '../storeKit';
import {
  bundleFromCatalog, credits as creditsWord, PLACEMENTS, useStoreBuy,
  type BundleDef, type Placement, type PlacementPrice, type StoreAnswer,
} from '../storeApi';
import OrderRail from './OrderRail';
import {
  bundleHasExtras, bundleLine, emailLine, emailTitle, InstagramGlyph, KindIcon, PLACEMENT_NAME, socialLine, socialTitle,
} from './orderKit';

export type OrderChip = 'email' | 'spotlight' | 'social' | 'bundle';
export type OrderStep = 'pick' | 'setup' | 'more' | 'pay' | 'done';

export interface OrderStart {
  step?: 'pick' | 'more' | 'pay' | 'setup';
  chip?: OrderChip;
  /** "email:world", "spotlight:homepage", "social:post", "bundle:launch". */
  select?: string;
  /** The item to set up (step 'setup'). */
  setupKey?: string;
  /** A sentence to show on arrival (a checkout refusal about an email or Instagram item). */
  error?: string;
}

export interface SpotlightRequest {
  placement?: Placement;
  bundle?: BundleDef;
  initial?: OrderItem;
  takenDays?: string[];
  message?: string;
}

const CHIPS: { key: OrderChip; label: string }[] = [
  { key: 'email', label: 'Emails' },
  { key: 'spotlight', label: 'Spotlights' },
  { key: 'social', label: 'Socials' },
  { key: 'bundle', label: 'Bundles' },
];

const CHIP_HEAD: Record<OrderChip, { title: string; line: string }> = {
  email: { title: 'Pick an email', line: 'A newsletter about your conference. Our team checks every email before it goes out' },
  spotlight: { title: 'Pick a spotlight', line: 'Your conference first where people choose one. You pick the days next' },
  social: { title: 'Pick a pack', line: 'We design every piece with you and post it on our Instagram' },
  bundle: { title: 'Pick a bundle', line: 'Spotlights, emails and Instagram together, for less' },
};

const SCOPE_NAME: Record<string, string> = { city: 'Your city', country: 'Your country', world: 'The whole world' };

const titleCase = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

function ChipIcon({ chip, size = 16 }: { chip: OrderChip; size?: number }) {
  if (chip === 'email') return <Mail size={size} strokeWidth={1.5} aria-hidden />;
  if (chip === 'spotlight') return <Star size={size} strokeWidth={1.5} aria-hidden />;
  if (chip === 'bundle') return <Package size={size} strokeWidth={1.5} aria-hidden />;
  return <InstagramGlyph size={size} />;
}

export default function OrderPopup({
  conference, catalog, prices, conferenceCredits, yourCredits, order, start, onClose, onSpotlight, afterBuy, onSetUpLater,
}: {
  conference: { id: string; slug: string; full_name: string; acronym: string | null };
  catalog: MarketingCatalog;
  prices: Record<string, PlacementPrice>;
  conferenceCredits: number;
  yourCredits: number;
  order: MarketingOrder;
  start: OrderStart;
  onClose: () => void;
  /** Hands over to SpotlightPopup in order mode (the page closes this pop-up and opens that one). */
  onSpotlight: (req: SpotlightRequest) => void;
  afterBuy: (a?: StoreAnswer) => void;
  /** Done: close and open Your purchases on the piece that waits (its entitlement), where it is set up. */
  onSetUpLater: (entitlementId?: string) => void;
}) {
  const sale = catalog.sale;
  const name = conference.acronym || conference.full_name;
  const items = order.items;
  const [step, setStep] = useState<OrderStep>(start.step ?? 'pick');
  const [chip, setChip] = useState<OrderChip>(start.chip ?? 'email');
  const [selected, setSelected] = useState<string | null>(start.select ?? null);
  const [setupKey, setSetupKey] = useState<string | null>(start.setupKey ?? null);
  const [err, setErr] = useState(start.error ?? '');
  const [brief, setBrief] = useState<BriefValue | null>(null);
  const [done, setDone] = useState<{ items: OrderItem[]; results: SetupResult[] } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const { busy, run, ownOffer, acceptOwn } = useStoreBuy(yourCredits);

  const bundleOf = (kind: string): MarketingBundle | undefined => catalog.bundles.find((b) => b.kind === kind);
  const setUp = (it: OrderItem) => isSetUp(it, (k) => bundleHasExtras(bundleOf(k)));
  const full = items.reduce((n, it) => n + it.full, 0);
  const total = items.reduce((n, it) => n + it.price, 0);
  const needSetUp = items.filter((it) => !setUp(it)).length;

  // ── Pick ──────────────────────────────────────────────────────────────
  const cityOffer = catalog.email.find((o) => o.scope === 'city');
  const countryOffer = catalog.email.find((o) => o.scope === 'country');
  const spotFull = (p: Placement): { full: number; week: boolean } | null => {
    const pr = prices[p];
    if (!pr) return null;
    const week = pr.day_price * 7 > pr.week_price;
    return { full: week ? pr.week_price : pr.day_price, week };
  };
  const allBundles = catalog.bundles; // the catalogue's order: cheapest first

  type Card = { key: string; name: string; line: string; price: number; full: number; unit: string; disabled?: string };
  const cards: Card[] = useMemo(() => {
    if (chip === 'email') {
      return catalog.email.map((o: EmailOffer) => ({
        key: `email:${o.scope}`, name: SCOPE_NAME[o.scope] ?? o.label, line: emailLine(o), price: o.price, full: o.credits, unit: 'credits',
        disabled: catalog.demo ? 'Demo conferences cannot send emails' : !o.available ? (o.target ?? 'Not available for this conference') : undefined,
      }));
    }
    if (chip === 'spotlight') {
      return PLACEMENTS.flatMap((p) => {
        const f = spotFull(p);
        if (!f) return [];
        const now = salePrice(f.full, sale);
        return [{ key: `spotlight:${p}`, name: PLACEMENT_NAME[p], line: `${PLACEMENT_NAME[p]} Spotlight, you pick the days`, price: now, full: f.full, unit: `${now === 1 ? 'credit' : 'credits'} ${f.week ? 'a week' : 'a day'}` }];
      });
    }
    if (chip === 'social') {
      return catalog.social.map((s: SocialOffer) => ({ key: `social:${s.package}`, name: s.label, line: s.items_text, price: s.price, full: s.credits, unit: 'credits' }));
    }
    return allBundles.map((b) => ({ key: `bundle:${b.kind}`, name: b.label, line: bundleLine(bundleFromCatalog(b)), price: b.price, full: b.credits, unit: 'credits' }));
  // spotFull reads prices and sale, both listed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chip, catalog, prices, sale, allBundles]);

  const pickedCard = cards.find((c) => c.key === selected && !c.disabled) ?? null;
  const pickedName = (() => {
    if (!pickedCard) return '';
    const [k, v] = pickedCard.key.split(':');
    if (k === 'email') { const o = catalog.email.find((x) => x.scope === v); return o ? emailTitle(o) : pickedCard.name; }
    if (k === 'spotlight') return `${pickedCard.name} Spotlight`;
    if (k === 'bundle') return `${pickedCard.name} bundle`;
    return pickedCard.name;
  })();

  const addPicked = () => {
    if (!pickedCard) return;
    setErr('');
    const [k, v] = pickedCard.key.split(':');
    if (k === 'email') {
      const o = catalog.email.find((x) => x.scope === v);
      if (!o) return;
      const it: OrderItem = { key: newKey(), kind: 'email', title: emailTitle(o), line: emailLine(o), full: o.credits, price: o.price, payload: { kind: 'email', scope: o.scope, price: o.price }, setup: null };
      order.add(it);
      setSetupKey(it.key);
      setStep('setup');
      return;
    }
    if (k === 'social') {
      const s = catalog.social.find((x) => x.package === v);
      if (!s) return;
      const it: OrderItem = { key: newKey(), kind: 'social', title: socialTitle(s), line: socialLine(s), full: s.credits, price: s.price, payload: { kind: 'social', package: s.package, price: s.price }, setup: null };
      order.add(it);
      setSetupKey(it.key);
      setBrief(null);
      setStep('setup');
      return;
    }
    if (k === 'spotlight') { onSpotlight({ placement: v as Placement }); return; }
    const b = bundleOf(v);
    if (!b) return;
    const def = bundleFromCatalog(b);
    if (def.items.length > 0) { onSpotlight({ bundle: def }); return; }
    // A bundle with no spotlights has no days to pick: straight into the order.
    order.add({
      key: newKey(), kind: 'bundle', title: `${def.name} bundle`, line: bundleLine(def), full: def.credits, price: def.price,
      payload: { kind: 'bundle', bundle: def.kind, items: [], description: '', holds: [], price: def.price }, setup: null,
    });
    setStep('more');
  };

  // ── The order's rows ──────────────────────────────────────────────────
  const remove = (it: OrderItem) => {
    void releaseOrderHolds(it);
    order.remove(it.key);
    if (setupKey === it.key) { setSetupKey(null); if (step === 'setup') setStep('more'); }
  };
  const openItem = (it: OrderItem) => {
    if (it.kind === 'email' || it.kind === 'social') { setSetupKey(it.key); setBrief(null); setErr(''); setStep('setup'); return; }
    const p = it.payload;
    if (p.kind === 'spotlight') onSpotlight({ placement: p.placement as Placement, initial: it });
    else if (p.kind === 'bundle') { const b = bundleOf(p.bundle); if (b && bundleFromCatalog(b).items.length > 0) onSpotlight({ bundle: bundleFromCatalog(b), initial: it }); }
  };

  // ── Set up ────────────────────────────────────────────────────────────
  const setupItem = items.find((it) => it.key === setupKey) ?? null;

  // ── Add more ──────────────────────────────────────────────────────────
  const fromPrice: Record<OrderChip, number | null> = {
    email: catalog.email.filter((o) => o.available).reduce<number | null>((m, o) => (m === null || o.price < m ? o.price : m), null),
    spotlight: PLACEMENTS.reduce<number | null>((m, p) => { const pr = prices[p]; if (!pr) return m; const v = salePrice(pr.day_price, sale); return m === null || v < m ? v : m; }, null),
    social: catalog.social.reduce<number | null>((m, s) => (m === null || s.price < m ? s.price : m), null),
    bundle: catalog.bundles.reduce<number | null>((m, b) => (m === null || b.price < m ? b.price : m), null),
  };
  /** The cheapest full bundle that holds what the order already has (only while it has no bundle). */
  const suggestion = useMemo(() => {
    if (items.length === 0 || items.some((it) => it.kind === 'bundle')) return null;
    const holds = (b: MarketingBundle) => items.every((it) => {
      const p = it.payload;
      if (p.kind === 'email') return p.scope === 'world' ? b.email_scope === 'world' : !!b.email_scope;
      if (p.kind === 'social') return !!b.social;
      if (p.kind === 'spotlight') return (b.spec[p.placement] ?? 0) > 0;
      return false;
    });
    return catalog.bundles.filter((b) => b.group === 'full' && holds(b)).sort((a, b) => a.price - b.price)[0] ?? null;
  }, [items, catalog.bundles]);

  // ── Pay ───────────────────────────────────────────────────────────────
  const short = Math.max(0, total - conferenceCredits);
  const pay = () => {
    if (busy || finishing || items.length === 0) return;
    setErr('');
    const snapshot = items;
    run(async (topUp) => (await placeOrder(conference.id, snapshot, topUp)) as StoreAnswer, {
      onDone: (a) => {
        setFinishing(true);
        void finishSetups(conference.id, snapshot, a as CheckoutAnswer).then((results) => {
          setDone({ items: snapshot, results });
          order.clear();
          afterBuy(a);
          setFinishing(false);
          setStep('done');
          notifyOk('Your order is in', 'store');
        });
      },
      onRefused: (message, a) => {
        if (a.need_credits) return; // the credits pop-up or the "use your own" offer takes it from here
        const ix = (a as CheckoutAnswer).item;
        const it = typeof ix === 'number' ? snapshot[ix] : undefined;
        if (it && (it.kind === 'spotlight' || it.kind === 'bundle')) {
          const p = it.payload;
          if (p.kind === 'spotlight') onSpotlight({ placement: p.placement as Placement, initial: it, takenDays: a.taken_days, message });
          else if (p.kind === 'bundle') { const b = bundleOf(p.bundle); if (b) onSpotlight({ bundle: bundleFromCatalog(b), initial: it, takenDays: a.taken_days, message }); else setErr(message); }
          return;
        }
        if (it && (it.kind === 'email' || it.kind === 'social')) { setErr(`${it.title}: ${message}`); return; }
        setErr(message);
      },
    });
  };

  // ── Layout ────────────────────────────────────────────────────────────
  const railIx = step === 'pick' ? 0 : step === 'setup' ? 1 : step === 'more' ? 2 : 3;
  const back = step === 'setup' ? () => setStep('pick') : step === 'more' ? () => setStep('pick') : step === 'pay' ? () => setStep('more') : null;
  const title = step === 'pick' ? 'Add to Your Order'
    : step === 'setup' ? `Set Up Your ${titleCase(setupItem?.title ?? 'Order')}`
      : step === 'more' ? 'Want to Add More to Your Order?'
        : step === 'pay' ? 'Pay for Your Order' : 'Your Order Is In';

  if (step === 'done' && done) {
    const results = done.results;
    const stateOf = (key: string) => results.find((r) => r.key === key)?.state ?? 'later';
    const later = done.items.filter((it) => stateOf(it.key) === 'later');
    const booked = done.items.some((it) => it.kind === 'spotlight' || it.kind === 'bundle');
    const line = [
      booked ? 'Your spotlights are booked.' : null,
      done.items.some((it) => stateOf(it.key) === 'sent') ? 'What you set up is with our team for review.' : null,
      later.length > 0 ? `The ${later.map((it) => it.title).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${later.length === 1 ? 'starts' : 'start'} once you add ${later.length === 1 ? 'its' : 'their'} details.` : null,
    ].filter(Boolean).join(' ');
    return (
      <PurchaseShell tone="light" label="Your Order Is In" onClose={onClose} panelClass="gv-ord gv-ord-done" testId="store-order-done">
        <style>{CSS}</style>
        <div className="gv-ord-donebox">
          <span className="gv-ord-disc" aria-hidden><Check size={30} strokeWidth={1.8} /></span>
          <h2 className="gv-ord-title" style={{ padding: 0, fontSize: 26 }}>Your Order Is In</h2>
          <p className="gv-ord-soft" style={{ margin: 0, fontSize: 15, lineHeight: 1.5 }}>{line}</p>
          <ul className="gv-ord-donelist">
            {done.items.map((it) => {
              const st = stateOf(it.key);
              const word = st === 'booked' ? 'Booked' : st === 'sent' ? 'Sent for review' : 'Needs set up';
              return (
                <li key={it.key}>
                  <span className="gv-ord-ico"><KindIcon kind={it.kind} /></span>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{it.title}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: st === 'later' ? '#8A5A00' : FOREST }}>{word}</span>
                </li>
              );
            })}
          </ul>
          {results.some((r) => r.state === 'later' && r.message) ? (
            <p className="gv-ord-soft" style={{ margin: 0, fontSize: 13 }}>{results.find((r) => r.state === 'later' && r.message)?.message}</p>
          ) : null}
          <div className="gv-ord-btns" style={{ justifyContent: 'center' }}>
            <button type="button" className="gv-ord-btn2" onClick={onClose}>Back to the Store</button>
            {later.length > 0 ? (
              <button type="button" className="gv-ord-btn" onClick={() => onSetUpLater(results.find((r) => r.key === later[0].key)?.entitlementId)}>Set up the {later[0].title.charAt(0).toLowerCase() + later[0].title.slice(1)}</button>
            ) : null}
          </div>
        </div>
      </PurchaseShell>
    );
  }

  return (
    <PurchaseShell tone="light" label={title} onClose={onClose} panelClass="gv-ord" testId="store-order">
      <style>{CSS}</style>
      <div className="gv-ord-head">
        {back ? (
          <button type="button" className="gv-ord-btn2 gv-ord-sq" aria-label="Back" onClick={() => { setErr(''); back(); }}>
            <ArrowLeft size={18} strokeWidth={1.5} aria-hidden />
          </button>
        ) : null}
        <h2 className="gv-ord-title">{title}</h2>
      </div>
      <ol className="gv-ord-steps" aria-label="Steps">
        {['Pick', 'Set up', 'Add more', 'Pay'].map((label, i) => (
          <li key={label} data-state={i < railIx ? 'done' : i === railIx ? 'now' : undefined} aria-current={i === railIx ? 'step' : undefined}>
            <span className="gv-ord-dot">{i < railIx ? <Check size={14} strokeWidth={1.8} aria-hidden /> : i + 1}</span>
            <span>{label}</span>
          </li>
        ))}
      </ol>

      <div className="gv-ord-body">
        <div className="gv-ord-main">
          {step === 'pick' ? (
            <>
              <div>
                <p className="gv-ord-soft" style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>What would you like?</p>
                <div className="gv-ord-chips" role="radiogroup" aria-label="What would you like?">
                  {CHIPS.map((c) => (
                    <button key={c.key} type="button" role="radio" aria-checked={chip === c.key} className="gv-ord-chip" onClick={() => { setChip(c.key); setErr(''); }}>
                      <ChipIcon chip={c.key} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="gv-ord-h3">{CHIP_HEAD[chip].title}</h3>
                <p className="gv-ord-soft" style={{ margin: '2px 0 0', fontSize: 13 }}>{CHIP_HEAD[chip].line}</p>
              </div>
              {sale.open ? <p className="gv-ord-gift">Gift 14: everything in this order is 75% off, once for this conference</p> : null}
              <div className="gv-ord-cards" role="radiogroup" aria-label={CHIP_HEAD[chip].title}>
                {cards.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    role="radio"
                    aria-checked={selected === c.key}
                    aria-disabled={c.disabled ? true : undefined}
                    className="gv-ord-card"
                    onClick={() => { if (!c.disabled) { setSelected(c.key); setErr(''); } }}
                  >
                    {selected === c.key ? <Check className="gv-ord-card-check" size={18} strokeWidth={1.5} aria-hidden /> : null}
                    <b>{c.name}</b>
                    <small>{c.disabled ?? c.line}</small>
                    <SalePrice price={c.price} credits={c.full} unit={c.unit} size={18} pct={sale.pct} />
                  </button>
                ))}
              </div>
            </>
          ) : step === 'setup' && setupItem ? (
            <>
              <p className="gv-ord-note">
                <Clock size={20} strokeWidth={1.5} aria-hidden />
                <span>You can set this up now or later in <b>Your purchases</b>. It stays in your order either way.</span>
              </p>
              {setupItem.payload.kind === 'email' ? (
                <AnnouncementForm
                  key={setupItem.key}
                  conferenceName={conference.full_name}
                  acronym={conference.acronym}
                  slug={conference.slug}
                  scope={setupItem.payload.scope}
                  city={cityOffer?.available ? cityOffer.target : null}
                  country={countryOffer?.available ? countryOffer.target : null}
                  busy={false}
                  submitLabel="Save and continue"
                  busyLabel="Saving"
                  fieldError={null}
                  initial={setupItem.setup?.email ?? null}
                  onSubmit={(v) => { order.update({ ...setupItem, setup: { ...(setupItem.setup ?? {}), email: v } }); setStep('more'); }}
                />
              ) : (
                <InstagramBrief key={setupItem.key} conferenceId={conference.id} initial={setupItem.setup?.social ?? null} onChange={setBrief} />
              )}
            </>
          ) : step === 'setup' ? (
            <p className="gv-ord-soft">That item is no longer in your order.</p>
          ) : step === 'more' ? (
            <>
              <div>
                <h3 className="gv-ord-h3">Anything else for {name}?</h3>
                <p className="gv-ord-soft" style={{ margin: '2px 0 0', fontSize: 13 }}>
                  {sale.open ? 'Your 75% off covers everything in this order, so now is the time' : 'Add another email, spotlight, post or bundle'}
                </p>
              </div>
              <div className="gv-ord-tiles">
                {CHIPS.map((c) => (
                  <button key={c.key} type="button" className="gv-ord-tile" onClick={() => { setChip(c.key); setSelected(null); setStep('pick'); }}>
                    <ChipIcon chip={c.key} size={24} />
                    <span style={{ flex: 1, textAlign: 'left' }}>
                      <b>{c.label}</b>
                      {fromPrice[c.key] !== null ? <small>From {creditsWord(fromPrice[c.key] as number)}</small> : null}
                    </span>
                    <Plus size={20} strokeWidth={1.5} aria-hidden />
                  </button>
                ))}
              </div>
              {suggestion ? (
                <div className="gv-ord-suggest">
                  <Package size={20} strokeWidth={1.5} aria-hidden />
                  <span style={{ flex: 1 }}>
                    The <b>{suggestion.label}</b> bundle has {bundleLine(bundleFromCatalog(suggestion)).charAt(0).toLowerCase() + bundleLine(bundleFromCatalog(suggestion)).slice(1)} for {creditsWord(suggestion.price)}
                  </span>
                  <button type="button" className="gv-ord-link" onClick={() => { setChip('bundle'); setSelected(`bundle:${suggestion.kind}`); setStep('pick'); }}>See it</button>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h3 className="gv-ord-h3" style={{ marginBottom: 6 }}>One payment for everything</h3>
              <ul className="gv-ord-paylist">
                {items.map((it) => (
                  <li key={it.key}>
                    <span className="gv-ord-ico"><KindIcon kind={it.kind} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{it.title}</b>
                      <span className="gv-ord-soft" style={{ fontSize: 12 }}>{it.line}</span>
                    </span>
                    <span style={{ fontSize: 14, whiteSpace: 'nowrap' }}>{it.price < it.full ? <span className="gv-ord-was">{it.full}</span> : null} <b>{it.price}</b></span>
                  </li>
                ))}
              </ul>
              {sale.open && full > total ? (
                <p className="gv-ord-minus"><span>75% off, Day 14 gift</span><span>minus {full - total}</span></p>
              ) : null}
              <p className="gv-ord-paytotal"><span>Total</span><span><b>{total}</b> {total === 1 ? 'credit' : 'credits'}</span></p>
            </>
          )}
          {err ? <ErrorLine>{err}</ErrorLine> : null}
        </div>

        {step === 'pay' ? (
          <aside className="gv-ord-rail" aria-label="Your credits">
            <div className="gv-ord-rail-head"><ShoppingBag size={20} strokeWidth={1.5} aria-hidden /><b>Your credits</b></div>
            <p className="gv-ord-kv"><span className="gv-ord-soft">Conference credits</span><b>{conferenceCredits}</b></p>
            <p className="gv-ord-kv"><span className="gv-ord-soft">Your credits</span><b>{yourCredits}</b></p>
            <p className="gv-ord-kv"><span className="gv-ord-soft">This order</span><b>{total}</b></p>
            {short > 0 ? (
              <>
                <p className="gv-ord-kv" style={{ paddingTop: 12, borderTop: '1px solid #D9D1BF' }}><span>Top up</span><b>{creditsWord(short)}</b></p>
                <p className="gv-ord-soft" style={{ margin: 0, fontSize: 12, lineHeight: 1.5 }}>You pay for the top-up by card, then the order goes through in the same step</p>
              </>
            ) : null}
          </aside>
        ) : (
          <OrderRail items={items} saleOpen={sale.open} isSetUp={setUp} onRemove={remove} onOpen={openItem} />
        )}
      </div>

      <div className="gv-ord-foot">
        {step === 'pick' ? (
          <>
            <span className="gv-ord-soft" style={{ flex: 1, fontSize: 13 }}>Nothing is paid until the last step</span>
            <button type="button" className="gv-ord-btn2" onClick={onClose}>Cancel</button>
            <button type="button" className="gv-ord-btn" disabled={!pickedCard} onClick={addPicked}>
              {pickedCard ? `Add ${pickedName} to your order` : 'Add to your order'}
            </button>
          </>
        ) : step === 'setup' ? (
          <>
            <button type="button" className="gv-ord-btn2" style={{ marginRight: 'auto' }} onClick={() => setStep('more')}>Set it up later</button>
            {setupItem?.payload.kind === 'social' ? (
              <button
                type="button"
                className="gv-ord-btn"
                disabled={!brief?.ready}
                onClick={() => {
                  if (!setupItem || !brief?.ready) return;
                  order.update({ ...setupItem, setup: { ...(setupItem.setup ?? {}), social: { message: brief.message.trim(), images: brief.images } } });
                  setStep('more');
                }}
              >
                Save and continue
              </button>
            ) : null}
          </>
        ) : step === 'more' ? (
          <>
            <button type="button" className="gv-ord-btn2" style={{ marginRight: 'auto' }} onClick={() => { setSelected(null); setStep('pick'); }}>Add something else</button>
            <button type="button" className="gv-ord-btn" disabled={items.length === 0} onClick={() => { setErr(''); setStep('pay'); }}>Finish and pay</button>
          </>
        ) : (
          <>
            <span className="gv-ord-soft" style={{ flex: 1, fontSize: 13 }}>
              {needSetUp > 0 ? `${needSetUp} ${needSetUp === 1 ? 'item still needs' : 'items still need'} setting up. You can do that right after paying.` : ''}
            </span>
            {ownOffer !== null ? (
              <p className="gv-buy-note" style={{ margin: 0 }}>The conference is short by {creditsWord(ownOffer)}. <button type="button" onClick={acceptOwn}>Use {ownOffer} of your own</button> and pay now.</p>
            ) : null}
            <button type="button" className="gv-ord-btn" disabled={busy || finishing || items.length === 0} aria-busy={busy || finishing || undefined} onClick={pay}>
              {busy || finishing ? 'Placing your order' : short > 0 ? `Top up and pay ${creditsWord(total)}` : `Pay ${creditsWord(total)}`}
            </button>
          </>
        )}
      </div>
    </PurchaseShell>
  );
}

const CSS = `
.gv-buy-panel.gv-ord{max-width:1080px;min-height:0;background:#FFFFFF}
.gv-buy-panel.gv-ord-done{max-width:620px}
.gv-buy-panel.gv-ord .gv-buy-body{flex-direction:column}
.gv-buy-panel.gv-ord:not(.gv-ord-done) .gv-buy-body{overflow:hidden}
@media (min-width:744px){.gv-buy-panel.gv-ord:not(.gv-ord-done){height:min(760px, calc(100dvh - 48px))}}
.gv-ord-head,.gv-ord-steps,.gv-ord-foot{flex:none}
.gv-ord-head{display:flex;align-items:center;gap:16px;padding:24px 72px 18px 32px}
.gv-ord-title{margin:0;flex:1;font-family:${OUTFIT};font-size:24px;font-weight:700;color:${INK};letter-spacing:-0.01em}
.gv-ord-soft{color:${INK_SOFT}}
.gv-ord-steps{display:flex;align-items:center;gap:12px;margin:0;padding:0 32px 20px;list-style:none}
.gv-ord-steps li{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500;color:${INK_SOFT};flex:none}
.gv-ord-steps li:not(:last-child)::after{content:'';display:block;width:clamp(24px,8vw,120px);height:1px;background:#D9D1BF;margin-left:12px}
.gv-ord-steps li[data-state]{color:${INK}}
.gv-ord-steps li[data-state="now"]{font-weight:700}
.gv-ord-dot{width:26px;height:26px;border-radius:13px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:#FFFFFF;color:${INK_SOFT};border:1px solid #D9D1BF}
.gv-ord-steps li[data-state] .gv-ord-dot{background:${FOREST};color:#FFFFFF;border-color:${FOREST}}
.gv-ord-body{display:flex;gap:28px;padding:0 32px;flex-wrap:wrap;flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;align-content:flex-start}
.gv-ord-main{flex:1 1 440px;min-width:0;display:flex;flex-direction:column;gap:16px}
.gv-ord-h3{margin:0;font-size:16px;font-weight:700;color:${INK}}
.gv-ord-chips{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.gv-ord-chip{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:20px;border:1px solid #D9D1BF;background:#FFFFFF;color:${INK};font-family:${OUTFIT};font-size:13px;font-weight:600;cursor:pointer}
.gv-ord-chip[aria-checked="true"]{background:${FOREST};border-color:${FOREST};color:#FFFFFF}
.gv-ord-gift{margin:0;padding:9px 12px;border-radius:10px;background:rgba(158,42,43,.08);color:${WINE};font-size:13px;font-weight:700;line-height:1.4}
.gv-ord-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
.gv-ord-card{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:16px;border-radius:14px;border:1px solid #E6DFCF;background:#FFFFFF;text-align:left;font-family:${OUTFIT};color:${INK};cursor:pointer}
.gv-ord-card:hover:not([aria-disabled]){border-color:${FOREST}}
.gv-ord-card[aria-checked="true"]{border:2px solid ${FOREST};padding:15px}
.gv-ord-card[aria-disabled]{opacity:.55;cursor:default}
.gv-ord-card b{font-size:15px;font-weight:700;padding-right:22px}
.gv-ord-card small{font-size:12.5px;line-height:1.4;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-ord-card-check{position:absolute;top:12px;right:12px;color:${FOREST}}
.gv-ord-note{display:flex;align-items:center;gap:12px;margin:0;padding:14px 16px;border-radius:14px;background:#E7EFE9;color:${FOREST};font-size:13px;line-height:1.45}
.gv-ord-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.gv-ord-tile{display:flex;align-items:center;gap:14px;padding:16px;border-radius:14px;border:1px solid #E6DFCF;background:#FFFFFF;color:${INK};font-family:${OUTFIT};cursor:pointer}
.gv-ord-tile:hover{border-color:${FOREST}}
.gv-ord-tile b{display:block;font-size:15px;font-weight:700}
.gv-ord-tile small{display:block;font-size:12px;font-weight:500;color:${INK_SOFT}}
.gv-ord-suggest{display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:14px;background:${IVORY};font-size:13px;line-height:1.45}
.gv-ord-link{border:none;background:none;padding:0;font:inherit;font-weight:700;color:${FOREST};text-decoration:underline;text-underline-offset:3px;cursor:pointer;white-space:nowrap}
.gv-ord-paylist{list-style:none;margin:0;padding:0}
.gv-ord-paylist li{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #E6DFCF}
.gv-ord-minus{display:flex;justify-content:space-between;margin:0;padding:12px 0;font-size:14px;font-weight:600;color:${FOREST}}
.gv-ord-paytotal{display:flex;justify-content:space-between;align-items:baseline;margin:0;padding:14px 0;border-top:2px solid ${INK};font-size:15px;font-weight:700}
.gv-ord-paytotal b{font-size:28px;font-weight:800;font-variant-numeric:tabular-nums}
.gv-ord-rail{width:300px;flex:none;align-self:flex-start;background:#F0EBDD;border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:8px}
.gv-ord-rail-head{display:flex;align-items:center;gap:10px;font-size:16px}
.gv-ord-rail-head span{margin-left:auto;font-size:13px;color:${INK_SOFT}}
.gv-ord-rail-list{list-style:none;margin:0;padding:0}
.gv-ord-rail-list li{display:flex;gap:10px;align-items:flex-start;padding:12px 0;border-bottom:1px solid #E6DFCF}
.gv-ord-rail-main{flex:1;min-width:0;display:flex;flex-direction:column}
.gv-ord-rail-title{border:none;background:none;padding:0;text-align:left;font:inherit;font-size:14px;font-weight:600;color:${INK};cursor:pointer}
.gv-ord-rail-title:hover{text-decoration:underline;text-underline-offset:3px}
.gv-ord-state{margin-top:4px;font-size:12px;font-weight:600;color:#8A5A00}
.gv-ord-state[data-done]{color:${FOREST}}
.gv-ord-rail-price{display:flex;flex-direction:column;align-items:flex-end;font-size:13px;font-variant-numeric:tabular-nums}
.gv-ord-was{text-decoration:line-through;color:#8A7F74;font-weight:500}
.gv-ord-x{flex:none;width:26px;height:26px;border-radius:50%;border:none;background:transparent;color:${INK_SOFT};display:grid;place-items:center;cursor:pointer}
.gv-ord-x:hover{background:rgba(27,56,40,0.08);color:${INK}}
.gv-ord-sale{display:flex;gap:8px;align-items:center;margin:6px 0 0;padding:10px 12px;border-radius:12px;background:#E7EFE9;color:${FOREST};font-size:12px;font-weight:600}
.gv-ord-total{display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;font-size:13px}
.gv-ord-total b{font-size:22px;font-weight:800;font-variant-numeric:tabular-nums}
.gv-ord-kv{display:flex;justify-content:space-between;margin:0;font-size:14px}
.gv-ord-ico{flex:none;display:inline-flex;color:${INK};margin-top:1px}
.gv-ord-foot{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:20px 32px 28px}
.gv-ord-btns{display:flex;gap:12px;flex-wrap:wrap}
.gv-ord-btn,.gv-ord-btn2{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border-radius:12px;font-family:${OUTFIT};font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
.gv-ord-btn{border:0;background:${FOREST};box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 1px 2px rgba(16,34,24,0.4);color:#FFFFFF}
.gv-ord-btn:disabled{opacity:.5;cursor:default}
.gv-ord-btn2{border:0;box-shadow:inset 0 0 0 1px rgba(28,20,16,0.18),0 1px 1px rgba(28,20,16,0.06);background:#FFFFFF;color:${INK}}
.gv-ord-sq{width:44px;padding:0}
.gv-ord-donebox{display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:40px}
.gv-ord-disc{width:64px;height:64px;border-radius:32px;background:#E7EFE9;color:${FOREST};display:grid;place-items:center}
.gv-ord-donelist{list-style:none;margin:10px 0;padding:0;width:100%;display:flex;flex-direction:column;gap:8px}
.gv-ord-donelist li{display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:12px;background:#F0EBDD;text-align:left}
@media (max-width:759px){
  .gv-ord-head{padding:20px 64px 14px 16px}
  .gv-ord-steps{padding:0 16px 16px;gap:8px;flex-wrap:wrap}
  .gv-ord-steps li:not(:last-child)::after{width:12px;margin-left:8px}
  .gv-ord-body{padding:0 16px 16px}
  .gv-ord-rail{width:100%}
  .gv-ord-tiles{grid-template-columns:1fr}
  .gv-ord-foot{padding:16px 16px calc(20px + env(safe-area-inset-bottom))}
  .gv-ord-donebox{padding:32px 20px}
}
`;
