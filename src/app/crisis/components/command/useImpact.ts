'use client';
// Gavelling Crisis: the data behind Impact, read once for the Statistics table and the character pop-up's Performance tab, so the
// two show the same numbers (src/lib/crisis/impact.ts is the maths). Every cabinet's live committee room (the same room boards the
// Performance tab reads) plus every directive's few columns, kept fresh: a directive ping (throttled), every 30 s while the tab is
// visible, and when it comes back. Nothing here writes. Nothing is read until `enabled`.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CrisisRef } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useSingleFlight, useThrottledRead } from '@/lib/crisis/live';
import { buildImpact, type ImpactDirective, type ImpactRow } from '@/lib/crisis/impact';
import { loadRoomBoards, type RoomBoard } from '@/lib/crisis/performance';
import type { Cabinet, Character, Member } from '@/lib/crisis/types';

export interface ImpactState {
  /** False until the first read of directives and rooms has finished. */
  ready: boolean;
  /** False when no committee room could be read (the frontroom columns are then empty). */
  roomsRead: boolean;
  /** The committee rooms, shared with the Performance tab's own blend. Null until read. */
  boards: RoomBoard[] | null;
  rows: ImpactRow[];
  byCharacter: Map<string, ImpactRow>;
}

const REFRESH_MS = 30_000;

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
  /** Staff and chairs read every directive; for anyone else only the rooms are read. */
  withDirectives = true,
): ImpactState {
  const [rows, setRows] = useState<ImpactDirective[] | null>(null);
  const [boards, setBoards] = useState<{ read: boolean; list: RoomBoard[] } | null>(null);
  const cabinetsRef = useRef(cabinets);
  useEffect(() => { cabinetsRef.current = cabinets; });
  const key = cabinets.map((c) => `${c.id}:${c.conference_committee_id ?? ''}`).join('|');

  const readRows = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try { setRows(await readDirectives(ref)); } catch { setRows((p) => p ?? []); }
  }, [ref]);
  const readBoards = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try { setBoards({ read: true, list: await loadRoomBoards(ref, cabinetsRef.current) }); } catch { setBoards((p) => p ?? { read: false, list: [] }); }
  }, [ref]);
  const loadRows = useSingleFlight(readRows);
  const loadBoards = useSingleFlight(readBoards);

  const throttled = useThrottledRead(() => { void loadRows(); }, 5000);
  useCrisisLive(enabled && withDirectives ? ref.id : null, ['crisis_directives'], (changed) => { if (changed) throttled(); });

  useEffect(() => {
    if (!enabled) return;
    const all = () => { if (withDirectives) void loadRows(); void loadBoards(); };
    const first = window.setTimeout(all, 0);
    const poll = window.setInterval(all, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') all(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearTimeout(first); window.clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [enabled, withDirectives, loadRows, loadBoards, key]);

  return useMemo<ImpactState>(() => {
    const ready = boards !== null && (!withDirectives || rows !== null);
    const played = new Set(members.filter((m) => m.role === 'delegate' && m.character_id).map((m) => m.character_id as string));
    const list = ready && withDirectives ? buildImpact(characters, boards?.read ? boards.list : null, rows ?? [], played) : [];
    return { ready, roomsRead: !!boards?.read, boards: boards?.read ? boards.list : null, rows: list, byCharacter: new Map(list.map((r) => [r.character.id, r])) };
  }, [boards, rows, characters, members, withDirectives]);
}
