// Ad-hoc ("custom") organizer email: one-off copy written by an organizer and
// sent to a specific set of applications, with no EVENT_REGISTRY key behind it.
//
// This is the SAME machinery the Communications composer sends through — an
// `email_sends` summary row, one `email_outbox` row per recipient tagged with
// that send's id, `renderEmailHtml` for the branded body, `resolveTokens` for
// the per-recipient substitutions, then `triggerEmailDelivery` to kick the
// drain. Extracted here so a second surface (the Applications bulk bar) can
// send one without growing a second sender. Anything queued through this
// function therefore shows up in Communications → History exactly like a
// composer send, which is where organizers already go to audit what went out.
//
// CONSENT: an organizer-composed one-off is a broadcast, so it is gated on the
// SAME 'marketing' notification category the composer uses, evaluated through
// the shared `recipientAllowsCategory` in `@/lib/emailEvents` — never by
// reading notify_email_conferences here. There is deliberately NO new
// EVENT_REGISTRY key: the registry is the contract for *product* emails with
// per-event templates and categories, and arbitrary organizer copy is not one
// of those. Adding a key would also have silently reclassified this as an
// 'applications' email in NOTIFICATION_CATEGORY, which is the wrong consent.

import { insertOutboxInParts, readInParts } from '@/lib/outboxBatches';
import type { getAuthedClient } from '@/lib/supabase-auth';
import { recipientAllowsCategory, type PreferenceRow } from '@/lib/emailEvents';
import { resolveTokens, type EmailTokenContext } from '@/lib/emailTokens';
import { renderEmailHtml, type EmailRenderConference, type EmailTheme } from '@/lib/emailHtml';
import { flattenBlocksToPlainText, type EmailBlock } from '@/lib/emailBlocks';
import { triggerEmailDelivery } from '@/lib/emailDelivery';
import { unresolvedFields } from '@/lib/emailUnresolved';
import { readFeeTokens } from '@/lib/feeToken';
import { loadChairDaises } from '@/lib/chairDaises';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { outboxAttachments, withDocumentsButton, type EmailAttachment } from '@/lib/emailAttachments';
import { formatConferenceDates } from '@/lib/conferenceDates';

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
}

interface RecipientRow {
  id: string;
  user_id: string | null;
  role: string;
  society_id: string | null;
  payment_status: string | null;
  societies: { name: string } | null;
  assigned_committee: { abbreviation: string | null; name: string; session_code: string | null } | null;
  assigned_country_name: string | null;
  profiles: (PreferenceRow & { display_name: string; email: string | null }) | null;
  invited_email: string | null;
  invited_name: string | null;
}

export interface QueueAdHocEmailArgs {
  conferenceId: string;
  /** auth.users id of the organizer sending, recorded on email_sends.sent_by. */
  sentBy: string;
  subject: string;
  blocks: EmailBlock[];
  applicationIds: string[];
  /** Free-form provenance stored on email_sends.recipient_filter, so History
   *  can say where a send came from rather than showing an empty audience. */
  recipientFilter?: Record<string, unknown>;
  /** Files sent with every email of this send (prompt 113). Absent or empty =
   *  exactly the send as before. The outbox trigger checks them. */
  attachments?: Pick<EmailAttachment, 'path' | 'bucket' | 'file_name' | 'size' | 'isConferenceDocument'>[];
  /** The organiser has read the "you already sent this" warning and sends anyway. */
  sendAgain?: boolean;
}

/** An earlier send of the very same message to some of the same people. */
export interface SameSend { people: number; sentAt: string }

export interface QueueAdHocEmailResult {
  /** Outbox rows actually written. */
  queued: number;
  /** Recipients dropped by the marketing opt-out gate. */
  optedOut: number;
  /** Recipients NOT sent to because a merge field would have rendered as
   *  ⚠field⚠ in their subject or body (a {{country}} for someone with no
   *  allocation). Never queued, whatever the caller asked. */
  skippedUnresolved: number;
  /** The fields that were missing for those recipients, e.g. ['committee', 'country']. */
  unresolvedFields: string[];
  emailSendId: string | null;
  error?: string;
  /** The outbox trigger refused the attachments; `error` is its sentence. */
  attachmentRefused?: boolean;
  /** Nothing was sent: warn with `sameSendSentence`, then call again with `sendAgain`. */
  sameAs?: SameSend;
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

/** The per-recipient token values. Mirrors the Communications composer's
 *  buildContext, so the preview, the pre-send check and the real send agree. */
function contextFor(app: RecipientRow, conference: ConferenceRow, feeTokens: Map<string, string>): EmailTokenContext {
  return {
    delegate_name: app.profiles?.display_name ?? app.invited_name ?? null,
    role: roleLabel(app.role),
    delegation_name: app.societies?.name ?? (app.society_id == null ? 'Independent' : null),
    committee: app.assigned_committee?.abbreviation ?? app.assigned_committee?.name ?? null,
    country: app.assigned_country_name ?? null,
    payment_status: paymentStatusLabel(app.payment_status),
    conference_name: conference.full_name.trim(),
    conference_dates: formatDateRange(conference.start_date, conference.end_date),
    // What the person still owes from their invoices, or their ticket's amount (src/lib/feeToken.ts).
    fee: feeTokens.get(app.id) ?? null,
    // From the assigned committee — lets an ad-hoc "session codes" email
    // resolve per delegate.
    session_code: app.assigned_committee?.session_code ?? null,
  };
}

/**
 * Queues one organizer-composed email to `applicationIds`. Returns how many
 * outbox rows were written and how many recipients the marketing opt-out
 * dropped; nothing is thrown, every failure comes back on `error`.
 */
/** The words of an email without its markup, so a changed colour is still the same message. */
const wordsOf = (html: string | null) => (html ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** The last time this conference sent this very message to some of these people, in the past 30 days
 *  (Peter, 28 Dec 2026: warn first). A failed read never blocks a send. */
async function findSameSend(
  supabase: ReturnType<typeof getAuthedClient>, conferenceId: string, subject: string, html: string, applicationIds: string[],
): Promise<SameSend | null> {
  const { data } = await supabase
    .from('email_sends')
    .select('id, sent_at, body_html')
    .eq('conference_id', conferenceId)
    .eq('subject', subject)
    .gte('sent_at', new Date(Date.now() - 30 * 86400e3).toISOString())
    .order('sent_at', { ascending: false })
    .limit(5);
  const words = wordsOf(html);
  for (const s of (data ?? []) as { id: string; sent_at: string; body_html: string | null }[]) {
    if (wordsOf(s.body_html) !== words) continue;
    const got = await readInParts(applicationIds, part => supabase
      .from('email_outbox')
      .select('id, recipient_application_id')
      .eq('email_send_id', s.id)
      .in('recipient_application_id', part));
    const people = new Set(((got.data ?? []) as { recipient_application_id: string }[]).map(r => r.recipient_application_id)).size;
    if (people > 0) return { people, sentAt: s.sent_at };
  }
  return null;
}

export function sameSendSentence(s: SameSend): string {
  const at = new Date(s.sentAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return `You already sent this same email to ${s.people === 1 ? 'one of these people' : `${s.people.toLocaleString()} of these people`} on ${at}. People who get the same email twice often mark it as spam.`;
}

export async function queueAdHocEmail(
  supabase: ReturnType<typeof getAuthedClient>,
  args: QueueAdHocEmailArgs
): Promise<QueueAdHocEmailResult> {
  const { conferenceId, sentBy, subject, applicationIds } = args;
  const attachments = args.attachments && args.attachments.length > 0 ? args.attachments : null;
  // A conference document attached adds one "Open on Gavelling" button to THIS
  // send's blocks (body, HTML and the History copy); the template is untouched.
  const blocks = attachments ? withDocumentsButton(args.blocks, attachments.map(a => ({ ...a }))) : args.blocks;
  const empty: QueueAdHocEmailResult = { queued: 0, optedOut: 0, skippedUnresolved: 0, unresolvedFields: [], emailSendId: null };
  if (applicationIds.length === 0) return empty;
  if (!subject.trim() || blocks.length === 0) {
    return { ...empty, error: 'A subject and a message are both required.' };
  }

  // EVERY ONE OF THESE THREE READS IS CHECKED. They used to destructure only
  // `data`, so a failed read — an expired token (getAuthedClient pins the one
  // captured in React state and never refreshes it), an RLS denial, a dropped
  // request, a PostgREST 5xx — arrived here as `null`, became an empty
  // recipient list, and was reported to the organiser as "no eligible
  // recipients". That sent them looking at their audience filter for a problem
  // that was never there, and it is why a send can fail leaving no row in
  // either email_sends or email_outbox and no trace of why.
  const [confRes, recipientsRes] = await Promise.all([
    supabase
      .from('conferences')
      .select('slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, fee_amount, fee_currency, banner_url, logo_url, contact_email, email_theme')
      .eq('id', conferenceId)
      .single(),
    readInParts(applicationIds, part => supabase
      .from('applications')
      .select(`
        id, user_id, role, society_id, payment_status,
        societies (name),
        assigned_committee:conference_committees!assigned_committee_id (abbreviation, name, session_code),
        assigned_country_name,
        profiles (display_name, email, notify_email_applications, notify_email_payments, notify_email_documents, notify_email_conferences),
        invited_email, invited_name
      `)
      .in('id', part)),
  ]);

  // A failed read is a failure, and it is not the same thing as an empty
  // answer. Say which read broke and what the database said, so the next
  // person to see this gets a cause instead of a shrug.
  const readError = confRes.error ?? recipientsRes.error;
  if (readError) {
    const which = confRes.error ? 'conference' : 'recipients';
    return { ...empty, error: friendlyError(readError, `Could not load the ${which} for this send. Refresh the page and try again.`) };
  }

  const conference = confRes.data as ConferenceRow | null;
  if (!conference) return { ...empty, error: 'Could not load this conference.' };
  const allRecipients = (recipientsRes.data ?? []) as unknown as RecipientRow[];

  // The caller picked these recipients from the same table a moment ago, so
  // "you selected N people and the database returned none of them" is a
  // failure, not an empty audience. Reporting it as an empty audience is what
  // made this indistinguishable from an opt-out.
  if (allRecipients.length === 0) {
    return { ...empty, error: 'Could not load the recipients for this send. Refresh the page and try again.' };
  }

  // Consent gate, through the shared predicate — an organizer-composed
  // broadcast is a 'marketing' email, exactly as the Communications composer
  // treats it. Manual selection never overrides an opt-out.
  const consenting = allRecipients.filter(a => recipientAllowsCategory('marketing', a.profiles));
  const optedOut = allRecipients.length - consenting.length;
  if (consenting.length === 0) return { ...empty, optedOut };

  const renderConf: EmailRenderConference = {
    slug: conference.slug,
    acronym: conference.acronym,
    full_name: conference.full_name,
    banner_url: conference.banner_url,
    logo_url: conference.logo_url,
    contact_email: conference.contact_email,
    email_theme: conference.email_theme,
    // Feeds the edition year in the masthead and the footer, and the
    // add_to_calendar button destination.
    start_date: conference.start_date,
    end_date: conference.end_date,
    dates_tbd: conference.dates_tbd,
    city: conference.city,
    country: conference.country,
  };
  const flatBody = flattenBlocksToPlainText(blocks, renderConf);

  // Merge-field guard. A recipient whose subject or body would still carry a
  // ⚠field⚠ marker after substitution is not sent to, full stop: KenyaMUN
  // (18 Sep 2026) sent "⚠country⚠ to ⚠committee⚠" to 281 people. The
  // composers show the count before sending and offer to send to the rest;
  // this is the authoritative copy of that check, so no caller can skip it.
  const missing = new Set<string>();
  // A chair's committee is the dais they sit on, not their application's.
  const chairs = consenting.filter(a => a.role === 'chair' && !a.assigned_committee);
  if (chairs.length > 0) {
    try {
      const daises = await loadChairDaises(supabase, conferenceId, chairs.map(a => a.user_id));
      for (const a of chairs) a.assigned_committee = (a.user_id ? daises.get(a.user_id)?.[0] : null) ?? null;
    } catch (e) {
      return { ...empty, optedOut, error: friendlyError(e, 'Could not load the chairs for this send. Refresh the page and try again.') };
    }
  }
  const feeTokens = await readFeeTokens(supabase, consenting.map(a => a.id));
  const withCtx = consenting.map(app => ({ app, ctx: contextFor(app, conference, feeTokens) }));
  const sendable = withCtx.filter(({ ctx }) => {
    const keys = unresolvedFields(subject, blocks, ctx);
    for (const k of keys) missing.add(k);
    return keys.length === 0;
  });
  const skippedUnresolved = withCtx.length - sendable.length;
  const unresolvedList = [...missing].sort();
  if (sendable.length === 0) {
    return { ...empty, optedOut, skippedUnresolved, unresolvedFields: unresolvedList };
  }

  // The send summary goes in first so every outbox row can carry its real id
  // — that link is what lets Communications → History expand this send into a
  // per-recipient delivery breakdown.
  const sentAtIso = new Date().toISOString();
  const sendHtml = renderEmailHtml({ blocks, conference: renderConf, ctx: {} });
  if (!args.sendAgain) {
    const same = await findSameSend(supabase, conferenceId, subject, sendHtml, sendable.map(r => r.app.id));
    if (same) return { ...empty, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, sameAs: same };
  }
  const { data: sendData, error: sendError } = await supabase
    .from('email_sends')
    .insert({
      conference_id: conferenceId,
      sent_by: sentBy,
      subject,
      body_html: sendHtml,
      recipient_filter: args.recipientFilter ?? {},
      recipient_count: sendable.length,
      scheduled_at: null,
      status: 'sent',
      sent_at: sentAtIso,
    })
    .select('id')
    .single();
  if (sendError || !sendData) {
    return { ...empty, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, error: friendlyError(sendError, 'Could not record this send.') };
  }
  const emailSendId = (sendData as { id: string }).id;

  const rows = sendable.map(({ app, ctx }) => {
    return {
      conference_id: conferenceId,
      // No template row: this copy is a one-off, not a saved template, and
      // email_outbox.template_id is nullable. Writing a throwaway
      // email_templates row per send would litter the Communications
      // template list. The drain (send-emails) never reads template_id.
      template_id: null,
      email_send_id: emailSendId,
      recipient_application_id: app.id,
      recipient_email: app.profiles?.email ?? app.invited_email ?? null,
      subject: resolveTokens(subject, ctx),
      body: resolveTokens(flatBody, ctx),
      body_html: renderEmailHtml({ blocks, conference: renderConf, ctx }),
      status: 'pending' as const,
      ...(attachments ? { attachments: outboxAttachments(attachments.map(a => ({ ...a }))) } : {}),
    };
  })
  // Never a blank email. A one-off has no default copy to fall back to, so a
  // recipient whose merge fields empty the whole message is dropped rather
  // than sent a white page; the send itself still goes to everyone else.
  .filter(r => r.subject.trim().length > 0 && r.body.trim().length > 0);

  const { saved, error: outboxError } = await insertOutboxInParts(supabase, rows);
  if (outboxError) {
    // The attachment trigger answers a plain sentence (hint 'email_attachments'),
    // shown as written, like the allowance sentence.
    if ((outboxError as { hint?: string | null }).hint === 'email_attachments') {
      return { queued: 0, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, emailSendId, attachmentRefused: true,
        error: plainOrFallback(outboxError.message, 'The attachments could not be sent. Check them and try again.') };
    }
    if (saved.length > 0) {
      triggerEmailDelivery(supabase);
      return { queued: saved.length, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, emailSendId,
        error: `Queued for ${saved.length} of ${rows.length} people, then it stopped. Write to us before sending it again, so nobody gets it twice.` };
    }
    return { queued: 0, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, emailSendId, error: friendlyError(outboxError, 'Could not queue this send. Please try again.') };
  }

  triggerEmailDelivery(supabase);
  return { queued: rows.length, optedOut, skippedUnresolved, unresolvedFields: unresolvedList, emailSendId };
}
