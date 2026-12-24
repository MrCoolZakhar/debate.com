'use client';

// storeApi.ts — every read and write of the Conference Store, and the one
// price rule the client mirrors. Nothing here types a spotlight price: prices
// come from `spotlight_placements` (read once per page) and bundle list prices
// are summed from that same table.
//
// Reads:  my_store, email_allowance, my_spotlights, my_spotlight_stats,
//         spotlight_calendar, spotlight_reach, spotlight_placements,
//         country_continents
// Writes: store_transfer_in / _out, store_add_sponsorship / _remove_sponsorship,
//         book_spotlight, book_spotlight_bundle, cancel_spotlight, buy_email_pack
//
// Every buy answers { ok:false, need_credits } when the conference is short;
// useStoreBuy() below turns that into "buy the difference, then finish by
// itself" exactly once.

import { useCallback, useEffect, useRef, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback, UserFacingError } from '@/lib/friendlyError';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import type { MarketingBundle } from '@/lib/marketing';

// ── Types ──────────────────────────────────────────────────────────────────

export type Placement = 'banner' | 'homepage' | 'explore' | 'region' | 'country';
/** Every place a Spotlight can be booked. The Banner shows only once the database has its price. */
export const PLACEMENTS: Placement[] = ['banner', 'homepage', 'explore', 'region', 'country'];
export const placementsOnSale = (prices: Partial<Record<Placement, unknown>>) => PLACEMENTS.filter((p) => p !== 'banner' || !!prices.banner);

export interface PlacementPrice {
  placement: Placement;
  day_price: number;
  week_price: number;
  capacity: number;
  label: string;
}

export interface StoreState {
  can_use: boolean;
  conference_credits: number;
  mine_in_conference: number;
  your_credits: number;
  sponsorship: { available: number; used: number };
  credit_sponsored: boolean;
}

export interface EmailAllowance {
  free: number;
  used: number;
  extra: number;
  unlimited: boolean;
  remaining: number | null;
  enforced: boolean;
}

export interface SpotlightBooking {
  placement: Placement;
  label: string;
  target: string;
  first_day: string;
  last_day: string;
  days: number;
  dates: string[];
}

export interface SpotlightPurchase {
  purchase_id: string;
  kind: string;
  credits: number;
  description: string | null;
  is_house: boolean;
  status: 'upcoming' | 'live' | 'ended' | 'cancelled';
  cancellable: boolean;
  cancel_until: string | null;
  bookings: SpotlightBooking[] | null;
  /** The Explore pop-up (29 Sep 2026): a Country or Region booking has one. */
  has_popup?: boolean;
  pitch?: string | null;
  highlights?: string[] | null;
}

export interface SpotlightStat {
  purchase_id: string;
  placement: Placement;
  views: number;
  clicks: number;
}

export interface CalendarDay {
  day: string;
  taken: number;
  capacity: number;
  /** This conference already has that placement booked on this day. */
  mine?: boolean;
}

export interface Reach { days_counted: number; views_per_week: number | null; ready: boolean }

/** The answer every Store write gives. */
export interface StoreAnswer extends Partial<StoreState> {
  ok?: boolean;
  message?: string;
  field?: string;
  need_credits?: number;
  taken_days?: string[];
  credits?: number;
}

// ── Helpers ────────────────────────────────────────────────────────────────

export const CONTINENT_LABELS: Record<string, string> = {
  'north-america': 'North America',
  'south-america': 'South America',
  europe: 'Europe',
  africa: 'Africa',
  asia: 'Asia',
  oceania: 'Oceania',
};

function asInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : fallback;
}

export async function authedClient() {
  const client = await getFreshAuthedClient();
  if (!client) throw new UserFacingError('Your session has expired. Refresh the page and sign in again.');
  return client;
}

/** The server's own sentence when it sent one, else ours. */
export function messageOf(a: unknown, fallback: string): string {
  const m = a && typeof a === 'object' && 'message' in a ? (a as { message?: unknown }).message : undefined;
  return typeof m === 'string' && m.length > 0 ? plainOrFallback(m, fallback) : fallback;
}

export function readStoreState(a: StoreAnswer | null | undefined): StoreState | null {
  if (!a || a.ok !== true) return null;
  if (a.can_use === false) return { can_use: false, conference_credits: 0, mine_in_conference: 0, your_credits: 0, sponsorship: { available: 0, used: 0 }, credit_sponsored: false };
  if (a.conference_credits === undefined) return null;
  return {
    can_use: true,
    conference_credits: asInt(a.conference_credits),
    mine_in_conference: asInt(a.mine_in_conference),
    your_credits: asInt(a.your_credits),
    sponsorship: { available: asInt(a.sponsorship?.available), used: asInt(a.sponsorship?.used) },
    credit_sponsored: a.credit_sponsored === true,
  };
}

/** A booking's price: every 7 days at the week price, the rest per day but
 *  never more than a week. The same rule as _spotlight_price in the database. */
export function spotlightPrice(p: PlacementPrice | undefined, days: number): number | null {
  if (!p || days <= 0) return p ? 0 : null;
  return Math.floor(days / 7) * p.week_price + Math.min((days % 7) * p.day_price, p.week_price);
}

/** The week deal, read from the prices (prompt 19): a full week costs the
 *  same as `sameAsDays` days, `savePct` off seven single days. Null when a
 *  week is simply seven days (Region, Country). */
export function spotlightWeekDeal(p: PlacementPrice | undefined): { savePct: number; sameAsDays: number } | null {
  if (!p || p.day_price <= 0 || p.day_price * 7 <= p.week_price) return null;
  return {
    savePct: Math.round((1 - p.week_price / (p.day_price * 7)) * 100),
    sameAsDays: Math.ceil(p.week_price / p.day_price),
  };
}

/** Days that can be added at no extra cost: the chosen days already cost what
 *  the next full week of days costs (the server caps a part week at the week price). */
export function spotlightFreeDays(p: PlacementPrice | undefined, days: number): number {
  if (!p || days <= 0 || days % 7 === 0) return 0;
  const fullWeek = Math.ceil(days / 7) * 7;
  return spotlightPrice(p, days) === spotlightPrice(p, fullWeek) ? fullWeek - days : 0;
}

/** "25 a week" when a week is the natural unit, else "1 a day". */
export function priceLine(p: PlacementPrice | undefined): string {
  if (!p) return '…';
  return p.day_price * 7 > p.week_price ? `${p.week_price} a week` : `${p.day_price} a day`;
}

export function credits(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'credit' : 'credits'}`;
}

// ── Dates (local calendar days, ISO strings) ──────────────────────────────

export function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(iso: string, n: number): string {
  const d = parseDay(iso);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

export function fmtDay(iso: string, withYear = false): string {
  return parseDay(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });
}

export interface Range { from: string; to: string }

export function rangeDays(r: Range): number {
  return daysBetween(r.from, r.to) + 1;
}

export function totalDays(ranges: Range[]): number {
  return ranges.reduce((n, r) => n + rangeDays(r), 0);
}

export function sortRanges(ranges: Range[]): Range[] {
  return [...ranges].sort((a, b) => a.from.localeCompare(b.from));
}

// ── Bundles ────────────────────────────────────────────────────────────────

// Bundles come from marketing_catalog (gift 14, 6 Dec 2026): the client types no bundle and no price.
// A BundleDef is the catalogue's bundle with its spotlight days as steps, in the order homepage, explore,
// region, country.
export interface BundleDef {
  kind: string;
  name: string;
  /** What the buyer pays now (the gift 14 price while it is open). */
  price: number;
  /** The full price. */
  credits: number;
  /** What its pieces cost one by one. */
  alone: number | null;
  items: { placement: Placement; days: number }[];
  emailScope: 'country' | 'world' | null;
  socialText: string | null;
  unlimitedEmail: boolean;
  cancellable: boolean;
  group: string;
  best?: boolean;
}

export function bundleFromCatalog(b: MarketingBundle): BundleDef {
  return {
    kind: b.kind, name: b.label, price: b.price, credits: b.credits, alone: b.alone,
    items: PLACEMENTS.filter((p) => (b.spec[p] ?? 0) > 0).map((p) => ({ placement: p, days: b.spec[p] })),
    emailScope: b.email_scope, socialText: b.social_text, unlimitedEmail: b.unlimited_email, cancellable: b.cancellable,
    group: b.group, best: b.kind === 'everything',
  };
}

/** What a bundle includes, one line each: the spotlight weeks, the email, the Instagram pieces, unlimited email. */
export function bundleParts(b: BundleDef): string[] {
  return [
    ...b.items.map((it) => `${weeksLabel(it.days)} ${it.placement.charAt(0).toUpperCase() + it.placement.slice(1)}`),
    ...(b.emailScope === 'world' ? ['Email to the whole world'] : b.emailScope === 'country' ? ['Email to your country'] : []),
    ...(b.socialText ? [b.socialText.charAt(0).toUpperCase() + b.socialText.slice(1)] : []),
    ...(b.unlimitedEmail ? ['Unlimited bulk email'] : []),
  ];
}

/** A bundle's name for the lists of past purchases (names only; prices come from the catalogue). */
export const BUNDLE_NAMES: Record<string, string> = {
  boost: 'Boost', local_boost: 'Local Boost', local_reach: 'Local Reach', country_push: 'Country Push', world_reach: 'World Reach',
  quick_boost: 'Quick Boost', campaign: 'Campaign', launch: 'Launch', serious_campaign: 'Serious Campaign', everything: 'Everything',
};

export function weeksLabel(days: number): string {
  if (days % 7 === 0) {
    const w = days / 7;
    return `${w} ${w === 1 ? 'week' : 'weeks'}`;
  }
  return `${days} days`;
}

// ── The Store's data ───────────────────────────────────────────────────────

/** A Job Board promotion (my_job_promotions, newest first): counted with the spotlights (24 Nov 2026). */
export interface JobPromotion {
  promotion_id: string;
  listing_id: string;
  title: string;
  role: string;
  committee: string | null;
  days: number;
  with_homepage: boolean;
  credits: number;
  starts_on: string;
  ends_on: string;
  status: 'upcoming' | 'live' | 'ended' | 'cancelled';
  views: number;
  clicks: number;
  by_day: { day: string; views: number; clicks: number }[];
}

export interface StoreData {
  state: StoreState | null;
  email: EmailAllowance | null;
  spotlights: SpotlightPurchase[];
  stats: SpotlightStat[];
  prices: Record<string, PlacementPrice>;
  continent: string | null;
  /** Never fails the Store: an error or a non-array reads as none. */
  jobPromotions: JobPromotion[];
}

export function useStoreData(conferenceId: string | null, country: string | null) {
  const [data, setData] = useState<StoreData>({ state: null, email: null, spotlights: [], stats: [], prices: {}, continent: null, jobPromotions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    if (!conferenceId) return;
    const mine = ++seq.current;
    try {
      const client = await authedClient();
      const [st, em, sp, ss, pr, cc, jp] = await Promise.all([
        client.rpc('my_store', { p_conf: conferenceId }),
        client.rpc('email_allowance', { p_conf: conferenceId }),
        client.rpc('my_spotlights', { p_conf: conferenceId }),
        client.rpc('my_spotlight_stats', { p_conf: conferenceId }),
        client.from('spotlight_placements').select('placement, day_price, week_price, capacity, label'),
        country
          ? client.from('country_continents').select('continent').eq('country', country).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        // Its own failure is swallowed: the promotions never fail the Store.
        Promise.resolve(client.rpc('my_job_promotions', { p_conf: conferenceId })).catch(() => ({ data: null, error: true })),
      ]);
      if (mine !== seq.current) return;
      if (st.error) throw st.error;
      const state = readStoreState(st.data as StoreAnswer);
      if (!state) {
        setError(messageOf(st.data, 'The Store could not be read. Refresh the page to try again.'));
        return;
      }
      const e = em.data as (EmailAllowance & { ok?: boolean }) | null;
      const prices: Record<string, PlacementPrice> = {};
      for (const row of (pr.data ?? []) as PlacementPrice[]) prices[row.placement] = row;
      setData({
        state,
        email: e && e.ok ? {
          free: asInt(e.free, 1000), used: asInt(e.used), extra: asInt(e.extra),
          unlimited: e.unlimited === true, remaining: typeof e.remaining === 'number' ? e.remaining : null, enforced: e.enforced === true,
        } : null,
        spotlights: Array.isArray(sp.data) ? (sp.data as SpotlightPurchase[]) : [],
        stats: Array.isArray(ss.data) ? (ss.data as SpotlightStat[]) : [],
        prices,
        continent: (cc.data as { continent?: string } | null)?.continent ?? null,
        jobPromotions: !jp.error && Array.isArray(jp.data) ? (jp.data as JobPromotion[]) : [],
      });
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(friendlyError(e, 'The Store could not be read. Refresh the page to try again.'));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [conferenceId, country]);

  useEffect(() => { void reload(); }, [reload]);

  return { data, loading, error, reload };
}

// ── Buying with the top-up path ────────────────────────────────────────────

export type BuyCall = (topUp: boolean) => Promise<StoreAnswer>;

export interface BuyHandlers {
  onDone: (a: StoreAnswer) => void;
  onRefused: (message: string, a: StoreAnswer) => void;
}

/**
 * Runs a Store purchase. First without top-up; when the conference is short:
 *  - if the buyer's OWN credits already cover the shortfall, offer that
 *    (`ownOffer`) and let them confirm with `acceptOwn()`;
 *  - otherwise open the credits pop-up for the difference, and on completion
 *    run the SAME call once with top-up, which moves the shortfall from the
 *    buyer's credits into the conference and completes the purchase.
 * A ref holds the pending call and is consumed once, so a second onComplete
 * or a reopened pop-up can never buy twice.
 */
export function useStoreBuy(yourCredits: number) {
  const [busy, setBusy] = useState(false);
  const [ownOffer, setOwnOffer] = useState<number | null>(null);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const pendingRef = useRef<{ call: BuyCall; h: BuyHandlers } | null>(null);
  const ownRef = useRef<{ call: BuyCall; h: BuyHandlers } | null>(null);
  const yourRef = useRef(yourCredits);
  yourRef.current = yourCredits;

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const exec = useCallback(async (call: BuyCall, h: BuyHandlers, topUp: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const a = await call(topUp);
      if (!aliveRef.current) return;
      if (a && a.ok === true) {
        setOwnOffer(null);
        ownRef.current = null;
        refreshCreditsEverywhere();
        h.onDone(a);
        return;
      }
      const need = asInt(a?.need_credits);
      if (need > 0 && !topUp) {
        const shortfall = need - yourRef.current;
        if (shortfall <= 0) {
          ownRef.current = { call, h };
          setOwnOffer(need);
          h.onRefused(messageOf(a, "It seems you don't have enough credits for this"), a);
          return;
        }
        pendingRef.current = { call, h };
        h.onRefused(messageOf(a, "It seems you don't have enough credits for this"), a);
        openCreditsPopup({
          context: 'organizer',
          preselect: shortfall,
          purpose: 'store',
          onComplete: () => {
            const again = pendingRef.current;
            pendingRef.current = null;
            if (!again || !aliveRef.current) return;
            void execRef.current?.(again.call, again.h, true);
          },
        });
        return;
      }
      h.onRefused(messageOf(a, 'That could not be completed. Try again in a moment.'), a ?? {});
    } catch (e) {
      if (!aliveRef.current) return;
      h.onRefused(friendlyError(e, 'That could not be completed. Try again in a moment.'), {});
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setBusy(false);
    }
  }, []);
  const execRef = useRef(exec);
  execRef.current = exec;

  const run = useCallback((call: BuyCall, h: BuyHandlers) => {
    setOwnOffer(null);
    ownRef.current = null;
    void exec(call, h, false);
  }, [exec]);

  const acceptOwn = useCallback(() => {
    const pending = ownRef.current;
    ownRef.current = null;
    setOwnOffer(null);
    if (pending) void exec(pending.call, pending.h, true);
  }, [exec]);

  return { busy, run, ownOffer, acceptOwn };
}

/** One RPC as a BuyCall. */
export function rpcCall(fn: string, args: Record<string, unknown>): BuyCall {
  return async (topUp: boolean) => {
    const client = await authedClient();
    const { data, error } = await client.rpc(fn, { ...args, p_top_up: topUp });
    if (error) throw error;
    return (data ?? {}) as StoreAnswer;
  };
}
