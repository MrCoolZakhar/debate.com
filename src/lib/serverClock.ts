// ============================================================
// src/lib/serverClock.ts
// One clock for every device: the database's.
//
// Every session clock is an ANCHOR (a start timestamp plus a duration) that each device
// turns into "time left" with its own wall clock. That is only correct if every device
// agrees on what "now" is, and phones and laptops routinely do not: production scoring
// logs show devices 11 s, 40 s and almost 10 hours off (audit T-1). A laptop 40 s fast
// that stamps a speaker's `started_at` takes 40 s off every phone; a phone 60 s fast
// shows a caucus at 0:00 while debate continues.
//
// So each device measures its offset against `server_now()` (a one-line SQL function)
// and every place that STAMPS or READS an anchor uses `serverNow()` instead of `Date.now()`.
//
//   offset = serverTime + rtt / 2 - receivedAt
//
// When the measurement happens (kept deliberately sparse: at the busiest hour it was
// tens of thousands of requests):
//   - LAZILY. Importing this file measures nothing. The first call of `serverNow()`,
//     `serverNowIso()`, `serverClockOffsetMs()`, `serverClockMeasured()`,
//     `subscribeServerClock()` or `ensureServerClock()` starts it and installs the
//     listeners, so only code that really needs the clock pays for it.
//   - Once on load (one sample when this browser stored an offset, else at most two).
//     The stored offset is used until it lands, but is never trusted as measured: the
//     device clock may have been corrected since it was stored.
//   - Tab becomes visible: when the last successful measurement is 10 minutes old, or at
//     once when the device clock jumped while hidden (wall clock vs monotonic clock).
//   - Back online: only when the last attempt is 60 seconds old.
//   - Samples: 1 when an offset is already known, otherwise at most 2; a first sample with
//     a round trip under 500 ms is accepted at once, else the lower round trip of the two.
// Until the first measurement lands the offset is the stored one, else 0 (the old behaviour).
// ============================================================

import { supabase } from './supabase';
import { OFFLINE_RESILIENCE } from './offlineResilience';

// Offline resilience (phase 1): the last measured offset is kept in localStorage (this
// origin) and used from the first render of the next load, until a fresh measurement
// succeeds, so a reload with no connection keeps every timer right. Ignored when older than
// a week or implausible. It is always re-measured on load (one sample).
const OFFSET_STORAGE_KEY = 'gavelling-server-clock-offset';
const OFFSET_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const VISIBLE_REMEASURE_MS = 10 * 60 * 1000;
const ONLINE_REMEASURE_MS = 60 * 1000;
const GOOD_RTT_MS = 500;

function readStoredOffset(): { o: number; at: number } | null {
  if (!OFFLINE_RESILIENCE || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFSET_STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { o?: unknown; at?: unknown };
    const o = typeof v.o === 'number' ? v.o : NaN;
    const at = typeof v.at === 'number' ? v.at : NaN;
    if (!Number.isFinite(o) || !Number.isFinite(at)) return null;
    if (Math.abs(Date.now() - at) > OFFSET_MAX_AGE_MS) return null;
    if (Math.abs(o) > 2 * 24 * 60 * 60 * 1000) return null;
    return { o: Math.round(o), at };
  } catch {
    return null;
  }
}

function storeOffset(o: number) {
  if (!OFFLINE_RESILIENCE || typeof window === 'undefined') return;
  try { window.localStorage.setItem(OFFSET_STORAGE_KEY, JSON.stringify({ o, at: Date.now() })); } catch { /* storage blocked */ }
}

const stored = readStoredOffset();
let offsetMs = stored ? stored.o : 0;
let measured = false;
let lastSuccessAt = 0;
// Date.now() - performance.now() at the last measurement: if it moves by more than a
// second, the device's wall clock was changed (by the user or NTP) and the offset is stale.
let wallBase: number | null = null;
const currentWallBase = () =>
  (typeof performance !== 'undefined' && typeof performance.now === 'function') ? Date.now() - performance.now() : null;
let lastAttemptAt = 0;
let inFlight: Promise<void> | null = null;
let installed = false;
const listeners = new Set<(offsetMs: number) => void>();

/** Milliseconds this device's clock is BEHIND the database (negative when it is ahead). */
export function serverClockOffsetMs(): number {
  ensureServerClock();
  return offsetMs;
}

/** True once a measurement on this page load has succeeded. */
export function serverClockMeasured(): boolean {
  ensureServerClock();
  return measured;
}

/** The database's "now", in epoch ms, as seen from this device. Use this, never Date.now(),
 *  wherever the value is compared with or written as a session timestamp. */
export function serverNow(): number {
  if (!installed) ensureServerClock();
  return Date.now() + offsetMs;
}

/** `serverNow()` as an ISO string, for stamping anchors (`started_at`, `totalStartedAt`,
 *  `suspended_at`, `ended_at`, `expires_at`). */
export function serverNowIso(): string {
  return new Date(serverNow()).toISOString();
}

/** Subscribe to offset changes. Fires immediately with the current value. */
export function subscribeServerClock(fn: (offsetMs: number) => void): () => void {
  ensureServerClock();
  listeners.add(fn);
  fn(offsetMs);
  return () => { listeners.delete(fn); };
}

async function sampleOnce(): Promise<{ offset: number; rtt: number } | null> {
  const sentAt = Date.now();
  const { data, error } = await supabase.rpc('server_now');
  const receivedAt = Date.now();
  if (error || typeof data !== 'string') return null;
  const serverMs = new Date(data).getTime();
  if (!Number.isFinite(serverMs)) return null;
  const rtt = Math.max(0, receivedAt - sentAt);
  return { offset: serverMs + rtt / 2 - receivedAt, rtt };
}

/** Measure (or re-measure) the offset. Concurrent callers share one measurement. Never
 *  throws; a failed measurement keeps the previous offset. */
export function syncServerClock(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (inFlight) return inFlight;
  lastAttemptAt = Date.now();
  // One sample when an offset is already known (stored or measured), else at most two.
  const maxSamples = stored || measured ? 1 : 2;
  inFlight = (async () => {
    try {
      let best: { offset: number; rtt: number } | null = null;
      for (let i = 0; i < maxSamples; i++) {
        const s = await sampleOnce();
        if (s && (!best || s.rtt < best.rtt)) best = s;
        // A reasonable round trip is good enough; stop early.
        if (best && best.rtt < GOOD_RTT_MS) break;
      }
      // A round trip longer than 10 s says more about the network than the clock.
      if (best && best.rtt < 10_000) {
        const next = Math.round(best.offset);
        const changed = !measured || Math.abs(next - offsetMs) >= 250;
        offsetMs = next;
        measured = true;
        lastSuccessAt = Date.now();
        wallBase = currentWallBase();
        storeOffset(next);
        if (changed) listeners.forEach((fn) => { try { fn(offsetMs); } catch { /* listener bug must not break the clock */ } });
      }
    } catch {
      /* keep the previous offset */
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Start the clock: measure now and install the online / visibility triggers, once per
 *  page. Called lazily by every reader of
 *  the clock; safe to call often. Nothing runs at import. */
export function ensureServerClock(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;
  void syncServerClock();
  window.addEventListener('online', () => {
    if (Date.now() - lastAttemptAt >= ONLINE_REMEASURE_MS) void syncServerClock();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const base = currentWallBase();
    const clockJumped = wallBase !== null && base !== null && Math.abs(base - wallBase) > 1000;
    if (clockJumped || Date.now() - lastSuccessAt >= VISIBLE_REMEASURE_MS) void syncServerClock();
  });
}
