'use client';
// Gavelling Crisis: a very simple, compact speakers list for the delegate, laid out in a row (owner, 14 Dec 2026). Who has the floor now
// (a bigger picture and the name beneath), then the next three, with the delegate's own place highlighted. The room phase is only a
// small label above it. Reads the shared room (useCrisisRoom); writes nothing.

import { useMemo, type ReactNode } from 'react';
import { Mic } from 'lucide-react';
import type { Committee } from '@/lib/types';
import { Avatar, CK, Skeleton } from '../../crisisKit';
import { CharacterName } from '../character/CharacterProfileHost';
import { sameSeat, type CrisisRoom } from './useCrisisRoom';

const NEXT_SHOWN = 3;

function phaseLabel(c: Committee): string {
  if (c.endedAt) return 'Ended';
  if (c.suspendedAt || c.phase === 'adjourned') return 'Suspended';
  switch (c.phase) {
    case 'pre-session': case 'roll-call': return 'Roll Call';
    case 'speakers-list': return 'Speakers List';
    case 'moderated-caucus': return 'Moderated Caucus';
    case 'unmoderated-caucus': return c.caucus?.isConsultation ? 'Consultation of the Whole' : 'Unmoderated Caucus';
    case 'voting': return 'Voting';
    default: return 'In Session';
  }
}

function ordinal(n: number): string {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** One person in the row: a picture and the name beneath it (wrapping, never cut). */
function Person({ name, picture, size, mine, strong }: { name: string; picture: string | null; size: number; mine: boolean; strong?: boolean }) {
  return (
    <div
      className="flex flex-col items-center"
      style={{
        gap: 5, width: size + 28, padding: '6px 4px 7px', borderRadius: 16, textAlign: 'center',
        background: mine ? 'rgba(238,217,138,0.5)' : 'transparent', boxShadow: mine ? `inset 0 0 0 1.5px ${CK.goldMid}` : 'none',
      }}
    >
      <Avatar name={name} src={picture} size={size} color={mine ? CK.goldMid : CK.red} />
      <span style={{ fontSize: strong ? 13 : 12.5, lineHeight: 1.2, fontWeight: strong || mine ? 800 : 600, color: CK.ink, overflowWrap: 'anywhere' }}>
        <CharacterName name={name} />
        {mine && <span style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: CK.goldDeep }}>You</span>}
      </span>
    </div>
  );
}

function Group({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <p className="flex items-center gap-1.5" style={{ margin: '0 0 2px 4px', fontSize: 11.5, fontWeight: 700, color: CK.muted }}>{icon}{label}</p>
      <div className="flex flex-wrap" style={{ gap: 6 }}>{children}</div>
    </div>
  );
}

export default function SpeakersList({ room, characters }: { room: CrisisRoom; characters: Array<{ name: string; picture_url?: string | null }> }) {
  const { committee, seat } = room;
  const pictureOf = useMemo(() => {
    const byName = new Map(characters.map((c) => [c.name.trim().toLowerCase(), c.picture_url ?? null]));
    return (name: string) => byName.get(name.trim().toLowerCase()) ?? null;
  }, [characters]);

  if (room.status === 'loading') {
    return <div className="flex gap-3"><Skeleton h={80} w={88} r={16} /><Skeleton h={68} w={74} r={16} /><Skeleton h={68} w={74} r={16} /><Skeleton h={68} w={74} r={16} /></div>;
  }
  if (!committee || !seat) {
    return <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>{room.reason ?? 'Your committee room opens on the conference days'}</p>;
  }

  const country = seat.country;
  const moderated = committee.phase === 'moderated-caucus';
  const floorName = committee.currentSpeaker?.country ?? (moderated ? committee.caucus?.currentSpeaker ?? null : null);
  const queue = (moderated ? committee.caucusQueue ?? [] : committee.speakersList).map((s) => s.country);
  const unused = !!committee.endedAt || !!committee.suspendedAt || ['adjourned', 'unmoderated-caucus', 'voting'].includes(committee.phase);
  const iSpeak = sameSeat(floorName, country);
  const myIndex = queue.findIndex((n) => sameSeat(n, country));
  const shown = queue.slice(0, NEXT_SHOWN);
  const myShown = myIndex !== -1 && myIndex < NEXT_SHOWN;

  return (
    <div>
      <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 800, color: CK.red }}>{phaseLabel(committee)}</p>
      {unused ? (
        <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>The speakers list is not in use right now.</p>
      ) : (
        <div className="flex flex-wrap items-start" style={{ gap: '8px 18px' }}>
          <Group label="Speaking now" icon={<Mic size={13} strokeWidth={1.5} aria-hidden />}>
            {floorName ? (
              <Person name={floorName} picture={pictureOf(floorName)} size={60} mine={iSpeak} strong />
            ) : (
              <p style={{ margin: '14px 4px', fontSize: 13.5, color: CK.inkSoft }}>Nobody has the floor.</p>
            )}
          </Group>
          {shown.length > 0 && (
            <Group label="Next">
              {shown.map((n, i) => <Person key={`${n}-${i}`} name={n} picture={pictureOf(n)} size={46} mine={myShown && i === myIndex} />)}
            </Group>
          )}
          {!myShown && myIndex !== -1 && (
            <Group label={`Your place: ${ordinal(myIndex + 1)} in line`}>
              <Person name={country} picture={pictureOf(country)} size={46} mine />
            </Group>
          )}
          {!floorName && shown.length === 0 && <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>Nobody is on the list yet.</p>}
        </div>
      )}
    </div>
  );
}
