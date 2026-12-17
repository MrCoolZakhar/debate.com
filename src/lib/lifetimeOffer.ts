'use client';

// ── Unlimited for life (gift 20, 20 Dec 2026 to 1 Jan 2027) ────────────────
//
// ONE reader for the offer: rpc unlimited_lifetime_offer() answers
// { live, price_cents, currency, starts_at, ends_at, owned } (anon or signed
// in; owned is true when the signed-in person already has plan
// unlimited_lifetime). One module store, read once per page load, straight
// from the database (the signed-in client when there is a user, the anon
// client when there is none), never through a Vercel route. It reads again
// when the user changes, when onPlanChanged fires (a purchase landed) and when
// the offer's end time passes. A failed read is { live: false, known: true }:
// nothing about the offer shows. No price is typed anywhere: priceCents goes
// through formatUsd.
//
// While the offer is live no screen sells the yearly plan (both cost the
// same): UnlimitedPopup, the Store, /store/credits and Plan and Credits read
// `live` here.

import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { supabase } from '@/lib/supabase';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { onPlanChanged } from '@/lib/unlimitedStatus';

export interface LifetimeOffer {
  live: boolean;
  priceCents: number;
  endsAt: string | null;
  owned: boolean;
  /** False until the first read has answered (screens draw what they drew before). */
  known: boolean;
}

const UNKNOWN: LifetimeOffer = { live: false, priceCents: 0, endsAt: null, owned: false, known: false };
const FAILED: LifetimeOffer = { live: false, priceCents: 0, endsAt: null, owned: false, known: true };

let state: LifetimeOffer = UNKNOWN;
/** Whose answer `state` is ('' signed out, null never read). */
let readFor: string | null = null;
let seq = 0;
let endTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit(next: LifetimeOffer) {
  state = next;
  listeners.forEach((l) => l());
}

function armEndTimer(endsAt: string | null) {
  if (endTimer) { clearTimeout(endTimer); endTimer = null; }
  if (!endsAt) return;
  const ms = new Date(endsAt).getTime() - Date.now();
  // setTimeout caps at about 24.8 days; past that the next page load reads again anyway.
  if (!Number.isFinite(ms) || ms > 2_000_000_000) return;
  endTimer = setTimeout(() => { if (readFor !== null) void load(readFor); }, Math.max(0, ms) + 1500);
}

export function parseLifetimeOffer(data: unknown): LifetimeOffer {
  const a = (data ?? {}) as Record<string, unknown>;
  const price = typeof a.price_cents === 'number' && a.price_cents > 0 ? a.price_cents : 0;
  const endsAt = typeof a.ends_at === 'string' ? a.ends_at : null;
  const ended = endsAt ? new Date(endsAt).getTime() <= Date.now() : false;
  return {
    live: a.live === true && price > 0 && !ended,
    priceCents: price,
    endsAt,
    owned: a.owned === true,
    known: true,
  };
}

async function load(userKey: string) {
  const mine = ++seq;
  readFor = userKey;
  let next: LifetimeOffer = FAILED;
  try {
    const client = userKey ? await getFreshAuthedClient() : null;
    const { data, error } = await (client ?? supabase).rpc('unlimited_lifetime_offer');
    if (!error) next = parseLifetimeOffer(data);
  } catch { /* a failed read shows nothing */ }
  if (mine !== seq) return;
  emit(next);
  armEndTimer(next.live ? next.endsAt : null);
}

let planHooked = false;
function hookPlanChanges() {
  if (planHooked) return;
  planHooked = true;
  onPlanChanged(() => { if (readFor !== null) void load(readFor); });
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The offer, read once per page load (and again on a user change, a plan change and at its end). */
export function useLifetimeOffer(): LifetimeOffer {
  const { user, loading } = useAuth();
  const userKey = user?.id ?? '';
  useEffect(() => {
    if (loading) return;
    hookPlanChanges();
    if (readFor === userKey) return;
    void load(userKey);
  }, [userKey, loading]);
  const snap = useSyncExternalStore(subscribe, () => state, () => UNKNOWN);
  // An answer read for another account is not this person's answer.
  return readFor === userKey ? snap : UNKNOWN;
}
