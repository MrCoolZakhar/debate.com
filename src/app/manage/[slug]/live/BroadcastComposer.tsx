'use client';

// ORGANISER-SIDE BROADCAST COMPOSER
//
// Writes rows into `public.session_broadcasts`. This file is the sending half
// ONLY — nothing here suspends or ends a committee. It records the organiser's
// intent against every targeted session; the chair console is what acts on it.
//
// WHAT THE TABLE ENFORCES (checked against the live schema, do not fight it):
//   • kind ∈ {informational, actionable}
//   • action ∈ {pause, end}, and `session_broadcasts_action_matches_kind`
//     requires action IS NOT NULL for 'actionable' and NULL for
//     'informational'. buildBroadcastRows() is the single place that shape is
//     assembled, so an impossible row can never be attempted.
//   • btrim(message) <> '' — blank messages are rejected by the DB.
//   • INSERT and DELETE both require is_conference_organizer(conference_id),
//     so conference_id is mandatory and the client MUST be authenticated
//     (getFreshAuthedClient, never the anon client).
//
// FAN-OUT: one row per committee. Broadcasting to N committees is N rows in a
// single insert, which share one transaction timestamp — that shared
// created_at is what groupBroadcasts() folds them back together on.

import { MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, TOO_BIG_MESSAGE, shrinkImage } from '@/lib/shrinkImage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import { LogoDisc } from '@/components/LogoDisc';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT } from '@/components/neu';
import { SOFT, AMBER_INK, GREEN_INK, RED } from './tokens';
import { type LiveCommittee, type CardStatus, cardStatus } from './LiveModals';
import { friendlyError } from '@/lib/friendlyError';

// ── Types ───────────────────────────────────────────────────────────────────

export type BroadcastKind = 'informational' | 'actionable';
export type BroadcastAction = 'pause' | 'end';

/** A committee that can actually receive a broadcast: a conference_committees
 *  row WITH a linked session, i.e. a real `committees.id` to key the row on. */
export interface BroadcastTarget {
  confCommitteeId: string;
  /** committees.id — the value written to session_broadcasts.committee_id. */
  sessionId: string;
  label: string;
  fullName: string | null;
  sessionCode: string;
  status: CardStatus;
  logoUrl: string | null;
}

export interface BroadcastRow {
  id: string;
  committeeId: string;
  kind: BroadcastKind;
  message: string;
  imageUrl: string | null;
  action: BroadcastAction | null;
  actionAt: string | null;
  createdAt: string;
  expiresAt: string | null;
}

/** One send, folded back from its per-committee rows. */
export interface BroadcastGroup {
  key: string;
  ids: string[];
  /** The rows of this send, one per room: which broadcast went to which session. */
  rows: { id: string; committeeId: string }[];
  count: number;
  kind: BroadcastKind;
  message: string;
  imageUrl: string | null;
  action: BroadcastAction | null;
  actionAt: string | null;
  createdAt: string;
  expiresAt: string | null;
}

/**
 * TTL — why one hour.
 *
 * A broadcast is a live-floor instruction, not a noticeboard: an hour after it
 * was issued (or after the instant it was scheduled for) it is stale and must
 * stop nagging a dais that has moved on. One hour is also exactly the window
 * AGENTS.md pins to END DEBATE — `endDebateInDB` sets expires_at = now + 1h and
 * the hourly pg_cron job then deletes the committee — so an 'end' broadcast can
 * never outlive the committee it ends, and every other kind is bounded by the
 * same clock the rest of the session model already uses.
 */
export const BROADCAST_TTL_MS = 60 * 60 * 1000;

/** Scheduling presets, in minutes. 0 = the moment Send is pressed. */
export const DELAY_PRESETS = [0, 5, 10, 15, 30] as const;

export const MESSAGE_MAX = 500;

/** Exactly the bucket's `allowed_mime_types` on `conference-assets`. Anything
 *  else (HEIC off an iPhone, an SVG) is rejected by storage itself, so it is
 *  refused in the picker instead of failing after the upload round-trip. */
export const BROADCAST_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

// ── Pure helpers (exported so the page can derive without duplicating rules) ─

/** Committees that can be broadcast to.
 *
 *  Two exclusions, both load-bearing:
 *   - no `session` → the conference_committees row was never linked to a
 *     session (session_id null), so there is no committees.id to write; the
 *     FK would reject the row.
 *   - `endedAt` set → the chairs have ended the debate. */
export function broadcastTargets(rows: LiveCommittee[]): BroadcastTarget[] {
  const out: BroadcastTarget[] = [];
  for (const r of rows) {
    const s = r.session;
    if (!s) continue;
    if (s.endedAt) continue;
    const acr = r.conf.abbreviation?.trim() || null;
    out.push({
      confCommitteeId: r.conf.id,
      sessionId: s.id,
      label: acr ?? r.conf.name,
      fullName: acr && acr !== r.conf.name ? r.conf.name : null,
      sessionCode: s.code,
      status: cardStatus(r),
      logoUrl: r.conf.logoUrl,
    });
  }
  return out;
}

export function mapBroadcastRow(r: Record<string, unknown>): BroadcastRow {
  return {
    id: r.id as string,
    committeeId: r.committee_id as string,
    kind: (r.kind as BroadcastKind) ?? 'informational',
    message: (r.message as string) ?? '',
    imageUrl: (r.image_url as string | null) ?? null,
    action: (r.action as BroadcastAction | null) ?? null,
    actionAt: (r.action_at as string | null) ?? null,
    createdAt: (r.created_at as string) ?? '',
    expiresAt: (r.expires_at as string | null) ?? null,
  };
}

/** Fold the per-committee fan-out back into one entry per send. */
export function groupBroadcasts(rows: BroadcastRow[]): BroadcastGroup[] {
  const byKey = new Map<string, BroadcastGroup>();
  for (const r of rows) {
    const key = [r.createdAt, r.kind, r.action ?? '-', r.actionAt ?? '-', r.message].join('|');
    const existing = byKey.get(key);
    if (existing) {
      existing.ids.push(r.id);
      existing.rows.push({ id: r.id, committeeId: r.committeeId });
      existing.count += 1;
      continue;
    }
    byKey.set(key, {
      key,
      ids: [r.id],
      rows: [{ id: r.id, committeeId: r.committeeId }],
      count: 1,
      kind: r.kind,
      message: r.message,
      imageUrl: r.imageUrl,
      action: r.action,
      actionAt: r.actionAt,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
    });
  }
  return Array.from(byKey.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

/** Can this send still be pulled back?
 *
 *  An actionable broadcast is retractable only while its scheduled instant is
 *  still in the future — once the chair console has been told to pause or end,
 *  deleting the row does not un-ring that bell. An informational one is
 *  retractable until it expires, because until then it is still on screen. */
export function canWithdraw(g: BroadcastGroup, now: number): boolean {
  if (g.kind === 'actionable') return g.actionAt ? Date.parse(g.actionAt) > now : false;
  return g.expiresAt ? Date.parse(g.expiresAt) > now : true;
}

// ── Has a scheduled pause / end actually happened? ─────────────────────────
//
// The chair console carries out a scheduled Pause or End, and only on the
// Moderator's device, and only if that device is open within five minutes of the
// moment (owner, 23 Oct 2026: "Not applied yet, no chair device open" so the
// organiser can act). For each room of a send that is due, this says whether it
// took: the room is suspended or ended at or after `action_at` (minus a little
// clock slack), or the room has been written to since that moment (a chair
// device was open: it applied the action and the room may have been resumed
// since, which must not read as "not applied"). Read only.

export interface BroadcastRoomState {
  label: string;
  suspendedAt: string | null;
  endedAt: string | null;
  /** `committees.updated_at`: the room's last write of any kind. */
  updatedAt: string | null;
}

const APPLIED_SLACK_MS = 60_000;

/** The rooms of a due actionable send where the action has NOT happened. Empty when it
 *  is not actionable, not due yet, expired, or applied everywhere. */
export function unappliedRooms(
  g: BroadcastGroup,
  rooms: Map<string, BroadcastRoomState>,
  now: number,
): { id: string; committeeId: string; label: string }[] {
  if (g.kind !== 'actionable' || !g.action || !g.actionAt) return [];
  const at = Date.parse(g.actionAt);
  if (!Number.isFinite(at) || at > now) return [];
  if (g.expiresAt && Date.parse(g.expiresAt) <= now) return [];
  const after = (iso: string | null) => !!iso && Date.parse(iso) >= at - APPLIED_SLACK_MS;
  const out: { id: string; committeeId: string; label: string }[] = [];
  for (const r of g.rows) {
    const room = rooms.get(r.committeeId);
    if (!room) continue;                                   // no longer on the wall
    if (room.endedAt) continue;                            // ended: nothing left to do
    if (g.action === 'pause' && room.suspendedAt) continue;
    if (after(room.updatedAt)) continue;                   // a chair device was active since
    out.push({ ...r, label: room.label });
  }
  return out;
}

/** The server fallback (scratch-conference-rooms.sql, section C3): apply one due
 *  pause / end through the same single update as the chair console. Before that
 *  function exists the call answers PGRST202 and this says so in a sentence. */
export async function applyDueBroadcast(ids: string[]): Promise<string | null> {
  const supabase = await getFreshAuthedClient();
  if (!supabase) return EXPIRED_SESSION;
  for (const id of ids) {
    const { data, error } = await supabase.rpc('apply_due_broadcast_action', { p_broadcast: id });
    if (error) {
      if (error.code === 'PGRST202') return 'Applying it from here is not switched on yet. Ask a chair to open their room.';
      return friendlyError(error, "Couldn't apply it. Ask a chair to open their room.");
    }
    const answer = (data ?? null) as { ok?: boolean; message?: string } | null;
    if (answer && answer.ok === false) return answer.message ?? "Couldn't apply it. Ask a chair to open their room.";
  }
  return null;
}

/** Rows for one send. The ONLY place the kind/action pairing is assembled. */
export function buildBroadcastRows(input: {
  targets: BroadcastTarget[];
  /** Null only for a standalone room broadcast from the staff board. */
  conferenceId: string | null;
  createdBy: string | null;
  /** 'admin' only from the staff board (/admin): signed "Gavelling Admins". */
  source?: 'organiser' | 'admin';
  kind: BroadcastKind;
  message: string;
  imageUrl: string | null;
  action: BroadcastAction | null;
  /** Minutes from now the action should take effect. Ignored when informational. */
  delayMinutes: number;
  now?: number;
}): Record<string, unknown>[] {
  const now = input.now ?? Date.now();
  const actionable = input.kind === 'actionable';
  const actionAtMs = now + Math.max(0, Math.round(input.delayMinutes)) * 60_000;
  const message = input.message.trim();
  return input.targets.map((t) => ({
    committee_id: t.sessionId,
    conference_id: input.conferenceId,
    kind: input.kind,
    message,
    image_url: actionable ? null : input.imageUrl || null,
    action: actionable ? input.action : null,
    action_at: actionable ? new Date(actionAtMs).toISOString() : null,
    created_by: input.createdBy,
    source: input.source ?? 'organiser',
    expires_at: new Date((actionable ? actionAtMs : now) + BROADCAST_TTL_MS).toISOString(),
  }));
}

const EXPIRED_SESSION = 'Your session has expired. Refresh the page and sign in again.';

/** Insert the fan-out. Returns an error string, or null on success. */
export async function sendBroadcast(
  rows: Record<string, unknown>[],
): Promise<string | null> {
  if (rows.length === 0) return 'Pick at least one committee.';
  const supabase = await getFreshAuthedClient();
  if (!supabase) return EXPIRED_SESSION;
  const { error } = await supabase.from('session_broadcasts').insert(rows);
  return error ? friendlyError(error, "Couldn't send the broadcast. Please try again.") : null;
}

/** Delete every row of one send. Returns an error string, or null on success. */
export async function deleteBroadcastGroup(ids: string[]): Promise<string | null> {
  if (ids.length === 0) return null;
  const supabase = await getFreshAuthedClient();
  if (!supabase) return EXPIRED_SESSION;
  const fallback = "Couldn't delete this broadcast. Please try again.";
  const { data, error } = await supabase.from('session_broadcasts').delete().in('id', ids).select('id');
  if (error) return friendlyError(error, fallback);
  // A refused delete matches no rows and returns no error.
  return (data ?? []).length > 0 ? null : fallback;
}

/** Upload a broadcast image to the public `conference-assets` bucket.
 *
 *  Copied from manage/[slug]/settings (handleBannerUpload) — same bucket, same
 *  `contentType: file.type`, same authenticated client. The one deliberate
 *  difference is `upsert: false`: the path already carries Date.now() so it is
 *  unique by construction, and upsert would make the write depend on UPDATE on
 *  storage.objects rather than INSERT alone. That is exactly the trap the
 *  session-document uploads fell into. `conference-assets` does grant
 *  authenticated UPDATE (verified against storage's policies), so upsert would
 *  in fact work here — but nothing about this path needs it, so it does not
 *  ask for it. */
export async function uploadBroadcastImage(
  conferenceId: string,
  file: File,
): Promise<{ url?: string; error?: string }> {
  if (!BROADCAST_IMAGE_TYPES.includes(file.type)) {
    return { error: 'Attach a JPEG, PNG, WebP or GIF.' };
  }
  // Mirrors the bucket's own 5MB file_size_limit, so an oversized file is
  // refused here with a readable message instead of a storage 413.
  if (file.size > 5 * 1024 * 1024) return { error: 'Image must be under 5MB.' };
  const supabase = await getFreshAuthedClient();
  if (!supabase) return { error: EXPIRED_SESSION };
  const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.photo, maxBytes: MAX_BYTES.photo });
  if (shrunk.tooBig) return { error: TOO_BIG_MESSAGE };
  const path = `broadcasts/${conferenceId}-${Date.now()}.${shrunk.ext}`;
  const { error } = await supabase.storage
    .from('conference-assets')
    .upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: false, cacheControl: ONE_YEAR_CACHE });
  if (error) return { error: friendlyError(error, "Couldn't upload the image. Please try a different one.") };
  const { data } = supabase.storage.from('conference-assets').getPublicUrl(path);
  return { url: data.publicUrl };
}

// ── Small shared bits ───────────────────────────────────────────────────────

const H3: React.CSSProperties = { margin: 0, display: 'block', fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', color: NEU.ink };
const LINE: React.CSSProperties = { margin: 0, fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.45, color: SOFT };
const LINK = 'inline-flex items-center min-h-[44px] p-0 border-0 bg-transparent cursor-pointer text-[15px] font-bold text-[#1B3828] underline underline-offset-4 rounded focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]';
const FIELD = 'border-0 bg-white shadow-[inset_0_0_0_1px_rgba(28,20,16,0.28)] focus:outline-none focus:shadow-[inset_0_0_0_2px_#1B3828]';
const RING = 'transition-shadow focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]';
const CHOSEN = `bg-[#F4EFE4] shadow-[inset_0_0_0_2px_#1B3828] ${RING}`;
const OPEN = `bg-white shadow-[inset_0_0_0_1px_rgba(28,20,16,0.18)] hover:shadow-[inset_0_0_0_1px_rgba(28,20,16,0.4)] ${RING}`;
const DANGER: React.CSSProperties = { backgroundColor: RED, color: '#FFFFFF' };

function relTime(iso: string, now: number): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const mins = Math.round((now - ms) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function inTime(iso: string, now: number): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const secs = Math.round((ms - now) / 1000);
  if (secs <= 0) return 'now';
  if (secs < 60) return `in ${secs}s`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `in ${mins}m`;
  return `in ${Math.round(mins / 60)}h`;
}

/** Wall clock for the relative labels — one interval for the whole list. */
function useNow(active: boolean, intervalMs = 15_000): number {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!active) return;
    // No synchronous setNow here — the useState initialiser already seeded the
    // clock, and firing one on mount would be a cascading render for nothing.
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [active, intervalMs]);
  return now;
}

const STATUS_TEXT: Record<CardStatus, string> = {
  'no-session': 'No session',
  // 'not-started' means the session was never opened — it is NOT a roll call.
  // The two statuses that really are one now say so.
  'not-started': 'Not started',
  'roll-call': 'Roll call',
  resumed: 'Roll call, resuming',
  live: 'In session',
  suspended: 'Suspended',
  ended: 'Adjourned',
};

/** Two plain options side by side, one under the other on a phone. */
function Choice<T extends string>({ label, options, value, onChange, disabled = false }: {
  label: string;
  options: { value: T; label: string; sub: string; art: GavelIconName }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {options.map((o) => (
        <button
          key={o.value} type="button" disabled={disabled} aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`border-0 text-start cursor-pointer flex items-center gap-3 disabled:opacity-55 disabled:cursor-default ${o.value === value ? CHOSEN : OPEN}`}
          style={{ padding: '12px 14px', borderRadius: POPUP_INNER_RADIUS, fontFamily: OUTFIT }}
        >
          <GavelIcon name={o.art} size={46} />
          <span className="min-w-0">
            <span className="block" style={{ fontSize: 16, fontWeight: 700, color: NEU.ink }}>{o.label}</span>
            <span className="block" style={{ fontSize: 14, color: SOFT }}>{o.sub}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

// ── Composer modal ──────────────────────────────────────────────────────────

export function BroadcastComposer({
  conferenceId,
  conferenceLabel,
  createdBy,
  source = 'organiser',
  targets,
  onClose,
  onSent,
}: {
  /** Null only for a standalone room broadcast from the staff board
   *  (src/app/admin): rows go out with conference_id null and the image is
   *  stored under the room's own id. Needs scratch-admin-live-rooms.sql. */
  conferenceId: string | null;
  conferenceLabel: string;
  createdBy: string | null;
  /** 'admin' from the staff board: any room, signed "Gavelling Admins". */
  source?: 'organiser' | 'admin';
  targets: BroadcastTarget[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [kind, setKind] = useState<BroadcastKind>('informational');
  const [action, setAction] = useState<BroadcastAction>('pause');
  const [message, setMessage] = useState('');
  const [delay, setDelay] = useState<number>(0);
  const [customDelay, setCustomDelay] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(targets.map((t) => t.sessionId)));
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ack, setAck] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Committees that appear mid-composition (a chair opening a session while the
  // modal is up) join the default-all selection rather than being silently
  // dropped; deselecting one still sticks, because only NEW ids are added.
  const knownRef = useRef<Set<string>>(new Set(targets.map((t) => t.sessionId)));
  useEffect(() => {
    const fresh = targets.filter((t) => !knownRef.current.has(t.sessionId)).map((t) => t.sessionId);
    const gone = new Set(targets.map((t) => t.sessionId));
    knownRef.current = gone;
    if (fresh.length === 0) return;
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of fresh) next.add(id);
      return next;
    });
  }, [targets]);

  const selectedTargets = useMemo(
    () => targets.filter((t) => selected.has(t.sessionId)),
    [targets, selected],
  );
  const count = selectedTargets.length;
  const trimmed = message.trim();
  const ending = kind === 'actionable' && action === 'end';
  const canSend = count > 0 && trimmed.length > 0 && !sending && !uploading;

  // Any edit invalidates a confirmation the organiser already gave.
  const resetConfirm = useCallback(() => { setConfirmEnd(false); setAck(false); }, []);

  function toggle(id: string) {
    resetConfirm();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError('');
    setUploading(true);
    const res = await uploadBroadcastImage(conferenceId ?? targets[0]?.sessionId ?? 'standalone', file);
    setUploading(false);
    if (res.error) { setError(res.error); return; }
    setImageUrl(res.url ?? null);
    setImageName(file.name);
  }

  async function doSend() {
    if (!canSend) return;
    setSending(true);
    setError('');
    const rows = buildBroadcastRows({
      targets: selectedTargets,
      conferenceId,
      createdBy,
      source,
      kind,
      message: trimmed,
      imageUrl,
      action: kind === 'actionable' ? action : null,
      delayMinutes: delay,
    });
    const err = await sendBroadcast(rows);
    setSending(false);
    if (err) { setError(err); return; }
    onSent();
    onClose();
  }

  function handlePrimary() {
    if (!canSend) return;
    // Ending debate empties the room, so it never fires on the first click.
    if (ending && !confirmEnd) { setConfirmEnd(true); return; }
    if (ending && !ack) return;
    void doSend();
  }

  const delayLabel = delay === 0
    ? 'immediately'
    : `in ${delay} minute${delay === 1 ? '' : 's'}`;

  const committees = `${count} committee${count === 1 ? '' : 's'}`;

  if (targets.length === 0) {
    return (
      <PopupCard title="Message the Floor" onClose={onClose} width={520}>
        <p style={{ ...LINE, padding: '4px 6px 12px' }}>No room can receive a message: every committee has either no room or has ended.</p>
      </PopupCard>
    );
  }

  // The second screen of the same pop-up, never a pop-up on a pop-up.
  if (ending && confirmEnd) {
    return (
      <PopupCard
        title={`End ${count} ${count === 1 ? 'Committee' : 'Committees'}?`} onClose={onClose} onBack={resetConfirm} width={560}
        footer={
          <>
            <CrispButton tone="line" onClick={resetConfirm} disabled={sending}>Go back</CrispButton>
            <CrispButton tone="forest" onClick={handlePrimary} disabled={!canSend || !ack} style={DANGER}>{sending ? 'Sending…' : `End ${committees}`}</CrispButton>
          </>
        }
      >
        <div style={{ padding: '4px 6px 10px', fontFamily: OUTFIT }}>
          <p className="[overflow-wrap:anywhere]" style={{ ...LINE, color: NEU.ink }}>
            {selectedTargets.map((t) => t.label).join(', ')} will end {delayLabel}.{' '}
            {conferenceId
              ? 'Chairs can restart it until the last day of the conference. Nothing is deleted.'
              : 'A committee that is not part of a conference is deleted 24 hours after it ends.'}
          </p>
          <label className="flex items-center gap-3 mt-4 cursor-pointer" style={{ minHeight: 44, fontSize: 15, fontWeight: 700, color: NEU.ink }}>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ inlineSize: 20, blockSize: 20, accentColor: RED, cursor: 'pointer' }} />
            I want to end debate
          </label>
          {error && <p role="alert" style={{ ...LINE, marginTop: 10, color: RED, fontWeight: 600 }}>{error}</p>}
        </div>
      </PopupCard>
    );
  }

  return (
    <PopupCard
      title="Message the Floor" onClose={onClose} width={640}
      art={<GavelIcon name="megaphone" size={124} />}
      sub={count === 0 ? <span style={{ color: AMBER_INK }}>Choose at least one committee</span>
        : count === targets.length ? (count === 1 ? `${targets[0].label} at ${conferenceLabel} will see this` : `All ${count} committees at ${conferenceLabel} will see this`)
        : `${count} of ${targets.length} committees at ${conferenceLabel} will see this`}
      footer={
        <CrispButton onClick={handlePrimary} disabled={!canSend} tone="forest" style={ending ? DANGER : undefined}>
          {sending ? 'Sending…' : ending ? 'End debate…' : `Send to ${committees}`}
        </CrispButton>
      }
    >
      <div className="flex flex-col gap-5" style={{ padding: '4px 6px 12px', fontFamily: OUTFIT }}>
        <Choice
          label="Kind of message"
          value={kind}
          onChange={(v) => { setKind(v); resetConfirm(); setError(''); }}
          disabled={sending}
          options={[
            { value: 'informational', label: 'A notice', sub: 'Shown to the chairs and delegates', art: 'bubble' },
            { value: 'actionable', label: 'Pause or end debate', sub: 'Acts on the rooms you choose', art: 'gavel' },
          ]}
        />

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="broadcast-message" style={H3}>Message</label>
            {kind === 'informational' && !imageUrl && (
              <button type="button" className={`${LINK} gap-2`} onClick={() => fileRef.current?.click()} disabled={uploading}>
                <GavelIcon name="frame" size={30} />{uploading ? 'Uploading…' : 'Add a picture'}
              </button>
            )}
          </div>
          <textarea
            id="broadcast-message"
            value={message}
            maxLength={MESSAGE_MAX}
            onChange={(e) => { setMessage(e.target.value); resetConfirm(); }}
            disabled={sending}
            rows={3}
            placeholder={kind === 'actionable'
              ? 'Tell the dais why, e.g. "Lunch break, please suspend and return at 14:00."'
              : 'e.g. "Photos in the main hall at 15:30, delegates in formal dress."'}
            className={`w-full mt-1 block ${FIELD}`}
            style={{ padding: '12px 14px', borderRadius: POPUP_INNER_RADIUS, resize: 'vertical', color: NEU.ink, fontFamily: OUTFIT, fontSize: 16, lineHeight: 1.45, textAlign: 'start' }}
          />
          {trimmed.length > MESSAGE_MAX - 100 && (
            <p style={{ ...LINE, marginTop: 6, color: AMBER_INK }}>{MESSAGE_MAX - trimmed.length} characters left</p>
          )}
        </div>

        <input
          ref={fileRef} type="file" accept={BROADCAST_IMAGE_TYPES.join(',')} className="hidden"
          onChange={(e) => { void handleFile(e.target.files?.[0]); e.target.value = ''; }}
        />
        {kind === 'informational' && imageUrl && (
          <div className="flex items-center gap-4 flex-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="" style={{ width: 72, height: 72, borderRadius: POPUP_INNER_RADIUS, objectFit: 'cover', display: 'block', flexShrink: 0 }} />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]" style={{ ...LINE, color: NEU.ink }}>{imageName || 'Attached image'}</span>
            <CrispButton tone="line" onClick={() => { setImageUrl(null); setImageName(''); }}>Remove</CrispButton>
          </div>
        )}

        {kind === 'actionable' && (
          <>
            <Choice
              label="What happens"
              value={action}
              onChange={(v) => { setAction(v); resetConfirm(); }}
              disabled={sending}
              options={[
                { value: 'pause', label: 'Pause', sub: 'Suspend the session', art: 'pause' },
                { value: 'end', label: 'End', sub: 'Adjourn for good', art: 'stop' },
              ]}
            />
            <div>
              <h3 className="flex items-center gap-2" style={H3}><GavelIcon name="clock" size={28} />When</h3>
              <div className="flex items-center gap-2 flex-wrap mt-2">
                {DELAY_PRESETS.map((m) => {
                  const active = delay === m && customDelay === '';
                  return (
                    <button
                      key={m} type="button" aria-pressed={active}
                      onClick={() => { setDelay(m); setCustomDelay(''); resetConfirm(); }}
                      className={`cursor-pointer border-0 ${active ? CHOSEN : OPEN}`}
                      style={{ height: 44, padding: '0 16px', borderRadius: POPUP_INNER_RADIUS, fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: NEU.ink, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {m === 0 ? 'Now' : `${m} min`}
                    </button>
                  );
                })}
                <label className="inline-flex items-center gap-2" style={LINE}>
                  <span>or in</span>
                  <input
                    type="number" min={1} max={480} value={customDelay} aria-label="Minutes from now"
                    onChange={(e) => {
                      const raw = e.target.value;
                      setCustomDelay(raw);
                      const n = Number(raw);
                      if (raw !== '' && Number.isFinite(n) && n >= 1) setDelay(Math.min(480, Math.round(n)));
                      resetConfirm();
                    }}
                    className={FIELD}
                    style={{ inlineSize: 80, height: 44, padding: '0 12px', borderRadius: POPUP_INNER_RADIUS, color: NEU.ink, fontFamily: OUTFIT, fontSize: 16, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                  />
                  <span>minutes</span>
                </label>
              </div>
              <p style={{ ...LINE, marginTop: 8 }}>
                {action === 'pause' ? `Chairs will be asked to suspend ${delayLabel}` : `Debate will be ended ${delayLabel}`}
              </p>
            </div>
          </>
        )}

        <div>
          <div className="flex items-center justify-between gap-x-4 flex-wrap">
            <h3 style={H3}>Committees</h3>
            <div className="flex items-center gap-5">
              <button type="button" className={LINK} onClick={() => { resetConfirm(); setSelected(new Set(targets.map((t) => t.sessionId))); }}>Choose all</button>
              <button type="button" className={LINK} onClick={() => { resetConfirm(); setSelected(new Set()); }}>Clear</button>
            </div>
          </div>
          {/* Side by side, the logos standing on the top edge of their cards (Peter, 29 Dec 2026). */}
          <div className="grid gap-x-2.5 gap-y-7" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(124px, 1fr))', paddingTop: 26 }}>
            {targets.map((t) => {
              const on = selected.has(t.sessionId);
              return (
                <button
                  key={t.sessionId} type="button" role="checkbox" aria-checked={on} title={t.fullName ?? undefined}
                  aria-label={`${t.label}, ${STATUS_TEXT[t.status]}`}
                  onClick={() => toggle(t.sessionId)}
                  className={`relative border-0 cursor-pointer flex flex-col items-center text-center ${on ? CHOSEN : OPEN}`}
                  style={{ padding: '34px 8px 11px', borderRadius: POPUP_INNER_RADIUS, fontFamily: OUTFIT }}
                >
                  <span className="absolute" style={{ top: -26, opacity: on ? 1 : 0.5 }}>
                    <LogoDisc src={t.logoUrl} size={54} fallbackText={t.label.slice(0, 3)} alt="" />
                    {on && (
                      <span className="absolute grid place-items-center" style={{ insetInlineEnd: -6, bottom: -3, width: 22, height: 22, borderRadius: 999, background: '#1B3828', boxShadow: '0 0 0 2px #FFFFFF' }}>
                        <Check size={13} strokeWidth={3.4} color="#FFFFFF" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="[overflow-wrap:anywhere]" style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.2, color: NEU.ink }}>{t.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, marginTop: 2, color: t.status === 'live' ? GREEN_INK : SOFT }}>{STATUS_TEXT[t.status]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && <p role="alert" style={{ ...LINE, color: RED, fontWeight: 600 }}>{error}</p>}
      </div>
    </PopupCard>
  );
}

// ── Recent broadcasts ───────────────────────────────────────────────────────

function kindLabel(g: BroadcastGroup): string {
  if (g.kind === 'informational') return 'Notice';
  return g.action === 'end' ? 'End debate' : 'Pause';
}

/** Compact log of what this conference has already broadcast. */
export function RecentBroadcasts({
  groups,
  onDelete,
  busyKey,
  rooms,
  onApplyNow,
}: {
  groups: BroadcastGroup[];
  onDelete: (g: BroadcastGroup) => void;
  busyKey: string | null;
  /** Each room on the wall by session id, to say whether a due pause / end took. */
  rooms?: Map<string, BroadcastRoomState>;
  /** Apply a due pause / end to these broadcast rows from here (server fallback). */
  onApplyNow?: (g: BroadcastGroup, ids: string[]) => void;
}) {
  const now = useNow(groups.length > 0);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [applyKey, setApplyKey] = useState<string | null>(null);

  if (groups.length === 0) return null;

  return (
    <section className="mb-7" aria-labelledby="recent-messages">
      <h2 id="recent-messages" style={{ ...H3, marginBottom: 10 }}>Messages Sent</h2>
      <div className="flex flex-col gap-3">
        {groups.map((g) => {
          const pending = !!g.actionAt && Date.parse(g.actionAt) > now;
          const withdrawable = canWithdraw(g, now);
          const busy = busyKey === g.key;
          const confirming = confirmKey === g.key;
          const notApplied = rooms ? unappliedRooms(g, rooms, now) : [];
          return (
            <div
              key={g.key}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
              style={{ padding: '14px 18px', borderRadius: 20, backgroundColor: '#FFFFFF', boxShadow: '0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)', fontFamily: OUTFIT }}
            >
              <GavelIcon name={g.kind !== 'actionable' ? 'bubble' : g.action === 'end' ? 'stop' : 'pause'} size={44} />
              <div className="min-w-0 flex-1 basis-[220px]">
                <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.35, color: NEU.ink }}>{g.message}</p>
                <p style={{ ...LINE, marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>
                  {kindLabel(g)} to {g.count} committee{g.count === 1 ? '' : 's'}{g.imageUrl ? ', with a picture' : ''}, sent {relTime(g.createdAt, now)}
                  {pending && g.actionAt && <b style={{ color: NEU.ink }}>, takes effect {inTime(g.actionAt, now)}</b>}
                </p>
                {notApplied.length > 0 && (
                  <p className="[overflow-wrap:anywhere]" style={{ ...LINE, marginTop: 4, color: AMBER_INK, fontWeight: 600 }}>
                    Not applied yet in {notApplied.map((r) => r.label).join(', ')}, no chair device open
                  </p>
                )}
              </div>
              {notApplied.length > 0 && onApplyNow && (
                <CrispButton
                  tone="line" disabled={busy}
                  onClick={() => {
                    if (applyKey === g.key) { setApplyKey(null); onApplyNow(g, notApplied.map((r) => r.id)); return; }
                    setApplyKey(g.key);
                    setTimeout(() => setApplyKey((k) => (k === g.key ? null : k)), 4000);
                  }}
                  style={applyKey === g.key ? { color: RED } : undefined}
                >
                  {applyKey === g.key ? 'Press again to confirm' : g.action === 'end' ? 'End it now' : 'Pause now'}
                </CrispButton>
              )}
              {withdrawable ? (
                <CrispButton
                  tone="line" disabled={busy}
                  onClick={() => {
                    if (confirming) { setConfirmKey(null); onDelete(g); return; }
                    setConfirmKey(g.key);
                    setTimeout(() => setConfirmKey((k) => (k === g.key ? null : k)), 4000);
                  }}
                  style={confirming ? { color: RED } : undefined}
                >
                  {busy ? 'Working…' : confirming ? 'Press again to confirm' : g.kind === 'actionable' ? 'Cancel' : 'Withdraw'}
                </CrispButton>
              ) : notApplied.length > 0 ? null : (
                <span style={{ fontSize: 14, fontWeight: 600, color: SOFT }}>{g.kind === 'actionable' ? 'Delivered' : 'Expired'}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
