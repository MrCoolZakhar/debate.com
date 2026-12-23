'use client';

import PageTitle from '@/app/manage/[slug]/PageTitle';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X, 
  MousePointerClick, Plus, Layers, Gavel, 
  Clock,
} from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import { getAuthedClient } from '@/lib/supabase-auth';
import { reportBlocked } from '@/lib/reportCrash';
import { useAuth } from '@/components/AuthProvider';
import { StackedName, committeeShortName } from '@/app/manage/[slug]/allocations/displayNames';
import { friendlyError } from '@/lib/friendlyError';
import DelegationsView from '@/app/manage/[slug]/allocations/DelegationsView';
import IndependentsView from '@/app/manage/[slug]/allocations/IndependentsView';
import DelegationSeatsView from '@/app/manage/[slug]/allocations/DelegationSeatsView';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { queueEventEmail, notifyIfNeeded, turnOnDefaultEmail } from '@/lib/emailEvents';
import { AssignConfirmDialog, assignIntroSeen, markAssignIntroSeen } from '@/app/manage/[slug]/allocations/AssignConfirmDialog';
import { railPayFromUrl, type RailPay } from '@/app/manage/[slug]/allocations/railPay';
import { useConferenceMoney } from '@/lib/applicationMoney';
import { allocationBufferSendAfter, cancelBufferedAllocationEmails } from '@/lib/allocationEmail';
import { serverNow, ensureServerClock } from '@/lib/serverClock';
import {
  queueAllocationEmails, allocationSendMessage, AllocationEmailBar, saveAllocationEmailAuto, allocationAutoSavedMessage, type AllocationTarget,
} from '@/app/manage/[slug]/allocations/allocationEmails';
import { sendChairInvite, findChairInviteRoleConflict } from '@/lib/chairInvites';
import { useDraftNotices, DraftNoticeList } from '@/components/DraftNotice';
import { useConfirmModal } from '@/components/ConfirmModal';
import {
  NEU, NEU_GRADIENTS, NeuCard, NeuInset, NeuButton, NeuIconDisc, 
} from '@/components/neu';
import { notifyOk, notifyErr } from '@/lib/appNotify';
import SeatBoard from '@/app/manage/[slug]/allocations/SeatBoard';
import AssignSeatPanel from '@/app/manage/[slug]/allocations/AssignSeatPanel';
import {
  allocationToApp, ModalOverlay, NeuModalCard, CommitteeOverviewModal,
} from '@/app/manage/[slug]/allocations/CommitteeDetailModal';
import { AllocationTrailsContext, useAllocationTrails } from '@/lib/crisis/allocationTrails';
import { firstName, personName } from '@/app/manage/[slug]/allocations/seatBoardShared';
import {
  type AcceptedApp, type AllocationRow, type SlotRow, type CommitteeData, type UserHistory, type Suggestion,
  OUTFIT, MONO, PersonAvatar, 
  committeeLabels, CommitteeLogo, 
  
} from '@/app/manage/[slug]/allocations/assignmentKit';
import {
  groupAllocationsByCountry, isSlotFull, lowestOpenSeat, allocationSocietyId, siblingSeatAllocation,
  difficultyRank, allocationScore, scorePrefAndExp, spreadSocieties, 
  
  needyCommitteeIds as computeNeedyCommitteeIds, rankSeatsForPerson,
} from '@/lib/assignmentFit';


interface ChairApp {
  id: string;
  user_id: string;
  status: string;
  assigned_committee_id: string | null;
  experience_level: string | null;
  attending: boolean;
  submitted_at?: string | null;
  profiles: { id: string; display_name: string; email: string; avatar_url: string | null } | null;
}

interface PendingChairInvite {
  id: string;
  committee_id: string;
  email: string;
  token: string;
  invited_name: string | null;
  profiles: { display_name: string } | null;
}


// ── PointsInfo ───────────────────────────────────────────────────────────────

// ── Left-rail chrome ───────────────────────────────────────────────────────────


// Where a delegate already sits, if anywhere in this conference. Matched on
// application_id first, then on user_id: an imported delegate has no account
// yet, so their row carries a null user_id and only the application ties them
// to a seat. Used by the pre-flight guard below AND by the duplicate-key
// handler, so both say exactly the same thing.
type ExistingSeat = { committeeId: string; label: string; country: string | null };
async function findExistingSeat(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  app: AcceptedApp,
): Promise<ExistingSeat | null> {
  const userId = app.user_id ?? app.profiles?.id ?? null;
  const filter = userId
    ? `application_id.eq.${app.id},user_id.eq.${userId}`
    : `application_id.eq.${app.id}`;
  const { data } = await supabase
    .from('conference_allocations')
    .select('conference_committee_id, country_name, conference_committees(name, abbreviation)')
    .eq('conference_id', conferenceId)
    .or(filter)
    .limit(1)
    .maybeSingle();
  const row = data as {
    conference_committee_id: string;
    country_name: string | null;
    conference_committees: { name: string; abbreviation: string | null } | { name: string; abbreviation: string | null }[] | null;
  } | null;
  if (!row) return null;
  const cc = Array.isArray(row.conference_committees) ? row.conference_committees[0] : row.conference_committees;
  return {
    committeeId: row.conference_committee_id,
    label: cc ? committeeShortName(cc) : 'another committee',
    country: row.country_name ?? null,
  };
}

/** One wording for "this person already has a room", wherever we notice it. */
function alreadySeatedMessage(held: { label: string; country: string | null } | null): string {
  const where = held ? ` They hold ${held.label}${held.country ? ` (${held.country})` : ''}.` : '';
  return `This delegate is already allocated in another committee.${where} Remove that allocation first. Nobody can be in two rooms.`;
}

/** Same person, same committee: almost always the organiser's own double click. */
const ALREADY_IN_COMMITTEE_MESSAGE =
  'They are already allocated in this committee. If you just placed them, that allocation went through.';

// Single write path for every allocation on this page: insert into
// conference_allocations (incl. conference_id), friendly duplicate errors,
// then round-trip the application status to 'assigned'.
// `actorId` is the organiser doing the seating (auth user id) — stamped on
// conference_allocations.assigned_by and applications.decided_by so the
// dashboard activity feed can show who made the change.
//
// `emailNow` is the whole point of the allocation email now being reliable:
// EVERY path that seats a delegate runs through here, so the announcement is
// queued here too rather than at five separate call sites (which is how it came
// to be queued at none of them). Callers pass the conference's
// allocation_email_auto flag; the manual-release flow passes false and sends
// later from the header control.
// Returns an error message, or null on success.
async function insertAllocation(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  committee: CommitteeData,
  app: AcceptedApp,
  slot: SlotRow,
  seat: number,
  actorId: string,
  emailNow: boolean,
  pushDraftNotice?: (eventKey: string, outcome: 'unconfigured' | 'sent-default') => void,
): Promise<string | null> {
  // The seat takes the APPLICATION's account first (prompt 101: a profile that
  // did not load left 57 seats with no account). An imported applicant has no
  // account yet, so app.user_id and app.profiles are null and the seat's
  // user_id stays null until they claim their invite. conference_allocations
  // .user_id is nullable and the importer already writes nulls, so this is a
  // perfectly valid allocation. Never block on a missing profile: doing so
  // strands every imported delegate until they happen to register.
  const userId = app.user_id ?? app.profiles?.id ?? null;

  // Pre-flight. Until now the ONLY thing that noticed a delegate already had a
  // room was the unique index, so the organiser learned it from a failed write
  // on a card the board was still offering them. Ask first, name the room, and
  // never attempt the insert.
  const held = await findExistingSeat(supabase, conferenceId, app);
  if (held) {
    return held.committeeId === committee.id
      ? ALREADY_IN_COMMITTEE_MESSAGE
      : alreadySeatedMessage(held);
  }

  const { data: insertedRow, error: insertErr } = await supabase.from('conference_allocations').insert({
    conference_id: conferenceId,
    conference_committee_id: committee.id,
    user_id: userId,
    country_code: slot.country_code,
    country_name: slot.country_name,
    application_id: app.id,
    allocation_sent: false,
    seat,
    assigned_by: actorId,
  }).select('id').maybeSingle();
  if (insertErr) {
    if (insertErr.message.includes('SEAT_UNAVAILABLE')) {
      return 'That country has no open place left in this committee.';
    }
    if (insertErr.code === '23505') {
      // CONFERENCE-WIDE duplicate: this delegate already sits somewhere else.
      // Nothing enforced this until conference_allocations_one_seat_per_delegate
      // — the organiser side checked nothing at all, so the same person could
      // hold two countries in two rooms. Worth one extra query on the error path
      // to name the room, because "already allocated" while staring at a board
      // of twenty countries is unactionable.
      if (insertErr.message.includes('one_seat_per_delegate')) {
        // The pre-flight above normally catches this. Reaching here means the
        // other seat landed between that read and this write, so look it up
        // again and say the same thing.
        return alreadySeatedMessage(await findExistingSeat(supabase, conferenceId, app));
      }
      // Two further indexes catch a repeat allocation within ONE committee: the
      // old (committee, user_id) one for registered delegates, and the partial
      // (committee, application_id) one that also covers imported delegates,
      // whose null user_id the first index cannot dedupe.
      // Reads as an accusation ("this delegate already has…") for what is
      // almost always the organiser's own click landing twice: the row it
      // collides with is usually one they created a second earlier. Say what
      // actually happened and what to do about it.
      return insertErr.message.includes('user_id') || insertErr.message.includes('_application_key')
        ? ALREADY_IN_COMMITTEE_MESSAGE
        : insertErr.message.includes('country_code')
        ? 'That place is already taken.'
        : 'This allocation already exists.';
    }
    return friendlyError(insertErr, 'Could not save this place. Please try again.');
  }

  // This flip used to be fired and forgotten, and that is what turned a
  // one-off failure into a permanent one: the allocation row existed while the
  // application still read 'accepted', so the delegate stayed in the unassigned
  // rail, kept being suggested on every load, and every attempt to seat them
  // died on the one-seat-per-delegate index. Check it, and if the pair cannot
  // be made consistent, undo the seat rather than leave it half written.
  const { error: statusErr } = await supabase.from('applications').update({
    status: 'assigned',
    assigned_committee_id: committee.id,
    assigned_country_code: slot.country_code,
    assigned_country_name: slot.country_name,
    decided_by: actorId,
    decided_at: new Date().toISOString(),
  }).eq('id', app.id);
  if (statusErr) {
    const seatId = (insertedRow as { id: string } | null)?.id ?? null;
    if (seatId) {
      await supabase.from('conference_allocations').delete().eq('id', seatId);
    } else {
      await supabase.from('conference_allocations').delete()
        .eq('conference_committee_id', committee.id)
        .eq('country_code', slot.country_code)
        .eq('seat', seat);
    }
    return 'Could not finish this allocation, so it was undone. Nothing was half saved. Try again.';
  }

  // Strictly AFTER the applications update: queueEventEmail resolves the
  // {{committee}} and {{country}} tokens by reading that row back, so queueing
  // any earlier would email a delegate a blank allocation.
  if (emailNow) {
    try {
      // Buffered (allocationEmail.ts): a quick re-assign or unassign voids it
      // before it leaves. Immediate while ALLOCATION_EMAIL_BUFFER_DB is off.
      const result = await queueAllocationEmails(supabase, conferenceId, [app.id], {
        sendAfter: allocationBufferSendAfter(serverNow()),
      });
      if (pushDraftNotice) notifyIfNeeded(result, pushDraftNotice);
    } catch {
      // The seat is saved either way. A failed queue leaves allocation_sent
      // false, so the delegate shows as still waiting and the header control
      // can send them in the next wave.
    }
  }

  return null;
}


/** Pressed-in error strip, consistent across the modals. */
function ModalError({ msg }: { msg: string }) {
  return (
    <NeuInset small className="text-xs mb-3 px-3 py-2" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
      {msg}
    </NeuInset>
  );
}


// ── DropAllocateModal ─────────────────────────────────────────────────────────
// Opens when an applicant is dropped on (or click-targeted at) a committee.
// Lists that committee's OPEN slots, most urgent first: importance tier order
// high > medium > low > standard, then suggestion score for this applicant.


// ── SocietyDropAllocateModal ──────────────────────────────────────────────────
// Opens when a DELEGATION chip is dropped on (or click-targeted at) a committee.
// Lists that committee's OPEN slots by importance tier only (no delegate to
// score against yet). Allocating hands the country slot to the delegation.


// ── AssignModal ───────────────────────────────────────────────────────────────
// Kept for the slot-first path: pick a specific open country, then choose the
// applicant (with fit scores). Reached from a panel's expanded slot list.

interface AssignModalProps {
  /** Moving somebody: every committee they could move to, and the press that picks one. */
  moveTargets?: CommitteeData[];
  onMoveTarget?: (committeeId: string) => void;
  committee: CommitteeData;
  unassigned: AcceptedApp[];
  preSelectedSlot?: SlotRow;
  preSelectedSeat?: number;
  preSelectedApp?: AcceptedApp;
  /** Set when this assignment is really a move: the same application left
   *  this allocation row (already deleted, see onChangeAllocation) for a
   *  new seat within a single organizer action ("Change seat"). On success
   *  a single allocation_changed queues instead of a removal followed by
   *  an assignment. */
  moveFrom?: AllocationRow;
  /** A drag from one seat to another (board drag, owner 21 Oct 2026): the old
   *  row is STILL there and is freed only when Assign is pressed, so closing
   *  this modal leaves the delegate exactly where they were. The committee
   *  the old row is in, for putting it back if the new seat is refused. */
  freeMoveFirst?: { committeeId: string };
  /** spreadSocieties across the whole board: no concentration penalty for these. */
  spread: ReadonlySet<string>;
  pushDraftNotice?: (eventKey: string, outcome: 'unconfigured' | 'sent-default') => void;
  onClose: () => void;
  onConflict: (payload: { app: AcceptedApp; slot: SlotRow; seat: number; sibling: AllocationRow }) => void;
  onAssigned: (app: AcceptedApp, slot: SlotRow, seat: number, sentEmail: boolean) => void;
}

function AssignModal({ committee, moveTargets, onMoveTarget, unassigned, preSelectedSlot, preSelectedSeat, preSelectedApp, moveFrom, freeMoveFirst, spread, pushDraftNotice, onClose, onConflict, onAssigned }: AssignModalProps) {
  const { session } = useAuth();
  const { conference } = useManage();
  const [selectedApp, setSelectedApp] = useState<AcceptedApp | null>(preSelectedApp ?? null);
  const [selectedSlot, setSelectedSlot] = useState<SlotRow | null>(preSelectedSlot ?? null);
  // Follows the conference's release mode: on automatic (the default) this is
  // pre-ticked and the row below just states what will happen; on manual
  // release it starts off and is the organiser's "…but email this one now"
  // escape hatch. A MOVE never uses it — that queues allocation_changed
  // instead, and both firing would email the same delegate twice.
  const [sendEmail, setSendEmail] = useState(conference?.allocation_email_auto ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const byCountry = groupAllocationsByCountry(committee.conference_allocations);
  // Empty slots = slots with an open seat
  const emptySlots = committee.committee_country_slots.filter(s => !isSlotFull(s, byCountry));

  // Sort unassigned by score against the selected slot (the same
  // allocationScore total every other display in this file uses, society
  // terms included), or a committee-level-only preview before any slot is
  // picked, since there's no slot yet to score society fit against.
  const scored = unassigned.map(app => ({
    app,
    score: selectedSlot
      ? allocationScore(app, committee, selectedSlot, byCountry, spread).total
      : scorePrefAndExp(app, committee, null).score,
  }));
  scored.sort((a, b) => b.score - a.score);

  async function handleAssign() {
    if (!selectedApp || !selectedSlot) { setError('Select an applicant and a country.'); return; }
    // No profiles row means an imported applicant who has not claimed their
    // account yet. That is allocatable, see insertAllocation.
    if (!session) return;
    if (!conference) { setError('Conference not loaded. Please refresh.'); return; }
    const seat = preSelectedSeat ?? lowestOpenSeat(selectedSlot, byCountry);
    const sibling = siblingSeatAllocation(selectedSlot, byCountry);
    const siblingSoc = sibling ? allocationSocietyId(sibling) : null;
    if (sibling && siblingSoc !== (selectedApp.society_id ?? null)) {
      onConflict({ app: selectedApp, slot: selectedSlot, seat, sibling });
      onClose();
      return;
    }
    setSaving(true);
    setError('');
    const supabase = getAuthedClient(session.access_token);

    // Was the delegate ever told the seat they are leaving? Only then is this a
    // "changed" email. A delegate whose allocation was never released (manual
    // release, or still in the 3-minute buffer) must not learn of the old seat
    // from a "your allocation changed" email (owner, 21 Oct 2026); they get the
    // ordinary allocation email for the new seat instead, under the usual rule.
    let movedFromTold = !!moveFrom?.allocation_sent;
    if (moveFrom && freeMoveFirst) {
      const voided = moveFrom.application_id
        ? await cancelBufferedAllocationEmails(supabase, conference.id, [moveFrom.application_id])
        : new Set<string>();
      const { data: freed, error: freeErr } = await supabase
        .from('conference_allocations').delete().eq('id', moveFrom.id).select('allocation_sent');
      if (freeErr || !freed || freed.length !== 1) {
        setError('Could not free their current allocation, so nothing changed. Try again.');
        setSaving(false);
        return;
      }
      movedFromTold = !!(freed[0] as { allocation_sent?: boolean }).allocation_sent && !(moveFrom.application_id && voided.has(moveFrom.application_id));
    }
    const announceAsChange = !!moveFrom && movedFromTold;

    // A move announces itself with allocation_changed further down, so it never
    // also queues the allocation_assigned announcement.
    const emailNow = !announceAsChange && sendEmail;
    const insertErr = await insertAllocation(
      supabase, conference.id, committee, selectedApp, selectedSlot, seat, session.user.id,
      emailNow, pushDraftNotice,
    );
    if (insertErr) {
      if (moveFrom && freeMoveFirst) {
        // Put them back where they were: the old seat was freed a moment ago.
        const { error: restoreErr } = await supabase.from('conference_allocations').insert({
          conference_id: conference.id,
          conference_committee_id: freeMoveFirst.committeeId,
          user_id: moveFrom.user_id,
          country_code: moveFrom.country_code,
          country_name: moveFrom.country_name,
          application_id: moveFrom.application_id,
          allocation_sent: movedFromTold,
          allocation_sent_at: movedFromTold ? (moveFrom.allocation_sent_at ?? null) : null,
          seat: moveFrom.seat,
          assigned_by: session.user.id,
        });
        setError(restoreErr
          ? `${insertErr} Their old allocation (${moveFrom.country_name}) could not be put back. Allocate them again from the list.`
          : insertErr);
      } else {
        setError(insertErr);
      }
      setSaving(false);
      return;
    }

    if (announceAsChange) {
      // The old row is already gone (freed before this modal opened, see
      // onChangeAllocation), so all that's left is the single move email.
      try {
        const result = await queueEventEmail(supabase, conference.id, 'allocation_changed', [selectedApp.id]);
        if (pushDraftNotice) notifyIfNeeded(result, pushDraftNotice);
      } catch {
        // Email queueing is secondary, the move stands.
      }
    }

    // allocation_sent is no longer flipped here. It used to be set by this
    // block WITHOUT any email being queued, which is how a conference could
    // show every delegate as emailed having sent nothing. queueAllocationEmails
    // (inside insertAllocation above) is now the only writer, and it marks only
    // the recipients that genuinely got an outbox row.
    setSaving(false);
    // With the buffer on, "emailed" is stamped by the database when the row
    // leaves, so the optimistic row says not yet.
    onAssigned(selectedApp, selectedSlot, seat, emailNow && !allocationBufferSendAfter(0));
    onClose();
  }

  const appScore = selectedApp
    ? (selectedSlot
        ? allocationScore(selectedApp, committee, selectedSlot, byCountry, spread).total
        : scorePrefAndExp(selectedApp, committee, null).score)
    : null;
  const appPrefs = selectedApp
    ? [...(selectedApp.application_preferences ?? [])].sort((a, b) => a.preference_order - b.preference_order)
    : [];

  // The look is the seat board's (AssignSeatPanel.tsx, owner 22 Oct 2026);
  // every state and the write above stay here.
  return (
    <AssignSeatPanel
      committee={committee}
      moveTargets={moveTargets}
      onMoveTarget={onMoveTarget}
      moving={!!freeMoveFirst}
      preSelectedApp={preSelectedApp}
      scored={scored}
      selectedApp={selectedApp}
      onSelectApp={setSelectedApp}
      appPrefs={appPrefs}
      appScore={appScore}
      preSelectedSlot={preSelectedSlot}
      emptySlots={emptySlots}
      selectedSlot={selectedSlot}
      onSelectSlot={setSelectedSlot}
      emailChoice={(
        moveFrom?.allocation_sent ? (
          <p style={{ margin: 0, fontSize: 13, color: NEU.inkSoft, fontFamily: OUTFIT }}>
            They will be emailed that their allocation has changed
          </p>
        ) : (
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={e => setSendEmail(e.target.checked)}
              className="rounded"
              style={{ accentColor: NEU.forest, width: 16, height: 16 }}
            />
            <span style={{ fontSize: 13, color: NEU.ink, fontFamily: OUTFIT }}>
              Email them their committee and country now
              {!conference?.allocation_email_auto && (
                <span style={{ color: NEU.inkSoft }}> (allocation emails are on manual release)</span>
              )}
            </span>
          </label>
        )
      )}
      error={error ? <ModalError msg={error} /> : null}
      saving={saving}
      onAssign={handleAssign}
      onClose={onClose}
    />
  );
}

// ── DelegationConflictModal ───────────────────────────────────────────────────
// The delegation-purity safeguard: opens whenever an individual delegate is
// about to take one seat of a double country whose OTHER seat already
// belongs to a delegation the incoming applicant isn't part of. Same modal
// family as the rest of this page (ModalOverlay + NeuModalCard). Owns its own
// write for the two active resolutions so the caller (any of the three
// individual-assignment paths) just stands down once this is showing.

function DelegationConflictModal({
  committee, app, slot, seat, sibling, pushDraftNotice, onClose, onResolved,
}: {
  committee: CommitteeData;
  app: AcceptedApp;
  slot: SlotRow;
  seat: number;
  sibling: AllocationRow;
  pushDraftNotice: (eventKey: string, outcome: 'unconfigured' | 'sent-default') => void;
  onClose: () => void;
  // removedSiblingId is set only when the sibling row was actually deleted,
  // so the caller can drop it from local state without waiting on a refetch.
  onResolved: (msg: string, removedSiblingId?: string) => void;
}) {
  const { session } = useAuth();
  const { conference } = useManage();
  const [busy, setBusy] = useState<'remove' | 'add' | null>(null);
  const [error, setError] = useState('');

  const siblingSocId = allocationSocietyId(sibling);
  const incomingSocId = app.society_id ?? null;
  const siblingName = sibling.delegation?.name ?? sibling.applications?.societies?.name ?? 'that delegation';
  const siblingHolderName = sibling.society_id && !sibling.user_id
    ? (sibling.delegation?.name ?? 'The delegation')
    : (sibling.profiles?.display_name ?? sibling.applications?.invited_name ?? 'The other delegate');
  const appName = app.profiles?.display_name ?? app.invited_name ?? 'This delegate';
  const incomingDelegationName = app.societies?.name ?? 'their delegation';

  // The purity rule is symmetric (never a mixed pair: one delegation member +
  // one independent, or two different delegations), so the merge option's
  // direction depends on which side (if either) actually holds a delegation.
  // Both sides holding DIFFERENT delegations offers no merge at all — never
  // silently combine two delegations.
  const bothDifferentDelegations = !!siblingSocId && !!incomingSocId;
  const canAddIncomingToSibling = !!siblingSocId && !incomingSocId;
  const canAddSiblingToIncoming = !siblingSocId && !!incomingSocId;

  const bodyText = canAddSiblingToIncoming ? (
    <>
      {slot.country_name}&apos;s other place in {committeeLabels(committee).big} is held independently by{' '}
      <strong style={{ color: NEU.ink, fontWeight: 800 }}>{siblingHolderName}</strong>, and {appName} belongs to{' '}
      <strong style={{ color: NEU.ink, fontWeight: 800 }}>{incomingDelegationName}</strong>.
    </>
  ) : bothDifferentDelegations ? (
    <>
      {slot.country_name}&apos;s other place in {committeeLabels(committee).big} belongs to{' '}
      <strong style={{ color: NEU.ink, fontWeight: 800 }}>{siblingName}</strong>, and {appName} belongs to{' '}
      <strong style={{ color: NEU.ink, fontWeight: 800 }}>{incomingDelegationName}</strong>, a different delegation.
    </>
  ) : (
    <>
      {slot.country_name}&apos;s other place in {committeeLabels(committee).big} belongs to{' '}
      <strong style={{ color: NEU.ink, fontWeight: 800 }}>{siblingName}</strong>, and {appName}{' '}isn&apos;t part of that delegation.
    </>
  );

  // Seat the incoming delegate FIRST in both resolutions below, before
  // touching the sibling's row or the incoming applicant's society_id — so a
  // failure on the (secondary) cleanup step never leaves either the seat
  // empty or the applicant's delegation membership corrupted with no seat.
  async function handleRemoveBoth() {
    if (!session || !conference || busy) return;
    if (sibling.id.startsWith('temp-')) {
      setError('The other place is still saving. Try again in a moment.');
      return;
    }
    setBusy('remove');
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const err = await insertAllocation(
      supabase, conference.id, committee, app, slot, seat, session.user.id,
      conference.allocation_email_auto, pushDraftNotice,
    );
    if (err) { setBusy(null); setError(err); return; }
    const { error: delErr } = await supabase.from('conference_allocations').delete().eq('id', sibling.id);
    if (delErr) {
      setBusy(null);
      onResolved(`${appName} allocated to ${slot.country_name} in ${committeeShortName(committee)}, but the other delegate could not be removed automatically. Deallocate them manually.`);
      return;
    }
    if (sibling.application_id) {
      await supabase.from('applications').update({
        status: 'accepted',
        assigned_committee_id: null,
        assigned_country_code: null,
        assigned_country_name: null,
        decided_by: session.user.id, decided_at: new Date().toISOString(),
      }).eq('id', sibling.application_id);
      try {
        const result = await queueEventEmail(supabase, conference.id, 'allocation_removed', [sibling.application_id]);
        notifyIfNeeded(result, pushDraftNotice);
      } catch {
        // Email queueing is secondary, the removal + reassignment stand.
      }
    }
    setBusy(null);
    onResolved(`${appName} allocated to ${slot.country_name} in ${committeeShortName(committee)}. ${siblingHolderName} was removed from the other place.`, sibling.id);
  }

  async function handleAddIncomingToSibling() {
    if (!session || !conference || !siblingSocId || busy) return;
    setBusy('add');
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const err = await insertAllocation(
      supabase, conference.id, committee, { ...app, society_id: siblingSocId }, slot, seat, session.user.id,
      conference.allocation_email_auto, pushDraftNotice,
    );
    if (err) { setBusy(null); setError(err); return; }
    const { data, error: socErr } = await supabase
      .from('applications')
      .update({ society_id: siblingSocId })
      .eq('id', app.id)
      .select('id');
    setBusy(null);
    if (socErr || !data || data.length !== 1) {
      onResolved(`${appName} allocated to ${slot.country_name} in ${committeeShortName(committee)}, but could not be added to ${siblingName}. Set their delegation manually.`);
      return;
    }
    onResolved(`${appName} added to ${siblingName} and allocated to ${slot.country_name} in ${committeeShortName(committee)}.`);
  }

  // Mirror of handleAddIncomingToSibling: the incoming delegate is the one
  // with a delegation here, so it's the SIBLING's application that moves —
  // the incoming delegate is seated with their own society_id untouched.
  async function handleAddSiblingToIncoming() {
    if (!session || !conference || !incomingSocId || busy) return;
    if (sibling.id.startsWith('temp-') || !sibling.application_id) {
      setError('The other place is still saving. Try again in a moment.');
      return;
    }
    setBusy('add');
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const err = await insertAllocation(
      supabase, conference.id, committee, app, slot, seat, session.user.id,
      conference.allocation_email_auto, pushDraftNotice,
    );
    if (err) { setBusy(null); setError(err); return; }
    const { data, error: socErr } = await supabase
      .from('applications')
      .update({ society_id: incomingSocId })
      .eq('id', sibling.application_id)
      .select('id');
    setBusy(null);
    if (socErr || !data || data.length !== 1) {
      onResolved(`${appName} allocated to ${slot.country_name} in ${committeeShortName(committee)}, but ${siblingHolderName} could not be added to ${incomingDelegationName}. Set their delegation manually.`);
      return;
    }
    onResolved(`${siblingHolderName} added to ${incomingDelegationName} and ${appName} allocated to ${slot.country_name} in ${committeeShortName(committee)}.`);
  }

  return (
    <ModalOverlay onClose={() => { if (!busy) onClose(); }}>
      <NeuModalCard width={440}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="font-black text-xl" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
            Mixed Delegation Places
          </h2>
          <button onClick={onClose} disabled={!!busy} className="focus:outline-none flex-shrink-0" style={{ color: NEU.muted }}><X size={18} /></button>
        </div>
        <p className="text-sm mb-4" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.5 }}>
          {bodyText}
        </p>

        {error && <ModalError msg={error} />}

        <div className="flex flex-col gap-2">
          <NeuButton onClick={handleRemoveBoth} disabled={busy !== null} style={{ width: '100%', letterSpacing: 0 }}>
            {busy === 'remove' ? 'Removing…' : 'Remove both and continue'}
          </NeuButton>
          <button
            onClick={onClose}
            disabled={busy !== null}
            className="w-full rounded-full py-2.5 font-bold text-sm focus:outline-none"
            style={{ border: 'none', color: NEU.ink, backgroundColor: NEU.surface, boxShadow: NEU.outSm, fontFamily: OUTFIT, letterSpacing: 0 }}
          >
            Pick a different allocation
          </button>
          {canAddIncomingToSibling && (
            <div>
              <NeuButton
                onClick={handleAddIncomingToSibling}
                disabled={busy !== null || !siblingSocId}
                gradient={NEU_GRADIENTS.gold}
                style={{ width: '100%', letterSpacing: 0 }}
              >
                {busy === 'add' ? 'Adding…' : 'Add them to the delegation'}
              </NeuButton>
              <p className="text-xs mt-1.5 text-center" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.4 }}>
                This moves {appName} into {siblingName} for invoicing and coverage as well.
              </p>
            </div>
          )}
          {canAddSiblingToIncoming && (
            <div>
              <NeuButton
                onClick={handleAddSiblingToIncoming}
                disabled={busy !== null || !incomingSocId}
                gradient={NEU_GRADIENTS.gold}
                style={{ width: '100%', letterSpacing: 0 }}
              >
                {busy === 'add' ? 'Adding…' : `Add ${siblingHolderName} to ${incomingDelegationName}`}
              </NeuButton>
              <p className="text-xs mt-1.5 text-center" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.4 }}>
                This moves {siblingHolderName} into {incomingDelegationName} for invoicing and coverage as well.
              </p>
            </div>
          )}
        </div>
      </NeuModalCard>
    </ModalOverlay>
  );
}

// ── CommitteeBoardPanel ───────────────────────────────────────────────────────
// One compact panel per committee, all committees visible at once. Acts as a
// drag-and-drop target for applicant cards and a click target when an
// applicant is selected.


// ── CountrySlotGrid ─────────────────────────────────────────────────────────────


// ── InviteChairModal ──────────────────────────────────────────────────────────

function InviteChairModal({ conferenceId, committee, onClose, onInvited }: {
  conferenceId: string;
  committee: CommitteeData;
  onClose: () => void;
  onInvited: (name: string) => void;
}) {
  const { session } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState('');
  // Two-roles warning, a bespoke neumorphic dialog (matches the invite card
  // above it) rather than the shared (flat) ConfirmModal.
  const [roleConflict, setRoleConflict] = useState<{ displayName: string; role: string; email: string; name: string } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  async function doSend(em: string, nm: string) {
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const result = await sendChairInvite(supabase, {
      conferenceId,
      committeeId: committee.id,
      committeeName: committee.name,
      email: em,
      name: nm,
    });
    if (!result.ok) {
      setError(result.error ?? 'Could not invite that chair.');
      return;
    }
    onInvited(result.invitedName ?? em);
  }

  async function handleInvite() {
    const em = email.trim();
    const nm = name.trim();
    if (!em || !nm || !session) return;
    setInviting(true);
    setError('');
    const supabase = getAuthedClient(session.access_token);

    // Two-roles warning: this email already belongs to a registered user
    // with an active application in another role, confirm before giving
    // them a second one.
    const conflict = await findChairInviteRoleConflict(supabase, conferenceId, em);
    if (conflict === 'unchecked') {
      setInviting(false);
      setError('Could not check their other applications. Please try again.');
      return;
    }
    if (conflict) {
      setInviting(false);
      setRoleConflict({ ...conflict, email: em, name: nm });
      return;
    }

    await doSend(em, nm);
    setInviting(false);
  }

  async function handleProceedRoleConflict() {
    if (!roleConflict || confirmBusy) return;
    setConfirmBusy(true);
    await doSend(roleConflict.email, roleConflict.name);
    setConfirmBusy(false);
    setRoleConflict(null);
  }

  return (
    <ModalOverlay onClose={onClose}>
      <NeuModalCard width={400}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <CommitteeLogo committee={committee} size={34} alt={committee.name} />
            <div className="min-w-0">
              <h2 className="font-bold text-[17px] [overflow-wrap:anywhere]" style={{ margin: 0, color: NEU.ink, fontFamily: OUTFIT }}>
                Invite a Chair to {committeeLabels(committee).big}
              </h2>
            </div>
          </div>
          <button onClick={onClose} className="focus:outline-none flex-shrink-0" style={{ color: NEU.muted }}><X size={18} /></button>
        </div>

        <p className="text-xs mb-3" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.45 }}>
          No Gavelling account needed. They get an email invite and show as pending until they join through the link.
        </p>
        <div className="flex flex-col gap-2">
          <label htmlFor={`chair-invite-name-${committee.id}`} style={{ fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, fontFamily: OUTFIT }}>
            Full name
          </label>
          <input
            id={`chair-invite-name-${committee.id}`}
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleInvite(); } }}
            placeholder="Full name"
            autoFocus
            style={{
              border: 'none', borderRadius: 999, padding: '10px 14px',
              fontSize: 13, color: NEU.ink, backgroundColor: NEU.base, boxShadow: NEU.inSm, outline: 'none',
              fontFamily: OUTFIT,
            }}
          />
          <label htmlFor={`chair-invite-email-${committee.id}`} style={{ fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, fontFamily: OUTFIT, marginTop: 2 }}>
            Email
          </label>
          <div className="flex gap-2">
            <input
              id={`chair-invite-email-${committee.id}`}
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleInvite(); } }}
              placeholder="chair@example.com"
              style={{
                flex: 1, border: 'none', borderRadius: 999, padding: '10px 14px',
                fontSize: 13, color: NEU.ink, backgroundColor: NEU.base, boxShadow: NEU.inSm, outline: 'none',
                fontFamily: OUTFIT,
              }}
            />
            <NeuButton onClick={handleInvite} disabled={inviting || !email.trim() || !name.trim()} style={{ padding: '10px 18px', fontSize: 11, letterSpacing: 0 }}>
              {inviting ? 'Inviting…' : 'Invite'}
            </NeuButton>
          </div>
        </div>
        {error && <div className="mt-2"><ModalError msg={error} /></div>}
      </NeuModalCard>
      {roleConflict && (
        <ModalOverlay onClose={() => { if (!confirmBusy) setRoleConflict(null); }}>
          <NeuModalCard width={420}>
            <p className="text-base mb-2" style={{ color: NEU.ink, fontWeight: 800, fontFamily: OUTFIT }}>
              This Person Already Holds a Role
            </p>
            <p className="text-sm mb-5" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
              {roleConflict.displayName} already has an active {roleConflict.role.replace(/-/g, ' ')} application at this conference. Accepting this chair invite will give them two roles.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setRoleConflict(null)}
                disabled={confirmBusy}
                className="flex-1 rounded-full py-2.5 font-bold text-sm focus:outline-none"
                style={{
                  border: 'none', color: NEU.ink, backgroundColor: NEU.surface, boxShadow: NEU.outSm,
                  fontFamily: OUTFIT, letterSpacing: 0, cursor: confirmBusy ? 'default' : 'pointer',
                }}
              >
                Cancel
              </button>
              <NeuButton onClick={handleProceedRoleConflict} disabled={confirmBusy} style={{ flex: 1, letterSpacing: 0 }}>
                {confirmBusy ? 'Proceeding…' : 'Proceed'}
              </NeuButton>
            </div>
          </NeuModalCard>
        </ModalOverlay>
      )}
    </ModalOverlay>
  );
}

// ── ChairBoardPanel ───────────────────────────────────────────────────────────
// Chairs' mirror of CommitteeBoardPanel: same drag/drop + click-to-select
// target semantics, but the payload is a dais (no country slots) plus the
// committee's pending invites.

interface ChairBoardPanelProps {
  committee: CommitteeData;
  invites: PendingChairInvite[];
  dragging: boolean;
  isDropTarget: boolean;
  selectable: boolean;
  onDragOverPanel: () => void;
  onDragLeavePanel: () => void;
  onDropPanel: (chairAppId: string) => void;
  onClickPanel: () => void;
  onRemoveChair: (userId: string, name: string) => void;
  onRevokeInvite: (invite: PendingChairInvite) => void;
  onInvite: () => void;
}

function ChairBoardPanel({
  committee, invites, dragging, isDropTarget, selectable,
  onDragOverPanel, onDragLeavePanel, onDropPanel, onClickPanel,
  onRemoveChair, onRevokeInvite, onInvite,
}: ChairBoardPanelProps) {
  const dais = committee.display_chairs ?? [];
  const chairIds = committee.chair_user_ids ?? [];
  const idAligned = chairIds.length === dais.length;
  const labels = committeeLabels(committee);

  return (
    <div
      onDragOver={e => {
        if (!dragging) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOverPanel();
      }}
      onDragLeave={e => {
        if (dragging && !e.currentTarget.contains(e.relatedTarget as Node | null)) onDragLeavePanel();
      }}
      onDrop={e => {
        e.preventDefault();
        onDropPanel(e.dataTransfer.getData('text/plain'));
      }}
      onClick={() => { if (selectable) onClickPanel(); }}
      className="p-4 flex flex-col"
      style={{
        backgroundColor: NEU.surface,
        borderRadius: 22,
        boxShadow: isDropTarget
          ? `0 0 0 2px ${NEU.forest}, ${NEU.outHover}`
          : (dragging || selectable)
          ? `0 0 0 1.5px color-mix(in srgb, ${NEU.deepGold} 40%, transparent), ${NEU.out}`
          : NEU.out,
        transform: isDropTarget ? 'translateY(-2px)' : 'translateY(0)',
        transition: `box-shadow 220ms cubic-bezier(0.22,1,0.36,1), transform 220ms cubic-bezier(0.22,1,0.36,1)`,
        cursor: selectable ? 'pointer' : 'default',
      }}
    >
      {/* Header: big free-floating logo + strong acronym */}
      <div className="flex items-center gap-3">
        <CommitteeLogo committee={committee} size={54} alt={committee.name} />
        <div className="min-w-0 flex-1">
          <p title={committee.name} className="[overflow-wrap:anywhere]" style={{ fontSize: 22, fontWeight: 900, color: NEU.forest, fontFamily: OUTFIT, letterSpacing: '0.01em', lineHeight: 1.05 }}>
            {labels.big}
          </p>
          {labels.full && (
            <p className="[overflow-wrap:anywhere]" style={{ fontSize: 11.5, color: NEU.muted, fontFamily: OUTFIT, marginTop: 1 }}>{labels.full}</p>
          )}
        </div>
        <span className="flex items-center gap-1 flex-shrink-0" style={{ fontSize: 13, fontWeight: 900, color: NEU.ink, fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>
          <Gavel size={13} strokeWidth={2.4} style={{ color: NEU.deepGold }} />
          {chairIds.length}
        </span>
      </div>

      {/* Dais */}
      <div className="mt-3.5">
        <p style={{ fontSize: 10, color: NEU.deepGold, fontFamily: MONO, letterSpacing: '0.12em', fontWeight: 700, marginBottom: 6 }}>DAIS</p>
        {dais.length === 0 && invites.length === 0 ? (
          /* Counts BOTH. A committee with an invite out is not chairless, and
             saying so above the invitee rendered directly below was the bug. */
          <p style={{ fontSize: 11, color: NEU.muted, fontFamily: OUTFIT }}>No chairs assigned yet.</p>
        ) : (
          <div className="flex flex-col gap-1.5 pr-0.5">
            {dais.map((ch, i) => {
              const userId = idAligned ? chairIds[i] : undefined;
              return (
                <NeuInset key={`${ch.name}-${i}`} small className="flex items-center gap-2 px-2.5 py-1.5">
                  {/* Reuses the idAligned guard above — a dais entry only links when
                      chair_user_ids lines up with display_chairs. The enclosing panel
                      is a <div> with onClick (not a <button>), hence nested; the X
                      remove button below is a sibling, never inside the link. */}
                  <PersonAvatar name={ch.name} url={ch.avatar_url} size={24} userId={userId} nested />
                  <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT }}>
                    <StackedName name={ch.name} size={12} weight={700} color={NEU.ink} restColor={NEU.inkSoft} />
                  </span>
                  {userId && (
                    <button
                      onClick={e => { e.stopPropagation(); onRemoveChair(userId, ch.name); }}
                      title={`Remove ${ch.name} from the dais`}
                      className="focus:outline-none flex-shrink-0"
                      style={{ color: NEU.muted, lineHeight: 0 }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = NEU.muted; }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </NeuInset>
              );
            })}
          </div>
        )}

        {/* Invitees sit IN the dais, not in a section of their own further
            down. Someone who has been invited is already part of this
            committee as far as the secretariat is concerned; they are just
            not confirmed. Greyed, with the badge saying why. The gavel count
            in the header deliberately still counts only accepted chairs. */}
        {invites.length > 0 && (
          <div className="flex flex-col gap-1.5 pr-0.5" style={{ marginTop: dais.length ? 6 : 0 }}>
            {invites.map(inv => (
              <NeuInset key={inv.id} small className="flex items-center gap-2 px-2.5 py-1.5" style={{ opacity: 0.72 }}>
                <span
                  className="inline-flex items-center gap-1 flex-shrink-0"
                  style={{ fontSize: 12, fontWeight: 700, fontFamily: OUTFIT, color: '#8A6614' }}
                >
                  <Clock size={14} strokeWidth={2.4} aria-hidden="true" />
                  Pending
                </span>
                <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT }}>
                  <StackedName name={inv.profiles?.display_name ?? inv.invited_name ?? inv.email} size={12} weight={700} color="#7A5A10" />
                </span>
                <button
                  onClick={e => { e.stopPropagation(); onRevokeInvite(inv); }}
                  title="Revoke invite"
                  className="focus:outline-none flex-shrink-0"
                  style={{ color: NEU.muted, lineHeight: 0 }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = NEU.muted; }}
                >
                  <X size={12} />
                </button>
              </NeuInset>
            ))}
          </div>
        )}
      </div>

      {/* Invite */}
      <button
        onClick={e => { e.stopPropagation(); onInvite(); }}
        className="mt-3.5 rounded-full py-2 text-xs font-bold focus:outline-none flex items-center justify-center gap-1.5"
        style={{ color: NEU.forest, backgroundColor: NEU.surface, boxShadow: NEU.outSm, border: 'none', fontFamily: OUTFIT, letterSpacing: 0, cursor: 'pointer' }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSm; }}
      >
        <Plus size={12} strokeWidth={2.6} /> Invite chair
      </button>
    </div>
  );
}

// ── Local mutation ledger ─────────────────────────────────────────────────────
// Every allocation on this board is written optimistically and then confirmed
// by a silent refetch. `loadSeq` only orders load against load, which is not
// enough: a load already in flight when the NEXT assignment is made carries a
// snapshot taken before that write, and replacing `accepted` / `committees`
// wholesale with it puts the delegate back in the rail and drops the seat that
// is visibly on screen. That is what "fast successive assignments bug out"
// looks like.
//
// So each local change is also recorded here with a monotonic stamp, and every
// load merges instead of replacing: anything the incoming snapshot cannot yet
// know about is re-applied on top of it. A record is retired only once a load
// that STARTED AFTER the write actually settled comes back agreeing with it.
type LocalMutation =
  | { kind: 'seat'; settled: number | null; at: number; appId: string; committeeId: string; row: AllocationRow; app: AcceptedApp }
  | { kind: 'free'; settled: number | null; at: number; allocationId: string; committeeId: string | null; app: AcceptedApp | null }
  | { kind: 'seat-society'; settled: number | null; at: number; committeeId: string; rows: AllocationRow[] };

// A settled write that later loads still disagree with must not pin the board
// forever (that would be the old bug with the sign flipped). Long enough to
// cover a slow round trip, short enough that a genuinely lost write shows the
// server's truth on its own. Only a load can age a record out, so this can
// only fire if a load actually runs once the record is that old — which is
// what RECONCILE_MAX_RETRIES below guarantees.
const LOCAL_MUTATION_TTL_MS = 20000;

// How long a reconcile waits for more actions before it runs, so a burst of
// assignments produces ONE trailing load.
const RECONCILE_DELAY_MS = 450;

// Follow-up reconciles allowed after a load that left the ledger non-empty.
//
// Nothing else revisits a held record: this page has no polling and no
// visibilitychange listener, and a load never schedules another load, so the
// last load of a burst used to be a record's final chance to retire. A write
// that silently no-opped (an RLS-rejected 0-row update) therefore pinned a
// seat to a value the database does not have, with no indicator, because the
// busy state had already cleared, and LOCAL_MUTATION_TTL_MS could never fire.
//
// So a load that leaves the ledger non-empty arms another one, backing off
// RECONCILE_DELAY_MS * 2^n. Six retries put the LAST pass at 63x the delay
// (~28s) after the burst, which is past LOCAL_MUTATION_TTL_MS — so if the
// server still disagrees by then, that pass expires the record through the
// ordinary age check at the top of mergeLocalMutations and the server value
// finally shows. Six is the smallest bound that clears the TTL.
const RECONCILE_MAX_RETRIES = 6;

/** Every application / user that holds a seat in the snapshot, temp rows included. */
function seatedIdentitiesIn(comms: CommitteeData[]) {
  const appIds = new Set<string>();
  const userIds = new Set<string>();
  const seatByKey = new Map<string, { allocationId: string; committeeId: string; countryCode: string; countryName: string }>();
  for (const c of comms) {
    for (const a of c.conference_allocations) {
      const seat = { allocationId: a.id, committeeId: c.id, countryCode: a.country_code, countryName: a.country_name };
      if (a.application_id) { appIds.add(a.application_id); seatByKey.set(`app:${a.application_id}`, seat); }
      // A DELEGATION (block) seat has neither, so it can never mark a person.
      if (a.user_id) { userIds.add(a.user_id); seatByKey.set(`usr:${a.user_id}`, seat); }
    }
  }
  return { appIds, userIds, seatByKey };
}

// Self-heal for the bug above: an applicant whose status flip failed reads
// 'accepted' while an allocation row for them already exists. The allocation is
// the truth, so they leave the unassigned rail (and therefore the suggestion
// pool) even before the status is repaired.
function splitAlreadySeated(apps: AcceptedApp[], comms: CommitteeData[]) {
  const { appIds, userIds, seatByKey } = seatedIdentitiesIn(comms);
  const unseated: AcceptedApp[] = [];
  const stale: AcceptedApp[] = [];
  for (const a of apps) {
    const uid = a.user_id ?? a.profiles?.id ?? null;
    if (appIds.has(a.id) || (uid && userIds.has(uid))) stale.push(a);
    else unseated.push(a);
  }
  return { unseated, stale, seatByKey };
}

/**
 * Re-apply pending local changes on top of a freshly loaded snapshot, and
 * retire the records the server has caught up with. `startStamp` is the ledger
 * clock read when this load STARTED, so a record settled after that point is
 * one the snapshot provably predates.
 */
function mergeLocalMutations(
  pending: Map<string, LocalMutation>,
  apps: AcceptedApp[],
  comms: CommitteeData[],
  startStamp: number,
): { apps: AcceptedApp[]; comms: CommitteeData[] } {
  if (pending.size === 0) return { apps, comms };

  const { appIds: seatedAppIds } = seatedIdentitiesIn(comms);
  const allocIds = new Set<string>();
  for (const c of comms) for (const a of c.conference_allocations) allocIds.add(a.id);

  // 1. Retire what this snapshot already confirms.
  const now = Date.now();
  for (const [key, m] of Array.from(pending)) {
    if (now - m.at > LOCAL_MUTATION_TTL_MS) { pending.delete(key); continue; }
    if (m.settled === null || m.settled > startStamp) continue; // load predates the write
    if (m.kind === 'seat') {
      if (seatedAppIds.has(m.appId)) pending.delete(key);
    } else if (m.kind === 'free') {
      if (!allocIds.has(m.allocationId)) pending.delete(key);
    } else if (m.rows.every(r => comms.some(c => c.id === m.committeeId && c.conference_allocations.some(
      a => !a.id.startsWith('temp-') && a.society_id === r.society_id && a.country_code === r.country_code && a.seat === r.seat,
    )))) {
      pending.delete(key);
    }
  }
  if (pending.size === 0) return { apps, comms };

  // 2. Re-apply whatever is still pending.
  const removeAppIds = new Set<string>();
  const restoreApps: AcceptedApp[] = [];
  const dropAllocIds = new Set<string>();
  const addRows = new Map<string, AllocationRow[]>();
  const queueRow = (committeeId: string, row: AllocationRow) => {
    const list = addRows.get(committeeId);
    if (list) list.push(row);
    else addRows.set(committeeId, [row]);
  };

  for (const m of pending.values()) {
    if (m.kind === 'seat') {
      removeAppIds.add(m.appId);
      // Only re-add the temp row when the snapshot carries no row for this
      // application at all, otherwise a load that DID see the real row would
      // leave the delegate seated twice.
      if (!seatedAppIds.has(m.appId)) queueRow(m.committeeId, m.row);
    } else if (m.kind === 'free') {
      dropAllocIds.add(m.allocationId);
      if (m.app) restoreApps.push(m.app);
    } else {
      for (const r of m.rows) {
        const present = comms.some(c => c.id === m.committeeId && c.conference_allocations.some(
          a => a.society_id === r.society_id && a.country_code === r.country_code && a.seat === r.seat,
        ));
        if (!present) queueRow(m.committeeId, r);
      }
    }
  }

  // Restore first, then remove: a change-seat in progress frees the old row and
  // seats the same delegate elsewhere, and the seat must win.
  const byId = new Map(apps.map(a => [a.id, a]));
  for (const a of restoreApps) if (!byId.has(a.id)) byId.set(a.id, a);
  for (const id of removeAppIds) byId.delete(id);

  const nextComms = (dropAllocIds.size === 0 && addRows.size === 0)
    ? comms
    : comms.map(c => {
        const add = addRows.get(c.id);
        const kept = dropAllocIds.size === 0
          ? c.conference_allocations
          : c.conference_allocations.filter(a => !dropAllocIds.has(a.id));
        if (!add && kept === c.conference_allocations) return c;
        return { ...c, conference_allocations: add ? [...kept, ...add] : kept };
      });

  return { apps: Array.from(byId.values()), comms: nextComms };
}

// ── AssignmentPage ────────────────────────────────────────────────────────────

// No mode selector on the page (12 Oct 2026, owner: "remove the
// delegates-chairs-delegations-independents completely"). The page opens on the
// Delegates board. The other three views are still here and reachable ONLY by
// link: ?mode=chairs (chairs are also managed on the Committees page),
// ?mode=delegations[&delegation=<society id>] (Applications → Delegations →
// "Open in Allocations") and ?mode=independents (no link points at it).
export default function AssignmentPage() {
  const { conference, refreshConferenceQuiet } = useManage();
  const { session, loading: authLoading } = useAuth();
  /** The stable half of `session`. AuthProvider replaces the session OBJECT on
   *  every auth event (token refresh, tab focus); the token is a string and
   *  only changes when it really changes, so it is what loader deps key on.
   *  The action handlers below keep using `session` — they need `session.user`
   *  and they run on a click, not off a dependency array. */
  const accessToken = session?.access_token;
  const [accepted, setAccepted] = useState<AcceptedApp[]>([]);
  const [committees, setCommittees] = useState<CommitteeData[]>([]);
  const [chairApps, setChairApps] = useState<ChairApp[]>([]);
  const [chairInvites, setChairInvites] = useState<PendingChairInvite[]>([]);
  const [history, setHistory] = useState<Record<string, UserHistory>>({});
  /** People whose MUN history has been read this visit. */
  const historyRead = useRef(new Set<string>());
  const [mode, setMode] = useState<'delegates' | 'chairs' | 'delegations' | 'independents' | 'delegation-seats'>('delegates');
  // ?release=unsent (the dashboard's "never told their seat" row) opens the
  // allocation email picker with the unsent delegates ticked. It only OPENS the
  // picker; sending is still the organiser's press. Read once, then dropped
  // from the URL so a reload does not reopen it.
  const [releaseFromDashboard, setReleaseFromDashboard] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('release') === 'unsent') setReleaseFromDashboard(true);
  }, []);
  const clearReleaseFromDashboard = useCallback(() => {
    setReleaseFromDashboard(false);
    const url = new URL(window.location.href);
    url.searchParams.delete('release');
    window.history.replaceState({}, '', url.toString());
  }, []);
  // Deep link from Applications → Delegations ("Open in Allocations"):
  // ?mode=delegations&delegation=<society id>. Read once after mount, so the
  // server render and the first client render agree.
  const dropCommitteeParam = () => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('committee')) return;
    url.searchParams.delete('committee');
    replaceUrlInPlace(url.pathname + url.search + url.hash);
  };
  const [deepDelegationId, setDeepDelegationId] = useState<string | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const m = q.get('mode');
    if (m === 'delegates' || m === 'chairs' || m === 'delegations' || m === 'independents' || m === 'delegation-seats') setMode(m);
    const d = q.get('delegation') ?? (m === 'delegation-seats' ? q.get('society') : null);
    if (d) setDeepDelegationId(d);
    // ?committee=<id> (a committee pressed on the dashboard) opens that committee.
    const c = q.get('committee');
    if (c) setOverviewCommitteeId(c);
    const pay = railPayFromUrl(q.get('pay'));
    if (pay !== 'all') setRailPayState(pay);
  }, []);
  const [loading, setLoading] = useState(true);
  // Prompt 86: a visible load whose committees or applications read failed
  // twice. The board keeps what it had; the empty state waits for a load that
  // really succeeded (loadedOk).
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadedOk, setLoadedOk] = useState(false);
  // What each person owes and paid, from the invoices (src/lib/applicationMoney.ts).
  const { money, reload: reloadMoney } = useConferenceMoney(conference?.id);
  // Crisis committees only: the characters each person played before (SQL 074). Read again when a crisis seat changes.
  const crisisSeats = committees.filter(c => c.committee_type === 'crisis');
  const trails = useAllocationTrails(
    crisisSeats.length > 0 ? conference?.id : null,
    crisisSeats.flatMap(c => c.conference_allocations.map(a => `${a.id}:${a.user_id}:${a.country_code}`)).join('|'),
  );
  // The rail's payment filter (RailPaymentFilter, owner 15 Nov 2026), from the
  // invoices (src/lib/applicationMoney.ts), kept in the URL as ?pay=.
  const [railPay, setRailPayState] = useState<RailPay>('all');
  const setRailPay = useCallback((v: RailPay) => {
    setRailPayState(v);
    const url = new URL(window.location.href);
    if (v === 'all') url.searchParams.delete('pay'); else url.searchParams.set('pay', v);
    replaceUrlInPlace(url.pathname + url.search + url.hash);
  }, []);
  const [assignModal, setAssignModal] = useState<{ committeeId: string; preSlot?: SlotRow; preSeat?: number; preApp?: AcceptedApp; moveFrom?: AllocationRow; freeMoveFirst?: { committeeId: string } } | null>(null);
  const [overviewCommitteeId, setOverviewCommitteeId] = useState<string | null>(null);
  // The seat board opened the committee pop-up with a person open (or dropped
  // on a ring): its open seats seat that person (owner, 22 Oct 2026).
  const [overviewSeat, setOverviewSeat] = useState<{ committeeId: string; personId: string; onSeat: (sug: Suggestion) => void } | null>(null);
  // Delegation-purity safeguard: set whenever an individual-delegate
  // assignment path (drop modal, slot-first assign modal, one-click
  // suggestion) hits a double country whose other seat belongs to a
  // delegation the incoming applicant isn't part of.
  // The suggestion awaiting confirmation (AssignConfirmDialog). ASSIGN on a
  // suggestion card only opens this; nothing is written until it is confirmed.
  const [confirmSuggestion, setConfirmSuggestion] = useState<Suggestion | null>(null);
  // "Send allocation emails manually instead" in that pop-up is saving.
  const [introSwitching, setIntroSwitching] = useState(false);
  // The buffered allocation email stamps send_after from the database clock.
  useEffect(() => { ensureServerClock(); }, []);
  const [conflict, setConflict] = useState<{ committee: CommitteeData; app: AcceptedApp; slot: SlotRow; seat: number; sibling: AllocationRow } | null>(null);
  // Chairs board interactions
  const [selectedChairAppId, setSelectedChairAppId] = useState<string | null>(null);
  const [dragChairAppId, setDragChairAppId] = useState<string | null>(null);
  const [chairDropTargetId, setChairDropTargetId] = useState<string | null>(null);
  const [inviteModalCommitteeId, setInviteModalCommitteeId] = useState<string | null>(null);
  const [sendingAllocationEmails, setSendingAllocationEmails] = useState(false);
  const [pendingAuto, setPendingAuto] = useState<boolean | null>(null);
  const [quickAssigning, setQuickAssigning] = useState<string | null>(null); // suggestion key in flight
  const { draftNotices, pushDraftNotice, dismissDraftNotice } = useDraftNotices();
  const { confirm, modal: confirmModal } = useConfirmModal();

  // Organizer action feedback lands as the glass card top right (the manage
  // layout's NotificationStack). Same (kind, msg) signature the whole page —
  // and the Delegations/Independents views — already call.
  const showFlash = useCallback((kind: 'ok' | 'err', msg: string) => {
    if (kind === 'ok') notifyOk(msg, 'assignment');
    else notifyErr(msg, 'assignment');
  }, []);

  // Monotonic sequence for loads, a slow older response never overwrites a
  // newer one (silent background refetches can race with each other and with
  // full loads). This orders load against LOAD only, which is why the ledger
  // below exists: it orders load against WRITE.
  const loadSeq = useRef(0);

  // See LocalMutation. `mutSeq` is the ledger clock: it ticks when a write
  // settles, and each load records its value at the moment it started.
  const localMutations = useRef(new Map<string, LocalMutation>());
  const mutSeq = useRef(0);
  // Applications repaired once per page life, so a stale row cannot put the
  // client into a repair loop.
  const healedAppIds = useRef(new Set<string>());

  function noteLocalMutation(key: string, m: LocalMutation) {
    localMutations.current.set(key, m);
  }
  /** The write landed: from here a load that starts later may retire this record. */
  function settleLocalMutation(key: string) {
    const m = localMutations.current.get(key);
    if (m) m.settled = ++mutSeq.current;
  }
  function dropLocalMutation(key: string) {
    localMutations.current.delete(key);
  }

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!conference) return;
    if (!accessToken) return;
    // The money map re-reads with every load of the board.
    void reloadMoney();
    const seq = ++loadSeq.current;
    const startStamp = mutSeq.current;
    // silent: background refresh, never flips the page-level loading flag,
    // so the board stays mounted and interactive while fresh data arrives.
    if (!opts?.silent) setLoading(true);
    const supabase = getAuthedClient(accessToken);

    const fetchAll = () => Promise.all([
      supabase
        .from('applications')
        .select(`
          id, user_id, role, experience_level, is_head_delegate, society_id, payment_status,
          attending, invited_email, invited_name, submitted_at, decided_at,
          profiles (id, display_name, email, nationality, date_of_birth, mun_experience_level, avatar_url),
          societies (name, city),
          application_preferences (
            preference_order, country_code, country_name, conference_committee_id,
            conference_committees (name, abbreviation)
          )
        `)
        .eq('conference_id', conference.id)
        .eq('status', 'accepted')
        .in('role', ['delegate', 'head-delegate']),
      supabase
        .from('conference_committees')
        .select(`
          id, name, abbreviation, difficulty, total_slots, logo_url, chair_user_ids, display_chairs, committee_type, groups,
          committee_country_slots (id, country_code, country_name, delegation_size, importance, logo_url, group_id),
          conference_allocations (
            id, user_id, country_code, country_name, allocation_sent, allocation_sent_at, application_id, society_id, seat,
            profiles (id, display_name, email, nationality, date_of_birth, mun_experience_level, avatar_url),
            delegation:society_id (name),
            applications:application_id (
              invited_name, experience_level, role, is_head_delegate, society_id, payment_status, attending, invited_email,
              societies (name),
              application_preferences (preference_order, country_code, country_name, conference_committee_id, conference_committees (name, abbreviation))
            )
          )
        `)
        .eq('conference_id', conference.id)
        .order('name', { ascending: true }),
      supabase
        .from('applications')
        .select(`
          id, user_id, status, assigned_committee_id, experience_level, attending, submitted_at,
          profiles (id, display_name, email, avatar_url)
        `)
        .eq('conference_id', conference.id)
        .eq('role', 'chair')
        .in('status', ['accepted', 'assigned']),
      supabase
        .from('conference_chair_invites')
        .select('id, committee_id, email, token, invited_name, profiles (display_name)')
        .eq('conference_id', conference.id)
        .eq('status', 'pending'),
    ]);

    // Prompt 86: a failed committees or applications read is never an empty
    // list. Retry once after 1.5 s; if it fails again keep what is on screen.
    const coreFailed = (r: Awaited<ReturnType<typeof fetchAll>>) =>
      !!r[0].error || r[0].data == null || !!r[1].error || r[1].data == null;
    let results = await fetchAll();
    if (seq !== loadSeq.current) return; // stale response, a newer load superseded this one
    if (coreFailed(results)) {
      await new Promise(r => setTimeout(r, 1500));
      if (seq !== loadSeq.current) return;
      results = await fetchAll();
      if (seq !== loadSeq.current) return;
    }
    if (coreFailed(results)) {
      console.warn('[allocations] load failed:', friendlyError(results[1].error ?? results[0].error, 'Committees or applications did not load.'));
      // A silent refresh changes nothing on screen; the next one tries again.
      if (!opts?.silent) {
        setLoading(false);
        setLoadFailed(true);
      }
      return;
    }
    const [appRes, commRes, chairRes, inviteRes] = results;

    const apps = ((appRes.data ?? []) as unknown as AcceptedApp[]).filter(a => a.attending !== false);
    const comms = (commRes.data ?? []) as unknown as CommitteeData[];

    // Anyone the server already has a seat for leaves the rail even if their
    // application still reads 'accepted' (a status flip that never landed).
    const { unseated, stale, seatByKey } = splitAlreadySeated(apps, comms);
    const merged = mergeLocalMutations(localMutations.current, unseated, comms, startStamp);

    setAccepted(merged.apps);
    setCommittees(merged.comms);
    // The side reads keep their last good copy when they fail.
    if (!chairRes.error) setChairApps((chairRes.data ?? []) as unknown as ChairApp[]);
    if (!inviteRes.error) setChairInvites((inviteRes.data ?? []) as unknown as PendingChairInvite[]);
    setLoadFailed(false);
    setLoadedOk(true);
    setLoading(false);

    // Repair the rows the UI just healed above, so the next organiser to open
    // this board does not have to heal them again. Fire and forget: if RLS
    // refuses the write the display fix still stands and nothing is worse than
    // it was.
    // A seat this device has just deallocated is still in the snapshot, and
    // "seated row + accepted status" is exactly what it looks like. Repairing
    // that one would put the delegate straight back in the committee they were
    // removed from, so pending frees are excluded.
    const pendingFreeIds = new Set<string>();
    for (const m of localMutations.current.values()) if (m.kind === 'free') pendingFreeIds.add(m.allocationId);

    const toRepair = stale.filter(a => !healedAppIds.current.has(a.id));
    for (const a of toRepair) {
      const held = seatByKey.get(`app:${a.id}`) ?? (a.profiles?.id ? seatByKey.get(`usr:${a.profiles.id}`) : undefined);
      if (!held || pendingFreeIds.has(held.allocationId)) continue;
      healedAppIds.current.add(a.id);
      void supabase.from('applications').update({
        status: 'assigned',
        assigned_committee_id: held.committeeId,
        assigned_country_code: held.countryCode,
        assigned_country_name: held.countryName,
      }).eq('id', a.id).eq('status', 'accepted').then(() => {}, () => {});
    }

    // Enrich with MUN history (CV entries + platform awards), non-blocking. Read once per
    // person: allocating somebody must not download everybody's history again.
    const freshIds = Array.from(new Set(apps.map(a => a.profiles?.id).filter(Boolean) as string[])).filter(id => !historyRead.current.has(id));
    for (let k = 0; k < freshIds.length; k += 100) {
      const ids = freshIds.slice(k, k + 100);
      const [cvRes, awRes] = await Promise.all([
        supabase.from('mun_cv_entries').select('user_id, award').in('user_id', ids),
        // Published only: nominations are not history until the ceremony.
        supabase.from('conference_awards').select('user_id, award_label').eq('status', 'published').in('user_id', ids),
      ]);
      if (cvRes.error || awRes.error) return; // tried again on the next load
      const map: Record<string, UserHistory> = {};
      const ensure = (uid: string) => (map[uid] ??= { conferences: 0, awards: 0, awardLabels: [] });
      for (const row of (cvRes.data ?? []) as { user_id: string; award: string }[]) {
        const h = ensure(row.user_id);
        h.conferences += 1;
        if (row.award && row.award !== 'None') {
          h.awards += 1;
          h.awardLabels.push(row.award);
        }
      }
      for (const row of (awRes.data ?? []) as { user_id: string; award_label: string }[]) {
        const h = ensure(row.user_id);
        h.awards += 1;
        if (row.award_label) h.awardLabels.push(row.award_label);
      }
      for (const id of ids) historyRead.current.add(id);
      setHistory(prev => ({ ...prev, ...map }));
    }
    // Keyed on the TOKEN, not the session object: with `[conference]` alone
    // this callback is built once against whatever session existed when the
    // conference resolved, and if auth had not landed the guard above returns
    // early with nothing left to re-trigger the effect. The session object is
    // the wrong dep — its identity changes on every auth event, which would
    // reload the whole board on each token refresh.
  }, [conference, accessToken, reloadMoney]);

  useEffect(() => {
    if (authLoading) return;
    loadData();
  }, [authLoading, loadData]);

  // F1: the delegates/chairs board lives inline in this component (unlike
  // DelegationsView/IndependentsView, which remount and refetch on every
  // switch into them), so without this it keeps rendering data loaded at
  // page mount even after mutations made in the other two modes. Refetch
  // whenever a switch lands on delegates or chairs; the effect above already
  // covers the very first render.
  const modeMounted = useRef(false);
  useEffect(() => {
    if (!modeMounted.current) { modeMounted.current = true; return; }
    if (authLoading) return;
    // silent: keep showing the (possibly stale) board while fresh data loads
    // instead of wiping the whole page behind a spinner on every tab switch.
    if (mode === 'delegates' || mode === 'chairs') loadData({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Coalesced confirmation refetch. Every allocation write used to fire its own
  // silent load, so five assignments in five seconds meant five overlapping
  // loads all racing the writes that followed them. One trailing load now
  // confirms the whole burst, and the ledger keeps the board honest until it
  // arrives.
  //
  // One extra rule on top of the debounce: a load that comes back still holding
  // records arms another load, up to RECONCILE_MAX_RETRIES with an exponential
  // back-off. Without it the last load of a burst was the last load, full stop,
  // and a record the server never confirmed had no later pass to be aged out by.
  const reconcileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Follow-up passes already spent on the current disagreement. Reset by any
  // new action, so a fresh record always gets the full budget.
  const reconcileRetries = useRef(0);
  // Cleared on unmount, so a load that resolves after the board is gone cannot
  // arm a timer nothing is left to clear. Set (not just cleared) by the effect
  // below, because StrictMode's mount/unmount/mount would otherwise leave this
  // ref stuck false for the real mount.
  const reconcileAlive = useRef(true);
  useEffect(() => {
    reconcileAlive.current = true;
    return () => {
      reconcileAlive.current = false;
      if (reconcileTimer.current) clearTimeout(reconcileTimer.current);
      reconcileTimer.current = null;
    };
  }, []);

  /** Arm one silent load `delay` ms from now, replacing any pending one. */
  const armReconcile = useCallback((delay: number) => {
    if (!reconcileAlive.current) return;
    if (reconcileTimer.current) clearTimeout(reconcileTimer.current);
    reconcileTimer.current = setTimeout(() => {
      reconcileTimer.current = null;
      void loadData({ silent: true }).then(() => {
        // Unmounted while the load was in flight: arming here would leak a
        // timer past the cleanup above.
        if (!reconcileAlive.current) return;
        // Everything retired, or the budget is spent and mergeLocalMutations
        // has aged the survivors out. Either way the board matches the server.
        if (localMutations.current.size === 0 || reconcileRetries.current >= RECONCILE_MAX_RETRIES) {
          reconcileRetries.current = 0;
          return;
        }
        const attempt = reconcileRetries.current++;
        armReconcileRef.current(RECONCILE_DELAY_MS * 2 ** attempt);
      });
    }, delay);
  }, [loadData]);
  // Indirection so the timer callback can re-arm without armReconcile having to
  // close over itself.
  const armReconcileRef = useRef(armReconcile);
  useEffect(() => { armReconcileRef.current = armReconcile; }, [armReconcile]);

  const scheduleReconcile = useCallback(() => {
    reconcileRetries.current = 0;
    armReconcile(RECONCILE_DELAY_MS);
  }, [armReconcile]);

  // ── Optimistic allocation commit ────────────────────────────────────────────
  // Applies exactly the change the user made, the allocation appears in the
  // committee panel and the applicant leaves the unassigned rail, with a temp
  // row id. The real UUID arrives via a silent background refetch.
  // `persisted` = the insert already returned OK before this was called (every
  // modal path). Such a record can be retired by the very next load; an
  // optimistic one waits for its caller to settle it.
  function applyLocalAllocation(committee: CommitteeData, app: AcceptedApp, slot: SlotRow, seat: number, sent = false, persisted = false): AllocationRow {
    const row: AllocationRow = {
      id: `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      // null, not '': AllocationRow.user_id is string | null, and an imported
      // delegate genuinely has no user id until they claim their account.
      user_id: app.user_id ?? app.profiles?.id ?? null,
      country_code: slot.country_code,
      country_name: slot.country_name,
      allocation_sent: sent,
      allocation_sent_at: sent ? new Date().toISOString() : null,
      application_id: app.id,
      seat,
      profiles: app.profiles ? { display_name: app.profiles.display_name, avatar_url: app.profiles.avatar_url } : null,
      // society_id must be carried onto the temp row too — the delegation-
      // purity safeguard (allocationSocietyId) reads it off a sibling row,
      // and this optimistic row can itself be that sibling for a few hundred
      // ms until the silent refetch swaps in the real one.
      applications: { invited_name: app.invited_name ?? null, society_id: app.society_id ?? null },
    };
    setCommittees(prev => prev.map(c =>
      c.id === committee.id ? { ...c, conference_allocations: [...c.conference_allocations, row] } : c
    ));
    setAccepted(prev => prev.filter(a => a.id !== app.id));
    noteLocalMutation(`seat:${app.id}`, {
      kind: 'seat',
      settled: persisted ? ++mutSeq.current : null,
      at: Date.now(),
      appId: app.id,
      committeeId: committee.id,
      row,
      app,
    });
    return row;
  }


  // Restores exactly what applyLocalAllocation changed: drops the temp row and
  // puts the applicant back in the unassigned rail.
  function rollbackLocalAllocation(committeeId: string, app: AcceptedApp, tempRowId: string) {
    setCommittees(prev => prev.map(c =>
      c.id === committeeId ? { ...c, conference_allocations: c.conference_allocations.filter(a => a.id !== tempRowId) } : c
    ));
    setAccepted(prev => (prev.some(a => a.id === app.id) ? prev : [...prev, app]));
    // The change never happened, so no load should ever re-apply it.
    dropLocalMutation(`seat:${app.id}`);
  }

  // ── One-click assign (used by suggestion cards) ─────────────────────────────
  // Optimistic: the suggestion card disappears and the allocation shows in the
  // committee panel immediately; the insert persists in the background.
  // Keyed on the APPLICANT, not on applicant+slot. A delegate can only hold one
  // seat in the whole conference, so a second click on the same person in a
  // DIFFERENT committee is exactly the collision that has to be blocked, and
  // the old app+slot key waved it straight through.
  const inFlightAssignKeys = useRef(new Set<string>());
  function quickAssign(sug: Suggestion, emailNow: boolean = conference?.allocation_email_auto ?? true) {
    if (!session || !conference) return;
    const key = sug.app.id;
    const cardKey = `${sug.app.id}-${sug.slot.id}`;
    if (inFlightAssignKeys.current.has(key)) return;

    // Local pre-flight: the board already knows every seat it is showing, so a
    // delegate who holds one never reaches the insert. insertAllocation runs the
    // authoritative check against the DB; this one is instant and stops the
    // optimistic row from ever appearing.
    const heldRow = committees
      .flatMap(c => c.conference_allocations.map(a => ({ c, a })))
      .find(({ a }) => a.application_id === sug.app.id || (!!sug.app.profiles?.id && a.user_id === sug.app.profiles.id));
    if (heldRow) {
      showFlash('err', heldRow.c.id === sug.committee.id
        ? ALREADY_IN_COMMITTEE_MESSAGE
        : alreadySeatedMessage({
            label: committeeShortName(heldRow.c),
            country: heldRow.a.country_name,
          }));
      // Open the room they are actually in: its overview list is where the
      // "remove that seat first" affordance lives.
      setOverviewSeat(null);
      setOverviewCommitteeId(heldRow.c.id);
      return;
    }

    const byCountry = groupAllocationsByCountry(sug.committee.conference_allocations);
    // An exact seat picked in the committee pop-up (the seat board's "Seat
    // <Name>") is kept while it is still open; otherwise the lowest open seat.
    const pickedOpen = sug.seat != null && sug.seat >= 1 && sug.seat <= sug.slot.delegation_size
      && !(byCountry.get(sug.slot.country_code) ?? []).some(a => a.seat === sug.seat);
    const seat = pickedOpen ? sug.seat! : lowestOpenSeat(sug.slot, byCountry);
    const sibling = siblingSeatAllocation(sug.slot, byCountry);
    const siblingSoc = sibling ? allocationSocietyId(sibling) : null;
    if (sibling && siblingSoc !== (sug.app.society_id ?? null)) {
      setConflict({ committee: sug.committee, app: sug.app, slot: sug.slot, seat, sibling });
      return;
    }

    inFlightAssignKeys.current.add(key);
    setQuickAssigning(cardKey);
    const supabase = getAuthedClient(session.access_token);
    const conferenceId = conference.id;

    // With the buffer on, "emailed" is stamped by the database when the email
    // actually leaves, so the optimistic row does not claim it yet.
    const tempRow = applyLocalAllocation(sug.committee, sug.app, sug.slot, seat, emailNow && !allocationBufferSendAfter(0));
    showFlash('ok', `${sug.app.profiles?.display_name ?? sug.app.invited_name} allocated to ${sug.slot.country_name} in ${committeeShortName(sug.committee)}.`);

    (async () => {
      const err = await insertAllocation(
        supabase, conferenceId, sug.committee, sug.app, sug.slot, seat, session.user.id,
        emailNow, pushDraftNotice,
      );
      if (err) {
        rollbackLocalAllocation(sug.committee.id, sug.app, tempRow.id);
        // The seat was shown as filled and then silently vanished. ONE report
        // per click — inFlightAssignKeys makes a concurrent second call for the
        // same applicant impossible, and the .catch below is the other half of
        // this same branch, never an additional one.
        reportBlocked('assign delegate to committee', new Error(err), {
          conferenceId, committeeId: sug.committee.id, applicationId: sug.app.id, slotId: sug.slot.id,
        });
        showFlash('err', err);
        // insertAllocation refused off the DATABASE's view of the seats, so
        // this board's snapshot is provably behind it — "already allocated in
        // another committee" is exactly a seat we are not showing. Refetch, or
        // the suggestion engine offers the same delegate again immediately.
        scheduleReconcile();
        return;
      }
      // The row is real now, so a load that starts from here on may retire the
      // ledger record and swap the temp id for the real UUID.
      settleLocalMutation(`seat:${sug.app.id}`);
      scheduleReconcile();
    })().catch((e) => {
      rollbackLocalAllocation(sug.committee.id, sug.app, tempRow.id);
      reportBlocked('assign delegate to committee', e, {
        conferenceId, committeeId: sug.committee.id, applicationId: sug.app.id, slotId: sug.slot.id,
      });
      showFlash('err', 'Could not save this allocation.');
      // The other half of the branch above: the insert may still have landed
      // before it threw, so the rollback we just did is a guess. Go and look.
      scheduleReconcile();
    }).finally(() => {
      inFlightAssignKeys.current.delete(key);
      setQuickAssigning(prev => (prev === cardKey ? null : prev));
    });
  }

  // ── Assign on a suggestion card (and a drop on an open seat) ──────────────
  // Owner, 21 Oct 2026: the "this sends an email" pop-up is shown on the
  // organiser's FIRST allocation only (per user, this browser), and only when
  // assigning really emails. Every later press assigns at once.
  function requestQuickAssign(sug: Suggestion) {
    const emailsOnAssign = (conference?.allocation_email_auto ?? true) && allocTemplateEnabled !== false;
    if (emailsOnAssign && !assignIntroSeen(session?.user?.id)) {
      setConfirmSuggestion(sug);
      return;
    }
    quickAssign(sug);
  }

  /** The pop-up's quiet way out: this conference goes to manual release (the
   *  one shared verified save), then this delegate is assigned with no email. */
  function assignWithManualRelease(sug: Suggestion, dontShowAgain: boolean) {
    if (!session || !conference || introSwitching) return;
    setIntroSwitching(true);
    setPendingAuto(false);
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const res = await saveAllocationEmailAuto(supabase, conference.id, false);
      if (!res.ok) {
        setPendingAuto(null);
        showFlash('err', 'Could not switch to manual release. Nothing was allocated.');
        return;
      }
      if (dontShowAgain) markAssignIntroSeen(session.user.id);
      setConfirmSuggestion(null);
      quickAssign(sug, false);
      showFlash('ok', 'Nobody is notified until you release allocations.');
      await refreshConferenceQuiet();
      setPendingAuto(null);
    })().catch(() => {
      setPendingAuto(null);
      showFlash('err', 'Could not switch to manual release. Nothing was allocated.');
    }).finally(() => setIntroSwitching(false));
  }

  // ── Allocation email release ───────────────────────────────────────────────
  // The whole "who has been told their committee and country" surface. There
  // used to be two adjacent header buttons here: SEND ALL ALLOCATIONS, which
  // flipped conference_allocations.allocation_sent and queued NO email at all,
  // and SEND ALLOCATION EMAILS, which queued emails and marked nobody. Both are
  // gone — queueAllocationEmails does the two together or neither.
  const allocationTargets: AllocationTarget[] = useMemo(() => {
    const out: AllocationTarget[] = [];
    for (const c of committees) {
      const label = committeeShortName(c);
      for (const a of c.conference_allocations) {
        // Delegation (block) seats have no application_id — the society holds
        // the country until it hands the seat to one of its delegates, and
        // there is nobody to email yet.
        if (!a.application_id) continue;
        out.push({
          applicationId: a.application_id,
          name: a.profiles?.display_name ?? a.applications?.invited_name ?? 'Unnamed delegate',
          committee: label,
          countryCode: a.country_code,
          countryName: a.country_name,
          sent: a.allocation_sent,
          sentAt: a.allocation_sent_at ?? null,
        });
      }
    }
    return out;
  }, [committees]);

  // The conference row is the truth; `pendingAuto` is only the in-flight
  // override that makes the toggle answer instantly. No mirroring effect —
  // once refreshConferenceQuiet lands, the override clears and the context
  // value takes over, which is also what the assign modals read.
  const autoAllocationEmail = pendingAuto ?? conference?.allocation_email_auto ?? true;

  // The Allocation Assigned TEMPLATE has its own on/off under Communications,
  // and an explicit off stops the email whatever the toggle above says (the
  // seat is still shown, prompt 121): queueEventEmail answers 'off', SILENTLY. SISMUN (23 Sep 2026) had the
  // toggle on "Sending automatically" and the template off, so 138 seated
  // delegates were never emailed while the bar claimed otherwise. The bar now
  // reads the template too. null = unknown / no row (a missing row self-heals
  // on the first send, see queueAllocationEmails), so only a real false warns.
  const [allocTemplateEnabled, setAllocTemplateEnabled] = useState<boolean | null>(null);
  const [turningOnAllocTemplate, setTurningOnAllocTemplate] = useState(false);
  const conferenceIdForTemplate = conference?.id ?? null;
  const accessTokenRef = useRef<string | null>(null);
  accessTokenRef.current = session?.access_token ?? null;
  const signedInUserId = session?.user?.id ?? null;
  useEffect(() => {
    const token = accessTokenRef.current;
    if (!conferenceIdForTemplate || !token) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await getAuthedClient(token)
        .from('email_templates')
        .select('enabled')
        .eq('conference_id', conferenceIdForTemplate)
        .eq('event_key', 'allocation_assigned')
        .maybeSingle();
      if (cancelled || error) return;
      setAllocTemplateEnabled(data ? (data as { enabled: boolean }).enabled : null);
    })();
    return () => { cancelled = true; };
  }, [conferenceIdForTemplate, signedInUserId]);

  // Turning the template back on only lets FUTURE seats email. It queues
  // nothing for delegates already seated; those stay "waiting" until the
  // organiser presses SEND → All new.
  function handleTurnOnAllocTemplate() {
    // Only reachable from the "Switched off" state, i.e. an existing row with
    // enabled = false, so turnOnDefaultEmail flips that row and inserts nothing.
    if (!session || !conference || turningOnAllocTemplate || allocTemplateEnabled !== false) return;
    setTurningOnAllocTemplate(true);
    const supabase = getAuthedClient(session.access_token);
    turnOnDefaultEmail(supabase, conference.id, 'allocation_assigned')
      .then(({ ok, error }) => {
        if (!ok) { showFlash('err', error ?? 'Could not turn allocation emails on.'); return; }
        setAllocTemplateEnabled(true);
        showFlash('ok', 'Allocation emails are on. Delegates you allocate from now on are emailed. Anyone already waiting is sent only when you press SEND.');
      })
      .catch(() => showFlash('err', 'Could not turn allocation emails on.'))
      .finally(() => setTurningOnAllocTemplate(false));
  }

  function handleToggleAutoAllocationEmail(next: boolean) {
    if (!session || !conference || pendingAuto !== null) return;
    setPendingAuto(next);
    const supabase = getAuthedClient(session.access_token);
    const conferenceId = conference.id;
    (async () => {
      // The one shared save (allocationEmails.tsx, also used by Communications).
      // An Allocation Assigned email switched off under Communications stays
      // off (Peter, 22 Dec 2026): Automatic then shows each seat without one,
      // and the bar says "Email off in Communications" beside its Turn on.
      const res = await saveAllocationEmailAuto(supabase, conferenceId, next);
      if (!res.ok) {
        showFlash('err', 'Could not change how allocation emails are sent.');
        return;
      }
      // The assign modals read conference.allocation_email_auto straight off
      // the manage context, so the context has to learn about this too.
      await refreshConferenceQuiet();
      showFlash('ok', allocationAutoSavedMessage(next, allocTemplateEnabled === false));
    })().catch(() => {
      showFlash('err', 'Could not change how allocation emails are sent.');
    }).finally(() => setPendingAuto(null));
  }

  async function handleReleaseAllocationEmails(applicationIds: string[], scope: 'new' | 'all' | 'custom') {
    if (!session || !conference || sendingAllocationEmails) return;
    const ids = Array.from(new Set(applicationIds));
    if (ids.length === 0) {
      showFlash('err', 'Nobody selected.');
      return;
    }
    // Re-sending is legitimate (a delegate who lost the email, a corrected
    // country), but it must never be a surprise — so say how many of this wave
    // have already had it.
    const idSet = new Set(ids);
    const alreadySent = allocationTargets.filter(t => t.sent && idSet.has(t.applicationId)).length;
    // With the email switched off, this only shows the seats (prompt 121).
    const { confirmed } = await confirm(allocTemplateEnabled === false ? {
      title: `Show ${ids.length} Allocation${ids.length === 1 ? '' : 's'}?`,
      body: `Each one sees their committee and country on Gavelling. No email is sent, because the Allocation Assigned email is off in Communications.${alreadySent > 0 ? ` ${alreadySent} of them already ${alreadySent === 1 ? 'sees' : 'see'} theirs.` : ''}`,
      confirmLabel: 'Show',
    } : {
      title: `Email ${ids.length} Delegate${ids.length === 1 ? '' : 's'}?`,
      body: alreadySent > 0
        ? `Each one is sent their own committee and country. ${alreadySent} of them ${alreadySent === 1 ? 'has' : 'have'} already had this email. They will get it again.`
        : 'Each one is sent their own committee and country.',
      confirmLabel: 'Send',
    });
    if (!confirmed) return;

    setSendingAllocationEmails(true);
    const supabase = getAuthedClient(session.access_token);
    try {
      // A wave sent by hand goes now: anyone of these still waiting in the
      // 3-minute buffer has that copy voided first, so nobody gets it twice.
      await cancelBufferedAllocationEmails(supabase, conference.id, ids);
      const result = await queueAllocationEmails(supabase, conference.id, ids);
      notifyIfNeeded(result, pushDraftNotice);
      const flash = allocationSendMessage(result, ids.length);
      showFlash(flash.kind, flash.msg);
      // Pull the real allocation_sent / allocation_sent_at back rather than
      // guessing which recipients the preference gate dropped.
      loadData({ silent: true });
    } catch (e) {
      reportBlocked('send allocation emails', e, { conferenceId: conference.id, recipientCount: ids.length, scope });
      showFlash('err', 'Could not send the allocation emails.');
    } finally {
      setSendingAllocationEmails(false);
    }
  }

  const inFlightRemoveIds = useRef(new Set<string>());
  // Double-click guards for chair-dais mutations (assign/remove share a
  // committee-id key; revoke uses the invite's own id).
  const inFlightChairIds = useRef(new Set<string>());
  const inFlightInviteIds = useRef(new Set<string>());
  function handleRemoveAllocation(allocation: AllocationRow) {
    if (!session || !conference) return;
    if (allocation.id.startsWith('temp-')) {
      showFlash('err', 'This allocation is still saving. Try again in a moment.');
      return;
    }
    if (inFlightRemoveIds.current.has(allocation.id)) return;
    inFlightRemoveIds.current.add(allocation.id);
    const supabase = getAuthedClient(session.access_token);
    const conferenceId = conference.id;
    const committeeId = committees.find(c => c.conference_allocations.some(a => a.id === allocation.id))?.id ?? null;

    // Optimistic: the row leaves the committee panel immediately.
    setCommittees(prev => prev.map(c => ({
      ...c,
      conference_allocations: c.conference_allocations.filter(a => a.id !== allocation.id),
    })));
    const mutKey = `free:${allocation.id}`;
    noteLocalMutation(mutKey, {
      kind: 'free',
      settled: null,
      at: Date.now(),
      allocationId: allocation.id,
      committeeId,
      // Carried so a load still holding the old snapshot puts them back in the
      // rail rather than showing them nowhere at all.
      app: allocation.application_id ? allocationToApp(allocation) : null,
    });

    const rollback = () => {
      dropLocalMutation(mutKey);
      if (!committeeId) return;
      setCommittees(prev => prev.map(c =>
        c.id === committeeId ? { ...c, conference_allocations: [...c.conference_allocations, allocation] } : c
      ));
    };

    (async () => {
      // Same ordering as before: delete first (awaited), then the application
      // status reset, then the email queue. An allocation email still waiting
      // in the 3-minute buffer is voided first: the delegate was never told.
      const voided = allocation.application_id
        ? await cancelBufferedAllocationEmails(supabase, conferenceId, [allocation.application_id])
        : new Set<string>();
      // RETURNING the row's own allocation_sent, so "were they ever told" is the
      // server's answer and not this board's possibly older snapshot.
      const { data: freed, error: delErr } = await supabase.from('conference_allocations').delete().eq('id', allocation.id).select('allocation_sent');
      if (delErr) {
        rollback();
        // The seat visibly emptied and then came back. inFlightRemoveIds keeps
        // this to one report per allocation per click.
        reportBlocked('remove delegate allocation', delErr, {
          conferenceId, allocationId: allocation.id, committeeId,
        });
        showFlash('err', 'Could not remove this allocation.');
        // The rollback restored a row the server refused to delete. Whether it
        // is still there, and in what shape, is now the server's answer to give.
        scheduleReconcile();
        return;
      }
      if (allocation.application_id) {
        await supabase.from('applications').update({
          status: 'accepted',
          assigned_committee_id: null,
          assigned_country_code: null,
          assigned_country_name: null,
          decided_by: session.user.id, decided_at: new Date().toISOString(),
        }).eq('id', allocation.application_id);

        // Only someone who was told their seat is told it is gone. An
        // allocation never released (manual release, or voided in the buffer)
        // must not reach the delegate through a "removed" email (owner, 21 Oct 2026).
        const freedRow = (freed ?? [])[0] as { allocation_sent?: boolean } | undefined;
        const wasTold = (freedRow ? !!freedRow.allocation_sent : allocation.allocation_sent) && !voided.has(allocation.application_id);
        if (wasTold) {
          try {
            const result = await queueEventEmail(supabase, conferenceId, 'allocation_removed', [allocation.application_id]);
            notifyIfNeeded(result, pushDraftNotice);
          } catch {
            // Email queueing is secondary, the removal stands.
            showFlash('err', 'Allocation removed, but the notification email could not be queued.');
          }
        }
      }
      settleLocalMutation(mutKey);
      scheduleReconcile(); // brings the delegate back into the unassigned rail
    })().catch((e) => {
      rollback();
      reportBlocked('remove delegate allocation', e, {
        conferenceId, allocationId: allocation.id, committeeId,
      });
      showFlash('err', 'Could not remove this allocation.');
      // The delete may have landed before the status reset or the email queue
      // threw, so the restored row is a guess. Let the server settle it.
      scheduleReconcile();
    }).finally(() => inFlightRemoveIds.current.delete(allocation.id));
  }

  async function handleAssignChair(chairApp: ChairApp, committee: CommitteeData) {
    const name = chairApp.profiles?.display_name ?? 'this applicant';
    const label = committeeShortName(committee);
    const { confirmed } = await confirm({
      title: 'Assign as Chair?',
      body: `Assign ${name} as chair of ${label}?`,
      confirmLabel: 'Assign',
    });
    if (!confirmed) return;
    if (!session || inFlightChairIds.current.has(committee.id)) return;
    inFlightChairIds.current.add(committee.id);
    const supabase = getAuthedClient(session.access_token);
    const nextIds = Array.from(new Set([...(committee.chair_user_ids ?? []), chairApp.user_id]));

    // Optimistic: the chair appears on the dais (and leaves the unassigned
    // rail, which derives from chair_user_ids) immediately. avatar_url comes
    // in with the silent refetch.
    const prevIds = committee.chair_user_ids;
    const prevDisplay = committee.display_chairs;
    const prevStatus = chairApp.status;
    const prevAssignedCommitteeId = chairApp.assigned_committee_id;
    const alreadyOnDais = (committee.chair_user_ids ?? []).includes(chairApp.user_id);
    setCommittees(prev => prev.map(c =>
      c.id === committee.id
        ? {
            ...c,
            chair_user_ids: nextIds,
            display_chairs: alreadyOnDais
              ? c.display_chairs
              : [...(c.display_chairs ?? []), { name: chairApp.profiles?.display_name ?? 'Chair', avatar_url: null }],
          }
        : c
    ));
    if (chairApp.status === 'accepted') {
      setChairApps(prev => prev.map(ca =>
        ca.id === chairApp.id ? { ...ca, status: 'assigned', assigned_committee_id: committee.id } : ca
      ));
    }
    setSelectedChairAppId(null);
    showFlash('ok', `${name} assigned as chair of ${label}.`);

    const rollback = () => {
      setCommittees(prev => prev.map(c =>
        c.id === committee.id ? { ...c, chair_user_ids: prevIds, display_chairs: prevDisplay } : c
      ));
      setChairApps(prev => prev.map(ca =>
        ca.id === chairApp.id ? { ...ca, status: prevStatus, assigned_committee_id: prevAssignedCommitteeId } : ca
      ));
    };

    (async () => {
      const { error } = await supabase.from('conference_committees').update({ chair_user_ids: nextIds }).eq('id', committee.id);
      if (error) {
        rollback();
        showFlash('err', `Could not assign ${name} to ${label}.`);
        // chair_user_ids was written off the array this client is holding, so a
        // refusal means that array is suspect. Same rule as the seat paths.
        scheduleReconcile();
        return;
      }
      if (chairApp.status === 'accepted') {
        await supabase.from('applications').update({ status: 'assigned', assigned_committee_id: committee.id, decided_by: session.user.id, decided_at: new Date().toISOString() }).eq('id', chairApp.id);
      }
      // Only newly added chairs get the email, not everyone already on the
      // dais, they'd get spammed one more time on every unrelated re-save.
      if (!alreadyOnDais && conference) {
        const result = await queueEventEmail(supabase, conference.id, 'chair_assigned', [chairApp.id]);
        notifyIfNeeded(result, pushDraftNotice);
      }
      loadData({ silent: true });
    })().catch(() => {
      rollback();
      showFlash('err', `Could not assign ${name} to ${label}.`);
      scheduleReconcile();
    }).finally(() => inFlightChairIds.current.delete(committee.id));
  }

  // Reverts the removed chair's application to 'accepted' only if they don't
  // chair any other committee, a chair on two daises stays 'assigned' after
  // losing one of them.
  async function handleRemoveChair(userId: string, committee: CommitteeData, name: string) {
    const label = committeeShortName(committee);
    const { confirmed } = await confirm({
      title: 'Remove This Chair?',
      body: `Remove ${name} from the ${label} dais?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!confirmed) return;
    if (!session || !conference || inFlightChairIds.current.has(committee.id)) return;
    inFlightChairIds.current.add(committee.id);
    const supabase = getAuthedClient(session.access_token);
    const conferenceId = conference.id;
    const nextIds = (committee.chair_user_ids ?? []).filter(id => id !== userId);
    const chairsElsewhere = committees.some(c => c.id !== committee.id && (c.chair_user_ids ?? []).includes(userId));

    // Optimistic: drop the chair from the dais (display_chairs stays aligned
    // with chair_user_ids by removing the matching index) and, if they chair
    // nowhere else, put their application back in the unassigned rail.
    const prevIds = committee.chair_user_ids;
    const prevDisplay = committee.display_chairs;
    const prevChairApps = chairApps;
    setCommittees(prev => prev.map(c => {
      if (c.id !== committee.id) return c;
      const ids = c.chair_user_ids ?? [];
      const dais = c.display_chairs ?? [];
      const idx = ids.indexOf(userId);
      const nextDisplay = ids.length === dais.length && idx >= 0 ? dais.filter((_, i) => i !== idx) : c.display_chairs;
      return { ...c, chair_user_ids: ids.filter(id => id !== userId), display_chairs: nextDisplay };
    }));
    if (!chairsElsewhere) {
      setChairApps(prev => prev.map(ca =>
        ca.user_id === userId ? { ...ca, status: 'accepted', assigned_committee_id: null } : ca
      ));
    }
    showFlash('ok', `${name} removed from ${label}.`);

    const rollback = () => {
      setCommittees(prev => prev.map(c =>
        c.id === committee.id ? { ...c, chair_user_ids: prevIds, display_chairs: prevDisplay } : c
      ));
      setChairApps(prevChairApps);
    };

    (async () => {
      const { error } = await supabase.from('conference_committees').update({ chair_user_ids: nextIds }).eq('id', committee.id);
      if (error) {
        rollback();
        showFlash('err', `Could not remove ${name} from ${label}.`);
        // nextIds was derived from the dais this client is showing, so a
        // refusal means that dais is suspect. Same rule as the seat paths.
        scheduleReconcile();
        return;
      }
      if (!chairsElsewhere) {
        await supabase.from('applications')
          .update({ status: 'accepted', assigned_committee_id: null, decided_by: session.user.id, decided_at: new Date().toISOString() })
          .eq('conference_id', conferenceId)
          .eq('user_id', userId)
          .eq('role', 'chair');
      }
      loadData({ silent: true });
    })().catch(() => {
      rollback();
      showFlash('err', `Could not remove ${name} from ${label}.`);
      scheduleReconcile();
    }).finally(() => inFlightChairIds.current.delete(committee.id));
  }

  async function handleRevokeInvite(invite: PendingChairInvite, committee: CommitteeData) {
    const label = invite.profiles?.display_name ?? invite.email;
    const { confirmed } = await confirm({
      title: 'Revoke This Invite?',
      body: `Revoke the chair invite sent to ${label} for ${committeeShortName(committee)}?`,
      confirmLabel: 'Revoke',
      danger: true,
    });
    if (!confirmed) return;
    if (!session || inFlightInviteIds.current.has(invite.id)) return;
    inFlightInviteIds.current.add(invite.id);
    const supabase = getAuthedClient(session.access_token);

    // Optimistic: the pending chip disappears immediately.
    setChairInvites(prev => prev.filter(i => i.id !== invite.id));
    showFlash('ok', `Invite to ${label} revoked.`);

    (async () => {
      const { error } = await supabase.from('conference_chair_invites').update({ status: 'revoked' }).eq('id', invite.id);
      if (error) {
        setChairInvites(prev => (prev.some(i => i.id === invite.id) ? prev : [...prev, invite]));
        showFlash('err', `Could not revoke the invite to ${label}.`);
        // The chip was put back on faith. The invite may already have been
        // revoked or accepted elsewhere, so ask.
        scheduleReconcile();
      }
    })().catch(() => {
      setChairInvites(prev => (prev.some(i => i.id === invite.id) ? prev : [...prev, invite]));
      showFlash('err', `Could not revoke the invite to ${label}.`);
      scheduleReconcile();
    }).finally(() => inFlightInviteIds.current.delete(invite.id));
  }

  function handleChairDropOnCommittee(committeeId: string, droppedChairAppId: string) {
    const chairAppId = droppedChairAppId || dragChairAppId;
    setDragChairAppId(null);
    setChairDropTargetId(null);
    if (!chairAppId) return;
    const chairApp = chairApps.find(ca => ca.id === chairAppId);
    const committee = committees.find(c => c.id === committeeId);
    if (!chairApp || !committee) return;
    handleAssignChair(chairApp, committee);
  }

  function handleChairClickOnCommittee(committee: CommitteeData) {
    if (!selectedChairAppId) return;
    const chairApp = chairApps.find(ca => ca.id === selectedChairAppId);
    if (!chairApp) return;
    handleAssignChair(chairApp, committee);
  }

  // Board panels default to difficulty ascending: the gentlest committees
  // (beginner / general assembly) first, hardest (expert) last, name as the
  // tiebreak. Used only for display order; lookups by id read `committees`.
  const sortedCommittees = useMemo(
    () => [...committees].sort(
      (a, b) => difficultyRank(a.difficulty) - difficultyRank(b.difficulty) || a.name.localeCompare(b.name)
    ),
    [committees],
  );

  // "Needs delegates": a relative signal across the whole board (assignmentFit.ts).
  const needyCommitteeIds = useMemo(() => computeNeedyCommitteeIds(committees), [committees]);

  // ── Suggestions (global, across all committees) ─────────────────────────────
  // Every accepted, attending applicant is a candidate — INCLUDING those with
  // no committee preferences (common in real data). A preference-less delegate
  // simply scores 0 on the preference terms; their suggestion is then driven
  // by committee fill-need, the seat-importance signal and their experience /
  // difficulty skill match, so they are never skipped here.
  // Everyone who already holds a seat anywhere in this conference, temp rows
  // included, so a seat taken a moment ago drops its holder out of the pool on
  // the very next render rather than at the next load.
  const seatedIdentities = useMemo(() => seatedIdentitiesIn(committees), [committees]);
  // Delegations already in SPREAD_SHARE of the committees: no concentration
  // penalty for them anywhere (see scoreSocietyFit).
  const spread = useMemo(() => spreadSocieties(committees), [committees]);

  if (!conference) return null;

  // ?mode=delegation-seats[&society=<id>]: "Give seats" (3C), its own screen.
  if (mode === 'delegation-seats') {
    return (
      <DelegationSeatsView
        conference={conference}
        initialSocietyId={deepDelegationId}
        onSingleDelegates={() => { setMode('delegates'); replaceUrlInPlace(`/manage/${conference.slug}/allocations`); }}
      />
    );
  }

  const assignModalCommittee = assignModal ? committees.find(c => c.id === assignModal.committeeId) ?? null : null;
  const overviewCommittee = overviewCommitteeId ? committees.find(c => c.id === overviewCommitteeId) ?? null : null;

  const invitesByCommittee = new Map<string, PendingChairInvite[]>();
  for (const inv of chairInvites) {
    const list = invitesByCommittee.get(inv.committee_id) ?? [];
    list.push(inv);
    invitesByCommittee.set(inv.committee_id, list);
  }
  const inviteModalCommittee = inviteModalCommitteeId ? committees.find(c => c.id === inviteModalCommitteeId) ?? null : null;

  // The seat board fills the window from lg up: the header stays put and only
  // its middle column scrolls.
  const seatBoardOn = mode === 'delegates' && !loading && committees.length > 0;

  return (
    <AllocationTrailsContext.Provider value={trails}>
    <div className={seatBoardOn ? 'gv-page lg:h-[calc(100dvh-var(--gv-mtop))] lg:flex lg:flex-col lg:overflow-hidden' : 'gv-page'}>
      {/* Header */}
      <PageTitle title="Allocations">
        {mode === 'delegates' && (
          <div className="flex items-center gap-5 flex-wrap">
          <AllocationEmailBar
            autoSend={autoAllocationEmail}
            onToggleAuto={handleToggleAutoAllocationEmail}
            togglePending={pendingAuto !== null}
            targets={allocationTargets}
            busy={sendingAllocationEmails}
            onSend={handleReleaseAllocationEmails}
            templateOff={allocTemplateEnabled === false}
            onTurnOnTemplate={handleTurnOnAllocTemplate}
            turningOnTemplate={turningOnAllocTemplate}
            openWithUnsent={releaseFromDashboard}
            onOpenedWithUnsent={clearReleaseFromDashboard}
          />
          </div>
        )}
      </PageTitle>

      <DraftNoticeList
        notices={draftNotices}
        conferenceSlug={conference.slug}
        onDismiss={dismissDraftNotice}
        onTurnOn={async (eventKey) => {
          if (!session) return;
          const supabase = getAuthedClient(session.access_token);
          await turnOnDefaultEmail(supabase, conference.id, eventKey);
        }}
      />

      {loading && (
        <div className="grid gap-4 lg:grid-cols-[316px_minmax(0,1fr)_316px]" aria-busy="true">
          {[0, 1, 2].map(i => <div key={i} className="gv-skeleton" style={{ height: 'min(560px, 60dvh)', borderRadius: 20, background: 'rgba(28,20,16,0.07)' }} />)}
        </div>
      )}

      {!loading && loadFailed && (
        <NeuCard style={{ padding: '48px 24px' }}>
          <div className="text-center">
            <div className="flex justify-center mb-3">
              <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Layers} size={48} />
            </div>
            <p className="font-black text-base mb-1" style={{ color: NEU.ink, fontFamily: OUTFIT }}>Couldn&apos;t Load Your Committees</p>
            <p className="text-sm mb-4" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>Check your connection and try again.</p>
            <NeuButton
              onClick={() => { setLoadFailed(false); void loadData(); }}
              style={{ padding: '8px 18px', fontSize: 13, letterSpacing: 0 }}
            >
              Try again
            </NeuButton>
          </div>
        </NeuCard>
      )}

      {!loading && !loadFailed && loadedOk && committees.length === 0 && (
        <NeuCard style={{ padding: '48px 24px' }}>
          <div className="text-center">
            <div className="flex justify-center mb-3">
              <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Layers} size={48} />
            </div>
            <p className="font-black text-base mb-1" style={{ color: NEU.ink, fontFamily: OUTFIT }}>No committees yet</p>
            <p className="text-sm" style={{ color: NEU.muted, fontFamily: OUTFIT }}>Add committees first before allocating delegates.</p>
          </div>
        </NeuCard>
      )}

      {seatBoardOn && (
        <SeatBoard
          accepted={accepted}
          committees={sortedCommittees}
          history={history}
          seated={seatedIdentities}
          spread={spread}
          needy={needyCommitteeIds}
          money={money}
          pay={railPay}
          onPay={setRailPay}
          busyKey={quickAssigning}
          locked={confirmSuggestion !== null}
          onAssign={requestQuickAssign}
          onOpenCommittee={(committeeId, seat) => {
            setOverviewSeat(seat ? { committeeId, personId: seat.personId, onSeat: seat.onSeat } : null);
            setOverviewCommitteeId(committeeId);
          }}
        />
      )}

      {!loading && committees.length > 0 && (
        <>
          {/* Chairs mode, mirrors delegates mode's anatomy: searchable
              unassigned rail on the left, drag/click-to-select committee
              cards on the right. No suggestions strip (no preference data). */}
          {mode === 'chairs' && (
            <div className="w-full">
              {/* No unassigned-chairs rail: chairs are invited per committee by
                  name + email. Masonry (CSS columns) so dais cards of different
                  heights pack tightly with no empty gaps between rows. */}
              <div className="columns-1 md:columns-2 2xl:columns-3" style={{ columnGap: '1rem' }}>
                {sortedCommittees.map(c => (
                  <div key={c.id} className="mb-4 break-inside-avoid">
                  <ChairBoardPanel
                    committee={c}
                    invites={invitesByCommittee.get(c.id) ?? []}
                    dragging={dragChairAppId !== null}
                    isDropTarget={chairDropTargetId === c.id}
                    selectable={selectedChairAppId !== null}
                    onDragOverPanel={() => setChairDropTargetId(c.id)}
                    onDragLeavePanel={() => setChairDropTargetId(prev => (prev === c.id ? null : prev))}
                    onDropPanel={chairAppId => handleChairDropOnCommittee(c.id, chairAppId)}
                    onClickPanel={() => handleChairClickOnCommittee(c)}
                    onRemoveChair={(userId, name) => handleRemoveChair(userId, c, name)}
                    onRevokeInvite={invite => handleRevokeInvite(invite, c)}
                    onInvite={() => setInviteModalCommitteeId(c.id)}
                  />
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Selected-chair banner (click path) */}
      {mode === 'chairs' && selectedChairAppId && (() => {
        const selectedChairApp = chairApps.find(ca => ca.id === selectedChairAppId);
        if (!selectedChairApp) return null;
        return (
          <div
            className="fixed left-1/2 z-40 flex items-center gap-2.5 px-5 py-3"
            style={{
              bottom: 24, transform: 'translateX(-50%)', borderRadius: 999,
              background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
              boxShadow: `0 12px 34px rgba(27,56,40,0.34), ${NEU.outSm}`,
            }}
          >
            <MousePointerClick size={14} style={{ color: NEU.gold, flexShrink: 0 }} />
            <p className="text-sm min-w-0" style={{ color: '#FFFFFF', fontFamily: OUTFIT }}>
              <span style={{ fontWeight: 700 }}>{selectedChairApp.profiles?.display_name}</span> selected. Click a committee to assign, or drag their card.
            </p>
            <button
              onClick={() => setSelectedChairAppId(null)}
              className="focus:outline-none flex-shrink-0"
              style={{ color: NEU.gold, marginLeft: 4, lineHeight: 0 }}
              title="Clear selection"
            >
              <X size={15} />
            </button>
          </div>
        );
      })()}

      {inviteModalCommittee && conference && (
        <InviteChairModal
          conferenceId={conference.id}
          committee={inviteModalCommittee}
          onClose={() => setInviteModalCommitteeId(null)}
          onInvited={name => {
            setInviteModalCommitteeId(null);
            showFlash('ok', `Invite sent to ${name}`);
            // The invite row (id/token) is server-minted, fetch it silently
            // instead of wiping the board behind a spinner.
            loadData({ silent: true });
          }}
        />
      )}

      {mode === 'delegations' && (
        <DelegationsView conference={conference} showFlash={showFlash} initialSocietyId={deepDelegationId} />
      )}

      {mode === 'independents' && (
        <IndependentsView conference={conference} showFlash={showFlash} />
      )}

      {/* Slot-first assign modal (from a panel's expanded slot list) */}
      {assignModal && assignModalCommittee && (
        <AssignModal
          key={assignModalCommittee.id}
          committee={assignModalCommittee}
          moveTargets={assignModal.freeMoveFirst ? sortedCommittees : undefined}
          onMoveTarget={id => setAssignModal(prev => (prev ? { ...prev, committeeId: id, preSlot: undefined, preSeat: undefined } : prev))}
          unassigned={accepted}
          spread={spread}
          preSelectedSlot={assignModal.preSlot}
          preSelectedSeat={assignModal.preSeat}
          preSelectedApp={assignModal.preApp}
          moveFrom={assignModal.moveFrom}
          freeMoveFirst={assignModal.freeMoveFirst}
          pushDraftNotice={pushDraftNotice}
          onClose={() => setAssignModal(null)}
          onConflict={payload => { setConflict({ committee: assignModalCommittee, ...payload }); setAssignModal(null); }}
          onAssigned={(app, slot, seat, sentEmail) => {
            // A dragged move freed the old seat inside the modal: drop it here
            // too, recorded like every other free so a stale load cannot bring
            // it back.
            const moved = assignModal.freeMoveFirst ? assignModal.moveFrom : undefined;
            if (moved) {
              setCommittees(prev => prev.map(c => ({
                ...c,
                conference_allocations: c.conference_allocations.filter(a => a.id !== moved.id),
              })));
              noteLocalMutation(`free:${moved.id}`, {
                kind: 'free',
                settled: ++mutSeq.current,
                at: Date.now(),
                allocationId: moved.id,
                committeeId: assignModal.freeMoveFirst?.committeeId ?? null,
                app: null,
              });
            }
            // Writes already succeeded inside the modal, commit the same
            // change locally and fetch the real row id silently.
            applyLocalAllocation(assignModalCommittee, app, slot, seat, sentEmail, true);
            scheduleReconcile();
          }}
        />
      )}

      {/* Click-into committee overview — list view with per-row detail + actions */}
      {overviewCommittee && (
        <CommitteeOverviewModal
          committee={overviewCommittee}
          history={history}
          onClose={() => { setOverviewCommitteeId(null); setOverviewSeat(null); dropCommitteeParam(); }}
          mode={(() => {
            const seatFor = overviewSeat && overviewSeat.committeeId === overviewCommittee.id ? overviewSeat : null;
            const person = seatFor ? accepted.find(a => a.id === seatFor.personId) ?? null : null;
            if (!seatFor || !person) return undefined;
            return {
              kind: 'person' as const,
              firstName: firstName(personName(person)),
              onSeat: (slot: SlotRow, seat: number) => {
                const ranked = rankSeatsForPerson(person, overviewCommittee, spread, needyCommitteeIds, { includeDisallowed: true })
                  .find(r => r.slot.id === slot.id);
                seatFor.onSeat({
                  app: person, committee: overviewCommittee, slot,
                  score: ranked?.score ?? 0, reasons: ranked?.reasons ?? [], seat,
                });
              },
            };
          })()}
          onRemoveAllocation={handleRemoveAllocation}
          onAssignSlot={(slot, seat) => setAssignModal({ committeeId: overviewCommittee.id, preSlot: slot, preSeat: seat })}
          onChangeAllocation={(alloc) => {
            // The same path as dragging someone: they keep their allocation until a new
            // one is picked, so closing the pop-up changes nothing.
            if (alloc.id.startsWith('temp-')) { showFlash('err', 'This allocation is still saving. Try again in a moment.'); return; }
            const committeeId = overviewCommittee.id;
            setOverviewCommitteeId(null);
            setOverviewSeat(null);
            setAssignModal({ committeeId, preApp: allocationToApp(alloc), moveFrom: alloc, freeMoveFirst: { committeeId } });
          }}
        />
      )}

      {/* Delegation-purity safeguard: another delegation holds the other seat
          of this double country. */}
      {confirmSuggestion && (
        <AssignConfirmDialog
          delegateName={confirmSuggestion.app.profiles?.display_name ?? confirmSuggestion.app.invited_name ?? 'This delegate'}
          countryName={confirmSuggestion.slot.country_name}
          committeeLabel={committeeShortName(confirmSuggestion.committee)}
          switching={introSwitching}
          onCancel={() => { if (!introSwitching) setConfirmSuggestion(null); }}
          onConfirm={dontShowAgain => {
            const sug = confirmSuggestion;
            if (dontShowAgain) markAssignIntroSeen(session?.user?.id);
            setConfirmSuggestion(null);
            quickAssign(sug, true);
          }}
          onManualInstead={dontShowAgain => assignWithManualRelease(confirmSuggestion, dontShowAgain)}
        />
      )}
      {conflict && (
        <DelegationConflictModal
          committee={conflict.committee}
          app={conflict.app}
          slot={conflict.slot}
          seat={conflict.seat}
          sibling={conflict.sibling}
          pushDraftNotice={pushDraftNotice}
          onClose={() => setConflict(null)}
          onResolved={(msg, removedSiblingId) => {
            // Patch local state immediately (drop the removed sibling row,
            // commit the new one) instead of waiting on the silent refetch,
            // consistent with every other assignment path on this page.
            if (removedSiblingId) {
              setCommittees(prev => prev.map(c =>
                c.id === conflict.committee.id
                  ? { ...c, conference_allocations: c.conference_allocations.filter(a => a.id !== removedSiblingId) }
                  : c
              ));
              // The modal awaited both writes, so both records are settled.
              noteLocalMutation(`free:${removedSiblingId}`, {
                kind: 'free',
                settled: ++mutSeq.current,
                at: Date.now(),
                allocationId: removedSiblingId,
                committeeId: conflict.committee.id,
                app: conflict.sibling.application_id ? allocationToApp(conflict.sibling) : null,
              });
            }
            applyLocalAllocation(conflict.committee, conflict.app, conflict.slot, conflict.seat, false, true);
            setConflict(null);
            showFlash('ok', msg);
            scheduleReconcile();
          }}
        />
      )}

      {confirmModal}

    </div>
    </AllocationTrailsContext.Provider>
  );
}
