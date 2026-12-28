// Queues outbox rows for a platform event, resolving the conference's enabled
// template (if any) against each recipient application. Pure DB helper, no
// delivery happens here, just email_outbox rows with status 'pending'.

import { chunk } from '@/lib/fetchAllRows';
import { insertOutboxInParts, readInParts } from '@/lib/outboxBatches';
import { getAuthedClient } from '@/lib/supabase-auth';
import { resolveTokens, UNRESOLVED_MARKER_PATTERN, EMAIL_TOKEN_LABELS, type EmailTokenContext } from '@/lib/emailTokens';
import { normalizeBlocks, flattenBlocksToPlainText, blocksHaveContent, getSiteUrl, type EmailBlock } from '@/lib/emailBlocks';
import { renderEmailHtml, type EmailRenderConference, type EmailTheme } from '@/lib/emailHtml';
import { emailCardSubject } from '@/lib/emailCard';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { readFeeTokens } from '@/lib/feeToken';
import { loadChairDaises } from '@/lib/chairDaises';
import { triggerEmailDelivery } from '@/lib/emailDelivery';
import { getDefaultEventEmail, emailAudience, type EmailAudience } from '@/lib/defaultEmails';
import { loadSlotArtIndex, artFromIndex, slotArtKey, type SlotArtIndex } from '@/lib/slotGroups';
import { friendlyError } from '@/lib/friendlyError';
import { reportCrash } from '@/lib/reportCrash';
import { formatConferenceDates } from '@/lib/conferenceDates';

// ── Event registry ────────────────────────────────────────────────────────────
// Single source of truth for platform email events, shared by this lib
// (queueEventEmail) and the UI (communications page, DraftNotice).

/** The database half of 'delegation_allocations' (societies.allocations_*_at,
 *  the trigger and the cron in scratch-delegation-allocation-email.sql). LIVE
 *  since 23 Oct 2026, so Communications lists the email. It is OPT-IN per
 *  conference: the server sends only for a conference with an ENABLED
 *  delegation_allocations template row (WorldMUN's is on). A missing row is
 *  OFF (the event is deliberately not in ESSENTIAL_DEFAULT_ON_EVENTS), so this
 *  flag only shows the switch; turning it on writes the enabled row
 *  (turnOnDefaultEmail), which is how a conference opts in. */
export const DELEGATION_ALLOCATION_EMAIL_DB = true;

export interface EventDef {
  key: string;
  label: string;
  description: string;
  defaultDelivery: 'immediate' | 'manual';
  /** Functional invites (committee_chair_invite, import_join_invite) always
   *  send, clicking INVITE is the consent, so the Notifications registry
   *  hides their toggle and shows a fixed "always sends" note instead. */
  functional?: boolean;
  /** May repeat on a cadence the organizer sets. The database allows this on
   *  exactly two keys and refuses it on any other, so do not add a third here
   *  without the matching migration. */
  recurring?: boolean;
}

export const EVENT_REGISTRY = [
  { key: 'application_received', label: 'Application Received', description: 'Sent to a delegate when their application is submitted.', defaultDelivery: 'immediate' },
  { key: 'draft_reminder', label: 'Unfinished application reminder', description: "Sent to someone who started an application and never submitted it, nudging them back to their saved answers. Repeats on the cadence you set below, and stops on its own as soon as they submit, when the conference's first day arrives, or when the cap is reached. Organizers can also send one by hand. It follows the same superset rule as Question received: with no template row our default still sends, and only a row you have explicitly turned off skips it.", defaultDelivery: 'immediate', recurring: true },
  { key: 'application_accepted', label: 'Application Accepted', description: 'Sent when an application is accepted.', defaultDelivery: 'immediate' },
  { key: 'chair_accepted', label: 'Chair Accepted', description: 'Sent to a chair instead of Application Accepted. It names their committee, or says it is still being decided.', defaultDelivery: 'immediate' },
  { key: 'application_rejected', label: 'Application Rejected', description: 'Sent when an application is rejected.', defaultDelivery: 'immediate' },
  { key: 'payment_available', label: 'Payment Available', description: "Sent when payment opens up for a delegate. Companion to Application Accepted: on acceptance, this is suppressed for anyone who was actually emailed Application Accepted for the same action. It only sends alone when that email resolved to nothing (off or unconfigured) for them.", defaultDelivery: 'immediate', recurring: true },
  { key: 'payment_received', label: 'Payments Fully Received', description: "Sent once, when everything this person owes is paid: their own ticket and, for a head delegate or faculty advisor, every ticket they bought. Never sent again if more items are added later. People covered by their delegation get the 'Your spot is covered' email instead. The payment receipt is separate and goes out with every payment, partial ones included.", defaultDelivery: 'immediate' },
  { key: 'fee_waived', label: 'Fee Waived', description: "Sent when financial aid you approve covers someone's whole fee. Free roles such as chairs never get it.", defaultDelivery: 'immediate' },
  { key: 'aid_approved', label: 'Financial Aid Approved', description: "Sent when you approve a financial aid request.", defaultDelivery: 'immediate' },
  { key: 'aid_denied', label: 'Financial Aid Denied', description: "Sent when you decline a financial aid request.", defaultDelivery: 'immediate' },
  { key: 'allocation_assigned', label: 'Allocation Assigned', description: 'Sent when a delegate is allocated a committee and country.', defaultDelivery: 'immediate' },
  // A seat in a press committee gets this INSTEAD of Allocation Assigned (owner, 23 Oct 2026):
  // what the press can do at the conference. Raised only by queueAllocationEmails.
  { key: 'press_allocation_assigned', label: 'Press Allocation Assigned', description: "Sent instead of Allocation Assigned when someone is given a place in a press committee. Explains the Press Desk: following every committee room live, press releases of up to 600 characters with a photo sent to the rooms they pick, the press chair's approval when it is on, 3 a day, and joining the press room.", defaultDelivery: 'immediate' },
  // Delegations (owner, 21 Oct 2026). Sent ONLY by the server: the cron
  // queue_delegation_allocation_notices (scratch-delegation-allocation-email.sql)
  // emails a delegation's leaders once its block seats stop changing for 15
  // minutes, listing every seat. Nothing on the client queues it; the row exists
  // so Communications lists it (DELEGATION_ALLOCATION_EMAIL_DB). Opt-in: off
  // until the organiser switches it on.
  { key: 'delegation_allocations', label: 'Delegation allocations', description: "Sent to a delegation's head delegates and faculty advisors 15 minutes after its allocations stop changing, listing every committee and country the delegation holds. Any change in those 15 minutes restarts the wait, so one email covers a whole round of allocating.", defaultDelivery: 'immediate' },
  { key: 'co_delegate_assigned', label: 'Co-delegate assigned', description: "Double delegations only. Sent to a delegate who was already told their allocation when their co-delegate's allocation is announced later, naming the co-delegate and their email address so the two can prepare together. Once per pair. If both are announced together, each allocation email already names the other and this does not send.", defaultDelivery: 'immediate' },
  { key: 'allocation_changed', label: 'Allocation Changed', description: "Sent when a delegate's allocation changes.", defaultDelivery: 'immediate' },
  { key: 'allocation_removed', label: 'Allocation Removed', description: "Sent when a delegate's allocation is removed.", defaultDelivery: 'manual' },
  { key: 'pledge_received', label: 'Delegation Spots Paid', description: 'Sent to a delegation leader when you confirm their delegation tickets are paid.', defaultDelivery: 'immediate' },
  { key: 'added_to_delegation', label: 'Added to Delegation', description: 'Sent when a delegate joins a delegation.', defaultDelivery: 'immediate' },
  { key: 'removed_from_delegation', label: 'Removed from Delegation', description: 'Sent when a delegate leaves a delegation.', defaultDelivery: 'manual' },
  // Fee Covered (owner, 6 Nov 2026): sent ONLY by the database when a member becomes
  // paid by their delegation; a pledge sends nothing. Spot Lost is sent by
  // the database again since 9 Dec 2026 (Christian), two hours after the cover stops.
  { key: 'spot_received', label: 'Fee Covered', description: 'Sent to a delegate when their delegation pays the ticket that covers them.', defaultDelivery: 'immediate' },
  { key: 'spot_lost', label: 'Fee No Longer Covered', description: 'Sent to a delegate two hours after their delegation stops paying for their ticket, unless they are covered again by then.', defaultDelivery: 'immediate' },
  { key: 'not_attending', label: 'Marked Not Attending', description: 'Sent when a delegate is marked not attending.', defaultDelivery: 'manual' },
  { key: 'attendance_restored', label: 'Attendance Restored', description: "Sent when a delegate's attendance is restored.", defaultDelivery: 'immediate' },
  { key: 'documents_published', label: 'Study guide released', description: "Sent automatically to a committee's delegates when its study guide release time passes.", defaultDelivery: 'immediate' },
  // Document Uploads (12 Oct 2026): sent ONLY by the server (event_email_queue, drained by the
  // event-emails edge function v2). Nothing on the client queues them; the rows exist so
  // Communications lists them and an organizer can write their own copy or switch one off.
  { key: 'document_shared', label: 'Document shared', description: "Sent when organisers share a document and choose to email the people it is for.", defaultDelivery: 'immediate' },
  { key: 'document_return_requested', label: 'New Actionable Document', description: "Sent when organisers share a document people must send back, and choose to email them.", defaultDelivery: 'immediate' },
  { key: 'document_return_accepted', label: 'Returned copy accepted', description: "Sent when organisers accept a copy someone sent back.", defaultDelivery: 'immediate' },
  { key: 'document_return_sent_back', label: 'Returned copy sent back', description: "Sent when organisers send a copy back with a note.", defaultDelivery: 'immediate' },
  { key: 'document_return_reminder', label: 'Document due reminder', description: "Sent 3 days before a send-back document is due and on the day, to people who have not sent it.", defaultDelivery: 'immediate' },
  { key: 'position_paper_due', label: 'Position paper due', description: 'Sent to delegates who have not submitted a position paper yet, pointing them at the deadline. Send it by hand when you want it; it does not repeat on its own.', defaultDelivery: 'manual' },
  { key: 'chair_assigned', label: 'Chair Assigned', description: 'Sent when someone is assigned as a committee chair.', defaultDelivery: 'immediate' },
  { key: 'committee_chair_invite', label: 'Chair invite', description: 'Sent when an organizer invites someone to chair a committee. Always sends, clicking INVITE is the consent, using your draft if enabled, otherwise our default.', defaultDelivery: 'immediate', functional: true },
  { key: 'organizer_invite', label: 'Organizer invite', description: 'Sent when someone is invited to join the organizing team. Always sends, clicking INVITE is the consent, using your draft if enabled, otherwise our default.', defaultDelivery: 'immediate', functional: true },
  { key: 'session_chair_invite', label: 'Session Chair Invite', description: 'Sent to committee chairs with their session code and chair password.', defaultDelivery: 'manual' },
  { key: 'session_join_invite', label: 'Session Join Invite', description: 'Sent to committee participants inviting them to join the live session.', defaultDelivery: 'manual' },
  { key: 'request_reply', label: 'Request reply', description: 'Sent to a participant when the organizing team replies to their question.', defaultDelivery: 'immediate' },
  { key: 'request_received', label: 'Question received', description: 'The first question goes to your whole organizing team. After that, questions go to whoever answers them, or to the main organizer until somebody has. Each organizer can turn it off under Questions & Reminders on their own profile.', defaultDelivery: 'immediate' },
  { key: 'delegation_swap', label: 'Delegation swap', description: 'Sent to both delegates when their committee allocations are swapped within a delegation.', defaultDelivery: 'immediate' },
  { key: 'import_join_invite', label: 'Import: join Gavelling', description: 'Sent to imported applicants asking them to create a Gavelling account so their registration attaches automatically. Always sends, clicking INVITE is the consent, using your draft if enabled, otherwise our default.', defaultDelivery: 'immediate', functional: true },
  { key: 'awards_open', label: 'Awards open for chairs', description: "Sent to a committee's chairs when the secretariat opens award nominations, pointing them to their committee page to nominate.", defaultDelivery: 'manual' },
  { key: 'award_received', label: 'Award received', description: 'Sent to a delegate when the conference publishes their award. Names the award, committee and delegation, and points to their MUN CV.', defaultDelivery: 'immediate' },
  // ── Invite reminders ──────────────────────────────────────────────────────
  // Three follow-ups on an invitation that was sent and never acted on, at
  // day 3, day 10 and day 21. Queued by the `queue_invite_reminders` SQL RPC
  // (see the DB), NOT by queueEventEmail: the recipients have no account and
  // no application row, so there is nothing on the TypeScript side to resolve
  // them from. That RPC carries a SQL mirror of the copy below — if you change
  // a default here, change it there too, the way draft_reminder works.
  //
  // Functional, like committee_chair_invite / organizer_invite / import_join_invite:
  // these chase a functional invite the recipient's own organizer sent them,
  // so they follow the same always-send rule and show no toggle. A person who
  // makes an account, accepts, declines, or is revoked stops receiving them,
  // and nobody ever gets the same stage twice.
  { key: 'chair_invite_reminder_1', label: 'Chair invite reminder 1', description: 'Sent 3 days after a chair invite when it is still pending and the invitee has not made a Gavelling account. Always sends, the invite is the consent.', defaultDelivery: 'immediate', functional: true },
  { key: 'chair_invite_reminder_2', label: 'Chair invite reminder 2', description: 'Sent about a week after the first reminder, still only while the chair invite is pending and unclaimed. Says what chairing on Gavelling actually involves.', defaultDelivery: 'immediate', functional: true },
  { key: 'chair_invite_reminder_3', label: 'Chair invite reminder 3 (final)', description: 'The last reminder about a pending chair invite, around day 21. Says plainly that it is the last one, so the silence afterwards is not a mystery.', defaultDelivery: 'immediate', functional: true },
  { key: 'organizer_invite_reminder_1', label: 'Organizer invite reminder 1', description: 'Sent 3 days after an organizing-team invite when it is still pending and the invitee has not made a Gavelling account. Names the address the invite is tied to.', defaultDelivery: 'immediate', functional: true },
  { key: 'organizer_invite_reminder_2', label: 'Organizer invite reminder 2', description: 'Sent about a week after the first reminder, still only while the organizing-team invite is pending and unclaimed.', defaultDelivery: 'immediate', functional: true },
  { key: 'organizer_invite_reminder_3', label: 'Organizer invite reminder 3 (final)', description: 'The last reminder about a pending organizing-team invite, around day 21.', defaultDelivery: 'immediate', functional: true },
  { key: 'import_claim_reminder_1', label: 'Imported registration reminder 1', description: 'Sent 3 days after an imported applicant is invited to claim their registration, while it is still unclaimed and they have no Gavelling account.', defaultDelivery: 'immediate', functional: true },
  { key: 'import_claim_reminder_2', label: 'Imported registration reminder 2', description: 'Sent about a week after the first reminder, still only while the imported registration is unclaimed.', defaultDelivery: 'immediate', functional: true },
  { key: 'import_claim_reminder_3', label: 'Imported registration reminder 3 (final)', description: 'The last reminder about an unclaimed imported registration, around day 21.', defaultDelivery: 'immediate', functional: true },
] as const satisfies readonly EventDef[];

/** Union of every valid event key, derived from the registry itself so
 *  NOTIFICATION_CATEGORY below can be checked for exhaustiveness at compile
 *  time — add a key to EVENT_REGISTRY and TypeScript refuses to build until
 *  it also has a category. */
export type EventKey = typeof EVENT_REGISTRY[number]['key'];

/** Looks up a registry event's display label, falling back to the raw key if unknown. */
export function getEventLabel(eventKey: string): string {
  return EVENT_REGISTRY.find(e => e.key === eventKey)?.label ?? eventKey;
}

// ── Notification preference mapping ─────────────────────────────────────────
// Every EVENT_REGISTRY key maps to one of the toggles on /account/profile.
// Before an outbox row is written for a recipient, queueEventEmail checks
// their corresponding notify_email_* preference (default true when unset,
// same default the profile page uses). Imported/unregistered recipients (no
// profiles row, user_id null) have never had a chance to set a preference,
// so they always receive the email. ALWAYS_SEND_EVENTS below skips this
// check entirely for the handful of emails the product can't function
// without, the invite itself is the consent.

export type NotificationCategory = 'applications' | 'payments' | 'documents' | 'marketing' | 'requests';

export const NOTIFICATION_CATEGORY: Record<EventKey, NotificationCategory> = {
  application_received: 'applications',
  // Deliberately NOT 'requests': notify_email_reminders is the organizer-side
  // questions digest, and its profile-page copy says exactly that. An
  // unfinished-application nudge is a participant application email.
  draft_reminder: 'applications',
  application_accepted: 'applications',
  chair_accepted: 'applications',
  application_rejected: 'applications',
  payment_available: 'payments',
  payment_received: 'payments',
  fee_waived: 'payments',
  aid_approved: 'applications',
  aid_denied: 'applications',
  allocation_assigned: 'applications',
  press_allocation_assigned: 'applications',
  co_delegate_assigned: 'applications',
  delegation_allocations: 'applications',
  allocation_changed: 'applications',
  allocation_removed: 'applications',
  pledge_received: 'applications',
  added_to_delegation: 'applications',
  removed_from_delegation: 'applications',
  spot_received: 'applications',
  spot_lost: 'payments',
  not_attending: 'applications',
  attendance_restored: 'applications',
  documents_published: 'documents',
  document_shared: 'documents',
  document_return_requested: 'documents',
  document_return_accepted: 'documents',
  document_return_sent_back: 'documents',
  document_return_reminder: 'documents',
  position_paper_due: 'documents',
  chair_assigned: 'applications',
  committee_chair_invite: 'applications',
  organizer_invite: 'applications',
  session_chair_invite: 'applications',
  session_join_invite: 'applications',
  request_reply: 'applications',
  request_received: 'requests',
  delegation_swap: 'applications',
  import_join_invite: 'applications',
  // Chairs are addressed through their chair application, the same way
  // session_chair_invite and chair_assigned reach them.
  awards_open: 'applications',
  // A delegate's own honour is the answer to their whole application; it sits
  // with the other application-side milestones, not with marketing.
  award_received: 'applications',
  // Invite reminders are chases on a functional invite. ALWAYS_SEND_EVENTS
  // below bypasses the category check for them, exactly as it does for the
  // invites themselves; the category is here because the map is exhaustive.
  chair_invite_reminder_1: 'applications',
  chair_invite_reminder_2: 'applications',
  chair_invite_reminder_3: 'applications',
  organizer_invite_reminder_1: 'applications',
  organizer_invite_reminder_2: 'applications',
  organizer_invite_reminder_3: 'applications',
  import_claim_reminder_1: 'applications',
  import_claim_reminder_2: 'applications',
  import_claim_reminder_3: 'applications',
};

/** The profiles column each category is gated on. 'requests' reuses the
 *  long-existing but previously unwired notify_email_reminders column (NOT
 *  NULL DEFAULT true), so an organizer who has never opened their profile
 *  receives question alerts — no migration, and no conflation with the
 *  applications toggle, which is a participant-side concern. */
export const PREFERENCE_FIELD: Record<NotificationCategory, PreferenceField> = {
  applications: 'notify_email_applications',
  payments: 'notify_email_payments',
  documents: 'notify_email_documents',
  marketing: 'notify_email_conferences',
  requests: 'notify_email_reminders',
};

export type PreferenceField =
  | 'notify_email_applications'
  | 'notify_email_payments'
  | 'notify_email_documents'
  | 'notify_email_conferences'
  | 'notify_email_reminders';

export type PreferenceRow = Partial<Record<PreferenceField, boolean | null>>;

// Transactional/functional emails a user can't opt out of without breaking
// the product: clicking INVITE (chair/import) is itself the consent, and a
// reply to a question the participant asked themselves isn't a marketing
// choice, it's the answer they're waiting on.
// The nine invite reminders join them for the same reason: they chase an
// invitation the recipient's own organizer sent, they stop the moment that
// invitation is answered or an account exists, and they stop for good after
// the third. Their real opt-out is answering the invite.
// A merge field the person does not have yet (owner, 6 Nov 2026): the row is
// rebuilt from OUR default copy for that person and flagged (fallback_fields),
// never held. Only when even the default copy cannot be filled does the guard
// hold it, except for these events, which still send (with the marker).
const UNRESOLVED_HOLD_EXEMPT = new Set<string>([
  'payment_available', 'payment_received', 'fee_waived', 'aid_approved', 'aid_denied',
  'session_chair_invite', 'session_join_invite',
]);

const ALWAYS_SEND_EVENTS = new Set([
  'committee_chair_invite', 'organizer_invite', 'import_join_invite', 'request_reply',
  'chair_invite_reminder_1', 'chair_invite_reminder_2', 'chair_invite_reminder_3',
  'organizer_invite_reminder_1', 'organizer_invite_reminder_2', 'organizer_invite_reminder_3',
  'import_claim_reminder_1', 'import_claim_reminder_2', 'import_claim_reminder_3',
]);

// ── Events whose first template row starts ON ───────────────────────────────
// `email_templates.enabled` defaults to false in the database, so a template
// an organiser writes in the composer is saved switched OFF, and
// queueEventEmail answers 'off' for it: zero outbox rows, silently.
//
// KenyaMUN, 23 Sep 2026: the secretariat wrote their own "SESSION CODES" email,
// scheduled the delegate release across all seven committees, and 286 allocated
// delegates would have been given no join code at all, because the row that
// copy lived in had never been switched on. The owner's answer: this one starts
// on for every new conference.
//
// WHY ONLY THIS EVENT, and not every event in the registry. Almost everything
// here is `defaultDelivery: 'immediate'` and fires from a call site an organiser
// passes through in the ordinary run of the job (accepting an application,
// allocating a seat, marking a payment). Starting those on by default would
// send a half-written draft the moment it was saved, to real people, with no
// second action to reconsider at. `session_join_invite` is 'manual': nothing
// queues it except an explicit SEND TO PARTICIPANTS, or a delegate release time
// the organiser chose. Enabling it by default therefore cannot cause a send
// nobody asked for; it can only make the send they did ask for actually happen.
//
// `session_chair_invite` is here for exactly the same reason (owner, 23 Sep
// 2026: "chair invites should also be sent at the same times delegate invites
// go out"). It is 'manual' too, it is queued by the same two release paths, and
// a dais that never gets its codes is the same failure as a delegation that
// never gets its codes. Everything else in the registry stays default-off.
export const DEFAULT_ENABLED_EVENTS = new Set<string>(['session_join_invite', 'session_chair_invite']);

// ── Essential confirmations: ON unless an organiser turned them off ─────────
// Owner, 24 Sep 2026: "there should be a confirmation email when someone
// submits an application. By default I hope allocation emails are turned on."
// Before this, a conference with NO template row for these events sent nothing
// ('unconfigured'), and ~245 of 274 conferences had no row, so most applicants
// never got a receipt. These five are the answers a participant is waiting on.
//
// Rules, all three load-bearing:
// • A MISSING row means ON. queueEventEmail writes the stub (enabled, empty,
//   so our default copy sends) the first time the event fires, exactly the
//   self-heal allocation_assigned already had, so the outbox keeps its
//   template_id and Communications shows it as sent. Nothing is backfilled:
//   rows are only created by a real event, so no conference's "Explore
//   emails" stage or checkmark moves on a migration.
// • A row with enabled=false is the organiser's explicit OFF and is honoured
//   (SISMUN's allocation email, LIMUN's application receipt, ...).
// • Only FUTURE events send. Nothing here queues anyone already waiting:
//   queueEventEmail only ever addresses the ids its caller passes at the
//   moment of the action, and no cron sends these events.
//
// Owner, 7 Oct 2026 (Financials rebuild): the money answers join them. Aid
// approved, aid denied, fee waived, spot received and spot lost are answers
// people are waiting on, so they send by default with our copy, and an
// organiser can still turn each one off (an explicit OFF row is honoured).
// Payment received is sent ONLY by the server now, whenever someone who pays
// for themselves goes from unpaid to paid; nothing on the client queues it.
// The itemised receipt, the refund email, "Proof not accepted" and "Your spot
// is covered" are fixed server emails that always send and are not template
// events at all (Communications lists them under Always On).
export const ESSENTIAL_DEFAULT_ON_EVENTS = new Set<string>([
  'application_received', 'application_accepted', 'application_rejected',
  'allocation_assigned', 'payment_received',
  // A chair accepted first and given a committee later was never told which one
  // (Peter, 23 Dec 2026): only 27 conferences had this on. An explicit OFF stays off.
  'chair_assigned',
  // The press seat's allocation email stands in for allocation_assigned, so it is on the same way.
  'press_allocation_assigned',
  // The double-delegation partner notice (see queueCoDelegateAssigned).
  'co_delegate_assigned',
  // NOT 'delegation_allocations': the delegation seats notice is opt-in per
  // conference (the server sends only with an enabled template row, 23 Oct
  // 2026), so a missing row reads OFF and the switch writes the enabled row.
  // Money answers (owner, 7 Oct 2026).
  'aid_approved', 'aid_denied', 'fee_waived', 'spot_received', 'spot_lost',
  // Document Uploads (owner, 12 Oct 2026): sent by the server only; a missing row means on.
  // Since 19 Oct 2026 (prompt 140) only these two are on by default; "Copy
  // accepted", "Copy sent back" and "Document due" are off until switched on,
  // and a conference's saved choice (an email_templates row) always wins.
  'document_shared', 'document_return_requested',
]);

/** Whether an event with NO template row still sends (our default copy). */
export function eventOnWhenMissing(eventKey: string | null | undefined): boolean {
  return !!eventKey && ESSENTIAL_DEFAULT_ON_EVENTS.has(eventKey);
}

// ── The chair's own Accepted email ──────────────────────────────────────────
// Owner, 23 Dec 2026: chairs are told they are chairing, never about an
// allocation. 'chair_accepted' is the row an organiser can switch or write for
// chairs only. With NO chair_accepted row, chairs follow application_accepted:
// off when it is off, the organiser's own words when they wrote some (their
// saved copy is never replaced), else our chair version. So a missing row is
// deliberately not in ESSENTIAL_DEFAULT_ON_EVENTS and is never self-healed.
export const CHAIR_ACCEPTED_KEY = 'chair_accepted';

/** Whether a NEWLY CREATED template row for this event should start enabled.
 *  Ad-hoc templates (no event key) always start off, as before. An essential
 *  event starts on because its absence already meant ON: an organiser who
 *  starts drafting their own receipt must not silently switch receipts off. */
export function newTemplateStartsEnabled(eventKey: string | null | undefined): boolean {
  return !!eventKey && (DEFAULT_ENABLED_EVENTS.has(eventKey) || ESSENTIAL_DEFAULT_ON_EVENTS.has(eventKey));
}

/** True if this recipient should receive an email in `category` given their
 *  notification preferences. THE one place a notify_email_* column is read at
 *  send time — `recipientAllowsEvent` (registry events) and the ad-hoc sender
 *  in `@/lib/adHocEmail` (organizer-composed one-offs, 'marketing') both go
 *  through here rather than testing the column themselves. Unregistered /
 *  imported recipients have no profiles row and so no preference to honour
 *  yet; they stay eligible. */
export function recipientAllowsCategory(
  category: NotificationCategory,
  profiles: PreferenceRow | null
): boolean {
  if (!profiles) return true; // imported, unclaimed: no preferences to honour yet
  const pref = profiles[PREFERENCE_FIELD[category]];
  return pref !== false; // default true when null/undefined, same as the profile page
}

/** True if this recipient should receive eventKey given their notification
 *  preferences. Unregistered/imported recipients (no profiles row) and
 *  always-send functional events bypass the check. */
function recipientAllowsEvent(
  eventKey: string,
  profiles: PreferenceRow | null
): boolean {
  if (ALWAYS_SEND_EVENTS.has(eventKey)) return true;
  const category = NOTIFICATION_CATEGORY[eventKey as EventKey];
  if (!category) return true;
  return recipientAllowsCategory(category, profiles);
}

// ── Three-state send outcome ─────────────────────────────────────────────────
// 'sent-custom':   enabled + a real drafted template -> that draft sent.
// 'sent-default':  enabled but undrafted (a stub row, or empty content) ->
//                  getDefaultEventEmail sent instead.
// 'off':           a row exists with enabled=false -> skip SILENTLY, no notice.
// 'unconfigured':  no row at all -> nothing sent; the UI nudges the organizer
//                  to TURN ON (send our default) or DRAFT their own.
// 'no-recipients': applicationIds was empty, or every id was suppressed by
//                  the caller's consolidation rule -> nothing to notice.
export type QueueOutcome = 'sent-custom' | 'sent-default' | 'off' | 'unconfigured' | 'no-recipients';

export interface QueueEventEmailResult {
  outcome: QueueOutcome;
  /** True iff outcome === 'sent-custom'. Kept for callers that only care
   *  whether their OWN drafted copy went out (e.g. removeFromDelegation's
   *  return shape); prefer `outcome` for anything UI-facing. */
  drafted: boolean;
  /** Set when a read failed (after one retry), so nothing was queued; a sentence for the user. */
  error?: string;
  queued?: number;
  /** Application ids that actually received an outbox row this call, the
   *  suppression set a subsequent lower-priority queueEventEmail call should
   *  pass so it doesn't double-email the same people (e.g. payment_available
   *  after application_accepted). */
  queuedApplicationIds?: string[];
  /** Application ids dropped by the recipient's own notification preference
   *  (no email was queued for them). Callers that also SHOW something, like an
   *  allocation, act on these too. */
  optedOutApplicationIds?: string[];
  eventKey?: string;
  eventLabel?: string;
  /** Recipients NOT queued because their subject or visible body would still
   *  carry a ⚠field⚠ marker (a {{country}} for someone with no allocation).
   *  KenyaMUN, 18 Sep 2026: an edited application_accepted template reading
   *  "⚠country⚠ to ⚠committee⚠" went to 281 people. Facts-panel rows whose
   *  value is nothing but a marker do not count: the HTML drops those rows. */
  heldUnresolved?: number;
  /** The fields missing for the held recipients, e.g. ['committee', 'country']. */
  unresolvedFields?: string[];
  /** Recipients NOT queued because the email would have been blank: the
   *  organiser's copy rendered to nothing AND this event has no default copy
   *  to put in its place. An empty email is worse than no email, so the row is
   *  never written. Normally 0 — every event a person receives has a default. */
  heldEmpty?: number;
  /** Recipients who got OUR default copy because the organiser's copy uses a
   *  field they do not have yet (owner, 6 Nov 2026). They were sent: their ids
   *  are in queuedApplicationIds. */
  fallbackDefault?: number;
  /** The fields the organiser's copy needed for them, e.g. ['committee']. */
  fallbackFields?: string[];
  /** Their display names, as the email greeted them. */
  fallbackNames?: string[];
}

/** True when the outcome should surface a DraftNotice-style nudge, the two
 *  "something's missing" states. 'off' and 'sent-custom' never notice: OFF is
 *  an explicit organizer choice, and a real draft sending is just success. */
export function shouldNotify(outcome: QueueOutcome): outcome is 'unconfigured' | 'sent-default' {
  return outcome === 'unconfigured' || outcome === 'sent-default';
}

/** Convenience wrapper for the common call-site shape: push a notice iff the
 *  outcome warrants one. Replaces the old `if (!result.drafted) pushDraftNotice(key)`
 *  pattern, which would have incorrectly noticed on 'off' under the new semantics. */
export function notifyIfNeeded(
  result: QueueEventEmailResult,
  push: (eventKey: string, outcome: 'unconfigured' | 'sent-default') => void
) {
  if (shouldNotify(result.outcome)) push(result.eventKey ?? '', result.outcome);
}

/** A sentence for the organiser when queueEventEmail held emails back because
 *  a merge field had no value, or null when nothing was held. Pure, so the
 *  server route can import this module; the page decides how to show it. */
export function heldUnresolvedMessage(result: QueueEventEmailResult): string | null {
  const empty = result.heldEmpty ?? 0;
  if (empty > 0) {
    return `The "${result.eventLabel ?? result.eventKey}" email was not sent to ${empty === 1 ? '1 person' : `${empty} people`}: it came out blank. Write the message in Communications and send it again.`;
  }
  const n = result.heldUnresolved ?? 0;
  if (n === 0) return null;
  const fields = (result.unresolvedFields ?? []).map(k => EMAIL_TOKEN_LABELS[k as keyof typeof EMAIL_TOKEN_LABELS] ?? k).join(', ');
  return `The "${result.eventLabel ?? result.eventKey}" email was not sent to ${n === 1 ? '1 person' : `${n} people`}: it uses ${fields || 'a field'} and they have none yet. Edit the email in Communications, or assign them first.`;
}

/** "committee", "committee and country", "committee, country and fee": the
 *  token labels joined for a sentence. */
export function joinFieldLabels(keys: string[]): string {
  const labels = keys.map(k => EMAIL_TOKEN_LABELS[k as keyof typeof EMAIL_TOKEN_LABELS] ?? k);
  if (labels.length <= 1) return labels[0] ?? 'a field';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/** The organiser's note when some people got our default copy instead of
 *  theirs (a field they do not have yet), or null when nobody did. */
export function fallbackDefaultMessage(result: QueueEventEmailResult): string | null {
  const n = result.fallbackDefault ?? 0;
  if (n === 0) return null;
  const label = result.eventLabel ?? result.eventKey;
  const fields = joinFieldLabels(result.fallbackFields ?? []);
  const name = (result.fallbackNames ?? [])[0]?.trim();
  return n === 1
    ? `${name || '1 person'} got our default "${label}" email: your version uses ${fields}, which they do not have yet.`
    : `${n} people got our default "${label}" email: your version uses ${fields}, which they do not have yet.`;
}

/** A template row counts as "drafted" only once it actually has WORDS in it.
 *  A stub row created by TURN ON, and a row whose blocks are all empty (a
 *  composer opened and left alone stores one empty paragraph), are both
 *  undrafted and fall back to the default copy — exactly as if the organiser
 *  had never touched it. THE one definition; every reader imports it, so the
 *  Communications pill, the send path and the empty-email guard can never
 *  disagree about what a draft is. */
export function hasDraftContent(template: { body_blocks: unknown; body: string } | null | undefined): boolean {
  if (!template) return false;
  return blocksHaveContent(normalizeBlocks(template.body_blocks, template.body ?? ''));
}

/** The last line of defence before any outbox row is written: an email with no
 *  subject or no body is never queued. Every caller above tries the default
 *  copy first, so reaching here means there was nothing to say at all. Logged
 *  rather than thrown, because a functional invite failing to render must not
 *  take down the action that triggered it. */
function outboxContentOk(eventKey: string, subject: string, body: string): boolean {
  if (subject.trim() && body.trim()) return true;
  console.error(`[email] refused to queue an empty "${eventKey}" email (subject ${subject.trim() ? 'present' : 'blank'}, body ${body.trim() ? 'present' : 'blank'}).`);
  return false;
}

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    delegate: 'Delegate', chair: 'Chair', 'head-delegate': 'Head Delegate',
    'faculty-advisor': 'Faculty Advisor', observer: 'Observer',
    secretariat: 'Secretariat', staff: 'Staff',
  };
  return map[role] ?? role;
}

function paymentStatusLabel(status: string | null): string | null {
  if (!status) return null;
  const map: Record<string, string> = { paid: 'Paid', unpaid: 'Unpaid', waived: 'Waived' };
  return map[status] ?? status;
}

function formatDateRange(start: string | null, end: string | null): string {
  return formatConferenceDates(start, end, { fallback: 'TBD' });
}

interface TemplateRow {
  id: string;
  subject: string;
  body: string;
  body_blocks: unknown;
  enabled: boolean;
}

interface RecipientCommittee { abbreviation: string | null; name: string; logo_url: string | null; topics?: string[] | null }

interface RecipientRow {
  id: string;
  user_id: string | null;
  role: string;
  society_id: string | null;
  payment_status: string | null;
  societies: { name: string } | null;
  assigned_committee: RecipientCommittee | null;
  assigned_committee_id: string | null;
  assigned_country_name: string | null;
  assigned_country_code: string | null;
  profiles: {
    display_name: string; email: string | null;
    notify_email_applications: boolean | null; notify_email_payments: boolean | null; notify_email_documents: boolean | null;
    notify_email_conferences: boolean | null;
  } | null;
  invited_email: string | null;
  invited_name: string | null;
}

interface ConferenceRow {
  slug: string;
  acronym: string;
  full_name: string;
  start_date: string | null;
  end_date: string | null;
  // The add_to_calendar button destination is built from these three plus the
  // dates above; without them a receipt would carry a dateless calendar link.
  dates_tbd: boolean | null;
  city: string | null;
  country: string | null;
  fee_amount: number;
  fee_currency: string;
  banner_url: string | null;
  logo_url: string | null;
  contact_email: string;
  email_theme: EmailTheme | null;
  // Selected purely for the email footer's social row.
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  whatsapp_url: string | null;
  website_url: string | null;
  // Card design only: the named secretariat for the sign-off.
  display_secretariat?: { name?: string | null; title?: string | null }[] | null;
}

/**
 * Loads the conference's template for eventKey and resolves the three-state
 * send outcome (see QueueOutcome above): enabled+drafted sends that draft,
 * enabled+undrafted falls back to getDefaultEventEmail, a disabled row skips
 * silently, and no row at all skips with an 'unconfigured' nudge. `opts.suppressIds`
 * lets a caller drop recipients another higher-priority event already emailed
 * in the same action (consolidation rules); suppressed recipients are simply
 * excluded before anything is looked up, never counted as a failure.
 */
export async function queueEventEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  eventKey: string,
  applicationIds: string[],
  extraCtx?: EmailTokenContext,
  opts?: {
    suppressIds?: Set<string> | string[]; sendAfter?: string;
    /** chair_assigned: the committee they were just given (a chair can sit on two). */
    committeeId?: string | null;
  }
): Promise<QueueEventEmailResult> {
  const split = eventKey === 'application_accepted' ? await splitChairAccepted(supabase, conferenceId, applicationIds, extraCtx, opts) : null;
  if (split) return split;
  const eventLabel = getEventLabel(eventKey);
  const suppress = opts?.suppressIds instanceof Set ? opts.suppressIds : new Set(opts?.suppressIds ?? []);
  const ids = applicationIds.filter(id => !suppress.has(id));
  if (ids.length === 0) return { outcome: 'no-recipients', drafted: false, eventKey, eventLabel };

  const { data: templateData } = await supabase
    .from('email_templates')
    .select('id, subject, body, body_blocks, enabled')
    .eq('conference_id', conferenceId)
    .eq('event_key', eventKey)
    .maybeSingle();

  let template = templateData as TemplateRow | null;
  // Essential confirmations: a missing row means ON (see
  // ESSENTIAL_DEFAULT_ON_EVENTS). Write the stub, then read it back whatever
  // the insert said: a concurrent first send may have written it already
  // (unique on conference_id + event_key).
  if (!template && eventOnWhenMissing(eventKey)) {
    await turnOnDefaultEmail(supabase, conferenceId, eventKey);
    const { data: healed } = await supabase
      .from('email_templates')
      .select('id, subject, body, body_blocks, enabled')
      .eq('conference_id', conferenceId)
      .eq('event_key', eventKey)
      .maybeSingle();
    template = healed as TemplateRow | null;
  }
  if (!template) return { outcome: 'unconfigured', drafted: false, eventKey, eventLabel };
  if (!template.enabled) return { outcome: 'off', drafted: false, eventKey, eventLabel };

  const useDraft = hasDraftContent(template);
  const outcome: QueueOutcome = useDraft ? 'sent-custom' : 'sent-default';

  // Keep both answers whole (as adHocEmail.ts does): a refused read is a
  // failure, never "nobody to email". One retry after 1.5 s, then report it.
  const readConf = () =>
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, fee_amount, fee_currency, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat')
      .eq('id', conferenceId)
      .single();
  const readRecipients = () => readInParts(ids, part =>
    supabase
      .from('applications')
      .select(`
        id, user_id, role, society_id, payment_status,
        societies (name),
        assigned_committee:conference_committees!assigned_committee_id (abbreviation, name, logo_url, topics),
        assigned_committee_id,
        assigned_country_name,
        assigned_country_code,
        profiles (display_name, email, notify_email_applications, notify_email_payments, notify_email_documents, notify_email_conferences),
        invited_email, invited_name
      `)
      .in('id', part));
  let [confRes, recipientsRes] = await Promise.all([readConf(), readRecipients()]);
  if (confRes.error || recipientsRes.error) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    if (confRes.error) confRes = await readConf();
    if (recipientsRes.error) recipientsRes = await readRecipients();
  }
  const readError = confRes.error ?? recipientsRes.error;
  if (readError) {
    reportCrash(new Error(`queueEventEmail ${eventKey} for conference ${conferenceId}: ${readError.message}`), 'route');
    return { outcome: 'no-recipients', drafted: false, eventKey, eventLabel, error: friendlyError(readError, 'This email could not be queued. Try again in a moment.') };
  }
  const confData = confRes.data;
  const recipientsData = recipientsRes.data;

  const conference = confData as ConferenceRow | null;
  const allRecipients = (recipientsData ?? []) as unknown as RecipientRow[];
  // Preference gate: drop recipients who've opted out of this event's
  // category. Imported/unclaimed applicants and always-send functional
  // events (see ALWAYS_SEND_EVENTS) pass through untouched.
  const recipients = allRecipients.filter(app => recipientAllowsEvent(eventKey, app.profiles));
  const recipientIds = new Set(recipients.map(app => app.id));
  const optedOutApplicationIds = allRecipients.filter(app => !recipientIds.has(app.id)).map(app => app.id);
  if (recipients.length === 0) return { outcome, drafted: useDraft, queued: 0, queuedApplicationIds: [], optedOutApplicationIds, eventKey, eventLabel };

  // A chair's committee is the dais they sit on, which most chair applications
  // never carry themselves (572 of 870 seated chairs, 23 Dec 2026).
  const chairs = recipients.filter(app => app.role === 'chair');
  if (chairs.length > 0) {
    let daises: Awaited<ReturnType<typeof loadChairDaises>>;
    try {
      daises = await loadChairDaises(supabase, conferenceId, chairs.map(app => app.user_id));
    } catch (e) {
      return { outcome: 'no-recipients', drafted: false, eventKey, eventLabel, error: friendlyError(e, 'This email could not be queued. Try again in a moment.') };
    }
    for (const app of chairs) {
      const mine = app.user_id ? daises.get(app.user_id) ?? [] : [];
      const picked = mine.find(c => c.id === opts?.committeeId) ?? (app.assigned_committee ? null : mine[0]);
      if (picked) app.assigned_committee = picked;
    }
  }

  // A seat's own crest or its group's crest (parliamentary committees) stands
  // in for the flag in the facts panel. One batched read for every committee
  // in this send, never a query per recipient. See `src/lib/slotGroups.ts`.
  const seatArt: SlotArtIndex = await loadSlotArtIndex(
    supabase,
    recipients.map(app => app.assigned_committee_id).filter((id): id is string => !!id),
  ).catch(() => new Map());
  const seatLogoFor = (app: RecipientRow): string | null => {
    if (!app.assigned_committee_id || !app.assigned_country_code) return null;
    const art = artFromIndex(seatArt.get(slotArtKey(app.assigned_committee_id, app.assigned_country_code)), app.assigned_country_code);
    return art.kind === 'logo' ? art.url : null;
  };

  // Double delegations: who shares each recipient's seat. Allocation emails
  // only; one RPC for the whole send (organisers and the service role only).
  const coDelegates = eventKey === 'allocation_assigned'
    ? await loadCoDelegates(supabase, conferenceId, recipients.map(r => r.id))
    : new Map<string, CoDelegateInfo>();

  // {{fee}} is what each person still owes from their invoices (money_for_applications, the /pay total),
  // or their ticket's amount when nothing is owed. Never the role price; a failed read leaves it missing.
  const feeTokens = await readFeeTokens(supabase, recipients.map(r => r.id));

  const renderConf: EmailRenderConference = {
    slug: conference?.slug ?? '',
    acronym: conference?.acronym ?? '',
    full_name: conference?.full_name ?? '',
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? '',
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null,
  };
  const blocks = useDraft ? normalizeBlocks(template.body_blocks, template.body) : [];
  const subjectSource = useDraft ? template.subject : '';
  const flatBody = flattenBlocksToPlainText(blocks, renderConf);

  // THE DEFAULT COPY IS ALWAYS IN HAND, even on the draft path. `hasDraftContent`
  // above already sends an empty template down the default route, so this is the
  // belt to that braces: copy can still come out empty per recipient, because a
  // merge field can resolve to nothing (a template that is only "{{committee}}"
  // for someone with no allocation), and no reader is ever served a blank email.
  // Chairs and the team have their own version of it (defaultEmails.ts), so it
  // is picked per person; at most four versions, each flattened once.
  const defaults = new Map<EmailAudience | null, { blocks: EmailBlock[]; subject: string; flat: string } | null>();
  const defaultFor = (audience: EmailAudience | null) => {
    if (!defaults.has(audience)) {
      const def = getDefaultEventEmail(eventKey, audience);
      defaults.set(audience, def ? { blocks: def.blocks, subject: def.subject, flat: flattenBlocksToPlainText(def.blocks, renderConf) } : null);
    }
    return defaults.get(audience) ?? null;
  };

  let heldEmpty = 0;
  const fallbackNames: string[] = [];
  /** The ⚠field⚠ markers a reader would SEE (subject and rendered HTML). */
  const markersOf = (r: { subject: string; body_html: string }) => [
    ...r.subject.matchAll(new RegExp(UNRESOLVED_MARKER_PATTERN)),
    ...r.body_html.matchAll(new RegExp(UNRESOLVED_MARKER_PATTERN)),
  ].map(m => m[1]);
  const rows = recipients.flatMap(app => {
    const ctx: EmailTokenContext = {
      delegate_name: app.profiles?.display_name ?? app.invited_name ?? null,
      role: roleLabel(app.role),
      delegation_name: app.societies?.name ?? (app.society_id == null ? 'Independent' : null),
      committee: app.assigned_committee?.abbreviation ?? app.assigned_committee?.name ?? null,
      country: app.assigned_country_name ?? null,
      payment_status: paymentStatusLabel(app.payment_status),
      conference_name: conference?.full_name?.trim() || null,
      conference_dates: conference ? formatDateRange(conference.start_date, conference.end_date) : null,
      fee: feeTokens.get(app.id) ?? null,
      ...extraCtx,
    };
    const audience = emailAudience(app.role, !!ctx.committee);
    const defaultEmail = defaultFor(audience);
    const defaultBlocks = defaultEmail?.blocks ?? [];
    const defaultSubject = defaultEmail?.subject ?? '';
    const defaultFlat = defaultEmail?.flat ?? '';
    const coDelegate = coDelegates.get(app.id);
    if (coDelegate?.partnerName || coDelegate?.partnerEmail) {
      ctx.co_delegate = coDelegate.partnerName ?? coDelegate.partnerEmail;
      ctx.co_delegate_email = coDelegate.partnerEmail;
    }

    // One row from one copy: the organiser's (or ours when undrafted), or our
    // default copy (the fallback below). Null when it renders to nothing.
    const build = (srcBlocks: EmailBlock[], srcFlat: string, srcSubject: string, srcIsDefault: boolean) => {
      // Body: the chosen copy, and our default the moment it renders to nothing.
      let bodyBlocks = srcBlocks;
      let body = resolveTokens(srcFlat, ctx);
      let isDefault = srcIsDefault;
      if (!body.trim()) {
        bodyBlocks = defaultBlocks;
        body = resolveTokens(defaultFlat, ctx);
        isDefault = true;
      }
      // A double-delegation seat: the co-delegate row, in their words or ours.
      if (coDelegate && coDelegate.capacity >= 2) {
        bodyBlocks = withCoDelegateFact(bodyBlocks, coDelegate);
        body = resolveTokens(flattenBlocksToPlainText(bodyBlocks, renderConf), ctx);
      }
      // Subject: the same rule, independently. A drafted body with a blank
      // subject line keeps the body and borrows our subject.
      let subject = emailCardSubject(resolveTokens(isDefault ? defaultSubject : srcSubject, ctx), renderConf, isDefault);
      if (!subject.trim()) subject = emailCardSubject(resolveTokens(defaultSubject, ctx), renderConf, true);
      if (!body.trim() || !subject.trim()) return null;
      return {
        conference_id: conferenceId,
        template_id: template.id,
        recipient_application_id: app.id,
        recipient_email: app.profiles?.email ?? app.invited_email ?? null,
        subject,
        body,
        body_html: renderEmailHtml({
          blocks: bodyBlocks, conference: renderConf, ctx, variant: 'transactional', isDefault,
          event: isDefault && eventKey === 'application_accepted' && app.role === 'chair' ? CHAIR_ACCEPTED_KEY : eventKey,
          // Per-recipient, so a `facts` row asking for 'country' or 'committee'
          // draws THIS delegate's flag and THIS committee's emblem.
          media: {
            countryCode: app.assigned_country_code ?? null,
            committeeEmblem: app.assigned_committee?.logo_url ?? null,
            committeeName: app.assigned_committee?.name ?? null,
            committeeTopic: app.assigned_committee?.topics?.[0] ?? null,
            seatLogo: seatLogoFor(app),
          },
        }),
        status: 'pending' as const,
        ...(opts?.sendAfter ? { send_after: opts.sendAfter } : {}),
        /** The organiser's copy used fields this person does not have yet, so
         *  our default copy went instead (owner, 6 Nov 2026). Null normally. */
        fallback_fields: null as string[] | null,
      };
    };

    const row = useDraft
      ? build(blocks, flatBody, subjectSource, false)
      : build(defaultBlocks, defaultFlat, defaultSubject, true);
    // Nothing to say, in their words or ours: an event with no default copy
    // (the SQL-queued reminders) and an empty template. Never queued, always
    // counted, and reported beside the merge-field holds below.
    if (!row) { heldEmpty++; return []; }

    // Default copy instead of holding (owner, 6 Nov 2026): the organiser's copy
    // still shows a field this person does not have yet (a committee before
    // allocation), so this one recipient gets OUR default copy, flagged with
    // the missing fields. Only when even the default shows a marker does the
    // guard below hold it (or send it for the exempt events).
    if (useDraft && defaultEmail) {
      const missingHere = markersOf(row);
      if (missingHere.length > 0) {
        const alt = build(defaultBlocks, defaultFlat, defaultSubject, true);
        if (alt && markersOf(alt).length === 0) {
          alt.fallback_fields = [...new Set(missingHere)].sort();
          fallbackNames.push(ctx.delegate_name ?? '');
          return [alt];
        }
      }
    }
    return [row];
  });
  if (heldEmpty > 0) {
    console.warn(`[queueEventEmail] held ${heldEmpty} "${eventKey}" email(s): the copy rendered empty and there is no default to fall back to.`);
  }

  // Merge-field guard: never queue a row whose subject or rendered HTML still
  // shows a ⚠field⚠ marker. Checked on body_html rather than the plain body on
  // purpose: renderEmailHtml already drops a facts row whose value is only a
  // marker (a receipt legitimately goes out before an allocation exists), so
  // only a marker a recipient would actually SEE holds the email back.
  // Exempt: money and access emails. A receipt, a payment link or a session
  // invite with one broken field is still worth more to its recipient than no
  // email at all, so those send as before (with a console warning).
  const holdExempt = ALWAYS_SEND_EVENTS.has(eventKey) || UNRESOLVED_HOLD_EXEMPT.has(eventKey);
  const missing = new Set<string>();
  const sendable = rows.filter(r => {
    const keys = markersOf(r);
    for (const k of keys) missing.add(k);
    return keys.length === 0 || holdExempt;
  });
  const heldUnresolved = rows.length - sendable.length;
  if (holdExempt && missing.size > 0) {
    console.warn(`[queueEventEmail] "${eventKey}" sent with unresolved fields (exempt from the hold): ${[...missing].sort().join(', ')}`);
  }
  const unresolvedFields = [...missing].sort();
  // Rows that went out as our default copy (fallback_fields), for the organiser's note.
  const fallbackOf = (sent: { fallback_fields: string[] | null }[]) => {
    const fb = sent.filter(r => (r.fallback_fields?.length ?? 0) > 0);
    return {
      fallbackDefault: fb.length,
      fallbackFields: [...new Set(fb.flatMap(r => r.fallback_fields ?? []))].sort(),
      fallbackNames: fallbackNames.slice(),
    };
  };
  if (heldUnresolved > 0) {
    console.warn(`[queueEventEmail] held ${heldUnresolved} "${eventKey}" email(s) with unresolved fields: ${unresolvedFields.join(', ')}`);
  }
  if (sendable.length === 0) {
    return { outcome, drafted: useDraft, queued: 0, queuedApplicationIds: [], optedOutApplicationIds, eventKey, eventLabel, heldUnresolved, unresolvedFields, heldEmpty, ...fallbackOf(sendable) };
  }

  // A part can be refused after others were saved: only the saved people count as emailed.
  const { saved, error } = await insertOutboxInParts(supabase, sendable, opts?.sendAfter);
  if (error) reportCrash(new Error(`queueEventEmail ${eventKey}: ${saved.length} of ${sendable.length} queued: ${error.message}`), 'route');
  if (error && saved.length === 0) {
    console.error(`[queueEventEmail] email_outbox insert failed for "${eventKey}" (${sendable.length} row${sendable.length === 1 ? '' : 's'}):`, error.message);
    return { outcome, drafted: useDraft, queued: 0, queuedApplicationIds: [], eventKey, eventLabel, heldUnresolved, unresolvedFields, heldEmpty, fallbackDefault: 0 };
  }

  // A scheduled row (send_after set) is left for the server-side cron to
  // drain when its time arrives; only an immediate queue kicks the
  // client-triggered delivery.
  if (!opts?.sendAfter) {
    triggerEmailDelivery(supabase);
  }

  return {
    outcome,
    drafted: useDraft,
    queued: saved.length,
    queuedApplicationIds: saved.map(r => r.recipient_application_id),
    optedOutApplicationIds,
    eventKey,
    eventLabel,
    heldUnresolved,
    unresolvedFields,
    heldEmpty,
    ...fallbackOf(saved),
  };
}

// ── Double delegations: the co-delegate row ─────────────────────────────────
// Owner, 24 Sep 2026: "when they get an allocation, they should be able to see
// the name and email of their double delegate". Sharing the partner's email
// with their co-delegate is exactly what was asked for; it goes only to the
// other holder of the same seat. Read through allocation_co_delegates (SECURITY
// DEFINER, organisers of the conference and the service role only).

/** application_accepted, when the conference has its own chair version
 *  (a chair_accepted row): chairs get that email, everyone else the general
 *  one, answered as one result. Null when there is nothing to split. */
async function splitChairAccepted(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  applicationIds: string[],
  extraCtx?: EmailTokenContext,
  opts?: Parameters<typeof queueEventEmail>[5],
): Promise<QueueEventEmailResult | null> {
  if (applicationIds.length === 0) return null;
  const { data: row } = await supabase
    .from('email_templates').select('id')
    .eq('conference_id', conferenceId).eq('event_key', CHAIR_ACCEPTED_KEY).maybeSingle();
  if (!row) return null;
  const { data: chairRows, error } = await supabase
    .from('applications').select('id').in('id', applicationIds).eq('role', 'chair');
  if (error || !chairRows?.length) return null;
  const chairIds = new Set((chairRows as { id: string }[]).map(r => r.id));
  const rest = applicationIds.filter(id => !chairIds.has(id));
  const forChairs = await queueEventEmail(supabase, conferenceId, CHAIR_ACCEPTED_KEY, [...chairIds], extraCtx, opts);
  if (rest.length === 0) return forChairs;
  // The remaining ids hold no chair, so this never splits again.
  const others = await queueEventEmail(supabase, conferenceId, 'application_accepted', rest, extraCtx, opts);
  const join = (a?: string[], b?: string[]) => [...(a ?? []), ...(b ?? [])];
  return {
    ...others,
    error: others.error ?? forChairs.error,
    queued: (others.queued ?? 0) + (forChairs.queued ?? 0),
    queuedApplicationIds: join(others.queuedApplicationIds, forChairs.queuedApplicationIds),
    optedOutApplicationIds: join(others.optedOutApplicationIds, forChairs.optedOutApplicationIds),
    heldUnresolved: (others.heldUnresolved ?? 0) + (forChairs.heldUnresolved ?? 0),
    unresolvedFields: [...new Set(join(others.unresolvedFields, forChairs.unresolvedFields))],
    heldEmpty: (others.heldEmpty ?? 0) + (forChairs.heldEmpty ?? 0),
    fallbackDefault: (others.fallbackDefault ?? 0) + (forChairs.fallbackDefault ?? 0),
    fallbackFields: [...new Set(join(others.fallbackFields, forChairs.fallbackFields))],
    fallbackNames: join(others.fallbackNames, forChairs.fallbackNames),
  };
}

export interface CoDelegateInfo {
  capacity: number;
  partnerName: string | null;
  partnerEmail: string | null;
}

async function loadCoDelegates(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  applicationIds: string[],
): Promise<Map<string, CoDelegateInfo>> {
  const out = new Map<string, CoDelegateInfo>();
  if (applicationIds.length === 0) return out;
  try {
    const { data, error } = await supabase.rpc('allocation_co_delegates', {
      p_conference: conferenceId, p_application_ids: applicationIds,
    });
    if (error) { console.warn('[queueEventEmail] co-delegate read failed:', error.message); return out; }
    for (const r of (data ?? []) as { application_id: string; capacity: number; partner_name: string | null; partner_email: string | null }[]) {
      out.set(r.application_id, { capacity: r.capacity ?? 1, partnerName: r.partner_name, partnerEmail: r.partner_email });
    }
  } catch (e) {
    console.warn('[queueEventEmail] co-delegate read threw:', e);
  }
  return out;
}

/** Adds "Your co-delegate" to the email's facts panel (the first one, or a new
 *  panel before the first button when the organiser's draft has none). Values
 *  are literal text, never tokens, so a name can never read as a merge field. */
export function withCoDelegateFact(blocks: EmailBlock[], info: CoDelegateInfo): EmailBlock[] {
  const value = info.partnerName || info.partnerEmail
    ? [info.partnerName, info.partnerEmail ? (info.partnerName ? `(${info.partnerEmail})` : info.partnerEmail) : null].filter(Boolean).join(' ')
    : "Not assigned yet. We'll email you when they are.";
  const item = { label: 'Your co-delegate', value: value.replace(/\{\{|\}\}/g, '') };
  const i = blocks.findIndex(b => b.type === 'facts');
  if (i >= 0) {
    const facts = blocks[i] as Extract<EmailBlock, { type: 'facts' }>;
    return blocks.map((b, j) => (j === i ? { ...facts, items: [...facts.items, item] } : b));
  }
  const panel: EmailBlock = { type: 'facts', items: [item] };
  const btn = blocks.findIndex(b => b.type === 'button');
  return btn >= 0 ? [...blocks.slice(0, btn), panel, ...blocks.slice(btn)] : [...blocks, panel];
}

// ── Turn-on-default helper ───────────────────────────────────────────────────
// Creates (or re-enables) a conference's stub template for an event so
// queueEventEmail's "enabled + undrafted" default-send path activates,
// shared by the Notifications registry's toggle-on-an-unconfigured-row action
// and the "TURN ON" affordance on the 'unconfigured' DraftNotice.

export async function turnOnDefaultEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  eventKey: string
): Promise<{ ok: boolean; error?: string }> {
  const event = (EVENT_REGISTRY as readonly EventDef[]).find(e => e.key === eventKey);

  const { data: existing } = await supabase
    .from('email_templates')
    .select('id')
    .eq('conference_id', conferenceId)
    .eq('event_key', eventKey)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase.from('email_templates').update({ enabled: true }).eq('id', (existing as { id: string }).id);
    return { ok: !error, error: error ? friendlyError(error, 'Could not turn this on.') : undefined };
  }

  const { error } = await supabase.from('email_templates').insert({
    conference_id: conferenceId,
    event_key: eventKey,
    name: event?.label ?? eventKey,
    subject: '',
    body: '',
    body_blocks: [],
    enabled: true,
    delivery: 'immediate',
    // A recurring event starts on, at the default cadence, because the row
    // being absent already meant "recurring at 3 sends every 3 days".
    // Inserting it off would quietly reduce what people already receive.
    ...(event?.recurring ? { recurring_enabled: true, recurring_interval_days: 3, recurring_max_sends: eventKey === 'draft_reminder' ? 2 : 3 } : {}),
  });
  // A double press or a second tab inserted the row first (prompt 56): switch that row on instead of reporting "That already exists."
  if (error && (error as { code?: string }).code === '23505') return setExistingEmailEnabled(supabase, conferenceId, eventKey, true, error, 'Could not turn this on.');
  return { ok: !error, error: error ? friendlyError(error, 'Could not turn this on.') : undefined };
}

/** The row another press inserted first: select it again and set `enabled`, answering like the update branches above.
 *  When it still cannot be found, the original insert error is returned as before. */
async function setExistingEmailEnabled(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  eventKey: string,
  enabled: boolean,
  insertError: unknown,
  fallback: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: row } = await supabase
    .from('email_templates')
    .select('id')
    .eq('conference_id', conferenceId)
    .eq('event_key', eventKey)
    .maybeSingle();
  if (!row) return { ok: false, error: friendlyError(insertError, fallback) };
  const { error } = await supabase.from('email_templates').update({ enabled }).eq('id', (row as { id: string }).id);
  return { ok: !error, error: error ? friendlyError(error, fallback) : undefined };
}

/** Turning OFF an event that has no row yet but is on by default
 *  (eventOnWhenMissing): writes the explicit OFF row. An existing row is just
 *  flipped off. Never deletes, never touches content. */
export async function turnOffDefaultEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  eventKey: string
): Promise<{ ok: boolean; error?: string }> {
  const event = (EVENT_REGISTRY as readonly EventDef[]).find(e => e.key === eventKey);
  const { data: existing } = await supabase
    .from('email_templates')
    .select('id')
    .eq('conference_id', conferenceId)
    .eq('event_key', eventKey)
    .maybeSingle();
  if (existing) {
    const { data: changed, error } = await supabase.from('email_templates').update({ enabled: false }).eq('id', (existing as { id: string }).id).select('id');
    if (!error && !changed?.length) return { ok: false, error: 'That switch was not saved. Refresh and try again.' };
    return { ok: !error, error: error ? friendlyError(error, 'Could not turn this off.') : undefined };
  }
  const { error } = await supabase.from('email_templates').insert({
    conference_id: conferenceId,
    event_key: eventKey,
    name: event?.label ?? eventKey,
    subject: '',
    body: '',
    body_blocks: [],
    enabled: false,
    delivery: 'immediate',
  });
  // A double press or a second tab inserted the row first (prompt 56): switch that row off instead of reporting "That already exists."
  if (error && (error as { code?: string }).code === '23505') return setExistingEmailEnabled(supabase, conferenceId, eventKey, false, error, 'Could not turn this off.');
  return { ok: !error, error: error ? friendlyError(error, 'Could not turn this off.') : undefined };
}

// ── Chair invite email ──────────────────────────────────────────────────────
// Unlike queueEventEmail, the recipient here has no application row yet (they
// may not even have applied), so this queues a single outbox row directly
// against recipient_email rather than resolving applicationIds. Organizers can
// customize the 'committee_chair_invite' template like any other event; a
// missing/disabled template falls back to a built-in default so the invite
// email is never blocked on template setup.

export interface QueueChairInviteEmailArgs {
  conferenceId: string;
  committeeName: string;
  token: string;
  invitedEmail: string;
  invitedName: string;
}

export async function queueChairInviteEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  args: QueueChairInviteEmailArgs
): Promise<{ queued: boolean }> {
  const { conferenceId, committeeName, token, invitedEmail, invitedName } = args;

  const [{ data: confData }, { data: templateData }] = await Promise.all([
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat')
      .eq('id', conferenceId)
      .single(),
    supabase
      .from('email_templates')
      .select('id, subject, body, body_blocks, enabled')
      .eq('conference_id', conferenceId)
      .eq('event_key', 'committee_chair_invite')
      .maybeSingle(),
  ]);

  const conference = confData as ConferenceRow | null;
  const template = templateData as TemplateRow | null;
  const renderConf: EmailRenderConference = {
    slug: conference?.slug ?? '',
    acronym: conference?.acronym ?? '',
    full_name: conference?.full_name ?? '',
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? '',
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null,
  };

  const ctx: EmailTokenContext = {
    delegate_name: invitedName,
    committee: committeeName,
    conference_name: conference?.full_name ?? null,
  };

  // Enabled is not the same as written. An enabled row with nothing in it used
  // to be used verbatim, which sent a subject with a blank page under it; it
  // now falls back to the default copy like any undrafted row.
  const useTemplate = !!template && template.enabled && hasDraftContent(template);
  const fallback = getDefaultEventEmail('committee_chair_invite');
  const blocks: EmailBlock[] = useTemplate ? normalizeBlocks(template!.body_blocks, template!.body) : (fallback?.blocks ?? []);
  const subjectSource = useTemplate ? template!.subject : (fallback?.subject ?? '');
  const flatBody = flattenBlocksToPlainText(blocks, renderConf, { chairInviteToken: token });

  const subject = emailCardSubject(resolveTokens(subjectSource, ctx), renderConf, !useTemplate);
  const body = resolveTokens(flatBody, ctx);
  if (!outboxContentOk('committee_chair_invite', subject, body)) return { queued: false };

  const { error } = await supabase.from('email_outbox').insert({
    conference_id: conferenceId,
    template_id: template && template.enabled ? template.id : null, // even with our default wording, so its attachments ride along (prompt 133)
    recipient_application_id: null,
    recipient_email: invitedEmail,
    subject,
    body,
    body_html: renderEmailHtml({ blocks, conference: renderConf, ctx, chairInviteToken: token, variant: 'transactional', event: 'committee_chair_invite', isDefault: !useTemplate }),
    status: 'pending',
  });
  if (error) return { queued: false };

  triggerEmailDelivery(supabase);
  return { queued: true };
}

// ── Organizer invite email ──────────────────────────────────────────────────
// Same shape as queueChairInviteEmail: the invitee has no application row
// (they may not even have an account yet), so this queues a single outbox
// row directly against recipient_email. Organizers can customize the
// 'organizer_invite' template like any other event; a missing/disabled
// template falls back to the built-in default so the invite is never
// blocked on template setup.

export interface QueueOrganizerInviteEmailArgs {
  conferenceId: string;
  token: string;
  invitedEmail: string;
  /** null when the invitee has no Gavelling account yet — there is no name to greet them by. */
  invitedName: string | null;
  /** Whether the invited email already belongs to a Gavelling account. false
   *  swaps in create-account copy (no {{delegate_name}} to greet with, and a
   *  CTA that reads "create an account" rather than "accept"). */
  accountExists: boolean;
  /** Display name of the organizer who sent the invite, used only in the
   *  no-account copy since there's no invitee name to personalize with. */
  inviterName: string;
}

export async function queueOrganizerInviteEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  args: QueueOrganizerInviteEmailArgs
): Promise<{ queued: boolean }> {
  const { conferenceId, token, invitedEmail, invitedName, accountExists, inviterName } = args;

  const [{ data: confData }, { data: templateData }] = await Promise.all([
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat')
      .eq('id', conferenceId)
      .single(),
    supabase
      .from('email_templates')
      .select('id, subject, body, body_blocks, enabled')
      .eq('conference_id', conferenceId)
      .eq('event_key', 'organizer_invite')
      .maybeSingle(),
  ]);

  const conference = confData as ConferenceRow | null;
  const template = templateData as TemplateRow | null;
  const renderConf: EmailRenderConference = {
    slug: conference?.slug ?? '',
    acronym: conference?.acronym ?? '',
    full_name: conference?.full_name ?? '',
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? '',
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null,
  };

  const ctx: EmailTokenContext = {
    delegate_name: invitedName,
    conference_name: conference?.full_name ?? null,
  };

  // Enabled is not the same as written. An enabled row with nothing in it used
  // to be used verbatim, which sent a subject with a blank page under it; it
  // now falls back to the default copy like any undrafted row.
  const useTemplate = !!template && template.enabled && hasDraftContent(template);
  const fallback = getDefaultEventEmail('organizer_invite');

  // No account yet: there's no invitee name to greet ({{delegate_name}}
  // would resolve to an unresolved-token marker), so the fallback swaps in
  // fixed create-account copy naming the inviter and the conference acronym
  // instead. A conference's own customized template (useTemplate) is left
  // alone either way — same as the existing-account path, it's on the
  // organizer to know their template greets an invitee by name.
  const noAccountBlocks: EmailBlock[] = [
    // On the house style now (heading, body, sentence-case button). This was
    // hand-assembled and had drifted: no heading variant, and a SHOUTING-CAPS
    // label of the kind defaultEmails.ts's style note rules out.
    { type: 'paragraph', variant: 'heading', content: "You've been invited to organize" },
    // The account instruction used to live on the end of this line. It now sits
    // in the appended note below, which names the actual address rather than
    // saying "this email address" and hoping they know which one that is.
    { type: 'paragraph', content: `${inviterName} invited you to join the organizing team of ${conferenceAcronymLabel(renderConf) || renderConf.full_name} on Gavelling.` },
    { type: 'button', label: 'Create an account and accept', destination: 'organizer_invite_accept' },
  ];

  const baseBlocks: EmailBlock[] = useTemplate
    ? normalizeBlocks(template!.body_blocks, template!.body)
    : accountExists
      ? (fallback?.blocks ?? [])
      : noAccountBlocks;

  /* Name the address the invite is tied to, in every variant including a
   * conference's own customized template.
   *
   * respond_organizer_invite refuses unless the signed-in account's email
   * matches this one, and the invitee usually opens the link on a device
   * where they are already signed in as somebody else — 38 of the 49 pending
   * organizer invites go to an address with no Gavelling account at all, so
   * "somebody else" is often their own personal account. Saying which address
   * to use, here, is what stops that trip ending at a refusal.
   *
   * Appended rather than merged, and appended even to a custom template: this
   * is a deliverability fact about the link below it, not copy, and a template
   * written before this existed cannot know to say it. It is the one thing we
   * add to an organizer's own words, and it adds a line rather than changing
   * any of theirs. Send-time only, so the Communications preview still shows
   * the organizer exactly the template they wrote. */
  const blocks: EmailBlock[] = [
    ...baseBlocks,
    {
      type: 'paragraph',
      variant: 'small',
      content: `This invitation is tied to ${invitedEmail}. Sign in with that address to accept it, or create a free account with it if you do not have one yet.`,
    },
  ];
  const subjectSource = useTemplate ? template!.subject : (fallback?.subject ?? '');
  const flatBody = flattenBlocksToPlainText(blocks, renderConf, { organizerInviteToken: token });

  const subject = emailCardSubject(resolveTokens(subjectSource, ctx), renderConf, !useTemplate);
  const body = resolveTokens(flatBody, ctx);
  if (!outboxContentOk('organizer_invite', subject, body)) return { queued: false };

  const { error } = await supabase.from('email_outbox').insert({
    conference_id: conferenceId,
    template_id: template && template.enabled ? template.id : null, // even with our default wording, so its attachments ride along (prompt 133)
    recipient_application_id: null,
    recipient_email: invitedEmail,
    subject,
    body,
    body_html: renderEmailHtml({ blocks, conference: renderConf, ctx, organizerInviteToken: token, variant: 'transactional', event: 'organizer_invite', isDefault: !useTemplate }),
    status: 'pending',
  });
  if (error) return { queued: false };

  triggerEmailDelivery(supabase);
  return { queued: true };
}

// ── Import "join Gavelling" invite emails ───────────────────────────────────
// Bulk variant of the chair-invite pattern: recipients are unclaimed imported
// applications (user_id null, invited_email set). One template lookup, one
// outbox insert per still-unclaimed application, one delivery trigger.

export interface ImportJoinInviteRecipient {
  applicationId: string;
  invitedEmail: string;
  invitedName: string;
}

export async function queueImportJoinInviteEmails(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  recipients: ImportJoinInviteRecipient[],
  opts?: { sendAfter?: string | null },
): Promise<{ queued: number }> {
  if (recipients.length === 0) return { queued: 0 };
  // Long lists go in parts: one request carrying hundreds of ids is refused. Each part leaves 10
  // minutes after the one before: over 600 emails due at once stop ALL of Gavelling's email
  // (email_burst_check), and a big conference imports more than a thousand people.
  if (recipients.length > 100) {
    let queued = 0;
    const start = Date.now();
    for (const [i, part] of chunk(recipients, 100).entries()) {
      const sendAfter = i === 0 ? null : new Date(start + i * 10 * 60_000).toISOString();
      queued += (await queueImportJoinInviteEmails(supabase, conferenceId, part, { sendAfter })).queued;
    }
    return { queued };
  }

  const recipientIds = recipients.map(r => r.applicationId);

  const [{ data: confData }, { data: templateData }, { data: claimData }] = await Promise.all([
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat')
      .eq('id', conferenceId)
      .single(),
    supabase
      .from('email_templates')
      .select('id, subject, body, body_blocks, enabled')
      .eq('conference_id', conferenceId)
      .eq('event_key', 'import_join_invite')
      .maybeSingle(),
    // Per-recipient claim token: the personal /invites/import/[token] link the
    // 'import_claim' button resolves to. A null token means the DB trigger
    // hasn't minted one (or the row isn't really an imported invite), so that
    // recipient is skipped rather than sent a dead-link '#' button.
    // The allocation comes off the APPLICATION, exactly as the allocation email
    // reads it (queueEventEmail): assigned_committee / assigned_country_*. That
    // is a superset of conference_allocations for imported rows, holds each
    // seat of a double delegation on its own application, and carries a custom
    // seat's character name as assigned_country_name.
    supabase
      .from('applications')
      .select('id, claim_token, assigned_committee_id, assigned_country_name, assigned_country_code, assigned_committee:conference_committees!assigned_committee_id (abbreviation, name, logo_url, topics)')
      .in('id', recipientIds),
  ]);

  const conference = confData as ConferenceRow | null;
  const template = templateData as TemplateRow | null;
  const renderConf: EmailRenderConference = {
    slug: conference?.slug ?? '',
    acronym: conference?.acronym ?? '',
    full_name: conference?.full_name ?? '',
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? '',
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null,
  };

  type CommitteeLite = { abbreviation: string | null; name: string | null; logo_url: string | null; topics: string[] | null };
  type ClaimRow = {
    id: string;
    claim_token: string | null;
    assigned_committee_id: string | null;
    assigned_country_name: string | null;
    assigned_country_code: string | null;
    assigned_committee: CommitteeLite | CommitteeLite[] | null;
  };
  const claimTokenByApp = new Map<string, string | null>();
  const allocByApp = new Map<string, { countryName: string; countryCode: string | null; committeeId: string | null; committee: CommitteeLite | null }>();
  for (const c of (claimData ?? []) as unknown as ClaimRow[]) {
    claimTokenByApp.set(c.id, c.claim_token);
    // PostgREST types this to-one embed as an array in the generic even though
    // it returns a single object at runtime, so normalize both shapes.
    const committee = Array.isArray(c.assigned_committee) ? c.assigned_committee[0] ?? null : c.assigned_committee;
    const countryName = (c.assigned_country_name ?? '').trim();
    if (countryName) {
      allocByApp.set(c.id, { countryName, countryCode: c.assigned_country_code, committeeId: c.assigned_committee_id, committee });
    }
  }
  // A seat's own crest or its group's crest (parliamentary committees) stands
  // in for the flag, the same way the allocation email draws it.
  const seatArt: SlotArtIndex = await loadSlotArtIndex(
    supabase,
    [...allocByApp.values()].map(a => a.committeeId).filter((id): id is string => !!id),
  ).catch(() => new Map());
  const seatLogoFor = (a: { committeeId: string | null; countryCode: string | null }): string | null => {
    if (!a.committeeId || !a.countryCode) return null;
    const art = artFromIndex(seatArt.get(slotArtKey(a.committeeId, a.countryCode)), a.countryCode);
    return art.kind === 'logo' ? art.url : null;
  };

  // Enabled is not the same as written. An enabled row with nothing in it used
  // to be used verbatim, which sent a subject with a blank page under it; it
  // now falls back to the default copy like any undrafted row.
  const useTemplate = !!template && template.enabled && hasDraftContent(template);
  const fallback = getDefaultEventEmail('import_join_invite');
  // A custom enabled template is shared verbatim across recipients (organizer's
  // own copy); otherwise each recipient gets the default, with an allocation
  // holder's leading paragraph swapped for a seat-specific one.
  const sharedBlocks: EmailBlock[] = useTemplate ? normalizeBlocks(template!.body_blocks, template!.body) : (fallback?.blocks ?? []);
  const subjectSource = useTemplate ? template!.subject : (fallback?.subject ?? '');

  const rows = recipients.flatMap(r => {
    const token = claimTokenByApp.get(r.applicationId) ?? null;
    if (!token) return []; // no claim link to send, skip this recipient entirely

    let blocks = sharedBlocks;
    const alloc = allocByApp.get(r.applicationId) ?? null;
    if (!useTemplate && alloc) {
      // Our default copy, for someone who already holds a seat: the body
      // paragraph says so, and a facts panel right under it shows the seat the
      // way the allocation email does (Committee with its emblem, Representing
      // with the flag or the seat's crest). Only the BODY paragraph is
      // rewritten; the heading stays a heading (it used to be overwritten with
      // the body text too). No allocation: the default untouched, no panel.
      blocks = sharedBlocks.flatMap((b): EmailBlock[] => {
        if (b.type !== 'paragraph' || b.variant === 'heading' || b.variant === 'small') return [b];
        return [
          { ...b, content: 'Hi {{delegate_name}},\n\n{{conference_name}} runs on Gavelling, and your place is already there under this email address.' },
          { type: 'facts', items: [
            { label: 'Committee', value: '{{committee}}', iconFrom: 'committee' },
            { label: 'Representing', value: '{{country}}', iconFrom: 'country' },
          ] },
          { type: 'paragraph', content: 'Open your invitation to confirm your place and activate your account. Everything attaches itself; you do not need to register again.' },
        ];
      });
    }

    const ctx: EmailTokenContext = {
      delegate_name: r.invitedName,
      conference_name: conference?.full_name ?? null,
      // Resolved for an organiser's own template too, so {{committee}} and
      // {{country}} in their copy name the seat instead of a warning marker.
      committee: alloc ? (alloc.committee?.abbreviation?.trim() || alloc.committee?.name || null) : null,
      country: alloc?.countryName ?? null,
    };
    const subject = emailCardSubject(resolveTokens(subjectSource, ctx), renderConf, !useTemplate);
    const body = resolveTokens(flattenBlocksToPlainText(blocks, renderConf, { importClaimToken: token }), ctx);
    if (!outboxContentOk('import_join_invite', subject, body)) return [];
    return [{
      conference_id: conferenceId,
      template_id: template && template.enabled ? template.id : null, // even with our default wording, so its attachments ride along (prompt 133)
      recipient_application_id: r.applicationId,
      recipient_email: r.invitedEmail,
      subject,
      body,
      body_html: renderEmailHtml({
        blocks, conference: renderConf, ctx, importClaimToken: token, variant: 'transactional', event: 'import_join_invite', isDefault: !useTemplate,
        media: alloc ? {
          countryCode: alloc.countryCode,
          committeeEmblem: alloc.committee?.logo_url ?? null,
          committeeName: alloc.committee?.name ?? null,
          committeeTopic: alloc.committee?.topics?.[0] ?? null,
          seatLogo: seatLogoFor(alloc),
        } : undefined,
      }),
      status: 'pending' as const,
      ...(opts?.sendAfter ? { send_after: opts.sendAfter } : {}),
    }];
  });

  if (rows.length === 0) return { queued: 0 };

  const { error } = await supabase.from('email_outbox').insert(rows);
  if (error) return { queued: 0 };

  triggerEmailDelivery(supabase);

  return { queued: rows.length };
}

// ── Organizer-directed event queue ("a question just came in") ──────────────
// Every other event in the registry is participant-facing: queueEventEmail
// resolves its recipients from applications joined to profiles. An organizer
// has no application row, so this resolves the organizing team from
// conference_organizers (which every conference owner also has a row in)
// joined to profiles, and writes outbox rows with recipient_application_id
// null against a resolved recipient_email — the same shape
// queueChairInviteEmail / queueOrganizerInviteEmail already use for
// recipients who aren't applicants. Nothing about the 27 existing events
// changes.
//
// Template rules, a deliberate superset of the two patterns already here:
//   no template row      -> built-in default sends (an organizer alert must
//                           not be silently blocked on template setup, the
//                           way an 'unconfigured' participant event is)
//   row present, off     -> skip, that's an explicit organizer choice
//   row on but undrafted -> built-in default
//   row on and drafted   -> their draft

export interface QueueRequestReceivedArgs {
  conferenceId: string;
  requestId: string;
  subject: string;
  /** The participant's opening message. Truncated in the email body. */
  body: string;
  /** Display name of the participant who asked. */
  askerName: string | null;
}

const REQUEST_BODY_PREVIEW_CHARS = 600;

interface OrganizerRecipientRow {
  user_id: string;
  profiles: { display_name: string | null; email: string | null; notify_email_reminders: boolean | null } | null;
}

/** Deep link into the conference's Communications inbox, focused on one thread. */
export function requestInboxUrl(slug: string, requestId: string): string {
  return `${getSiteUrl()}/manage/${slug}/communications?inbox=${encodeURIComponent(requestId)}`;
}

/** Points any custom-destination button in the built-in default at this
 *  specific thread. A conference's own drafted template is never rewritten. */
function withInboxLink(blocks: EmailBlock[], url: string): EmailBlock[] {
  return blocks.map(b => (b.type === 'button' && b.destination === 'custom' ? { ...b, url } : b));
}

export async function queueRequestReceivedEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  args: QueueRequestReceivedArgs
): Promise<{ queued: number }> {
  const { conferenceId, requestId, subject, body, askerName } = args;
  const eventKey = 'request_received';

  const [{ data: confData }, { data: templateData }, { data: organizerData }] = await Promise.all([
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat')
      .eq('id', conferenceId)
      .single(),
    supabase
      .from('email_templates')
      .select('id, subject, body, body_blocks, enabled')
      .eq('conference_id', conferenceId)
      .eq('event_key', eventKey)
      .maybeSingle(),
    supabase
      .from('conference_organizers')
      .select('user_id, profiles (display_name, email, notify_email_reminders)')
      .eq('conference_id', conferenceId),
  ]);

  const template = templateData as TemplateRow | null;
  if (template && !template.enabled) return { queued: 0 };

  const conference = confData as ConferenceRow | null;
  const renderConf: EmailRenderConference = {
    slug: conference?.slug ?? '',
    acronym: conference?.acronym ?? '',
    full_name: conference?.full_name ?? '',
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? '',
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null,
  };

  const useDraft = !!template && hasDraftContent(template);
  const fallback = getDefaultEventEmail(eventKey);
  const inboxUrl = requestInboxUrl(renderConf.slug, requestId);
  const blocks: EmailBlock[] = useDraft
    ? normalizeBlocks(template!.body_blocks, template!.body)
    : withInboxLink(fallback?.blocks ?? [], inboxUrl);
  const subjectSource = useDraft ? template!.subject : (fallback?.subject ?? '');
  const flatBody = flattenBlocksToPlainText(blocks, renderConf);

  const trimmed = body.trim();
  const preview = trimmed.length > REQUEST_BODY_PREVIEW_CHARS
    ? `${trimmed.slice(0, REQUEST_BODY_PREVIEW_CHARS)}…`
    : trimmed;

  const ctx: EmailTokenContext = {
    delegate_name: askerName,
    conference_name: conference?.full_name ?? null,
    request_subject: subject,
    request_body: preview,
  };

  const organizers = (organizerData ?? []) as unknown as OrganizerRecipientRow[];
  const rows = organizers
    .filter(o => recipientAllowsEvent(eventKey, o.profiles))
    .map(o => o.profiles?.email)
    .filter((e): e is string => !!e)
    .filter((e, i, all) => all.indexOf(e) === i)
    .flatMap(email => {
      const subject = emailCardSubject(resolveTokens(subjectSource, ctx), renderConf, !useDraft);
      const body = resolveTokens(flatBody, ctx);
      if (!outboxContentOk(eventKey, subject, body)) return [];
      return [{
        conference_id: conferenceId,
        template_id: template ? template.id : null, // even with our default wording, so its attachments ride along (prompt 133)
        recipient_application_id: null,
        recipient_email: email,
        subject,
        body,
        body_html: renderEmailHtml({ blocks, conference: renderConf, ctx, variant: 'transactional', event: eventKey, isDefault: !useDraft }),
        status: 'pending' as const,
      }];
    });

  if (rows.length === 0) return { queued: 0 };

  const { error } = await supabase.from('email_outbox').insert(rows);
  if (error) {
    console.error(`[queueRequestReceivedEmail] email_outbox insert failed (${rows.length} row${rows.length === 1 ? '' : 's'}):`, error.message);
    return { queued: 0 };
  }

  triggerEmailDelivery(supabase);
  return { queued: rows.length };
}

/** Client-side companion to queueRequestReceivedEmail: a participant's own
 *  session can never write email_outbox (organizer-only RLS), so their
 *  browser POSTs the request id to the existing participant queue route,
 *  which re-authorizes it and queues with the service role. */
export async function notifyOrganizersOfRequest(
  accessToken: string,
  conferenceId: string,
  requestId: string
): Promise<void> {
  try {
    const res = await fetch('/api/emails/queue-participant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ conferenceId, eventKey: 'request_received', requestId }),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null) as { error?: string } | null;
      console.error(`[notifyOrganizersOfRequest] rejected (${res.status}):`, payload?.error);
    }
  } catch (err) {
    console.error('[notifyOrganizersOfRequest] request threw:', err);
  }
}

// ── Participant-triggered event queue (browser → server route) ─────────────
// email_outbox has a single RLS policy, organizer-only writes, so a
// participant's browser session calling queueEventEmail directly inserts
// zero rows (the error is swallowed, see the "known, reported gap" NOTE
// comments at each participant call site). This instead POSTs to
// /api/emails/queue-participant, which re-authorizes the specific (event,
// applicationIds) pair against the caller's own JWT server-side and then
// queues with the service role, still through queueEventEmail's own
// three-state template rules, just without a client-side RLS bypass.

export async function queueParticipantEventEmail(
  accessToken: string,
  conferenceId: string,
  eventKey: string,
  applicationIds: string[],
): Promise<QueueEventEmailResult> {
  const eventLabel = getEventLabel(eventKey);
  try {
    const res = await fetch('/api/emails/queue-participant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ conferenceId, eventKey, applicationIds }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null) as { error?: string } | null;
      console.error(`[queueParticipantEventEmail] "${eventKey}" rejected (${res.status}):`, body?.error);
      return { outcome: 'unconfigured', drafted: false, queued: 0, eventKey, eventLabel };
    }
    return await res.json() as QueueEventEmailResult;
  } catch (err) {
    console.error(`[queueParticipantEventEmail] "${eventKey}" request threw:`, err);
    return { outcome: 'unconfigured', drafted: false, queued: 0, eventKey, eventLabel };
  }
}

/**
 * The allocation announcement, raised by a DELEGATION LEADER who has just
 * seated one of their own block members.
 *
 * Separate from queueParticipantEventEmail because it names a SEAT, not
 * recipients: the server reads the occupant out of the allocation row itself,
 * so a leader can only ever email whoever is actually sitting in a seat their
 * delegation owns. See authorizeAllocationAssigned in the route.
 *
 * Safe to fire without awaiting — every failure path returns rather than
 * throws, so a seat assignment is never blocked by the email.
 */
export async function queueLeaderAllocationEmail(
  accessToken: string,
  conferenceId: string,
  allocationId: string
): Promise<QueueEventEmailResult> {
  const eventKey = 'allocation_assigned';
  const eventLabel = getEventLabel(eventKey);
  try {
    const res = await fetch('/api/emails/queue-participant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ conferenceId, eventKey, allocationId }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null) as { error?: string } | null;
      console.error(`[queueLeaderAllocationEmail] rejected (${res.status}):`, body?.error);
      return { outcome: 'unconfigured', drafted: false, queued: 0, eventKey, eventLabel };
    }
    return await res.json() as QueueEventEmailResult;
  } catch (err) {
    console.error('[queueLeaderAllocationEmail] request threw:', err);
    return { outcome: 'unconfigured', drafted: false, queued: 0, eventKey, eventLabel };
  }
}

// ── Awards emails ───────────────────────────────────────────────────────────
// Both ride on queueEventEmail so an organiser can draft, turn off or preview
// them from the Communications page like any other event. Neither resolves a
// recipient by hand: chairs are reached through their chair application (the
// same lookup the session_chair_invite path uses), delegates through the
// application behind their allocation.

export interface AwardsEmailSummary {
  /** Outbox rows written across every call made. */
  queued: number;
  /** Committees (awards_open) or awards (award_received) that had nobody to email. */
  skipped: number;
  /** The three-state outcome of the LAST queueEventEmail call, for DraftNotice-style nudges. */
  outcome: QueueOutcome;
}

/** Notify the chairs of `committeeIds` that award nominations are open.
 *  One queueEventEmail per committee so {{committee}} names the right room.
 *  `extraCtx` is merged into every recipient's context (deadline text etc.). */
export async function queueAwardsOpenEmails(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  committeeIds: string[],
  extraCtx?: EmailTokenContext
): Promise<AwardsEmailSummary> {
  const summary: AwardsEmailSummary = { queued: 0, skipped: 0, outcome: 'no-recipients' };
  if (committeeIds.length === 0) return summary;

  const { data: committeesData } = await supabase
    .from('conference_committees')
    .select('id, name, abbreviation, chair_user_ids')
    .in('id', committeeIds);
  const committees = (committeesData ?? []) as { id: string; name: string; abbreviation: string | null; chair_user_ids: string[] | null }[];

  const allChairIds = Array.from(new Set(committees.flatMap(c => c.chair_user_ids ?? [])));
  if (allChairIds.length === 0) {
    summary.skipped = committees.length;
    return summary;
  }
  // Chairs are addressed through their chair application, exactly as
  // session_chair_invite does on the committees page.
  const { data: appsData } = await supabase
    .from('applications')
    .select('id, user_id')
    .eq('conference_id', conferenceId)
    .eq('role', 'chair')
    .in('user_id', allChairIds);
  const appByUser = new Map<string, string>();
  for (const a of (appsData ?? []) as { id: string; user_id: string | null }[]) {
    if (a.user_id) appByUser.set(a.user_id, a.id);
  }

  for (const c of committees) {
    const applicationIds = Array.from(new Set((c.chair_user_ids ?? []).map(uid => appByUser.get(uid)).filter((x): x is string => !!x)));
    if (applicationIds.length === 0) { summary.skipped += 1; continue; }
    const res = await queueEventEmail(supabase, conferenceId, 'awards_open', applicationIds, {
      committee: c.abbreviation ?? c.name,
      ...extraCtx,
    });
    summary.outcome = res.outcome;
    summary.queued += res.queued ?? 0;
  }
  return summary;
}

/** The minimum an award row needs to be emailed. Structural so callers can
 *  pass a ConferenceAwardRow (src/lib/awards.ts) without importing it here. */
export interface AwardEmailRow {
  id: string;
  conference_committee_id: string | null;
  allocation_id: string | null;
  award_label: string;
  country_name: string | null;
}

export interface AwardEmailAllocation {
  id: string;
  application_id: string | null;
}

/** Tell each recipient their award has been published. One call per award,
 *  because the award name, committee and country differ per recipient and
 *  queueEventEmail takes one context per call. Committee names are looked up
 *  once. Delegation awards (no allocation) and unclaimed seats are skipped:
 *  there is no application to write to. */
export async function queueAwardReceivedEmails(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  awards: AwardEmailRow[],
  allocations: AwardEmailAllocation[]
): Promise<AwardsEmailSummary> {
  const summary: AwardsEmailSummary = { queued: 0, skipped: 0, outcome: 'no-recipients' };
  const appByAllocation = new Map(allocations.map(a => [a.id, a.application_id]));
  const committeeIds = Array.from(new Set(awards.map(a => a.conference_committee_id).filter((x): x is string => !!x)));
  const committeeName = new Map<string, string>();
  if (committeeIds.length > 0) {
    const { data } = await supabase
      .from('conference_committees')
      .select('id, name, abbreviation')
      .in('id', committeeIds);
    for (const c of (data ?? []) as { id: string; name: string; abbreviation: string | null }[]) {
      committeeName.set(c.id, c.abbreviation ?? c.name);
    }
  }

  for (const award of awards) {
    const applicationId = award.allocation_id ? appByAllocation.get(award.allocation_id) : null;
    if (!applicationId) { summary.skipped += 1; continue; }
    const res = await queueEventEmail(supabase, conferenceId, 'award_received', [applicationId], {
      award: award.award_label,
      committee: award.conference_committee_id ? committeeName.get(award.conference_committee_id) ?? null : null,
      country: award.country_name,
    });
    summary.outcome = res.outcome;
    summary.queued += res.queued ?? 0;
  }
  return summary;
}
