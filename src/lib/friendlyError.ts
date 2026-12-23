// friendlyError.ts — turns a caught error into a sentence a user can act on.
//
// Nothing caught anywhere in the app should ever put a raw Postgres,
// PostgREST, Storage, Stripe or network error string in front of a user.
// Route every one of them through friendlyError(error, fallback) instead.
// See CLAUDE.md's "Errors are written for people, never for engineers" rule.
//
// CONSTRAINT_MESSAGES is the plain-English twin of the database's CHECK
// constraint names. When a migration adds a CHECK a user can reach, add its
// sentence here in the same change — a name with no sentence here falls
// through to the generic "one of the values isn't allowed" message, which is
// safe but says nothing about which value or why.

import { reportUserError } from './reportCrash';

/** A database CHECK a user can plausibly trigger, and the sentence for it.
 *  Keep this list matched to the live schema: a name that no longer exists
 *  is harmless dead weight, but a CHECK with no entry here is a raw
 *  constraint name away from reaching a user. */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  app_payment_pending: "This application is not sent yet. It can be decided once the applicant pays.",
  application_preferences_conference_committee_id_fkey: "One of the committees you picked is no longer offered. Pick your committees again.",
  conference_chair_invites_title_check: "Pick one of the listed chair titles, or no title.",
  conference_committees_chair_titles_check: "Pick one of the listed chair titles, or no title.",
  conferences_tbd_not_public: "Add your conference dates before publishing. A conference with dates to be decided stays private.",
  conferences_no_test_public: "A conference with \"test\", \"demo\" or a similar word in its name can't be published. Give it its real name in Settings, then publish.",
  name_not_allowed: "Use your own real name. Gavelling doesn't allow famous people's names, insults or swear words.",
  // A real first and last name (database person_name_problem, src/lib/personName.ts).
  name_not_a_person: "Use your real first and last name, the way you'd sign a certificate.",
  name_required_to_apply: 'Add your real first and last name before you apply.',
  name_required_to_publish: 'Add your real first and last name before you publish your conference.',
  conference_name_not_real: 'Give your conference its real name before you publish it.',
  conference_reviews_conference_id_user_id_key: 'You already reviewed this conference.',
  crisis_demo_text_not_allowed: 'Please keep it clean. Swear words and insults are not allowed in the demo.',
  text_not_allowed: "Please keep it clean. Swear words and insults aren't allowed in conference names, descriptions or committee names.",
  spotlight_not_ready: "Spotlights are for real, published conferences. Publish your page with a logo and at least one committee, keep its wording clean, then book again.",
  conferences_external_payment_url_https: "Payment links must start with https://",
  conferences_external_payment_note_len: "The payment note can be at most 500 characters.",
  conferences_age_range_check: "Ages must be between 5 and 120, and the minimum can't be above the maximum.",
  conferences_delegation_seat_limit_check: "Choose no limit, up to the spots they paid for, or up to their expected size.",
  delegation_invites_short_code_check: "That invite code is not valid. Copy the invite link again.",
  delegation_invites_short_code_key: "That invite code is already taken. Copy the invite link again.",
  conferences_min_age_check: "The minimum age must be between 10 and 99.",
  conferences_expected_delegates_check: "Expected delegates must be at least 1.",
  conferences_theme_shape: "That colour isn't valid. Pick a colour and try again.",
  conferences_theme_draft_shape: "That colour isn't valid. Pick a colour and try again.",
  conference_partners_company_url_https: "The partner website must start with https://",
  conference_partners_one_shape: "A company partner needs a name.",
  conference_partners_check: "A conference can't partner with itself.",
  // Conference documents (scratch-conference-documents.sql, not applied yet).
  conference_documents_title_len: "Give the document a title of up to 120 characters.",
  conference_documents_kind_check: "Pick what kind of document this is.",
  conference_documents_one_source: "Add either a PDF or a link, not both.",
  conference_documents_url_https: "Links must start with https://",
  conference_documents_visible_to_roles: "Pick who can see this document from the listed roles.",
  arc_submission_message_len:"The message after submitting must be between 1 and 280 characters.",
  arc_submission_link_label_len: "The button label must be between 1 and 40 characters.",
  arc_submission_link_url_https: "The button link must start with https://",
  arc_submission_link_shape: "Add a message, a button label and a link together, or leave all three empty.",
  application_role_configs_collect_mun_experience_role_check: "MUN experience can only be collected for chairs and secretariat.",
  conference_committees_topics_check: "A committee can have at most 3 topics.",
  conference_committees_committee_type_check: "That committee type is not available yet. Pick another type.",
  session_broadcasts_source_check: "That message could not be sent. Try again.",
  session_broadcasts_author_label_check: "That press release needs an outlet name. Try again.",
  conference_committees_total_slots_check: "A committee needs at least one place.",
  email_templates_recurring_interval_floor: "Reminders can be sent every 3 to 60 days.",
  email_templates_recurring_max_sends_range: "Reminders can be sent between 1 and 10 times.",
  vouchers_amount_check: "A discount voucher needs an amount above zero.",
  // Reachable only if a referral code is created before the referral migration
  // is applied (REFERRAL_CODES_LIVE in financials/VouchersSection.tsx keeps
  // that off). Without this the organiser would read a raw Postgres string.
  vouchers_kind_check: "That voucher type is not available yet. Use a percent or a flat discount.",
  vouchers_percent_range: "A percentage voucher must be between 1 and 100.",
  vouchers_referral_zero: "A referral code takes nothing off the price, so its amount is always zero.",
  applications_aid_requested_amount_nonneg: "The amount you request can't be negative.",
  financial_aid_requests_requested_amount_check: "The amount you request can't be negative.",
  // enforce_role_config_timeline(): the application window and the fee
  // phases are one timeline (see src/lib/roleTimeline.ts for the rules).
  arc_timeline_phase_dates: "Each price needs a start date on or before its end date.",
  arc_timeline_phases_overlap: "Two prices cover the same day. Start each price the day after the previous one ends.",
  arc_timeline_phases_gap: "There is a gap between two prices. Start each price the day after the previous one ends, so every day has one price.",
  arc_timeline_open_after_first_price: "Applications would open after your first price has ended. Pick an earlier opening date, or remove that price.",
  arc_timeline_close_before_last_price: "Applications would close before your last price starts. Pick a later closing date, or remove that price.",
  arc_timeline_open_before_close: "Applications must open before they close. Move one of the two dates.",
  // guard_application_write(): a self-submitted application needs the
  // applicant's nationality and date of birth on their profile.
  applications_applicant_basics_required: "Add your nationality and date of birth to your profile before you apply. Your answers are saved.",
  // societies: where a delegation is based, and its picture.
  societies_city_len: "The city must be between 1 and 80 characters.",
  societies_country_code_format: "Pick the delegation's country from the list.",
  societies_logo_url_https: "That picture could not be used. Upload it again.",
  arc_timeline_after_conference: "Applications can't close after the conference ends. Move the closing date, or the last price's end date, to the conference's last day or earlier.",
};

/** Supabase Auth (GoTrue) errors, matched by code first and by message text
 *  second for older clients that send no code at all. */
const AUTH_MESSAGES: { codes: string[]; pattern?: RegExp; message: string }[] = [
  { codes: ['invalid_credentials'], pattern: /Invalid login credentials/, message: "That email and password don't match. Check them and try again, or reset your password." },
  { codes: ['user_already_exists', 'email_exists'], pattern: /already registered/, message: 'An account with this email already exists. Sign in instead.' },
  { codes: ['weak_password'], pattern: /Password should be/, message: 'That password is too weak. Use at least 8 characters.' },
  { codes: ['over_email_send_rate_limit', 'over_request_rate_limit'], pattern: /rate limit|security purposes/, message: 'That is a few too many in a row. Wait a minute or two and try again.' },
  { codes: ['same_password'], pattern: /should be different/, message: 'Your new password must be different from your current one.' },
  { codes: ['email_address_invalid'], pattern: /Unable to validate email address/, message: "That email address doesn't look right. Check it and try again." },
  { codes: ['otp_expired'], message: 'That code has expired. Ask for a new one and try again.' },
  { codes: ['signup_disabled'], message: 'New sign-ups are paused right now. Please try again later.' },
  { codes: ['provider_disabled'], message: "That sign-in option isn't available right now. Try email and password instead." },
  { codes: ['session_not_found', 'refresh_token_not_found'], message: 'Your session has expired. Please refresh the page and sign in again.' },
];

/** By SQLSTATE code, when the message itself gives nothing more specific to
 *  say (no named constraint, not one of our own trigger messages). */
const CODE_MESSAGES: Record<string, string> = {
  '23505': 'That already exists.',
  '23503': "This is linked to something else, so it can't be changed right now.",
  '23502': 'A required field is empty. Please fill it in and try again.',
  '23514': "One of the values isn't allowed. Please check the form and try again.",
  '22001': 'One of the fields is too long.',
  '22P02': "One of the values isn't in the right format.",
  '22007': "One of the values isn't in the right format.",
  '22008': "One of the values isn't in the right format.",
};

/** By the HINT our own triggers attach to a refusal (RAISE ... USING hint),
 *  for the refusals a person reaches in the normal course of things and
 *  deserves a better sentence than the trigger's own message. */
const HINT_MESSAGES: Record<string, string> = {
  // guard_application_write(): the role's application window.
  role_closed: "Applications for this role have closed, so this application can't be sent. Your answers are saved. Contact the organising team if you think this is a mistake.",
  basics_required: "Add your nationality and date of birth to your profile before you apply. Your answers are saved.",
  role_not_open: "Applications for this role haven't opened yet. Your answers are saved, so you can send them once applications open.",
};

/** A NOT NULL column a person can leave empty, and how to name it in "Add {label} before saving." (prompt 56). */
const REQUIRED_FIELD_LABELS: Record<string, string> = {
  country: 'the country',
  city: 'the city',
  full_name: 'the conference name',
  acronym: 'the acronym',
  start_date: 'the start date',
  end_date: 'the end date',
  name: 'a name',
  title: 'a title',
  email: 'an email address',
};

const DEFAULT_FALLBACK = 'Something went wrong. Please try again.';

/** Marks an error whose message we wrote ourselves, for a person, at the
 *  point it was thrown. friendlyError passes it through untouched rather
 *  than running it through the generic resolution below, which exists to
 *  translate a message nobody wrote for a person in the first place. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

/** The plain sentence for a named CHECK (or a trigger rule raised under a
 *  constraint name), for UI that checks the rule itself before saving. */
export function constraintMessage(name: string): string | null {
  return CONSTRAINT_MESSAGES[name] ?? null;
}

/** For a message that already came back as plain text from our OWN edge
 *  function or RPC result (not a caught error object). Usually written for
 *  a person already, but a Stripe or Postgres string can still leak through
 *  one of those. Returns the message as-is when it is a short, human-looking
 *  string, otherwise the fallback (and logs the raw message so it is not
 *  lost). */
export function plainOrFallback(message: unknown, fallback: string): string {
  if (typeof message === 'string' && message.length > 0 && message.length <= 240 && !looksTechnical(message)) {
    return message;
  }
  console.error('[plainOrFallback]', message);
  try {
    reportUserError({ shown: fallback, raw: String(message ?? ''), code: null, branch: 'plain_fallback', expected: false });
  } catch {
    /* a report must never change what the user is told */
  }
  return fallback;
}

/** Loose shape covering PostgrestError, StorageError, FunctionsHttpError and
 *  a plain Error — every property optional, read defensively. */
interface ErrorLike {
  message?: unknown;
  code?: unknown;
  details?: unknown;
  hint?: unknown;
}

function isErrorLike(value: unknown): value is ErrorLike {
  return typeof value === 'object' && value !== null;
}

/** Best-effort message extraction. Never throws: an error shaped nothing
 *  like we expect just yields an empty string, which falls through to the
 *  fallback exactly like a missing error would. */
function extractMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (isErrorLike(error) && typeof error.message === 'string') return error.message;
  try {
    return String(error ?? '');
  } catch {
    return '';
  }
}

function extractCode(error: unknown): string {
  if (isErrorLike(error) && typeof error.code === 'string') return error.code;
  return '';
}

/** True when a message is written for an engineer rather than a person —
 *  the giveaway phrases Postgres/PostgREST actually use. Our own trigger
 *  messages (RAISE EXCEPTION, code P0001) are the one place we trust the
 *  message as-is, but only once it clears this check. */
function looksTechnical(msg: string): boolean {
  return /relation "|constraint|violates|column "|function |syntax|null value|uuid|jsonb|PGRST|duplicate key/i.test(msg);
}

/** Every sentence friendlyError shows is reported to Gavelling, along with the
 *  raw error behind it and which branch produced it. Expected ones (a rule
 *  refusing someone exactly as designed) are recorded and never emailed; the
 *  rules for what is worth an email live in the alert-crash edge function, not
 *  here. Returns the sentence unchanged, always. */
function say(sentence: string, branch: string, expected: boolean, message: string, code: string): string {
  try {
    reportUserError({ shown: sentence, raw: message, code: code || null, branch, expected });
  } catch {
    /* a report must never change what the user is told */
  }
  return sentence;
}

export function friendlyError(error: unknown, fallback: string = DEFAULT_FALLBACK): string {
  console.error('[friendlyError]', error);

  // A message we wrote ourselves, for a person, at the point it was thrown.
  // Nothing generic below can improve on it.
  if (error instanceof UserFacingError) return say(error.message, 'user_facing', true, error.message, '');

  const message = extractMessage(error);
  const code = extractCode(error);

  // a. Named constraint, wherever it shows up in the message.
  const constraintMatch = message.match(/constraint "([^"]+)"/);
  if (constraintMatch) {
    const known = CONSTRAINT_MESSAGES[constraintMatch[1]];
    if (known) return say(known, 'constraint', false, message, code);
  }
  // a1. A trigger that raises the rule's name as its whole message (app_payment_pending).
  const bareRule = CONSTRAINT_MESSAGES[message.trim()];
  if (bareRule) return say(bareRule, 'constraint', false, message, code);

  // a2. Supabase Auth (GoTrue) errors: code first, then message text for
  // older clients that send no code at all.
  for (const entry of AUTH_MESSAGES) {
    if (code && entry.codes.includes(code)) return say(entry.message, 'auth', true, message, code);
    if (entry.pattern && entry.pattern.test(message)) return say(entry.message, 'auth', true, message, code);
  }

  // b. Network.
  if (/Failed to fetch|NetworkError|Load failed|Failed to send a request to the Edge Function/.test(message)) {
    return say("We couldn't reach Gavelling. Check your connection and try again.", 'network', true, message, code);
  }

  // b1. Timeouts (prompt 56): the database or the gateway gave up waiting.
  if (code === '57014' || /statement timeout|upstream request timeout|Gateway Time-?out/i.test(message)) {
    return say('Gavelling is busy right now and this took too long. Wait a moment and try again.', 'timeout', true, message, code);
  }

  // b2. Storage's two refusals (prompt 21): a type the bucket does not allow,
  // and a file over the bucket's size limit. Say which type, and what to use.
  const mimeMatch = message.match(/mime type ([\w.+/-]+) is not supported/i);
  if (mimeMatch) {
    const mime = mimeMatch[1].toLowerCase();
    const sub = (mime.split('/')[1] ?? mime).replace(/^x-/, '').split('+')[0];
    const tail = mime.startsWith('image/') ? ' Use a JPG, PNG, WebP or GIF.' : '';
    return say(`This file type (${sub.toUpperCase()}) can't be uploaded here.${tail}`, 'storage', true, message, code);
  }
  if (/exceeded the maximum allowed size|Payload too large/i.test(message)) {
    return say('This file is too big to upload here. Try a smaller one.', 'storage', true, message, code);
  }

  // c. Session. An expired token is refreshed and the call retried once by
  // getAuthedClient's fetch (src/lib/supabase-auth.ts) before anything gets
  // here, and that path opens the sign-in pop-up and reports it itself; this is
  // only reached when the person really is signed out, so it is not reported
  // again as a fault.
  if (code === 'PGRST301' || code === 'PGRST303' || /JWT/.test(message)) {
    return say('Your session has expired. Please sign in again.', 'session', true, message, code);
  }

  // d. Permission.
  if (code === '42501' || /row-level security/.test(message)) {
    return say("You don't have permission to do that. If you think you should, ask the conference owner.", 'permission', false, message, code);
  }

  // d2. Our own payment-gate triggers raise a plain sentence under SQLSTATE
  // 23514 (check_violation) with no named constraint — e.g. "Applications
  // cannot open yet. Choose how you get paid first..." Trust it once it
  // clears looksTechnical. A genuine CHECK violation always says "violates
  // check constraint", which looksTechnical already catches, so those still
  // fall through to the generic sentence below.
  if (code === '23514' && !constraintMatch && !looksTechnical(message)) {
    return say(message, 'trigger_check', true, message, code);
  }

  // e1. One accepted role per person (16 Nov 2026): the accept refusal's own
  // message names the person and the role they hold, already a sentence.
  if (isErrorLike(error) && error.hint === 'holds_role' && message && !looksTechnical(message)) {
    return say(message, 'trigger_hint', true, message, code);
  }

  // e1b. Not found, or no longer visible to this person (prompt 56): a single-row read that came back empty.
  if (code === 'PGRST116') {
    return say("We couldn't find this. It may have been removed, or you may no longer have access to it.", 'not_found', true, message, code);
  }

  // e1c. A link whose id is not a whole uuid, usually cut off when it was copied (prompt 56). Wins over the generic 22P02 sentence.
  if (code === '22P02' && /type uuid/i.test(message)) {
    return say("This link isn't valid. It may have been cut off when it was copied. Ask for the link again.", 'bad_link', true, message, code);
  }

  // e1d. A required field, named (prompt 56). An unknown column falls through to the generic 23502 sentence below.
  if (code === '23502') {
    const column = message.match(/null value in column "([^"]+)"/)?.[1];
    const label = column ? REQUIRED_FIELD_LABELS[column] : undefined;
    if (label) return say(`Add ${label} before saving.`, 'required_field', true, message, code);
  }

  // e. By SQLSTATE.
  if (code && CODE_MESSAGES[code]) return say(CODE_MESSAGES[code], 'sqlstate', false, message, code);

  // e2. Our own trigger refusals, by hint.
  const hint = isErrorLike(error) && typeof error.hint === 'string' ? error.hint : '';
  if (hint && HINT_MESSAGES[hint]) return say(HINT_MESSAGES[hint], 'trigger_hint', true, message, code);

  // f. Our own trigger messages: written for people already, but only trust
  // them once they clear looksTechnical — a RAISE EXCEPTION can still quote
  // a relation or column name back at the user.
  if (code === 'P0001' && message && !looksTechnical(message)) {
    return say(message, 'trigger_message', true, message, code);
  }

  // g. Nothing safe to say more specifically.
  return say(fallback, 'fallback', false, message, code);
}
