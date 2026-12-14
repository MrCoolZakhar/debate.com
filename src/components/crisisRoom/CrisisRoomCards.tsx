'use client';

// Crisis cards for the chair's live room, from the BOTTOM of the screen (owner, 14 Dec 2026):
//   - a cabinet directive that waits for the chair (sticky until decided), with the Moderator's actions by crisis mode:
//       'decide' = Introduce, Approve, Reject;  'vote' = Introduce, Start the vote;
//   - crisis updates and press releases (session_broadcasts with source 'crisis' or 'press'), dismissed per device through
//     the same seen-broadcast storage the top cards use.
// At most 3 cards show; "+N more" opens the Documents tab. z 45: under every dialog (50+), over the floor.
// A Commenter sees the cards and a press on an action raises the "only the Moderator" notice; a view-only device sees no actions.
// Also mounts the full-screen reader (CrisisDirectiveStage) so a card, and the Documents tab, open the same one.
// UI only: the single write is room.review (reviewRoomDirective), never anything in the session.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Megaphone, Newspaper, Presentation, ScrollText, Vote, X } from 'lucide-react';
import { GLASS, glassFallbackCss, glassSurface } from '@/components/notifications/glass';
import { loadSeenBroadcasts, markBroadcastSeen } from '@/lib/broadcastHistory';
import { serverNow } from '@/lib/serverClock';
import type { SessionBroadcast } from '@/lib/committeeService';
import type { Delegate } from '@/lib/types';
import type { CrisisRoom } from './useCrisisRoom';
import CrisisDirectiveStage from './CrisisDirectiveStage';
import {
  BRAND_FONT, CARD_RECENT_MS, FOREST, GOLD, RED, RejectNote, VisibilityMark, authorLine, directiveNumber, type CrisisRoomRole,
} from './crisisRoomKit';

const MAX_VISIBLE = 3;
const CARD_CLASS = 'cr-card';

type Item =
  | { kind: 'directive'; id: string }
  | { kind: 'update'; b: SessionBroadcast };

export default function CrisisRoomCards({ room, code, history, role, onCommenterAttempt, delegates, onOpenDocuments, onSeen }: {
  room: CrisisRoom;
  code: string;
  /** Every broadcast this room received (useBroadcastHistory). */
  history: SessionBroadcast[];
  role: CrisisRoomRole;
  onCommenterAttempt: () => void;
  delegates: Delegate[];
  /** Opens the Documents tab; undefined while it cannot open (roll call, ended). */
  onOpenDocuments?: () => void;
  /** A card was dismissed: the page counts its message read in the chat. */
  onSeen?: (broadcastId: string) => void;
}) {
  const [seenTick, setSeenTick] = useState(0);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const data = room.data;

  const items = useMemo<Item[]>(() => {
    if (!data) return [];
    const out: Item[] = data.directives
      .filter((d) => d.status === 'awaiting_chair')
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((d) => ({ kind: 'directive' as const, id: d.id }));
    const seen = loadSeenBroadcasts(code);
    const now = serverNow();
    const news = history
      .filter((b) => (b.source === 'crisis' || b.source === 'press') && !seen.has(b.id) && now - new Date(b.createdAt).getTime() < CARD_RECENT_MS)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    for (const b of news) out.push({ kind: 'update', b });
    return out;
    // seenTick: a dismissal is written to storage, not to React state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, history, code, seenTick]);

  const dismissUpdate = useCallback((id: string) => {
    markBroadcastSeen(code, id);
    onSeen?.(id);
    setSeenTick((n) => n + 1);
  }, [code, onSeen]);

  // A decided or withdrawn directive takes its open reject step with it.
  useEffect(() => {
    if (rejectingId && !items.some((i) => i.kind === 'directive' && i.id === rejectingId)) setRejectingId(null);
  }, [items, rejectingId]);

  const attempt = (run: () => void) => { if (role === 'commenter') onCommenterAttempt(); else if (role === 'moderator') run(); };

  const visible = items.slice(0, MAX_VISIBLE);
  const more = items.length - visible.length;

  return (<>
    {visible.length > 0 && (
      <div
        aria-live="polite"
        style={{
          position: 'fixed', left: '50%', transform: 'translateX(-50%)',
          bottom: 'calc(var(--floor-bar-h, 0px) + 18px)', zIndex: 45,
          width: 'min(460px, calc(100% - 32px))', display: 'flex', flexDirection: 'column', gap: 8,
          pointerEvents: 'none', ...BRAND_FONT,
        }}
      >
        <style>{glassFallbackCss(`.${CARD_CLASS}`)}</style>
        {more > 0 && (
          <div className="flex justify-center" style={{ pointerEvents: 'auto' }}>
            <button type="button" onClick={onOpenDocuments} disabled={!onOpenDocuments}
              className="px-3 py-1.5 rounded-full text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]"
              style={{ ...glassSurface, borderRadius: 999, color: FOREST }}>
              +{more} more in Documents
            </button>
          </div>
        )}
        {/* Newest last, so the first (oldest waiting) directive sits lowest, closest to the floor bar. */}
        {[...visible].reverse().map((it) => it.kind === 'directive' ? (
          <DirectiveCard key={`d-${it.id}`} room={room} id={it.id} role={role}
            rejecting={rejectingId === it.id}
            onReject={() => attempt(() => setRejectingId(it.id))}
            onCancelReject={() => setRejectingId(null)}
            onConfirmReject={(note) => { setRejectingId(null); void room.review(it.id, false, note); }}
            onApprove={() => attempt(() => { void room.review(it.id, true); })}
            onIntroduce={() => attempt(() => room.openStage(it.id))}
            onStartVote={() => attempt(() => room.openStage(it.id, true))} />
        ) : (
          <UpdateCard key={`u-${it.b.id}`} b={it.b} onDismiss={() => dismissUpdate(it.b.id)} />
        ))}
      </div>
    )}
    <CrisisDirectiveStage room={room} code={code} role={role} delegates={delegates} />
  </>);
}

function CardShell({ children }: { children: ReactNode }) {
  return (
    <div className={CARD_CLASS} style={{ ...glassSurface, padding: 14, pointerEvents: 'auto', color: GLASS.ink }}>
      {children}
    </div>
  );
}

function DirectiveCard({ room, id, role, rejecting, onReject, onCancelReject, onConfirmReject, onApprove, onIntroduce, onStartVote }: {
  room: CrisisRoom; id: string; role: CrisisRoomRole; rejecting: boolean;
  onReject: () => void; onCancelReject: () => void; onConfirmReject: (note: string) => void;
  onApprove: () => void; onIntroduce: () => void; onStartVote: () => void;
}) {
  const d = room.data?.directives.find((x) => x.id === id);
  const mode = room.data?.mode ?? 'decide';
  if (!d) return null;
  const btn = 'px-3 py-1.5 rounded-xl text-[13px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]';
  return (
    <CardShell>
      <div className="flex items-start gap-2.5">
        <ScrollText size={20} strokeWidth={1.5} aria-hidden className="shrink-0 mt-0.5" style={{ color: FOREST }} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ fontSize: 12, color: GLASS.inkFaint }}>
            <span className="font-bold" style={{ color: FOREST }}>Directive {directiveNumber(d)} is waiting for you</span>
            <VisibilityMark visibility={d.visibility} size={12} />
          </div>
          <div className="font-bold [overflow-wrap:anywhere]" style={{ fontSize: 15, lineHeight: 1.25 }}>{d.title}</div>
          <div className="[overflow-wrap:anywhere]" style={{ fontSize: 12, color: GLASS.inkSoft }}>{authorLine(d)}</div>
          <p className="mt-1 line-clamp-2 [overflow-wrap:anywhere]" style={{ fontSize: 13, color: GLASS.inkSoft, lineHeight: 1.35 }}>{d.body}</p>
        </div>
      </div>
      {role !== 'viewer' && (rejecting ? (
        <div className="mt-2.5"><RejectNote onCancel={onCancelReject} onConfirm={onConfirmReject} /></div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onIntroduce} className={`${btn} inline-flex items-center gap-1.5`} style={{ color: FOREST, background: 'rgba(27,56,40,0.09)' }}>
            <Presentation size={15} strokeWidth={1.5} aria-hidden /> Introduce
          </button>
          {mode === 'vote' ? (
            <button type="button" onClick={onStartVote} className={`${btn} inline-flex items-center gap-1.5`} style={{ background: FOREST, color: GOLD }}>
              <Vote size={15} strokeWidth={1.5} aria-hidden /> Start the vote
            </button>
          ) : (<>
            <button type="button" onClick={onReject} className={btn} style={{ color: RED, background: 'rgba(139,32,32,0.09)' }}>Reject</button>
            <button type="button" onClick={onApprove} className={btn} style={{ background: FOREST, color: GOLD }}>Approve</button>
          </>)}
        </div>
      ))}
    </CardShell>
  );
}

function UpdateCard({ b, onDismiss }: { b: SessionBroadcast; onDismiss: () => void }) {
  const press = b.source === 'press';
  const Icon = press ? Newspaper : Megaphone;
  const label = press ? `Press release${b.authorLabel ? `, ${b.authorLabel}` : ''}` : `Crisis update${b.authorLabel ? `, ${b.authorLabel}` : ''}`;
  return (
    <CardShell>
      <div className="flex items-start gap-2.5">
        <Icon size={20} strokeWidth={1.5} aria-hidden className="shrink-0 mt-0.5" style={{ color: FOREST }} />
        <div className="min-w-0 flex-1">
          <div className="font-bold [overflow-wrap:anywhere]" style={{ fontSize: 12, color: FOREST }}>{label}</div>
          <p className="mt-0.5 line-clamp-3 [overflow-wrap:anywhere]" style={{ fontSize: 14, lineHeight: 1.35 }}>{b.message}</p>
        </div>
        <button type="button" onClick={onDismiss} aria-label="Dismiss"
          className="shrink-0 -m-1 p-1 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ color: GLASS.inkSoft }}>
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </CardShell>
  );
}
