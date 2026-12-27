'use client';

// The Christmas discount (advent gift 6, owners, 5 Dec 2026): the person's own % off every credit purchase
// for themselves until 06:00 UTC on 1 January (Christian, 27 Dec 2026). The server is the truth: my_credit_discount() gives the %,
// credit_price_cents_for(qty, pct) the price and create-credit-checkout charges it; the client never sends
// a price or a %. Read ONCE per browser session per user (sessionStorage), re-read only when gift 6 lands
// its spin ('gv-credit-discount-changed', fired by announceCreditDiscountChanged in src/lib/advent.ts).
// A failed read is no discount: prices stay normal. Gifts are never discounted. No odds or caps in any copy.

import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';

export type CreditDiscount = { pct: number | null; endsAt: string | null; known: boolean };

const NONE: CreditDiscount = { pct: null, endsAt: null, known: true };
const UNKNOWN: CreditDiscount = { pct: null, endsAt: null, known: false };
const EVENT = 'gv-credit-discount-changed';
const cacheKey = (uid: string) => `gv-credit-discount:${uid}`;

let state: { uid: string | null; value: CreditDiscount } = { uid: null, value: UNKNOWN };
let loading: string | null = null;
const listeners = new Set<() => void>();

function set(uid: string | null, value: CreditDiscount) {
  state = { uid, value };
  listeners.forEach((l) => l());
}

function readCache(uid: string): CreditDiscount | null {
  try {
    const raw = window.sessionStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    const o = JSON.parse(raw) as { pct?: unknown; endsAt?: unknown };
    return { pct: typeof o.pct === 'number' ? o.pct : null, endsAt: typeof o.endsAt === 'string' ? o.endsAt : null, known: true };
  } catch { return null; }
}
function writeCache(uid: string, v: CreditDiscount) {
  try { window.sessionStorage.setItem(cacheKey(uid), JSON.stringify({ pct: v.pct, endsAt: v.endsAt })); } catch { /* private mode */ }
}
function dropCache(uid: string) {
  try { window.sessionStorage.removeItem(cacheKey(uid)); } catch { /* private mode */ }
}

async function load(uid: string, force = false) {
  if (!force) {
    const cached = readCache(uid);
    if (cached) { set(uid, cached); return; }
  }
  if (loading === uid && !force) return;
  loading = uid;
  let value: CreditDiscount = NONE;
  try {
    const client = await getFreshAuthedClient();
    if (client) {
      const { data, error } = await client.rpc('my_credit_discount');
      const o = (error ? null : data) as { pct?: unknown; ends_at?: unknown } | null;
      if (o && typeof o.pct === 'number' && o.pct > 0 && o.pct < 100) {
        value = { pct: o.pct, endsAt: typeof o.ends_at === 'string' ? o.ends_at : null, known: true };
      }
      if (!error) writeCache(uid, value);
    }
  } catch { /* a failed read is no discount */ }
  if (loading === uid) loading = null;
  if (state.uid === uid || state.uid === null) set(uid, value);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

let eventBound = false;
function bindEvent() {
  if (eventBound || typeof window === 'undefined') return;
  eventBound = true;
  window.addEventListener(EVENT, () => {
    const uid = state.uid;
    if (!uid) return;
    dropCache(uid);
    void load(uid, true);
  });
}

function live(v: CreditDiscount): CreditDiscount {
  if (v.pct === null || !v.endsAt) return v;
  const end = Date.parse(v.endsAt);
  return Number.isFinite(end) && Date.now() > end ? { ...NONE } : v;
}

/** The signed-in person's live Christmas discount; signed out is pct null at once. */
export function useCreditDiscount(): CreditDiscount {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.id ?? null;
  const snap = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    bindEvent();
    if (!uid) { if (!authLoading) set(null, NONE); return; }
    if (state.uid !== uid) { set(uid, UNKNOWN); void load(uid); }
  }, [uid, authLoading]);
  if (!uid) return authLoading ? UNKNOWN : NONE;
  if (snap.uid !== uid) return UNKNOWN;
  return live(snap.value);
}

/** The database's credit_price_cents_for: the bundle's normal price less the %, never under 50 cents. */
export function discountedCents(normalCents: number, pct: number | null): number {
  if (!pct) return normalCents;
  return Math.max(50, Math.round((normalCents * (100 - pct)) / 100));
}

/** Gift 6's teaser window: 06:00 UTC 6 Dec 2026 to 06:00 UTC 1 Jan 2027 (the client clock is fine here). */
export function doorSixTeaserLive(): boolean {
  const now = Date.now();
  return now >= Date.UTC(2026, 11, 6, 6, 0, 0) && now <= Date.UTC(2027, 0, 1, 6, 0, 0);
}
