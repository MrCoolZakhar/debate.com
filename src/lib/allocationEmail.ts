// ── Allocation announcement: the queue ───────────────────────────────────────
// "You are France in DISEC" is the single most important message this product
// sends. This module is the ONLY place 'allocation_assigned' is raised and the
// ONLY place conference_allocations.allocation_sent / allocation_sent_at is
// flipped to true. allocation_sent means "the delegate can see the seat": it
// flips when the email is queued, and also when the organiser has that email
// switched off, which releases the seat without one (prompt 121, 20 Dec 2026).
//
// It lives in src/lib (not beside the organiser UI) because two very different
// callers need it and neither can import the other's:
//
//   • the organiser's assignment page, in the browser, with their own JWT
//   • /api/emails/queue-participant, on the server, with the service role,
//     when a DELEGATION LEADER seats one of their own block members
//
// The second caller is why this is not a 'use client' module. A leader's own
// session can never insert an email_outbox row (the table's only RLS policy is
// organiser-writes) and can never flip allocation_sent, so their half has to
// run server-side — but it must run the SAME rules, or who happened to press
// the button would decide whether a delegate is ever told where they sit.

import type { getAuthedClient } from '@/lib/supabase-auth';
import { queueEventEmail, turnOnDefaultEmail, type QueueEventEmailResult } from '@/lib/emailEvents';

export const ALLOCATION_EVENT_KEY = 'allocation_assigned';

// ── The 3-minute buffer (owner, 21 Oct 2026) ────────────────────────────────
// An allocation emailed on Assign waits ALLOCATION_EMAIL_BUFFER_SECONDS in the
// outbox (send_after), so a quick re-assign or unassign voids it and the
// delegate only ever gets the final seat. It needs the database half in
// scratch-allocation-email-buffer.sql: the 'cancelled' outbox status,
// cancel_pending_allocation_emails(), and the trigger that stamps
// allocation_sent when the row actually leaves (so the delegate cannot see the
// seat before the email does). Until an owner applies that file and flips this,
// every send is immediate and stamped at queue time, exactly as before.
export const ALLOCATION_EMAIL_BUFFER_DB = false;
export const ALLOCATION_EMAIL_BUFFER_SECONDS = 180;

/** send_after for a buffered allocation email, from the caller's best "now"
 *  (pass the database clock where the caller has one). Null while the buffer is off. */
export function allocationBufferSendAfter(nowMs: number): string | null {
  if (!ALLOCATION_EMAIL_BUFFER_DB) return null;
  return new Date(nowMs + ALLOCATION_EMAIL_BUFFER_SECONDS * 1000).toISOString();
}

/**
 * Voids every allocation email for these applications that is still waiting in
 * the buffer (status pending or held, never claimed by the sender). Returns how
 * many applications had one voided: for those the delegate was never told, so
 * the caller sends no "removed" / "changed" email either. 0 while the buffer is
 * off, and 0 on any failure (the caller then behaves as if it had gone out).
 */
export async function cancelBufferedAllocationEmails(
  supabase: Client,
  conferenceId: string,
  applicationIds: string[],
): Promise<Set<string>> {
  const ids = Array.from(new Set(applicationIds.filter(Boolean)));
  if (!ALLOCATION_EMAIL_BUFFER_DB || ids.length === 0) return new Set();
  try {
    const { data, error } = await supabase.rpc('cancel_pending_allocation_emails', {
      p_conference: conferenceId,
      p_application_ids: ids,
    });
    if (error || !Array.isArray(data)) return new Set();
    return new Set((data as { application_id: string }[]).map(r => r.application_id));
  } catch {
    return new Set();
  }
}

type Client = ReturnType<typeof getAuthedClient>;

/** The press seat's allocation email (src/lib/defaultEmails.ts). */
export const PRESS_ALLOCATION_EVENT_KEY = 'press_allocation_assigned';

/** Which of these applications are seated in a press committee. Empty on any failure. */
async function pressSeatApplicationIds(supabase: Client, applicationIds: string[]): Promise<Set<string>> {
  try {
    const { data, error } = await supabase
      .from('applications')
      .select('id, assigned_committee:conference_committees!assigned_committee_id (committee_type)')
      .in('id', applicationIds);
    if (error || !Array.isArray(data)) return new Set();
    const out = new Set<string>();
    for (const row of data as { id: string; assigned_committee: { committee_type?: string | null } | { committee_type?: string | null }[] | null }[]) {
      const cc = Array.isArray(row.assigned_committee) ? row.assigned_committee[0] : row.assigned_committee;
      if (cc?.committee_type === 'press') out.add(row.id);
    }
    return out;
  } catch {
    return new Set();
  }
}

/** `shownWithoutEmail`: seats released with the organiser's email switched off (prompt 121). */
export type AllocationQueueResult = QueueEventEmailResult & { shownWithoutEmail?: number };

/**
 * Queues the allocation announcement for `applicationIds` and releases their
 * seats (allocation_sent), with an email or, when it is switched off, without.
 *
 * Two behaviours worth keeping:
 *
 * • **Unconfigured self-heals.** queueEventEmail returns 'unconfigured' — and
 *   sends nothing at all — when the conference has no email_templates row for
 *   the event. Most conferences have none, which is why MUJMUN's 70 delegates
 *   got no allocation email and the announcement had to go out as a manual
 *   276-recipient broadcast. The registry has always declared this event
 *   `defaultDelivery: 'immediate'`, so an event that has never been configured
 *   turns its default copy on and retries once, the same thing the "TURN ON"
 *   affordance on the DraftNotice does. This is the superset rule already
 *   documented for draft_reminder / request_received.
 *   A row that EXISTS with enabled=false is an explicit organiser "off" and is
 *   honoured — never re-enabled here.
 *
 * • **allocation_sent means the delegate can see the seat.** Marked: everyone
 *   whose email queued; a delegate who switched off application emails on their
 *   profile (prompt 122, 20 Dec 2026); and everyone whose email the organiser
 *   switched off, because an email switched off releases the seat without one
 *   (prompt 121, GMC 4.0, 20 Dec 2026). `shownWithoutEmail` counts that last
 *   group. An email that could not be turned on, a failed read and held people
 *   stay unmarked.
 */
export async function queueAllocationEmails(
  supabase: Client,
  conferenceId: string,
  applicationIds: string[],
  /** Buffered send (organiser auto-email on Assign only). With the buffer on,
   *  allocation_sent is NOT stamped here: the database stamps it when the row
   *  actually leaves, and a voided row never stamps it. */
  opts?: { sendAfter?: string | null },
): Promise<AllocationQueueResult> {
  const ids = Array.from(new Set(applicationIds.filter(Boolean)));
  if (ids.length === 0) {
    return { outcome: 'no-recipients', drafted: false, eventKey: ALLOCATION_EVENT_KEY, eventLabel: 'Allocation Assigned' };
  }

  const buffered = ALLOCATION_EMAIL_BUFFER_DB && !!opts?.sendAfter;
  const queueOpts = buffered ? { sendAfter: opts!.sendAfter! } : undefined;

  // A seat in a press committee gets the press email INSTEAD (owner, 23 Oct 2026). A failed
  // lookup sends everyone the ordinary allocation email, as before.
  const pressIds = await pressSeatApplicationIds(supabase, ids);
  const regularIds = ids.filter((id) => !pressIds.has(id));

  const queueOne = async (eventKey: string, list: string[]): Promise<QueueEventEmailResult | null> => {
    if (list.length === 0) return null;
    let r = await queueEventEmail(supabase, conferenceId, eventKey, list, undefined, queueOpts);
    if (r.outcome === 'unconfigured') {
      const { ok } = await turnOnDefaultEmail(supabase, conferenceId, eventKey);
      if (ok) r = await queueEventEmail(supabase, conferenceId, eventKey, list, undefined, queueOpts);
    }
    return r;
  };
  const regular = await queueOne(ALLOCATION_EVENT_KEY, regularIds);
  const press = await queueOne(PRESS_ALLOCATION_EVENT_KEY, Array.from(pressIds));
  // Read before the two results are merged: each email has its own switch.
  const offIds = buffered ? [] : [
    ...(regular?.outcome === 'off' ? regularIds : []),
    ...(press?.outcome === 'off' ? Array.from(pressIds) : []),
  ];
  // The caller reads one result: the ordinary one when there was one, with both queues' rows.
  const result: QueueEventEmailResult = regular ?? press!;
  if (regular && press) {
    result.queued = (regular.queued ?? 0) + (press.queued ?? 0);
    result.queuedApplicationIds = [...(regular.queuedApplicationIds ?? []), ...(press.queuedApplicationIds ?? [])];
    result.optedOutApplicationIds = [...(regular.optedOutApplicationIds ?? []), ...(press.optedOutApplicationIds ?? [])];
  }

  // A buffered email's row is stamped by the database when it leaves. Someone who opted out has no
  // email to wait for, so they are stamped here either way.
  const toStamp = Array.from(new Set([
    ...(buffered ? [] : result.queuedApplicationIds ?? []),
    ...(result.optedOutApplicationIds ?? []),
    ...offIds,
  ]));
  let shownWithoutEmail = 0;
  if (toStamp.length > 0) {
    const { data: stamped, error: stampError } = await supabase
      .from('conference_allocations')
      .update({ allocation_sent: true, allocation_sent_at: new Date().toISOString() })
      .eq('conference_id', conferenceId)
      .in('application_id', toStamp)
      .select('id, application_id');
    // Counted from the rows that came back, so "Shown to" is never claimed for a write that failed.
    const stampedIds = new Set(((stamped ?? []) as { application_id: string | null }[]).map((r) => r.application_id));
    shownWithoutEmail = offIds.filter((id) => stampedIds.has(id)).length;
    // Never thrown: the emails are already queued.
    if (stampError || !stamped?.length) {
      console.error(`[queueAllocationEmails] could not mark ${toStamp.length} allocation(s) as sent for conference ${conferenceId}:`, stampError?.message ?? 'no rows matched');
    }
  }
  return { ...result, shownWithoutEmail };
}
