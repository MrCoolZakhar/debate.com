'use client';

// The dashboard's feed: what an event is, the sentence it prints, and the full
// list in a pop-up. The events are built once by the dashboard page.

import { X } from 'lucide-react';
import Avatar from '@/components/Avatar';
import ProfileLink from '@/components/ProfileLink';
import { CircleFlag } from '@/components/CircleFlag';
import GrowDialog from '@/components/GrowDialog';
import { useScrollLock } from '@/hooks/useScrollLock';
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
        <Avatar rounded url={ev.subject?.avatarUrl ?? null} name={ev.name} size={full ? 36 : 32} />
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
  useScrollLock(true);
  return (
    <GrowDialog
      onClose={onClose}
      ariaLabel="Everything that just happened"
      backdropStyle={{ backgroundColor: 'rgba(28,20,16,0.45)' }}
      panelClassName="relative w-full max-w-[560px] flex flex-col"
      panelStyle={{ background: '#FFFFFF', borderRadius: 24, maxHeight: '88%', overflow: 'hidden', fontFamily: 'var(--font-brand), sans-serif', color: INK, boxShadow: '0 30px 70px -20px rgba(28,20,16,0.5)' }}
    >
      {close => (
        <>
          <div className="flex items-center justify-between flex-shrink-0" style={{ padding: '20px 18px 10px 26px' }}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Just Now</h2>
            <button type="button" onClick={close} aria-label="Close"
              className="inline-flex items-center justify-center rounded-full border-0 bg-transparent transition-colors hover:bg-[#F3EEE2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
              style={{ width: 40, height: 40, color: INK, cursor: 'pointer' }}>
              <X size={20} />
            </button>
          </div>
          <ul style={{ margin: 0, padding: '0 26px 22px', listStyle: 'none', overflowY: 'auto', minHeight: 0 }}>
            {events.map(ev => <ActivityRow key={ev.key} ev={ev} now={now} full />)}
          </ul>
        </>
      )}
    </GrowDialog>
  );
}
