'use client';
// Gavelling Crisis: a delegate asks for a meeting (who, what about, how long). Who is ONE dropdown with pictures (owner, 14 Dec 2026):
// open it, tick as many characters as you like (searchable, own cabinet first, then the other cabinets), and the picked ones show
// as overlapping pictures in the field.

import { useMemo, useState } from 'react';
import { Minus, Plus, Send } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, requestMeeting, type CrisisRef } from '@/lib/crisis/api';
import type { Cabinet } from '@/lib/crisis/types';
import { Btn, Card, CardTitle, CK, FieldLabel, fieldStyle } from '../../crisisKit';
import { LockedNotice, useCharacterLock } from '../delegate/characterLock';
import MultiSelect, { type MultiOption } from '../delegate/MultiSelect';
import { MEETING_DEFAULT, MEETING_MAX, MEETING_MIN, type Person } from './meetingKit';

const clampMinutes = (n: number) => Math.min(MEETING_MAX, Math.max(MEETING_MIN, Math.round(n)));

export default function AskMeeting({ refx, people, pickable, cabinets, myCharacterId, onDone }: {
  refx: CrisisRef; people: Map<string, Person>; pickable: Set<string> | null; cabinets: Cabinet[]; myCharacterId: string | null; onDone: () => void;
}) {
  const lock = useCharacterLock();
  const [picked, setPicked] = useState<string[]>([]);
  const [intention, setIntention] = useState('');
  // Typed as text so it can be cleared while editing; read as a whole number of minutes when sent.
  const [minutes, setMinutes] = useState(String(MEETING_DEFAULT));
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState<string | null>(null);

  // Own cabinet first, then the rest by cabinet order.
  const groups = useMemo(() => {
    const mineCab = myCharacterId ? people.get(myCharacterId)?.cabinet_id ?? null : null;
    // Nobody can meet a spare (nobody plays it) or a dead character.
    // Only people the database lets this delegate ask: their own cabinet always, the others while cross cabinet meetings are on.
    // Until that list has answered, only the own cabinet is offered.
    const allowed = (p: Person) => (pickable ? pickable.has(p.id) : !!mineCab && p.cabinet_id === mineCab);
    const all = [...people.values()].filter((p) => p.id !== myCharacterId && p.status !== 'spare' && p.status !== 'dead' && allowed(p));
    const order = [...cabinets].sort((a, b) => (a.id === mineCab ? -1 : b.id === mineCab ? 1 : a.sort - b.sort));
    const out = order.map((cab) => ({ cab, list: all.filter((p) => p.cabinet_id === cab.id).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.list.length);
    const loose = all.filter((p) => !p.cabinet_id || !cabinets.some((c) => c.id === p.cabinet_id));
    return { out, loose };
  }, [people, pickable, cabinets, myCharacterId]);

  // The dropdown's options in order: own cabinet first, then the others, then anyone without a cabinet.
  const options = useMemo<MultiOption[]>(() => {
    const opt = (p: Person, group?: string): MultiOption => ({ value: p.id, label: p.name, group, person: { name: p.name, picture_url: p.picture_url } });
    return [
      ...groups.out.flatMap((g) => g.list.map((p) => opt(p, g.cab.name))),
      ...groups.loose.map((p) => opt(p, groups.out.length ? 'Others' : undefined)),
    ];
  }, [groups]);
  const onPick = (ids: string[]) => { setHint(null); setSentNote(null); setPicked(ids); };

  const send = async () => {
    if (!picked.length) { setHint('Pick at least one other character to meet.'); return; }
    if (!intention.trim()) { setHint('Say what the meeting is about.'); return; }
    const length = clampMinutes(Number(minutes) || MEETING_DEFAULT);
    setBusy(true);
    try {
      const r = await requestMeeting(refx, { character_ids: picked, intention: intention.trim(), duration_minutes: length });
      if (!r.ok) { setHint(r.reason === 'other_cabinet' ? 'Meetings with other cabinets are turned off.' : 'Pick at least one other character to meet.'); return; }
      notifyOk(r.status === 'awaiting_delegates' || r.status === 'pending' ? 'Meeting asked for' : 'Meeting set', 'crisis-meeting');
      setPicked([]); setIntention(''); setMinutes(String(MEETING_DEFAULT)); setHint(null);
      setSentNote(r.status === 'awaiting_delegates' ? 'Sent to the others first. It goes to the crisis team once they answer, or in 5 minutes.' : null);
      onDone();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not ask for the meeting. Try again.'), 'crisis-meeting');
    } finally { setBusy(false); }
  };

  if (lock) {
    return (
      <Card warm>
        <CardTitle>Ask for a Meeting</CardTitle>
        <LockedNotice lock={lock} compact />
      </Card>
    );
  }

  return (
    <Card warm>
      <CardTitle>Ask for a Meeting</CardTitle>
      <FieldLabel htmlFor="mt-who">Who do you want to meet</FieldLabel>
      <div style={{ marginBottom: 14 }}>
        <MultiSelect
          id="mt-who"
          ariaLabel="Who do you want to meet"
          options={options}
          value={picked}
          onChange={onPick}
          placeholder="Pick one or more characters"
          searchable
          emptyText="Nobody matches."
        />
        {!options.length && <p style={{ margin: '8px 0 0', fontSize: 13, color: CK.inkSoft }}>There is nobody else to meet yet.</p>}
      </div>

      <div className="grid" style={{ gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <FieldLabel htmlFor="mt-intent">What is it about</FieldLabel>
          <textarea id="mt-intent" value={intention} onChange={(e) => { setIntention(e.target.value); setHint(null); }} rows={3} maxLength={500} style={{ ...fieldStyle, resize: 'vertical' }} placeholder="For example: agree a joint line before the vote" />
        </div>
        <div>
          <FieldLabel htmlFor="mt-minutes">How long, in minutes</FieldLabel>
          <div className="flex items-center" style={{ gap: 8 }}>
            <button type="button" aria-label="One minute less" onClick={() => setMinutes(String(clampMinutes((Number(minutes) || MEETING_DEFAULT) - 1)))}
              className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{ width: 44, height: 44, flex: 'none', border: 0, cursor: 'pointer', borderRadius: 12, background: CK.card, color: CK.ink, boxShadow: `inset 0 0 0 1px ${CK.hair}` }}>
              <Minus size={18} strokeWidth={1.5} aria-hidden />
            </button>
            <input id="mt-minutes" type="number" inputMode="numeric" min={MEETING_MIN} max={MEETING_MAX} step={1} value={minutes}
              onChange={(e) => setMinutes(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
              onBlur={() => setMinutes(String(clampMinutes(Number(minutes) || MEETING_DEFAULT)))}
              style={{ ...fieldStyle, width: 96, height: 44, flex: 'none', textAlign: 'center', fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} />
            <button type="button" aria-label="One minute more" onClick={() => setMinutes(String(clampMinutes((Number(minutes) || MEETING_DEFAULT) + 1)))}
              className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{ width: 44, height: 44, flex: 'none', border: 0, cursor: 'pointer', borderRadius: 12, background: CK.card, color: CK.ink, boxShadow: `inset 0 0 0 1px ${CK.hair}` }}>
              <Plus size={18} strokeWidth={1.5} aria-hidden />
            </button>
            <span style={{ fontSize: 15, fontWeight: 700, color: CK.inkSoft }}>minutes</span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: CK.inkSoft }}>From {MEETING_MIN} to {MEETING_MAX} minutes.</p>
        </div>
      </div>

      <div className="flex items-center flex-wrap" style={{ gap: 12, marginTop: 14 }}>
        <Btn tone="green" icon={<Send size={15} strokeWidth={1.5} aria-hidden />} onClick={send} disabled={busy}>{busy ? 'Sending' : 'Ask for the meeting'}</Btn>
        {sentNote && <span role="status" style={{ fontSize: 13, fontWeight: 700, color: CK.ok, overflowWrap: 'anywhere' }}>{sentNote}</span>}
        {hint && <span role="alert" style={{ fontSize: 13, fontWeight: 700, color: CK.red }}>{hint}</span>}
      </div>
    </Card>
  );
}
