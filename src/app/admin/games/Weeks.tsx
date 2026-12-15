'use client';

// Weeks: published games grouped by ISO week (Monday to Sunday). A bar chart of
// the average plays per day and a table with plays, finishes, accounts and the
// change on the week before. It grows by itself as games are added.

import { CalendarRange } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { NUM } from '../staffBits';
import { Block, DeltaLine, RULE } from './kit';
import { ColumnChart } from './charts';
import { fmtNum, fmtPct, pctChange, rate, type GameRow } from './stats';

interface Week {
  key: string;
  label: string;
  days: number;
  plays: number;
  finished: number;
  signed_in: number;
  new_players: number;
  new_accounts: number;
  perDay: number;
}

const DAY_MS = 86400_000;

/** Monday (UTC) of the week a YYYY-MM-DD date falls in. */
function mondayOf(date: string): number {
  const t = Date.parse(`${date}T00:00:00Z`);
  const dow = (new Date(t).getUTCDay() + 6) % 7;
  return t - dow * DAY_MS;
}

const short = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function groupWeeks(games: GameRow[]): Week[] {
  const map = new Map<number, Week>();
  for (const g of games) {
    if (!g.published || Number.isNaN(Date.parse(`${g.date}T00:00:00Z`))) continue;
    const m = mondayOf(g.date);
    const w = map.get(m) ?? {
      key: String(m),
      label: `${short(m)} to ${short(m + 6 * DAY_MS)}`,
      days: 0, plays: 0, finished: 0, signed_in: 0, new_players: 0, new_accounts: 0, perDay: 0,
    };
    w.days += 1;
    w.plays += g.plays;
    w.finished += g.finished;
    w.signed_in += g.signed_in;
    w.new_players += g.new_players ?? 0;
    w.new_accounts += g.new_accounts;
    map.set(m, w);
  }
  const out = [...map.entries()].sort((a, b) => b[0] - a[0]).map(([, w]) => ({ ...w, perDay: w.days > 0 ? w.plays / w.days : 0 }));
  return out;
}

const COLS = 'minmax(150px,1.4fr) repeat(6,minmax(78px,1fr))';

function Head({ children, end }: { children?: React.ReactNode; end?: boolean }) {
  return <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, textAlign: end ? 'end' : 'start' }}>{children}</span>;
}

export default function Weeks({ games }: { games: GameRow[] }) {
  const weeks = groupWeeks(games);
  // Oldest to newest for the chart.
  const columns = [...weeks].reverse().map((w) => ({
    key: w.key,
    label: w.label.split(' to ')[0],
    value: Math.round(w.perDay),
    tip: `${w.label}: ${fmtNum(w.perDay)} plays a day over ${w.days} ${w.days === 1 ? 'day' : 'days'}, ${fmtNum(w.plays)} in all`,
  }));

  return (
    <Block
      icon={CalendarRange}
      title="Weeks"
      kicker="Monday to Sunday, published games only"
      hint="A week with fewer than 7 games compares on plays per day, so a short week is not unfairly low. Conversion is new accounts over first-time players. The current week includes today's game so far."
      hintLabel="How weeks are compared"
    >
      {weeks.length === 0 ? (
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, margin: 0 }}>No published games yet.</p>
      ) : (
        <div className="flex flex-col gap-5">
          <ColumnChart
            columns={columns}
            idle="Average plays per day in each week. Hover or touch a column for the week."
            ariaLabel="Average plays per day, week by week"
          />
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 720 }}>
              <div className="grid items-end gap-3" style={{ gridTemplateColumns: COLS, padding: '0 6px 8px' }}>
                <Head>Week</Head>
                <Head end>Days played</Head>
                <Head end>Plays</Head>
                <Head end>Plays a day</Head>
                <Head end>Finish rate</Head>
                <Head end>New accounts</Head>
                <Head end>Conversion</Head>
              </div>
              {weeks.map((w, i) => {
                const before = weeks[i + 1] ?? null;
                return (
                  <div key={w.key} style={{ borderTop: RULE, padding: '11px 6px' }}>
                    <div className="grid items-center gap-3" style={{ gridTemplateColumns: COLS, fontFamily: OUTFIT, fontSize: 13.5, color: NEU.ink, ...NUM }}>
                      <span style={{ fontWeight: 800 }}>{w.label}</span>
                      <span style={{ textAlign: 'end' }}>{w.days}</span>
                      <span style={{ textAlign: 'end', fontWeight: 900 }}>{fmtNum(w.plays)}</span>
                      <span style={{ textAlign: 'end', fontWeight: 900 }}>{fmtNum(w.perDay)}</span>
                      <span style={{ textAlign: 'end' }}>{fmtPct(rate(w.finished, w.plays))}</span>
                      <span style={{ textAlign: 'end' }}>{fmtNum(w.new_accounts)}</span>
                      <span style={{ textAlign: 'end' }}>{fmtPct(rate(w.new_accounts, w.new_players))}</span>
                    </div>
                    {before && (
                      <div style={{ marginTop: 4 }}>
                        <DeltaLine delta={pctChange(w.perDay, before.perDay)} vs={`plays a day vs the week of ${before.label.split(' to ')[0]}`} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Block>
  );
}
