// Gavelling Crisis: ONE performance total per character (owner, 30 Oct 2026).
//
//   IN THE ROOM       what the regular session scoring gives the character's seat in the front-room committee: speeches, speaking
//                     time, motions, documents, attendance (buildSessionScoreboardRows / sessionPointSlices, which sum to the
//                     seat's objective points and follow the room's own scoring settings).
//   OUT OF THE ROOM   what the crisis gives for directives and meetings (characterPoints, src/lib/crisis/points.ts). The values
//                     are in ONE place, DEFAULT_POINTS there, and the Crisis Director changes them in Settings > Points:
//                       1 point for each directive sent, +3 when approved, +2 when it partly works, +0 when denied,
//                       +2 for a cabinet directive, +1 for each co-author of a joint directive, +2 for each meeting held.
//
// The total is the two added together. Statistics ranks delegates on it and shows the split.
//
// Points follow the PERSON, not the cabinet or the character (owner, 15 Nov 2026): a person's room points are every seat
// of every character they played, in EVERY committee room (a character moved to another cabinet keeps the points it earned
// in the old room), counted only for the time they played that character (crisis_character_players, loadPlayWindows).

import {
  getCommitteeByCodeResult, getCommitteeRowById, getDelegatesList, getDocumentsList, getFeedbackForCommittee, getMessagesList, type FeedbackEntry,
} from '@/lib/committeeService';
import { mergeMessagesById } from '@/lib/chatConversations';
import { everPresentFromHistory } from '@/lib/scoring';
import { readStatusHistory } from '@/lib/attendanceHistory';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { buildSessionScoreboardRows, sessionPointSlices, type PointSlice } from '@/lib/sessionScoreboard';
import type { ScoreboardDelegateRow } from '@/lib/conferenceScoreboard';
import type { Committee } from '@/lib/types';
import type { CrisisRef } from './api';
import { getCrisisClient } from './client';
import type { PlayedCheck, PointsConfig, PointsLine, PointsResult } from './points';
import type { Cabinet, Character } from './types';

// ─────────── The committee-room seat of a character ───────────

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();

/** The seat named like the character: an exact match first, then one name inside the other when only one seat fits. */
export function findSeat(committee: Committee, name: string): string | null {
  const me = norm(name);
  if (!me) return null;
  const seats = committee.delegates.map((d) => d.country);
  const exact = seats.find((s) => norm(s) === me);
  if (exact) return exact;
  const loose = seats.filter((s) => { const n = norm(s); return n.length >= 4 && (n.includes(me) || me.includes(n)); });
  return loose.length === 1 ? loose[0] : null;
}

/** A cabinet's committee room with its scoreboard rows (the regular session scoring, roll-call history included). */
export interface RoomBoard { cabinetId: string; committee: Committee; rows: ScoreboardDelegateRow[]; everPresent: Set<string> | null }

// ─────────── The shared room reads ───────────
//
// ONE cache per page for every view that shows committee-room figures (Statistics, the Performance tab, the Characters hover),
// so several open views cost one read. A room is read at most once per `maxAgeMs`, one read at a time. The first read is the
// whole room; after it only the row, the seats, the documents and the messages newer than the last read (the roll-call
// history only when a seat's status moved), with a whole read again every 15 minutes. Who may read which rooms, and how
// often, is decided by useRoomScope (app/crisis/components/command/useImpact.ts).

/** The crisis team: a room is read again at most once a minute. */
export const ROOM_FRESH_MS = 60_000;
/** Delegates, and chairs who see only their own cabinet: every 5 minutes. */
export const OWN_ROOM_FRESH_MS = 300_000;
/** A timer that fires a moment early still counts as due. */
const SLACK_MS = 2_000;
const WHOLE_EVERY_MS = 15 * 60_000;
/** Messages are read again from this far before the newest one already held. */
const OVERLAP_MS = 60_000;

interface RoomEntry {
  board: RoomBoard | null;
  /** When the last read started. */
  at: number;
  wholeAt: number;
  /** Newest message a read returned (database time). */
  cursor: number | null;
  /** The seats' statuses the roll-call history was last read for. */
  roster: string;
  flight: Promise<RoomBoard | null> | null;
}
const rooms = new Map<string, RoomEntry>();
const roomCodes = new Map<string, { code: string | null; at: number }>();
const roomNotes = new Map<string, { at: number; list: Promise<FeedbackEntry[]> }>();

const newest = (messages: Committee['messages']) => messages.reduce<number | null>((max, m) => Math.max(max ?? 0, m.timestamp.getTime()), null);

/** The session code of each committee room, kept for 15 minutes (a room with no code yet: one minute). */
async function readRoomCodes(ref: CrisisRef, ids: string[]): Promise<void> {
  const due = ids.filter((id) => { const hit = roomCodes.get(id); return !hit || Date.now() - hit.at >= (hit.code ? WHOLE_EVERY_MS : ROOM_FRESH_MS); });
  if (!due.length) return;
  const client = await getCrisisClient(ref.conf, ref.crisis);
  const r = await client.from('conference_committees').select('id, session_code').in('id', due);
  if (r.error) throw new Error('rooms');
  const codeOf = new Map(((r.data ?? []) as Array<{ id: string; session_code: string | null }>).map((x) => [x.id, x.session_code]));
  for (const id of due) roomCodes.set(id, { code: codeOf.get(id) ?? null, at: Date.now() });
}

/** One read of one room into its entry. A failed read keeps what is held and makes the next one a whole read. */
async function readRoom(entry: RoomEntry, cabinetId: string, code: string): Promise<RoomBoard | null> {
  const prev = entry.board;
  const whole = !prev || prev.committee.code !== code.toUpperCase() || Date.now() - entry.wholeAt >= WHOLE_EVERY_MS;
  let committee: Committee;
  if (whole) {
    // Strict: a half-read room is never held as the base that later reads add to.
    const r = await getCommitteeByCodeResult(code);
    if (r.status === 'not_found') { entry.board = null; return null; }
    if (r.status !== 'ok') { entry.wholeAt = 0; return prev; }
    committee = r.committee;
    entry.wholeAt = Date.now();
    entry.cursor = newest(committee.messages);
  } else {
    const id = prev.committee.id;
    const [row, delegates, documents, messages] = await Promise.all([
      getCommitteeRowById(id), getDelegatesList(id), getDocumentsList(id),
      getMessagesList(id, entry.cursor === null ? null : entry.cursor - OVERLAP_MS),
    ]);
    if (!row || !delegates || !documents || !messages) { entry.wholeAt = 0; return prev; }
    // The lists, the floor and the motions on it are not part of any figure here: they stay as last read whole.
    const { speakersList, caucusQueue, currentSpeaker, pendingMotions } = prev.committee;
    committee = { ...row, speakersList, caucusQueue, currentSpeaker, pendingMotions, delegates, documents, messages: mergeMessagesById(prev.committee.messages, messages) };
    entry.cursor = newest(messages) ?? entry.cursor;
  }
  const roster = committee.delegates.map((d) => `${d.country}:${d.status}`).join('|');
  let everPresent = prev?.everPresent ?? null;
  if (whole || roster !== entry.roster) {
    const history = await getFreshAuthedClient().then((c) => readStatusHistory(c, committee.id)).catch(() => null);
    everPresent = everPresentFromHistory(history) ?? everPresent;
    entry.roster = roster;
  }
  entry.board = { cabinetId, committee, everPresent, rows: buildSessionScoreboardRows(committee, [], 'en', { everPresent }) };
  return entry.board;
}

function sharedRoom(key: string, cabinetId: string, code: string, maxAgeMs: number): Promise<RoomBoard | null> {
  const entry = rooms.get(key) ?? { board: null, at: 0, wholeAt: 0, cursor: null, roster: '', flight: null };
  rooms.set(key, entry);
  if (entry.flight) return entry.flight;
  // A room never read successfully is tried again after a minute.
  const keep = entry.board ? maxAgeMs : Math.min(maxAgeMs, ROOM_FRESH_MS);
  if (Date.now() - entry.at < keep - SLACK_MS) return Promise.resolve(entry.board);
  entry.at = Date.now();
  entry.flight = readRoom(entry, cabinetId, code)
    .catch(() => { entry.wholeAt = 0; return entry.board; })
    .finally(() => { entry.flight = null; });
  return entry.flight;
}

/**
 * The committee rooms of these cabinets, from the shared cache (each read again only when older than `maxAgeMs`). A room that
 * cannot be read is left out; throws only when none could be.
 */
export async function loadRoomBoards(ref: CrisisRef, cabinets: Cabinet[], maxAgeMs: number = ROOM_FRESH_MS): Promise<RoomBoard[]> {
  const linked = cabinets.filter((c) => c.conference_committee_id);
  if (!linked.length) return [];
  await readRoomCodes(ref, linked.map((c) => c.conference_committee_id as string));
  // No session code yet: there is no room to read, which is not a failed read.
  if (!linked.some((c) => roomCodes.get(c.conference_committee_id as string)?.code)) return [];
  const out: RoomBoard[] = [];
  for (const cab of linked) {
    const ccId = cab.conference_committee_id as string;
    const code = roomCodes.get(ccId)?.code;
    if (!code) continue;
    const board = await sharedRoom(`${ref.id}|${ccId}`, cab.id, code, maxAgeMs);
    if (board) out.push(board.cabinetId === cab.id ? board : { ...board, cabinetId: cab.id });
  }
  if (!out.length) throw new Error('read');
  return out;
}

/** The chair notes and ratings of one room, shared the same way. Ask only for staff and chairs. */
export function loadRoomNotes(committee: Committee, maxAgeMs: number): Promise<FeedbackEntry[]> {
  const hit = roomNotes.get(committee.id);
  if (hit && Date.now() - hit.at < maxAgeMs - SLACK_MS) return hit.list;
  const list = getFeedbackForCommittee(committee.id, { code: committee.code, chairSuffix: committee.dbChairJoinSuffix ?? undefined }).catch(() => [] as FeedbackEntry[]);
  roomNotes.set(committee.id, { at: Date.now(), list });
  return list;
}

/** The character's seat row: the character's own cabinet room first, then the other rooms. */
export function seatOf(boards: RoomBoard[], char: Pick<Character, 'name' | 'cabinet_id'>): { board: RoomBoard; row: ScoreboardDelegateRow } | null {
  const ordered = [...boards.filter((b) => b.cabinetId === char.cabinet_id), ...boards.filter((b) => b.cabinetId !== char.cabinet_id)];
  for (const board of ordered) {
    const seat = findSeat(board.committee, char.name);
    const row = seat ? board.rows.find((x) => x.country === seat) : undefined;
    if (row) return { board, row };
  }
  return null;
}

/** Every seat named like the character, in every committee room (a moved character has one in the old room and the new). */
export function seatsOf(boards: RoomBoard[], char: Pick<Character, 'name' | 'cabinet_id'>): Array<{ board: RoomBoard; row: ScoreboardDelegateRow }> {
  const ordered = [...boards.filter((b) => b.cabinetId === char.cabinet_id), ...boards.filter((b) => b.cabinetId !== char.cabinet_id)];
  const out: Array<{ board: RoomBoard; row: ScoreboardDelegateRow }> = [];
  for (const board of ordered) {
    const seat = findSeat(board.committee, char.name);
    const row = seat ? board.rows.find((x) => x.country === seat) : undefined;
    if (row) out.push({ board, row });
  }
  return out;
}

// ─────────── Who played which character, when ───────────

/** One stretch of a person playing a character: from `from` to `to` (null while they still play it), epoch ms. */
export interface PlayWindow { characterId: string; memberId: string; from: number; to: number | null }

/** The crisis's play history (crisis_character_players). Null when it cannot be read: points then count as before. */
export async function loadPlayWindows(ref: CrisisRef): Promise<PlayWindow[] | null> {
  try {
    const client = await getCrisisClient(ref.conf, ref.crisis);
    const r = await client.from('crisis_character_players').select('character_id, member_id, started_at, ended_at').eq('crisis_id', ref.id);
    if (r.error) return null;
    return ((r.data ?? []) as Array<{ character_id: string; member_id: string; started_at: string; ended_at: string | null }>).map((w) => ({
      characterId: w.character_id, memberId: w.member_id, from: Date.parse(w.started_at), to: w.ended_at ? Date.parse(w.ended_at) : null,
    }));
  } catch { return null; }
}

/**
 * Whether this person played this character at this moment. No history known (or none for this person): yes, as before.
 * A moment-less row (the attendance credit) counts when they played the character at all.
 */
export function playedBy(windows: PlayWindow[] | null, memberId: string, characterId: string, at: string | null | undefined): boolean {
  if (!windows) return true;
  const mine = windows.filter((w) => w.memberId === memberId);
  if (!mine.length) return true;
  const own = mine.filter((w) => w.characterId === characterId);
  if (!own.length) return false;
  if (!at) return true;
  const t = Date.parse(at);
  if (Number.isNaN(t)) return true;
  return own.some((w) => t >= w.from && (w.to === null || t <= w.to));
}

/** The check personPoints takes for one person. */
export function playedCheck(windows: PlayWindow[] | null, memberId: string): PlayedCheck {
  return (characterId, at) => playedBy(windows, memberId, characterId, at);
}

/** Slices from several seats as one list: the same source adds up. */
export function mergeSlices(list: PointSlice[]): PointSlice[] {
  const by = new Map<string, PointSlice>();
  for (const s of list) {
    const cur = by.get(s.sourceId);
    by.set(s.sourceId, cur ? { ...cur, pts: cur.pts + s.pts } : { ...s });
  }
  return [...by.values()].sort((a, b) => b.pts - a.pts);
}

/**
 * The committee-room points of a person (memberId) over the characters they played, or of the characters themselves
 * (memberId null: a character nobody plays shows everything its seats earned). Every seat in every room, each once; a
 * person's seats count only the ledger rows from while they played that character.
 */
export function personRoomSlices(boards: RoomBoard[], chars: Array<Pick<Character, 'id' | 'name' | 'cabinet_id'>>, memberId: string | null, windows: PlayWindow[] | null): { slices: PointSlice[]; seats: number } {
  const slices: PointSlice[] = [];
  const seen = new Set<string>();
  for (const c of chars) {
    for (const seat of seatsOf(boards, c)) {
      const k = `${seat.board.committee.id}:${seat.row.country}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const ledger = memberId ? seat.row.ledger.filter((r) => playedBy(windows, memberId, c.id, r.timestamp || null)) : seat.row.ledger;
      slices.push(...sessionPointSlices(seat.board.committee, ledger, 'en', 'Manual points'));
    }
  }
  return { slices: mergeSlices(slices), seats: seen.size };
}

// ─────────── The blend ───────────

export interface BlendLine { id: string; label: string; pts: number; count?: number; each?: number }
export interface Blend {
  room: number;
  out: number;
  total: number;
  roomLines: BlendLine[];
  outLines: BlendLine[];
}

/** In-room slices (null while the room is unread or has no seat) plus the crisis points, as one total with one breakdown. */
export function blendPerformance(roomSlices: PointSlice[] | null, out: PointsResult): Blend {
  const roomLines: BlendLine[] = (roomSlices ?? []).map((s) => ({ id: s.sourceId, label: s.label, pts: s.pts }));
  const outLines: BlendLine[] = out.lines
    .filter((l: PointsLine) => l.count > 0)
    .map((l) => ({ id: l.label, label: l.label, pts: l.total, count: l.count, each: l.each }));
  const room = roomLines.reduce((s, l) => s + l.pts, 0);
  const outPts = out.total;
  return { room, out: outPts, total: room + outPts, roomLines, outLines };
}

/** The in-room slices of one seat row, exactly as the regular session breaks its points down. */
export function roomSlices(board: RoomBoard, row: ScoreboardDelegateRow): PointSlice[] {
  return sessionPointSlices(board.committee, row.ledger, 'en', 'Manual points');
}

/** Points to read: whole numbers plain, anything else to one decimal. */
export function fmtPts(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

const pts = (n: number) => `${n} ${Math.abs(n) === 1 ? 'point' : 'points'}`;

/** The out-of-the-room rules in plain words, from the Crisis Director's own values (Settings > Points). */
export function pointsRules(c: PointsConfig): string {
  return `Out of the room: ${pts(c.directiveSent)} for each directive sent, plus ${c.approved} when it is approved, ${c.partial} when it partly works and ${c.denied} when it is denied. `
    + `A cabinet directive earns ${c.cabinetDirective} more, each co-author of a joint directive ${c.jointDirective}, and each meeting held ${c.meetingHeld}. `
    + 'In the room: the committee room\'s own scoring for speeches, speaking time, motions and documents.';
}
