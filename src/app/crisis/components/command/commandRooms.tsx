'use client';
// Gavelling Crisis: "Front Rooms", every cabinet's live room as the organiser's Live Status card in a smaller size
// (commandRoomCard.tsx), always on screen: the cards share the card's height and drop their small rows when short (two
// columns from three cabinets; only past four does the list scroll). A click opens the room pop-up (the organiser's live
// status for that room).

import { useEffect, useMemo, useRef, useState } from 'react';
import { anonClient } from '@/lib/crisis/client';
import type { CrisisRef } from '@/lib/crisis/api';
import type { Cabinet } from '@/lib/crisis/types';
import { Card } from '../../crisisKit';
import { DEMO_ID } from '../../landing/demo';
import { ROOM_TABLES, readRoomRows, roomSessionIds, roomStatesFrom, type RoomRows, type RoomState, type RoomTable } from './commandData';
import { EmptyLine } from './commandParts';
import CommandRoomDialog from './commandRoomDialog';
import type { CrisisRecapTab } from './commandRecap';
import CrisisRoomCard, { ROOM_CARD_CSS, ROOM_OVERHANG } from './commandRoomCard';

// How the rooms stay fresh (Peter, 23 Dec 2026: an open Command screen asked for all six tables every 10 s, 36 requests a minute).
// One live channel for all the rooms says WHICH table changed and only that table is read again. READ_GAP_MS is the least time between
// two reads, so nothing arrives later than the old 10 s poll and nothing is asked for more often. Everything is read again every
// SAFETY_MS, and every READ_GAP_MS while the channel is down or a read failed. A hidden tab reads nothing until it is back.
const READ_GAP_MS = 10_000;
const SAFETY_MS = 90_000;
/** One press in a room writes several tables: wait for them all. */
const SETTLE_MS = 700;
/** Many people have the public demo open at once, so it asks less often there. */
const DEMO_GAP_MS = 30_000;
const WATCHED: RoomTable[] = ['committees', 'current_speaker', 'delegates', 'speakers_list', 'documents'];
let channelNo = 0;

interface RoomReader { changed: (tables: readonly RoomTable[]) => void; replan: () => void }

export function useRoomStates(cref: CrisisRef, cabinets: Cabinet[]): { rooms: RoomState[] | null; failed: boolean } {
  const [rooms, setRooms] = useState<RoomState[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sessions, setSessions] = useState('');
  const cabinetsRef = useRef(cabinets);
  useEffect(() => { cabinetsRef.current = cabinets; });
  const key = cabinets.map((c) => `${c.id}:${c.conference_committee_id ?? ''}:${c.name}:${c.color}:${c.logo_url ?? ''}`).join('|');
  const reader = useRef<RoomReader | null>(null);
  const live = useRef(false);

  useEffect(() => {
    const gap = cref.id === DEMO_ID ? DEMO_GAP_MS : READ_GAP_MS;
    const dirty = new Set<RoomTable>(ROOM_TABLES);
    let rows: RoomRows | null = null;
    let timer: number | null = null;
    let stopped = false;
    let running = false;
    let broken = false;
    let readAt = 0;
    let fullAt = 0;
    let dirtyAt = 0;

    const plan = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
      if (stopped || running) return;
      const full = fullAt + (live.current && !broken ? SAFETY_MS : gap);
      const next = dirty.size ? Math.min(full, dirtyAt + SETTLE_MS) : full;
      timer = window.setTimeout(() => { void read(); }, Math.max(0, Math.max(next, readAt + gap) - Date.now()));
    };
    const read = async () => {
      // Hidden: no new timer either, the return to the tab starts again.
      if (stopped || running || document.visibilityState !== 'visible') return;
      running = true;
      readAt = Date.now();
      if (readAt >= fullAt + (live.current && !broken ? SAFETY_MS : gap)) for (const t of ROOM_TABLES) dirty.add(t);
      const tables = new Set(dirty);
      dirty.clear();
      try {
        const next = await readRoomRows(cref, cabinetsRef.current, rows, tables);
        if (stopped) return;
        rows = next;
        broken = false;
        if (tables.size === ROOM_TABLES.length) fullAt = readAt;
        setRooms(roomStatesFrom(cabinetsRef.current, next));
        setSessions(roomSessionIds(next).join());
        setFailed(false);
        // A committee with no room yet: the link has no live channel, so keep asking for it (one request).
        if (next.conference_committees.some((l) => !l.session_id)) { dirty.add('conference_committees'); dirtyAt = readAt; }
      } catch {
        // A failed re-read keeps what is on screen.
        if (stopped) return;
        for (const t of tables) dirty.add(t);
        broken = true;
        setFailed(true);
      } finally {
        running = false;
        plan();
      }
    };

    reader.current = {
      changed: (tables) => {
        if (!dirty.size) dirtyAt = Date.now();
        for (const t of tables) dirty.add(t);
        if (document.visibilityState === 'visible') plan();
      },
      replan: plan,
    };
    timer = window.setTimeout(() => { void read(); }, 0);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      for (const t of ROOM_TABLES) dirty.add(t);
      void read();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      reader.current = null;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key, cref]);

  // Its own channel, not startSessionSync: that one allows a single channel per room in a tab, and the room pop-up's chat uses it.
  // Nothing from the payload is shown, it only says what to read.
  useEffect(() => {
    if (!sessions) return;
    let gone = false;
    channelNo += 1;
    let channel = anonClient.channel(`crisis-rooms-${cref.id}-${channelNo}`);
    for (const table of WATCHED) {
      const filter = `${table === 'committees' ? 'id' : 'committee_id'}=in.(${sessions})`;
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, () => reader.current?.changed([table]));
    }
    channel.subscribe((status) => {
      if (gone) return;
      live.current = status === 'SUBSCRIBED';
      // Changes made before the channel opened, or while it was down, were never announced.
      if (live.current) reader.current?.changed(ROOM_TABLES); else reader.current?.replan();
    });
    return () => {
      gone = true;
      live.current = false;
      void anonClient.removeChannel(channel);
    };
  }, [sessions, cref.id]);

  return { rooms, failed };
}

export function FrontRoomsCard({ cabinets, conferenceId, rooms, failed }: {
  cabinets: Cabinet[]; conferenceId: string; rooms: RoomState[] | null; failed: boolean;
}) {
  const byCab = useMemo(() => new Map((rooms ?? []).map((r) => [r.cabinetId, r])), [rooms]);
  // The pop-up is found by cabinet id, so it follows the live state and a retired room code.
  const [openId, setOpenId] = useState<string | null>(null);
  const [openTab, setOpenTab] = useState<CrisisRecapTab>('overview');
  const openCab = openId ? cabinets.find((c) => c.id === openId) ?? null : null;
  const openRoom = openId ? byCab.get(openId) ?? null : null;

  return (
    <Card warm className="cmd-card cmd-rooms" style={{ display: 'flex', flexDirection: 'column' }}>
      <style>{ROOM_CARD_CSS}</style>
      {/* No header (review round 1): the cards are the cabinets' own rooms and say so. */}
      <h2 className="sr-only">Committee Rooms</h2>
      {cabinets.length === 0 ? <EmptyLine>No cabinets yet.</EmptyLine> : (
        <div className="cmd-rooms-list flex flex-col" data-many={cabinets.length > 2 ? '' : undefined} data-crowd={cabinets.length > 4 ? '' : undefined} style={{ gap: 0 }}>
          {cabinets.map((cab, i) => {
            const r = byCab.get(cab.id);
            const linked = !!r?.live;
            return (
              <div key={cab.id} className="rm-slot cm-rise" style={{ ['--i' as string]: i, flex: '1 1 152px', paddingTop: ROOM_OVERHANG + 6 }}>
                <CrisisRoomCard
                  cab={cab}
                  live={r?.live ?? null}
                  placeholder={rooms === null ? (failed ? 'Could not read this committee room' : 'Reading the committee room') : 'No committee room linked'}
                  onOpen={linked ? () => { setOpenTab('overview'); setOpenId(cab.id); } : undefined}
                  onChat={linked ? () => { setOpenTab('chat'); setOpenId(cab.id); } : undefined}
                />
              </div>
            );
          })}
        </div>
      )}
      {openCab && openRoom?.live && <CommandRoomDialog key={`${openCab.id}:${openTab}`} cab={openCab} room={openRoom} conferenceId={conferenceId} initialTab={openTab} onClose={() => setOpenId(null)} />}
    </Card>
  );
}
