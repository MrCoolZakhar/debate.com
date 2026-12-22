'use client';
// Gavelling Crisis: meeting requests waiting for a yes or no, as a compact strip that can be mounted anywhere (Command's
// Needs Attention, the backroom's Directives page, the front room). It loads the pending requests itself (listMeetings, kept
// fresh by the live ping on crisis_meetings), draws one compact row per request (who asks, with whom, why, how long, when)
// with Approve and Decline, and draws NOTHING when none are pending. Approving is a plain yes or no; declining opens a small
// optional note inside the row, never a pop-up.
//
// Who may decide: staff (director, assistant director, organiser, backroomer) decide any request. A CHAIR only sees them, read
// only (owner, 1 Nov 2026: chairs see meeting requests, they do not decide), with one line saying a backroomer decides.
// A delegate or press member sees nothing.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Hourglass, X } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, listMeetings, loadMeetingPeople, loadWorld, type CrisisRef } from '@/lib/crisis/api';
import { useCrisisLive } from '@/lib/crisis/live';
import type { Cabinet, Meeting, Member } from '@/lib/crisis/types';
import { Btn, CK, fieldStyle, agoLabel } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CharacterName } from '../character/CharacterProfileHost';
import { AvatarStack, NameList, requesterName, usePeople, hasWhen, whenText, type Person } from './meetingKit';
import { decideMeetingChecked, MEETING_ALREADY_DECIDED } from './decide';
import { serverNow } from '@/lib/serverClock';

/** The pending requests (newest asked last, so the longest wait is first), live. null while the first read runs. */
export function usePendingMeetings(ref: CrisisRef, enabled: boolean): { pending: Meeting[] | null; reload: () => Promise<void> } {
  const [pending, setPending] = useState<Meeting[] | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const all = await listMeetings(ref);
      setPending(all.filter((m) => m.status === 'pending').sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
    } catch {
      // A failed re-read keeps what is on screen; the next ping or poll tries again.
    }
  }, [ref, enabled]);
  useEffect(() => {
    const t = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(t);
  }, [reload]);
  useCrisisLive(enabled ? ref.id : null, ['crisis_meetings'], () => { void reload(); });
  return { pending, reload };
}

/**
 * Everyone a meeting can name, and who the viewer may ASK to a meeting. Staff already have every character. Everyone else
 * reads crisis_meeting_people (names and pictures of the characters they may invite, other cabinets included while
 * crossCabinetMeetings is on, even when otherCabinets hides them) plus the world list for details. `pickable` is the set of
 * ids the picker may offer (null until the first read answered; staff are not limited). Reloaded on every meeting or
 * character change; the live hook's own poll (every 20 s while the channel is down) covers a missed ping.
 */
export function useMeetingPeopleData(ref: CrisisRef, enabled: boolean): { people: Map<string, Person>; pickable: Set<string> | null } {
  const { core, staff } = useCrisis();
  const [world, setWorld] = useState<Person[]>([]);
  const [pickable, setPickable] = useState<Set<string> | null>(null);
  const reload = useCallback(async () => {
    if (!enabled || staff) return;
    const [w, mp] = await Promise.allSettled([loadWorld(ref), loadMeetingPeople(ref)]);
    const next = new Map<string, Person>();
    if (w.status === 'fulfilled') for (const x of w.value) next.set(x.id, { id: x.id, name: x.name, picture_url: x.picture_url, cabinet_id: x.cabinet_id, status: x.status });
    if (mp.status === 'fulfilled') {
      for (const x of mp.value) next.set(x.id, { id: x.id, name: x.name, picture_url: x.picture_url, cabinet_id: x.cabinet_id, status: x.status });
      setPickable(new Set(mp.value.map((x) => x.id)));
    }
    // A failed read keeps what is on screen; names fall back to the characters the core already holds.
    if (next.size) setWorld([...next.values()]);
  }, [ref, enabled, staff]);
  useEffect(() => {
    const t = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(t);
  }, [reload]);
  useCrisisLive(enabled && !staff ? ref.id : null, ['crisis_meetings', 'crisis_characters', 'crisis_members'], () => { void reload(); });
  const people = usePeople(core.characters, world);
  return { people, pickable: staff ? null : pickable };
}

/** Everyone a request can name (see useMeetingPeopleData). */
export function useMeetingPeople(ref: CrisisRef, enabled: boolean): Map<string, Person> {
  return useMeetingPeopleData(ref, enabled).people;
}

function Row({ m, refx, people, cabinets, members, canDecide, compact, now, onDecided }: {
  m: Meeting; refx: CrisisRef; people: Map<string, Person>; cabinets: Cabinet[]; members: Member[]; canDecide: boolean; compact: boolean; now: number; onDecided: () => void;
}) {
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const decide = async (status: 'approved' | 'declined') => {
    if (busy) return;
    setBusy(true);
    try {
      const landed = await decideMeetingChecked(refx, m.id, status, status === 'declined' ? note : null, null);
      if (landed) notifyOk(status === 'approved' ? 'Meeting approved' : 'Meeting declined', 'crisis-meeting');
      else notifyErr(MEETING_ALREADY_DECIDED, 'crisis-meeting');
      setDeclining(false); setNote('');
      onDecided();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save that meeting decision.'), 'crisis-meeting');
    } finally { setBusy(false); }
  };

  const who = requesterName(m, people, members);
  return (
    <li style={{ listStyle: 'none', padding: compact ? '8px 0' : '10px 0', borderTop: `1px solid ${CK.hair}` }}>
      <div className="flex items-start" style={{ gap: 10 }}>
        <span style={{ flex: 'none', lineHeight: 0, paddingTop: 2 }}>
          <AvatarStack ids={m.character_ids.slice(0, 3)} people={people} cabinets={cabinets} size={compact ? 26 : 32} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: compact ? 13 : 13.5, fontWeight: 800, color: CK.ink, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
            {m.requested_by_character ? <CharacterName id={m.requested_by_character} name={who} /> : who}<span style={{ fontWeight: 600, color: CK.inkSoft }}> asks to meet </span><NameList ids={m.character_ids.filter((id) => id !== m.requested_by_character)} people={people} />
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: CK.inkSoft, lineHeight: 1.4, overflowWrap: 'anywhere' }}>{m.intention.trim() && m.intention.trim().toLowerCase() !== 'meeting' ? m.intention : 'No reason given'}</p>
          <p style={{ margin: '3px 0 0', fontSize: 12, fontWeight: 700, color: CK.muted, fontVariantNumeric: 'tabular-nums' }}>
            {m.duration_minutes} min{hasWhen(m) ? ` · ${whenText(m)}` : ''} · asked {agoLabel(m.created_at, now)}
          </p>
        </div>
        {canDecide && !declining && (
          <div className="flex" style={{ gap: 6, flex: 'none', paddingTop: 1 }}>
            <Btn size="sm" tone="green" icon={<Check size={13} strokeWidth={1.6} aria-hidden />} disabled={busy} onClick={() => decide('approved')}>Approve</Btn>
            <Btn size="sm" tone="danger" icon={<X size={13} strokeWidth={1.6} aria-hidden />} disabled={busy} onClick={() => setDeclining(true)}>Decline</Btn>
          </div>
        )}
      </div>
      {canDecide && declining && (
        <div className="flex items-center flex-wrap" style={{ gap: 8, marginTop: 8 }}>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 300))}
            placeholder="Note to the delegates (optional)"
            aria-label="Note to the delegates"
            autoFocus
            style={{ ...fieldStyle, flex: '1 1 220px', minWidth: 0, padding: '9px 12px', fontSize: 'var(--crisis-field-size, 14.5px)', minHeight: 42, borderRadius: 11 }}
          />
          <Btn size="sm" tone="red" disabled={busy} onClick={() => decide('declined')}>Decline meeting</Btn>
          <Btn size="sm" tone="ghost" onClick={() => { setDeclining(false); setNote(''); }}>Back</Btn>
        </div>
      )}
    </li>
  );
}

/** May this viewer approve or decline a request? Staff only; chairs and everyone else see them read only. */
export function useCanDecideMeeting(): (m: Meeting) => boolean {
  const { staff } = useCrisis();
  return useCallback(() => staff, [staff]);
}

/** The rows only (no frame, no title), for a card that already has its own heading. Nothing when empty. */
export function MeetingRequestRows({ pending, compact = true, now, onDecided }: { pending: Meeting[]; compact?: boolean; now: number; onDecided: () => void }) {
  const { ref, core } = useCrisis();
  const people = useMeetingPeople(ref, true);
  const canDecide = useCanDecideMeeting();
  if (pending.length === 0) return null;
  return (
    <ul style={{ margin: 0, padding: 0 }}>
      {pending.map((m) => (
        <Row key={m.id} m={m} refx={ref} people={people} cabinets={core.cabinets} members={core.members} canDecide={canDecide(m)} compact={compact} now={now} onDecided={onDecided} />
      ))}
    </ul>
  );
}

/** Self-contained: loads, stays live, draws nothing when no request waits (and nothing for delegates and press). */
export default function MeetingRequestsStrip({ compact = false, bottomGap = 0, only, title }: {
  compact?: boolean; bottomGap?: number;
  /** Show only the requests this returns true for (the backroom's top strip shows the characters a backroomer looks after). */
  only?: (m: Meeting) => boolean;
  /** A different heading (default "Meeting Requests"). */
  title?: string;
}) {
  const { ref, role, staff } = useCrisis();
  const canDecide = useCanDecideMeeting();
  const mayLook = staff || role === 'chair';
  const { pending, reload } = usePendingMeetings(ref, mayLook);
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, []);
  const list = useMemo(() => (only ? (pending ?? []).filter(only) : pending ?? []), [pending, only]);
  if (!mayLook || list.length === 0) return null;

  return (
    <section
      aria-label="Meeting requests"
      style={{ background: CK.redWash, borderRadius: compact ? 16 : 20, boxShadow: CK.shadowSm, padding: compact ? '8px 12px 4px' : '10px 16px 6px', minWidth: 0, fontFamily: CK.font, marginBottom: bottomGap }}
    >
      <div className="flex items-center justify-between" style={{ gap: 8, paddingBottom: 6 }}>
        <h2 className="flex items-center" style={{ gap: 7, margin: 0, fontSize: compact ? 14 : 15, fontWeight: 800, color: CK.ink }}>
          <span style={{ color: CK.red, lineHeight: 0 }}><Hourglass size={compact ? 15 : 17} strokeWidth={1.5} aria-hidden /></span>
          {title ?? 'Meeting Requests'}
        </h2>
        <span className="inline-flex items-baseline" style={{ gap: 5 }}>
          <b style={{ fontSize: 20, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{list.length}</b>
          <span style={{ fontSize: 12, fontWeight: 600, color: CK.inkSoft }}>waiting</span>
        </span>
      </div>
      <MeetingRequestRows pending={list} compact={compact} now={now} onDecided={() => { void reload(); }} />
      {list.some((m) => !canDecide(m)) && <p style={{ margin: '0 0 8px', fontSize: 12.5, color: CK.inkSoft }}>{list.every((m) => !canDecide(m)) ? 'A backroomer decides these.' : 'A backroomer decides the others.'}</p>}
    </section>
  );
}
