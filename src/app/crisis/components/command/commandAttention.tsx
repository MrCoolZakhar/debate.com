'use client';
// Gavelling Crisis: "Needs Attention" on Crisis Command, the overview card under the map (review round 1, 14 Dec 2026: Cabinet Resources
// took the bigger slot beside Front Rooms; this is a cleaner overview of three counts, each with its one action, and nothing printed that
// changes no decision). It collects what the Crisis
// Director can act on right now: the backroom rebalance suggestion, the oldest directive that has waited too long, cabinet
// directives still with their chair, and a room with no chair in it. Meeting requests are NOT here any more (owner, 2 Nov 2026):
// they sit in the backroom's to-reply lanes on the Directives page, on their own Meeting Request card. When nothing needs
// attention it says so in one plain line. Every item is derived from what Command already reads (nothing extra is loaded).

import { useMemo, useState, type ReactNode } from 'react';
import { BellRing, CircleCheck, Clock, DoorOpen, Gavel } from 'lucide-react';
import { dirNumber } from '@/lib/crisis/format';
import type { CrisisRef } from '@/lib/crisis/api';
import type { Cabinet, Directive, Member } from '@/lib/crisis/types';
import { Card, CardTitle, CK, waitLabel } from '../../crisisKit';
import { isOpenStatus } from '../directives/directiveKit';
import { beingWritten, type RoomState } from './commandData';
import { RebalanceRow, useRebalanceTip } from './commandRebalance';

/** A directive that has waited this long with nobody writing to it is worth a look. */
const LATE_MINUTES = 15;

const linkBtn = { border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: CK.font, fontSize: 12.5, fontWeight: 800, color: CK.forest, textDecoration: 'underline', whiteSpace: 'nowrap' as const };

/** One count: a bare icon and a big number on a line, its name under it (one line), then one small action or a note. */
function Stat({ icon, color, n, label, note, action }: { icon: ReactNode; color: string; n: number; label: string; note?: ReactNode; action?: ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <span aria-hidden style={{ color, lineHeight: 0, flex: 'none' }}>{icon}</span>
        <b style={{ fontSize: 26, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{n}</b>
        <span style={{ fontSize: 13, fontWeight: 700, color: CK.inkSoft, whiteSpace: 'nowrap' }}>{label}</span>
      </div>
      {note && <p style={{ margin: '4px 0 0', fontSize: 12.5, color: CK.inkSoft, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{note}</p>}
      {action && <div style={{ marginTop: 4 }}>{action}</div>}
    </div>
  );
}

export function NeedsAttentionCard({ cref, cabinets, members, directives, rooms, now, onOpenDirective, onChanged }: {
  cref: CrisisRef; cabinets: Cabinet[]; members: Member[]; directives: Directive[] | null; rooms: RoomState[] | null; now: number;
  onOpenDirective: (d: Directive) => void; onChanged: () => void;
}) {
  const tip = useRebalanceTip(members, directives, now);

  const { oldest, lateCount } = useMemo(() => {
    const waiting = (directives ?? []).filter((d) => isOpenStatus(d) && !beingWritten(d, now));
    const late = waiting.filter((d) => (now - new Date(d.waiting_since).getTime()) / 60000 >= LATE_MINUTES);
    const o = late.reduce<Directive | null>((a, d) => (a === null || new Date(d.waiting_since) < new Date(a.waiting_since) ? d : a), null);
    return { oldest: o, lateCount: late.length };
  }, [directives, now]);

  const noChair = useMemo(() => {
    const byCab = new Map((rooms ?? []).map((r) => [r.cabinetId, r]));
    return cabinets.filter((c) => {
      const live = byCab.get(c.id)?.live;
      return !!live?.session && live.session.chairNames.length === 0;
    });
  }, [rooms, cabinets]);

  // Cabinet directives the chair has not sent on yet. The backroom cannot see them, so this is the only place they show up.
  const [showChair, setShowChair] = useState(false);
  const withChair = useMemo(
    () => (directives ?? []).filter((d) => d.status === 'awaiting_chair').sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [directives],
  );

  const count = (tip ? 1 : 0) + (lateCount > 0 ? 1 : 0) + (withChair.length > 0 ? 1 : 0) + (noChair.length > 0 ? 1 : 0);
  const loading = directives === null;

  return (
    <Card className="cmd-card cmd-attn" style={{ display: 'flex', flexDirection: 'column' }}>
      <CardTitle icon={<BellRing size={17} strokeWidth={1.5} />}>Needs Attention</CardTitle>
      {loading ? null : count === 0 ? (
        <p className="flex items-center" style={{ gap: 8, margin: '2px 0 0', fontSize: 13.5, color: CK.inkSoft }}>
          <CircleCheck size={17} strokeWidth={1.5} aria-hidden style={{ color: CK.ok, flex: 'none' }} />
          Nothing needs your attention right now.
        </p>
      ) : (
        <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
          <div style={{ display: 'grid', gap: '10px 18px', gridTemplateColumns: 'repeat(auto-fit, minmax(176px, 1fr))' }}>
            {lateCount > 0 && oldest && (
              <Stat
                icon={<Clock size={19} strokeWidth={1.5} />}
                color={CK.danger}
                n={lateCount}
                label="Waiting long"
                note={<>Oldest, No. {dirNumber(oldest)}, {waitLabel(oldest.waiting_since, now)}</>}
                action={<button type="button" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={linkBtn} onClick={() => onOpenDirective(oldest)}>Open it</button>}
              />
            )}
            {withChair.length > 0 && (
              <Stat
                icon={<Gavel size={19} strokeWidth={1.5} />}
                color="#7B3F61"
                n={withChair.length}
                label="With the chair"
                action={<button type="button" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={linkBtn} onClick={() => setShowChair((o) => !o)}>{showChair ? 'Hide' : 'Show'}</button>}
              />
            )}
            {noChair.length > 0 && (
              <Stat
                icon={<DoorOpen size={19} strokeWidth={1.5} />}
                color={CK.goldDeep}
                n={noChair.length}
                label="No chair"
                note={noChair.map((c) => c.short_name || c.name).join(', ')}
              />
            )}
          </div>
          {showChair && withChair.length > 0 && (
            <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
              {withChair.map((d) => {
                const cab = cabinets.find((c) => c.id === d.cabinet_id);
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDirective(d)}
                      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                      style={{ border: 0, background: 'transparent', padding: '3px 0', cursor: 'pointer', textAlign: 'left', fontFamily: CK.font, fontSize: 12.5, fontWeight: 700, color: CK.forest, textDecoration: 'underline', overflowWrap: 'anywhere' }}
                    >
                      No. {dirNumber(d)}: {d.title}{cab ? `, ${cab.short_name || cab.name}` : ''}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {tip && <div style={{ marginTop: 8, paddingTop: 2, borderTop: `1px solid ${CK.hair}` }}><RebalanceRow cref={cref} tip={tip} onChanged={onChanged} /></div>}
        </div>
      )}
    </Card>
  );
}
