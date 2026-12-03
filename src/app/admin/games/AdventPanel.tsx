'use client';

// Gavelling staff → Games → Advent calendar. How many doors were opened, by how
// many people, what has been given out against the caps, and every winner. One
// RPC, admin_advent_stats() (scratch-admin-advent-stats.sql), gated in the
// database on is_platform_admin(); advent_draws itself has no read policy.
// Raw errors are kept on purpose here (/admin).

import { useEffect, useState } from 'react';
import { CalendarDays, Gift, Trophy } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT } from '@/components/neu';
import { PRIZES } from '@/lib/advent';
import { NUM } from '../staffBits';
import { Block, RED, RULE, RankList, Skeleton, Tile } from './kit';

type Door = { day: number; opens: number; won: number; prizes: Record<string, number> };
type Winner = { user_id: string; name: string | null; email: string | null; day: number; prize: string; gavel_name: string | null; at: string };
type AdventStats = {
  ok: boolean;
  opens: number;
  people: number;
  won: number;
  doors: Door[];
  dates: { date: string; opens: number; people: number }[];
  given: Record<string, number>;
  day_caps: { day: number | null; prize: string; cap: number }[];
  total_caps: Record<string, number>;
  winners: Winner[];
};

const prizeName = (key: string) => PRIZES.find((p) => p.key === key)?.name ?? key;
const byHand = (key: string) => PRIZES.find((p) => p.key === key)?.byHand ?? false;
const fmt = (n: number) => n.toLocaleString('en-GB');
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function AdventPanel({ tick }: { tick: number }) {
  const { user, session, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<AdventStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !userId || !session) return;
    let alive = true;
    // The token is read here, at call time; the effect is keyed on the user id.
    const supabase = getAuthedClient(session.access_token);
    void supabase.rpc('admin_advent_stats').then(({ data: d, error: e }) => {
      if (!alive) return;
      if (e) {
        setError(e.code === 'PGRST202'
          ? 'The advent read is not in the database yet (scratch-admin-advent-stats.sql)'
          : e.message);
        return;
      }
      const s = d as AdventStats;
      if (!s?.ok) { setError('You are not authorised to see the advent calendar'); return; }
      setError(null);
      setData(s);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, userId, tick]);

  if (error && !data) {
    return (
      <Block icon={Gift} title="Advent calendar">
        <p style={{ fontFamily: OUTFIT, color: RED, fontSize: 13, margin: 0 }}>{error}</p>
      </Block>
    );
  }
  if (!data) {
    return (
      <Block icon={Gift} title="Advent calendar">
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={96} r={16} />)}
        </div>
      </Block>
    );
  }

  const today = data.dates.at(-1);
  const everyDayCap = (prize: string) => data.day_caps.find((c) => c.day === null && c.prize === prize)?.cap;
  const handOwed = data.winners.filter((w) => byHand(w.prize)).length;

  return (
    <Block
      icon={Gift}
      title="Advent calendar"
      kicker="1 to 24 December 2026. Door 1 is the starter card and opens on any day"
      hint="Doors opened counts every scratch card, door 1 included on any day. A drawn prize over its cap is a losing card."
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
          <Tile label="Doors opened" value={fmt(data.opens)} sub={today ? `${fmt(today.opens)} on ${today.date.slice(8)} Dec (UTC)` : undefined} />
          <Tile label="People" value={fmt(data.people)} sub={today ? `${fmt(today.people)} today` : undefined} />
          <Tile label="Prizes given" value={fmt(data.won)} sub={data.opens ? `${Math.round((data.won / data.opens) * 100)}% of doors` : undefined} />
          <Tile label="To send by hand" value={fmt(handOwed)} sub="Vouchers, gavels, free MUNs" />
        </div>

        <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))' }}>
          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 900, color: NEU.ink, margin: '0 0 10px' }}>
              <Trophy size={16} strokeWidth={1.5} aria-hidden /> Given out
            </h3>
            <div className="flex flex-col">
              {PRIZES.map((p) => {
                const n = data.given[p.key] ?? 0;
                const total = data.total_caps[p.key];
                const perDay = everyDayCap(p.key);
                const limits = [
                  perDay !== undefined ? `${perDay} a day` : null,
                  total !== undefined ? `${total} in all` : null,
                ].filter(Boolean).join(', ');
                return (
                  <div key={p.key} className="flex items-baseline gap-3" style={{ padding: '7px 0', borderBottom: RULE }}>
                    <div className="min-w-0 flex-1">
                      <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink, margin: 0, overflowWrap: 'anywhere' }}>{p.name}</p>
                      <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, margin: 0 }}>{limits || 'No cap'}</p>
                    </div>
                    <span style={{ fontFamily: OUTFIT, fontSize: 18, fontWeight: 900, color: NEU.ink, ...NUM }}>{fmt(n)}</span>
                    {total !== undefined && (
                      <span style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, ...NUM }}>of {fmt(total)}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 900, color: NEU.ink, margin: '0 0 10px' }}>
              <CalendarDays size={16} strokeWidth={1.5} aria-hidden /> Doors
            </h3>
            <RankList
              rows={data.doors.map((d) => ({
                key: String(d.day),
                label: `Door ${d.day}`,
                sub: d.won
                  ? `${fmt(d.won)} won: ${Object.entries(d.prizes).map(([k, n]) => `${n} × ${prizeName(k)}`).join(', ')}`
                  : 'nothing won',
                n: d.opens,
              }))}
              empty="No door opened yet"
            />
          </div>
        </div>

        <div className="min-w-0">
          <h3 style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 900, color: NEU.ink, margin: '0 0 10px' }}>
            Winners <span style={{ fontWeight: 600, color: NEU.inkSoft, ...NUM }}>{fmt(data.winners.length)}</span>
          </h3>
          {data.winners.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: 0 }}>Nobody has won yet</p>
          ) : (
            <div style={{ maxHeight: 420, overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: OUTFIT, fontSize: 12.5 }}>
                <thead>
                  <tr style={{ textAlign: 'start', color: NEU.inkSoft }}>
                    {['Person', 'Prize', 'Door', 'Opened'].map((h) => (
                      <th key={h} style={{ textAlign: 'start', fontWeight: 700, padding: '0 10px 6px 0', position: 'sticky', top: 0, backgroundColor: NEU.base }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.winners.map((w) => (
                    <tr key={`${w.user_id}-${w.day}`} style={{ borderTop: RULE }}>
                      <td style={{ padding: '7px 10px 7px 0', verticalAlign: 'top' }}>
                        <a href={`/cv/${w.user_id}`} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 800, color: NEU.ink, textDecoration: 'underline', overflowWrap: 'anywhere' }}>
                          {w.name || 'No name'}
                        </a>
                        <span style={{ display: 'block', color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{w.email}</span>
                      </td>
                      <td style={{ padding: '7px 10px 7px 0', verticalAlign: 'top', color: NEU.ink }}>
                        <span style={{ fontWeight: byHand(w.prize) ? 800 : 600 }}>{prizeName(w.prize)}</span>
                        {byHand(w.prize) && (
                          <span style={{ display: 'block', color: RED, fontSize: 11.5 }}>
                            Send by hand{w.prize === 'gavel' ? (w.gavel_name ? `, engrave "${w.gavel_name}"` : ', engraving name not given yet') : ''}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '7px 10px 7px 0', verticalAlign: 'top', color: NEU.ink, ...NUM }}>{w.day}</td>
                      <td style={{ padding: '7px 0', verticalAlign: 'top', color: NEU.inkSoft, whiteSpace: 'nowrap', ...NUM }}>{when(w.at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Block>
  );
}
