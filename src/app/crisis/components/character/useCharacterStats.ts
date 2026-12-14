'use client';
// Gavelling Crisis: the numbers that slide in beside a character on the Characters page: directives sent, the average word count of
// them, and the frontroom speaking time (the character's seat in the cabinet's live committee room, from the same room boards the
// Performance tab and Statistics read). Nothing is read until the first hover (`enabled`), then it is kept fresh: a directive ping
// (throttled), every 30 s while the tab is visible, and when the tab comes back. Nothing here writes.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CrisisRef } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive, useSingleFlight, useThrottledRead } from '@/lib/crisis/live';
import { loadRoomBoards, seatsOf, type RoomBoard } from '@/lib/crisis/performance';
import type { Cabinet, Character } from '@/lib/crisis/types';

interface Row { author_character_id: string | null; word_count: number | null; status: string }

export interface CharacterStat {
  sent: number;
  /** Average words per directive, rounded; null when none sent. */
  avgWords: number | null;
  /** Seconds spoken in the committee room; null when the character has no seat in a readable room. */
  speakingSeconds: number | null;
}

export interface CharacterStats {
  ready: boolean;
  /** False when no committee room could be read (speaking time is then unknown for everyone). */
  roomsRead: boolean;
  of: (c: Pick<Character, 'id' | 'name' | 'cabinet_id'>) => CharacterStat;
}

const REFRESH_MS = 30_000;

async function readDirectiveRows(ref: CrisisRef): Promise<Row[]> {
  const client = await getCrisisClient(ref.conf, ref.crisis);
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await client.from('crisis_directives').select('author_character_id, word_count, status').eq('crisis_id', ref.id).order('no', { ascending: false }).range(from, from + 999);
    if (res.error) throw res.error;
    const rows = (res.data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export function useCharacterStats(ref: CrisisRef, cabinets: Cabinet[], enabled: boolean): CharacterStats {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [boards, setBoards] = useState<{ read: boolean; list: RoomBoard[] } | null>(null);
  const cabinetsRef = useRef(cabinets);
  useEffect(() => { cabinetsRef.current = cabinets; });
  const key = cabinets.map((c) => `${c.id}:${c.conference_committee_id ?? ''}`).join('|');

  const readRows = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try { setRows(await readDirectiveRows(ref)); } catch { setRows((p) => p ?? []); }
  }, [ref]);
  const readBoards = useCallback(async () => {
    if (document.visibilityState !== 'visible') return;
    try { setBoards({ read: true, list: await loadRoomBoards(ref, cabinetsRef.current) }); } catch { setBoards((p) => p ?? { read: false, list: [] }); }
  }, [ref]);
  const loadRows = useSingleFlight(readRows);
  const loadBoards = useSingleFlight(readBoards);

  const throttled = useThrottledRead(() => { void loadRows(); }, 5000);
  useCrisisLive(enabled ? ref.id : null, ['crisis_directives'], (changed) => { if (changed) throttled(); });

  useEffect(() => {
    if (!enabled) return;
    const first = window.setTimeout(() => { void loadRows(); void loadBoards(); }, 0);
    const poll = window.setInterval(() => { void loadRows(); void loadBoards(); }, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') { void loadRows(); void loadBoards(); } };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearTimeout(first); window.clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [enabled, loadRows, loadBoards, key]);

  const of = useCallback((c: Pick<Character, 'id' | 'name' | 'cabinet_id'>): CharacterStat => {
    // A withdrawn directive is not sent; one the chair sent back never reached the backroom (same as the points).
    const mine = (rows ?? []).filter((d) => d.author_character_id === c.id && d.status !== 'withdrawn' && d.status !== 'rejected');
    const words = mine.reduce((n, d) => n + (d.word_count ?? 0), 0);
    let speaking: number | null = null;
    if (boards?.read) {
      const seats = seatsOf(boards.list, c);
      if (seats.length) speaking = seats.reduce((n, s) => n + s.row.speakingSeconds, 0);
    }
    return { sent: mine.length, avgWords: mine.length ? Math.round(words / mine.length) : null, speakingSeconds: speaking };
  }, [rows, boards]);

  return { ready: rows !== null && boards !== null, roomsRead: !!boards?.read, of };
}
