'use client';

// Shared small pieces for the crisis cabinet directives in the chair's live room
// (useCrisisRoom, CrisisRoomCards, CrisisDirectiveStage, CrisisDirectiveVote, CrisisDocumentsTabs).
// Presentation only: nothing here reads or writes the session.

import { useState, type CSSProperties } from 'react';
import { CheckCircle2, CircleHelp, Clock, Contrast, Gavel, Globe, Lock, PencilLine, Send, XCircle, type LucideIcon } from 'lucide-react';
import { OUTCOME_LABEL, type DirectiveOutcome } from '@/lib/crisis/types';
import type { RoomDirective } from '@/lib/crisis/roomDirectives';

export const FOREST = '#1B3828';
export const GOLD = '#EED98A';
export const INK = '#1C1410';
export const RED = '#7A1C1C';
export const BRAND_FONT: CSSProperties = { fontFamily: 'var(--font-brand), sans-serif' };

/** What the chair is doing on this device: the Moderator decides, a Commenter is told to ask the Moderator,
 *  a view-only device (the secretariat's silent view, a device that lost the gavel) only reads. */
export type CrisisRoomRole = 'moderator' | 'commenter' | 'viewer';

/** The number the room says out loud: the cabinet's own count, else the crisis-wide one. */
export const directiveNumber = (d: Pick<RoomDirective, 'no' | 'cabinet_no'>): number => d.cabinet_no ?? d.no;

/** A directive's status in plain words. */
export function directiveStatusWords(status: string): string {
  switch (status) {
    case 'awaiting_chair': return 'Waiting for the chair';
    case 'queued':
    case 'claimed':
    case 'clarify': return 'With the backroom';
    case 'changes_requested': return 'Sent back to the author';
    case 'answered': return 'Answered';
    case 'rejected': return 'Not sent';
    default: return 'With the backroom';
  }
}

/** Where a directive stands, as an icon and words in its own colour. An answered one says what the backroom decided. */
export function StatusMark({ d, size = 14 }: { d: Pick<RoomDirective, 'status' | 'outcome' | 'covert'>; size?: number }) {
  const outcome = d.status === 'answered' && !d.covert && d.outcome && d.outcome in OUTCOME_LABEL ? (d.outcome as DirectiveOutcome) : null;
  const [Icon, color]: [LucideIcon, string] = outcome
    ? outcome === 'approved' ? [CheckCircle2, '#2E6B45'] : outcome === 'denied' ? [XCircle, RED] : outcome === 'clarify' ? [CircleHelp, '#2F5D8A'] : outcome === 'later' ? [Clock, '#6A5A4A'] : [Contrast, '#7A5A10']
    : d.status === 'awaiting_chair' ? [Gavel, RED] : d.status === 'rejected' ? [XCircle, RED] : d.status === 'changes_requested' ? [PencilLine, '#7A5A10']
      : d.status === 'answered' ? [CheckCircle2, '#2E6B45'] : [Send, FOREST];
  return (
    <span className="inline-flex items-center gap-1 font-bold" style={{ color }}>
      <Icon size={size} strokeWidth={1.6} aria-hidden className="shrink-0" />
      <span>{outcome ? OUTCOME_LABEL[outcome] : directiveStatusWords(d.status)}</span>
    </span>
  );
}

/** Public or Private, as an icon and a word. Renders nothing when the crisis does not mark directives. */
export function VisibilityMark({ visibility, size = 13, style }: { visibility: 'public' | 'private' | null; size?: number; style?: CSSProperties }) {
  if (!visibility) return null;
  const Icon = visibility === 'public' ? Globe : Lock;
  return (
    <span className="inline-flex items-center gap-1" style={style}>
      <Icon size={size} strokeWidth={1.5} aria-hidden className="shrink-0" />
      <span>{visibility === 'public' ? 'Public' : 'Private'}</span>
    </span>
  );
}

/** One plain line for an author: "Name" or "Name with A and B". */
export function authorLine(d: Pick<RoomDirective, 'author_name' | 'coauthor_names'>): string {
  const who = d.author_name?.trim() || 'Someone in the cabinet';
  const co = (d.coauthor_names ?? []).filter(Boolean);
  if (co.length === 0) return who;
  if (co.length === 1) return `${who} with ${co[0]}`;
  return `${who} with ${co.slice(0, -1).join(', ')} and ${co[co.length - 1]}`;
}

/** The notice in a recent window ("created in the last 30 minutes") the card producer uses. */
export const CARD_RECENT_MS = 30 * 60 * 1000;

/** The in-place reject step: an optional note for the author, then confirm. Never a second modal. */
export function RejectNote({ onConfirm, onCancel, large = false }: { onConfirm: (note: string) => void; onCancel: () => void; large?: boolean }) {
  const [note, setNote] = useState('');
  const fs = large ? 18 : 13;
  return (
    <div className="flex flex-col gap-2" style={BRAND_FONT}>
      <textarea
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={500}
        placeholder="Add a note for the author (optional)"
        aria-label="Note for the author"
        className="w-full resize-none rounded-xl px-3 py-2 bg-white/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ fontSize: fs, color: INK, border: '1px solid rgba(27,56,40,0.22)' }}
      />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel}
          className="px-3 py-2 rounded-xl font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]"
          style={{ fontSize: fs, color: FOREST }}>Cancel</button>
        <button type="button" onClick={() => onConfirm(note)}
          className="px-4 py-2 rounded-xl font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1C1C] active:scale-[0.97]"
          style={{ fontSize: fs, background: RED, color: '#FFFFFF' }}>Reject directive</button>
      </div>
    </div>
  );
}
