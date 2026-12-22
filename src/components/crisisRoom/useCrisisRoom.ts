'use client';

// Crisis cabinet directives in the chair's live room: ONE hook, own state only (never the committee object).
//
// Detection: the first read answers `not_crisis` for every normal room and then nothing is ever asked again.
// A crisis room re-reads (always through one flight, so reads never overlap and a burst is one read):
//   - when the tab becomes visible,
//   - after every chair-page catch-up that ends 'done' (`tick`, the page's catchUpTick),
//   - on a content-free ping of the crisis' live channel (src/lib/crisis/live.ts, `crisis_directives`),
//   - on a safety poll while the tab is visible: 60 s while the live channel is connected, 20 s while it is not.
// Nothing here runs per second and nothing writes the session (AGENTS.md RULES 3 to 5).

import { useCallback, useEffect, useRef, useState } from 'react';
import { loadRoomDirectives, requestRoomDirectiveChanges, reviewRoomDirective, type RoomDirective, type RoomDirectivesResult } from '@/lib/crisis/roomDirectives';
import { createFlight, setLiveViewerCabinet, useCrisisLive } from '@/lib/crisis/live';
import { notifyErr, notifyOk } from '@/lib/appNotify';

export type CrisisRoomData = Extract<RoomDirectivesResult, { ok: true }>;

export interface CrisisRoom {
  /** True once a read has answered ok: this room is a crisis cabinet's room. */
  isCrisis: boolean;
  data: CrisisRoomData | null;
  /** Approve or reject one directive that waits for the chair. Optimistic, rolled back with a card on failure. Resolves whether it landed. */
  review: (id: string, approve: boolean, note?: string) => Promise<boolean>;
  /** Sends one back to its author with a note. The same optimistic write. */
  requestChanges: (id: string, note?: string) => Promise<boolean>;
  /** Directives this device put away ("Decide later", or read in Documents): they never pop up again, unless sent again. */
  isPutAway: (d: RoomDirective) => boolean;
  putAway: (list: RoomDirective[]) => void;
  /** The full-screen reader. `vote` opens it straight on the vote. */
  stage: { id: string; vote: boolean } | null;
  openStage: (id: string, vote?: boolean) => void;
  closeStage: () => void;
}

type Decision = 'approve' | 'changes' | 'reject';
const AFTER: Record<Decision, string> = { approve: 'queued', changes: 'changes_requested', reject: 'rejected' };
const SAID: Record<Decision, string> = { approve: 'Approved, now with the backroom', changes: 'Sent back to the author', reject: 'Directive rejected' };

const awayKey = (code: string) => `gavelling-crisis-room-away:${code}`;
/** A directive sent again keeps its id but changes `updated_at`, so it counts as new. */
const stampOf = (d: RoomDirective) => `${d.id}@${d.updated_at ?? d.created_at}`;
function loadAway(code: string | undefined): Set<string> {
  if (!code || typeof window === 'undefined') return new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(awayKey(code)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}

const MIN_GAP_MS = 1500;
const POLL_LIVE_MS = 60_000;
const POLL_DOWN_MS = 20_000;
/** A failed first read (network, or the database function not there yet) is asked again twice, then never. */
const RETRY_DELAYS_MS = [20_000, 60_000];

export function useCrisisRoom(code: string | undefined, suffix: string | undefined, tick: number): CrisisRoom {
  const [data, setData] = useState<CrisisRoomData | null>(null);
  const [stage, setStage] = useState<{ id: string; vote: boolean } | null>(null);
  // 'checking' until the first answer; 'no' is final for this page visit.
  const stateRef = useRef<'checking' | 'crisis' | 'no'>('checking');
  const dataRef = useRef<CrisisRoomData | null>(null);
  const lastJsonRef = useRef('');
  const pendingRef = useRef(new Map<string, string>());   // directive id -> optimistic status
  const flightRef = useRef(createFlight());
  const lastStartRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const failuresRef = useRef(0);
  const aliveRef = useRef(true);
  const argsRef = useRef({ code, suffix });
  useEffect(() => { argsRef.current = { code, suffix }; });
  const readRef = useRef<() => Promise<void>>(async () => undefined);
  const [crisisId, setCrisisId] = useState<string | null>(null);
  const [cabinetId, setCabinetId] = useState<string | null>(null);

  const apply = useCallback((next: CrisisRoomData) => {
    // Lay the statuses this device just set over the read until its own write has settled.
    const pend = pendingRef.current;
    const merged: CrisisRoomData = pend.size === 0 ? next : {
      ...next,
      directives: next.directives.map((d) => (pend.has(d.id) ? { ...d, status: pend.get(d.id) as string } : d)),
    };
    const json = JSON.stringify(merged);
    if (json === lastJsonRef.current) return;
    lastJsonRef.current = json;
    dataRef.current = merged;
    setData(merged);
  }, []);

  const readNow = useCallback((): Promise<void> => flightRef.current(async () => {
    const { code: c, suffix: s } = argsRef.current;
    if (!c || stateRef.current === 'no') return;
    lastStartRef.current = Date.now();
    const r = await loadRoomDirectives(c, s ?? '');
    if (!aliveRef.current) return;
    if (r.ok) {
      failuresRef.current = 0;
      if (stateRef.current !== 'crisis') {
        stateRef.current = 'crisis';
        setCrisisId(r.crisis_id);
        setCabinetId(r.cabinet_id);
      }
      apply(r);
      return;
    }
    if (r.reason === 'not_crisis' || r.reason === 'forbidden') { stateRef.current = 'no'; return; }
    // 'unavailable'. Before the first ok, retry a couple of times, then stop for good. After it, keep what is shown.
    if (stateRef.current === 'checking') {
      const delay = RETRY_DELAYS_MS[failuresRef.current];
      failuresRef.current += 1;
      if (delay === undefined) { stateRef.current = 'no'; return; }
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => { timerRef.current = null; void readRef.current(); }, delay);
    }
  }), [apply]);
  useEffect(() => { readRef.current = readNow; });

  /** Every trigger goes through here: at most one read per MIN_GAP_MS, a trailing one when pressed inside the gap. */
  const reload = useCallback(() => {
    if (stateRef.current === 'no') return;
    const wait = lastStartRef.current + MIN_GAP_MS - Date.now();
    if (wait <= 0) { void readNow(); return; }
    if (timerRef.current !== null) return;
    timerRef.current = window.setTimeout(() => { timerRef.current = null; void readNow(); }, wait);
  }, [readNow]);

  // First read, once per room.
  useEffect(() => {
    aliveRef.current = true;
    if (!code) return;
    stateRef.current = 'checking';
    failuresRef.current = 0;
    void readNow();
    return () => {
      aliveRef.current = false;
      if (timerRef.current !== null) { window.clearTimeout(timerRef.current); timerRef.current = null; }
    };
  }, [code, readNow]);

  // The live channel of this crisis: one content-free ping on crisis_directives re-reads.
  const live = useCrisisLive(crisisId, ['crisis_directives'], () => { if (stateRef.current === 'crisis') reload(); });
  useEffect(() => {
    if (!crisisId || !cabinetId) return;
    setLiveViewerCabinet(crisisId, cabinetId);   // pings of other cabinets' directives are dropped before they reach us
    return () => setLiveViewerCabinet(crisisId, null);
  }, [crisisId, cabinetId]);

  // Every chair-page catch-up that ended 'done' (the page bumps `tick`).
  const firstTick = useRef(true);
  useEffect(() => {
    if (firstTick.current) { firstTick.current = false; return; }
    if (stateRef.current === 'crisis') reload();
  }, [tick, reload]);

  // Tab visible again, and the safety poll (visible tabs only).
  useEffect(() => {
    if (!crisisId) return;
    const onVisible = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', onVisible);
    const iv = window.setInterval(() => { if (document.visibilityState === 'visible') reload(); }, live ? POLL_LIVE_MS : POLL_DOWN_MS);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.clearInterval(iv); };
  }, [crisisId, live, reload]);

  const decide = useCallback(async (id: string, kind: Decision, note?: string): Promise<boolean> => {
    const before = dataRef.current;
    const { code: c, suffix: s } = argsRef.current;
    const d = before?.directives.find((x) => x.id === id);
    if (!before || !c || !d || d.status !== 'awaiting_chair' || pendingRef.current.has(id)) return false;
    pendingRef.current.set(id, AFTER[kind]);
    apply({ ...before, directives: before.directives.map((x) => (x.id === id ? { ...x, status: AFTER[kind] } : x)) });
    const r = kind === 'changes' ? await requestRoomDirectiveChanges(c, s ?? '', id, note) : await reviewRoomDirective(c, s ?? '', id, kind === 'approve', note);
    pendingRef.current.delete(id);
    if (r.ok) {
      notifyOk(r.already ? 'Someone already decided this directive' : SAID[kind], 'crisis-directive');
      reload();
      return true;
    }
    // Put it back at once (this one only: another may have been decided meanwhile), then let the next read settle the truth.
    const now = dataRef.current;
    if (aliveRef.current && now) apply({ ...now, directives: now.directives.map((x) => (x.id === id ? { ...x, status: 'awaiting_chair' } : x)) });
    notifyErr("Couldn't save. The directive is waiting again.", 'crisis-directive');
    reload();
    return false;
  }, [apply, reload]);
  const review = useCallback((id: string, approve: boolean, note?: string) => decide(id, approve ? 'approve' : 'reject', note), [decide]);
  const requestChanges = useCallback((id: string, note?: string) => decide(id, 'changes', note), [decide]);

  // What this device put away, read once per room and written on each press.
  const [away, setAway] = useState<{ code: string | undefined; set: Set<string> }>(() => ({ code: undefined, set: new Set() }));
  if (away.code !== code) setAway({ code, set: loadAway(code) });
  const isPutAway = useCallback((d: RoomDirective) => away.set.has(stampOf(d)), [away]);
  const putAway = useCallback((list: RoomDirective[]) => {
    const c = argsRef.current.code;
    if (!c || list.length === 0) return;
    const next = loadAway(c);
    for (const d of list) next.add(stampOf(d));
    try { localStorage.setItem(awayKey(c), JSON.stringify([...next].slice(-300))); } catch { /* it may pop up again after a reload; nothing else breaks */ }
    setAway({ code: c, set: next });
  }, []);

  const openStage = useCallback((id: string, vote = false) => setStage({ id, vote }), []);
  const closeStage = useCallback(() => setStage(null), []);

  return { isCrisis: data !== null, data, review, requestChanges, isPutAway, putAway, stage, openStage, closeStage };
}
