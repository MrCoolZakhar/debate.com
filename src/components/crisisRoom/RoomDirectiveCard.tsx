'use client';

// One cabinet directive in the chair's live room, drawn like the backroom's (cabinetStamp.tsx, design B): the cabinet's colour round the
// card, its seal and the CABINET stamp on the top border, the title large, the text, then the decision (Peter, 22 Dec 2026).
// Used twice: by the pop-up (RoomDirectivePopup) and inside Documents > Directives (CrisisDocumentsTabs), so both look and work the same.
// Request changes and Reject ask for an optional note IN the card, never a second pop-up. Loaded only in a crisis room (next/dynamic).

import { useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, Check, Gavel, PencilLine, Presentation, Vote, XCircle } from 'lucide-react';
import { Avatar, Btn, CK, ThemeTag, fieldStyle } from '@/app/crisis/crisisKit';
import { CabinetCrest, CabinetName, SEAL_POP, cabinetRing, cabinetWash, crestIndent } from '@/app/crisis/components/directives/cabinetStamp';
import { DirectiveBody } from '@/app/crisis/components/directives/attachedImage';
import { timeAgo } from '@/lib/crisis/format';
import type { RoomDirective } from '@/lib/crisis/roomDirectives';
import type { CrisisRoom } from './useCrisisRoom';
import { StatusMark, VisibilityMark, authorLine, directiveNumber, type CrisisRoomRole } from './crisisRoomKit';

const ASK = {
  changes: { heading: 'What Should Change?', line: 'It goes back to the author with your note.', label: 'Send back', placeholder: 'Say what to change' },
  reject: { heading: 'Reject This Directive?', line: 'This is final. It never reaches the backroom.', label: 'Reject directive', placeholder: 'Say why' },
} as const;

export default function RoomDirectiveCard({ room, d, role, topBar, onDone, onCommenterAttempt, flat = false }: {
  room: CrisisRoom;
  d: RoomDirective;
  role: CrisisRoomRole;
  /** The navigation and the close button, top right. */
  topBar?: ReactNode;
  /** A decision was pressed. */
  onDone: () => void;
  onCommenterAttempt?: () => void;
  /** Inside the Documents dialog: no deep shadow behind the card. */
  flat?: boolean;
}) {
  const [mode, setMode] = useState<'view' | keyof typeof ASK>('view');
  const [note, setNote] = useState('');
  const data = room.data;
  if (!data) return null;
  const cabinet = { name: data.cabinet_name, color: data.cabinet_color || CK.red, logo_url: data.cabinet_logo ?? null };
  const cabinetOne = d.kind === 'committee';
  const waiting = d.status === 'awaiting_chair';
  const canDecide = waiting && cabinetOne && role !== 'viewer';
  const press = (run: () => void) => () => { if (role === 'moderator') run(); else onCommenterAttempt?.(); };
  const back = () => { setMode('view'); setNote(''); };
  const ask = mode === 'view' ? null : ASK[mode];

  const confirm = () => {
    void (mode === 'changes' ? room.requestChanges(d.id, note) : room.review(d.id, false, note));
    onDone();
  };
  // Escape in the note step goes back to the directive first.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape' && mode !== 'view') { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); back(); }
  };

  const reply = (d.reply ?? '').trim();
  const replyLabel = d.status === 'answered' ? 'Backroom reply' : 'Your note';

  return (
    <div onKeyDown={onKeyDown} style={{ fontFamily: CK.font, color: CK.ink }}>
      <div style={{
        position: 'relative', minWidth: 0, background: cabinetWash(cabinet.color), borderRadius: 22, padding: '26px 20px 18px', margin: `${SEAL_POP / 2 + 6}px 0 4px`,
        boxShadow: cabinetRing(cabinet.color, 3, flat ? CK.shadow : `${CK.shadow}, 0 24px 60px rgba(58,14,15,0.4)`),
      }}>
        <CabinetCrest cabinet={cabinet} sealSize={SEAL_POP} left={20} stamp={cabinetOne ? 'pop' : false} />
        <div className="flex items-start justify-between" style={{ gap: 8 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <CabinetName cabinet={cabinet} size={14.5} indent={crestIndent(SEAL_POP)} />
            <span className="inline-flex flex-wrap items-center" style={{ gap: '2px 12px', marginTop: 6, fontSize: 12.5, fontWeight: 800 }}>
              {waiting
                ? <span className="inline-flex items-center" style={{ gap: 5, color: CK.red }}><Gavel size={15} strokeWidth={1.5} aria-hidden />Needs your decision</span>
                : <StatusMark d={d} size={15} />}
            </span>
          </div>
          {topBar && <div style={{ flex: 'none' }}>{topBar}</div>}
        </div>

        {!ask ? (<>
          <h3 style={{ margin: '14px 0 0', fontSize: 25, lineHeight: 1.2, fontWeight: 800, overflowWrap: 'anywhere' }}>{directiveNumber(d)}: {d.title}</h3>
          <div className="flex flex-wrap items-center" style={{ gap: '4px 12px', marginTop: 8, fontSize: 13, fontWeight: 600, color: CK.muted }}>
            <span className="inline-flex items-center" style={{ gap: 6 }}>
              From
              <Avatar name={d.author_name ?? 'Cabinet'} src={d.author_picture} size={22} color={cabinet.color} />
              <b style={{ color: CK.ink, fontWeight: 800, overflowWrap: 'anywhere' }}>{authorLine(d)}</b>
            </span>
            <span>Sent {timeAgo(d.created_at)}</span>
            <VisibilityMark visibility={d.visibility} size={13} />
            {(d.themes ?? []).filter(Boolean).map((t) => <ThemeTag key={t} theme={t} />)}
          </div>
          <div style={{ marginTop: 10, maxHeight: 'min(42dvh, 380px)', overflowY: 'auto', background: CK.well, borderRadius: 14, padding: '10px 12px' }}>
            <DirectiveBody body={d.body} thumb={360} style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
          </div>
          {reply && !waiting && (
            <div style={{ marginTop: 10 }}>
              <b style={{ fontSize: 13, color: CK.red }}>{replyLabel}</b>
              <DirectiveBody body={reply} thumb={300} style={{ margin: '2px 0 0', fontSize: 14.5, lineHeight: 1.55, color: CK.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
            </div>
          )}
          <div className="flex flex-wrap items-center" style={{ gap: 8, marginTop: 14 }}>
            <Btn tone="ghost" icon={<Presentation size={16} strokeWidth={1.5} aria-hidden />} onClick={() => room.openStage(d.id)}>Show to the room</Btn>
            {/* The answers stay together on one line; in the narrower Documents window they move under Show to the room as a group. */}
            {canDecide && (<div className="flex flex-wrap items-center justify-end" style={{ gap: 8, marginLeft: 'auto' }}>
              <Btn tone="danger" icon={<XCircle size={16} strokeWidth={1.5} aria-hidden />} onClick={press(() => setMode('reject'))}>Reject</Btn>
              <Btn tone="ghost" icon={<PencilLine size={16} strokeWidth={1.5} aria-hidden />} onClick={press(() => setMode('changes'))}>Request changes</Btn>
              {data.mode === 'vote'
                ? <Btn tone="green" icon={<Vote size={16} strokeWidth={1.5} aria-hidden />} onClick={press(() => room.openStage(d.id, true))}>Start the vote</Btn>
                : <Btn tone="green" icon={<Check size={16} strokeWidth={1.6} aria-hidden />} onClick={press(() => { void room.review(d.id, true); onDone(); })}>Approve</Btn>}
            </div>)}
          </div>
        </>) : (
          <div style={{ marginTop: 12 }}>
            <button type="button" onClick={back} className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={{ gap: 4, border: 0, background: 'transparent', cursor: 'pointer', padding: '3px 6px 3px 0', borderRadius: 8, fontSize: 13, fontWeight: 700, color: CK.forest }}>
              <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Back
            </button>
            <h3 style={{ margin: '6px 0 0', fontSize: 20, lineHeight: 1.25, fontWeight: 800 }}>{ask.heading}</h3>
            <p style={{ margin: '2px 0 0', fontSize: 13.5, color: CK.inkSoft }}>{ask.line}</p>
            <p style={{ margin: '8px 0 0', fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{directiveNumber(d)}: {d.title}</p>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={500} autoFocus aria-label="Note for the author (optional)"
              placeholder={`${ask.placeholder} (optional)`} style={{ ...fieldStyle, marginTop: 10, fontSize: 16, padding: '12px 14px', minHeight: 110, resize: 'vertical' }} />
            <div className="flex flex-wrap" style={{ gap: 8, marginTop: 10 }}>
              <Btn tone="red" icon={mode === 'changes' ? <PencilLine size={16} strokeWidth={1.5} aria-hidden /> : <XCircle size={16} strokeWidth={1.5} aria-hidden />} onClick={confirm}>{ask.label}</Btn>
              <Btn tone="ghost" onClick={back}>Cancel</Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
