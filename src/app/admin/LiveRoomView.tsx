'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Gavelling staff → Live committees → one room (owner, 21 Oct 2026: "clicking a
// room opens the same live status the organiser gets").
//
// Not a rebuild: this is the organiser's own recap (manage/[slug]/live
// RecapModal: the floor, stat tiles, Documents, Scoreboard, History,
// Attendance, Awards) fed a LiveCommittee built for this one room by
// ./liveRoomLoader. Read only: "Join as secretariat" is hidden, and Awards is
// hidden on a standalone room (awards are a conference feature).
//
// ONE pop-up at a time. Broadcast and "Open this scoreboard on its own" REPLACE
// the recap (the organiser page's hand-off), and closing them brings the recap
// back, so a pop-up never opens on top of another.
//
// Broadcast (owner, 30 Oct 2026): any room, standalone or conference, signed
// "Gavelling Admins" (session_broadcasts.source = 'admin', allowed only for
// is_platform_admin() by the "Platform admins send broadcasts" policy,
// migration admin_broadcasts_any_room).
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import Loader from '@/components/Loader';
import { NEU, OUTFIT } from '@/components/neu';
import { getAwardsConfig } from '@/lib/awards';
import { RecapModal, ModalShell } from '@/app/manage/[slug]/live/LiveModals';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { FloorDetail, activeCaucus, cardVariant } from '@/app/manage/[slug]/live/PhaseVariants';
import { BroadcastComposer, broadcastTargets } from '@/app/manage/[slug]/live/BroadcastComposer';
import { CommitteeScoreboardModal } from '@/app/manage/[slug]/live/CommitteeScoreboardModal';
import { SOFT } from '@/app/manage/[slug]/live/tokens';
import { loadAdminRoom, type AdminRoom } from './liveRoomLoader';

/** On since 30 Oct 2026: the platform-admin INSERT policy is live. */
export const ADMIN_STANDALONE_BROADCAST_DB = true;

const REFRESH_MS = 15_000;
/** Chat, documents and feedback are re-read about once a minute; the floor every REFRESH_MS. */
const HEAVY_REUSE_MS = 55_000;

type Mode = 'recap' | 'broadcast' | 'scoreboard';

export default function LiveRoomView({ sessionId, conferenceId, nowPlaying, onClose }: {
  sessionId: string;
  conferenceId: string | null;
  /** The board's own NOW PLAYING panel for this room (speaker, clocks, up next), drawn at the top of the Overview
   *  tab in every phase where the organiser's FloorDetail draws nothing of its own (one clock per phase). */
  nowPlaying: React.ReactNode;
  onClose: () => void;
}) {
  const { session: authSession } = useAuth();
  const [room, setRoom] = useState<AdminRoom | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>('recap');
  const inFlight = useRef(false);
  const heavy = useRef<{ sessionId: string; at: number; rows: NonNullable<AdminRoom['heavy']> } | null>(null);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    inFlight.current = true;
    try {
      const kept = heavy.current;
      const reuse = kept && kept.sessionId === sessionId && Date.now() - kept.at < HEAVY_REUSE_MS ? kept.rows : null;
      const next = await loadAdminRoom(sessionId, conferenceId, reuse);
      if (!reuse) heavy.current = next.heavy ? { sessionId, at: Date.now(), rows: next.heavy } : null;
      setRoom(next);
      setFailed(false);
    } catch {
      // Keep the last good snapshot; only a first load reports.
      setFailed(true);
    } finally {
      inFlight.current = false;
    }
  }, [sessionId, conferenceId]);

  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); }, REFRESH_MS);
    const onVis = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  if (!room) {
    return (
      <ModalShell onClose={onClose} label="Live room">
        <div className="flex flex-col items-center gap-3 py-10" style={{ fontFamily: OUTFIT }}>
          {failed ? (
            <>
              <p className="font-black" style={{ color: NEU.ink, fontSize: 15 }}>Could not load this room</p>
              <p style={{ color: SOFT, fontSize: 13 }}>Try again in a moment.</p>
            </>
          ) : (
            <>
              <Loader size={26} />
              <p style={{ color: SOFT, fontSize: 12.5 }}>Reading the room…</p>
            </>
          )}
        </div>
      </ModalShell>
    );
  }

  const { data, conference } = room;
  const standalone = !conferenceId;

  // ONE clock per phase (owner, 29 Nov 2026: an unmoderated caucus showed two timers). The organiser's FloorDetail
  // draws the unmoderated countdown and the vote; the board's own panel draws everything else (the speaker, the
  // moderated caucus with its speaker and queue, the GSL, roll call, a break). Never both.
  const live = !!data.session && !data.session.endedAt;
  const variant = live ? cardVariant(data) : null;
  const caucus = live ? activeCaucus(data.session) : null;
  const organiserFloor = (variant === 'unmoderated' && !!caucus) || variant === 'voting';
  const targets = broadcastTargets([data]);
  const canAddress = targets.length > 0;
  const broadcastReady = canAddress && (!standalone || ADMIN_STANDALONE_BROADCAST_DB) && (standalone || !!conference);

  if (mode === 'broadcast' && broadcastReady) {
    return (
      <BroadcastComposer
        conferenceId={standalone ? null : conference!.id}
        conferenceLabel={standalone ? 'Standalone session' : conference!.label}
        createdBy={authSession?.user?.id ?? null}
        source="admin"
        targets={targets}
        onClose={() => setMode('recap')}
        onSent={() => setMode('recap')}
      />
    );
  }

  if (mode === 'scoreboard') {
    return <CommitteeScoreboardModal data={data} onClose={() => setMode('recap')} />;
  }

  return (
    <RecapModal
      data={data}
      conferenceSlug={conference?.slug ?? ''}
      awardsConfig={getAwardsConfig(conference?.awardsConfig ?? null)}
      awardsPublishedAt={conference?.awardsPublishedAt ?? null}
      conferenceEndDate={conference?.endDate ?? null}
      showAwards={!standalone && !!conference}
      showJoin={false}
      onClose={onClose}
      floorDetail={(
        <>
          {conference?.slug && (
            <div className="flex flex-wrap items-center gap-2 mb-4" style={{ fontFamily: OUTFIT }}>
              <Link
                href={`/manage/${conference.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
                style={{ padding: '8px 14px', borderRadius: 12, background: NEU.forest, color: '#FFFFFF', fontSize: 12.5, fontWeight: 700, textDecoration: 'none' }}
              >
                Open {conference.label} <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden />
              </Link>
              <Link
                href={`/conferences/${conference.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
                style={{ padding: '8px 14px', borderRadius: 12, background: '#FFFFFF', color: NEU.forest, fontSize: 12.5, fontWeight: 700, textDecoration: 'none', boxShadow: '0 1px 2px rgba(27,56,40,0.12), 0 4px 10px -4px rgba(27,56,40,0.18)' }}
              >
                Public page <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden />
              </Link>
            </div>
          )}
          {organiserFloor ? <FloorDetail data={data} /> : <div className="mb-5">{nowPlaying}</div>}
        </>
      )}
      onOpenScoreboard={() => setMode('scoreboard')}
      onBroadcast={broadcastReady ? () => setMode('broadcast') : null}
      broadcastBlockedTitle={canAddress && !broadcastReady ? 'Waiting for the database change' : null}
    />
  );
}
