'use client';

// ── The Store sale (prompt 85, 27 Nov 2026) ─────────────────────────────────
//
// useStoreSale() is the sale running right now, or null. The answer comes from
// store_sale_now() (anon and authenticated; null when none runs), read ONCE per
// page load through /api/store-sale (the server reads the RPC, the CDN shares it
// for a minute) and kept in one module store, so every
// reader (the Store page, prompt 86's Credits and Unlimited, prompt 87's bar)
// shares it. A failed read is null: no sale shows.
//
// Preview: ?sale_preview=<key> reads that row from store_sales instead and
// treats it as running, with ends_at as stored. It changes the LOOK only; the
// checkout (create-subscription-checkout) still charges what is really running.
//
// useSaleCountdown(endsAt) is display only (Date.now(), one tick a second
// while the tab is visible) and answers null at zero, when the sale UI hides.
// No price is typed here: prices come from src/lib/creditPricing.ts,
// unlimitedPricing() and the sale row.

import { createContext, createElement, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

/** The Christmas 2026 sale, Motion to Gift (prompt 15): the Store's Christmas look, the gift theme. */
export const CHRISTMAS_SALE_KEY = 'christmas_2026';

export interface StoreSale {
  key: string;
  title: string;
  starts_at: string;
  ends_at: string;
  credits_bogo: boolean;
  unlimited_year_gift: boolean;
  /** The first year of the yearly plan during the sale, in cents; null = the normal price. */
  unlimited_year_first_cents: number | null;
}

export function parseSale(raw: unknown): StoreSale | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (typeof a.key !== 'string' || typeof a.ends_at !== 'string' || typeof a.starts_at !== 'string') return null;
  const cents = a.unlimited_year_first_cents;
  return {
    key: a.key,
    title: typeof a.title === 'string' ? a.title : '',
    starts_at: a.starts_at,
    ends_at: a.ends_at,
    credits_bogo: a.credits_bogo === true,
    unlimited_year_gift: a.unlimited_year_gift === true,
    unlimited_year_first_cents: typeof cents === 'number' && Number.isFinite(cents) && cents > 0 ? Math.round(cents) : null,
  };
}

// ── One module store ────────────────────────────────────────────────────────

let current: StoreSale | null = null;
/** True once readSale() has answered (a failed read is known and null). */
let known = false;
let started = false;
const listeners = new Set<() => void>();

function set(next: StoreSale | null) {
  current = next;
  known = true;
  listeners.forEach((l) => l());
}

const SALE_CACHE_KEY = 'gavelling-store-sale';
const SALE_CACHE_MS = 30 * 60_000; // Vercel cost, 8 Dec 2026: was 5 minutes

/** The last /api/store-sale answer this browser read (localStorage, shared by every tab: Vercel cost round 5, 4 Dec 2026; a new tab no longer asks again), while under 30 minutes old and not past its ends_at; undefined otherwise. */
function readCachedSale(): unknown {
  try {
    const raw = localStorage.getItem(SALE_CACHE_KEY);
    if (!raw) return undefined;
    const saved = JSON.parse(raw) as { at?: unknown; body?: unknown };
    if (typeof saved.at !== 'number' || Date.now() - saved.at > SALE_CACHE_MS || Date.now() < saved.at) return undefined;
    const body = saved.body as { ends_at?: unknown } | null | undefined;
    // A remembered sale that has ended since is asked again, so it never outlives its end.
    if (body && typeof body.ends_at === 'string' && Date.parse(body.ends_at) <= Date.now()) return undefined;
    return saved.body ?? null;
  } catch {
    return undefined;
  }
}

function writeCachedSale(body: unknown) {
  try { localStorage.setItem(SALE_CACHE_KEY, JSON.stringify({ at: Date.now(), body: body ?? null })); } catch { /* no storage: read again next load */ }
}

async function readSale(): Promise<StoreSale | null> {
  let preview: string | null = null;
  try { preview = new URLSearchParams(window.location.search).get('sale_preview'); } catch { preview = null; }
  try {
    if (preview) {
      const { data, error } = await supabase
        .from('store_sales')
        .select('key, title, starts_at, ends_at, credits_bogo, unlimited_year_gift, unlimited_year_first_cents')
        .eq('key', preview)
        .maybeSingle();
      return error ? null : parseSale(data);
    }
    // The running sale comes from /api/store-sale (store_sale_now() read once a minute on
    // the server and shared by the CDN), not from one database call per page view. The
    // answer is kept for 5 minutes in this tab (Vercel cost, 3 Dec 2026: the read ran on
    // every full page load, about 28,000 requests a day), the same 5 minutes the Store
    // pages themselves now keep it.
    const cached = readCachedSale();
    if (cached !== undefined) return parseSale(cached);
    const res = await fetch('/api/store-sale');
    if (!res.ok) return null;
    const body: unknown = await res.json();
    writeCachedSale(body);
    return parseSale(body);
  } catch {
    return null;
  }
}

function load() {
  if (started || typeof window === 'undefined') return;
  started = true;
  void readSale().then(set);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

// ── The server's seed (prompt 17) ───────────────────────────────────────────
// The Store layout reads store_sale_now() on the server and hands it down, so
// /store and /store/credits paint their sale look on the first frame. Until the
// browser read answers, useStoreSale() and useStoreSaleKnown() answer the seed,
// on the server render and on the first client render alike. Once readSale()
// answers, the module store wins as before. The seed is NEVER written into the
// module variables (on the server they are shared between requests). With
// ?sale_preview in the URL the seed is dropped after mount and the preview reads
// in the browser as before. Pages outside /store get no seed.

interface Seed { seeded: boolean; sale: StoreSale | null }
const NO_SEED: Seed = { seeded: false, sale: null };
const StoreSaleSeed = createContext<Seed>(NO_SEED);

export function StoreSaleSeedProvider({ initialSale, children }: { initialSale: unknown; children: ReactNode }) {
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    let p = false;
    try { p = new URLSearchParams(window.location.search).has('sale_preview'); } catch { p = false; }
    // Read after mount so the first client render matches the server's HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p) setPreview(true);
  }, []);
  const [seed] = useState<Seed>(() => ({ seeded: true, sale: parseSale(initialSale) }));
  return createElement(StoreSaleSeed.Provider, { value: preview ? NO_SEED : seed }, children);
}

/** The sale running right now (or the previewed one), null when none. With `wait` (a quick-visit page) nothing is
 *  asked over the network: only an answer this browser already has, or a preview, counts until `wait` ends. */
export function useStoreSale(wait = false): StoreSale | null {
  const seed = useContext(StoreSaleSeed);
  const sale = useSyncExternalStore(subscribe, () => current, () => null);
  const k = useSyncExternalStore(subscribe, () => known, () => false);
  useEffect(() => {
    if (wait && readCachedSale() === undefined && !window.location.search.includes('sale_preview')) return;
    load();
  }, [wait]);
  return seed.seeded && !k ? seed.sale : sale;
}

/** Whether the sale read has answered yet (prompt 94): until then the Store draws
 *  neither the sale nor the plain look, so it never flashes one and jumps to the other.
 *  Inside the Store the server's seed counts as an answer (prompt 17). */
export function useStoreSaleKnown(): boolean {
  const seed = useContext(StoreSaleSeed);
  const k = useSyncExternalStore(subscribe, () => known, () => false);
  useEffect(() => { load(); }, []);
  return k || seed.seeded;
}

/** The running sale, dropped to null the moment its ends_at passes (one timer, no tick). */
export function useRunningSale(wait = false): StoreSale | null {
  const sale = useStoreSale(wait);
  const [endedKey, setEndedKey] = useState<string | null>(null);
  useEffect(() => {
    if (!sale) return;
    const left = Date.parse(sale.ends_at) - Date.now();
    // setTimeout caps at about 24.8 days; a longer sale is re-checked on the next load.
    if (!Number.isFinite(left) || left > 2_000_000_000) return;
    const id = window.setTimeout(() => setEndedKey(sale.key + sale.ends_at), Math.max(0, left));
    return () => window.clearTimeout(id);
  }, [sale]);
  return !sale || endedKey === sale.key + sale.ends_at ? null : sale;
}

// ── The countdown (display only) ────────────────────────────────────────────

export interface Countdown { d: string; h: string; m: string; s: string }

const two = (n: number) => String(Math.max(0, n)).padStart(2, '0');

function countdownAt(endsAt: string, now: number): Countdown | null {
  const end = Date.parse(endsAt);
  if (!Number.isFinite(end)) return null;
  const left = Math.floor((end - now) / 1000);
  if (left <= 0) return null;
  return {
    d: two(Math.floor(left / 86400)),
    h: two(Math.floor((left % 86400) / 3600)),
    m: two(Math.floor((left % 3600) / 60)),
    s: two(left % 60),
  };
}

/** {d,h,m,s} as two-digit strings until endsAt, null at zero (or with no date). */
export function useSaleCountdown(endsAt: string | null | undefined): Countdown | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    let id: number | null = null;
    const start = () => {
      if (id !== null || document.visibilityState !== 'visible') return;
      id = window.setInterval(() => setNow(Date.now()), 1000);
    };
    const stop = () => { if (id !== null) { window.clearInterval(id); id = null; } };
    const onVis = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); start(); } else stop(); };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [endsAt]);
  return endsAt ? countdownAt(endsAt, now) : null;
}

/** "Wednesday 2 December": the UTC day, the day the sale is announced for, wherever the
 *  viewer is (shown in capitals by CSS). The countdown still counts to the exact moment. */
export function saleEndLabel(endsAt: string): string {
  const d = new Date(endsAt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
