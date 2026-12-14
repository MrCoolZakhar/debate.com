// Gavelling Crisis: ONE Impact score per character, frontroom and backroom together (owner, 14 Dec 2026, round 3).
//
//   FRONTROOM  the character's seat in its cabinet's live committee room (the same room boards the Performance tab reads):
//              speaking time, speeches, motions raised and passed, and the room's own points for the seat.
//   BACKROOM   the character's directives: sent, approved, success rate and average words.
//   IMPACT     0 to 100, half frontroom and half backroom, always against the best in the crisis:
//                frontroom score = room points / the highest room points x 100
//                backroom score  = 50 x (directives sent / the most sent) + 50 x success rate
//                Impact          = (frontroom score + backroom score) / 2, rounded
//              Success rate = (approved + half of partly works) / answered. A directive the chair sent back, or a withdrawn
//              one, is not sent. When no character has a seat in a readable room, Impact is the backroom score alone.
//
// Pure functions: the Statistics table and the character pop-up's Performance tab both call them, so the two show the same numbers.

import { isChairSendBack } from './format';
import { seatsOf, type RoomBoard } from './performance';
import type { Character, DirectiveStatus } from './types';

export const IMPACT_HINT = 'Impact is 0 to 100: half frontroom, half backroom, each against the best in the crisis. Frontroom is the committee room points of the character\'s seat compared with the highest. Backroom is half directives sent (compared with the most sent) and half success rate (approved, plus half of partly works, out of answered).';

export interface FrontStat {
  speakingSeconds: number;
  speeches: number;
  motionsRaised: number;
  motionsPassed: number;
  roomPoints: number;
}

export interface BackStat {
  sent: number;
  approved: number;
  partial: number;
  denied: number;
  answered: number;
  /** 0 to 1; null while nothing has been answered. */
  success: number | null;
  /** Average words per directive; null when none sent. */
  avgWords: number | null;
}

/** The columns of a directive the backroom half reads. */
export interface ImpactDirective { author_character_id: string | null; word_count: number | null; status: string; outcome: string | null }

export interface ImpactRow {
  character: Character;
  /** null when the character has no seat in a readable committee room. */
  front: FrontStat | null;
  back: BackStat;
  frontScore: number;
  backScore: number;
  impact: number;
  /** 1 = best; equal Impact shares a rank. */
  rank: number;
}

/** Every seat named like the character, added up (a moved character has one in the old room and the new). */
export function frontOf(boards: RoomBoard[] | null, char: Pick<Character, 'name' | 'cabinet_id'>): FrontStat | null {
  if (!boards) return null;
  const seats = seatsOf(boards, char);
  if (!seats.length) return null;
  const out: FrontStat = { speakingSeconds: 0, speeches: 0, motionsRaised: 0, motionsPassed: 0, roomPoints: 0 };
  for (const { row } of seats) {
    out.speakingSeconds += row.speakingSeconds;
    out.speeches += row.gslSpeeches + row.caucusSpeeches;
    out.motionsRaised += row.motions;
    out.motionsPassed += row.ledger.filter((l) => l.type === 'motion-passed').length;
    out.roomPoints += row.objective;
  }
  return out;
}

export function backOf(rows: ImpactDirective[], characterId: string): BackStat {
  const mine = rows.filter((d) => d.author_character_id === characterId && d.status !== 'withdrawn' && !isChairSendBack({ status: d.status as DirectiveStatus }));
  const approved = mine.filter((d) => d.outcome === 'approved').length;
  const partial = mine.filter((d) => d.outcome === 'partial').length;
  const denied = mine.filter((d) => d.outcome === 'denied').length;
  const answered = approved + partial + denied;
  const words = mine.reduce((n, d) => n + (d.word_count ?? 0), 0);
  return {
    sent: mine.length, approved, partial, denied, answered,
    success: answered ? (approved + partial / 2) / answered : null,
    avgWords: mine.length ? Math.round(words / mine.length) : null,
  };
}

/**
 * The rows of the table: every character who is played, has sent a directive or earned room points. `played` says who has a
 * delegate. Ranked on Impact; the order of the list is Impact, then directives sent, then name.
 */
export function buildImpact(
  characters: Character[],
  boards: RoomBoard[] | null,
  directives: ImpactDirective[],
  played: Set<string>,
): ImpactRow[] {
  const draft = characters.map((character) => ({ character, front: frontOf(boards, character), back: backOf(directives, character.id) }))
    .filter((r) => played.has(r.character.id) || r.back.sent > 0 || (r.front?.roomPoints ?? 0) > 0);
  const maxRoom = draft.reduce((m, r) => Math.max(m, r.front?.roomPoints ?? 0), 0);
  const maxSent = draft.reduce((m, r) => Math.max(m, r.back.sent), 0);
  const anyFront = draft.some((r) => r.front);
  const scored = draft.map((r) => {
    const frontScore = r.front && maxRoom > 0 ? Math.max(0, Math.min(1, r.front.roomPoints / maxRoom)) * 100 : 0;
    const backScore = (maxSent > 0 ? 50 * (r.back.sent / maxSent) : 0) + 50 * (r.back.success ?? 0);
    const impact = Math.round(anyFront ? (frontScore + backScore) / 2 : backScore);
    return { ...r, frontScore: Math.round(frontScore), backScore: Math.round(backScore), impact, rank: 0 };
  });
  scored.sort((a, b) => b.impact - a.impact || b.back.sent - a.back.sent || a.character.name.localeCompare(b.character.name));
  let last = Number.NaN; let rank = 0;
  scored.forEach((r, i) => { if (r.impact !== last) { rank = i + 1; last = r.impact; } r.rank = rank; });
  return scored;
}

/** "1 h 5 min", "12 min", "40 s": speaking time to read. */
export function speakingLabel(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const percent = (r: number | null): string => (r === null ? 'None' : `${Math.round(r * 100)}%`);
