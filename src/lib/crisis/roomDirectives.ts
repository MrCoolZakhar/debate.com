import { sessionClient } from '@/lib/sessionClient';

/**
 * A crisis cabinet's directives, read and decided from the cabinet chair's live session room.
 * The chair is proven by the session headers (`x-session-code` + `x-chair-suffix`), never a crisis login.
 * Database side: docs/crisis/sql/058_directives_in_the_room.sql (not applied until the chat applies it).
 * Until then both calls answer `{ ok: false, reason: 'unavailable' }`.
 */

export type RoomDirectiveStatus =
  | 'awaiting_chair'
  | 'changes_requested'
  | 'rejected'
  | 'queued'
  | 'claimed'
  | 'clarify'
  | 'answered';

export interface RoomDirective {
  id: string;
  no: number;
  cabinet_no: number | null;
  kind: 'committee' | 'personal' | 'joint';
  title: string;
  body: string;
  themes: string[] | null;
  visibility: 'public' | 'private' | null;
  /** Any status except withdrawn and awaiting_coauthors (the database leaves those out). */
  status: RoomDirectiveStatus | string;
  outcome: string | null;
  /** The backroom's answer (never a covert one), or the chair's own note on a cabinet directive sent back or rejected. */
  reply: string | null;
  covert: boolean;
  author_name: string | null;
  author_picture: string | null;
  coauthor_names: string[];
  created_at: string;
  /** Changes when a directive is edited and sent again (080). */
  updated_at?: string;
  answered_at: string | null;
}

export type RoomDirectivesFailure =
  | 'not_crisis'
  | 'forbidden'
  | 'unavailable';

export type RoomDirectivesResult =
  | {
      ok: true;
      crisis_id: string;
      cabinet_id: string;
      cabinet_name: string;
      cabinet_color?: string | null;
      cabinet_logo?: string | null;
      /** crises.settings.directiveVoting, 'decide' when unset. */
      mode: 'decide' | 'vote';
      /** crises.settings.chairApprovesCabinetDirectives, true when unset. */
      chair_approves: boolean;
      /** Newest first, at most 200. */
      directives: RoomDirective[];
    }
  | { ok: false; reason: RoomDirectivesFailure };

export type RoomReviewFailure =
  | 'not_crisis'
  | 'forbidden'
  | 'not_found'
  | 'note_too_long'
  | 'bad_request'
  | 'unavailable';

export type RoomReviewResult =
  | {
      ok: true;
      /** True when the directive was no longer awaiting the chair; nothing changed. */
      already: boolean;
      /** The directive's status after the call: 'queued' or 'rejected' when it just landed. */
      status: string;
    }
  | { ok: false; reason: RoomReviewFailure };

/** Reads the cabinet linked to this room. Never throws: a failed call is `{ ok: false, reason: 'unavailable' }`. */
export async function loadRoomDirectives(code: string, suffix: string): Promise<RoomDirectivesResult> {
  try {
    const { data, error } = await sessionClient(code, suffix).rpc('crisis_room_directives', { p_code: code });
    if (error || !data || typeof data !== 'object') return { ok: false, reason: 'unavailable' };
    return data as RoomDirectivesResult;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** Approves (queued) or rejects (denied, with the chair's note in the reply) one cabinet directive awaiting the chair. */
export async function reviewRoomDirective(
  code: string,
  suffix: string,
  id: string,
  approve: boolean,
  note?: string,
): Promise<RoomReviewResult> {
  try {
    const { data, error } = await sessionClient(code, suffix).rpc('crisis_room_review_directive', {
      p_code: code,
      p_directive: id,
      p_approve: approve,
      p_note: note?.trim() ? note.trim() : null,
    });
    if (error || !data || typeof data !== 'object') return { ok: false, reason: 'unavailable' };
    return data as RoomReviewResult;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** Sends one cabinet directive back to its author with an optional note (docs/crisis/sql/080_room_directive_popup.sql). */
export async function requestRoomDirectiveChanges(code: string, suffix: string, id: string, note?: string): Promise<RoomReviewResult> {
  try {
    const { data, error } = await sessionClient(code, suffix).rpc('crisis_room_request_changes', {
      p_code: code,
      p_directive: id,
      p_note: note?.trim() ? note.trim() : null,
    });
    if (error || !data || typeof data !== 'object') return { ok: false, reason: 'unavailable' };
    return data as RoomReviewResult;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
