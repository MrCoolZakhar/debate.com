'use client';
// Gavelling Crisis: live updates.
// The database sends a content-free ping { t: table, op, id } on the public broadcast topic
// crisis:<id> after every change (docs/crisis/sql/003_change_pings.sql). A page listens, and
// re-reads only the slices whose tables changed, through RLS, 0.25 to 1 s after the first ping (spread at random per tab,
// 22 Dec 2026: without it every screen in the crisis asked the database at the same instant). A hidden tab reads nothing
// until it comes back.
// Safety nets: a poll every 20 s while visible and the live channel is NOT connected (a slow 90 s
// poll while it is), a full re-read when the tab comes back or the socket re-subscribes. Works the same for account users and personal-code users.
// 20 Nov 2026 (crisis load hotfix): ONE safety poll per crisis per tab (60 s down, 180 s live, jittered 0.8 to 1.2), owned by the
// shared entry and firing every listener's full re-read at once so the shared reads in api.ts collapse them; a re-subscribe
// re-read runs at most once every 30 s per crisis per tab.
//
// One channel per crisis is shared by every hook on the page (realtime-js hands back the same
// channel for the same topic), so it is reference-counted here and removed only by the last user.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { anonClient } from './client';
import { forgetSharedReads } from './shared';

export type CrisisTable =
  | 'crises' | 'crisis_cabinets' | 'crisis_members' | 'crisis_characters' | 'crisis_character_secrets'
  | 'crisis_directives' | 'crisis_directive_notes' | 'crisis_news' | 'crisis_resource_types' | 'crisis_resources'
  | 'crisis_map_regions' | 'crisis_map_drafts' | 'crisis_units' | 'crisis_shapes' | 'crisis_messages' | 'crisis_meetings' | 'crisis_meeting_responses' | 'crisis_notifications' | 'crisis_staff_invites' | 'crisis_backroom_messages'
  | 'crisis_directive_coauthors' | 'crisis_map_log' | 'crisis_resource_log';

/** `cab` is the cabinet the row belongs to (null = everyone). Only crisis_directives, crisis_resources, crisis_news and crisis_directive_coauthors (the directive's cabinet and the invited character's, one ping each) carry it.
 *  `m` (crisis_notifications, docs/crisis/sql/076) lists the members the rows are for; absent = everyone reads. */
export interface CrisisPing { t: CrisisTable; op: 'insert' | 'update' | 'delete'; id: string | null; cab?: string | null; m?: string[] | null }

const COALESCE_MS = 250;
/** Each tab adds its own wait of up to this much to a burst of pings. */
const SPREAD_MS = 750;
/** Poll while the live channel is down, and the slow safety poll while it is up. */
const POLL_MS = 60_000;
const POLL_LIVE_MS = 180_000;
/** A flapping channel re-reads everything at most once in this window (per crisis per tab). */
const RESUBSCRIBE_MIN_GAP_MS = 30_000;
/** Each wait is multiplied by 0.8 to 1.2 so many screens never poll in step. */
const jitter = (ms: number) => Math.round(ms * (0.8 + Math.random() * 0.4));

// The cabinet a non-staff viewer belongs to, per crisis. A ping that names another cabinet is dropped before any listener
// sees it, so a delegate's page does not re-read for every other cabinet's directive. null / unset = no filtering (staff).
const viewerCabinet = new Map<string, string>();
export function setLiveViewerCabinet(crisisId: string, cabinetId: string | null): void {
  if (cabinetId) viewerCabinet.set(crisisId, cabinetId); else viewerCabinet.delete(crisisId);
}
// The viewer's own member row, to drop notification pings that name other people.
const viewerMember = new Map<string, string>();
export function setLiveViewerMember(crisisId: string, memberId: string | null): void {
  if (memberId) viewerMember.set(crisisId, memberId); else viewerMember.delete(crisisId);
}

/**
 * A reload that is never dropped: a call that arrives while a run is going queues exactly ONE more run for when it finishes (calls
 * during that wait share it, and it runs the latest function passed). The returned promise settles when the run covering the call
 * has finished. Errors are swallowed here; the run reports its own.
 */
export function createFlight(): (run: () => Promise<void>) => Promise<void> {
  let current: Promise<void> | null = null;
  let queued: Promise<void> | null = null;
  let latest: (() => Promise<void>) | null = null;
  const start = (run: () => Promise<void>): Promise<void> => {
    const p: Promise<void> = run().catch(() => undefined).finally(() => { if (current === p) current = null; });
    current = p;
    return p;
  };
  return (run) => {
    latest = run;
    if (!current) return start(run);
    if (!queued) queued = current.then(() => { queued = null; return start(latest ?? run); });
    return queued;
  };
}

/** `run` wrapped in a flight (see createFlight): the returned function changes only when `run` does. */
export function useSingleFlight(run: () => Promise<void>): () => Promise<void> {
  const [flight] = useState(createFlight);
  return useCallback(() => flight(run), [flight, run]);
}

interface Listener { onPing: (p: CrisisPing, due: number) => void; onResubscribe: () => void; onStatus: (live: boolean) => void; onPoll: () => void }
/** `due` is when the current burst of pings is read: one moment for the whole tab, so its listeners share their reads. */
interface Shared { channel: RealtimeChannel; listeners: Set<Listener>; live: boolean; pollTimer: number | null; lastResubAt: number; due: number }
const shared = new Map<string, Shared>();

/** (Re)arm the one safety poll of this crisis: POLL_MS while the channel is down, POLL_LIVE_MS while it is up, jittered. */
function schedulePoll(crisisId: string, entry: Shared): void {
  if (entry.pollTimer !== null) window.clearTimeout(entry.pollTimer);
  entry.pollTimer = null;
  if (shared.get(crisisId) !== entry || entry.listeners.size === 0) return;
  entry.pollTimer = window.setTimeout(() => {
    entry.pollTimer = null;
    if (shared.get(crisisId) !== entry) return;
    if (document.visibilityState === 'visible') for (const x of [...entry.listeners]) x.onPoll();
    schedulePoll(crisisId, entry);
  }, jitter(entry.live ? POLL_LIVE_MS : POLL_MS));
}

function join(crisisId: string, l: Listener): () => void {
  let s = shared.get(crisisId);
  if (!s) {
    const listeners = new Set<Listener>();
    const channel = anonClient
      .channel(`crisis:${crisisId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'change' }, (msg) => {
        const ping = (msg as { payload?: CrisisPing }).payload;
        if (!ping || !ping.t) return;
        const mine = viewerCabinet.get(crisisId);
        if (ping.cab && mine && ping.cab !== mine) return;
        const me = viewerMember.get(crisisId);
        if (ping.m && me && !ping.m.includes(me)) return;
        // A read kept from before this change must not answer the re-read it causes.
        forgetSharedReads(crisisId);
        if (entry.due <= Date.now()) entry.due = Date.now() + COALESCE_MS + Math.round(Math.random() * SPREAD_MS);
        for (const x of listeners) x.onPing(ping, entry.due);
      });
    const entry: Shared = { channel, listeners, live: false, pollTimer: null, lastResubAt: 0, due: 0 };
    let wasSubscribed = false;
    channel.subscribe((status) => {
      const ok = status === 'SUBSCRIBED';
      const changed = ok !== entry.live;
      entry.live = ok;
      for (const x of listeners) x.onStatus(ok);
      if (changed) schedulePoll(crisisId, entry);
      if (ok && wasSubscribed && Date.now() - entry.lastResubAt >= RESUBSCRIBE_MIN_GAP_MS) {
        entry.lastResubAt = Date.now();
        forgetSharedReads(crisisId);
        for (const x of listeners) x.onResubscribe();
      }
      if (ok) wasSubscribed = true;
    });
    s = entry;
    shared.set(crisisId, s);
  }
  s.listeners.add(l);
  l.onStatus(s.live);
  if (s.pollTimer === null) schedulePoll(crisisId, s);
  return () => {
    const cur = shared.get(crisisId);
    if (!cur) return;
    cur.listeners.delete(l);
    if (cur.listeners.size === 0) {
      if (cur.pollTimer !== null) window.clearTimeout(cur.pollTimer);
      cur.pollTimer = null;
      shared.delete(crisisId);
      void anonClient.removeChannel(cur.channel);
    }
  };
}

/**
 * Call `onChange(tables, pings)` when any of `tables` changed. `tables` = null listens to all.
 * `onChange(null)` means "re-read everything" (poll, tab visible, reconnect).
 * Returns whether the live channel is connected.
 */
export function useCrisisLive(
  crisisId: string | null | undefined,
  tables: CrisisTable[] | null,
  onChange: (changed: Set<CrisisTable> | null, pings: CrisisPing[]) => void,
): boolean {
  const cb = useRef(onChange);
  useEffect(() => { cb.current = onChange; });
  const tablesKey = tables ? [...tables].sort().join(',') : '*';
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!crisisId) return;
    const want = tablesKey === '*' ? null : new Set(tablesKey.split(',') as CrisisTable[]);
    let timer: number | null = null;
    let pending = new Set<CrisisTable>();
    let pings: CrisisPing[] = [];
    const flush = () => {
      timer = null;
      const t = pending; const p = pings;
      pending = new Set(); pings = [];
      // Nobody is looking: drop it, the return to the tab reads everything (onVisible).
      if (t.size && document.visibilityState !== 'hidden') cb.current(t, p);
    };
    // The safety poll lives in the shared entry (one per crisis per tab, 20 Nov 2026); it calls onPoll on every listener at once.
    const leave = join(crisisId, {
      onPing: (ping, due) => {
        if (want && !want.has(ping.t)) return;
        pending.add(ping.t);
        pings.push(ping);
        if (timer === null) timer = window.setTimeout(flush, Math.max(0, due - Date.now()));
      },
      onResubscribe: () => cb.current(null, []),
      onStatus: (ok) => setLive(ok),
      onPoll: () => cb.current(null, []),
    });
    const onVisible = () => { if (document.visibilityState === 'visible') cb.current(null, []); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      leave();
      setLive(false);
    };
  }, [crisisId, tablesKey]);

  return live;
}

/**
 * A re-read trigger for a screen: runs `run` at most once per `minGapMs` (a call inside the gap shares ONE trailing run), and not at
 * all while the tab is hidden (the return to the tab already re-reads everything through useCrisisLive's onChange(null)).
 * Use it for pings that can come in bursts (the staff's unsent map, the logs); nothing runs per second or per keystroke.
 */
export function useThrottledRead(run: () => void, minGapMs = 1000): () => void {
  const runRef = useRef(run);
  useEffect(() => { runRef.current = run; });
  const state = useRef<{ last: number; timer: number | null }>({ last: 0, timer: null });
  useEffect(() => () => { if (state.current.timer !== null) window.clearTimeout(state.current.timer); }, []);
  return useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    const s = state.current;
    const wait = s.last + minGapMs - Date.now();
    if (wait <= 0) { s.last = Date.now(); runRef.current(); return; }
    if (s.timer !== null) return;
    s.timer = window.setTimeout(() => { s.timer = null; s.last = Date.now(); runRef.current(); }, wait);
  }, [minGapMs]);
}
