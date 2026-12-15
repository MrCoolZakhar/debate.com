'use client';

// Past days: every game so far as a compact row (plays, finish rate,
// conversion). A row opens to the same detail as today's game, loaded with
// admin_munillion_stats(p_number) the first time and kept for the visit.

import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NUM } from '../staffBits';
import GameDetail from './GameDetail';
import { Block, DetailSkeleton, RED, RULE } from './kit';
import { fmtNum, fmtPct, gameDay, rate, type GameRow, type GameStats, type LoadedGame } from './stats';

const COLS = 'minmax(170px,1.5fr) repeat(5,minmax(76px,1fr)) 28px';

function Head({ children, end }: { children?: React.ReactNode; end?: boolean }) {
  return <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, textAlign: end ? 'end' : 'start' }}>{children}</span>;
}

function Cell({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return <span style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: strong ? 900 : 600, color: NEU.ink, textAlign: 'end', ...NUM }}>{children}</span>;
}

export default function PastDays({ games, seed }: { games: GameRow[]; seed: LoadedGame }) {
  const [openNo, setOpenNo] = useState<number | null>(null);
  const [cache, setCache] = useState<Record<number, LoadedGame>>({ [seed.data.game.number]: seed });
  const [loading, setLoading] = useState<Record<number, boolean>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const load = useCallback(async (n: number) => {
    setLoading((s) => ({ ...s, [n]: true }));
    setErrors((s) => { const { [n]: _drop, ...rest } = s; void _drop; return rest; });
    try {
      // The token is read fresh here, at call time.
      const client = await getFreshAuthedClient();
      if (!client) throw new Error('Not signed in');
      const { data, error } = await client.rpc('admin_munillion_stats', { p_number: n });
      if (error) throw new Error(error.message);
      const d = data as GameStats;
      if (!d?.ok) throw new Error('No game found');
      if (alive.current) setCache((c) => ({ ...c, [n]: { data: d, at: Date.now() } }));
    } catch (e) {
      if (alive.current) setErrors((s) => ({ ...s, [n]: e instanceof Error ? e.message : 'Could not load this game' }));
    } finally {
      if (alive.current) setLoading((s) => ({ ...s, [n]: false }));
    }
  }, []);

  const toggle = (n: number) => {
    if (openNo === n) { setOpenNo(null); return; }
    setOpenNo(n);
    if (!cache[n] && !loading[n]) void load(n);
  };

  return (
    <Block icon={CalendarDays} title="Past Days" kicker="Every game so far, newest first. Open a day for its full detail.">
      {games.length === 0 ? (
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, margin: 0 }}>No games yet.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 700 }}>
            <div className="grid items-end gap-3" style={{ gridTemplateColumns: COLS, padding: '0 10px 8px' }}>
              <Head>Game</Head>
              <Head end>Plays</Head>
              <Head end>Finish rate</Head>
              <Head end>Signed in</Head>
              <Head end>New accounts</Head>
              <Head end>Conversion</Head>
              <span />
            </div>
            {games.map((g) => {
              const isOpen = openNo === g.number;
              const loaded = cache[g.number];
              return (
                <div key={g.number} style={{ borderTop: RULE }}>
                  <button
                    type="button"
                    onClick={() => toggle(g.number)}
                    aria-expanded={isOpen}
                    className="grid items-center gap-3 w-full focus:outline-none"
                    style={{ gridTemplateColumns: COLS, padding: '12px 10px', background: isOpen ? NEU.wash : 'transparent', border: 'none', cursor: 'pointer', textAlign: 'start', borderRadius: 12 }}
                  >
                    <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink }}>
                      MUNillion #{g.number}
                      <span style={{ fontWeight: 500, color: NEU.inkSoft }}> · {gameDay(g.date)}{g.published ? '' : ' (not published)'}</span>
                    </span>
                    <Cell strong>{fmtNum(g.plays)}</Cell>
                    <Cell>{fmtPct(rate(g.finished, g.plays))}</Cell>
                    <Cell>{fmtNum(g.signed_in)}</Cell>
                    <Cell>{fmtNum(g.new_accounts)}</Cell>
                    <Cell>{fmtPct(rate(g.new_accounts, g.new_players))}</Cell>
                    <ChevronDown size={18} strokeWidth={1.5} aria-hidden style={{ color: NEU.ink, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 200ms', justifySelf: 'end' }} />
                  </button>
                  {isOpen && (
                    <div style={{ padding: 14, margin: '4px 0 14px', backgroundColor: NEU.well, borderRadius: 18 }}>
                      {errors[g.number] ? (
                        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: RED, margin: '4px 10px' }}>
                          {errors[g.number]}{' '}
                          <button type="button" onClick={() => void load(g.number)} className="focus:outline-none" style={{ fontWeight: 800, textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer', color: NEU.ink, fontFamily: OUTFIT, fontSize: 13 }}>Try again</button>
                        </p>
                      ) : loaded ? (
                        <GameDetail data={loaded.data} now={loaded.at} />
                      ) : (
                        <DetailSkeleton />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Block>
  );
}
