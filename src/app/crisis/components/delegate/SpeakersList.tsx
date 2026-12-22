'use client';
// Gavelling Crisis: the delegate's speakers list, TINY (owner, 14 Dec 2026, round 3: "the speakers list should be TINY"). One row of small
// round pictures: who has the floor first (a mic on it), then the next three, then the delegate's own place when it is further down
// (gold ring). Names are on hover, plus one small line of words beneath. The room phase is a small label (left out on the speakers list, which the card's title already says). Reads the shared room
// (useCrisisRoom); writes nothing.

import { useMemo } from 'react';
import { Mic } from 'lucide-react';
import type { Committee } from '@/lib/types';
import { HoverHint } from '@/components/HoverHint';
import { Avatar, CK, Skeleton } from '../../crisisKit';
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

/** One small round picture; the name is on hover and for screen readers. */
function Dot({ name, picture, size, mine, floor }: { name: string; picture: string | null; size: number; mine: boolean; floor?: boolean }) {
  return (
    <HoverHint text={mine ? `${name} (you)` : name}>
      <span
        tabIndex={0}
        aria-label={mine ? `${name} (you)` : name}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ position: 'relative', display: 'inline-flex', flex: 'none', borderRadius: '50%', lineHeight: 0, boxShadow: mine ? `0 0 0 2px #fff, 0 0 0 4px ${CK.goldMid}` : floor ? `0 0 0 2px #fff, 0 0 0 3.5px ${CK.red}` : 'none', margin: mine || floor ? 4 : 0 }}
      >
        <Avatar name={name} src={picture} size={size} color={mine ? CK.goldMid : CK.red} />
        {floor && (
          <span aria-hidden style={{ position: 'absolute', right: -5, bottom: -5, width: 16, height: 16, borderRadius: '50%', background: CK.red, color: '#FFF4E6', display: 'grid', placeItems: 'center', border: '1.5px solid #fff' }}>
            <Mic size={9} strokeWidth={2} />
          </span>
        )}
      </span>
    </HoverHint>
  );
}

export default function SpeakersList({ room, characters }: { room: CrisisRoom; characters: Array<{ name: string; picture_url?: string | null }> }) {
  const { committee, seat } = room;
  const pictureOf = useMemo(() => {
    const byName = new Map(characters.map((c) => [c.name.trim().toLowerCase(), c.picture_url ?? null]));
    return (name: string) => byName.get(name.trim().toLowerCase()) ?? null;
  }, [characters]);

  if (room.status === 'loading') {
    return <div className="flex gap-2"><Skeleton h={36} w={36} r={18} /><Skeleton h={28} w={28} r={14} /><Skeleton h={28} w={28} r={14} /><Skeleton h={28} w={28} r={14} /></div>;
  }
  if (!committee || !seat) {
    return <p style={{ margin: 0, fontSize: 13, color: CK.inkSoft }}>{room.reason ?? 'Your committee room opens on the conference days'}</p>;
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
  const line = iSpeak ? 'You have the floor' : myIndex !== -1 ? `You are ${ordinal(myIndex + 1)} in line` : floorName ? `${floorName} is speaking` : 'Nobody is on the list yet';

  return (
    <div>
      {/* The card above is titled Speakers List, so the phase is only named when it is something else. */}
      {phaseLabel(committee) !== 'Speakers List' && <p style={{ margin: '0 0 4px', fontSize: 11.5, fontWeight: 800, color: CK.red }}>{phaseLabel(committee)}</p>}
      {unused ? (
        <p style={{ margin: 0, fontSize: 12.5, color: CK.inkSoft }}>The speakers list is not in use right now.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center" style={{ gap: 6 }}>
            {floorName && <Dot name={floorName} picture={pictureOf(floorName)} size={34} mine={iSpeak} floor />}
            {shown.map((n, i) => <Dot key={`${n}-${i}`} name={n} picture={pictureOf(n)} size={28} mine={myShown && i === myIndex} />)}
            {!myShown && myIndex !== -1 && (
              <>
                <span aria-hidden style={{ fontSize: 13, fontWeight: 800, color: CK.muted }}>…</span>
                <Dot name={country} picture={pictureOf(country)} size={28} mine />
              </>
            )}
          </div>
          <p style={{ margin: '5px 0 0', fontSize: 12, fontWeight: 700, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{line}</p>
        </>
      )}
    </div>
  );
}
