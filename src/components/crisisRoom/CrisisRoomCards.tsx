'use client';

// What comes up by itself in a crisis cabinet's live room, and NEVER while a delegate is speaking (`hold`; Peter, 22 Dec 2026):
//   - a new cabinet directive: the backroom's pop-up, 2 seconds after the clock stops, Moderator only (RoomDirectivePopup);
//   - crisis updates and press releases (session_broadcasts with source 'crisis' or 'press'): small cards at the bottom end corner,
//     dismissed per device through the same seen-broadcast storage the top cards use. z 45: under every dialog, over the floor.
// Also mounts the full-screen reader (CrisisDirectiveStage) that the pop-up and the Documents tab open. Loaded only in a crisis room.

import { useCallback, useMemo, useState } from 'react';
import { Megaphone, Newspaper, X } from 'lucide-react';
import { GLASS, glassFallbackCss, glassSurface } from '@/components/notifications/glass';
import { loadSeenBroadcasts, markBroadcastSeen } from '@/lib/broadcastHistory';
import { serverNow } from '@/lib/serverClock';
import type { SessionBroadcast } from '@/lib/committeeService';
import type { Delegate } from '@/lib/types';
import type { CrisisRoom } from './useCrisisRoom';
import CrisisDirectiveStage from './CrisisDirectiveStage';
import RoomDirectivePopup from './RoomDirectivePopup';
import { BRAND_FONT, CARD_RECENT_MS, FOREST, type CrisisRoomRole } from './crisisRoomKit';

const MAX_VISIBLE = 3;
const CARD_CLASS = 'cr-card';

export default function CrisisRoomCards({ room, code, history, role, hold, delegates, onSeen }: {
  room: CrisisRoom;
  code: string;
  /** Every broadcast this room received (useBroadcastHistory). */
  history: SessionBroadcast[];
  role: CrisisRoomRole;
  /** A delegate is speaking (or it is roll call or a break): nothing comes up. Press-driven, never per second. */
  hold: boolean;
  delegates: Delegate[];
  /** A card was dismissed: the page counts its message read in the chat. */
  onSeen?: (broadcastId: string) => void;
}) {
  const [seenTick, setSeenTick] = useState(0);
  const news = useMemo(() => {
    const seen = loadSeenBroadcasts(code);
    const now = serverNow();
    return history
      .filter((b) => (b.source === 'crisis' || b.source === 'press') && !seen.has(b.id) && now - new Date(b.createdAt).getTime() < CARD_RECENT_MS)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, MAX_VISIBLE);
    // seenTick: a dismissal is written to storage, not to React state. hold: one that grew old behind a speech is dropped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, code, seenTick, hold]);

  const dismiss = useCallback((id: string) => {
    markBroadcastSeen(code, id);
    onSeen?.(id);
    setSeenTick((n) => n + 1);
  }, [code, onSeen]);

  return (<>
    {!hold && news.length > 0 && (
      <div
        aria-live="polite"
        style={{
          position: 'fixed', insetInlineEnd: 26, bottom: 'calc(var(--floor-bar-h, 0px) + 18px)', zIndex: 45,
          width: 'min(360px, calc(100% - 32px))', display: 'flex', flexDirection: 'column', gap: 8, pointerEvents: 'none', ...BRAND_FONT,
        }}
      >
        <style>{glassFallbackCss(`.${CARD_CLASS}`)}</style>
        {news.map((b) => <UpdateCard key={b.id} b={b} onDismiss={() => dismiss(b.id)} />)}
      </div>
    )}
    {role === 'moderator' && <RoomDirectivePopup room={room} hold={hold} />}
    <CrisisDirectiveStage room={room} code={code} role={role} delegates={delegates} />
  </>);
}

function UpdateCard({ b, onDismiss }: { b: SessionBroadcast; onDismiss: () => void }) {
  const press = b.source === 'press';
  const Icon = press ? Newspaper : Megaphone;
  const label = `${press ? 'Press release' : 'Crisis update'}${b.authorLabel ? `, ${b.authorLabel}` : ''}`;
  return (
    <div className={CARD_CLASS} style={{ ...glassSurface, padding: 14, pointerEvents: 'auto', color: GLASS.ink }}>
      <div className="flex items-start gap-2.5">
        <Icon size={20} strokeWidth={1.5} aria-hidden className="shrink-0 mt-0.5" style={{ color: FOREST }} />
        <div className="min-w-0 flex-1">
          <div className="font-bold [overflow-wrap:anywhere]" style={{ fontSize: 12, color: FOREST }}>{label}</div>
          <p className="mt-0.5 line-clamp-4 [overflow-wrap:anywhere]" style={{ fontSize: 14, lineHeight: 1.35 }}>{b.message}</p>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss"
          className="shrink-0 -m-1 p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ color: GLASS.inkSoft }}>
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </div>
  );
}
