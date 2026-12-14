'use client';
// Gavelling Crisis: the backroom's "to reply" lanes hold more than directives (owner, 1 Nov 2026). Beside the directives, in the same
// lanes and the same order, they hold
//   - meeting requests waiting for a staff yes or no ('pending') (a request the delegates are still answering ('awaiting_delegates') stays out of staff's inbox until it moves on to 'pending'),
//   - a delegate whose character died, was arrested or went missing and who needs a new one (at the very TOP, it blocks the delegate).
// Since review round 2 (14 Dec 2026) it also holds a delegate's message to the backroom that nobody has answered yet (the latest message of
// its thread is the delegate's). Order: dead characters, meeting requests, unanswered messages, cabinet directives, the rest.
// This file is the data side: the item types, which lane an item belongs to, the filters, the merge into one ordered queue and the
// live read of the meetings. The cards are in InboxExtraCards.tsx. Nothing here writes.

import { useCallback, useEffect, useState } from 'react';
import { listMeetings, listUnansweredBackroomThreads, type CrisisRef, type UnansweredBackroomThread } from '@/lib/crisis/api';
import { useCrisisLive } from '@/lib/crisis/live';
import type { Character, Directive, Meeting, Member } from '@/lib/crisis/types';
import { isGoneStatus } from '../character/SpareOffer';
import { isCabinetDirective } from './cabinetStamp';
import type { Filters, Lane, Names, QueueOrder } from './directiveKit';

/** A meeting request in the lanes. `owners` are the backroomers who look after any character in it. */
export interface MeetingItem { extra: 'meeting'; id: string; m: Meeting; owners: string[]; cabinetIds: string[] }
/** A delegate who needs a new character; `char` is the one they play now (gone). */
export interface SpareItem { extra: 'spare'; id: string; member: Member; char: Character; owners: string[]; cabinetIds: string[] }
/** A delegate's message to the backroom nobody has answered. `member` is the delegate who plays `char` now; `thread` has the facts. */
export interface MessageItem { extra: 'message'; id: string; member: Member; char: Character; thread: UnansweredBackroomThread; owners: string[]; cabinetIds: string[] }
export type InboxExtra = MeetingItem | SpareItem | MessageItem;
/** What the reader shows: a directive or one of the extras. */
export type ReaderItem = Directive | InboxExtra;

export const isExtra = (x: ReaderItem): x is InboxExtra => 'extra' in x;
export const isDirectiveItem = (x: ReaderItem): x is Directive => !('extra' in x);

/** The meetings the lanes list: waiting for a staff decision. Live. null while the first read runs. */
export function useInboxMeetings(ref: CrisisRef, enabled: boolean): { meetings: Meeting[] | null; reload: () => Promise<void> } {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const all = await listMeetings(ref);
      setMeetings(all.filter((m) => m.status === 'pending'));
    } catch {
      // A failed re-read keeps what is on screen; the next ping tries again.
    }
  }, [ref, enabled]);
  useEffect(() => {
    const t = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(t);
  }, [reload]);
  useCrisisLive(enabled ? ref.id : null, ['crisis_meetings'], () => { void reload(); });
  return { meetings, reload };
}

/** The delegate threads waiting for a staff answer. Live. null while the first read runs. */
export function useInboxMessages(ref: CrisisRef, enabled: boolean): { threads: UnansweredBackroomThread[] | null; reload: () => Promise<void> } {
  const [threads, setThreads] = useState<UnansweredBackroomThread[] | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try { setThreads(await listUnansweredBackroomThreads(ref)); } catch { /* a failed re-read keeps what is on screen; the next ping tries again */ }
  }, [ref, enabled]);
  useEffect(() => {
    const t = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(t);
  }, [reload]);
  useCrisisLive(enabled ? ref.id : null, ['crisis_backroom_messages'], () => { void reload(); });
  return { threads, reload };
}

const uniq = <T,>(xs: Array<T | null | undefined>): T[] => [...new Set(xs.filter((x): x is T => x !== null && x !== undefined))];

/** Every extra the lanes show right now. */
export function buildExtras(meetings: Meeting[] | null, characters: Character[], members: Member[], threads: UnansweredBackroomThread[] | null = null): InboxExtra[] {
  const byId = new Map(characters.map((c) => [c.id, c]));
  const out: InboxExtra[] = [];
  for (const m of meetings ?? []) {
    const chars = uniq([m.requested_by_character, ...m.character_ids]).map((id) => byId.get(id)).filter((c): c is Character => !!c);
    out.push({ extra: 'meeting', id: m.id, m, owners: uniq(chars.map((c) => c.owner_member_id)), cabinetIds: uniq(chars.map((c) => c.cabinet_id)) });
  }
  for (const member of members) {
    if (member.role !== 'delegate' || !member.character_id) continue;
    const char = byId.get(member.character_id);
    if (!char || !isGoneStatus(char.status)) continue;
    out.push({ extra: 'spare', id: `spare:${member.id}`, member, char, owners: uniq([char.owner_member_id]), cabinetIds: uniq([char.cabinet_id]) });
  }
  for (const thread of threads ?? []) {
    const char = byId.get(thread.character_id);
    const member = members.find((m) => m.role === 'delegate' && m.character_id === thread.character_id);
    if (!char || !member) continue;
    out.push({ extra: 'message', id: `message:${thread.character_id}`, member, char, thread, owners: uniq([char.owner_member_id, ...thread.to_members]), cabinetIds: uniq([char.cabinet_id]) });
  }
  return out;
}

/**
 * Which lane an extra belongs to: Mine when one of its characters is looked after by you, Unassigned when nobody looks after any of
 * them, All open always. Never in Waiting for delegate or Answered.
 */
export function extraInLane(x: InboxExtra, lane: Lane, memberId: string | null): boolean {
  switch (lane) {
    case 'mine': return !!memberId && x.owners.includes(memberId);
    case 'unclaimed': return x.owners.length === 0;
    case 'open': return true;
    default: return false;
  }
}

/** The filters on the page, applied to an extra. A theme or a kind filter hides them (they have neither). */
export function extraMatchesFilters(x: InboxExtra, f: Filters, n: Names): boolean {
  if (f.theme || f.kind) return false;
  if (f.cabinet && !x.cabinetIds.includes(f.cabinet)) return false;
  if (f.backroomer === 'none' ? x.owners.length > 0 : f.backroomer && !x.owners.includes(f.backroomer)) return false;
  const q = f.search.trim().toLowerCase();
  if (q) {
    const name = (id: string | null | undefined) => (id ? n.characters.get(id)?.name ?? '' : '');
    const hay = x.extra === 'meeting'
      ? `meeting request ${x.m.intention} ${name(x.m.requested_by_character)} ${x.m.character_ids.map(name).join(' ')}`
      : x.extra === 'message'
        ? `message ${x.char.name} ${x.thread.body}`
        : `new character ${x.member.display_name} ${x.char.name}`;
    if (!hay.toLowerCase().includes(q.replace(/^#/, ''))) return false;
  }
  return true;
}

/**
 * One queue (owner, 14 Dec 2026): characters that need replacing first, then meeting requests, then delegates' unanswered messages to the
 * backroom, then the cabinet directives (they lead every lane, newest first), then the rest of the directives in the order asked for.
 */
export function mergeInbox(directives: Directive[], extras: InboxExtra[], order: QueueOrder): ReaderItem[] {
  if (extras.length === 0) return directives;
  const spares = extras.filter((x): x is SpareItem => x.extra === 'spare').sort((a, b) => a.member.display_name.localeCompare(b.member.display_name));
  const meetings = extras.filter((x): x is MeetingItem => x.extra === 'meeting');
  const messages = extras.filter((x): x is MessageItem => x.extra === 'message');
  let split = 0;
  while (split < directives.length && isCabinetDirective(directives[split])) split += 1;
  const head = directives.slice(0, split);
  const rest = directives.slice(split);

  const time = (iso: string) => new Date(iso).getTime();
  const dir = order === 'newest' ? -1 : 1;
  const ms = [...meetings].sort((a, b) => dir * (time(a.m.created_at) - time(b.m.created_at)));
  const msgs = [...messages].sort((a, b) => dir * (time(a.thread.since) - time(b.thread.since)));
  return [...spares, ...ms, ...msgs, ...head, ...rest];
}
