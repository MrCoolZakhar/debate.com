'use client';
// Gavelling Crisis: the data behind Impact, read once for the Statistics table and the character pop-up's Performance tab, so the
// two show the same numbers (src/lib/crisis/impact.ts is the maths). The committee rooms come from the one shared cache
// (performance.ts), the same rooms the Performance tab shows. WHO reads WHAT is useRoomScope below (owner, 22 Dec 2026): the
// whole crisis is for the crisis team (and chairs who see every cabinet), at most once a minute; anyone else reads only their
// own room, every 5 minutes. A hidden tab reads nothing. Nothing here writes. Nothing is read until `enabled`.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CrisisRef } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useSingleFlight, useThrottledRead } from '@/lib/crisis/live';
import { buildImpact, type ImpactDirective, type ImpactRow } from '@/lib/crisis/impact';
import { loadRoomBoards, OWN_ROOM_FRESH_MS, ROOM_FRESH_MS, type RoomBoard } from '@/lib/crisis/performance';
import type { Cabinet, Character, Member } from '@/lib/crisis/types';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';

export interface ImpactState {
  /** False until the first read of directives and rooms has finished. */
  ready: boolean;
  /** False when no committee room could be read (the frontroom columns are then empty). */
  roomsRead: boolean;
  /** The committee rooms this viewer reads, shared with the Performance tab. Null until read. */
  boards: RoomBoard[] | null;
  /** True when a read finished and no room could be read. */
  failed: boolean;
  rows: ImpactRow[];
  byCharacter: Map<string, ImpactRow>;
}

/** How often a view looks. The shared cache decides whether a room is old enough to be read again. */
export const ROOM_TICK_MS = 60_000;

export interface RoomScope {
  /** The whole crisis: every room, every directive, Impact and rank. */
  wide: boolean;
  /** The cabinets whose rooms this viewer reads. */
  cabinets: Cabinet[];
  maxAgeMs: number;
}

/** The rooms a viewer reads. Staff and chairs who see every cabinet: all. A chair otherwise: their cabinet's. Anyone else: their character's. */
export function useRoomScope(cabinets: Cabinet[]): RoomScope {
  const v = useCrisis();
  if (v.staff || (v.role === 'chair' && v.settings.chairsSeeAllCabinets)) return { wide: true, cabinets, maxAgeMs: ROOM_FRESH_MS };
  const home = (v.role === 'chair' ? null : v.core.characters.find((c) => c.id === v.characterId)?.cabinet_id) ?? v.cabinetId;
  let own = cabinets.filter((c) => c.id === home && c.conference_committee_id);
  // A crisis with one committee room in all: that is where a delegate's character sits.
  const linked = cabinets.filter((c) => c.conference_committee_id);
  if (!own.length && v.role !== 'chair' && linked.length === 1) own = linked;
  return { wide: false, cabinets: own, maxAgeMs: OWN_ROOM_FRESH_MS };
}

async function readDirectives(ref: CrisisRef): Promise<ImpactDirective[]> {
  const client = await getCrisisClient(ref.conf, ref.crisis);
  const out: ImpactDirective[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await client.from('crisis_directives').select('author_character_id, word_count, status, outcome').eq('crisis_id', ref.id).order('no', { ascending: false }).range(from, from + 999);
    if (res.error) throw res.error;
    const rows = (res.data ?? []) as ImpactDirective[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export function useImpact(
  ref: CrisisRef,
  cabinets: Cabinet[],
  characters: Character[],
  members: Member[],
  enabled: boolean,
): ImpactState {
  const scope = useRoomScope(cabinets);
  const { wide, maxAgeMs } = scope;
  const [rows, setRows] = useState<ImpactDirective[] | null>(null);
  const [boards, setBoards] = useState<{ read: boolean; list: RoomBoard[] } | null>(null);
  const cabinetsRef = useRef(scope.cabinets);
  useEffect(() => { cabinetsRef.current = scope.cabinets; });
  const key = scope.cabinets.map((c) => `${c.id}:${c.conference_committee_id ?? ''}`).join('|');
  const rowsAt = useRef(0);

  const readRows = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    rowsAt.current = Date.now();
    try { setRows(await readDirectives(ref)); } catch { setRows((p) => p ?? []); }
  }, [ref]);
  const readBoards = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try { setBoards({ read: true, list: await loadRoomBoards(ref, cabinetsRef.current, maxAgeMs) }); } catch { setBoards((p) => p ?? { read: false, list: [] }); }
  }, [ref, maxAgeMs]);
  const loadRows = useSingleFlight(readRows);
  const loadBoards = useSingleFlight(readBoards);

  const throttled = useThrottledRead(() => { void loadRows(); }, 5000);
  useCrisisLive(enabled && wide ? ref.id : null, ['crisis_directives'], (changed) => { if (changed) throttled(); });

  useEffect(() => {
    if (!enabled) return;
    const all = () => {
      if (document.visibilityState !== 'visible') return;
      if (wide && Date.now() - rowsAt.current >= ROOM_TICK_MS - 2000) void loadRows();
      void loadBoards();
    };
    const first = window.setTimeout(all, 0);
    const poll = window.setInterval(all, ROOM_TICK_MS);
    document.addEventListener('visibilitychange', all);
    return () => { window.clearTimeout(first); window.clearInterval(poll); document.removeEventListener('visibilitychange', all); };
  }, [enabled, wide, loadRows, loadBoards, key]);

  return useMemo<ImpactState>(() => {
    const ready = boards !== null && (!wide || rows !== null);
    const played = new Set(members.filter((m) => m.role === 'delegate' && m.character_id).map((m) => m.character_id as string));
    const list = ready && wide ? buildImpact(characters, boards?.read ? boards.list : null, rows ?? [], played) : [];
    return { ready, roomsRead: !!boards?.read, boards: boards?.read ? boards.list : null, failed: boards?.read === false, rows: list, byCharacter: new Map(list.map((r) => [r.character.id, r])) };
  }, [boards, rows, characters, members, wide]);
}
