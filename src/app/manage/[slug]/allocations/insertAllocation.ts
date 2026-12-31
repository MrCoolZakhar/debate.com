// Giving one person one place. Moved out of the Allocations page (29 Dec 2026) so that the review
// window on Applications gives places with the very same checks, undo and email.

import type { getAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyIfNeeded } from '@/lib/emailEvents';
import { allocationBufferSendAfter, queueAllocationEmails } from '@/lib/allocationEmail';
import { serverNow } from '@/lib/serverClock';
import { committeeShortName } from './displayNames';
import type { AcceptedApp, CommitteeData, SlotRow } from './assignmentKit';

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
export function alreadySeatedMessage(held: { label: string; country: string | null } | null): string {
  const where = held ? ` They hold ${held.label}${held.country ? ` (${held.country})` : ''}.` : '';
  return `This delegate is already allocated in another committee.${where} Remove that allocation first. Nobody can be in two rooms.`;
}

/** Same person, same committee: almost always the organiser's own double click. */
export const ALREADY_IN_COMMITTEE_MESSAGE =
  'They are already allocated in this committee. If you just placed them, that allocation went through.';

// Single write path for every allocation of the Allocations page and of the review window on
// Applications (Peter, 29 Dec 2026): insert into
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
export async function insertAllocation(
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
  // No error and no row back means nothing was saved.
  const seatId = (insertedRow as { id: string } | null)?.id ?? null;
  if (!seatId) return 'Could not save this place. Please try again.';

  // This flip used to be fired and forgotten, and that is what turned a
  // one-off failure into a permanent one: the allocation row existed while the
  // application still read 'accepted', so the delegate stayed in the unassigned
  // rail, kept being suggested on every load, and every attempt to seat them
  // died on the one-seat-per-delegate index. Check it, and if the pair cannot
  // be made consistent, undo the seat rather than leave it half written.
  //
  // The rows are counted (a refused write is no error), and somebody already checked in stays
  // checked in: only an 'accepted' application moves to 'assigned'.
  const { data: placed, error: placeErr } = await supabase.from('applications').update({
    assigned_committee_id: committee.id,
    assigned_country_code: slot.country_code,
    assigned_country_name: slot.country_name,
    decided_by: actorId,
    decided_at: new Date().toISOString(),
  }).eq('id', app.id).select('id, status');
  let landed = !placeErr && placed?.length === 1;
  if (landed && (placed![0] as { status: string }).status === 'accepted') {
    const { data: flipped, error: flipErr } = await supabase.from('applications')
      .update({ status: 'assigned' }).eq('id', app.id).select('id');
    landed = !flipErr && flipped?.length === 1;
  }
  if (!landed) {
    const { data: undone, error: undoErr } = await supabase.from('conference_allocations').delete().eq('id', seatId).select('id');
    return undoErr || !undone?.length
      ? 'This allocation was only half saved. Refresh the page, remove it and try again.'
      : 'Could not finish this allocation, so it was undone. Nothing was half saved. Try again.';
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
