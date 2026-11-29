// ============================================================
// src/lib/pendingRoomWrites.ts
// Offline resilience: the Moderator's room writes that have not landed yet (29 Nov 2026).
//
// Why (a conference in the Philippines, 26 to 28 Nov 2026, chairs on phone hotspots whose
// connection dropped every 20 to 40 minutes): writes made while offline were parked in
// memory only (writeStatus.ts). A chair who reloaded the page, or closed the laptop's tab,
// lost them: the page came back with the database's older room, so a caucus timer that had
// been started read as stopped and delegations just added to the GSL were gone.
//
// This module is the ledger of what this device has sent for a room and not yet seen land:
//
//   - ROW: the phase and the caucus. One `owed` value per field. Every unconditional phase
//     or caucus write takes the fields still owed and adds its own (`oweRow`), and the
//     writer sends ALL of them in one statement. Before this, a caucus-only write (a Start
//     or a Pause on the caucus clock) superseded an unlanded phase + caucus write (the caucus
//     motion being accepted) on the shared caucus key, so the accept's PHASE was never sent:
//     every screen dropped out of the caucus once the connection came back and its timer
//     stopped. Now the newer write carries the older one's phase.
//   - LISTS: every add, removal, reorder and caucus-queue clear, in the order pressed.
//
// Entries leave the ledger when their write ends (landed, superseded, refused, cancelled by
// a break, or dropped because this device lost the gavel), so it only ever holds what is
// still in flight. It is kept in localStorage per tab (the tab id survives a reload through
// sessionStorage), so a reload re-issues it (`attachPendingRoomWrites`); another tab's copy
// is taken over once that tab has gone. The chair page only re-issues while this device is
// still the Moderator (see the loader); otherwise the copy is discarded and the chair told.
// With OFFLINE_RESILIENCE off every function is a no-op.
// ============================================================

import type { CaucusState, SessionPhase } from './types';
import { OFFLINE_RESILIENCE } from './offlineResilience';

export type RoomListType = 'gsl' | 'caucus';
export type RoomListOp =
  | { op: 'add'; list: RoomListType; delegateId: string; country: string; at: 'start' | 'end' }
  | { op: 'remove'; list: RoomListType; delegateId: string }
  | { op: 'order'; list: RoomListType; entries: { delegateId: string; country: string }[] }
  | { op: 'clear'; list: 'caucus' };

export interface OwedRow { phase?: SessionPhase; caucus?: CaucusState | null }
export interface PendingRoomWrites { committeeId: string; row: OwedRow; lists: RoomListOp[] }

interface FieldEntry<T> { value: T; seq: number; at: number }
interface Ledger {
  committeeId: string;
  phase?: FieldEntry<SessionPhase>;
  caucus?: FieldEntry<CaucusState | null>;
  lists: Map<number, { op: RoomListOp; at: number }>;
}

const STORE_PREFIX = 'gavelling-pending-room-writes:';
const HEARTBEAT_MS = 4000;
/** Another tab's copy is taken over once its heartbeat is this old (or zero: it said goodbye). */
const STALE_OWNER_MS = 15_000;
/** Older than this, a write is not re-issued after a reload: the room has moved on. */
const MAX_AGE_MS = 60 * 60 * 1000;

const registry = new Map<string, Ledger>();   // CODE -> ledger
let seqCounter = 0;
const norm = (code: string) => (code || '').toUpperCase();

let tabIdCache: string | null = null;
function tabId(): string {
  if (tabIdCache) return tabIdCache;
  let id: string | null = null;
  try { id = sessionStorage.getItem('gavelling-tab-id'); } catch { /* storage blocked */ }
  if (!id) {
    id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    try { sessionStorage.setItem('gavelling-tab-id', id); } catch { /* storage blocked */ }
  }
  tabIdCache = id;
  return id;
}
const storeKey = (code: string, tab = tabId()) => `${STORE_PREFIX}${code}:${tab}`;

type Stored = {
  v: 1; beat: number; committeeId: string;
  phase?: [SessionPhase, number]; caucus?: [CaucusState | null, number];
  lists: [RoomListOp, number][];
};

const isEmpty = (l: Ledger | undefined) => !l || (!l.phase && !l.caucus && l.lists.size === 0);

function persist(code: string, beat = Date.now()) {
  if (typeof window === 'undefined') return;
  const l = registry.get(code);
  try {
    if (!l || isEmpty(l)) { localStorage.removeItem(storeKey(code)); return; }
    const stored: Stored = {
      v: 1, beat, committeeId: l.committeeId,
      ...(l.phase ? { phase: [l.phase.value, l.phase.at] as [SessionPhase, number] } : {}),
      ...(l.caucus ? { caucus: [l.caucus.value, l.caucus.at] as [CaucusState | null, number] } : {}),
      lists: Array.from(l.lists.entries()).sort((a, b) => a[0] - b[0]).map(([, e]) => [e.op, e.at] as [RoomListOp, number]),
    };
    localStorage.setItem(storeKey(code), JSON.stringify(stored));
  } catch { /* storage full or blocked: the in-memory ledger still holds */ }
}

// ── Heartbeat: only while something is pending ──
let beatTimer: ReturnType<typeof setInterval> | null = null;
let pageListenersInstalled = false;
function syncHeartbeat() {
  if (typeof window === 'undefined') return;
  let any = false;
  registry.forEach((l) => { if (!isEmpty(l)) any = true; });
  if (any && !beatTimer) {
    beatTimer = setInterval(() => registry.forEach((l, code) => { if (!isEmpty(l)) persist(code); }), HEARTBEAT_MS);
  } else if (!any && beatTimer) {
    clearInterval(beatTimer);
    beatTimer = null;
  }
  if (any && !pageListenersInstalled) {
    pageListenersInstalled = true;
    // Say goodbye: another open tab may take the writes over at once.
    window.addEventListener('pagehide', () => registry.forEach((l, code) => { if (!isEmpty(l)) persist(code, 0); }));
    window.addEventListener('pageshow', (e) => { if (e.persisted) registry.forEach((l, code) => { if (!isEmpty(l)) persist(code); }); });
  }
}

function ledgerFor(code: string, committeeId: string): Ledger {
  let l = registry.get(code);
  // A code can be reused by a new room once the old one is deleted: never mix the two.
  if (!l || l.committeeId !== committeeId) { l = { committeeId, lists: new Map() }; registry.set(code, l); }
  return l;
}

function changed(code: string) {
  persist(code);
  syncHeartbeat();
}

/**
 * An unconditional phase and / or caucus write is about to be sent. Returns what it must
 * send: every field still owed by an earlier unlanded write, overlaid with its own, and the
 * sequence number to settle with. With the switch off (or no chair suffix) it returns the
 * write's own fields and seq 0.
 */
export function oweRow(code: string, committeeId: string, fields: OwedRow, enabled = true): { seq: number; send: OwedRow } {
  if (!OFFLINE_RESILIENCE || !enabled || !code || !committeeId) return { seq: 0, send: fields };
  const c = norm(code);
  const l = ledgerFor(c, committeeId);
  const seq = ++seqCounter;
  const at = Date.now();
  if ('phase' in fields) l.phase = { value: fields.phase as SessionPhase, seq, at };
  if ('caucus' in fields) l.caucus = { value: fields.caucus ?? null, seq, at };
  // Fields owed by older writes are now carried by THIS one (they keep their own press time).
  if (l.phase && l.phase.seq !== seq) l.phase = { ...l.phase, seq };
  if (l.caucus && l.caucus.seq !== seq) l.caucus = { ...l.caucus, seq };
  changed(c);
  const send: OwedRow = {};
  if (l.phase) send.phase = l.phase.value;
  if (l.caucus) send.caucus = l.caucus.value;
  return { seq, send };
}

/** The row write with this seq has ended (any outcome): forget what it alone carried. A
 *  newer write that took the fields over has a newer seq and keeps them. */
export function settleRow(code: string, seq: number): void {
  if (!OFFLINE_RESILIENCE || !seq) return;
  const c = norm(code);
  const l = registry.get(c);
  if (!l) return;
  let touched = false;
  if (l.phase?.seq === seq) { delete l.phase; touched = true; }
  if (l.caucus?.seq === seq) { delete l.caucus; touched = true; }
  if (touched) changed(c);
}

/** Is a phase or caucus write of this room still unlanded? */
export function rowOwed(code: string, committeeId: string): boolean {
  if (!OFFLINE_RESILIENCE) return false;
  const l = registry.get(norm(code));
  return !!l && l.committeeId === committeeId && (!!l.phase || !!l.caucus);
}

/** A list write is about to be queued. Returns its seq (0 with the switch off). */
export function claimListOp(code: string, committeeId: string, op: RoomListOp, enabled = true): number {
  if (!OFFLINE_RESILIENCE || !enabled || !code || !committeeId) return 0;
  const c = norm(code);
  const l = ledgerFor(c, committeeId);
  const seq = ++seqCounter;
  l.lists.set(seq, { op, at: Date.now() });
  changed(c);
  return seq;
}

export function settleListOp(code: string, seq: number): void {
  if (!OFFLINE_RESILIENCE || !seq) return;
  const c = norm(code);
  const l = registry.get(c);
  if (l?.lists.delete(seq)) changed(c);
}

export function hasPendingRoomWrites(code: string): boolean {
  if (!OFFLINE_RESILIENCE) return false;
  return !isEmpty(registry.get(norm(code)));
}

// ── The local picture: lay unsaved writes over a loaded room ─────────────────────────────

type RoomLike = {
  phase: SessionPhase;
  caucus?: CaucusState | null;
  speakersList: { delegateId: string; country: string }[];
  caucusQueue?: { delegateId: string; country: string }[];
};

function applyList(list: { delegateId: string; country: string }[], op: RoomListOp): { delegateId: string; country: string }[] {
  switch (op.op) {
    case 'add':
      if (list.some((s) => s.delegateId === op.delegateId)) return list;
      return op.at === 'start' ? [{ delegateId: op.delegateId, country: op.country }, ...list] : [...list, { delegateId: op.delegateId, country: op.country }];
    case 'remove':
      return list.filter((s) => s.delegateId !== op.delegateId);
    case 'order': {
      // What speakers_list_reorder does: the listed rows in this order, any others after them.
      const byId = new Map(list.map((s) => [s.delegateId, s]));
      const listed = op.entries.filter((e) => byId.has(e.delegateId)).map((e) => byId.get(e.delegateId)!);
      const ids = new Set(listed.map((s) => s.delegateId));
      return [...listed, ...list.filter((s) => !ids.has(s.delegateId))];
    }
    case 'clear':
      return [];
  }
}

/** The room as this device last pressed it: `pending` laid over `room`, in pressed order. */
export function applyPendingRoomWrites<T extends RoomLike>(room: T, pending: PendingRoomWrites): T {
  let next: T = room;
  if ('phase' in pending.row) next = { ...next, phase: pending.row.phase as SessionPhase };
  if ('caucus' in pending.row) next = { ...next, caucus: pending.row.caucus ?? null };
  for (const op of pending.lists) {
    if (op.list === 'gsl') next = { ...next, speakersList: applyList(next.speakersList, op) };
    else next = { ...next, caucusQueue: applyList(next.caucusQueue ?? [], op) };
  }
  return next;
}

// ── Adoption after a reload, or from a tab that has gone ─────────────────────────────────

function readStored(key: string): Stored | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    return parsed && parsed.v === 1 && typeof parsed.committeeId === 'string' && Array.isArray(parsed.lists) ? parsed : null;
  } catch { return null; }
}

/**
 * Take what this browser left unsent for `code` and `committeeId`: this tab's own copy (a
 * reload) and any other tab's copy whose tab has gone. Writes this page itself still holds in
 * memory are never returned (they are still being sent). The copies taken are removed; the
 * caller re-issues what it gets through the ordinary writers, which record it again.
 * Returns null when there is nothing to take.
 */
export function takePendingRoomWrites(code: string, committeeId: string): PendingRoomWrites | null {
  if (!OFFLINE_RESILIENCE || typeof window === 'undefined' || !code || !committeeId) return null;
  const c = norm(code);
  const now = Date.now();
  const mineKey = storeKey(c);
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${STORE_PREFIX}${c}:`)) keys.push(k);
    }
  } catch { return null; }
  const inMemory = registry.get(c);
  const live = inMemory && inMemory.committeeId === committeeId ? inMemory : null;
  const row: OwedRow = {};
  let phaseAt = 0;
  let caucusAt = 0;
  const lists: { op: RoomListOp; at: number }[] = [];
  for (const k of keys) {
    const mine = k === mineKey;
    const stored = readStored(k);
    if (!stored) { if (!mine) { try { localStorage.removeItem(k); } catch { /* ignore */ } } continue; }
    if (!mine && stored.beat !== 0 && now - stored.beat < STALE_OWNER_MS) continue;   // that tab is alive
    // Our own copy while this page still has writes in flight: those ARE the stored ones.
    if (mine && live && !isEmpty(live)) continue;
    try { localStorage.removeItem(k); } catch { /* ignore */ }
    if (stored.committeeId !== committeeId) continue;   // an older room under the same code
    if (stored.phase && now - stored.phase[1] < MAX_AGE_MS && stored.phase[1] > phaseAt) {
      row.phase = stored.phase[0]; phaseAt = stored.phase[1];
    }
    if (stored.caucus && now - stored.caucus[1] < MAX_AGE_MS && stored.caucus[1] > caucusAt) {
      row.caucus = stored.caucus[0]; caucusAt = stored.caucus[1];
    }
    for (const [op, at] of stored.lists) if (now - at < MAX_AGE_MS) lists.push({ op, at });
  }
  lists.sort((a, b) => a.at - b.at);
  if (!('phase' in row) && !('caucus' in row) && lists.length === 0) return null;
  return { committeeId, row, lists: lists.map((e) => e.op) };
}

/** How many separate things a taken copy holds (for the "not saved" notice). */
export function pendingRoomWriteCount(p: PendingRoomWrites): number {
  return ('phase' in p.row || 'caucus' in p.row ? 1 : 0) + p.lists.length;
}
