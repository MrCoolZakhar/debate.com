'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Gavelling staff → Games. How MUNillion (/munillion) is doing: today's game in
// detail (numbers, plays through the day, every question, scores, traffic),
// the change against the previous game, every past day as an accordion and the
// weeks. One RPC, admin_munillion_stats(p_number), gated in the database on
// is_platform_admin(); no argument means today's game. Raw errors are kept on
// purpose here (/admin). The pieces live in ./games.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { Gamepad2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT } from '@/components/neu';
import GameDetail from './games/GameDetail';
import PastDays from './games/PastDays';
import Weeks from './games/Weeks';
import AdventPanel from './games/AdventPanel';
import { DetailSkeleton, RED, Skeleton } from './games/kit';
import { gameDay, HOUR_MS, isLive, localTime, type GameStats, type LoadedGame } from './games/stats';

export default function GamesTab() {
  const { user, session, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [tick, setTick] = useState(0);
  const [loaded, setLoaded] = useState<LoadedGame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authLoading || !userId || !session) return;
    let alive = true;
    // The token is read here, at call time; the effect is keyed on the user id.
    const supabase = getAuthedClient(session.access_token);
    void Promise.resolve().then(() => { if (alive) setBusy(true); });
    void supabase.rpc('admin_munillion_stats').then(({ data, error: e }) => {
      if (!alive) return;
      setBusy(false);
      if (e) { setError(e.message); return; }
      const d = data as GameStats;
      if (!d?.ok) { setError('No game to show yet, or you are not authorised'); return; }
      setError(null);
      setLoaded({ data: d, at: Date.now() });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, userId, tick]);

  if (error && !loaded) return <p style={{ fontFamily: OUTFIT, color: RED, fontSize: 13 }}>{error}</p>;
  if (!loaded) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton h={30} w={320} />
        <DetailSkeleton />
      </div>
    );
  }

  const { data } = loaded;
  const live = isLive(data.game, loaded.at);
  const endsAt = Date.parse(data.game.starts_at) + 24 * HOUR_MS;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-x-4 gap-y-2 flex-wrap">
        <Gamepad2 size={24} strokeWidth={1.5} aria-hidden style={{ color: NEU.ink }} />
        <div className="min-w-0">
          <h1 style={{ fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.015em', margin: 0 }}>
            MUNillion #{data.game.number} <span style={{ fontWeight: 600, color: NEU.inkSoft }}>· {gameDay(data.game.date)}</span>
          </h1>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, margin: '1px 0 0' }}>
            {live
              ? `Live, day ends 06:00 UTC (${localTime(endsAt)} your time)`
              : 'This game has ended'}
          </p>
        </div>
        <div className="flex items-center gap-4 ms-auto flex-wrap">
          <a
            href="/admin/munillion"
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: NEU.ink, textDecoration: 'underline' }}
          >
            Review questions
          </a>
          <button
            type="button"
            onClick={() => setTick((n) => n + 1)}
            disabled={busy}
            className="focus:outline-none inline-flex items-center gap-1.5"
            style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, padding: '7px 14px', borderRadius: 999, border: 'none', cursor: busy ? 'default' : 'pointer', backgroundColor: 'rgba(27,56,40,0.08)', color: NEU.ink }}
          >
            <RefreshCw size={14} strokeWidth={1.5} className={busy ? 'animate-spin' : undefined} aria-hidden />
            Refresh
          </button>
        </div>
      </div>
      {error && <p style={{ fontFamily: OUTFIT, color: RED, fontSize: 13, margin: 0 }}>{error}</p>}

      <GameDetail data={data} now={loaded.at} />

      <AdventPanel tick={tick} />

      <PastDays key={`${data.game.number}-${loaded.at}`} games={data.games} seed={loaded} />
      <Weeks games={data.games} />
    </div>
  );
}
