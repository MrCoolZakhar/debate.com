'use client';

// Shared committee editor modal, extracted from manage/[slug]/committees/page.tsx
// so the organiser committees tab and the public conference page can share it.
// Exposes: CommitteeEditorModal (create + edit, with built-in type picker for the
// create flow), MonogramMedallion (fallback emblem), ModalOverlay (house modal
// backdrop) and sessionCommitteeClient (the header client a live room's RLS accepts).

import CrispButton from '@/components/CrispButton';
import { useState, useEffect, useCallback, useRef } from 'react';
import { X, UserPlus, Mail, Send } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { usePressCommitteesAvailable, pressAwareCommitteeType } from '@/lib/press';
import { CommitteeTypeChooser, CommitteeTypeEmoji, COMMITTEE_TYPE_TITLE } from '@/components/parliamentSetup';
import { getAuthedClient } from '@/lib/supabase-auth';
import { sessionClient } from '@/lib/sessionClient';
import { useAuth } from '@/components/AuthProvider';
import { getCountryByName } from '@/lib/countries';
import { entry, type CommitteePreset, type RosterEntry } from '@/components/ConferenceRosterPicker';
import {
  CommitteeIdentityPreview,
  EmblemChangeButton,
  CommitteeSetupFields,
  CommitteeSeatsStep,
  CommitteeMetaControls,
  SetupStep,
  SetupPrimaryButton,
  SetupGhostButton,
  committeeSetupPreview,
  committeeTypeAccent,
  COMMITTEE_TYPES,
  effectiveEmblem,
  resolveSeatArt,
  rosterModeOf,
  seatNounsOf,
  COMMITTEE_TYPE_LABEL,
  type CommitteeType,
  type CommitteeSetupDraft,
  type DelegationSize,
  draftDelegationSize,
} from '@/components/committeeSetupKit';
import { resolveSeatGroup, seatsWithMovedGroup, syncSeatGroupsToRoom } from '@/lib/seatGroupSync';
import { type SlotGroup, parseGroups } from '@/lib/slotGroups';
import { uploadConferenceAsset } from '@/lib/conferenceAssets';
import { LogoCropModal } from '@/components/LogoCropModal';
import Portal from '@/components/Portal';
import Loader from '@/components/Loader';
import {
  sendChairInvite,
  findChairInviteRoleConflict,
  resendChairInvite,
  revokeChairInvite,
  setChairInviteTitle,
  setCommitteeChairTitle,
  pendingInviteName,
  type PendingChairInvite,
} from '@/lib/chairInvites';
import { ChairTitleChips, ChairTitleSelect } from '@/components/conferences/ChairTitlePicker';
import type { ChairTitle } from '@/lib/chairTitles';
import { DraftChairsSection, type DraftChairInvite } from '@/components/committeeSetup/DraftChairs';
import { queueEventEmail } from '@/lib/emailEvents';
import { friendlyError } from '@/lib/friendlyError';
import { normaliseCommitteeLanguage, DEFAULT_COMMITTEE_LANGUAGE } from '@/lib/committeeLanguage';
import { readLiveSeatUse, liveSeatUseLines, clearFloorOfSeats, type LiveSeatUse } from '@/lib/liveSeatRemoval';
import { notifyErr } from '@/lib/appNotify';
import { matchPresetEmblem } from '@/lib/presetNames';

// A seat's code: the country's code, else the seat's own name (characters, custom seats).
const seatCode = (name: string): string => getCountryByName(name)?.code ?? name;

// ── Design constants ──────────────────────────────────────────────────────────

const EASE = 'cubic-bezier(0.22,1,0.36,1)';

// `inputStyle` / `labelStyle` lived here until 23 Sep 2026. Every field in the
// editor now uses the shared kit (SETUP_INPUT_CLS / SetupLabel), so both were
// dead. ConferenceRosterPicker keeps its own copies for its own controls.

// ── Types ─────────────────────────────────────────────────────────────────────

// Committee type governs rostering: GA + Specialised roster by country slots;
// Crisis rosters free-text character names. Custom is the parliamentary type
// (Model EP, Lok Sabha, Commons, Congress, youth parliaments): free-text seats
// like Crisis, plus seat GROUPS with their own flags (src/lib/slotGroups.ts). Crisis and
// Custom take the character path, the other two fall through to countries.
//
// Declared in @/components/committeeSetupKit (23 Sep 2026) so the shared set-up
// surface can read them without importing this file back. Re-exported, so every
// existing `import { CommitteeType, COMMITTEE_TYPE_LABEL } from
// '@/components/CommitteeEditorModal'` keeps working.
export { COMMITTEE_TYPE_LABEL };
export type { CommitteeType };

export interface EditableCommittee {
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[] | null;
  difficulty: string;
  committee_type: string;
  session_id: string | null;
  logo_url: string | null;
  /** conference_committees.groups, raw. Optional: the editor fetches it itself. */
  groups?: unknown;
  /** conference_committees.working_language. Optional: the editor fetches it itself. */
  working_language?: string | null;
}

/** DRAFT MODE (24 Sep 2026, owner: "the committee creation in [the conference
 *  wizard] should be a pop-up, EXACTLY EXACTLY how it is on the organiser
 *  dashboard"). The creation wizard opens THIS modal, not a look-alike, before
 *  the conference exists. With `draft` set the modal never touches the
 *  database: Save hands the collected committee to `onSave` and closes, the
 *  edit flow starts from `draft.initial` instead of fetching slots, and the
 *  chairs section is the draft-mode twin DraftChairsSection (ChairsDock needs a
 *  committee id, which does not exist yet): it only COLLECTS `chairInvites`,
 *  and the wizard sends them after the committee is created (owner, 22 Nov
 *  2026). Everything else, the type chooser, the set-up card, the
 *  seat list, the emblem crop and upload (storage only, under the id the
 *  wizard minted), is the same code path the dashboard runs.
 *
 *  Without `draft` (every /manage and conference-page call site) nothing
 *  below behaves differently. */
export type { DraftChairInvite };
export interface CommitteeDraft extends CommitteeSetupDraft {
  type: CommitteeType;
  /** Chairs to invite by email once the committee exists (draft mode only). */
  chairInvites?: DraftChairInvite[];
}
export interface CommitteeDraftMode {
  /** null = add a new committee (opens on the type chooser); set = edit it. */
  initial: CommitteeDraft | null;
  /** Returns an error sentence to show in the modal, or null to accept and close. */
  onSave: (draft: CommitteeDraft) => string | null;
}
/** A new committee that opens already filled in (Peter, 22 Dec 2026): the same fields the
 *  name box fills when a suggestion is picked, so the type chooser is skipped. */
export interface CommitteeStart { type: CommitteeType; preset: CommitteePreset }

// ── Fallback emblem, gradient monogram disc with grain, matching the public card
// Moved to @/components/MonogramMedallion (23 Sep 2026) so the committee set-up
// kit can draw it without importing this file back. Re-exported so every
// existing `import { MonogramMedallion, medallionTone } from
// '@/components/CommitteeEditorModal'` keeps working.

import { MonogramMedallion, medallionTone, type MedallionTone } from '@/components/MonogramMedallion';
export { MonogramMedallion, medallionTone };
export type { MedallionTone };

// ── Shared modal overlay ──────────────────────────────────────────────────────
// Moved to @/components/ModalOverlay (background scroll lock + Escape + ARIA
// live there now, shared by every dialog in the app). Re-exported so the many
// existing `import { ModalOverlay } from '@/components/CommitteeEditorModal'`
// call sites keep working.

import { ModalOverlay, MODAL_PANEL_MAX_HEIGHT } from '@/components/ModalOverlay';
import { ConfirmModal } from '@/components/ConfirmModal';
export { ModalOverlay, MODAL_PANEL_MAX_HEIGHT };

// ── Session minting ───────────────────────────────────────────────────────────

// ═══ WHICH CLIENT WRITES WHICH TABLE — READ THIS BEFORE ADDING A WRITE ═══════
//
// This file straddles two worlds. The CONFERENCE tables (conference_committees,
// committee_country_slots, conference_allocations, applications) are gated on
// `auth.uid()`, so the organiser's `getAuthedClient(token)` is the right client.
//
// The SESSION tables are NOT. `delegates`, `current_speaker` and UPDATEs to
// `committees` are gated purely on the session headers:
//     delegates        sess_ins    has_session_code(c) OR is_session_chair(c)
//                      sess_upd    is_session_chair(c) OR has_session_code(c)
//                      sess_del    is_session_chair(c)
//     current_speaker  sess_ins/upd/del   is_session_chair(c)
//     committees       sess_chair_update  is_session_chair(c)
// `has_session_code` reads the `x-session-code` header and `is_session_chair`
// reads `x-chair-suffix`. Neither looks at `auth.uid()`, so there is NO path an
// organiser's Authorization token can satisfy — and PostgREST reports an RLS
// mismatch on an UPDATE/DELETE as "0 rows changed", not as an error.
//
// That is exactly how this went unnoticed for two months: every delegates write
// from this editor was rejected, nothing threw, and chairs opening a committee
// created after the write gate landed found an EMPTY room.
//
// SO: any write to `delegates`, `current_speaker`, or `committees` from this
// file MUST go through `sessionClient(sessionCode, chairJoinSuffix)`, and MUST
// check `error` and surface it. `sessionCode` is `committees.code`; the suffix
// is `committees.settings.chairJoinSuffix` (see `sessionCommitteeClient` below).
// ════════════════════════════════════════════════════════════════════════════

/** Look up a minted session's code + chair suffix and return the header-carrying
 *  client that its RLS policies actually accept. Reads go through the organiser's
 *  client (committees.sess_select is `true`); only the WRITE needs the headers.
 *  Fetched once per save, not once per row.
 *
 *  `missing: true` distinguishes "the session row is already gone" from every
 *  other failure. A caller that is DELETING the session treats that as work
 *  already done; a caller that is UPDATING it treats it as an error like any
 *  other. Do not collapse the two — the committees page would otherwise refuse
 *  forever to delete a conference committee whose session row no longer exists.
 *
 *  Exported because the committees page deletes the live session and must use
 *  the same lookup: there is exactly one place that knows how to build a client
 *  RLS accepts, and a second copy would drift. */
export async function sessionCommitteeClient(
  supabase: ReturnType<typeof getAuthedClient>,
  sessionId: string,
): Promise<{ client: ReturnType<typeof sessionClient>; settings: Record<string, unknown>; topic: string | null } | { error: string; missing?: boolean }> {
  const { data, error } = await supabase
    .from('committees')
    .select('code, settings, topic')
    .eq('id', sessionId)
    .maybeSingle();
  if (error) { console.error('[committee-editor]', error); return { error: 'the live session could not be read' }; }
  if (!data?.code) return { error: 'the live session row is missing', missing: true };
  const settings = (data.settings as Record<string, unknown> | null) ?? {};
  const suffix = settings.chairJoinSuffix;
  // The suffix is the only credential `is_session_chair` accepts. Without it
  // deletes and committees updates are rejected, so refuse rather than half-write.
  if (typeof suffix !== 'string' || !suffix) {
    return { error: 'the live session has no chair password, so it cannot be updated' };
  }
  // `settings` and `topic` ride along because the organiser re-sync needs the
  // chair's agenda choice from them. Read-only; never write settings back.
  return { client: sessionClient(data.code as string, suffix, { timeout: false }), settings, topic: (data.topic as string | null) ?? null };
}

// The client-side mint (`mintConferenceSession`) is gone (owner, 23 Oct 2026). A new
// committee's live room comes from `start_my_chair_session` in `doCreate` below: one
// transaction, so a room can never exist unlinked.

// ── ChairsDock (side popover, docked outside the main editor modal) ───────────
// A small distinct panel showing the committee's seated chairs (avatars), plus
// entry points to add an accepted applicant or invite a chair by email. Reuses
// the existing chair flow: the create_chair_invite RPC via sendChairInvite, and
// the chair_user_ids append the committees page assigns with.

interface DisplayChair { name: string; avatar_url: string | null; title?: string | null }
interface ChairApplicant {
  id: string;
  user_id: string;
  assigned_committee_id: string | null;
  profiles: { display_name: string; email: string; avatar_url: string | null } | null;
}

function ChairsDock({ conferenceId, committeeId, committeeName }: {
  conferenceId: string;
  committeeId: string;
  committeeName: string;
}) {
  const { session } = useAuth();
  const [chairs, setChairs] = useState<DisplayChair[] | null>(null);
  const [chairIds, setChairIds] = useState<string[]>([]);
  // Invited, not yet accepted. A separate table from the seated dais on
  // purpose — see the note on PendingChairInvite in @/lib/chairInvites. This is
  // an organiser surface, so it shows them; the public page never does.
  const [invites, setInvites] = useState<PendingChairInvite[]>([]);
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [applicants, setApplicants] = useState<ChairApplicant[] | null>(null);
  const [email, setEmail] = useState('');
  // Display-only title for the next invite (src/lib/chairTitles.ts).
  const [inviteTitle, setInviteTitle] = useState<ChairTitle | null>(null);
  const [titleBusy, setTitleBusy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  // Two-roles warning, through the shared ConfirmModal (prompt 144).
  const [roleConflict, setRoleConflict] = useState<{ displayName: string; role: string; email: string } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const [{ data }, { data: inviteRows }] = await Promise.all([
      supabase
        .from('conference_committees')
        .select('display_chairs, chair_user_ids')
        .eq('id', committeeId)
        .single(),
      // Scoped to this committee rather than going through
      // fetchPendingChairInvites (conference-wide): the dock only ever renders
      // one dais, and it does not receive the conference's committee list.
      supabase
        .from('conference_chair_invites')
        .select('id, committee_id, email, invited_name, title, profiles (display_name, avatar_url)')
        .eq('committee_id', committeeId)
        .eq('status', 'pending'),
    ]);
    setChairs(((data?.display_chairs as DisplayChair[] | null) ?? []));
    setChairIds(((data?.chair_user_ids as string[] | null) ?? []));
    setInvites((inviteRows ?? []) as unknown as PendingChairInvite[]);
  }, [session, committeeId]);

  // Resend / withdraw, the same two actions the committees grid offers on a
  // pending face. Resend reuses the existing invite row and its token.
  async function handleResend(invite: PendingChairInvite) {
    if (!session || inviteBusyId) return;
    setInviteBusyId(invite.id); setErr(''); setNote('');
    const supabase = getAuthedClient(session.access_token);
    const res = await resendChairInvite(supabase, { conferenceId, committeeId, committeeName, email: invite.email });
    setInviteBusyId(null);
    if (!res.ok) { setErr(res.error ?? 'Could not resend that invite.'); return; }
    setNote(`Invite resent to ${pendingInviteName(invite)}.`);
  }

  async function handleRevoke(invite: PendingChairInvite) {
    if (!session || inviteBusyId) return;
    const label = pendingInviteName(invite);
    setInviteBusyId(invite.id); setErr(''); setNote('');
    // Optimistic: the pending row goes at once and returns if the write fails.
    setInvites(prev => prev.filter(i => i.id !== invite.id));
    const supabase = getAuthedClient(session.access_token);
    const ok = await revokeChairInvite(supabase, invite.id);
    setInviteBusyId(null);
    if (!ok) {
      setInvites(prev => (prev.some(i => i.id === invite.id) ? prev : [...prev, invite]));
      setErr(`Could not remove the invite to ${label}.`);
      return;
    }
    setNote(`Invite to ${label} removed.`);
  }

  // Titles are labels only (no permission). Optimistic, then put back on a
  // refused write. A seated chair's title goes through the organiser-gated
  // RPC; a pending invite's title is a row-counted update of the invite.
  async function changeChairTitle(index: number, title: ChairTitle | null) {
    const userId = chairIds.length === (chairs ?? []).length ? chairIds[index] : undefined;
    if (!session || !userId || !chairs || titleBusy) return;
    const prev = chairs;
    setErr(''); setNote(''); setTitleBusy(userId);
    setChairs(chairs.map((c, i) => (i === index ? { ...c, title } : c)));
    const res = await setCommitteeChairTitle(getAuthedClient(session.access_token), committeeId, userId, title);
    setTitleBusy(null);
    if (!res.ok) { setChairs(prev); setErr(res.error ?? 'Could not change that title. Try again.'); }
  }

  async function changeInviteTitle(inv: PendingChairInvite, title: ChairTitle | null) {
    if (!session || titleBusy) return;
    setErr(''); setNote(''); setTitleBusy(inv.id);
    setInvites(prev => prev.map(i => (i.id === inv.id ? { ...i, title } : i)));
    const ok = await setChairInviteTitle(getAuthedClient(session.access_token), inv.id, title);
    setTitleBusy(null);
    if (!ok) {
      setInvites(prev => prev.map(i => (i.id === inv.id ? { ...i, title: inv.title ?? null } : i)));
      setErr(`Could not change the title for ${pendingInviteName(inv)}. They may have just accepted; reopen this committee to see.`);
    }
  }

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  useEffect(() => {
    if (!expanded || !session || applicants !== null) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data } = await supabase
        .from('applications')
        .select('id, user_id, assigned_committee_id, profiles (display_name, email, avatar_url)')
        .eq('conference_id', conferenceId)
        .eq('role', 'chair')
        .in('status', ['accepted', 'assigned']);
      if (!cancelled) setApplicants((data ?? []) as unknown as ChairApplicant[]);
    })();
    return () => { cancelled = true; };
  }, [expanded, session, applicants, conferenceId]);

  async function doSend(em: string) {
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const res = await sendChairInvite(supabase, { conferenceId, committeeId, committeeName, email: em, title: inviteTitle });
    if (!res.ok) { setErr(res.error ?? 'Could not invite that chair.'); return; }
    setNote(`Invited ${res.invitedName ?? em}.`);
    setEmail('');
    setInviteTitle(null);
    load();
  }

  async function invite() {
    const em = email.trim();
    if (!em || !session) return;
    setBusy(true); setErr(''); setNote('');
    const supabase = getAuthedClient(session.access_token);

    // Two-roles warning: this email already holds an active application in
    // another role, confirm before giving them a second one.
    const conflict = await findChairInviteRoleConflict(supabase, conferenceId, em);
    if (conflict === 'unchecked') {
      setBusy(false);
      setErr('Could not check their other applications. Please try again.');
      return;
    }
    if (conflict) {
      setBusy(false);
      setRoleConflict({ ...conflict, email: em });
      return;
    }

    await doSend(em);
    setBusy(false);
  }

  async function handleProceedRoleConflict() {
    if (!roleConflict || confirmBusy) return;
    setConfirmBusy(true);
    await doSend(roleConflict.email);
    setConfirmBusy(false);
    setRoleConflict(null);
  }

  async function assign(app: ChairApplicant) {
    if (!session || chairIds.includes(app.user_id)) return;
    setBusy(true); setErr(''); setNote('');
    const supabase = getAuthedClient(session.access_token);
    const nextIds = Array.from(new Set([...chairIds, app.user_id]));
    const { data: seated, error } = await supabase.from('conference_committees').update({ chair_user_ids: nextIds }).eq('id', committeeId).select('id');
    if (error || !seated?.length) { setBusy(false); setErr('Could not add that chair.'); return; }
    const { data: marked, error: appError } = await supabase.from('applications').update({ status: 'assigned', assigned_committee_id: committeeId, decided_by: session.user.id, decided_at: new Date().toISOString() }).eq('id', app.id).select('id');
    if (appError || !marked?.length) {
      setChairIds(nextIds); setBusy(false);
      setErr(`${app.profiles?.display_name ?? 'The chair'} is on the committee, but their application still says accepted, so no email went out.`);
      load();
      return;
    }
    // The guard at the top of this function already ensures app.user_id
    // wasn't already seated, so every call here is a genuinely new chair.
    queueEventEmail(supabase, conferenceId, 'chair_assigned', [app.id]);
    setChairIds(nextIds);
    setApplicants((prev) => prev ? prev.filter((a) => a.id !== app.id) : prev);
    setBusy(false);
    setNote(`Added ${app.profiles?.display_name ?? 'chair'}.`);
    load();
  }

  const visibleApplicants = (applicants ?? []).filter((a) => !chairIds.includes(a.user_id));

  return (
    <div
      className="mt-4 flex flex-col pt-3"
      style={{ boxShadow: 'inset 0 1px 0 rgba(27,56,40,0.08)' }}
    >
      <SetupStep step={3} id={`ced-chairs-${committeeId}`} title="Chairs" />

      <div className="flex flex-col gap-2 pb-3">
        {chairs === null ? (
          <div className="flex justify-center py-4"><div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} /></div>
        ) : chairs.length === 0 && invites.length === 0 ? (
          /* Guarded on BOTH lists. On `chairs` alone this printed "No chairs
             seated yet" directly above the pending invitee rendered a few
             lines below, so a dais with an invite out read as empty. */
          <p className="text-[11px]" style={{ color: '#9A8A78', fontFamily: OUTFIT, lineHeight: 1.45 }}>No chairs yet.</p>
        ) : (
          chairs.map((c, i) => (
            <div key={i} className="flex items-center gap-2.5">
              {c.avatar_url ? (
                <img src={c.avatar_url} alt={c.name} style={{ width: 28, height: 28, borderRadius: '9999px', objectFit: 'cover', backgroundColor: '#EDE7D8', flexShrink: 0 }} />
              ) : (
                <span className="flex items-center justify-center flex-shrink-0" style={{ width: 28, height: 28, borderRadius: '9999px', backgroundColor: '#1B3828', color: '#EED98A', fontSize: 11, fontWeight: 700, fontFamily: OUTFIT }}>{c.name.charAt(0)}</span>
              )}
              <span className="text-[12.5px] [overflow-wrap:anywhere] min-w-0 flex-1" style={{ color: '#1C1410', fontFamily: OUTFIT }}>{c.name}</span>
              {chairIds.length === chairs.length && (
                <ChairTitleSelect
                  value={c.title}
                  label={`Title for ${c.name}`}
                  disabled={titleBusy !== null}
                  onChange={(t) => changeChairTitle(i, t)}
                />
              )}
            </div>
          ))
        )}

        {/* Invitees sit IN the chair list, not under a divider below it. An
            invited chair is already part of this dais as far as the
            secretariat is concerned, just not confirmed, and separating them
            made a committee with an invite out look chairless. Greyed, with
            the badge carrying the reason, and both actions kept: send the
            email again, or take it back. */}
        {invites.length > 0 && (
          <div className="flex flex-col gap-2">
            {invites.map((inv) => {
              const label = pendingInviteName(inv);
              const busy = inviteBusyId === inv.id;
              return (
                <div key={inv.id} className="flex items-center gap-2">
                  <span className="relative flex-shrink-0" style={{ lineHeight: 0 }}>
                    {inv.profiles?.avatar_url ? (
                      <img src={inv.profiles.avatar_url} alt="" style={{ width: 28, height: 28, borderRadius: '9999px', objectFit: 'cover', backgroundColor: '#EDE7D8', opacity: 0.62 }} />
                    ) : (
                      <span className="flex items-center justify-center" style={{ width: 28, height: 28, borderRadius: '9999px', backgroundColor: 'rgba(27,56,40,0.10)', color: '#7A5A10', fontSize: 11, fontWeight: 700, fontFamily: OUTFIT }}>{label.charAt(0).toUpperCase()}</span>
                    )}
                    <span aria-hidden className="absolute inset-0 pointer-events-none" style={{ borderRadius: 9999, border: '1.5px dashed #B6871F' }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-[12px] [overflow-wrap:anywhere]" style={{ display: 'block', color: '#1C1410', fontFamily: OUTFIT, fontWeight: 600 }} title={inv.email}>{label}</span>
                    <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 8.5, fontWeight: 800, letterSpacing: '0.12em', color: '#7A5A10' }}>PENDING</span>
                  </span>
                  <ChairTitleSelect
                    value={inv.title}
                    label={`Title for ${label}`}
                    disabled={titleBusy !== null}
                    onChange={(t) => changeInviteTitle(inv, t)}
                  />
                  <button
                    onClick={() => handleResend(inv)}
                    disabled={busy}
                    title={`Resend the invite to ${label}`}
                    aria-label={`Resend the invite to ${label}`}
                    className="focus:outline-none flex-shrink-0"
                    style={{ color: busy ? '#C4B9A6' : '#1B3828', background: 'none', border: 'none', cursor: busy ? 'default' : 'pointer', lineHeight: 0 }}
                  >
                    <Send size={13} />
                  </button>
                  <button
                    onClick={() => handleRevoke(inv)}
                    disabled={busy}
                    title={`Remove the invite to ${label}`}
                    aria-label={`Remove the invite to ${label}`}
                    className="focus:outline-none flex-shrink-0"
                    style={{ color: busy ? '#C4B9A6' : '#9A8A78', background: 'none', border: 'none', cursor: busy ? 'default' : 'pointer', lineHeight: 0 }}
                    onMouseEnter={e => { if (!busy) (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
                    onMouseLeave={e => { if (!busy) (e.currentTarget as HTMLElement).style.color = '#9A8A78'; }}
                  >
                    <X size={13} strokeWidth={2.4} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        {!expanded ? (
          <button
            onClick={() => setExpanded(true)}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold text-[11px] focus:outline-none"
            style={{ border: '1.5px solid #1B3828', color: '#1B3828', backgroundColor: 'transparent', fontFamily: OUTFIT, fontSize: 12.5, cursor: 'pointer', transition: `background-color 200ms ${EASE}` }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.05)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
          >
            <UserPlus size={13} /> Add chair
          </button>
        ) : (
          <div className="flex flex-col gap-3 pt-3" style={{ borderTop: '1px solid #EDE7D8' }}>
            {/* Invite by email */}
            <div>
              <p style={{ margin: '0 0 6px 0', fontFamily: OUTFIT, fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', color: '#6B5F52' }}>INVITE BY EMAIL</p>
              <div className="flex gap-1.5">
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); invite(); } }}
                  placeholder="chair@example.com"
                  style={{ flex: 1, minWidth: 0, border: '1px solid #DDD4C0', borderRadius: 8, padding: '6px 9px', fontSize: 12, color: '#1C1410', backgroundColor: '#FAF8F3', outline: 'none', fontFamily: OUTFIT }}
                />
                <button
                  onClick={invite}
                  disabled={busy || !email.trim()}
                  className="gv-lift rounded-lg px-2.5 flex items-center justify-center focus:outline-none flex-shrink-0"
                  style={{ backgroundColor: busy || !email.trim() ? '#DDD4C0' : '#1B3828', color: busy || !email.trim() ? '#9A8A78' : '#EED98A', cursor: 'pointer' }}
                  title="Send invite"
                >
                  <Mail size={13} />
                </button>
              </div>
              <p style={{ margin: '8px 0 5px 0', fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 600, color: '#6B5F52' }}>
                Title on the dais <span style={{ fontWeight: 400, color: '#9A8A78' }}>(optional, display only)</span>
              </p>
              <ChairTitleChips value={inviteTitle} onChange={setInviteTitle} disabled={busy} />
              <p className="text-[10.5px] mt-1.5" style={{ color: '#9A8A78', fontFamily: OUTFIT, lineHeight: 1.45 }}>
                We&apos;ll email them an invite. No Gavelling account yet? They can make one from the email.
              </p>
            </div>
            {/* Accepted applicants to seat */}
            <div>
              <p style={{ margin: '0 0 6px 0', fontFamily: OUTFIT, fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', color: '#6B5F52' }}>ACCEPTED APPLICANTS</p>
              {applicants === null ? (
                <div className="flex justify-center py-3"><div className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} /></div>
              ) : visibleApplicants.length === 0 ? (
                <p className="text-[11px]" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>None available.</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {visibleApplicants.map((app) => (
                    <button
                      key={app.id}
                      onClick={() => assign(app)}
                      disabled={busy}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left focus:outline-none"
                      style={{ border: '1px solid #EDE7D8', backgroundColor: 'rgba(237,231,216,0.3)', cursor: 'pointer' }}
                      title={`Add ${app.profiles?.display_name ?? 'chair'}`}
                    >
                      {app.profiles?.avatar_url ? (
                        <img src={app.profiles.avatar_url} alt="" style={{ width: 22, height: 22, borderRadius: '9999px', objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <span className="flex items-center justify-center flex-shrink-0" style={{ width: 22, height: 22, borderRadius: '9999px', backgroundColor: '#1B3828', color: '#EED98A', fontSize: 10, fontWeight: 700, fontFamily: OUTFIT }}>{(app.profiles?.display_name ?? '?').charAt(0)}</span>
                      )}
                      <span className="text-[11.5px] [overflow-wrap:anywhere] flex-1 min-w-0" style={{ color: '#1C1410', fontFamily: OUTFIT }}>{app.profiles?.display_name ?? 'Unknown'}</span>
                      <UserPlus size={12} style={{ color: '#1B3828', flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {note && <p className="text-[10.5px] mt-2" style={{ color: '#2A5A3C', fontFamily: OUTFIT }}>{note}</p>}
        {err && <p className="text-[10.5px] mt-2" style={{ color: '#8B2020', fontFamily: OUTFIT }}>{err}</p>}
      </div>
      {roleConflict && (
        <ConfirmModal
          title="This Person Already Holds a Role"
          body={<>{roleConflict.displayName} already has an active {roleConflict.role.replace(/-/g, ' ')} application at this conference. Accepting this chair invite will give them two roles.</>}
          confirmLabel="Invite anyway"
          loading={confirmBusy}
          onConfirm={() => { void handleProceedRoleConflict(); }}
          onCancel={() => { if (!confirmBusy) setRoleConflict(null); }}
        />
      )}
    </div>
  );
}

// ── CommitteeEditor (create + edit) ───────────────────────────────────────────

// ── Fewer delegates per country: keep everyone who still fits ──────────────
// Seats of a country are equal, so lowering the size only removes the people a
// country cannot hold any more. Before that, anyone sitting above the new size
// moves down into a free place of the same country (owner, 3 Dec 2026).

type SeatedRow = { id: string; country_code: string; seat: number | null };

function groupByCountry(rows: SeatedRow[]): Map<string, SeatedRow[]> {
  const m = new Map<string, SeatedRow[]>();
  for (const r of rows) {
    const list = m.get(r.country_code) ?? [];
    list.push(r);
    m.set(r.country_code, list);
  }
  return m;
}

/** How many people lose their seat when every country holds at most `size`. */
function seatOverflow(rows: SeatedRow[], size: number): number {
  let n = 0;
  for (const list of groupByCountry(rows).values()) n += Math.max(0, list.length - size);
  return n;
}

/** Moves allocations above `size` into free places at or below it, per country.
 *  Verified writes; false when one did not land. Those still above `size` afterwards
 *  are the overflow the caller removes. */
async function compactSeats(supabase: ReturnType<typeof getAuthedClient>, committeeId: string, size: number): Promise<boolean> {
  const { data, error } = await supabase
    .from('conference_allocations')
    .select('id, country_code, seat')
    .eq('conference_committee_id', committeeId);
  if (error) return false;
  for (const list of groupByCountry((data ?? []) as SeatedRow[]).values()) {
    const taken = new Set(list.map(r => r.seat ?? 1));
    const free: number[] = [];
    for (let n = 1; n <= size; n++) if (!taken.has(n)) free.push(n);
    const above = list.filter(r => (r.seat ?? 1) > size).sort((a, b) => (a.seat ?? 1) - (b.seat ?? 1));
    for (const r of above) {
      const to = free.shift();
      if (to === undefined) break;
      const { data: upd, error: uErr } = await supabase.from('conference_allocations')
        .update({ seat: to }).eq('id', r.id).select('id');
      if (uErr || !upd || upd.length !== 1) return false;
    }
  }
  return true;
}

function CommitteeEditor({ conferenceId, committeeType, existing, initialRoster, initialDelegationSize = 1, initialGroups, initialLanguage = null, onClose, onSaved, draftMode, startPreset = null }: {
  conferenceId: string;
  startPreset?: CommitteePreset | null;
  /** See CommitteeDraftMode. Undefined on every database-backed call site. */
  draftMode?: CommitteeDraftMode;
  committeeType: CommitteeType;
  existing?: EditableCommittee | null;
  initialRoster?: RosterEntry[];
  initialDelegationSize?: number;
  initialGroups?: SlotGroup[];
  initialLanguage?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { session } = useAuth();
  const draftInitial = draftMode?.initial ?? null;
  const isEdit = !!existing || !!draftInitial;
  const effectiveType = existing ? existing.committee_type : committeeType;
  const isCustom = effectiveType === 'custom';
  // A suggested body whose emblem the name does not find by itself (ECOFIN) brings its own.
  const startEmblem = startPreset && !matchPresetEmblem(startPreset.name, startPreset.acronym) ? startPreset.logoPath : null;
  const [name, setName] = useState(existing?.name ?? draftInitial?.name ?? startPreset?.name ?? '');
  const [abbreviation, setAbbreviation] = useState(existing?.abbreviation ?? draftInitial?.abbreviation ?? startPreset?.acronym ?? '');
  const [topics, setTopics] = useState<string[]>(existing?.topics ?? draftInitial?.topics ?? []);
  const [difficulty, setDifficulty] = useState(existing?.difficulty ?? draftInitial?.difficulty ?? 'intermediate');
  // conference_committees.working_language (src/lib/committeeLanguage.ts).
  // English unless the committee already has a language (owner, 23 Sep 2026:
  // "Language selection by default should be English"). An existing row with
  // none shows English preselected, and saving writes it.
  const [workingLanguage, setWorkingLanguage] = useState<string | null>(initialLanguage ?? DEFAULT_COMMITTEE_LANGUAGE);
  const [roster, setRoster] = useState<RosterEntry[]>(initialRoster ?? []);
  const [baselineRoster] = useState<RosterEntry[]>(initialRoster ?? []);
  // Seat groups (custom committees). Persisted whole into
  // conference_committees.groups; a slot references one by group_id.
  const [groups, setGroups] = useState<SlotGroup[]>(initialGroups ?? []);
  // The groups this committee was opened with, frozen at mount like
  // baselineRoster. Needed to tell whether a GROUP's flag changed during the
  // edit: that moves the art of every seat in it without touching any seat row.
  const [baselineGroups] = useState<SlotGroup[]>(initialGroups ?? []);
  // Committee-level toggle: off = every country/character seats one delegate
  // (delegation_size 1, today's behavior), on = every slot seats two. No
  // per-country control: this single stepper (1, 2 or 3) drives every slot's size.
  const [delegationSize, setDelegationSize] = useState<DelegationSize>(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
  const [pendingRemovalCount, setPendingRemovalCount] = useState<number | null>(null);
  // Lowering the delegates per country is destructive when the seats above the
  // new size are occupied: count of affected delegates, shown in the danger confirm.
  const [pendingDoubleOffCount, setPendingDoubleOffCount] = useState<number | null>(null);
  // Removed seats that are in use in the live room: the sentences shown in place above
  // Save, and whether double delegation was already confirmed off on the way here.
  const [liveRemoval, setLiveRemoval] = useState<{ lines: string[]; forceDoubleOff: boolean } | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(existing?.logo_url ?? draftInitial?.logoUrl ?? startEmblem);
  const [logoUploading, setLogoUploading] = useState(false);
  // Once the organiser uploads, clears, or picks an emblem, we stop auto-filling
  // the default from the name. An existing committee that already has an emblem
  // counts as manually set.
  const [emblemManuallySet, setEmblemManuallySet] = useState<boolean>(draftInitial ? draftInitial.emblemManuallySet : !!(existing?.logo_url ?? startEmblem));
  // The picked file, held while the organiser frames it in LogoCropModal — the
  // same drag-to-fit step the conference logo upload uses. Nothing is uploaded
  // until they save the crop.
  const [emblemCropFile, setEmblemCropFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Set when a create partially succeeded (committee written, live session not
  // furnished). Save is locked afterwards so a retry cannot mint a duplicate
  // committee on top of the one that already exists.
  const [createHalted, setCreateHalted] = useState(false);
  // A selected preset can force the roster path (ICC/ICJ/Crisis/HoC/Senate/Press
  // roster free-text seats even under a non-crisis type). Null → fall back to the
  // committee_type default. Cleared to 'country'/'character' on preset select.
  const [presetRosterMode, setPresetRosterMode] = useState<'country' | 'character' | null>(draftInitial?.presetRosterMode ?? (startPreset ? startPreset.rosterMode ?? 'country' : null));
  // Draft mode only: the chairs to invite once the committee exists, and
  // whether the email field holds an address that was typed but not added.
  const [chairInvites, setChairInvites] = useState<DraftChairInvite[]>(draftInitial?.chairInvites ?? []);
  const chairTypingRef = useRef(false);
  const onChairTyping = useCallback((typing: boolean) => { chairTypingRef.current = typing; }, []);

  // ── THE SHARED DRAFT ────────────────────────────────────────────────────────
  // One view of this editor's own useStates, in the shape the shared set-up
  // surface speaks (`CommitteeSetupFields`, used identically by the creation
  // wizard). `patchDraft` fans a partial patch back out to the setters, so every
  // existing write path — doCreate, doEdit, the destructive confirms, the
  // baselines — is untouched and still reads the individual pieces of state.
  const draft: CommitteeSetupDraft = {
    name, abbreviation, topics, difficulty,
    roster, groups, delegationSize,
    logoUrl, emblemManuallySet, presetRosterMode,
    workingLanguage,
  };
  const patchDraft = (p: Partial<CommitteeSetupDraft>) => {
    if (p.name !== undefined) setName(p.name);
    if (p.abbreviation !== undefined) setAbbreviation(p.abbreviation);
    if (p.topics !== undefined) setTopics(p.topics);
    if (p.difficulty !== undefined) setDifficulty(p.difficulty);
    if (p.roster !== undefined) setRoster(p.roster);
    if (p.groups !== undefined) setGroups(p.groups);
    if (p.delegationSize !== undefined) setDelegationSize(p.delegationSize);
    if (p.logoUrl !== undefined) setLogoUrl(p.logoUrl);
    if (p.emblemManuallySet !== undefined) setEmblemManuallySet(p.emblemManuallySet);
    if (p.presetRosterMode !== undefined) setPresetRosterMode(p.presetRosterMode);
    if (p.workingLanguage !== undefined) setWorkingLanguage(p.workingLanguage);
  };

  const rosterMode = rosterModeOf(draft, effectiveType as CommitteeType);
  const isCharacterRoster = rosterMode === 'character';
  const { noun: seatNoun, plural: seatNounPlural } = seatNounsOf(effectiveType as CommitteeType, isCharacterRoster);

  // The live identity, the acronym suggestion and the emblem, all derived once
  // by the shared helper so the editor, the wizard and the saved row cannot
  // disagree. `previewEmblem` is what `logo_url` is written from: the
  // organiser's own choice, else whatever `matchPresetEmblem` resolves from the
  // name and acronym. It used to be an EFFECT that wrote `logoUrl` on every
  // keystroke (a cascading-render setState-in-effect that could also disagree
  // with what was about to be saved); it is a pure derivation now.
  const { primary: previewPrimary, secondary: previewSecondary, acronym: previewAcronym } = committeeSetupPreview(draft);
  const previewEmblem = effectiveEmblem(draft);

  // Committee type as an icon beside a plain word (no status pills, CLAUDE.md §8).
  const typeAccent = committeeTypeAccent(effectiveType as CommitteeType);

  // Mirrors the conference logo upload in manage/[slug]/settings, same bucket, own
  // folder — including the LogoCropModal step in front of it, so a committee emblem
  // is framed exactly the way a conference logo is. What arrives here is therefore
  // always the crop tool's flattened 512×512 transparent PNG.
  async function handleEmblemUpload(file: File) {
    if (!session) return;
    setLogoUploading(true); setError('');
    const supabase = getAuthedClient(session.access_token);
    // `uploadConferenceAsset` is the ONE upload path (23 Sep 2026): same bucket
    // and folder as before, plus the 5MB guard and the client-side downscale the
    // conference logo already used. What arrives here is the crop tool's
    // flattened 512x512 transparent PNG, so the downscale is a no-op.
    const res = await uploadConferenceAsset(supabase, 'committee-emblems', conferenceId, file);
    if (res.url === undefined) { setError(res.error ?? 'Upload failed.'); setLogoUploading(false); return; }
    setLogoUrl(res.url);
    setEmblemManuallySet(true);
    setLogoUploading(false);
  }

  // Seat and group flags. Same bucket, their own folders; uploadConferenceAsset
  // downsizes to 512px PNG on the client first. Resolves to the public URL, or
  // null after surfacing the error in the editor's own error line.
  const handleFlagUpload = useCallback(async (file: File, kind: 'seat' | 'group'): Promise<string | null> => {
    if (!session) return null;
    const supabase = getAuthedClient(session.access_token);
    const res = await uploadConferenceAsset(supabase, kind === 'group' ? 'group-logos' : 'seat-logos', conferenceId, file);
    if (res.url === undefined) { setError(res.error ?? 'Upload failed.'); return null; }
    setError('');
    return res.url;
  }, [session, conferenceId]);

  // A slot only keeps a group_id that still names a live group.
  const validGroupId = (id: string | null | undefined): string | null =>
    id && groups.some((g) => g.id === id) ? id : null;

  // What a seat actually shows: its own flag, else its group's flag, else
  // nothing (the session falls back to the country flag on its own).
  //
  // ART IS RESOLVED HERE, AT WRITE TIME, and copied onto delegates.logo_url.
  // It cannot be resolved when the session renders: the session client is
  // anonymous, and committee_country_slots / conference_committees.groups are
  // not readable by it for a private conference. So a seat that inherits its
  // party's flag would render nothing on the floor. The organiser's client,
  // which has both in hand, does the resolving and stores the answer.
  //
  // `gs` is passed in rather than read from state so the same rule can be run
  // against the baseline groups to work out what a seat used to show.
  const resolvedSeatArt = (
    r: { name: string; logoUrl?: string | null; groupId?: string | null },
    gs: SlotGroup[],
  ): string | null => resolveSeatArt(r, gs, isCustom);

  // The topic draft and its error moved INTO the shared set-up surface
  // (CommitteeSetupFields, 23 Sep 2026): they are local to that control and
  // nothing else in this file read them.

  async function doCreate(supabase: ReturnType<typeof getAuthedClient>): Promise<boolean> {
    const { data: created, error: err } = await supabase.from('conference_committees').insert({
      conference_id: conferenceId,
      name: name.trim(),
      abbreviation: abbreviation.trim() || null,
      topics,
      difficulty,
      committee_type: pressAwareCommitteeType(committeeType, name, abbreviation),
      total_slots: roster.length,
      notification_email: null,
      logo_url: previewEmblem,
      delegation_size: delegationSize,
      groups: isCustom ? groups : [],
      working_language: normaliseCommitteeLanguage(workingLanguage) ?? DEFAULT_COMMITTEE_LANGUAGE,
    }).select('id').single();
    if (err || !created) { setError(friendlyError(err, "Couldn't create the committee. Please try again.")); return false; }
    // The seats go in FIRST: `start_my_chair_session` seats the room from these rows.
    // Checked, because a refused insert used to pass silently and the room came up empty.
    const { error: slotErr } = await supabase.from('committee_country_slots').insert(
      roster.map((r) => ({
        conference_committee_id: created.id,
        country_code: getCountryByName(r.name)?.code ?? r.name,
        country_name: r.name,
        delegation_size: delegationSize,
        importance: r.importance,
        is_observer: !!r.isObserver,
        logo_url: r.logoUrl ?? null,
        group_id: isCustom ? validGroupId(r.groupId) : null,
      }))
    );
    if (slotErr) console.error('[committee-editor] seats', slotErr);

    // THE LIVE ROOM, through the database (owner, 23 Oct 2026). `start_my_chair_session`
    // mints the room, its current_speaker row and its seats and links it back to this
    // committee in ONE transaction under the committee's own lock, so a room can never
    // exist unlinked (the client mint this replaced was four separate writes, its result
    // was never checked, and about a hundred unlinked open rooms were the cost). Idempotent:
    // a second call hands back the same room. Called after the seats, never from an effect.
    const halt = (why: string) => {
      // The committee itself exists, so saving again would duplicate it: the only sane
      // next action is Close. Its chair can start the room from their page.
      setCreateHalted(true);
      setError(`"${name.trim()}" was created, but ${why}. Close this dialog. Its chair can start the room from their page with "Start your committee room", or delete and re-add the committee.`);
      return false;
    };
    if (slotErr) return halt('its places were not saved, so its live room was not started');
    type StartAnswer = { ok?: boolean; code?: string; session_id?: string; message?: string };
    const started: StartAnswer | null = await (async () => {
      try {
        const { data, error: rpcErr } = await supabase.rpc('start_my_chair_session', { p_committee: created.id });
        if (rpcErr) console.error('[committee-editor] start_my_chair_session', rpcErr);
        return (data ?? null) as StartAnswer | null;
      } catch (e) {
        console.error('[committee-editor] start_my_chair_session', e);
        return null;
      }
    })();
    if (!started?.ok || !started.code || !started.session_id) {
      return halt(started?.message ? `its live room was not started (${started.message.replace(/\.$/, '')})` : 'its live room was not started');
    }

    // Seat art: the room is seated with each slot's OWN flag. A custom committee's seat
    // that shows its GROUP's flag (resolveSeatArt) is fixed up here, through the session
    // client, until the database resolves group art itself (scratch-conference-rooms.sql,
    // section C8; after that this finds nothing to write).
    const inherited = roster.filter((r) => resolvedSeatArt(r, groups) !== (r.logoUrl ?? null));
    if (inherited.length > 0) {
      const res = await sessionCommitteeClient(supabase, started.session_id);
      let artOk = !('error' in res);
      if (!('error' in res)) {
        const byArt = new Map<string | null, string[]>();
        for (const r of inherited) {
          const url = resolvedSeatArt(r, groups);
          byArt.set(url, [...(byArt.get(url) ?? []), r.name]);
        }
        for (const [url, names] of byArt) {
          const { error: artErr } = await res.client.from('delegates')
            .update({ logo_url: url })
            .eq('committee_id', started.session_id)
            .in('country', names);
          if (artErr) { artOk = false; console.error('[committee-editor] seat art', artErr); }
        }
      }
      // The committee and its room are fine; only some flags are missing on the floor.
      if (!artOk) notifyErr(`"${name.trim()}" was added, but some group flags did not reach its live room.`);
    }
    // Party colours and short names (K1): best effort, a separate write, skipped silently
    // while the columns do not exist (src/lib/seatGroupSync.ts).
    const grouped = roster.map((r) => ({ name: r.name, group: resolveSeatGroup(r, groups, isCustom) }));
    if (grouped.some((g) => g.group)) {
      const res = await sessionCommitteeClient(supabase, started.session_id);
      if (!('error' in res)) await syncSeatGroupsToRoom(res.client, started.session_id, grouped.filter((g) => g.group));
    }
    return true;
  }

  async function doEdit(supabase: ReturnType<typeof getAuthedClient>, forceRemoval: boolean, forceDoubleOff = false, forceLive = false): Promise<'ok' | 'needs_confirm_removal' | 'needs_confirm_double_off' | 'needs_confirm_live' | 'fail'> {
    const ex = existing!;
    // A seat renamed in place (the pencil) is a RENAME, never a removal: the seat
    // keeps its delegate, application and live-room row under the new name (owner,
    // 3 Nov 2026, after HultMUN's crisis delegates lost their characters to a
    // rename). A rename onto another saved seat's name or code stays remove + add.
    const renames = roster.flatMap((r) => {
      const from = r.origName;
      if (!from || from === r.name || !baselineRoster.some((b) => b.name === from)) return [];
      const others = baselineRoster.filter((b) => b.name !== from);
      const to = r.name.toLowerCase();
      const toCode = seatCode(r.name).toLowerCase();
      if (others.some((b) => b.name.toLowerCase() === to || seatCode(b.name).toLowerCase() === toCode)) return [];
      return [{ from, to: r.name }];
    });
    const renameTo = new Map(renames.map((x) => [x.from, x.to]));
    // The saved roster as it reads once the renames land: every diff below runs on it.
    const base = baselineRoster.map((b) => (renameTo.has(b.name) ? { ...b, name: renameTo.get(b.name)! } : b));
    const baseNames = base.map(r => r.name);
    const nextNames = roster.map(r => r.name);
    const baseTier = new Map(base.map(r => [r.name, r.importance]));
    const baseObs = new Map(base.map(r => [r.name, !!r.isObserver]));
    const baseLogo = new Map(base.map(r => [r.name, r.logoUrl ?? null]));
    const baseGroup = new Map(base.map(r => [r.name, r.groupId ?? null]));
    const added = roster.filter(r => !baseNames.includes(r.name));
    const removed = baseNames.filter(c => !nextNames.includes(c));
    // Rows kept across the edit whose importance tier the organiser changed.
    const retiered = roster.filter(r => baseTier.has(r.name) && baseTier.get(r.name) !== r.importance);
    // Rows kept across the edit whose observer flag the organiser toggled.
    const reobserved = roster.filter(r => baseObs.has(r.name) && baseObs.get(r.name) !== !!r.isObserver);
    // Rows kept across the edit whose flag or group changed. A group that was
    // removed in this edit reads as null here, so its seats are written back
    // ungrouped rather than pointing at an id that no longer exists.
    const rearted = roster.filter(r => baseLogo.has(r.name) && (
      baseLogo.get(r.name) !== (r.logoUrl ?? null) ||
      baseGroup.get(r.name) !== (isCustom ? validGroupId(r.groupId) : null)
    ));
    const sizeNow: number = initialDelegationSize;
    const turnedDoubleOn = delegationSize > sizeNow;
    const turnedDoubleOff = delegationSize < sizeNow;

    if (removed.length > 0 && !forceRemoval) {
      const { data: allocs, error: allocsError } = await supabase
        .from('conference_allocations')
        .select('id')
        .eq('conference_committee_id', ex.id)
        .in('country_name', removed);
      if (allocsError) { setError('Could not check who is allocated. Please try again.'); return 'fail'; }
      if ((allocs?.length ?? 0) > 0) {
        setPendingRemovalCount(allocs!.length);
        return 'needs_confirm_removal';
      }
    }

    // Lowering the delegates per country is destructive when the seats above the
    // new size are occupied: count and gate BEFORE any write, exactly like the
    // removal check above. Raising it only opens more seats, always safe.
    // Places are equal (owner, 3 Dec 2026), so only the people who do not fit
    // (more people on a country than the new size) lose their seat; the others
    // move down into free places first (seatOverflow / compactSeats).
    if (turnedDoubleOff && !forceDoubleOff) {
      const { data: seated, error: seatedError } = await supabase
        .from('conference_allocations')
        .select('id, country_code, seat')
        .eq('conference_committee_id', ex.id);
      if (seatedError) { setError('Could not check who is allocated. Please try again.'); return 'fail'; }
      const overflow = seatOverflow((seated ?? []) as SeatedRow[], delegationSize);
      if (overflow > 0) {
        setPendingDoubleOffCount(overflow);
        return 'needs_confirm_double_off';
      }
    }

    // A removed seat that is IN USE in the live room (speaking, waiting on a list, in an
    // open vote) is asked about first, in place above Save (owner, 23 Oct 2026: no ghost
    // speaker). Read before any write; a room that cannot be read is not a reason to block
    // the organiser, and the chair page clears a vanished floor holder on its own.
    let removedLive: LiveSeatUse | null = null;
    if (removed.length > 0 && ex.session_id) {
      removedLive = await readLiveSeatUse(ex.session_id, removed);
      const lines = removedLive ? liveSeatUseLines(removedLive) : [];
      if (!forceLive && lines.length > 0) {
        setLiveRemoval({ lines, forceDoubleOff });
        return 'needs_confirm_live';
      }
    }

    // ── The live-session mirror ───────────────────────────────────────────────
    // Everything this function writes to `delegates` and `committees` needs the
    // session headers, not the organiser's token (see the block comment at the
    // top of this file). One lookup per save, reused by every mirror write below.
    //
    // Session failures are COLLECTED rather than aborted on: the conference-side
    // tables are the source of truth and are written in a fixed order, so bailing
    // out halfway would leave slots and allocations inconsistent with each other.
    // They are reported together at the end, and the save returns 'fail' so the
    // organiser sees it instead of the modal closing on a half-applied change.
    const sessErrors: string[] = [];
    let sessDb: ReturnType<typeof sessionClient> | null = null;
    let sessSettings: Record<string, unknown> = {};
    let sessTopic: string | null = null;
    if (ex.session_id) {
      const res = await sessionCommitteeClient(supabase, ex.session_id);
      if ('error' in res) sessErrors.push(res.error);
      else { sessDb = res.client; sessSettings = res.settings; sessTopic = res.topic; }
    }
    const noteSess = (what: string, message: string) => {
      console.error('[committee-editor]', message);
      sessErrors.push(what);
    };

    // Renames first, so every later write by name finds the new name. Order per
    // seat: the slot (an allocation's code must match a slot), its allocations, the
    // assigned applications, then the live room.
    for (const { from, to } of renames) {
      const code = seatCode(to);
      const { data: sUpd, error: sErr } = await supabase.from('committee_country_slots')
        .update({ country_name: to, country_code: code })
        .eq('conference_committee_id', ex.id)
        .eq('country_name', from)
        .select('id');
      if (sErr || !sUpd || sUpd.length === 0) {
        if (sErr) console.error('[committee-editor] rename slot', sErr);
        setError(`Could not rename "${from}". Please try again.`);
        return 'fail';
      }
      const { error: aErr } = await supabase.from('conference_allocations')
        .update({ country_name: to, country_code: code })
        .eq('conference_committee_id', ex.id)
        .eq('country_name', from);
      if (aErr) {
        console.error('[committee-editor] rename allocations', aErr);
        setError(`"${from}" was renamed, but its delegate could not be moved with it. Please check Allocations.`);
        return 'fail';
      }
      const { error: apErr } = await supabase.from('applications')
        .update({ assigned_country_name: to, assigned_country_code: code })
        .eq('assigned_committee_id', ex.id)
        .eq('assigned_country_name', from);
      if (apErr) console.error('[committee-editor] rename applications', apErr);
      if (sessDb) {
        const { error: e } = await sessDb.from('delegates')
          .update({ country: to })
          .eq('committee_id', ex.session_id!)
          .eq('country', from);
        if (e) noteSess(`"${to}" still shows its old name in the live room`, e.message);
      }
    }

    if (removed.length > 0) {
      const { error: allocGone } = await supabase.from('conference_allocations').delete().eq('conference_committee_id', ex.id).in('country_name', removed);
      const { error: slotsGone } = allocGone ? { error: allocGone } : await supabase.from('committee_country_slots').delete().eq('conference_committee_id', ex.id).in('country_name', removed);
      if (slotsGone) { console.error('[committee-editor]', slotsGone); setError('Could not remove those places. Please try again.'); return 'fail'; }
      if (sessDb) {
        // A removed seat holding the floor leaves it FIRST, delegate_id and country together,
        // so the delete below never leaves a country on the floor with nobody behind it.
        if (removedLive && removedLive.speaking.length > 0) {
          const cleared = await clearFloorOfSeats(sessDb, ex.session_id!, removedLive.speaking.map((n) => ({
            name: n, delegateId: removedLive!.delegateIds[n] ?? null,
          })));
          if (!cleared) console.error('[committee-editor] the floor could not be cleared before removing its seat; the chair page clears it');
        }
        const { error: e } = await sessDb.from('delegates').delete().eq('committee_id', ex.session_id!).in('country', removed);
        if (e) noteSess(`${removed.length} removed ${removed.length === 1 ? 'place is' : 'places are'} still in the live room`, e.message);
      }
    }
    if (added.length > 0) {
      // Newly added countries always insert at the committee's current size.
      const { error: addError } = await supabase.from('committee_country_slots').insert(
        added.map((r) => ({
          conference_committee_id: ex.id,
          country_code: getCountryByName(r.name)?.code ?? r.name,
          country_name: r.name,
          delegation_size: delegationSize,
          importance: r.importance,
          is_observer: !!r.isObserver,
          logo_url: r.logoUrl ?? null,
          group_id: isCustom ? validGroupId(r.groupId) : null,
        }))
      );
      if (addError) { console.error('[committee-editor]', addError); setError('Could not add the new places. Please try again.'); return 'fail'; }
      if (sessDb) {
        // A seat the room already has (a chair added it on the floor, or an earlier save
        // half landed) is SKIPPED, not a failure: `delegates` is UNIQUE (committee_id,
        // country), and one duplicate used to fail the whole batch, so every other new
        // seat was lost with it. Only a real refusal is reported.
        const { error: e } = await sessDb.from('delegates').upsert(
          added.map((r) => ({
            committee_id: ex.session_id,
            country: r.name,
            status: 'absent',
            is_observer: !!r.isObserver,
            logo_url: resolvedSeatArt(r, groups),
          })),
          { onConflict: 'committee_id,country', ignoreDuplicates: true },
        );
        if (e) noteSess(`${added.length} new ${added.length === 1 ? 'place was' : 'places were'} not added to the live room`, e.message);
      }
    }
    // Persist tier-only changes on existing slots (the allocator reads this column).
    for (const r of retiered) {
      const { error: rowError } = await supabase.from('committee_country_slots')
        .update({ importance: r.importance })
        .eq('conference_committee_id', ex.id)
        .eq('country_name', r.name);
      if (rowError) { console.error('[committee-editor]', rowError); setError(`Could not save the change to ${r.name}. Please try again.`); return 'fail'; }
    }
    // Persist observer-flag changes on kept rows, on both the slot (edit-prefill
    // home) and the live session delegate (so the session treats it identically).
    for (const r of reobserved) {
      const { error: rowError } = await supabase.from('committee_country_slots')
        .update({ is_observer: !!r.isObserver })
        .eq('conference_committee_id', ex.id)
        .eq('country_name', r.name);
      if (rowError) { console.error('[committee-editor]', rowError); setError(`Could not save the change to ${r.name}. Please try again.`); return 'fail'; }
      if (sessDb) {
        const { error: e } = await sessDb.from('delegates')
          .update({ is_observer: !!r.isObserver })
          .eq('committee_id', ex.session_id!)
          .eq('country', r.name);
        if (e) noteSess(`the observer flag for ${r.name} did not reach the live room`, e.message);
      }
    }

    // Persist flag / group changes on kept rows.
    for (const r of rearted) {
      const { error: rowError } = await supabase.from('committee_country_slots')
        .update({ logo_url: r.logoUrl ?? null, group_id: isCustom ? validGroupId(r.groupId) : null })
        .eq('conference_committee_id', ex.id)
        .eq('country_name', r.name);
      if (rowError) { console.error('[committee-editor]', rowError); setError(`Could not save the change to ${r.name}. Please try again.`); return 'fail'; }
    }

    // …and mirror the RESOLVED art onto the live session's delegates, the same
    // way the observer flag above is mirrored onto both tables. Without this a
    // flag change never reaches a session that is already running.
    //
    // This compares resolved values rather than reusing `rearted`, because a
    // group's flag can change while no seat row changes at all: swapping one
    // party flag moves every seat in that party. Any kept seat whose resolved
    // art differs from what it resolved to at mount is rewritten, whether the
    // cause was its own flag, its group, or its group's flag.
    if (sessDb) {
      const baseRow = new Map(base.map((r) => [r.name, r]));
      const movedArt = roster.filter((r) => {
        const before = baseRow.get(r.name);
        return before && resolvedSeatArt(before, baselineGroups) !== resolvedSeatArt(r, groups);
      });
      // Grouped by target url so a whole party is one write, not one per seat.
      const byArt = new Map<string | null, string[]>();
      for (const r of movedArt) {
        const url = resolvedSeatArt(r, groups);
        const names = byArt.get(url);
        if (names) names.push(r.name);
        else byArt.set(url, [r.name]);
      }
      for (const [url, names] of byArt) {
        const { error: e } = await sessDb.from('delegates')
          .update({ logo_url: url })
          .eq('committee_id', ex.session_id!)
          .in('country', names);
        if (e) noteSess(`the flag for ${names.length === 1 ? names[0] : `${names.length} places`} did not reach the live room`, e.message);
      }

      // The seat's party (colour + short name, K1), the same way: every added seat and
      // every kept seat whose party, or whose party's colour or short name, changed.
      // (An added seat has no "before", so it counts exactly when it has a party.)
      const groupMoved = seatsWithMovedGroup(baseRow, roster, baselineGroups, groups, isCustom);
      if (groupMoved.length > 0) {
        const r = await syncSeatGroupsToRoom(sessDb, ex.session_id!, groupMoved.map((x) => ({ name: x.name, group: resolveSeatGroup(x, groups, isCustom) })));
        if (r === 'failed') noteSess('some party colours did not reach the live room', 'place groups');
      }
    }

    // Delegates-per-country change (up or down), verified writes throughout.
    if (turnedDoubleOn) {
      const { data: cUpd, error: cErr } = await supabase.from('conference_committees')
        .update({ delegation_size: delegationSize })
        .eq('id', ex.id)
        .select('id');
      if (cErr || !cUpd || cUpd.length !== 1) {
        setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
        setError('Could not change the delegates per country. Please try again.');
        return 'fail';
      }
      const { data: sUpd, error: sErr } = await supabase.from('committee_country_slots')
        .update({ delegation_size: delegationSize })
        .eq('conference_committee_id', ex.id)
        .select('id');
      if (sErr || !sUpd || sUpd.length !== nextNames.length) {
        setError('The delegates per country changed, but some places may not have updated. Please refresh and try again.');
        return 'fail';
      }
    } else if (turnedDoubleOff) {
      if (!(await compactSeats(supabase, ex.id, delegationSize))) {
        setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
        setError('Could not change the delegates per country. Please try again.');
        return 'fail';
      }
      const { data: seat2Rows, error: fetchErr } = await supabase
        .from('conference_allocations')
        .select('id, application_id')
        .eq('conference_committee_id', ex.id)
        .gt('seat', delegationSize);
      if (fetchErr) {
        setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
        setError('Could not change the delegates per country. Please try again.');
        return 'fail';
      }
      // Revert any linked application from 'assigned' back to 'accepted' before
      // the seat is removed, so it returns to the allocation pool.
      const appIds = (seat2Rows ?? []).map(r => r.application_id).filter((id): id is string => !!id);
      if (appIds.length > 0) {
        const { error: appErr } = await supabase.from('applications')
          .update({ status: 'accepted', assigned_committee_id: null, assigned_country_code: null, assigned_country_name: null, decided_by: session?.user.id ?? null, decided_at: new Date().toISOString() })
          .in('id', appIds)
          .eq('status', 'assigned');
        if (appErr) {
          setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
          setError('Could not revert affected applications. Please try again.');
          return 'fail';
        }
      }
      const { error: delErr } = await supabase.from('conference_allocations')
        .delete()
        .eq('conference_committee_id', ex.id)
        .gt('seat', delegationSize)
        .select('id');
      if (delErr) {
        setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
        setError('Could not remove the extra allocations. Please try again.');
        return 'fail';
      }
      const { data: cUpd, error: cErr } = await supabase.from('conference_committees')
        .update({ delegation_size: delegationSize })
        .eq('id', ex.id)
        .select('id');
      if (cErr || !cUpd || cUpd.length !== 1) {
        setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1);
        setError('Could not change the delegates per country. Please try again.');
        return 'fail';
      }
      const { data: sUpd, error: sErr } = await supabase.from('committee_country_slots')
        .update({ delegation_size: delegationSize })
        .eq('conference_committee_id', ex.id)
        .select('id');
      if (sErr || !sUpd || sUpd.length !== nextNames.length) {
        setError('The delegates per country changed, but some places may not have updated. Please refresh and try again.');
        return 'fail';
      }
    }

    // Checked: an RLS-rejected update resolves with error null and zero rows, and
    // this one used to report success regardless.
    const { data: ccUpd, error: ccErr } = await supabase.from('conference_committees').update({
      name: name.trim(),
      abbreviation: abbreviation.trim() || null,
      topics,
      difficulty,
      total_slots: roster.length,
      logo_url: previewEmblem,
      groups: isCustom ? groups : [],
      working_language: normaliseCommitteeLanguage(workingLanguage) ?? DEFAULT_COMMITTEE_LANGUAGE,
    }).eq('id', ex.id).select('id');
    if (ccErr || !ccUpd || ccUpd.length !== 1) {
      if (ccErr) console.error('[committee-editor]', ccErr);
      setError('Could not save the committee. Please try again.');
      return 'fail';
    }
    // `committees` UPDATE is gated on is_session_chair too — same client, same
    // reason. This was the third silently-dropped write in this function.
    //
    // The topic written is the one the CHAIR chose to debate, not blindly
    // topics[0]; resetting it to topic 1 on every organiser edit would silently
    // undo that choice. In order:
    //   1. the room's current topic text, if it is still one of the topics
    //      (survives a rename of the committee or a reorder of its topics);
    //   2. `committees.settings.agendaTopicIndex`, the chair's 0-based pick, if
    //      it still fits (covers the organiser rewording the chosen topic);
    //   3. topics[0].
    // Settings are only READ here; the chair page owns that key, and the only settings
    // write is `set_committee_agenda`'s one-key merge below.
    //
    // `.select('id')` because an RLS-rejected update resolves with error null
    // and zero rows, which would otherwise pass for success.
    if (sessDb) {
      const rawIdx = sessSettings.agendaTopicIndex;
      const agendaIdx = typeof rawIdx === 'number' && Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < topics.length
        ? rawIdx
        : 0;
      const textIdx = sessTopic ? topics.indexOf(sessTopic) : -1;
      const resolvedIdx = textIdx >= 0 ? textIdx : agendaIdx;
      const sessionTopic = topics[resolvedIdx] ?? 'TBD';
      // NEVER THE SETTINGS BLOB (owner, 23 Oct 2026; AGENTS.md MUST NEVER HAPPEN #12). This
      // used to write `settings = { ...blob read moments ago, agendaTopicIndex }`, a stale
      // copy of the live room's settings: a gavel handover, a chair's setting or a held GSL
      // turn that landed between the read and this write was reverted. Now:
      //   • the chair has chosen (`agendaTopicIndex` set): `set_committee_agenda`, which
      //     writes the topic AND merges only `agendaTopicIndex` in one statement, so the
      //     stored index keeps pointing at the topic the room shows;
      //   • the chair has not chosen: a plain update of the `topic` column. The index is
      //     never ADDED here: that would suppress the chair's agenda picker.
      // The name is a plain column update either way.
      const chairChose = typeof rawIdx === 'number' && Number.isInteger(rawIdx);
      const sessFail = 'the live session kept its old name and topic';
      const { data: sessUpd, error: e } = await sessDb.from('committees')
        .update(chairChose ? { name: name.trim() } : { name: name.trim(), topic: sessionTopic })
        .eq('id', ex.session_id!)
        .select('id');
      if (e) noteSess(sessFail, e.message);
      else if (!sessUpd || sessUpd.length === 0) noteSess(sessFail, 'the update was not accepted');
      else if (chairChose && (rawIdx !== resolvedIdx || sessTopic !== sessionTopic)) {
        const { data: agendaOk, error: agendaErr } = await sessDb.rpc('set_committee_agenda', {
          p_committee: ex.session_id!, p_index: resolvedIdx, p_topic: sessionTopic,
        });
        if (agendaErr || agendaOk !== true) noteSess('the live session kept its old topic', agendaErr?.message ?? 'the update was not accepted');
      }
    }

    if (sessErrors.length > 0) {
      setError(`Committee saved, but the live session was not fully updated: ${sessErrors.join('; ')}. Chairs may see an out-of-date room.`);
      return 'fail';
    }
    return 'ok';
  }

  async function handleSave(forceRemoval = false, forceDoubleOff = false, forceLive = false) {
    // The committee is already in the database; saving again would duplicate it.
    if (createHalted) return;
    if (!name.trim()) { setError('Committee name is required.'); return; }
    if (roster.length === 0) { setError(`Add at least one ${seatNoun}.`); return; }
    // Draft mode: no conference row exists yet, so nothing is written. The
    // caller keeps the committee and writes it when the conference is created.
    if (draftMode) {
      if (chairTypingRef.current) { setError('Press Add on the chair email you typed, or clear the field.'); return; }
      const refusal = draftMode.onSave({ ...draft, type: effectiveType as CommitteeType, chairInvites });
      if (refusal) { setError(refusal); return; }
      onClose();
      return;
    }
    if (!session) return;
    setSaving(true); setError('');
    const supabase = getAuthedClient(session.access_token);
    if (isEdit) {
      const res = await doEdit(supabase, forceRemoval, forceDoubleOff, forceLive);
      setSaving(false);
      if (res === 'needs_confirm_removal' || res === 'needs_confirm_double_off' || res === 'needs_confirm_live') return;
      if (res !== 'ok') return;
    } else {
      const ok = await doCreate(supabase);
      setSaving(false);
      if (!ok) return;
    }
    onSaved();
    onClose();
  }

  // The primary action, /create's way round: the button says what is MISSING
  // rather than going dead, and a press on a blocked button takes the organiser
  // to the field that is missing instead of doing nothing.
  const missingName = !name.trim();
  const missingRoster = roster.length === 0;
  const saveState: 'ready' | 'blocked' | 'saving' =
    saving ? 'saving' : (createHalted || missingName || missingRoster) ? 'blocked' : 'ready';
  const saveSub = saving
    ? null
    : createHalted ? 'Close this dialog to carry on'
    : missingName && missingRoster ? `Needs a name and at least one ${seatNoun}`
    : missingName ? 'Needs a committee name'
    : missingRoster ? `Needs at least one ${seatNoun}`
    : null;
  // Leaving with seats added but not saved asks first (owner, 16 Oct 2026):
  // the X, Cancel, Escape and a click outside all come through here. A save
  // that lands closes directly, without asking.
  const [confirmLeave, setConfirmLeave] = useState(false);
  const baselineSeatNames = new Set(baselineRoster.map(r => r.name.trim().toLowerCase()));
  const addedSeats = roster.filter(r => !r.origName && !baselineSeatNames.has(r.name.trim().toLowerCase())).length;
  const requestClose = () => {
    if (saving) return;
    if (addedSeats > 0) { setConfirmLeave(true); return; }
    onClose();
  };

  const onPrimary = () => {
    if (saving || createHalted) return;
    if (missingName) { document.getElementById('ced-name')?.focus(); return; }
    void handleSave(false);
  };

  return (
    <>
    <ModalOverlay onClose={requestClose} labelledBy="ced-title">
      {/* TWO PANELS, SIDE BY SIDE (23 Sep 2026, owner: "one panel should be
          the set-up, the other, outside of it, should be the list of
          countries"; then, the same day: "once again the ENTIRE right side
          should just be the countries already added").

          • LEFT, the set-up card, everything that is not the list: the
            title and type, the live identity with Difficulty and Language
            beside it (CommitteeMetaControls), step 1 from the SHARED
            CommitteeSetupFields (name, short name, topics, the emblem folded
            behind "Change emblem"), step 2's add tools (search, Quick
            Bundles, the paste box, always open), then the chairs (edit only,
            they need a committee id). Its body scrolls inside itself if it
            must; Cancel and Save stay pinned at its foot.
          • RIGHT, outside it, ONLY the added seats: the count as a large
            numeral with the delegates-per-seat stepper and CLEAR ALL on the
            same line, then /create's delegation list, the one scroller.

          From 1100px the pair is one fixed-height row that fits a 1280x800
          screen: `--gv-modal-gutter` comes from the backdrop, and `dvh`, never
          `vh` (iOS Safari's vh is the large viewport). Narrower, the two cards
          stack in one scroller and the roster list caps itself. */}
      <style>{`
        .gv-ced-row { display: flex; flex-direction: column; gap: 14px; max-height: calc(100dvh - var(--gv-modal-gutter, 88px)); overflow-y: auto; overscroll-behavior: contain; }
        .gv-ced-row > * { flex-shrink: 0; }
        .gv-ced-roster { height: 560px; }
        .gv-ced-head { display: flex; flex-direction: column; gap: 14px; }
        @media (min-width: 640px) {
          .gv-ced-head { flex-direction: row; align-items: flex-start; }
        }
        @media (min-width: 1100px) {
          .gv-ced-row { flex-direction: row; align-items: stretch; height: min(820px, calc(100dvh - var(--gv-modal-gutter, 88px))); overflow: visible; }
          .gv-ced-main { flex: 1 1 auto; min-width: 0; min-height: 0; }
          .gv-ced-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; margin-inline: -6px; padding-inline: 6px; scrollbar-width: thin; }
          .gv-ced-side { flex: 0 0 clamp(340px, 38%, 440px); min-height: 0; }
          .gv-ced-roster { height: auto; flex: 1 1 auto; min-height: 0; }
        }
      `}</style>
      <div className="gv-ced-row" style={{ width: 'min(1180px, calc(100vw - 32px))' }}>
        {/* ── The set-up card ──────────────────────────────────────────── */}
        <div
          className="gv-ced-main flex flex-col rounded-[24px] p-5"
          style={{ backgroundColor: NEU.surface, boxShadow: NEU.out }}
        >
          {/* Header. The committee TYPE is an icon beside a plain word, never a
              status pill (CLAUDE.md §8). The type picker does not re-show in
              edit mode, so this is how an organiser tells what kind of room is
              open. */}
          <div className="mb-3 flex flex-shrink-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <h2 id="ced-title" className="truncate" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', color: '#1C1410', margin: 0 }}>
                {isEdit ? 'Edit committee' : 'New committee'}
              </h2>
              <span
                className="flex flex-shrink-0 items-center gap-1.5"
                title="Committee type"
                style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: typeAccent }}
              >
                <CommitteeTypeEmoji type={effectiveType as CommitteeType} size={20} />
                {COMMITTEE_TYPE_TITLE[effectiveType as CommitteeType] ?? COMMITTEE_TYPE_LABEL[effectiveType] ?? effectiveType}
              </span>
            </div>
            <button
              onClick={requestClose}
              aria-label="Close"
              title="Close"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 hover:bg-[#1B3828]/[0.07] active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
              style={{ color: '#544B3E' }}
            >
              <X size={18} />
            </button>
          </div>

          <div className="gv-ced-scroll">
            {/* The live identity, the /create preview (what the chair
                masthead and every card will show, committeeDisplayName), with
                Difficulty and Language beside it rather than in rows below. */}
            <div className="gv-ced-head">
              <div className="min-w-0 flex-1">
                <CommitteeIdentityPreview
                  src={previewEmblem}
                  primary={previewPrimary}
                  secondary={previewSecondary}
                  placeholder="Untitled committee"
                  topic={topics[0] ?? ''}
                  topicLabel="Topic:"
                  topicEmpty="No topic yet"
                  tone={medallionTone(effectiveType)}
                  monogramText={previewAcronym || name}
                  emblemAction={
                    <EmblemChangeButton
                      value={previewEmblem}
                      onPick={(logo) => patchDraft({ logoUrl: logo, emblemManuallySet: true })}
                      onUpload={() => document.getElementById('committee-emblem-upload')?.click()}
                      onReset={() => patchDraft({ emblemManuallySet: false })}
                      uploading={logoUploading}
                      canReset={draft.emblemManuallySet && !logoUploading}
                      tone={medallionTone(effectiveType)}
                      monogramText={previewAcronym || name}
                    />
                  }
                />
              </div>
              <CommitteeMetaControls draft={draft} onChange={patchDraft} idPrefix="ced-name" />
            </div>

            {/* Step 1 from the SHARED set-up surface, the same component the
                creation wizard renders, so the two can never drift. Difficulty
                and Language are drawn above (metaElsewhere), the emblem folds
                (foldEmblem: "Change emblem" sits under the header's emblem). */}
            <CommitteeSetupFields
              draft={draft}
              onChange={patchDraft}
              committeeType={effectiveType as CommitteeType}
              isEdit={isEdit}
              nameInputId="ced-name"
              onUploadEmblem={() => document.getElementById('committee-emblem-upload')?.click()}
              emblemUploading={logoUploading}
              showLanguage
              seatsElsewhere
              metaElsewhere
              foldEmblem
            />

            {/* Step 2's add tools: search, Quick Bundles, the paste box (always
                open). The list they fill is the card on the right. */}
            <CommitteeSeatsStep
              part="add"
              draft={draft}
              onChange={patchDraft}
              committeeType={effectiveType as CommitteeType}
              nameInputId="ced-name"
              compactPaste
            />

            {isEdit && existing && (
              <ChairsDock conferenceId={conferenceId} committeeId={existing.id} committeeName={name.trim() || existing.name} />
            )}
            {draftMode && (
              <DraftChairsSection invites={chairInvites} onChange={setChairInvites} onTyping={onChairTyping} />
            )}
          </div>
          <input
            id="committee-emblem-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/svg+xml"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (f.size > 5 * 1024 * 1024) { setError('Emblem must be under 5MB.'); return; }
              setError('');
              setEmblemCropFile(f);
            }}
          />

          <div className="mt-auto flex-shrink-0 pt-4">
            {error && <p role="alert" className="mb-2.5" style={{ color: '#8B2020', fontFamily: OUTFIT, fontSize: 12.5, lineHeight: 1.5, margin: '0 0 10px' }}>{error}</p>}
            {liveRemoval ? (
              /* Asked IN PLACE (a pop-up never opens another pop-up): the seats being removed
                 are in use in the live room right now. */
              <div role="alertdialog" aria-labelledby="ced-live-removal" style={{ borderRadius: 16, padding: '14px 16px', boxShadow: 'inset 0 0 0 1.5px rgba(139,32,32,0.35)', backgroundColor: 'rgba(139,32,32,0.04)' }}>
                <p id="ced-live-removal" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 800, color: '#1C1410', margin: '0 0 6px' }}>Remove Places in Use?</p>
                {liveRemoval.lines.map((line) => (
                  <p key={line} style={{ fontFamily: OUTFIT, fontSize: 13, lineHeight: 1.5, color: '#4A3E33', margin: '0 0 4px' }}>{line}</p>
                ))}
                <div className="grid gap-2.5 mt-3" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
                  <SetupGhostButton label="Go back" onClick={() => setLiveRemoval(null)} />
                  <button
                    type="button"
                    onClick={() => { const f = liveRemoval.forceDoubleOff; setLiveRemoval(null); void handleSave(true, f, true); }}
                    className="rounded-2xl focus:outline-none focus-visible:shadow-[0_0_0_2px_#8B2020]"
                    style={{ minHeight: 52, border: 'none', backgroundColor: '#8B2020', color: '#FFFFFF', fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 800, cursor: 'pointer' }}
                  >
                    Remove anyway
                  </button>
                </div>
              </div>
            ) : (
            <div className="grid gap-2.5" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr)' }}>
              <SetupGhostButton label="Cancel" onClick={requestClose} />
              <SetupPrimaryButton
                label={saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add committee'}
                sub={saveSub}
                state={saveState}
                onClick={onPrimary}
              />
            </div>
            )}
          </div>
        </div>

        {/* ── Outside it: ONLY the seats already added ─────────────────── */}
        <div className="gv-ced-side flex flex-col">
          <CommitteeSeatsStep
            part="list"
            draft={draft}
            onChange={patchDraft}
            committeeType={effectiveType as CommitteeType}
            nameInputId="ced-name"
            onUploadFlag={handleFlagUpload}
            className="gv-ced-roster rounded-[24px]"
            style={{ padding: '16px 18px 16px', backgroundColor: NEU.surface, boxShadow: NEU.out }}
          />
        </div>
      </div>
    </ModalOverlay>
    {confirmLeave && (
      <ModalOverlay onClose={() => setConfirmLeave(false)} labelledBy="ced-leave-title">
        <div className="flex flex-col gap-4 rounded-[24px] p-6" style={{ backgroundColor: '#FFFFFF', boxShadow: '0 30px 70px -28px rgba(27,56,40,0.55), 0 0 0 1px rgba(27,56,40,0.06)', width: 420, maxWidth: 'calc(100vw - 32px)' }}>
          <h2 id="ced-leave-title" style={{ margin: 0, fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em', color: '#1C1410' }}>
            Leave Without Saving?
          </h2>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.5, color: '#544B3E' }}>
            You added {addedSeats} {addedSeats === 1 ? seatNoun : seatNounPlural} to this committee. If you leave now, {addedSeats === 1 ? 'it is' : 'they are'} not saved.
          </p>
          <div className="grid gap-2.5" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
            <button
              type="button"
              onClick={() => { setConfirmLeave(false); onClose(); }}
              className="rounded-xl py-3 focus:outline-none focus-visible:shadow-[0_0_0_2px_#8B2020]"
              style={{ border: 'none', boxShadow: 'inset 0 0 0 1.5px rgba(139,32,32,0.45)', backgroundColor: 'transparent', color: '#8B2020', fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
            >
              Leave
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmLeave(false)}
              className="rounded-xl py-3 focus:outline-none focus-visible:shadow-[0_0_0_3px_#FFFFFF,0_0_0_5px_#1B3828]"
              style={{ border: 'none', backgroundImage: 'linear-gradient(90deg,#1B3828,#2A5A3C)', color: '#FFFFFF', fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
            >
              Keep editing
            </button>
          </div>
        </div>
      </ModalOverlay>
    )}
    {pendingRemovalCount !== null && (
      <ConfirmModal
        title={`Remove ${pendingRemovalCount === 1 ? `an Allocated ${seatNoun.charAt(0).toUpperCase()}${seatNoun.slice(1)}` : `${pendingRemovalCount} Allocated ${seatNounPlural.charAt(0).toUpperCase()}${seatNounPlural.slice(1)}`}?`}
        body={<>{pendingRemovalCount} of the {seatNounPlural} you removed {pendingRemovalCount === 1 ? 'has' : 'have'} an allocated delegate. Removing {pendingRemovalCount === 1 ? 'it' : 'them'} returns {pendingRemovalCount === 1 ? 'that delegate' : 'those delegates'} to the allocation pool.</>}
        confirmLabel="Remove and save"
        danger
        onConfirm={() => { setPendingRemovalCount(null); handleSave(true); }}
        onCancel={() => setPendingRemovalCount(null)}
      />
    )}
    {pendingDoubleOffCount !== null && (
      <ConfirmModal
        title="Fewer Delegates Per Country?"
        body={<>This changes the allocations of {pendingDoubleOffCount} delegates and can&apos;t be undone.</>}
        confirmLabel="Change and save"
        danger
        onConfirm={() => { setPendingDoubleOffCount(null); handleSave(true, true); }}
        onCancel={() => { setPendingDoubleOffCount(null); setDelegationSize(initialDelegationSize === 3 ? 3 : initialDelegationSize === 2 ? 2 : 1); }}
      />
    )}
    {/* Drag-to-fit crop step, flattens the chosen framing into a square
        transparent PNG, then hands off to the existing upload path — the same
        two-step the conference logo uses. Portal'd for the same reason
        ModalOverlay is: the crop tool is `position: fixed`, and the manage
        layout's content wrapper is a stacking context that would trap it under
        the header. It mounts after the editor's own portal, so at equal z-index
        it paints above the editor rather than behind it. */}
    {emblemCropFile && (
      <Portal>
        <LogoCropModal
          file={emblemCropFile}
          /* Committee emblems ship transparent and render `LogoDisc bare`
             everywhere they appear, so the crop preview must not sit them on a
             white disc — the ring of disc showing around the artwork reads as a
             white outline baked into the file. Conference logos keep the disc:
             they genuinely render on one. */
          bare
          onCancel={() => setEmblemCropFile(null)}
          onSave={(blob) => {
            setEmblemCropFile(null);
            handleEmblemUpload(new File([blob], 'emblem.png', { type: blob.type || 'image/png' }));
          }}
        />
      </Portal>
    )}
    </>
  );
}

// ── Committee-type choice ─────────────────────────────────────────────────────
// Drawn by CommitteeTypeChooser (src/components/parliamentSetup.tsx, 12 Oct
// 2026): four white cards (MUN, Crisis, Custom, Press), each a big Fluent 3D
// emoji over the card's edge, the name and one short line. Order from COMMITTEE_TYPES.

// ── CommitteeEditorModal, public API ─────────────────────────────────────────
// committee = null → create flow (opens with the MUN / Crisis / Custom / Press
// type picker); committee set → edit flow (self-loads the committee's slots).

export function CommitteeEditorModal({ conference, committee, onSaved, onClose, draft, start }: {
  /** In draft mode, the id the caller minted for the conference it has not
   *  created yet: only used as the storage folder for an emblem upload. */
  conference: { id: string };
  committee: EditableCommittee | null;
  onSaved: () => void;
  onClose: () => void;
  /** Draft mode, see CommitteeDraftMode. Pass `committee={null}` with it. */
  draft?: CommitteeDraftMode;
  /** A new committee already filled in. Pass `committee={null}` with it. */
  start?: CommitteeStart;
}) {
  const { session } = useAuth();
  // Press committees need scratch-press.sql; until it is applied the card is not offered,
  // so nobody builds a committee the database would refuse.
  const pressAvailable = usePressCommitteesAvailable();
  const draftInitial = draft?.initial ?? null;
  const isEdit = !!committee || !!draftInitial;
  const [pendingType, setPendingType] = useState<CommitteeType | null>(
    committee ? (committee.committee_type as CommitteeType) : draftInitial ? draftInitial.type : start?.type ?? null
  );
  // Edit flow: null until the committee's current slots are fetched. A draft
  // is already in hand, so it never waits.
  const [initialRoster, setInitialRoster] = useState<RosterEntry[] | null>(committee ? null : (draftInitial?.roster ?? start?.preset.members.map((m) => entry(m)) ?? []));
  // Edit flow: null until the committee's current delegation_size is fetched.
  const [initialDelegationSize, setInitialDelegationSize] = useState<number | null>(committee ? null : (draftInitial ? draftDelegationSize(draftInitial) : 1));
  // Edit flow: seat groups off the committee row, fetched with the slots.
  const [initialGroups, setInitialGroups] = useState<SlotGroup[]>(committee ? parseGroups(committee.groups) : (draftInitial?.groups ?? []));
  const [initialLanguage, setInitialLanguage] = useState<string | null>(committee ? (committee.working_language ?? null) : (draftInitial?.workingLanguage ?? null));

  const [loadError, setLoadError] = useState(false);
  const [loadTry, setLoadTry] = useState(0);

  useEffect(() => {
    if (!committee || !session) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const [{ data: slots, error: slotsError }, { data: committeeRow, error: rowError }] = await Promise.all([
        supabase
          .from('committee_country_slots')
          .select('country_name, importance, is_observer, logo_url, group_id')
          .eq('conference_committee_id', committee.id),
        supabase
          .from('conference_committees')
          .select('delegation_size, groups, working_language')
          .eq('id', committee.id)
          .single(),
      ]);
      // Never open the editor on a half-read committee: saving it would write the gaps back.
      if (!cancelled && (slotsError || rowError)) { setLoadError(true); return; }
      if (!cancelled) {
        setLoadError(false);
        setInitialRoster(
          (slots ?? []).map((r: { country_name: string; importance: string | null; is_observer: boolean | null; logo_url: string | null; group_id: string | null }) => ({
            name: r.country_name,
            origName: r.country_name,
            importance: (r.importance as RosterEntry['importance']) ?? 'standard',
            isObserver: r.is_observer ?? false,
            logoUrl: r.logo_url ?? null,
            groupId: r.group_id ?? null,
          }))
        );
        setInitialDelegationSize((committeeRow?.delegation_size as number | null) ?? 1);
        setInitialGroups(parseGroups(committeeRow?.groups));
        setInitialLanguage((committeeRow?.working_language as string | null | undefined) ?? null);
      }
    })();
    return () => { cancelled = true; };
  }, [committee, session, loadTry]);

  // Create flow, choose committee type first (MUN / Crisis / Custom / Press).
  // 'specialised' is no longer offered; stored rows keep it and read as Custom.
  if (!isEdit && !pendingType) {
    return (
      <ModalOverlay onClose={onClose}>
        <div className="flex flex-col gap-4 rounded-[24px] p-5 sm:p-6" style={{ backgroundColor: NEU.base, boxShadow: NEU.out, width: 600, maxWidth: 'calc(100vw - 32px)' }}>
          <div className="flex items-center justify-between gap-3">
            <h2 style={{ margin: 0, color: NEU.ink, fontFamily: OUTFIT, fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em' }}>Choose a Committee Type</h2>
            <button
              onClick={onClose}
              aria-label="Close"
              title="Close"
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 hover:bg-[#1B3828]/[0.07] active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
              style={{ color: '#544B3E' }}
            >
              <X size={18} />
            </button>
          </div>
          <CommitteeTypeChooser types={pressAvailable ? COMMITTEE_TYPES : COMMITTEE_TYPES.filter((t) => t !== 'press')} onSelect={(t) => setPendingType(t)} />
        </div>
      </ModalOverlay>
    );
  }

  // Edit flow, brief spinner while the current slots load.
  if (isEdit && loadError) {
    return (
      <ModalOverlay onClose={onClose}>
        <div className="flex flex-col items-center gap-4 rounded-[24px] p-8 text-center" style={{ backgroundColor: NEU.base, boxShadow: NEU.out, width: 420, maxWidth: 'calc(100vw - 32px)', fontFamily: OUTFIT, color: NEU.ink }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>This Committee Could Not Load</h2>
          <div className="flex gap-2.5">
            <CrispButton size={44} tone="line" onClick={onClose}>Close</CrispButton>
            <CrispButton size={44} onClick={() => { setLoadError(false); setLoadTry((n) => n + 1); }}>Try again</CrispButton>
          </div>
        </div>
      </ModalOverlay>
    );
  }

  if (isEdit && (initialRoster === null || initialDelegationSize === null)) {
    return (
      <ModalOverlay onClose={onClose}>
        <div className="rounded-2xl p-10 flex items-center justify-center" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0', width: 200 }}>
          <Loader size={48} />
        </div>
      </ModalOverlay>
    );
  }

  return (
    <CommitteeEditor
      conferenceId={conference.id}
      committeeType={pendingType ?? 'general-assembly'}
      existing={committee}
      initialRoster={initialRoster ?? []}
      initialDelegationSize={initialDelegationSize ?? 1}
      initialGroups={initialGroups}
      initialLanguage={initialLanguage}
      onClose={onClose}
      onSaved={onSaved}
      draftMode={draft}
      startPreset={start?.preset}
    />
  );
}
