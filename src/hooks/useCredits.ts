'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { pollWithSchedule } from '@/lib/purchaseActivation';

// ── One balance, one read, many readers ──────────────────────────────────────
// The header counter, the profile menu row, the pop-up's "Your credits" and
// Manage account all read the same number through this hook. It used to be a
// private fetch per hook instance, re-run on every token refresh (8,100 calls
// in 6.5 h on 28 Nov 2026, when the database ran short of memory). Now there is
// ONE module-level store for the signed-in account: one in-flight read shared
// by every instance, the answer cached and shared, and the read starts when the
// account CHANGES (keyed on the user id, never the token or the session object),
// not when a token is renewed.
//
// What re-reads it: `refreshCreditsEverywhere()` (after a purchase, claim,
// transfer, spend or promo code: ONE read for every reader, however many
// listen), a hook mounting more than CREDITS_TTL_MS after the last good read,
// and an account change. A failed read is never stored (a number we could not
// read is not 0): the previous value stays, or null while there is none.
// Sign-out and a switch of account clear it.

interface Snapshot { balance: number | null; loading: boolean }

const CREDITS_TTL_MS = 5_000;
const SERVER_SNAPSHOT: Snapshot = { balance: null, loading: false };

let snapshot: Snapshot = SERVER_SNAPSHOT;
let storeUid: string | null = null;
let generation = 0;        // bumped when the account changes: late answers are dropped
let inflight: Promise<void> | null = null;
let queued = false;        // a refresh arrived during a read: read once more after it
let readAt = 0;            // when the last GOOD read landed (0 = none for this account)
const subscribers = new Set<() => void>();

function setSnapshot(next: Snapshot) {
  if (next.balance === snapshot.balance && next.loading === snapshot.loading) return;
  snapshot = next;
  subscribers.forEach((l) => l());
}

function subscribe(l: () => void) {
  subscribers.add(l);
  return () => { subscribers.delete(l); };
}

/** Point the store at an account. A different account (or none) clears it. */
function pointStoreAt(uid: string | null) {
  if (storeUid === uid) return;
  storeUid = uid;
  generation += 1;
  inflight = null;
  queued = false;
  readAt = 0;
  setSnapshot(SERVER_SNAPSHOT);
}

async function runReads(gen: number): Promise<void> {
  try {
    do {
      queued = false;
      let value: number | null = null;
      try { value = await readCreditBalance(); } catch { value = null; }
      if (gen !== generation) return;
      if (value !== null) {
        readAt = Date.now();
        setSnapshot({ balance: value, loading: true });
      }
    } while (queued && gen === generation);
  } finally {
    if (gen === generation) {
      inflight = null;
      setSnapshot({ balance: snapshot.balance, loading: false });
    }
  }
}

/** Read now, or ask the read already running to go once more after it. */
function readShared(): Promise<void> {
  if (!storeUid) return Promise.resolve();
  if (inflight) { queued = true; return inflight; }
  setSnapshot({ balance: snapshot.balance, loading: true });
  inflight = runReads(generation);
  return inflight;
}

/** Tell every reader the number moved: ONE read, shared by all of them. */
export function refreshCreditsEverywhere(): void {
  if (!storeUid) return;
  if (subscribers.size === 0) {
    // Nobody is showing it: forget the number, the next reader reads fresh.
    readAt = 0;
    setSnapshot(SERVER_SNAPSHOT);
    return;
  }
  void readShared();
}

/** Reads the balance fresh, off the SDK's current token (never a captured one). */
export async function readCreditBalance(): Promise<number | null> {
  const client = await getFreshAuthedClient();
  if (!client) return null;
  const { data, error } = await client.rpc('credit_balance');
  return !error && typeof data === 'number' ? data : null;
}

/**
 * After a payment: the webhook that grants the credits lands a few seconds
 * later, so poll until the balance moves off `previous` (every 1.5 s for 30 s,
 * then every 10 s for 2 more minutes, the same schedule as Unlimited; a notice
 * says so while it waits), refreshing every reader the moment it moves.
 * Resolves with the new balance, or null if it never moved.
 */
export async function pollCreditsUntilChanged(previous: number | null): Promise<number | null> {
  let now: number | null = null;
  const landed = await pollWithSchedule('credits', async () => {
    now = await readCreditBalance();
    return now !== null && now !== previous;
  });
  refreshCreditsEverywhere();
  return landed ? now : null;
}

export function useCredits() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const snap = useSyncExternalStore(subscribe, () => snapshot, () => SERVER_SNAPSHOT);

  // Keyed on the user id only: a token refresh or a new session object changes
  // nothing here.
  useEffect(() => {
    pointStoreAt(uid);
    if (!uid) return;
    if (inflight) return;
    if (readAt === 0 || Date.now() - readAt > CREDITS_TTL_MS) void readShared();
  }, [uid]);

  const refresh = useCallback(async () => {
    pointStoreAt(uid);
    await readShared();
  }, [uid]);

  // Until the effect has pointed the store at this account, show nothing
  // rather than the previous account's number.
  const mine = storeUid === uid;
  return { balance: mine ? snap.balance : null, loading: mine ? snap.loading : false, refresh };
}
