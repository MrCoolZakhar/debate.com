'use client';

// The dashboard's feed: what an event is, the sentence it prints, and the full
// list in a pop-up. The events are built once by the dashboard page.

import PersonFace from '@/components/PersonFace';
import PopupCard from '@/components/PopupCard';
import ProfileLink from '@/components/ProfileLink';
import { CircleFlag } from '@/components/CircleFlag';
import { committeeShort } from '@/app/manage/[slug]/applications/delegations/kit';
import { CommitteeDisc, committeeEmblemSrc } from '@/app/conferences/[slug]/participant/delegation/leaderKit';

const INK = '#1C1410';
const SOFT = '#5C5248';

export type ActivityKind = 'application' | 'payment' | 'checkin' | 'resubmit' | 'allocation' | 'accepted' | 'rejected' | 'decision';

export interface ActivityEvent {
  key: string;
  ts: number;
  kind: ActivityKind;
  name: string;
  detail?: string;
  /** The person the row is about. id null: no account yet, or a whole delegation. */
  subject?: { id: string | null; avatarUrl: string | null };
  /** The organiser who did it, when recorded and not the person themselves. */
  actor?: { id: string; name: string; avatarUrl: string | null };
  /** An allocation: the round flag and the committee emblem beside their names. */
  seat?: {
    countryCode: string | null;
    countryName: string | null;
    committee: { name: string; abbreviation: string | null; logoUrl: string | null } | null;
  };
}

/** "2 min", "3 h", "5 d". */
export function timeAgo(ts: number, now: number): string {
  const m = Math.max(0, Math.round((now - ts) / 60_000));
  if (m < 1) return 'now';
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  return d < 14 ? `${d} d` : `${Math.round(d / 7)} wk`;
}

function AllocationWords({ seat }: { seat: NonNullable<ActivityEvent['seat']> }) {
  const flag = seat.countryName ? (
    <span style={{ display: 'inline-flex', verticalAlign: '-2.5px', marginInlineEnd: 4 }}><CircleFlag code={seat.countryCode} country={seat.countryName} size={15} decorative /></span>
  ) : null;
  const c = seat.committee;
  return (
    <>
      {flag}{seat.countryName}{seat.countryName && c ? ' in ' : ''}
      {c && (
        <>
          <span style={{ display: 'inline-flex', verticalAlign: '-2.5px', marginInlineEnd: 4 }}><CommitteeDisc src={committeeEmblemSrc(c.logoUrl, c.name, c.abbreviation)} size={15} /></span>
          {committeeShort(c.name, c.abbreviation)}
        </>
      )}
    </>
  );
}

/** Everything after the name. */
export function ActivityWords({ ev }: { ev: ActivityEvent }) {
  switch (ev.kind) {
    case 'application': return <>applied{ev.detail ? ` as ${ev.detail}` : ''}</>;
    case 'payment': return <>paid{ev.detail ? ` ${ev.detail}` : ''}</>;
    case 'checkin': return <>checked in</>;
    case 'resubmit': return <>edited their application</>;
    case 'accepted': return <>was accepted</>;
    case 'rejected': return <>was rejected</>;
    case 'decision': return <>was {ev.detail}</>;
    default: return ev.seat ? <>got <AllocationWords seat={ev.seat} /></> : <>got an allocation</>;
  }
}

export function ActivityRow({ ev, now, full = false }: { ev: ActivityEvent; now: number; full?: boolean }) {
  return (
    <li className="flex items-center" style={{ gap: 12, padding: full ? '9px 0' : '5px 0' }}>
      <ProfileLink userId={ev.subject?.id} name={ev.name} className="flex-shrink-0">
        <PersonFace url={ev.subject?.avatarUrl ?? null} name={ev.name} size={full ? 36 : 32} />
      </ProfileLink>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]" style={{ fontSize: 14, lineHeight: 1.35, color: SOFT }}>
        <b style={{ color: INK, fontWeight: 700 }}>{ev.name}</b> <ActivityWords ev={ev} />
        {full && ev.actor && <div style={{ fontSize: 13, marginTop: 1 }}>by {ev.actor.name}</div>}
      </div>
      <span className="flex-shrink-0" style={{ fontSize: 13, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>{timeAgo(ev.ts, now)}</span>
    </li>
  );
}

export function ActivityDialog({ events, now, onClose }: { events: ActivityEvent[]; now: number; onClose: () => void }) {
  return (
    <PopupCard title="Just Now" onClose={onClose} width={560}>
      <ul style={{ margin: 0, padding: '0 6px', listStyle: 'none' }}>
        {events.map(ev => <ActivityRow key={ev.key} ev={ev} now={now} full />)}
      </ul>
    </PopupCard>
  );
}
