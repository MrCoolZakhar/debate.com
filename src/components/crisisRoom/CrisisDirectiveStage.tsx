'use client';

// The full-screen reader for one cabinet directive, for projecting it to the room (z 55: over the Documents dialog at 50,
// under the gavel menus at 60). Big number and title, who wrote it, its themes, the full text, Public or Private.
// Footer for the Moderator on a directive that waits for the chair:
//   'decide' mode: Approve or Reject (Reject asks for an optional note in place, never a second modal);
//   'vote' mode:   Start the vote, which swaps the footer for CrisisDirectiveVote (one delegation at a time).
// Everyone else reads only. Escape or Close leaves it; a half-finished vote is kept in localStorage.

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import Portal from '@/components/Portal';
import { DirectiveBody } from '@/app/crisis/components/directives/attachedImage';
import type { Delegate } from '@/lib/types';
import type { CrisisRoom } from './useCrisisRoom';
import CrisisDirectiveVote, { hasStoredCrisisVote } from './CrisisDirectiveVote';
import { BRAND_FONT, FOREST, GOLD, INK, RED, VisibilityMark, RejectNote, authorLine, directiveNumber, directiveStatusWords, type CrisisRoomRole } from './crisisRoomKit';

export default function CrisisDirectiveStage({ room, code, role, delegates }: {
  room: CrisisRoom;
  code: string;
  role: CrisisRoomRole;
  delegates: Delegate[];
}) {
  const open = room.stage;
  if (!open || !room.data) return null;
  const directive = room.data.directives.find((d) => d.id === open.id);
  if (!directive) return null;
  return <StageBody key={directive.id} room={room} code={code} role={role} delegates={delegates} directiveId={directive.id} startVote={open.vote} />;
}

function StageBody({ room, code, role, delegates, directiveId, startVote }: {
  room: CrisisRoom; code: string; role: CrisisRoomRole; delegates: Delegate[]; directiveId: string; startVote: boolean;
}) {
  const data = room.data!;
  const d = data.directives.find((x) => x.id === directiveId)!;
  const waiting = d.status === 'awaiting_chair';
  const canDecide = role === 'moderator' && waiting;
  const [voting, setVoting] = useState(() => canDecide && data.mode === 'vote' && (startVote || hasStoredCrisisVote(code, directiveId)));
  const [rejecting, setRejecting] = useState(false);
  const { closeStage } = room;

  // Escape leaves (and keeps the Documents dialog underneath from also closing: it ignores a prevented key).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) return;
      e.preventDefault();
      closeStage();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [closeStage]);

  // The directive left the waiting list (decided on another device): the footer goes by itself.
  const decide = (approve: boolean, note?: string) => { closeStage(); void room.review(directiveId, approve, note); };

  const recordVote = async (approve: boolean, note: string): Promise<boolean> => {
    const ok = await room.review(directiveId, approve, note);
    if (ok) closeStage();
    return ok;
  };

  const themes = (d.themes ?? []).filter(Boolean);
  const btn = 'px-6 py-3 rounded-2xl font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]';

  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label={`Directive ${directiveNumber(d)}`}
        className="fixed inset-0 z-[55] flex flex-col" style={{ background: '#F6F1E9', color: INK, ...BRAND_FONT }}>
        <div className="flex items-start justify-between gap-6 px-[clamp(24px,5vw,80px)] pt-[clamp(20px,3vw,40px)] shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1" style={{ fontSize: 16, color: 'rgba(28,20,16,0.72)' }}>
              <span className="font-bold" style={{ color: FOREST }}>Directive {directiveNumber(d)}</span>
              <span>{data.cabinet_name}</span>
              <VisibilityMark visibility={d.visibility} size={16} />
              {!waiting && <span>{directiveStatusWords(d.status)}</span>}
            </div>
            <h2 className="font-black mt-2 [overflow-wrap:anywhere]" style={{ fontSize: 'clamp(30px, 4.6vw, 72px)', lineHeight: 1.05 }}>{d.title}</h2>
            <p className="mt-3 [overflow-wrap:anywhere]" style={{ fontSize: 'clamp(16px, 1.6vw, 24px)', color: 'rgba(28,20,16,0.78)' }}>
              {authorLine(d)}
              {themes.length > 0 && <span> · {themes.join(', ')}</span>}
            </p>
          </div>
          <button type="button" onClick={closeStage} aria-label="Close"
            className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]"
            style={{ fontSize: 16, color: FOREST, background: 'rgba(27,56,40,0.09)' }}>
            <X size={18} strokeWidth={1.5} aria-hidden /> Close
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-[clamp(24px,5vw,80px)] py-[clamp(16px,2.4vw,32px)]">
          <DirectiveBody body={d.body} thumb={520} style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 'clamp(20px, 2.3vw, 36px)', lineHeight: 1.45 }} />
        </div>

        <div className="shrink-0 px-[clamp(24px,5vw,80px)] py-[clamp(14px,2vw,26px)]" style={{ borderTop: '1px solid rgba(27,56,40,0.14)', background: '#FFFFFF' }}>
          {canDecide && voting ? (
            <CrisisDirectiveVote code={code} directiveId={directiveId} delegates={delegates} onRecord={recordVote} />
          ) : canDecide && rejecting ? (
            <RejectNote large onCancel={() => setRejecting(false)} onConfirm={(note) => decide(false, note)} />
          ) : canDecide ? (
            <div className="flex flex-wrap items-center justify-end gap-3">
              {data.mode === 'vote' ? (
                <button type="button" onClick={() => setVoting(true)} className={btn} style={{ fontSize: 20, background: FOREST, color: GOLD }}>Start the vote</button>
              ) : (<>
                <button type="button" onClick={() => setRejecting(true)} className={btn} style={{ fontSize: 20, color: RED, background: 'rgba(139,32,32,0.10)' }}>Reject</button>
                <button type="button" onClick={() => decide(true)} className={btn} style={{ fontSize: 20, background: FOREST, color: GOLD }}>Approve</button>
              </>)}
            </div>
          ) : (
            <p style={{ fontSize: 16, color: 'rgba(28,20,16,0.72)' }}>
              {waiting ? 'This directive is waiting for the chair to decide.' : directiveStatusWords(d.status)}
            </p>
          )}
        </div>
      </div>
    </Portal>
  );
}
