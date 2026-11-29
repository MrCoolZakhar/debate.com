'use client';

// ── Session sync: one realtime → state pipeline for the chair, delegate and advisor pages ──
//
// What this replaces, and why (audit 14 Sep 2026, R-1 / R-2 / R-3 / R-4 / PERF-1..3 / P-4):
//
//  * ONE shared `fetchSeq` counter per page, so a newer fetch of ANY slice cancelled an older
//    fetch of a DIFFERENT slice. A caucus accept fires 4-5 writes at once; the phone kept the
//    delegates refetch and threw away the committees refetch that carried the caucus. Here
//    every slice has its own counter: a newer fetch of slice X supersedes an older fetch of X
//    and never touches Y.
//  * One refetch per event. 190 "All present" row events meant 190 roster refetches on every
//    phone. Events are now COALESCED: a slice marked dirty is fetched once, a short trailing
//    window (default 200 ms) after the first event that dirtied it.
//  * `committees` events refetched the whole committee (8 queries, every message). Each event
//    now refetches only its own slice; the committee ROW alone for `committees`. Messages are
//    never refetched outside a catch-up: the realtime INSERT payload is merged by id.
//  * A failed read (P-4) is null and is never applied. It is retried a couple of times.
//  * Catch-up (R-4): realtime does not replay what was missed while the socket was down or
//    the tab was asleep. On re-SUBSCRIBED, on the tab becoming visible and on `online`, every
//    slice is refetched through the same sequencing.
//
// This module holds no React state. Pages pass an `apply` callback that decides how a fresh
// slice lands (the chair page defers slices it owns optimistically; see RULE 4 in AGENTS.md)
// and may return a number of milliseconds to fetch that slice again later instead.

import type { Committee, Delegate, SpeakerEntry, PendingMotion, CommitteeDocument } from './types';
import {
  getCommitteeRowById,
  getDelegatesList,
  getSpeakersLists,
  getCurrentSpeakerRow,
  getPendingMotionsList,
  getDocumentsList,
  getMessagesList,
  subscribeToCommittee,
  messageFromRow,
  currentSpeakerFromPayload,
  type CommitteeTable,
  type CommitteeChangePayload,
  type RealtimeStatus,
  gslDedupeApplies,
} from './committeeService';
import { OFFLINE_RESILIENCE } from './offlineResilience';
import { nudgeParkedWrites } from './writeStatus';
import { isRoomOrderCaucus, roomOrderQueueWith } from './roomOrderQueue';

export type SyncSlice = 'row' | 'delegates' | 'lists' | 'currentSpeaker' | 'motions' | 'documents' | 'messages';

export const ALL_SYNC_SLICES: SyncSlice[] = ['row', 'delegates', 'lists', 'currentSpeaker', 'motions', 'documents', 'messages'];

const SLICE_OF_TABLE: Partial<Record<CommitteeTable, SyncSlice>> = {
  committees: 'row',
  delegates: 'delegates',
  speakers_list: 'lists',
  current_speaker: 'currentSpeaker',
  motions: 'motions',
  documents: 'documents',
  messages: 'messages',
};

export interface SliceData {
  row: Committee;   // row fields only; take them with rowFields()
  delegates: Delegate[];
  lists: { speakersList: SpeakerEntry[]; caucusQueue: SpeakerEntry[] };
  currentSpeaker: { currentSpeaker: SpeakerEntry | null; speakerTimeRemaining: number; speakerStartedAt: string | null; speakerSeatedAt: string | null };
  motions: PendingMotion[];
  documents: CommitteeDocument[];
  messages: Committee['messages'];
}

/** Everything getCommitteeByCode takes from the `committees` row itself. */
export const ROW_FIELDS = [
  'id', 'code', 'name', 'topic', 'chairName', 'chairNames', 'phase', 'speakerTimeLimit', 'caucus',
  'createdAt', 'suspendedAt', 'endedAt', 'expiresAt', 'resumingChair', 'dbChairJoinSuffix',
  'dbHeadChair', 'dbHeadChairDevice', 'dbSeparateChairCode', 'dbSettings', 'dbScoring', 'dbGslHeldFloors', 'sessionOrigin',
] as const satisfies readonly (keyof Committee)[];

export type CommitteeRowFields = Pick<Committee, (typeof ROW_FIELDS)[number]>;

export function rowFields(fresh: Committee): CommitteeRowFields {
  const out = {} as Record<string, unknown>;
  for (const k of ROW_FIELDS) out[k] = fresh[k];
  return out as CommitteeRowFields;
}

async function fetchSlice<S extends SyncSlice>(committeeId: string, slice: S, messagesSinceMs?: number | null): Promise<SliceData[S] | null> {
  switch (slice) {
    case 'row': return (await getCommitteeRowById(committeeId)) as SliceData[S] | null;
    case 'delegates': return (await getDelegatesList(committeeId)) as SliceData[S] | null;
    case 'lists': return (await getSpeakersLists(committeeId)) as SliceData[S] | null;
    case 'currentSpeaker': return (await getCurrentSpeakerRow(committeeId)) as SliceData[S] | null;
    case 'motions': return (await getPendingMotionsList(committeeId)) as SliceData[S] | null;
    case 'documents': return (await getDocumentsList(committeeId)) as SliceData[S] | null;
    case 'messages': return (await getMessagesList(committeeId, messagesSinceMs)) as SliceData[S] | null;
    default: return null;
  }
}

/** When the fetch started, and the page's local-write counter at that moment (R-1). */
export interface FetchMeta { startedAt: number; localWriteSeqAtStart: number; catchUp: boolean }

export type ConnectionState = 'live' | 'reconnecting' | 'offline';

export interface SessionSyncOptions {
  committeeId: string;
  /** Realtime tables to bind. Delegate/advisor pages omit feedback + session_broadcasts. */
  tables: CommitteeTable[];
  /** Slices this page keeps in sync (and refetches on catch-up). */
  slices: SyncSlice[];
  /**
   * Land one fresh slice. Return a number of milliseconds to throw this result away and
   * fetch the slice again after that delay (the chair's debounce and local-write guard).
   */
  apply: (slice: SyncSlice, data: SliceData[SyncSlice], meta: FetchMeta) => number | void;
  /** Consume an event before slice mapping (feedback, broadcasts). Return true when handled. */
  onEvent?: (table: CommitteeTable, payload?: CommitteeChangePayload) => boolean | void;
  /** A realtime `messages` INSERT, already mapped. Without it, messages are refetched. */
  onMessage?: (message: Committee['messages'][number]) => void;
  /** Delay before an event-triggered fetch of this slice (default COALESCE_MS). */
  delayFor?: (slice: SyncSlice, table: CommitteeTable) => number;
  /** Should this event mark its slice at all? (The Moderator ignores current_speaker, RULE 6.) */
  wants?: (table: CommitteeTable) => boolean;
  /** The page's local optimistic-write counter, stamped on every fetch (R-1). */
  getLocalWriteSeq?: () => number;
  onConnection?: (state: ConnectionState) => void;
  /** A catch-up (wake / reconnect / online) started, and all its fetches have returned. */
  /** 'failed': every read of the catch-up failed, so nothing fresh was seen. */
  onCatchUp?: (phase: 'start' | 'done' | 'failed') => void;
  /**
   * Is this a PASSIVE device (a delegate phone, a Commenter)? Read at trigger time, so a role
   * that changes is honoured. Only a passive device spreads and rations its catch-ups:
   * automatic ones (re-SUBSCRIBED, visible, online, heartbeat wake) wait 0 to 2.5 s, a
   * hidden tab does not catch up from the heartbeat (it is flagged and catches up when
   * visible, `isFresh()` false meanwhile), and a tab hidden under 20 s refetches nothing on
   * return. A device that is not passive (the Moderator, the default) behaves exactly as
   * before: every trigger catches up at once and `isFresh()` never waits on visibility. A
   * catch-up the page asks for through `catchUp(...)` is never delayed on either.
   */
  passive?: () => boolean;
  /**
   * Only with `passive`: a tab hidden under 20 s refetches nothing on return. Chairs (desktop)
   * set it; delegate phones do not, because a phone's socket can die silently in a short
   * background and its return must refetch at once.
   */
  skipQuickReturn?: boolean;
}

export interface SessionSync {
  /** Fetch this slice after `delayMs` (earliest pending request wins). */
  mark: (slice: SyncSlice, delayMs?: number) => void;
  /** Refetch every slice (or only these) now, as a catch-up. `force` skips the 1 s throttle:
   *  use it when the caller KNOWS its state went stale after the last catch-up started (a
   *  conditional write that did not land, a resync whose snapshot predates a local write). */
  catchUp: (only?: SyncSlice[], opts?: { force?: boolean }) => void;
  /** Offline resilience: fetch ONE slice again now, flagged as a catch-up read (so the
   *  Moderator's current_speaker rule accepts it), without starting or settling a catch-up.
   *  Used when a write this device was holding a slice back for has landed. */
  refetch: (slice: SyncSlice) => void;
  /**
   * R-6: may an AUTOMATIC write (caucus expiry, stop-at-zero) trust local state right now?
   * False while a catch-up is outstanding, and false (starting one) when this page has
   * evidently just woken: the heartbeat has not run for WAKE_GAP_MS. On a PASSIVE device it
   * is also false while a catch-up waits out its jitter and while a HIDDEN tab has missed
   * the heartbeat (flagged, it catches up when visible). Callers re-run when
   * onCatchUp('done') fires.
   */
  isFresh: () => boolean;
  stop: () => void;
}

export const COALESCE_MS = 200;
const NULL_RETRY_MS = 2000;
const NULL_RETRIES = 2;
const CATCH_UP_THROTTLE_MS = 1000;
// A laptop lid or a locked phone freezes timers. The heartbeat notices the gap on wake,
// even when no visibilitychange or online event fires (a visible tab on a sleeping laptop).
const HEARTBEAT_MS = 2000;
const WAKE_GAP_MS = 10000;
const ONLINE_SETTLE_MS = 8000;
// A tab that was hidden for less than this has missed nothing the socket did not deliver.
const HIDDEN_CATCH_UP_MS = 20000;
// How far a passive device spreads its automatic catch-ups.
const PASSIVE_JITTER_MS = 2500;
// Incremental messages reads: how far before the newest row a read has returned the next one
// starts (commit lateness, ties), and how often a FULL read is made anyway.
const MESSAGES_OVERLAP_MS = 60000;
const MESSAGES_FULL_READ_MS = 15 * 60 * 1000;

export function startSessionSync(opts: SessionSyncOptions): SessionSync {
  const { committeeId } = opts;
  const enabled = new Set(opts.slices);
  const due = new Map<SyncSlice, number>();
  const catchUpFlag = new Set<SyncSlice>();
  const seq = new Map<SyncSlice, number>();
  /** The seq of the last fetch whose result was APPLIED, per slice (S1). */
  const appliedSeq = new Map<SyncSlice, number>();
  const nullRetries = new Map<SyncSlice, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timerAt = 0;
  let stopped = false;

  // Catch-up bookkeeping: the slices of the current catch-up that have not returned yet.
  let catchUpOutstanding = new Set<SyncSlice>();
  let lastCatchUpAt = 0;
  let catchUpStartedAt = 0;
  /** Did any read of the current catch-up return data? */
  let catchUpSawData = false;
  /** The last catch-up settled with every read failed: local state is not known fresh. */
  let lastCatchUpFailed = false;

  // Messages reads are INCREMENTAL once one read has succeeded: the room's history (the
  // scoring ledger shares the table) is thousands of rows, and the page merges by id and
  // never replaces, so only rows newer than what a READ last returned are needed. The cursor
  // is the newest created_at a read returned (a DATABASE timestamp, so no device clock is
  // involved), never a realtime payload: rows missed while the socket was down must stay
  // inside the next read even when a fresh message arrives first. A FULL read is made when
  // there is no cursor (the first one, or after any failed read) and every 15 minutes.
  let messagesCursorMs: number | null = null;
  let lastFullMessagesAt = 0;
  async function fetchMessagesSlice(): Promise<SliceData['messages'] | null> {
    const now = Date.now();
    const full = messagesCursorMs === null || now - lastFullMessagesAt >= MESSAGES_FULL_READ_MS;
    let rows: SliceData['messages'] | null = null;
    try { rows = await fetchSlice(committeeId, 'messages', full ? null : (messagesCursorMs as number) - MESSAGES_OVERLAP_MS); } catch (e) { messagesCursorMs = null; throw e; }
    if (rows === null) { messagesCursorMs = null; return null; }
    if (full) lastFullMessagesAt = now;
    for (const m of rows) {
      const t = new Date(m.timestamp).getTime();
      if (Number.isFinite(t) && (messagesCursorMs === null || t > messagesCursorMs)) messagesCursorMs = t;
    }
    return rows;
  }

  const arm = () => {
    if (stopped) return;
    if (due.size === 0) { if (timer) { clearTimeout(timer); timer = null; } return; }
    const next = Math.min(...Array.from(due.values()));
    if (timer && timerAt <= next) return;
    if (timer) clearTimeout(timer);
    timerAt = next;
    timer = setTimeout(flush, Math.max(0, next - Date.now()));
  };

  const mark = (slice: SyncSlice, delayMs: number = COALESCE_MS) => {
    if (stopped || !enabled.has(slice)) return;
    const at = Date.now() + Math.max(0, delayMs);
    const cur = due.get(slice);
    if (cur === undefined || at < cur) due.set(slice, at);
    arm();
  };

  /** Settle a slice of the current catch-up. Only a fetch that STARTED after the catch-up
   *  did can settle it: an older result can now land (S1), and it must not count as fresh. */
  const settleCatchUp = (slice: SyncSlice, startedAt: number, ok = true) => {
    if (!catchUpOutstanding.has(slice) || startedAt < catchUpStartedAt) return;
    catchUpOutstanding.delete(slice);
    if (ok) catchUpSawData = true;
    if (catchUpOutstanding.size === 0) {
      lastCatchUpFailed = !catchUpSawData;
      opts.onCatchUp?.(catchUpSawData ? 'done' : 'failed');
    }
  };

  async function run(slice: SyncSlice, isCatchUp: boolean) {
    const my = (seq.get(slice) ?? 0) + 1;
    seq.set(slice, my);
    const meta: FetchMeta = { startedAt: Date.now(), localWriteSeqAtStart: opts.getLocalWriteSeq?.() ?? 0, catchUp: isCatchUp };
    let data: SliceData[SyncSlice] | null = null;
    try { data = slice === 'messages' ? await fetchMessagesSlice() : await fetchSlice(committeeId, slice); } catch (e) { console.error(`session sync: ${slice} fetch failed`, e); }
    if (stopped) return;
    // S1: drop this result only if a NEWER result of this slice has already been applied.
    // Merely being overtaken by a fetch that STARTED later is not enough: under a burst of
    // events every fetch is overtaken by the next one before it returns, and dropping each
    // of them starved the slice until the burst ended. An older result applied first is
    // simply overwritten when the newer one lands. Other slices are never affected.
    if (my < (appliedSeq.get(slice) ?? 0)) {
      // A newer FETCH that was applied has settled its own catch-up (this is then a no-op); a
      // newer realtime PAYLOAD (landPayload) settles nothing, so this read counts for it here.
      settleCatchUp(slice, meta.startedAt, data !== null);
      return;
    }
    const superseded = seq.get(slice) !== my;
    if (data === null) {
      // A newer fetch is already in flight: it carries the retry budget.
      if (superseded) return;
      // P-4: keep what we have. Try again shortly, a bounded number of times; a catch-up or
      // the next event resets the budget.
      const n = nullRetries.get(slice) ?? 0;
      if (n < NULL_RETRIES) { nullRetries.set(slice, n + 1); if (isCatchUp) catchUpFlag.add(slice); mark(slice, NULL_RETRY_MS); return; }
      settleCatchUp(slice, meta.startedAt, false);
      return;
    }
    nullRetries.delete(slice);
    let retry: number | void = undefined;
    try { retry = opts.apply(slice, data, meta); } catch (e) { console.error(`session sync: applying ${slice} failed`, e); }
    if (typeof retry !== 'number') appliedSeq.set(slice, Math.max(appliedSeq.get(slice) ?? 0, my));
    if (typeof retry === 'number') {
      if (isCatchUp) catchUpFlag.add(slice);
      mark(slice, retry);
      // A deferred catch-up slice still counts as "seen fresh data" only once it lands.
      return;
    }
    settleCatchUp(slice, meta.startedAt);
  }

  /** A realtime row that IS the whole slice (current_speaker, REPLICA IDENTITY FULL), landed
   *  through the SAME per-slice sequencing as a fetch result: it takes the next sequence
   *  number and counts as applied once `apply` took it, so a fetch that started before it
   *  (a lower number) is dropped when it returns, and any fetch that starts after it is
   *  newer than it. It settles no catch-up: catch-ups still read the row. When `apply`
   *  asks for a later re-fetch (a chair's debounce / stale guard) the slice is fetched. */
  function landPayload(slice: 'currentSpeaker', data: SliceData['currentSpeaker']) {
    const my = (seq.get(slice) ?? 0) + 1;
    seq.set(slice, my);
    nullRetries.delete(slice);
    const meta: FetchMeta = { startedAt: Date.now(), localWriteSeqAtStart: opts.getLocalWriteSeq?.() ?? 0, catchUp: false };
    let retry: number | void = undefined;
    try { retry = opts.apply(slice, data, meta); } catch (e) { console.error(`session sync: applying ${slice} payload failed`, e); }
    if (typeof retry === 'number') mark(slice, retry);
    else appliedSeq.set(slice, Math.max(appliedSeq.get(slice) ?? 0, my));
  }

  function flush() {
    timer = null;
    if (stopped) return;
    const now = Date.now();
    const ready: SyncSlice[] = [];
    for (const [slice, at] of due) if (at <= now + 5) ready.push(slice);
    for (const slice of ready) {
      due.delete(slice);
      const isCatchUp = catchUpFlag.delete(slice);
      void run(slice, isCatchUp);
    }
    arm();
  }

  /** Offline resilience: every reason to catch up (reconnect, wake, online, visible) is also
   *  a reason to try the parked writes again. Harmless when nothing is parked. */
  const nudge = () => { if (OFFLINE_RESILIENCE) nudgeParkedWrites(); };

  const isPassive = () => !!opts.passive?.();
  /** A hidden PASSIVE tab missed its heartbeat: it must catch up, but only once it is visible
   *  again. isFresh() stays false until then. If the role flips to Moderator while it is set,
   *  the next trigger or isFresh() call catches up at once. */
  let needsCatchUp = false;
  /** An automatic catch-up waiting out its jitter (merged when several triggers pile up). */
  let jitterTimer: ReturnType<typeof setTimeout> | null = null;
  let jitterPending: { only?: SyncSlice[]; force: boolean } | null = null;

  const catchUp = (only?: SyncSlice[], copts?: { force?: boolean }) => {
    if (stopped) return;
    nudge();
    const now = Date.now();
    if (!copts?.force && now - lastCatchUpAt < CATCH_UP_THROTTLE_MS) return;
    lastCatchUpAt = now;
    if (!only) needsCatchUp = false;
    // A full catch-up the page asked for covers whatever a jittered one was waiting to do.
    if (!only && jitterTimer) { clearTimeout(jitterTimer); jitterTimer = null; jitterPending = null; }
    const slices = only ? only.filter((s) => enabled.has(s)) : Array.from(enabled);
    catchUpOutstanding = new Set(slices);
    catchUpStartedAt = now;
    catchUpSawData = false;
    opts.onCatchUp?.('start');
    for (const slice of slices) {
      nullRetries.delete(slice);
      catchUpFlag.add(slice);
      mark(slice, 0);
    }
  };

  /** An AUTOMATIC trigger (SUBSCRIBED, visible, online, heartbeat): catch up after this
   *  device's jitter, if it has one. Page-driven catch-ups call `catchUp` directly. */
  const autoCatchUp = (only?: SyncSlice[], copts?: { force?: boolean }) => {
    if (stopped) return;
    const passive = isPassive();
    if (!passive) {
      // Not passive: no delay, as before. A flag or a jitter left over from a passive moment
      // (the role flipped) is settled now with one full, unthrottled catch-up.
      if (needsCatchUp || jitterPending) {
        if (jitterTimer) { clearTimeout(jitterTimer); jitterTimer = null; }
        jitterPending = null;
        catchUp(undefined, { force: true });
      } else catchUp(only, copts);
      return;
    }
    const jitter = Math.random() * PASSIVE_JITTER_MS;
    nudge();
    const force = !!copts?.force;
    if (jitterPending) {
      jitterPending = {
        only: jitterPending.only && only ? Array.from(new Set([...jitterPending.only, ...only])) : undefined,
        force: jitterPending.force || force,
      };
      return;   // the pending timer fires first; a later trigger never pushes it back
    }
    jitterPending = { only, force };
    jitterTimer = setTimeout(() => {
      jitterTimer = null;
      const p = jitterPending;
      jitterPending = null;
      if (p && !stopped) catchUp(p.only, { force: p.force });
    }, jitter);
  };

  // ── Realtime ──
  let seenFirstSubscribed = false;
  let lastStatus: RealtimeStatus | null = null;
  const report = (s: ConnectionState) => { if (!stopped) opts.onConnection?.(s); };
  let statusSeq = 0;
  const onStatus = (status: RealtimeStatus) => {
    if (stopped) return;
    lastStatus = status;
    statusSeq++;
    if (status === 'SUBSCRIBED') {
      report(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'live');
      // Every later SUBSCRIBED is a recovery after CHANNEL_ERROR / TIMED_OUT / CLOSED and
      // needs a full catch-up. The FIRST one closes the gap between the page's own load and
      // the socket opening (a write in that gap was never delivered); the load already
      // fetched every message a moment ago, so that one skips the message history.
      // `force`: a reconnect catch-up must never be swallowed by the 1 s throttle (S5). A
      // wake or visibility catch-up that started just before the socket dropped would
      // otherwise hide every event missed while it was down.
      if (seenFirstSubscribed) autoCatchUp(undefined, { force: true });
      else autoCatchUp(Array.from(enabled).filter((s) => s !== 'messages'), { force: true });
      seenFirstSubscribed = true;
    } else {
      report(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'reconnecting');
    }
  };

  const unsubscribe = subscribeToCommittee(committeeId, (tableName, payload) => {
    if (stopped) return;
    const table = tableName as CommitteeTable;
    if (opts.onEvent?.(table, payload)) return;
    if (opts.wants && !opts.wants(table)) return;
    if (table === 'messages' && opts.onMessage && payload?.eventType === 'INSERT' && payload.new?.id) {
      opts.onMessage(messageFromRow(payload.new));
      return;
    }
    const slice = SLICE_OF_TABLE[table];
    if (!slice) return;
    // The realtime row is the whole current_speaker row: land it without a request. Anything
    // short of a complete, well-typed INSERT / UPDATE (a DELETE, a missing column) is fetched.
    if (table === 'current_speaker' && enabled.has(slice)) {
      const cs = currentSpeakerFromPayload(committeeId, payload);
      if (cs) { landPayload('currentSpeaker', cs); return; }
    }
    nullRetries.delete(slice);
    mark(slice, opts.delayFor ? opts.delayFor(slice, table) : COALESCE_MS);
  }, onStatus, opts.tables);

  // ── Wake / network ──
  // A tab hidden for under HIDDEN_CATCH_UP_MS missed nothing the socket did not deliver, so
  // coming back refetches nothing; a longer absence, or a missed heartbeat, does.
  let hiddenAt: number | null = typeof document !== 'undefined' && document.hidden ? Date.now() : null;
  const onVisible = () => {
    if (document.visibilityState !== 'visible') {
      if (hiddenAt === null) hiddenAt = Date.now();
      return;
    }
    const hiddenFor = hiddenAt === null ? Infinity : Date.now() - hiddenAt;
    hiddenAt = null;
    // Coming back to the tab is one device's own event, never a herd: no jitter, as before.
    if (!isPassive()) autoCatchUp();
    else if (!opts.skipQuickReturn || needsCatchUp || hiddenFor >= HIDDEN_CATCH_UP_MS) catchUp();
    else nudge();
  };
  // Back online is not live yet: the socket still has to (re)join. Show reconnecting until
  // the next SUBSCRIBED. A socket that never noticed the outage emits no new status, so if it
  // still reads SUBSCRIBED after ONLINE_SETTLE_MS with nothing else reported, it is live.
  let onlineSettle: ReturnType<typeof setTimeout> | null = null;
  const onOnline = () => {
    report('reconnecting');
    const statusAtOnline = statusSeq;
    if (onlineSettle) clearTimeout(onlineSettle);
    onlineSettle = setTimeout(() => {
      onlineSettle = null;
      if (statusSeq === statusAtOnline && lastStatus === 'SUBSCRIBED' && navigator.onLine !== false) report('live');
    }, ONLINE_SETTLE_MS);
    autoCatchUp();
  };
  const onOffline = () => report('offline');
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if (navigator.onLine === false) report('offline');
  }

  let lastBeat = Date.now();
  const beat = setInterval(() => {
    const now = Date.now();
    const gap = now - lastBeat;
    lastBeat = now;
    if (gap > WAKE_GAP_MS) {
      // A hidden PASSIVE tab's timers are throttled to about once a minute: that gap is not a
      // wake. Do not hammer the database from a background tab; catch up when it is visible.
      if (document.hidden && isPassive()) { needsCatchUp = true; nudge(); }
      else autoCatchUp();
    } else if (needsCatchUp && !document.hidden) {
      // Visible again but the catch-up never ran (a missed visibilitychange, or the throttle).
      autoCatchUp();
    }
  }, HEARTBEAT_MS);

  const isFresh = () => {
    if (stopped) return false;
    const passive = isPassive();
    // A flag or jitter left from a passive moment on a device that is now the Moderator.
    if (!passive && (needsCatchUp || jitterPending)) autoCatchUp();
    if (Date.now() - lastBeat > WAKE_GAP_MS) {
      lastBeat = Date.now();
      if (passive && document.hidden) needsCatchUp = true;
      else autoCatchUp();
    }
    if (passive) {
      // A hidden tab that missed its heartbeat is stale until it is visible and has caught up;
      // once visible, the throttle may have swallowed the catch-up, so ask again.
      if (needsCatchUp) { if (!document.hidden) autoCatchUp(); return false; }
      if (jitterPending) return false;
    }
    if (catchUpOutstanding.size > 0) return false;
    // Every read of the last catch-up failed: try again (throttled) and do not trust local state.
    if (lastCatchUpFailed) { catchUp(); return false; }
    return true;
  };

  const refetch = (slice: SyncSlice) => {
    if (stopped || !enabled.has(slice)) return;
    nullRetries.delete(slice);
    catchUpFlag.add(slice);
    mark(slice, 0);
  };

  return {
    mark,
    catchUp,
    refetch,
    isFresh,
    stop: () => {
      stopped = true;
      clearInterval(beat);
      if (onlineSettle) { clearTimeout(onlineSettle); onlineSettle = null; }
      if (jitterTimer) { clearTimeout(jitterTimer); jitterTimer = null; jitterPending = null; }
      if (timer) { clearTimeout(timer); timer = null; }
      due.clear();
      unsubscribe();
      if (typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
    },
  };
}

/** Patch the current speaker into a committee exactly the way every page did inline. */
export function withCurrentSpeaker(prev: Committee, cs: SliceData['currentSpeaker'], opts: { includeRemaining: boolean }): Committee {
  const patched: Committee = {
    ...prev,
    currentSpeaker: cs.currentSpeaker,
    speakerStartedAt: cs.speakerStartedAt,
    speakerSeatedAt: cs.speakerSeatedAt,
    ...(opts.includeRemaining ? { speakerTimeRemaining: cs.speakerTimeRemaining } : {}),
    // Drop the new speaker from the local GSL to avoid a transient duplicate before the
    // speakers_list delete event arrives (mirrors getCommitteeByCode). Only outside a
    // moderated caucus: a caucus speaker may still hold a GSL place, which must stay listed.
    speakersList: cs.currentSpeaker && gslDedupeApplies(prev)
      ? prev.speakersList.filter((s) => s.delegateId !== cs.currentSpeaker!.delegateId)
      : prev.speakersList,
  };
  // In a moderated caucus (incl. Tour de Table) the visible speaker is caucus.currentSpeaker.
  // Not in a Room Order tour: the current_speaker row can never hold a "Speaker N" placeholder
  // (uuid column), so the caucus JSONB is the only truth for its floor and its queue.
  if (prev.caucus && prev.caucus.type === 'moderated' && !isRoomOrderCaucus(prev.caucus)) {
    patched.caucus = { ...prev.caucus, currentSpeaker: cs.currentSpeaker?.country ?? null };
    patched.caucusQueue = cs.currentSpeaker
      ? prev.caucusQueue.filter((s) => s.delegateId !== cs.currentSpeaker!.delegateId)
      : prev.caucusQueue;
  }
  return patched;
}

/** Land fresh speakers lists, never duplicating the current speaker into the GSL. A Room
 *  Order Tour de Table's queue is never in speakers_list (its placeholders are not uuids): it
 *  is derived from the caucus instead, so a lists fetch can no longer wipe it. */
export function withLists(prev: Committee, lists: SliceData['lists']): Committee {
  const roomOrder = prev.phase === 'moderated-caucus' ? roomOrderQueueWith(prev.caucus, lists.caucusQueue) : null;
  return {
    ...prev,
    speakersList: prev.currentSpeaker && gslDedupeApplies(prev)
      ? lists.speakersList.filter((s) => s.delegateId !== prev.currentSpeaker!.delegateId)
      : lists.speakersList,
    caucusQueue: roomOrder ?? lists.caucusQueue,
  };
}
