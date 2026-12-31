'use client';

import { Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { PillToggle } from '@/app/account/accountUi';
import { saveAllocationEmailAuto, allocationAutoSavedMessage } from '@/app/manage/[slug]/allocations/allocationEmails';
import { AlertTriangle, FileText, Info } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { readAllRows } from '@/lib/publicConferences';
import { readFeeTokens } from '@/lib/feeToken';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { useAuth } from '@/components/AuthProvider';
import { ConfirmModal, useConfirmModal } from '@/components/ConfirmModal';
import {
  EMAIL_TOKEN_KEYS, EMAIL_TOKEN_LABELS, DOCUMENT_TOKEN_SAMPLES,
  type EmailTokenContext, type EmailTokenKey,
} from '@/lib/emailTokens';
import { ALWAYS_ON_EMAILS } from './alwaysOnEmails';
import { EVENT_REGISTRY, joinFieldLabels, queueEventEmail, getEventLabel, notifyIfNeeded, turnOnDefaultEmail, turnOffDefaultEmail, eventOnWhenMissing, newTemplateStartsEnabled, hasDraftContent, CHAIR_ACCEPTED_KEY, type EventDef, type EventKey } from '@/lib/emailEvents';
import { NEU, Emoji3D } from '@/components/neu';
import {
  SOFT, GREEN_INK, RED,
  CARD_BORDER, 
} from '../live/tokens';
import { useDraftNotices, DraftNoticeList } from '@/components/DraftNotice';
import { notifyErr, notifyOk, clearErr } from '@/lib/appNotify';
import { type EmailBlock, normalizeBlocks, flattenBlocksToPlainText, blocksHaveContent } from '@/lib/emailBlocks';
import { renderEmailHtml, resolveEmailTheme, type EmailTheme } from '@/lib/emailHtml';
import { triggerEmailDelivery } from '@/lib/emailDelivery';
import { queueAdHocEmail, sameSendSentence, type SameSend } from '@/lib/adHocEmail';
import EmailAttachments, { AttachmentChipsReadOnly, useEmailAttachmentsSupport } from './EmailAttachments';
import { attachmentsProblem, fromTemplateAttachments, templateAttachments, withDocumentsButton, type EmailAttachment } from '@/lib/emailAttachments';
import { readEmailAllowance, emailsShort, emailsShortSentence, emailsUsedLine, isEmailAllowanceMessage, type EmailAllowance } from '@/lib/emailAllowance';
import GetMoreEmails from '../store/GetMoreEmails';
import { summarizeUnresolved, unresolvedFieldLabel } from '@/lib/emailUnresolved';
import EmailComposer, { type PreviewCandidate } from '@/components/EmailComposer';
import RecipientRoster from '@/components/email/RecipientRoster';
import AudienceReach, {
  SendButton, describeAudience,
  type AudienceSection, type AudienceSectionDef, type DotState, type ReachGroup,
} from '@/components/email/AudienceReach';
import { formatFee } from '@/lib/utils';
import { activePhaseFee, type FeePhase } from '@/lib/finance';
import { emailAudience, emailReaders, getDefaultEventEmail } from '@/lib/defaultEmails';
import DefaultEmailPreviewModal from '@/components/DefaultEmailPreviewModal';
import EmailIssuesNotice from '@/components/conferences/EmailIssuesNotice';
import { markEmailsExplored } from '@/lib/emailsExplored';
import { useOrganiserVisit } from '@/lib/organiserVisits';
import GuidedWalkthrough, {
  TourGold, TourGreen, OTTER_INTRO, OTTER_OUTRO, type WalkthroughStep,
} from '@/components/GuidedWalkthrough';
import ProfileLink from '@/components/ProfileLink';
import PersonFace from '@/components/PersonFace';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import { friendlyError, plainOrFallback, UserFacingError } from '@/lib/friendlyError';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { waitingSince } from './waitingOnReply';
import MessagesHeader, { type MessagesTab } from './MessagesHeader';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import SentSplit, { type SentDetail, type SentItem } from './SentSplit';
import InboxSplit, { type SplitThread, type SplitDetail } from './InboxSplit';
import AutomaticEmailsList, { type AutoGroup, type AutoRow } from './AutomaticEmailsList';
import { JOURNEY, EVENT_JOURNEY, EVENT_COPY, REMINDER_OF, automaticEventListed } from './automaticEmails';
import { eventEmailSource, eventEmailHtml } from '@/lib/eventEmailPreview';
import { OnOffSwitch } from './commsKit';

/** The screens of the page. Since 10 Oct 2026 ("Your messages", the owner's
 *  "Inbox first" mockup) 'home' and 'inbox' are the same screen, the
 *  Questions tab; 'sent' and 'automatic' are the other two tabs. Paid
 *  announcements ("Marketing") moved to the Store's Email Packs (prompt 44). */
type CommsView = 'home' | 'inbox' | 'sent' | 'automatic';

/** The Communications tour is switched off (owner, 9 Oct 2026: "the tutorial
 *  is random so remove it for now"). Its steps and GuidedWalkthrough stay on
 *  disk; flip this to bring it back. */
const COMMS_TOUR_LIVE = false;

/** THE GOLD THAT CAN CARRY TEXT — and this page's replacement for `AMBER_INK`.
 *
 *  `AMBER_INK` (#7E5128, from ../live/tokens) is contrast-correct but it is a
 *  burnt ORANGE, and the owner does not want orange anywhere on this surface.
 *  #6B5A15 is `NEU.deepGold` (#B6871F) walked down the same ramp until it
 *  matches AMBER_INK's contrast exactly, so nothing regresses:
 *
 *    surface                                  AMBER_INK   GOLD_INK
 *    card #F0EBDD ............................. 5.70:1     5.69:1
 *    gold chip rgba(182,135,31,0.12) → #E9DFC6  5.12:1     5.11:1
 *    gold rail rgba(238,217,138,0.35) → #EFE5C0 5.38:1     5.37:1
 *    page well #EDE7D8 ........................ 5.50:1     5.49:1
 *
 *  Hue moves ~40° (orange-yellow) → ~48° (yellow-gold); every AA pass on this
 *  page is preserved to the second decimal. `NEU.deepGold` itself stays
 *  rail-, dot- and border-only at 2.72:1, exactly as ../live/tokens says.
 *
 *  Defined locally, NOT in ../live/tokens: that file is the live-status
 *  surface's palette and another workstream reads it. */
const GOLD_INK = '#6B5A15';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Full restorable audience selection, persisted to email_templates.audience.
 *  `committeeIds` is additive (optional): audiences saved before the committee
 *  filter existed simply have no key and restore exactly as before. */
interface SavedAudience {
  roles: string[];
  paymentStatuses: string[];
  delegationIds: string[];
  includeIndependents: boolean;
  attendance: string[];
  applicationStatuses: string[];
  aidStatuses?: string[];
  committeeIds?: string[];
  manualIds: string[];
  excludedIds: string[];
}

interface EmailTemplate {
  id: string;
  conference_id: string;
  event_key: string | null;
  name: string;
  subject: string;
  body: string;
  body_blocks: unknown;
  enabled: boolean;
  delivery: 'immediate' | 'manual';
  updated_at: string;
  audience: SavedAudience | null;
  recurring_enabled: boolean;
  recurring_interval_days: number | null;
  recurring_max_sends: number | null;
  /** Automatic emails only (prompt 133): files sent with every email from this template. */
  attachments?: unknown;
}

interface AppRow {
  id: string;
  user_id: string | null;
  role: string;
  status: string;
  payment_status: string | null;
  attending: boolean;
  society_id: string | null;
  societies: { name: string } | null;
  assigned_committee_id: string | null;
  assigned_committee: { abbreviation: string | null; name: string; session_code: string | null } | null;
  assigned_country_name: string | null;
  profiles: { display_name: string; email: string | null; notify_email_conferences: boolean | null; avatar_url: string | null } | null;
  invited_email: string | null;
  invited_name: string | null;
  aid_status: string | null;
}

interface Committee {
  id: string;
  name: string;
  abbreviation: string | null;
  study_guides_publish_at: string | null;
  study_guides_notified_at: string | null;
  session_code: string | null;
  chair_user_ids: string[] | null;
}

interface Society {
  id: string;
  name: string;
}

interface RoleFeeConfig {
  role: string;
  fee_amount: number | null;
  fee_currency: string | null;
  fee_phases: FeePhase[] | null;
}

interface EmailSend {
  id: string;
  subject: string;
  recipient_filter: Record<string, unknown> | null;
  recipient_count: number;
  scheduled_at: string | null;
  sent_at: string | null;
  status: 'draft' | 'scheduled' | 'sent' | 'failed';
  created_at: string;
}

interface OutboxDetailRow {
  id: string;
  recipient_email: string | null;
  status: string;
  error: string | null;
  sent_at: string | null;
  recipient_application_id: string | null;
  /** Our default copy went instead of the organiser's: their copy used these
   *  fields, which this person did not have yet (owner, 6 Nov 2026). */
  fallback_fields?: string[] | null;
}

/** One line of `sent_email_summary`: a template (or a subject with none), a day
 *  and a send, already counted by the database. Reading the rows themselves
 *  stopped at 1,000, so the biggest conferences saw wrong numbers. */
interface OutboxSummaryRow {
  template_id: string | null;
  email_send_id: string | null;
  day: string;
  subject: string | null;
  latest_at: string;
  count: number;
  delivered: number;
  failed: number;
  pending: number;
  held: number;
  fallback: number;
  fallback_fields: string[] | null;
}

/** Automatic outbox rows grouped by event + day — one feed entry per burst. */
interface AutoSendGroup {
  key: string;
  eventKey: string | null;
  label: string;
  day: string;
  latestAt: string;
  count: number;
  delivered: number;
  failed: number;
  pending: number;
  held: number;
  /** Rows that went out as our default copy (fallback_fields), and their fields. */
  fallback: number;
  fallbackFields: string[];
  /** What to ask the database for when its people are opened. */
  sources: { templateId: string | null; subject: string | null }[];
}


/** Provider errors are written for engineers. Organizers need to know which
 *  address is wrong, that they can fix it themselves, and where. `fixable`
 *  marks the cases an organizer can actually resolve in the import editor. */
function friendlyDeliveryError(raw: string, recipient: string | null): { text: string; fixable: boolean } {
  const address = recipient ? `"${recipient}"` : 'this address';
  if (/Invalid recipient address/i.test(raw) || /validation_error|Invalid `to` field/i.test(raw)) {
    return { text: `${address} is not a valid email address, so nothing could be delivered to it. You can correct it yourself in the import editor, and their pending emails will send automatically.`, fixable: true };
  }
  if (/No recipient email/i.test(raw)) {
    return { text: 'No email address on record for this person. Add one in the import editor to reach them.', fixable: true };
  }
  if (/statusCode":429|rate limit/i.test(raw)) {
    return { text: 'Sending was rate limited. This will retry automatically, no action needed.', fixable: false };
  }
  if (/No id returned/i.test(raw)) {
    return { text: 'The email provider did not confirm this one. Resend it.', fixable: false };
  }
  return { text: raw, fixable: false };
}

// ── Inbox (Q&R threads) ──────────────────────────────────────────────────────

interface SwapMetadata {
  society_id?: string;
  app_a?: string;
  app_b?: string;
  member_a?: string;
  member_b?: string;
  /** Old swaps: one word per side. A seat change (delegation_request_move) carries a string. */
  before?: { a?: string; b?: string } | string;
  after?: { a?: string; b?: string } | string;
  /** Request Reshuffling (5 Nov 2026): a seat change of one person, decided by respond_delegation_move_request. */
  action?: 'place' | 'unplace';
  member?: string;
}

/** A seat-change request (it has metadata.action); old swap requests do not. */
function isMoveRequest(m: SwapMetadata | null | undefined): boolean {
  return !!m && typeof m.action === 'string';
}

/** One side of an old swap's before / after. */
function swapSide(v: SwapMetadata['before'], side: 'a' | 'b'): string | undefined {
  return v && typeof v === 'object' ? v[side] : undefined;
}

interface InboxRequest {
  id: string;
  user_id: string;
  application_id: string | null;
  subject: string;
  status: string;
  kind: string;
  metadata: SwapMetadata;
  seen_by_organizer: boolean;
  organizer_seen_at: string | null;
  created_at: string;
  last_message_at: string;
}

interface InboxMessage {
  id: string;
  request_id: string;
  /** NULL for a /contact form message: the typed address is not an identity. */
  sender_user_id: string | null;
  is_organizer: boolean;
  body: string;
  created_at: string;
}

interface InboxProfile {
  display_name: string;
  avatar_url: string | null;
}


const INDEPENDENT_KEY = '__independent__';

// ── Audience filter option sets ──────────────────────────────────────────────

const ROLE_OPTIONS = [
  { value: 'delegate', label: 'Delegates' },
  { value: 'chair', label: 'Chairs' },
  { value: 'head-delegate', label: 'Head Delegates' },
  { value: 'faculty-advisor', label: 'Faculty Advisors' },
  { value: 'observer', label: 'Observers' },
];

const PAYMENT_OPTIONS = [
  { value: 'paid', label: 'Paid' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'waived', label: 'Waived' },
];

const ATTENDANCE_OPTIONS = [
  { value: 'attending', label: 'Attending' },
  { value: 'not_attending', label: 'Not attending' },
];

const APP_STATUS_OPTIONS = [
  { value: 'accepted', label: 'Accepted' },
  { value: 'assigned', label: 'Allocated' },
  { value: 'submitted', label: 'Submitted' },
];

const AID_OPTIONS = [
  { value: 'pending', label: 'Aid requested' },
];

// ── Audience matcher (pure) ──────────────────────────────────────────────────
// Extracted from the old inline matchesAudienceFilters closure so per-chip
// live counts can evaluate hypothetical selections against the same predicate
// the real audience uses — one matcher, zero drift.

interface AudienceFilterSets {
  roles: Set<string>;
  payment: Set<string>;
  delegations: Set<string>;
  committees: Set<string>;
  attendance: Set<string>;
  status: Set<string>;
  aid: Set<string>;
}

function appMatchesAudience(a: AppRow, f: AudienceFilterSets): boolean {
  if (f.roles.size > 0 && !f.roles.has(a.role)) return false;
  if (f.payment.size > 0) {
    const ok = [...f.payment].some(p => {
      if (p === 'paid') return a.payment_status === 'paid' || a.payment_status === 'waived';
      if (p === 'unpaid') return a.payment_status === 'unpaid';
      if (p === 'waived') return a.payment_status === 'waived';
      return false;
    });
    if (!ok) return false;
  }
  if (f.delegations.size > 0) {
    const wantsIndependent = f.delegations.has(INDEPENDENT_KEY);
    const societyIds = [...f.delegations].filter(id => id !== INDEPENDENT_KEY);
    const ok = (wantsIndependent && a.society_id == null) || (a.society_id != null && societyIds.includes(a.society_id));
    if (!ok) return false;
  }
  if (f.committees.size > 0 && !(a.assigned_committee_id != null && f.committees.has(a.assigned_committee_id))) return false;
  if (f.attendance.size > 0) {
    const ok = [...f.attendance].some(v => (v === 'attending' ? a.attending !== false : a.attending === false));
    if (!ok) return false;
  }
  if (f.status.size > 0 && !f.status.has(a.status)) return false;
  if (f.aid.size > 0 && !f.aid.has(a.aid_status ?? '')) return false;
  return true;
}

// ── Ad-hoc seed templates (the gallery) ──────────────────────────────────────
// Static seeds for the emails organisers currently write in other tools.
// Deliberately NOT EVENT_REGISTRY keys: these are one-off broadcasts through
// the ad-hoc pipeline (marketing consent, explicit audience), not automatic
// product emails. The two session-code seeds borrow the polished
// session_join_invite / session_chair_invite default copy that production
// shows almost nobody finds in the Automatic registry.

interface SeedContent {
  name: string;
  subject: string;
  blocks: EmailBlock[];
  /** Filter preset the seed suggests — chips light up, the organiser adjusts. */
  audience?: Partial<SavedAudience>;
}

interface AdHocSeed {
  id: string;
  /** The emoji IS the affordance here, and this is the one place on the page
   *  that earns one. The picker's whole job is "find my template in under a
   *  second", and four monochrome forest lucide glyphs at 17px all read as
   *  "an icon" — colour and shape are what make a chooser scannable. Every
   *  other surface on this page stays on lucide. */
  emoji: string;
  title: string;
  blurb: string;
  /** Tokens the seeded copy uses — surfaced on the card so the organiser
   *  knows what gets personalised before opening the editor. */
  tokens: EmailTokenKey[];
  /** Exactly one. The per-card "Gavelling template vs write your own" fork is
   *  gone: the picker now has ONE custom button of its own, so asking the
   *  question again on two of the four cards was the same choice twice. */
  content: SeedContent;
  /** Who `content.audience` resolves to, in words, for the card's reach line.
   *  A seed with no `audience` presets nothing, and no filters means everyone
   *  (no filters means everyone), which is what the builder opens with, so
   *  unpreset seed is a real number and not a guess. */
  audienceLabel: string;
}

const EMPTY_SAVED_AUDIENCE: SavedAudience = {
  roles: [], paymentStatuses: [], delegationIds: [], includeIndependents: false,
  attendance: [], applicationStatuses: [], aidStatuses: [], committeeIds: [],
  manualIds: [], excludedIds: [],
};

const SESSION_JOIN_DEFAULT = getDefaultEventEmail('session_join_invite');
const SESSION_CHAIR_DEFAULT = getDefaultEventEmail('session_chair_invite');

const AD_HOC_SEEDS: AdHocSeed[] = [
  {
    id: 'session-codes-delegates',
    audienceLabel: 'Delegates',
    emoji: 'Key',
    title: 'Session codes for delegates',
    blurb: 'Every allocated delegate gets the join code for their committee room.',
    tokens: ['delegate_name', 'committee', 'session_code'],
    content: {
      name: 'Session codes for delegates',
      subject: SESSION_JOIN_DEFAULT?.subject ?? 'Join your live committee: {{conference_name}}',
      blocks: SESSION_JOIN_DEFAULT?.blocks ?? [],
      audience: { roles: ['delegate'] },
    },
  },
  {
    id: 'session-codes-chairs',
    audienceLabel: 'Chairs',
    emoji: 'Chair',
    title: 'Session codes for chairs',
    blurb: 'Chairs get their session details and where to find their chair password.',
    tokens: ['delegate_name', 'committee', 'conference_name'],
    content: {
      name: 'Session codes for chairs',
      subject: SESSION_CHAIR_DEFAULT?.subject ?? 'Your session details: {{conference_name}}',
      blocks: SESSION_CHAIR_DEFAULT?.blocks ?? [],
      audience: { roles: ['chair'] },
    },
  },
  {
    id: 'payment-reminder',
    audienceLabel: 'Anyone still unpaid',
    emoji: 'Credit card',
    title: 'Payment reminder',
    blurb: 'A nudge to everyone whose fee is still outstanding.',
    tokens: ['delegate_name', 'role', 'fee'],
    content: {
      name: 'Payment reminder',
      subject: 'Reminder: your {{conference_name}} fee is still unpaid',
      blocks: [
        { type: 'paragraph', content: "Hi {{delegate_name}},\n\nA quick reminder that your {{role}} registration fee of {{fee}} for {{conference_name}} is still outstanding. You can settle it any time from your account, and if you've paid or arranged a waiver in the last day or two, please ignore this." },
        { type: 'button', label: 'View my conference', destination: 'documents' },
        { type: 'paragraph', variant: 'small', content: 'Questions about payment? Reply to this email and the organizing team will help.' },
      ],
      audience: { paymentStatuses: ['unpaid'] },
    },
  },
  {
    id: 'welcome-pack',
    audienceLabel: 'Everyone',
    emoji: 'Package',
    title: 'Welcome / logistics pack',
    blurb: 'Arrival, venue and schedule details in one email before the conference.',
    tokens: ['delegate_name', 'conference_name', 'conference_dates'],
    content: {
      name: 'Welcome pack',
      subject: 'Welcome to {{conference_name}}: everything you need to know',
      blocks: [
        { type: 'paragraph', variant: 'heading', content: 'Welcome to {{conference_name}}' },
        { type: 'paragraph', content: 'Hi {{delegate_name}},\n\n{{conference_name}} runs {{conference_dates}}, and everything you need before you arrive is below.' },
        { type: 'paragraph', variant: 'heading', content: 'Getting there' },
        { type: 'paragraph', content: 'Add your venue address, doors-open time and transport tips here.' },
        { type: 'paragraph', variant: 'heading', content: 'What to bring' },
        { type: 'paragraph', content: 'Add your dress code, printed materials and anything else to pack here.' },
        { type: 'button', label: 'View my conference', destination: 'documents' },
        { type: 'paragraph', variant: 'small', content: "If anything changes we'll email again. This is the one to keep." },
      ],
    },
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

const OUTFIT = "var(--font-brand), sans-serif";
const BORDER = '#DDD4C0';

/** The landing's card surface — the live-status system verbatim (./../live/tokens):
 *  ivory surface, measured hairline, lifted forest shadow. The builder now
 *  uses it too (the old CARD_STYLE surface went with the sidebar). */
const PANEL: React.CSSProperties = {
  // Redesign (9 Oct 2026): white card with the soft forest shadow, the same
  // surface as commsKit's CARD, so every row on the page is one material.
  backgroundColor: '#FFFFFF',
  boxShadow: '0 0 0 1px rgba(27,56,40,0.07), 0 2px 4px rgba(27,56,40,0.05), 0 10px 26px -10px rgba(27,56,40,0.22)',
};


/** Same three-state rule queueEventEmail applies: a stub row created by TURN ON
 *  (enabled, empty content) still sends the DEFAULT copy. It delegates to the
 *  send path's own `hasDraftContent` rather than repeating the test, because a
 *  second copy of the rule is how this pill came to disagree with what was
 *  actually sent: blocks whose content is all empty read as a draft here and
 *  sent as a draft there, which is a subject with a blank page under it. */
const templateHasContent = hasDraftContent;

/** Whether an automatic email goes out while the conference has no saved row for it.
 *  'New question' (request_received) and the unfinished-application reminder
 *  (draft_reminder) are sent by their own functions, outside the shared list, so they are named here: the switch has to show what really happens. */
const sendsWithoutRowAlone = (key: string) => key === 'request_received' || key === 'draft_reminder' || eventOnWhenMissing(key);

const TEMPLATE_PAIR_ERROR = "Add both a subject and a message, or clear both to use Gavelling's default.";


// ── Automatic-emails registry: grouped by the participant's journey in
// ./automaticEmails.ts (exhaustive over EventKey, the same compile-time
// contract the old lifecycle stages had). ──────────────────────────────────

/** 24h snooze for dismissable rail cards, per conference, client-local. */
function railDismissKey(conferenceId: string) {
  return `gv-comms-rail-dismissed-${conferenceId}`;
}

/**
 * "Has this browser been walked through the emails system?" — one flag for the
 * whole account, not per conference: the tour explains the product, and an
 * organiser running their third conference does not need it a third time.
 * Written when the tour is FINISHED OR SKIPPED (see `closeTour`), never when it
 * merely opens, so a mis-click does not burn the one auto-start.
 */
const COMMS_TOUR_SEEN_KEY = 'gv-comms-tour-seen-v1';

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Recipient delivery timestamp: bare time when sent today, time + date otherwise. */
function formatSentAt(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const isToday = d.toDateString() === new Date().toDateString();
  return isToday ? time : `${time}, ${formatDate(iso)}`;
}

function formatDateRange(start: string, end: string): string {
  return formatConferenceDates(start, end, { fallback: '' });
}

function roleLabel(role: string) {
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

/** Summarizes recipient_filter for a History row. Handles both the old single-select shape and the new combinable-filters shape. */
function formatFilter(filter: Record<string, unknown> | null, societies: Society[], committees: Committee[]): string {
  if (!filter) return 'All participants';

  // Legacy single-select shape (audience: 'all' | 'role' | 'committee' | 'status' | 'unpaid' | 'unallocated' | 'not_attending' | 'delegation').
  if (typeof filter.audience === 'string') {
    const audience = filter.audience as string;
    if (audience === 'all') return 'All participants';
    if (audience === 'role' && filter.role) {
      const labels: Record<string, string> = {
        delegate: 'Delegates', chair: 'Chairs', 'head-delegate': 'Head Delegates',
        'faculty-advisor': 'Faculty Advisors', observer: 'Observers',
      };
      return labels[filter.role as string] ?? String(filter.role);
    }
    if (audience === 'committee' && filter.committee_id) {
      const c = committees.find(cm => cm.id === filter.committee_id);
      return c ? c.name : 'Committee';
    }
    if (audience === 'status' && filter.status) {
      const labels: Record<string, string> = { submitted: 'Submitted', accepted: 'Accepted', assigned: 'Allocated', paid: 'Paid', unpaid: 'Unpaid' };
      return `${labels[filter.status as string] ?? filter.status} applicants`;
    }
    if (audience === 'unpaid') return 'Unpaid';
    if (audience === 'unallocated') return 'Unallocated';
    if (audience === 'not_attending') return 'Not attending';
    if (audience === 'delegation' && filter.society_id) {
      const s = societies.find(so => so.id === filter.society_id);
      return s ? s.name : 'Delegation';
    }
    return 'All participants';
  }

  // New combinable-filters shape.
  const parts: string[] = [];
  const roles = (filter.roles as string[] | undefined) ?? [];
  if (roles.length) parts.push(roles.map(r => ROLE_OPTIONS.find(o => o.value === r)?.label ?? r).join('/'));
  const pay = (filter.paymentStatuses as string[] | undefined) ?? [];
  if (pay.length) parts.push(pay.map(p => PAYMENT_OPTIONS.find(o => o.value === p)?.label ?? p).join('/'));
  const delegationIds = (filter.delegationIds as string[] | undefined) ?? [];
  const includeIndependents = !!filter.includeIndependents;
  if (delegationIds.length || includeIndependents) {
    const names = delegationIds.map(id => societies.find(s => s.id === id)?.name ?? 'Delegation');
    if (includeIndependents) names.push('Independents');
    parts.push(names.join(', '));
  }
  const attendance = (filter.attendance as string[] | undefined) ?? [];
  if (attendance.length) parts.push(attendance.map(a => (a === 'attending' ? 'Attending' : 'Not attending')).join('/'));
  const appStatus = (filter.applicationStatuses as string[] | undefined) ?? [];
  if (appStatus.length) parts.push(appStatus.map(s => APP_STATUS_OPTIONS.find(o => o.value === s)?.label ?? s).join('/'));
  const aidStatuses = (filter.aidStatuses as string[] | undefined) ?? [];
  if (aidStatuses.length) parts.push(aidStatuses.map(s => AID_OPTIONS.find(o => o.value === s)?.label ?? s).join('/'));
  const committeeIds = (filter.committeeIds as string[] | undefined) ?? [];
  if (committeeIds.length) {
    parts.push(committeeIds.map(id => {
      const c = committees.find(cm => cm.id === id);
      return c ? (c.abbreviation ?? c.name) : 'Committee';
    }).join('/'));
  }

  let base = parts.length ? parts.join(' · ') : 'All participants';
  const manualCount = Number(filter.manualCount ?? 0);
  const excludedCount = Number(filter.excludedCount ?? 0);
  if (manualCount) base += ` +${manualCount} manual`;
  if (excludedCount) base += ` −${excludedCount} excluded`;
  return base;
}

function looksLikeHtmlDoc(s: string | null): boolean {
  return !!s && /<!doctype html|<html[\s>]/i.test(s);
}

function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value); else next.add(value);
  return next;
}

/** What the outbox says about one person, in the organiser's words. */
const OUTBOX_WORDS: Record<string, { text: string; ink: string }> = {
  sent: { text: 'Delivered', ink: GREEN_INK },
  failed: { text: 'Failed', ink: RED },
  pending: { text: 'Sending', ink: GOLD_INK },
  sending: { text: 'Sending', ink: GOLD_INK },
  held: { text: 'Paused', ink: GOLD_INK },
};

const peopleCount = (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'person' : 'people'}`;

/** "21 Dec", with the year only when it is not this one. */
function shortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}

// ── New-email picker ─────────────────────────────────────────────────────────
//
// This was a full-page gallery on its own view: six cards, two of which asked a
// second question inline ("Gavelling template" vs "write your own"), plus a
// list of the conference's saved emails underneath. Starting an email meant
// LEAVING the page you were looking at.
//
// It is now a modal with exactly four templates and one custom button, because:
//
//   • Only 12 of 157 conferences have ever produced a custom email at all.
//     A whole page-transition for something 92% of conferences never do is the
//     wrong weight; a modal is a fork you can back out of in one keystroke.
//   • The two session-code seeds are the ones organisers genuinely hand-write
//     (they had been sent 4 and 5 times EVER across the whole platform), so
//     they keep the real `session_join_invite` / `session_chair_invite` default
//     copy verbatim — that is why the seeds are worth keeping at all.
//   • The per-card fork asked the same question the custom button now asks
//     once, for everybody.
//   • The saved-emails list left with it: those rows already have a home in
//     "In the works" on the landing, and duplicating them here made a picker
//     that grew without bound.
function NewEmailModal({
  onClose, onPick, onCustom, reach,
}: {
  onClose: () => void;
  onPick: (seed: AdHocSeed) => void;
  onCustom: () => void;
  /** seed.id → how many people that seed's preset audience reaches right now,
   *  or `null` when it cannot be resolved without opening the builder. The
   *  numbers come from `appMatchesAudience` over the applications the page has
   *  already loaded, through the SAME predicate the builder and the send pipeline
   *  use, so the card and the SEND button can never disagree. */
  reach: Record<string, number | null>;
}) {
  return (
    <PopupCard
      title="What Are You Sending?" onClose={onClose} width={720}
      footer={<CrispButton tone="line" onClick={onCustom}>Write my own</CrispButton>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {AD_HOC_SEEDS.map(seed => {
          const reachOf = seed.id in reach ? reach[seed.id] : null;
          return (
            <button
              key={seed.id}
              type="button"
              onClick={() => onPick(seed)}
              className="text-start flex items-start gap-3 border-0 cursor-pointer bg-white shadow-[inset_0_0_0_1px_rgba(28,20,16,0.16)] hover:shadow-[inset_0_0_0_2px_#1B3828] transition-shadow focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]"
              style={{ padding: 16, borderRadius: POPUP_INNER_RADIUS, fontFamily: OUTFIT }}
            >
              <Emoji3D name={seed.emoji} size={36} fallback={FileText} fallbackColor="#1B3828" />
              <span className="min-w-0 flex-1 block">
                <span className="block [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontSize: 16.5, fontWeight: 700, lineHeight: 1.25 }}>{seed.title}</span>
                <span className="block" style={{ color: SOFT, fontSize: 14, lineHeight: 1.4, marginBlockStart: 3 }}>{seed.blurb}</span>
                {reachOf !== null && (
                  <span className="block" style={{ marginBlockStart: 6, color: reachOf === 0 ? SOFT : '#1B3828', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                    {reachOf === 0 ? 'Nobody yet' : `Goes to ${peopleCount(reachOf)}`}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </PopupCard>
  );
}

// ── The console ──────────────────────────────────────────────────────────────
//
// WHAT THE DATA SAID, AND WHY THIS PANEL EXISTS.
//
// Read against production (157 conferences, 2 049 outbox rows) before any of
// this was drawn:
//
//   • 88 of 157 conferences (56%) have a COMPLETELY EMPTY communications page
//     — no template, no send, no inbox thread. 89 have never sent one email.
//     The modal state of this surface is nothing-has-happened.
//   • The real traffic is automatic: 1 193 platform sends with no template at
//     all, plus 219 application_received, 72 allocation_assigned, 65
//     application_accepted, 51 payment_available. Manual blasts are 380 sends
//     from SEVEN conferences.
//   • Only 12 of 157 conferences ever drafted a custom email.
//   • Failure is a MANUAL-send problem: 63 of 380 blast rows failed (16.6%)
//     against ~0% on the automatic ones.
//   • 12 of 28 inbox threads (43%) have never had a single organiser reply,
//     average age 32 days — and the platform already sends "N questions
//     waiting for a reply" nudges about exactly this.
//
// The page used to open on a rail of conditional chips. For the 56% every one
// of them is absent except a generic "Automatic emails" card, so the surface
// opened with a whisper — and where something WAS wrong (a 16.6% failure rate)
// it said so in a 11px pill halfway down the page.
//
// So the landing now opens the way the live page's card does: ONE panel, ONE
// shape, present in every state, and only its CONTENT changes. It states the
// single truest thing about this conference's mail, in words, and carries the
// one action that follows from it. The priority ladder below is ordered by how
// much the data says each state costs the organiser.
//
// The rail did not die — it lost its promoted card. Whatever the console is
// showing, `promoted` names, and the rail skips it. Nothing is ever said twice.


// ── CommunicationsPage ────────────────────────────────────────────────────────

function CommunicationsPageInner() {
  const { conference, refreshConferenceQuiet } = useManage();
  const { user, session, profile } = useAuth();
  /** The two stable primitives the loaders below key on.
   *
   *  `accessToken`: AuthProvider replaces the session OBJECT on every auth
   *  event (token refresh, tab focus), so a loader depending on `session`
   *  refetches on each of those. The token is a string and only changes when
   *  it really changes — including the first time it arrives, which is the
   *  transition these loaders must catch (without it, a loader built while
   *  auth was still pending returns early forever).
   *
   *  `conferenceId`: `conference` is an object a background refresh swaps for
   *  an equal-but-new one; keying on the id keeps that from restarting the
   *  page's ten-query load. */
  const accessToken = session?.access_token;
  const conferenceId = conference?.id;
  const searchParams = useSearchParams();
  const router = useRouter();

  // Ticks the dashboard's "Explore emails" set-up item twice over: in
  // localStorage for the instant tick (src/lib/emailsExplored.ts), and once on
  // the server as conferences.emails_explored_at, which is what
  // conference_setup_status() and the verification mark read. Fire-and-forget;
  // the row filter keeps a second browser from re-stamping it.
  const stampEmailsExplored = useCallback(() => {
    if (!conference?.id) return;
    markEmailsExplored(conference.id);
    if (conference.emails_explored_at || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    void supabase
      .from('conferences')
      .update({ emails_explored_at: new Date().toISOString() })
      .eq('id', conference.id)
      .is('emails_explored_at', null)
      .then(({ error }) => { if (!error) void refreshConferenceQuiet(); });
  }, [conference?.id, conference?.emails_explored_at, accessToken, refreshConferenceQuiet]);

  useEffect(() => {
    stampEmailsExplored();
  }, [stampEmailsExplored]);
  // Checklist step "Go to the Communications page" (checklist v2): the
  // server stamp comms_visited_at, once per page load, fire-and-forget.
  useOrganiserVisit(conferenceId, 'communications');

  // ── Data state ──
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [applicationRows, setApplications] = useState<AppRow[]>([]);
  // {{fee}} per application, read from the invoices (src/lib/feeToken.ts) with the applications list.
  const [feeTokens, setFeeTokens] = useState<Map<string, string>>(() => new Map());
  const [committees, setCommittees] = useState<Committee[]>([]);
  // A chair's committee is the dais they sit on (src/lib/chairDaises.ts): most
  // chair applications carry none, so "People in DISEC" used to miss its chairs
  // and {{committee}} came out blank for them. The real send reads the same.
  const applications = useMemo(() => {
    const dais = new Map<string, Committee>();
    for (const c of committees) for (const uid of c.chair_user_ids ?? []) if (!dais.has(uid)) dais.set(uid, c);
    return applicationRows.map(a => {
      const c = a.role === 'chair' && !a.assigned_committee_id && a.user_id ? dais.get(a.user_id) : undefined;
      return c ? { ...a, assigned_committee_id: c.id, assigned_committee: { abbreviation: c.abbreviation, name: c.name, session_code: c.session_code } } : a;
    });
  }, [applicationRows, committees]);
  const [societies, setSocieties] = useState<Society[]>([]);
  const [roleConfigs, setRoleConfigs] = useState<RoleFeeConfig[]>([]);
  const [emailSends, setEmailSends] = useState<EmailSend[]>([]);
  const [outboxFeed, setOutboxFeed] = useState<OutboxSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);

  // ── View state ──
  // The landing is one screen (Coming up · Sent · Inbox); 'automatic' is the
  // registry of self-sending emails, one click off the landing. Below 1024px
  // the inbox column collapses into its own tab.
  const [view, setView] = useState<CommsView>('home');
  /** The email open under Emails you sent: `draft:`, `send:` or `auto:` and its id. */
  const [sentKey, setSentKey] = useState<string | null>(null);
  const [sentPeople, setSentPeople] = useState(false);
  /** Sent bodies are heavy, so each is read when that email is first opened. */
  const [sentBodies, setSentBodies] = useState<Record<string, { html: string | null } | 'loading' | 'error'>>({});
  const [dismissedRail, setDismissedRail] = useState<Record<string, number>>({});
  const [outboxBySend, setOutboxBySend] = useState<Record<string, OutboxDetailRow[] | 'loading' | 'error'>>({});

  // ── Inbox state ──
  const [inboxRequests, setInboxRequests] = useState<InboxRequest[]>([]);
  const [inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [inboxProfiles, setInboxProfiles] = useState<Map<string, InboxProfile>>(new Map());
  const [inboxRoles, setInboxRoles] = useState<Map<string, string>>(new Map());
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [inboxSearch, setInboxSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [swapActing, setSwapActing] = useState(false);
  const [deletingThread, setDeletingThread] = useState(false);
  const { draftNotices, pushDraftNotice, dismissDraftNotice } = useDraftNotices();

  // ── Builder state ──
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderEventKey, setBuilderEventKey] = useState<string | null>(null);
  const [builderTemplateId, setBuilderTemplateId] = useState<string | null>(null);
  const [builderName, setBuilderName] = useState('');
  const [builderSubject, setBuilderSubject] = useState('');
  const [builderBlocks, setBuilderBlocks] = useState<EmailBlock[]>([]);
  const [builderError, setBuilderError] = useState('');
  // Files attached to the email (prompt 113), saved with its template (prompt
  // 144) and passed on every send; set from the template when the builder opens.
  const [builderAttachments, setBuilderAttachments] = useState<EmailAttachment[]>([]);
  const attachSupport = useEmailAttachmentsSupport(conference?.id ?? null);
  // Automatic emails save their attachments on the template (prompt 133). The
  // ref is what the next save writes; the saved ref is what the row holds, so a
  // refused save puts the chips back as they were.
  const builderAttachmentsRef = useRef<EmailAttachment[]>([]);
  const autoAttachSavedRef = useRef<EmailAttachment[]>([]);
  useEffect(() => { builderAttachmentsRef.current = builderAttachments; }, [builderAttachments]);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [sending, setSending] = useState(false);
  // The bulk email allowance (src/lib/emailAllowance.ts): 1,000 free per
  // conference, only builder and bulk-bar sends count. Shown as a quiet line
  // in the builder; a send that does not fit is stopped before queueing only
  // while the cap is enforced.
  const [allowance, setAllowance] = useState<EmailAllowance | null>(null);
  const [emailsBlocked, setEmailsBlocked] = useState(false);
  const allowanceConfId = conference?.id ?? null;
  const allowanceToken = session?.access_token ?? null;
  useEffect(() => {
    if (!allowanceConfId || !allowanceToken) return;
    let cancelled = false;
    void readEmailAllowance(getAuthedClient(allowanceToken), allowanceConfId).then(a => { if (!cancelled) setAllowance(a); });
    return () => { cancelled = true; };
    // Once per conference; the token is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowanceConfId]);
  const [openingSend, setOpeningSend] = useState(false);
  const [duplicatingIds, setDuplicatingIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  // ── Gallery (the fork before the editor) ──
  const [pickerOpen, setPickerOpen] = useState(false);
  // Seed card currently showing its Gavelling-template / write-custom choice.
  // Busy set for the Notifications registry toggle when it has to create the
  // stub row first (never-configured event -> TURN ON), an insert, unlike
  // the instant optimistic flip for an already-existing template row.
  const [togglingEventKeys, setTogglingEventKeys] = useState<Set<string>>(new Set());
  // The allocation email's release (prompt 145): the SAME setting as the
  // Allocation tab's switch (conferences.allocation_email_auto), read from the
  // manage context and saved through the one shared save, never a second copy.
  const [releasePending, setReleasePending] = useState<boolean | null>(null);
  const { confirm: confirmDelete, modal: deleteConfirmModal } = useConfirmModal();
  // Restored a saved audience (email_templates.audience) into the picker below.
  const [audienceRestored, setAudienceRestored] = useState(false);

  // ── Notifications: PREVIEW DEFAULT modal ──
  const [previewDefaultKey, setPreviewDefaultKey] = useState<string | null>(null);
  // The builder's "Preview default" link shows OUR copy even when the
  // organiser has their own; the Automatic emails list shows what sends.
  const [previewForceDefault, setPreviewForceDefault] = useState(false);
  // The builder opened on our default wording (nothing of theirs yet), so an
  // untouched Save must not store our copy as theirs.
  const [builderFromDefault, setBuilderFromDefault] = useState(false);
  // Half an automatic template (a subject with no message, or the other way
  // round) is refused on Save with this, in the danger colour; nothing is saved.
  const [builderPairError, setBuilderPairError] = useState('');

  // ── Email theme (conferences.email_theme) ──
  // The CONTROLS moved out (src/components/EmailDesignPanel.tsx) but this
  // state stays here on purpose: the debounced autosave below has invariants
  // that only hold while the draft, the "user actually edited" flag and the
  // last-confirmed value live together. The panel is a pure prop consumer.
  const [themeDraft, setThemeDraft] = useState<Required<EmailTheme>>(resolveEmailTheme(null));
  const [themeSaving, setThemeSaving] = useState(false);
  const [themeSaved, setThemeSaved] = useState(false);
  const [themeError, setThemeError] = useState('');
  const themeSeededRef = useRef(false);
  // Last theme value actually confirmed on the conference row (seeded on
  // load, updated after every successful save). The autosave effect below
  // bails whenever themeDraft is deep-equal to this, so re-seeding after a
  // refresh (quiet or otherwise) can never itself trigger a write.
  const lastSavedThemeRef = useRef<Required<EmailTheme> | null>(null);
  // Flipped true only by patchTheme, the single mutator every design control
  // goes through. Autosave never fires before a real user edit, closing off
  // the seed-effect entirely as a write trigger, independent of the
  // deep-equal check above.
  const themeTouchedRef = useRef(false);

  // ── Audience state (ad-hoc only) ──
  const [selRoles, setSelRoles] = useState<Set<string>>(new Set());
  const [selPayment, setSelPayment] = useState<Set<string>>(new Set());
  const [selDelegations, setSelDelegations] = useState<Set<string>>(new Set());
  const [selCommittees, setSelCommittees] = useState<Set<string>>(new Set());
  const [selAttendance, setSelAttendance] = useState<Set<string>>(new Set());
  const [selStatus, setSelStatus] = useState<Set<string>>(new Set());
  const [selAid, setSelAid] = useState<Set<string>>(new Set());
  const [excludedIds, setExcludedIds] = useState<Set<string>>(new Set());
  const [manuallyAddedIds, setManuallyAddedIds] = useState<Set<string>>(new Set());
  const [manualSearch, setManualSearch] = useState('');

  // ── Send confirmation ──
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [sendConfirmText, setSendConfirmText] = useState('');
  const [sameSend, setSameSend] = useState<SameSend | null>(null);

  const builderJustOpenedRef = useRef(false);
  // Serialized subject+blocks as they were when the builder opened. The
  // autosave effect skips while current content still equals this, so
  // opening a gallery seed (which arrives with full content, unlike a blank
  // draft) and backing out never creates a template row — EmailComposer
  // re-reports the opened content once on mount with fresh array identity,
  // which the justOpened flag alone can't tell apart from a real edit.
  const builderInitialRef = useRef('');

  /* Outcome feedback goes to the corner notification stack — the same cards the
     live committee session raises — instead of a strip above the tabs. Same
     call shape as before, so every showFlash() site is untouched; the store
     owns the countdown, so there is no local timeout to leak. */
  function showFlash(kind: 'ok' | 'err', msg: string) {
    if (kind === 'ok') notifyOk(msg, 'communications');
    else notifyErr(msg, 'communications');
  }

  // ── Data loading ──────────────────────────────────────────────────────────
  // All load functions are "silent": none of them touch the page-level
  // `loading` flag (only the initial mount effect does), so post-action
  // refetches never wipe the page. Each load carries a stale-response guard:
  // a per-key sequence number bumped at call start; after every await the
  // load bails if a newer call for the same key has since started, so an
  // out-of-order response can never clobber fresher (or optimistic) state.
  const loadSeqs = useRef<Record<string, number>>({});
  const beginLoad = useCallback((key: string) => {
    const seq = (loadSeqs.current[key] ?? 0) + 1;
    loadSeqs.current[key] = seq;
    return () => loadSeqs.current[key] === seq;
  }, []);

  /** A failed read keeps what is on screen and says so once: an empty list here
   *  reads as "nothing sent" or "nobody applied". */
  const loadFailed = useCallback(() => {
    notifyErr('Some of this page could not be loaded. Refresh to try again.', 'communications-load');
  }, []);

  const loadTemplates = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('templates');
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('email_templates')
      .select('id, conference_id, event_key, name, subject, body, body_blocks, enabled, delivery, updated_at, audience, recurring_enabled, recurring_interval_days, recurring_max_sends, attachments')
      .eq('conference_id', conferenceId);
    if (!fresh()) return;
    if (error) { loadFailed(); return; } // the switches keep what they showed
    setTemplates((data ?? []) as EmailTemplate[]);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  const loadApplications = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('applications');
    const supabase = getAuthedClient(accessToken);
    // Paged: one request stops at 1,000 people, who would silently get no email.
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from('applications')
      .select(`
        id, user_id, role, status, payment_status, attending, society_id,
        societies (name),
        assigned_committee_id,
        assigned_committee:conference_committees!assigned_committee_id (abbreviation, name, session_code),
        assigned_country_name,
        profiles (display_name, email, notify_email_conferences, avatar_url),
        invited_email, invited_name, aid_status
      `)
      .eq('conference_id', conferenceId)
      .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
      .order('id')
      .range(from, to));
    if (!fresh()) return;
    if (error) { loadFailed(); return; }
    const apps = (data ?? []) as unknown as AppRow[];
    setApplications(apps);
    const fees = await readFeeTokens(supabase, apps.map(a => a.id));
    if (!fresh()) return;
    setFeeTokens(fees);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  const loadCommittees = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('committees');
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('conference_committees')
      .select('id, name, abbreviation, study_guides_publish_at, study_guides_notified_at, session_code, chair_user_ids')
      .eq('conference_id', conferenceId)
      .order('name', { ascending: true });
    if (!fresh()) return;
    if (error) { loadFailed(); return; }
    setCommittees((data ?? []) as Committee[]);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  const loadSocieties = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('societies');
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('societies')
      .select('id, name')
      .eq('conference_id', conferenceId)
      .order('name', { ascending: true });
    if (!fresh()) return;
    if (error) { loadFailed(); return; }
    setSocieties((data ?? []) as Society[]);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  const loadRoleConfigs = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('roleConfigs');
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('application_role_configs')
      .select('role, fee_amount, fee_currency, fee_phases')
      .eq('conference_id', conferenceId);
    if (!fresh()) return;
    if (error) { loadFailed(); return; }
    setRoleConfigs((data ?? []) as unknown as RoleFeeConfig[]);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  const loadEmailSends = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('emailSends');
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('email_sends')
      .select('id, subject, recipient_filter, recipient_count, scheduled_at, sent_at, status, created_at')
      .eq('conference_id', conferenceId)
      .order('created_at', { ascending: false });
    if (!fresh()) return;
    if (error) { loadFailed(); return; }
    setEmailSends((data ?? []) as unknown as EmailSend[]);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);


  // Everything sent, counted by the database: feeds the automatic-send groups,
  // the delivered/failed splits and the failure banner. The people behind one
  // line are read only when somebody opens them (loadSentPeople).
  const loadOutboxFeed = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('outboxFeed');
    const { data, error } = await getAuthedClient(accessToken).rpc('sent_email_summary', { p_conf: conferenceId });
    if (!fresh()) return;
    const res = data as { ok?: boolean; groups?: OutboxSummaryRow[] } | null;
    if (error || !res?.ok) { loadFailed(); return; }
    setOutboxFeed(res.groups ?? []);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);


  // All requests + all their messages in two queries, modest for a single
  // conference's Q&R volume, and lets the list snippet / unread rule compute
  // "last message from participant" client-side without an N+1.
  const loadInbox = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const fresh = beginLoad('inbox');
    const supabase = getAuthedClient(accessToken);
    const { data: reqData, error: reqError } = await supabase
      .from('conference_requests')
      .select('id, user_id, application_id, subject, status, kind, metadata, seen_by_organizer, organizer_seen_at, created_at, last_message_at')
      .eq('conference_id', conferenceId)
      .order('created_at', { ascending: false });
    if (!fresh()) return;
    if (reqError) { loadFailed(); return; }
    const requests = (reqData ?? []) as InboxRequest[];
    setInboxRequests(requests);

    const requestIds = requests.map(r => r.id);
    const userIds = Array.from(new Set(requests.map(r => r.user_id)));
    if (requestIds.length === 0) {
      setInboxMessages([]);
      setInboxProfiles(new Map());
      setInboxRoles(new Map());
      return;
    }

    const [msgRes, profileRes, appRes] = await Promise.all([
      supabase
        .from('conference_request_messages')
        .select('id, request_id, sender_user_id, is_organizer, body, created_at')
        .in('request_id', requestIds)
        .order('created_at', { ascending: true }),
      supabase.from('profiles').select('id, display_name, avatar_url').in('id', userIds),
      supabase.from('applications').select('user_id, role').eq('conference_id', conferenceId).in('user_id', userIds),
    ]);
    if (!fresh()) return;
    setInboxMessages((msgRes.data ?? []) as InboxMessage[]);
    setInboxProfiles(new Map(((profileRes.data ?? []) as ({ id: string } & InboxProfile)[]).map(p => [p.id, p])));
    const roleMap = new Map<string, string>();
    for (const a of ((appRes.data ?? []) as { user_id: string; role: string }[])) {
      if (!roleMap.has(a.user_id)) roleMap.set(a.user_id, a.role);
    }
    setInboxRoles(roleMap);
  }, [conferenceId, accessToken, beginLoad, loadFailed]);

  useEffect(() => {
    if (!conferenceId) return;
    setLoading(true);
    Promise.all([loadTemplates(), loadApplications(), loadCommittees(), loadSocieties(), loadRoleConfigs(), loadEmailSends(), loadOutboxFeed(), loadInbox()])
      .finally(() => setLoading(false));
    // conferenceId, not conference: every load callback above is itself keyed
    // on conferenceId, so this only re-fires when the id genuinely changes, a
    // background refresh (quiet or otherwise) that swaps in a new conference
    // object with the same id must never restart the page load.
  }, [conferenceId, loadTemplates, loadApplications, loadCommittees, loadSocieties, loadRoleConfigs, loadEmailSends, loadOutboxFeed, loadInbox]);

  // Load the rail-card 24h snoozes for this conference (client-local).
  useEffect(() => {
    if (!conference?.id) return;
    try {
      const raw = window.localStorage.getItem(railDismissKey(conference.id));
      setDismissedRail(raw ? (JSON.parse(raw) as Record<string, number>) : {});
    } catch { setDismissedRail({}); }
  }, [conference?.id]);

  const dismissRailCard = useCallback((id: string) => {
    setDismissedRail(prev => {
      const next = { ...prev, [id]: Date.now() };
      try { if (conference?.id) window.localStorage.setItem(railDismissKey(conference.id), JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  }, [conference?.id]);

  const railCardVisible = useCallback(
    (id: string) => !dismissedRail[id] || Date.now() - dismissedRail[id] > 24 * 3600 * 1000,
    [dismissedRail]
  );

  // Seed the design draft from the conference's saved theme once (not on
  // every refreshConferenceQuiet(), that would clobber an in-progress edit).
  // Records the seeded value as "last saved" so the autosave effect below
  // sees no real change and never writes it straight back.
  useEffect(() => {
    if (!conference || themeSeededRef.current) return;
    themeSeededRef.current = true;
    const seeded = resolveEmailTheme(conference.email_theme);
    lastSavedThemeRef.current = seeded;
    setThemeDraft(seeded);
  }, [conference?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sweep the outbox once on mount: retries anything still pending from an
  // earlier session (a page that closed before delivery fired, a prior sweep
  // that hit the edge function's per-invocation batch cap, etc).
  const sweptRef = useRef(false);
  useEffect(() => {
    if (sweptRef.current || !conferenceId || !accessToken) return;
    sweptRef.current = true;
    triggerEmailDelivery(getAuthedClient(accessToken)).then(({ sent, failed }) => {
      if (sent + failed === 0) return;
      loadEmailSends();
      loadOutboxFeed();
    });
  }, [conferenceId, accessToken, loadEmailSends, loadOutboxFeed]);

  async function loadSentBody(key: string) {
    const id = key.startsWith('send:') ? key.slice(5) : null;
    if (!id || !accessToken || (sentBodies[id] !== undefined && sentBodies[id] !== 'error')) return;
    setSentBodies(prev => ({ ...prev, [id]: 'loading' }));
    const { data, error } = await getAuthedClient(accessToken)
      .from('email_sends').select('body_html').eq('id', id).maybeSingle();
    setSentBodies(prev => ({ ...prev, [id]: error || !data ? 'error' : { html: (data as { body_html: string | null }).body_html } }));
  }

  // ── Inbox derived data ───────────────────────────────────────────────────

  const inboxMessagesByRequest = useMemo(() => {
    const map = new Map<string, InboxMessage[]>();
    for (const m of inboxMessages) {
      const list = map.get(m.request_id) ?? [];
      list.push(m);
      map.set(m.request_id, list);
    }
    return map;
  }, [inboxMessages]);

  function lastMessageOf(requestId: string): InboxMessage | null {
    const list = inboxMessagesByRequest.get(requestId);
    return list && list.length > 0 ? list[list.length - 1] : null;
  }

  // Last activity = the greater of the thread's own created_at and its
  // newest message's created_at — a new message from either side bumps the
  // thread to the top; a status-only change with no message never moves it.
  function lastActivityOf(r: InboxRequest): string {
    const last = lastMessageOf(r.id);
    return last && last.created_at > r.created_at ? last.created_at : r.created_at;
  }

  // Unread = messages from the participant side (is_organizer false) newer
  // than organizer_seen_at; every message counts when the stamp is null
  // (never opened). Independent of `status` — a closed thread can still
  // carry unread messages.
  function unreadCountOf(r: InboxRequest): number {
    const msgs = inboxMessagesByRequest.get(r.id) ?? [];
    return msgs.filter(m => !m.is_organizer && (!r.organizer_seen_at || m.created_at > r.organizer_seen_at)).length;
  }


  // ── THE STACK BAND ────────────────────────────────────────────────────────

  const selectedRequest = inboxRequests.find(r => r.id === selectedRequestId) ?? null;
  const selectedMessages = selectedRequestId ? inboxMessagesByRequest.get(selectedRequestId) ?? [] : [];

  // ── Derived data ──────────────────────────────────────────────────────────

  const templatesByEvent = useMemo(() => {
    const map = new Map<string, EmailTemplate>();
    for (const t of templates) if (t.event_key) map.set(t.event_key, t);
    return map;
  }, [templates]);

  const templateById = useMemo(() => new Map(templates.map(t => [t.id, t])), [templates]);
  const appById = useMemo(() => new Map(applications.map(a => [a.id, a])), [applications]);

  // ── Sent feed: automatic outbox traffic grouped by event + day ────────────
  // Rows tied to an email_sends row surface through History; everything else
  // is automatic traffic (queueEventEmail / the cron jobs) and — before this
  // feed — had no visible history at all. Rows whose template is an ad-hoc one
  // but which predate email_send_id are skipped rather than double-shown.
  const autoGroups = useMemo<AutoSendGroup[]>(() => {
    const map = new Map<string, AutoSendGroup>();
    for (const r of outboxFeed) {
      if (r.email_send_id) continue;
      const t = r.template_id ? templateById.get(r.template_id) : undefined;
      if (t && !t.event_key) continue; // legacy ad-hoc rows without a send id
      const eventKey = t?.event_key ?? null;
      const key = `${eventKey ?? `s:${r.subject}`}|${r.day}`;
      let g = map.get(key);
      if (!g) {
        g = {
          key, eventKey, day: r.day, latestAt: r.latest_at,
          label: eventKey ? getEventLabel(eventKey) : (r.subject || '(No subject)'),
          count: 0, delivered: 0, failed: 0, pending: 0, held: 0, fallback: 0, fallbackFields: [], sources: [],
        };
        map.set(key, g);
      }
      g.count += r.count;
      g.delivered += r.delivered;
      g.failed += r.failed;
      g.pending += r.pending;
      g.held += r.held;
      g.fallback += r.fallback;
      for (const f of r.fallback_fields ?? []) if (!g.fallbackFields.includes(f)) g.fallbackFields.push(f);
      if (r.latest_at > g.latestAt) g.latestAt = r.latest_at;
      g.sources.push({ templateId: r.template_id, subject: r.subject });
    }
    return [...map.values()].sort((a, b) => b.latestAt.localeCompare(a.latestAt));
  }, [outboxFeed, templateById]);

  /** Delivered/failed split per ad-hoc send, from the same feed rows. */
  const splitBySendId = useMemo(() => {
    const m = new Map<string, { delivered: number; failed: number; pending: number }>();
    for (const r of outboxFeed) {
      if (!r.email_send_id) continue;
      const s = m.get(r.email_send_id) ?? { delivered: 0, failed: 0, pending: 0 };
      s.delivered += r.delivered;
      s.failed += r.failed;
      s.pending += r.count - r.delivered - r.failed;
      m.set(r.email_send_id, s);
    }
    return m;
  }, [outboxFeed]);

  type FeedItem =
    | { kind: 'adhoc'; at: string; send: EmailSend }
    | { kind: 'auto'; at: string; group: AutoSendGroup };

  const feedItems = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [
      ...emailSends.map(send => ({ kind: 'adhoc' as const, at: send.sent_at ?? send.created_at, send })),
      ...autoGroups.map(group => ({ kind: 'auto' as const, at: group.latestAt, group })),
    ];
    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [emailSends, autoGroups]);

  const failedTotal = useMemo(() => outboxFeed.reduce((n, r) => n + r.failed, 0), [outboxFeed]);


  // THE `lifecycle` COLUMN IS GONE FROM THIS FILE. It was a draft→ready flag
  // whose only two writers of 'ready' were deleted, so nothing could ever
  // advance it again and no branch anywhere read it. Send state does not
  // belong on a template in the first place: a template is a reusable body
  // that can be sent many times, and the real per-send record lives in
  // `email_outbox` (status, sent_at, per recipient) and `email_sends`
  // (status, sent_at, per blast). A scalar on the template could only ever
  // disagree with those. Neither read nor written here any more; the column
  // itself is NOT NULL DEFAULT 'draft', so omitting it on insert is valid,
  // and dropping it is a separate migration.
  const adhocTemplates = useMemo(
    () => templates.filter(t => !t.event_key).sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    [templates]
  );

  const eligibleApplications = useMemo(
    () => applications.filter(a => a.status !== 'rejected' && a.status !== 'withdrawn'),
    [applications]
  );

  // Empty delegations (an import typo, or a society nobody ever actually
  // joined) are silently dropped from the audience picker, `applications`
  // here is unfiltered by status, so this reflects membership at any stage.
  const nonEmptySocietyIds = useMemo(
    () => new Set(applications.filter(a => a.society_id).map(a => a.society_id as string)),
    [applications]
  );
  const delegationOptions = useMemo(
    () => [
      ...societies.filter(s => nonEmptySocietyIds.has(s.id)).map(s => ({ value: s.id, label: s.name })),
      { value: INDEPENDENT_KEY, label: 'Independents' },
    ],
    [societies, nonEmptySocietyIds]
  );

  // Committees an applicant can actually be assigned to (audience chips).
  const committeeOptions = useMemo(
    () => committees.map(c => ({ value: c.id, label: c.abbreviation ?? c.name })),
    [committees]
  );

  const currentFilterSets = useMemo<AudienceFilterSets>(() => ({
    roles: selRoles, payment: selPayment, delegations: selDelegations,
    committees: selCommittees, attendance: selAttendance, status: selStatus, aid: selAid,
  }), [selRoles, selPayment, selDelegations, selCommittees, selAttendance, selStatus, selAid]);

  const filterMatched = useMemo(
    () => eligibleApplications.filter(a => appMatchesAudience(a, currentFilterSets)),
    [eligibleApplications, currentFilterSets]
  );

  // Per-choice live counts. THE MARGINAL-COUNT CHOICE: each chip shows how
  // many people IT would reach given the other sections' current filters —
  // its own section is evaluated as if only that chip were selected, every
  // other section keeps its live selection. Chips inside a section OR
  // together, so this is the chip's own contribution ("Unpaid (61)" = 61
  // unpaid people pass all the OTHER active filters), not a running total of
  // the whole audience. All applications are client-side, so this is a pure
  // recompute — no queries.
  const chipCounts = useMemo(() => {
    const out: Record<string, number> = {};
    const countFor = (section: keyof AudienceFilterSets, value: string) => {
      const hypo: AudienceFilterSets = { ...currentFilterSets, [section]: new Set([value]) };
      let n = 0;
      for (const a of eligibleApplications) if (appMatchesAudience(a, hypo)) n += 1;
      return n;
    };
    for (const o of ROLE_OPTIONS) out[`roles:${o.value}`] = countFor('roles', o.value);
    for (const o of PAYMENT_OPTIONS) out[`payment:${o.value}`] = countFor('payment', o.value);
    for (const o of delegationOptions) out[`delegations:${o.value}`] = countFor('delegations', o.value);
    for (const o of committeeOptions) out[`committees:${o.value}`] = countFor('committees', o.value);
    for (const o of ATTENDANCE_OPTIONS) out[`attendance:${o.value}`] = countFor('attendance', o.value);
    for (const o of APP_STATUS_OPTIONS) out[`status:${o.value}`] = countFor('status', o.value);
    for (const o of AID_OPTIONS) out[`aid:${o.value}`] = countFor('aid', o.value);
    return out;
  }, [eligibleApplications, currentFilterSets, delegationOptions, committeeOptions]);

  const countsFor = useCallback(
    (section: keyof AudienceFilterSets, options: { value: string }[]) => {
      const rec: Record<string, number> = {};
      for (const o of options) rec[o.value] = chipCounts[`${section}:${o.value}`] ?? 0;
      return rec;
    },
    [chipCounts]
  );

  /** HOW MANY PEOPLE EACH GALLERY TEMPLATE WOULD REACH, right now.
   *
   *  Built from the seed's own `content.audience` through `appMatchesAudience`
   *  through the one predicate the builder's chips, the reach bar and the send
   *  pipeline all run, so this number can never disagree with the one the
   *  organiser sees a second later. Opted-out recipients are subtracted here
   *  too, for the same reason: `finalRecipients` is what actually sends.
   *
   *  A seed with no `audience` presets no filters, and no filters means
   *  everyone eligible, which IS what the builder opens with, so the number is
   *  real rather than a guess. `null` is reserved for the case where the page
   *  has no applications loaded to count against; the card then says the
   *  audience is set in the editor instead of showing a confident zero. */
  const seedReach = useMemo<Record<string, number | null>>(() => {
    const out: Record<string, number | null> = {};
    for (const seed of AD_HOC_SEEDS) {
      if (applications.length === 0) { out[seed.id] = null; continue; }
      const a = seed.content.audience;
      const delegations = new Set(a?.delegationIds ?? []);
      if (a?.includeIndependents) delegations.add(INDEPENDENT_KEY);
      const sets: AudienceFilterSets = {
        roles: new Set(a?.roles ?? []),
        payment: new Set(a?.paymentStatuses ?? []),
        delegations,
        committees: new Set(a?.committeeIds ?? []),
        attendance: new Set(a?.attendance ?? []),
        status: new Set(a?.applicationStatuses ?? []),
        aid: new Set(a?.aidStatuses ?? []),
      };
      out[seed.id] = eligibleApplications.filter(
        x => appMatchesAudience(x, sets) && x.profiles?.notify_email_conferences !== false
      ).length;
    }
    return out;
  }, [applications.length, eligibleApplications]);

  const matchedRecipients = useMemo(() => {
    const byId = new Map(applications.map(a => [a.id, a]));
    const result: AppRow[] = [];
    const seen = new Set<string>();
    for (const a of filterMatched) {
      if (excludedIds.has(a.id)) continue;
      result.push(a);
      seen.add(a.id);
    }
    for (const id of manuallyAddedIds) {
      if (seen.has(id)) continue;
      const a = byId.get(id);
      if (a) { result.push(a); seen.add(id); }
    }
    return result;
  }, [filterMatched, excludedIds, manuallyAddedIds, applications]);

  // GDPR: registered recipients who turned off conference emails (Account ->
  // notify_email_conferences) never receive an ad-hoc/broadcast send, manual
  // add can't override that consent. Imported/unclaimed applicants (no
  // profiles row) have no preference to honour yet, so they stay eligible.
  // `finalRecipients` is the actual send list; the excluded count is
  // surfaced to the organizer as a "N opted out" note.
  const finalRecipients = useMemo(
    () => matchedRecipients.filter(a => a.profiles?.notify_email_conferences !== false),
    [matchedRecipients]
  );
  const optedOutCount = matchedRecipients.length - finalRecipients.length;

  // ── Recipient summary groups ─────────────────────────────────────────────
  // 685 applications don't read as a flat list, so the audience renders as
  // grouped summary rows. Grouping rule: when the audience is filtered by
  // delegation, delegations are the organiser's mental model, so group by
  // delegation; otherwise delegates group by committee and everyone else by
  // role. Opted-out members stay VISIBLE inside their group (greyed, counted
  // in the header) — consent exclusions are surfaced, never silent.
  interface RecipientGroup {
    key: string;
    label: string;
    members: AppRow[];
    optedOut: number;
  }
  const recipientGroups = useMemo<RecipientGroup[]>(() => {
    const byDelegation = selDelegations.size > 0;
    const map = new Map<string, RecipientGroup>();
    for (const a of matchedRecipients) {
      let key: string;
      let label: string;
      if (byDelegation) {
        key = a.society_id ? `soc:${a.society_id}` : 'soc:independent';
        label = a.societies?.name ?? 'Independents';
      } else if (a.role === 'delegate') {
        key = a.assigned_committee_id ? `com:${a.assigned_committee_id}` : 'com:none';
        label = a.assigned_committee
          ? (a.assigned_committee.abbreviation ?? a.assigned_committee.name)
          : 'No committee yet';
      } else {
        key = `role:${a.role}`;
        label = `${roleLabel(a.role)}s`;
      }
      let g = map.get(key);
      if (!g) { g = { key, label, members: [], optedOut: 0 }; map.set(key, g); }
      g.members.push(a);
      if (a.profiles?.notify_email_conferences === false) g.optedOut += 1;
    }
    return [...map.values()].sort((a, b) => b.members.length - a.members.length || a.label.localeCompare(b.label));
  }, [matchedRecipients, selDelegations]);

  const manualMatches = useMemo(() => {
    if (!manualSearch.trim()) return [];
    const q = manualSearch.trim().toLowerCase();
    const alreadyIn = new Set(matchedRecipients.map(a => a.id));
    return applications
      .filter(a => !alreadyIn.has(a.id) && (
        (a.profiles?.display_name ?? a.invited_name ?? '').toLowerCase().includes(q) ||
        (a.profiles?.email ?? a.invited_email ?? '').toLowerCase().includes(q)
      ))
      .slice(0, 8);
  }, [applications, manualSearch, matchedRecipients]);

  // ── Adapters for the "who gets it" bar ────────────────────────────────────
  // AudienceReach is a pure presentation of the SAME state and the SAME
  // matcher the send pipeline uses — it holds none of its own. Everything
  // below is a reshape, never a second source of truth.

  function toggleAudience(section: AudienceSection, value: string) {
    if (section === 'roles') setSelRoles(s => toggleInSet(s, value));
    else if (section === 'payment') setSelPayment(s => toggleInSet(s, value));
    else if (section === 'committees') setSelCommittees(s => toggleInSet(s, value));
    else if (section === 'delegations') setSelDelegations(s => toggleInSet(s, value));
    else if (section === 'attendance') setSelAttendance(s => toggleInSet(s, value));
    else if (section === 'status') setSelStatus(s => toggleInSet(s, value));
    else setSelAid(s => toggleInSet(s, value));
  }

  function clearAudienceSection(section: AudienceSection) {
    const empty = new Set<string>();
    if (section === 'roles') setSelRoles(empty);
    else if (section === 'payment') setSelPayment(empty);
    else if (section === 'committees') setSelCommittees(empty);
    else if (section === 'delegations') setSelDelegations(empty);
    else if (section === 'attendance') setSelAttendance(empty);
    else if (section === 'status') setSelStatus(empty);
    else setSelAid(empty);
  }

  /** `phrase` is how each filter reads inside the plain-English summary
   *  sentence, with `{v}` standing in for the chosen option labels — so
   *  "Delegates marked unpaid in DISEC" comes out of the same data the chips
   *  are built from, rather than being written twice. */
  const audienceSections = useMemo<AudienceSectionDef[]>(() => [
    { key: 'roles', label: 'Roles', emoji: 'Busts in silhouette', phrase: '', options: ROLE_OPTIONS, selected: selRoles, counts: countsFor('roles', ROLE_OPTIONS) },
    { key: 'payment', label: 'Payment', emoji: 'Money bag', phrase: 'marked {v}', options: PAYMENT_OPTIONS, selected: selPayment, counts: countsFor('payment', PAYMENT_OPTIONS) },
    { key: 'committees', label: 'Committees', emoji: 'Ballot box with ballot', phrase: 'in {v}', options: committeeOptions, selected: selCommittees, counts: countsFor('committees', committeeOptions) },
    { key: 'delegations', label: 'Delegations', emoji: 'People hugging', phrase: 'from {v}', options: delegationOptions, selected: selDelegations, counts: countsFor('delegations', delegationOptions) },
    { key: 'attendance', label: 'Coming or not', emoji: 'Ticket', phrase: 'who are {v}', options: ATTENDANCE_OPTIONS, selected: selAttendance, counts: countsFor('attendance', ATTENDANCE_OPTIONS) },
    { key: 'status', label: 'Application status', emoji: 'Page facing up', phrase: 'whose application is {v}', options: APP_STATUS_OPTIONS, selected: selStatus, counts: countsFor('status', APP_STATUS_OPTIONS) },
    { key: 'aid', label: 'Financial aid', emoji: 'Money with wings', phrase: 'with {v}', options: AID_OPTIONS, selected: selAid, counts: countsFor('aid', AID_OPTIONS) },
  ], [selRoles, selPayment, selCommittees, selDelegations, selAttendance, selStatus, selAid, committeeOptions, delegationOptions, countsFor]);

  /** One dot per eligible person, in `eligibleApplications` order — which is
   *  stable across filter changes, so dots light up and dim in place instead
   *  of reshuffling. Opted-out people are matched but not sent to, and get
   *  their own state rather than silently vanishing. */
  const audienceDots = useMemo<DotState[]>(() => {
    const inSet = new Set(matchedRecipients.map(a => a.id));
    return eligibleApplications.map(a =>
      inSet.has(a.id)
        ? (a.profiles?.notify_email_conferences === false ? 'opted' : 'in')
        : 'out'
    );
  }, [eligibleApplications, matchedRecipients]);

  const reachGroups = useMemo<ReachGroup[]>(
    () => recipientGroups.map(g => ({
      key: g.key,
      label: g.label,
      optedOut: g.optedOut,
      members: g.members.map(a => {
        const detail = [
          roleLabel(a.role),
          a.assigned_committee ? (a.assigned_committee.abbreviation ?? a.assigned_committee.name) : null,
          a.assigned_country_name,
        ].filter(Boolean).join(' · ');
        return {
          id: a.id,
          name: a.profiles?.display_name ?? a.invited_name ?? 'Unknown',
          sub: detail || (a.profiles?.email ?? a.invited_email ?? 'No email'),
          avatarUrl: a.profiles?.avatar_url ?? null,
          userId: a.user_id,
          registered: !!a.profiles,
          optedOut: a.profiles?.notify_email_conferences === false,
          manual: manuallyAddedIds.has(a.id),
          /* The roster panel draws these as their own columns rather than the
             joined `sub` string, so it can show who someone is at the
             conference without the organiser opening anything. All optional:
             absent, the panel falls back to `sub`. */
          email: a.profiles?.email ?? a.invited_email ?? null,
          roleLabel: roleLabel(a.role),
          delegation: a.societies?.name ?? (a.society_id == null ? 'Independent' : null),
          committee: a.assigned_committee?.abbreviation ?? a.assigned_committee?.name ?? null,
          country: a.assigned_country_name ?? null,
        };
      }),
    })),
    [recipientGroups, manuallyAddedIds]
  );

  const reachManualMatches = useMemo(
    () => manualMatches.map(a => ({
      id: a.id,
      name: a.profiles?.display_name ?? a.invited_name ?? 'Unknown',
      sub: a.profiles?.email ?? a.invited_email ?? 'No email',
    })),
    [manualMatches]
  );

  // Only the sample {{fee}} for a test send with no recipient: today's delegate price.
  function sampleDelegateFee(role: string): string | null {
    if (!conference) return null;
    const config = roleConfigs.find(rc => rc.role === role);
    if (config) {
      const { amount } = activePhaseFee({ fee_amount: config.fee_amount, fee_phases: config.fee_phases });
      return formatFee(amount, config.fee_currency ?? conference.fee_currency);
    }
    return conference.fee_amount ? formatFee(conference.fee_amount, conference.fee_currency) : null;
  }

  function buildContext(app: AppRow): EmailTokenContext {
    if (!conference) return {};
    return {
      delegate_name: app.profiles?.display_name ?? app.invited_name ?? null,
      role: roleLabel(app.role),
      delegation_name: app.societies?.name ?? (app.society_id == null ? 'Independent' : null),
      committee: app.assigned_committee?.abbreviation ?? app.assigned_committee?.name ?? null,
      country: app.assigned_country_name ?? null,
      payment_status: paymentStatusLabel(app.payment_status),
      conference_name: conference.full_name,
      conference_dates: formatDateRange(conference.start_date, conference.end_date),
      fee: feeTokens.get(app.id) ?? null,
      // From the assigned committee's row — lets the session-codes gallery
      // seed actually resolve per delegate. Mirrored in queueAdHocEmail so
      // the preview and the real send agree.
      session_code: app.assigned_committee?.session_code ?? null,
    };
  }

  const previewCandidates: PreviewCandidate[] = useMemo(
    () => applications.map(a => ({ id: a.id, label: a.profiles?.display_name ?? a.invited_name ?? 'Unknown', ctx: buildContext(a), audience: emailAudience(a.role, !!a.assigned_committee_id) })),
    [applications, conference, feeTokens] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Sample context for "Send test to me": organizer-derived values where we
  // have them (name, conference details), `[Label]` placeholders for tokens
  // that only make sense against a real applicant (role, committee, etc).
  // No applicant is selected here, so {{fee}} is a sample: the delegate
  // role's price today (sampleDelegateFee). Real sends read the invoices.
  const testSendContext: EmailTokenContext = useMemo(() => {
    if (!conference) return {};
    const known: Partial<Record<EmailTokenKey, string | null>> = {
      delegate_name: profile?.display_name ?? null,
      conference_name: conference.full_name,
      conference_dates: formatDateRange(conference.start_date, conference.end_date),
      fee: sampleDelegateFee('delegate'),
      ...DOCUMENT_TOKEN_SAMPLES,
    };
    const ctx: EmailTokenContext = {};
    for (const key of EMAIL_TOKEN_KEYS) {
      const v = known[key];
      ctx[key] = v && v.trim() ? v : `[${EMAIL_TOKEN_LABELS[key]}]`;
    }
    return ctx;
  }, [conference, profile, roleConfigs]); // eslint-disable-line react-hooks/exhaustive-deps

  // The chosen draft or automatic email, drawn here from its wording: no read.
  const sentDraft = sentKey ? adhocTemplates.find(t => `draft:${t.id}` === sentKey) ?? null : null;
  const sentGroup = sentKey ? autoGroups.find(g => `auto:${g.key}` === sentKey) ?? null : null;
  const sentEventKey = sentGroup?.eventKey ?? null;
  const sentRender = useMemo(() => {
    if (!conference) return '';
    if (sentDraft) return renderEmailHtml({ blocks: normalizeBlocks(sentDraft.body_blocks, sentDraft.body), conference, ctx: testSendContext });
    if (!sentEventKey) return '';
    const functional = !!(EVENT_REGISTRY as readonly EventDef[]).find(e => e.key === sentEventKey)?.functional;
    return eventEmailHtml(
      eventEmailSource({ eventKey: sentEventKey, template: templatesByEvent.get(sentEventKey) ?? null, functional }),
      sentEventKey, conference, testSendContext,
    );
  }, [conference, sentDraft, sentEventKey, templatesByEvent, testSendContext]);

  // The Design section's own preview iframe went with the section. The
  // composer's canvas already IS the live preview, rendering the sheet
  // straight from `design.theme`, so a second, smaller, staler copy of the
  // same render was the only thing `designPreviewHtml` ever existed for.

  function buildRecipientFilterPayload() {
    return {
      roles: [...selRoles],
      paymentStatuses: [...selPayment],
      delegationIds: [...selDelegations].filter(id => id !== INDEPENDENT_KEY),
      includeIndependents: selDelegations.has(INDEPENDENT_KEY),
      attendance: [...selAttendance],
      applicationStatuses: [...selStatus],
      aidStatuses: [...selAid],
      committeeIds: [...selCommittees],
      manualCount: manuallyAddedIds.size,
      excludedCount: excludedIds.size,
    };
  }

  /** Full restorable audience selection, filters re-resolve live, manual adds/exclusions restore by id. */
  function buildAudienceState(): SavedAudience {
    return {
      roles: [...selRoles],
      paymentStatuses: [...selPayment],
      delegationIds: [...selDelegations].filter(id => id !== INDEPENDENT_KEY),
      includeIndependents: selDelegations.has(INDEPENDENT_KEY),
      attendance: [...selAttendance],
      applicationStatuses: [...selStatus],
      aidStatuses: [...selAid],
      committeeIds: [...selCommittees],
      manualIds: [...manuallyAddedIds],
      excludedIds: [...excludedIds],
    };
  }

  // ── Builder open/close ────────────────────────────────────────────────────

  function resetAudience() {
    setSelRoles(new Set());
    setSelPayment(new Set());
    setSelDelegations(new Set());
    setSelCommittees(new Set());
    setSelAttendance(new Set());
    setSelStatus(new Set());
    setSelAid(new Set());
    setExcludedIds(new Set());
    setManuallyAddedIds(new Set());
    setManualSearch('');
    setAudienceRestored(false);
  }

  /** Restores a saved audience by id/value against CURRENT data, filters
   *  re-resolve naturally; manual adds/exclusions silently drop ids that no
   *  longer resolve to a live application. */
  function restoreAudience(saved: SavedAudience) {
    setSelRoles(new Set(saved.roles ?? []));
    setSelPayment(new Set(saved.paymentStatuses ?? []));
    const delegations = new Set(saved.delegationIds ?? []);
    if (saved.includeIndependents) delegations.add(INDEPENDENT_KEY);
    setSelDelegations(delegations);
    setSelCommittees(new Set(saved.committeeIds ?? []));
    setSelAttendance(new Set(saved.attendance ?? []));
    setSelStatus(new Set(saved.applicationStatuses ?? []));
    setSelAid(new Set(saved.aidStatuses ?? []));
    const liveIds = new Set(applications.map(a => a.id));
    setManuallyAddedIds(new Set((saved.manualIds ?? []).filter(id => liveIds.has(id))));
    setExcludedIds(new Set((saved.excludedIds ?? []).filter(id => liveIds.has(id))));
    setManualSearch('');
    const hasAnySelection =
      (saved.roles?.length ?? 0) > 0 || (saved.paymentStatuses?.length ?? 0) > 0 ||
      (saved.delegationIds?.length ?? 0) > 0 || saved.includeIndependents ||
      (saved.attendance?.length ?? 0) > 0 || (saved.applicationStatuses?.length ?? 0) > 0 ||
      (saved.aidStatuses?.length ?? 0) > 0 || (saved.committeeIds?.length ?? 0) > 0 ||
      (saved.manualIds?.length ?? 0) > 0 || (saved.excludedIds?.length ?? 0) > 0;
    setAudienceRestored(hasAnySelection);
  }

  /** Whether an email with no row of its own sends today. The chairs' Accepted
   *  email follows the general one until it is switched or written itself. */
  const sendsWithoutRow = useCallback((key: string) => (key === CHAIR_ACCEPTED_KEY
    ? templatesByEvent.get('application_accepted')?.enabled ?? true
    : sendsWithoutRowAlone(key)), [templatesByEvent]);

  /** The row whose words send for this email today: its own, or for chairs the
   *  organiser's own Accepted email until there is a chair version. */
  const sendingTemplate = useCallback((key: string): EmailTemplate | null => {
    const own = templatesByEvent.get(key);
    if (own || key !== CHAIR_ACCEPTED_KEY) return own ?? null;
    const general = templatesByEvent.get('application_accepted');
    return hasDraftContent(general) ? general ?? null : null;
  }, [templatesByEvent]);

  const openBuilderForEvent = useCallback((ev: EventDef) => {
    const existing = templatesByEvent.get(ev.key);
    // Nothing of their own yet: start from our default wording, so "Edit"
    // changes the email they already send instead of opening a blank page
    // (and "See it for real" previews something). Nothing is saved until
    // they change it (the autosave's not-an-edit guard below).
    const def = hasDraftContent(existing) ? null : getDefaultEventEmail(ev.key);
    const initialSubject = def ? def.subject : existing?.subject ?? '';
    const initialBlocks = def ? def.blocks.map(b => ({ ...b })) : normalizeBlocks(existing?.body_blocks, existing?.body ?? '');
    setBuilderFromDefault(!!def);
    setBuilderPairError('');
    setBuilderEventKey(ev.key);
    setBuilderTemplateId(existing?.id ?? null);
    setBuilderName(ev.label);
    setBuilderSubject(initialSubject);
    setBuilderBlocks(initialBlocks);
    resetAudience();
    setBuilderError('');
    clearErr('communications-builder');
    builderJustOpenedRef.current = true;
    builderInitialRef.current = JSON.stringify({ subject: initialSubject, blocks: initialBlocks });
    setPickerOpen(false);
    const saved = fromTemplateAttachments(existing?.attachments, new Set(attachSupport.docs.map(d => d.file_path ?? '')));
    autoAttachSavedRef.current = saved;
    builderAttachmentsRef.current = saved;
    setBuilderAttachments(saved);
    openingRef.current += 1;
    setBuilderOpen(true);
  }, [templatesByEvent, attachSupport.docs]);

  function openBuilderForAdHoc(template?: EmailTemplate) {
    setBuilderFromDefault(false);
    const initialSubject = template?.subject ?? '';
    // A NEW email opens with a headline and a line already in place (empty,
    // showing "Your headline" and "Write your message here"), so there is
    // somewhere to type the moment it opens. A saved email opens as saved.
    const initialBlocks: EmailBlock[] = template
      ? normalizeBlocks(template.body_blocks, template.body ?? '')
      : [{ type: 'paragraph', variant: 'heading', content: '' }, { type: 'paragraph', content: '' }];
    setBuilderEventKey(null);
    setBuilderTemplateId(template?.id ?? null);
    setBuilderName(template?.name ?? '');
    setBuilderSubject(initialSubject);
    setBuilderBlocks(initialBlocks);
    resetAudience();
    if (template?.audience) restoreAudience(template.audience);
    setBuilderError('');
    clearErr('communications-builder');
    builderJustOpenedRef.current = true;
    builderInitialRef.current = JSON.stringify({ subject: initialSubject, blocks: initialBlocks });
    setPickerOpen(false);
    // A saved template opens with its files (prompt 144).
    const savedFiles = template ? fromTemplateAttachments(template.attachments, new Set(attachSupport.docs.map(d => d.file_path ?? ''))) : [];
    autoAttachSavedRef.current = savedFiles;
    builderAttachmentsRef.current = savedFiles;
    setBuilderAttachments(savedFiles);
    openingRef.current += 1;
    setBuilderOpen(true);
  }

  /** Opens the editor pre-filled from a gallery seed — the same pre-fill path
   *  openBuilderForAdHoc uses, just fed static content instead of a DB row.
   *  Nothing persists until the first edit/save (the normal autosave flow). */
  function openBuilderForSeed(content: SeedContent) {
    setBuilderFromDefault(false);
    const initialBlocks = content.blocks.map(b => ({ ...b }));
    setBuilderEventKey(null);
    setBuilderTemplateId(null);
    setBuilderName(content.name);
    setBuilderSubject(content.subject);
    setBuilderBlocks(initialBlocks);
    builderInitialRef.current = JSON.stringify({ subject: content.subject, blocks: initialBlocks });
    resetAudience();
    if (content.audience) restoreAudience({ ...EMPTY_SAVED_AUDIENCE, ...content.audience });
    // The preset is a suggestion, not a restored save — the chips themselves
    // show what is selected, so the "Saved audience loaded" affordance stays off.
    setAudienceRestored(false);
    setBuilderError('');
    clearErr('communications-builder');
    builderJustOpenedRef.current = true;
    setPickerOpen(false);
    setBuilderAttachments([]);
    openingRef.current += 1;
    setBuilderOpen(true);
  }

  function openPicker() {
    setPickerOpen(true);
  }

  function closeBuilder() {
    setBuilderAttachments([]);
    setBuilderPairError('');
    setBuilderOpen(false);
  }

  // Deep link: ?event=<key> opens the Automatic-emails view with that event's
  // composer; ?inbox=<requestId> opens the Inbox on that thread (the target
  // of the 'request_received' email's button). The inbox band is the first
  // thing on the landing at every width now, and the thread reader replaces
  // the stack inside it, so selecting the thread is the whole job: no tab to
  // switch to, and nothing to scroll to either.
  useEffect(() => {
    if (loading || deepLinkHandled) return;
    setDeepLinkHandled(true);
    const inboxId = searchParams.get('inbox');
    if (inboxId) {
      setView('inbox');
      setSelectedRequestId(inboxId);
      return;
    }
    const ev = searchParams.get('event');
    // ?tab=questions | sent | automatic (prompt 140): the tab the organizer was
    // on, written on every switch, so a reload stays there. Unknown or missing:
    // the default (the inbox), as before.
    const tab = searchParams.get('tab');
    if (!ev && tab === 'sent') { setView('sent'); return; }
    if (!ev && tab === 'automatic') { setView('automatic'); return; }
    if (!ev && tab === 'questions') { setView('inbox'); return; }
    // ?view=automatic: the "Check templates" button of an email-issue notice (older links).
    if (!ev && searchParams.get('view') === 'automatic') { setView('automatic'); return; }
    // ?view=inbox | sent: the other screens of the redesign. ?view=announce (the old
    // Marketing screen) goes to the Store's Email Packs, in place (prompt 44).
    const v = searchParams.get('view');
    if (!ev && v === 'announce' && conference?.slug) { router.replace(`/manage/${conference.slug}/store?tab=marketing&open=email`); return; }
    if (!ev && (v === 'inbox' || v === 'sent')) { setView(v); return; }
    if (!ev) return;
    const def = EVENT_REGISTRY.find(e => e.key === ev);
    if (def) {
      setView('automatic');
      openBuilderForEvent(def);
    }
  }, [loading, deepLinkHandled, searchParams, openBuilderForEvent, router, conference?.slug]);

  /** A tab press: the view, and ?tab= in the URL in place (no request, no
   *  scroll, no new history entry; prompt 140). */
  function selectTab(t: MessagesTab) {
    setView(t === 'questions' ? 'inbox' : t);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', t);
      url.searchParams.delete('view');
      replaceUrlInPlace(url.pathname + url.search + url.hash);
    } catch { /* the view still changes */ }
  }

  // ── Builder mutations ─────────────────────────────────────────────────────

  function handleComposerChange(value: { subject: string; blocks: EmailBlock[] }) {
    setBuilderPairError('');
    setBuilderSubject(value.subject);
    setBuilderBlocks(value.blocks);
  }

  // Saves go one after another: Save pressed while the first autosave was still
  // creating the row used to create a second one.
  const savingRef = useRef<Promise<string | null>>(Promise.resolve(null));
  // The row each opening of the builder created, so a late save never lands in the next email opened.
  const openingRef = useRef(0);
  const createdIdsRef = useRef(new Map<number, string>());
  function persistTemplate(subject: string, blocks: EmailBlock[], opts: { silent: boolean }): Promise<string | null> {
    const opening = openingRef.current;
    const run = savingRef.current.catch(() => null).then(() => writeTemplate(subject, blocks, opts, opening));
    savingRef.current = run;
    return run;
  }

  /** Back: whatever was typed in the last moment is saved first. */
  function leaveBuilder() {
    if (JSON.stringify({ subject: builderSubject, blocks: builderBlocks }) !== builderInitialRef.current) {
      void persistTemplate(builderSubject, builderBlocks, { silent: true });
    }
    closeBuilder();
  }

  async function writeTemplate(subject: string, blocks: EmailBlock[], opts: { silent: boolean }, opening: number): Promise<string | null> {
    if (!conference || !session) return null;
    const templateId = builderTemplateId ?? createdIdsRef.current.get(opening) ?? null;
    const isAdHoc = builderEventKey === null;
    const eventDef = builderEventKey ? EVENT_REGISTRY.find(e => e.key === builderEventKey) : null;
    const name = isAdHoc ? builderName.trim() : (eventDef?.label ?? builderEventKey ?? '');
    if (isAdHoc && !name) { if (!opts.silent) notifyErr('Name is required.', 'communications-builder'); return null; }
    // `blocks.length === 0` was the old test, and an editor opened and left
    // alone holds ONE empty paragraph, so a blank email saved cleanly and then
    // sent as the organiser's own copy. The test is now whether there are
    // words in it.
    // Automatic emails (29 Sep 2026, after 64 DIMUN delegates got a blank
    // study guide email): half a template is refused, because it would send
    // one half blank; BOTH empty is allowed and means "use Gavelling's
    // default", stored exactly like turnOnDefaultEmail's stub ('' / '' / []).
    // A one-off broadcast has no default, so it still needs both.
    const hasSubject = !!subject.trim();
    const hasBody = blocksHaveContent(blocks);
    const useDefault = !isAdHoc && !hasSubject && !hasBody;
    if (!useDefault && (!hasSubject || !hasBody)) {
      if (!opts.silent) {
        if (isAdHoc) notifyErr('Add a subject and a message. An email with nothing in it is never sent.', 'communications-builder');
        else setBuilderPairError(TEMPLATE_PAIR_ERROR);
      }
      return null;
    }
    setBuilderPairError('');

    const supabase = getAuthedClient(session.access_token);
    const payload: Record<string, unknown> = {
      subject: useDefault ? '' : subject,
      body: useDefault ? '' : flattenBlocksToPlainText(blocks, conference),
      body_blocks: useDefault ? [] : blocks,
      name,
      updated_at: new Date().toISOString(),
    };
    if (isAdHoc) payload.audience = buildAudienceState();
    // Every template carries its attachments (automatic emails since prompt 133,
    // builder templates since prompt 144); removing every chip saves null.
    const autoAttach = attachSupport.enabled;
    const attachList = builderAttachmentsRef.current;
    if (autoAttach) payload.attachments = templateAttachments(attachList);
    const attachRefused = (error: unknown) => {
      // The row keeps its old attachments: show them again with the sentence.
      builderAttachmentsRef.current = autoAttachSavedRef.current;
      setBuilderAttachments(autoAttachSavedRef.current);
      const msg = error && typeof error === 'object' && 'message' in error ? String((error as { message?: unknown }).message ?? '') : '';
      notifyErr(plainOrFallback(msg, friendlyError(error, "Couldn't save the attachments. Please try again.")), 'communications-builder');
    };

    if (templateId) {
      // Read back (prompt 144): a row-counted write that returns what it holds.
      const { data: rows, error } = await supabase.from('email_templates').update(payload).eq('id', templateId).select('id, attachments');
      if (error || (autoAttach && (rows ?? []).length === 0)) {
        if (autoAttach) attachRefused(error);
        else if (!opts.silent) notifyErr(friendlyError(error, "Couldn't save this email. Please try again."), 'communications-builder');
        return null;
      }
      if (autoAttach) autoAttachSavedRef.current = attachList;
      void loadTemplates(); // silent background refresh, never blocks the builder
      return templateId;
    }

    const { data, error } = await supabase.from('email_templates').insert({
      conference_id: conference.id,
      event_key: builderEventKey,
      // `enabled` defaults to false in the database, which is right for almost
      // every event and wrong for the session join invite: an organiser who
      // writes that email has, by writing it, said they want delegates to get
      // their join code, and nothing sends it without a further explicit
      // action anyway. See DEFAULT_ENABLED_EVENTS in @/lib/emailEvents for why
      // this is one key and not the whole registry. Only on CREATE — an
      // existing row's on/off state is the organiser's, and the update branch
      // above never touches it.
      enabled: builderEventKey === CHAIR_ACCEPTED_KEY ? sendsWithoutRow(CHAIR_ACCEPTED_KEY) : newTemplateStartsEnabled(builderEventKey),
      // email_templates.delivery is read by nothing (prompt 144): an automatic
      // email sends whenever it is switched on. New rows say 'immediate'.
      delivery: 'immediate',
      ...payload,
    }).select('id').single();
    if (error) {
      if (autoAttach) attachRefused(error);
      else if (!opts.silent) notifyErr(friendlyError(error, "Couldn't save this email. Please try again."), 'communications-builder');
      return null;
    }
    if (autoAttach) autoAttachSavedRef.current = attachList;
    const newId = (data as { id: string }).id;
    createdIdsRef.current.set(opening, newId);
    if (openingRef.current === opening) setBuilderTemplateId(newId);
    void loadTemplates(); // silent background refresh, never blocks the builder
    return newId;
  }

  // Debounced autosave: silently persists body_blocks + the flattened body as the chair edits.
  useEffect(() => {
    if (!builderOpen) return;
    if (builderJustOpenedRef.current) { builderJustOpenedRef.current = false; return; }
    // Not-an-edit guard: skip while content still equals what the builder
    // opened with (see builderInitialRef) — the composer's mount echo, or a
    // seed browsed and abandoned, must not write a row.
    if (JSON.stringify({ subject: builderSubject, blocks: builderBlocks }) === builderInitialRef.current) return;
    const t = setTimeout(() => { persistTemplate(builderSubject, builderBlocks, { silent: true }); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builderSubject, builderBlocks, builderOpen]);

  // A template's attachments save as soon as they change (automatic emails since
  // prompt 133, builder templates since prompt 144), through the same template
  // save. Opened on our default wording and left as it was, an automatic email is
  // saved as the default stub ('' / '' / []) with them. A builder email not saved
  // yet keeps them until its first save, which writes them.
  useEffect(() => {
    if (!builderOpen || !attachSupport.enabled) return;
    if (builderEventKey === null && !builderTemplateId) return;
    const same = (a: EmailAttachment[], b: EmailAttachment[]) => a.map(x => `${x.bucket ?? ''}:${x.path}`).join('|') === b.map(x => `${x.bucket ?? ''}:${x.path}`).join('|');
    if (same(builderAttachments, autoAttachSavedRef.current)) return;
    const t = setTimeout(() => {
      const untouched = JSON.stringify({ subject: builderSubject, blocks: builderBlocks }) === builderInitialRef.current;
      if (untouched && builderFromDefault) void persistTemplate('', [], { silent: false });
      else void persistTemplate(builderSubject, builderBlocks, { silent: false });
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builderAttachments, builderOpen, builderEventKey, builderTemplateId, attachSupport.enabled]);

  async function handleSaveAndClose() {
    // Opened on our default wording and left as it was: save it exactly as a
    // blank builder always saved (both empty = "use Gavelling's default",
    // keeping the delivery choice), never our copy stored as theirs.
    const untouchedDefault = builderFromDefault && JSON.stringify({ subject: builderSubject, blocks: builderBlocks }) === builderInitialRef.current;
    setSavingTemplate(true);
    setBuilderError('');
    clearErr('communications-builder');
    const id = untouchedDefault
      ? await persistTemplate('', [], { silent: false })
      : await persistTemplate(builderSubject, builderBlocks, { silent: false });
    setSavingTemplate(false);
    if (id) {
      showFlash('ok', 'Template saved.');
      closeBuilder();
    }
  }

  // Toggling ON an event with no template row yet creates the stub (F:
  // three-state events), an awaited insert, busy-scoped to that row's
  // toggle. Toggling an existing row (either direction) stays the instant
  // optimistic flip.
  function handleToggleEnabled(ev: EventDef, template: EmailTemplate | undefined) {
    if (!session || !conference) return;

    if (!template) {
      if (togglingEventKeys.has(ev.key)) return;
      setTogglingEventKeys(s => new Set(s).add(ev.key));
      const supabase = getAuthedClient(session.access_token);
      // An essential confirmation with no row is already ON (it sends our
      // default), so the press means OFF: write the explicit off row.
      const turningOff = sendsWithoutRow(ev.key);
      (async () => {
        const res = turningOff
          ? await turnOffDefaultEmail(supabase, conference.id, ev.key)
          : await turnOnDefaultEmail(supabase, conference.id, ev.key);
        if (!res.ok) throw new UserFacingError(res.error ?? (turningOff ? 'Could not turn this off.' : 'Could not turn this on.'));
        if (turningOff && ev.key === 'allocation_assigned' && conference.allocation_email_auto !== false) {
          const { error: autoErr } = await supabase
            .from('conferences').update({ allocation_email_auto: false }).eq('id', conference.id);
          if (!autoErr) void refreshConferenceQuiet();
        }
        void loadTemplates();
      })()
        .catch((e: unknown) => {
          showFlash('err', friendlyError(e, turningOff ? 'Could not turn this off.' : 'Could not turn this on.'));
        })
        .finally(() => setTogglingEventKeys(s => { const next = new Set(s); next.delete(ev.key); return next; }));
      return;
    }

    const prev = template.enabled;
    const next = !prev;
    // Optimistic: flip the pill immediately; roll back only this row on failure.
    setTemplates(ts => ts.map(t => (t.id === template.id ? { ...t, enabled: next } : t)));
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { data: changed, error } = await supabase.from('email_templates').update({ enabled: next }).eq('id', template.id).select('id');
      if (error) throw error;
      if (!changed?.length) throw new UserFacingError('That switch was not saved. Refresh and try again.');
      // One state for allocation emails: "Sending automatically" on Allocations
      // can never sit beside a switched-off Allocation Assigned email (SISMUN,
      // 23 Sep 2026: 138 seated delegates never told). Turning the email off
      // here puts Allocations on manual release too. Going back to Automatic
      // leaves this email off and shows each seat without one (22 Dec 2026).
      if (!next && ev.key === 'allocation_assigned' && conference.allocation_email_auto !== false) {
        const { error: autoErr } = await supabase
          .from('conferences').update({ allocation_email_auto: false }).eq('id', conference.id);
        if (!autoErr) void refreshConferenceQuiet();
      }
    })().catch((e: unknown) => {
      setTemplates(ts => ts.map(t => (t.id === template.id ? { ...t, enabled: prev } : t)));
      showFlash('err', friendlyError(e, 'Could not update the notification toggle.'));
    });
  }

  // Same optimistic-flip-and-rollback shape as handleToggleEnabled, for the
  // three recurring-reminder controls (draft_reminder / payment_available
  // only — the database CHECK refuses recurring_enabled on any other event).
  function handleUpdateRecurring(
    template: EmailTemplate,
    patch: Partial<Pick<EmailTemplate, 'recurring_enabled' | 'recurring_interval_days' | 'recurring_max_sends'>>
  ) {
    if (!session) return;
    const prev = template;
    setTemplates(ts => ts.map(t => (t.id === template.id ? { ...t, ...patch } : t)));
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { data: changed, error } = await supabase.from('email_templates').update(patch).eq('id', template.id).select('id');
      if (error) throw error;
      if (!changed?.length) throw new UserFacingError('The reminder settings were not saved. Refresh and try again.');
    })().catch((e: unknown) => {
      setTemplates(ts => ts.map(t => (t.id === template.id ? prev : t)));
      showFlash('err', friendlyError(e, 'Could not update the reminder settings.'));
    });
  }

  async function handleDuplicateTemplate(t: EmailTemplate) {
    if (!conference || !session || duplicatingIds.has(t.id)) return;
    // Creation flow: the new row needs its real DB id (Edit/autosave target it),
    // so the insert stays awaited, busy-state on this row's Copy button only.
    setDuplicatingIds(prev => new Set(prev).add(t.id));
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase.from('email_templates').insert({
      conference_id: conference.id,
      event_key: null,
      name: `Copy of ${t.name}`,
      subject: t.subject,
      body: t.body,
      body_blocks: t.body_blocks,
      delivery: 'immediate',
      enabled: false,
      audience: t.audience,
      // A copy keeps its files (prompt 144).
      ...(t.attachments ? { attachments: t.attachments } : {}),
      updated_at: new Date().toISOString(),
    }).select('id, conference_id, event_key, name, subject, body, body_blocks, enabled, delivery, updated_at, audience, recurring_enabled, recurring_interval_days, recurring_max_sends, attachments').single();
    setDuplicatingIds(prev => { const nextSet = new Set(prev); nextSet.delete(t.id); return nextSet; });
    if (error || !data) { showFlash('err', friendlyError(error, 'Could not duplicate the template.')); return; }
    setTemplates(prev => [...prev, data as EmailTemplate]);
    showFlash('ok', 'Duplicated as a new draft.');
  }

  const allocationAuto = releasePending ?? conference?.allocation_email_auto ?? true;

  function handleToggleAllocationRelease(next: boolean) {
    if (!session || !conference || releasePending !== null) return;
    setReleasePending(next);
    const supabase = getAuthedClient(session.access_token);
    const templateOff = templatesByEvent.get('allocation_assigned')?.enabled === false;
    (async () => {
      const res = await saveAllocationEmailAuto(supabase, conference.id, next);
      if (!res.ok) { notifyErr('Could not change how allocation emails are sent.', 'communications'); return; }
      await refreshConferenceQuiet();
      notifyOk(allocationAutoSavedMessage(next, templateOff), 'communications');
    })()
      .catch(() => notifyErr('Could not change how allocation emails are sent.', 'communications'))
      .finally(() => setReleasePending(null));
  }

  async function handleDeleteTemplate(t: EmailTemplate) {
    if (!session || deletingIds.has(t.id)) return;
    const { confirmed } = await confirmDelete({
      title: 'Delete This Email?',
      body: <><b style={{ fontWeight: 800, color: '#1C1410' }}>{t.name}</b> will be deleted. This can&apos;t be undone</>,
      confirmLabel: 'Delete email',
      danger: true,
    });
    if (!confirmed) return;
    setDeletingIds(s => new Set(s).add(t.id));
    const snapshot = templates;
    setTemplates(ts => ts.filter(x => x.id !== t.id));
    const supabase = getAuthedClient(session.access_token);
    const { error } = await supabase.from('email_templates').delete().eq('id', t.id);
    setDeletingIds(s => { const next = new Set(s); next.delete(t.id); return next; });
    if (error) {
      setTemplates(snapshot);
      showFlash('err', friendlyError(error, "Couldn't delete this email. Please try again."));
      return;
    }
    showFlash('ok', 'Deleted.');
  }

  // The one and only mutator for themeDraft's user-facing controls, marks
  // this a real edit so the autosave effect below is allowed to fire.
  function patchTheme(patch: Partial<EmailTheme>) {
    themeTouchedRef.current = true;
    setThemeDraft(t => ({ ...t, ...patch }));
  }

  // Debounced autosave to conferences.email_theme, same pattern as the
  // builder's body autosave. renderEmailHtml reads the theme with
  // current-look defaults, so every send/preview path picks this up with no
  // content migration once it lands.
  //
  // Two independent guards keep the seeding effect from ever causing a
  // write: themeTouchedRef only flips inside patchTheme (a real control
  // interaction), and the deep-equal check below is a second line of
  // defense against saving a draft that already matches the DB. Either one
  // alone would be sufficient; both together mean this can't regress into
  // the reload loop even if one of them is ever bypassed.
  useEffect(() => {
    if (!conference || !session || !themeTouchedRef.current) return;
    if (JSON.stringify(themeDraft) === JSON.stringify(lastSavedThemeRef.current)) return;
    const t = setTimeout(async () => {
      setThemeSaving(true);
      setThemeError('');
      const supabase = getAuthedClient(session.access_token);
      const { error } = await supabase.from('conferences').update({ email_theme: themeDraft }).eq('id', conference.id);
      setThemeSaving(false);
      if (error) { setThemeError(friendlyError(error, "Couldn't save the email style. Please try again.")); return; }
      lastSavedThemeRef.current = themeDraft;
      setThemeSaved(true);
      setTimeout(() => setThemeSaved(false), 2000);
      // Quiet: swaps the conference row in without flipping the layout's
      // loading flag, a full refreshConference() here would unmount and
      // remount this entire page on every autosave.
      void refreshConferenceQuiet();
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeDraft]);

  function handleExcludeRecipient(id: string) {
    if (manuallyAddedIds.has(id)) {
      setManuallyAddedIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    } else {
      setExcludedIds(prev => new Set(prev).add(id));
    }
  }

  async function handleOpenSendConfirm() {
    if (!conference || !session || openingSend) return;
    setBuilderError('');
    clearErr('communications-builder');
    if (finalRecipients.length === 0) { notifyErr('No recipients selected.', 'communications-builder'); return; }
    if (attachProblem) { notifyErr(attachProblem, 'communications-builder'); return; }
    // Awaited on purpose: we must have the real template id + a validated save
    // before offering to send. Busy-state is scoped to the SEND button only.
    setOpeningSend(true);
    const id = await persistTemplate(builderSubject, builderBlocks, { silent: false });
    setOpeningSend(false);
    if (!id) return;
    setSendConfirmText('');
    setSameSend(null);
    setSendConfirmOpen(true);
  }

  async function handleConfirmSend() {
    // `sending` doubles as the double-send lock: while a send is in flight the
    // confirm button is busy AND re-entry is rejected here, so queueing the
    // same email twice is impossible.
    if (!conference || !session || !user || !builderTemplateId || sending) return;
    setSending(true);
    const supabase = getAuthedClient(session.access_token);
    const recipientFilterPayload = buildRecipientFilterPayload();

    // Does this send fit the allowance? Only when the cap is enforced; until
    // then the numbers are information and nothing blocks.
    const fresh = await readEmailAllowance(supabase, conference.id);
    if (fresh) setAllowance(fresh);
    if (fresh && emailsShort(fresh, finalRecipients.length)) {
      setBuilderError(emailsShortSentence(finalRecipients.length, fresh));
      setEmailsBlocked(true);
      setSending(false);
      setSendConfirmOpen(false);
      return;
    }
    setEmailsBlocked(false);

    // ONE send implementation: the shared queueAdHocEmail pipeline
    // (email_sends summary → per-recipient outbox rows → delivery trigger),
    // the same one the Applications bulk bar uses. The consent gate runs in
    // there through recipientAllowsCategory('marketing') — this page passes
    // the PRE-consent match list and lets the shared predicate drop
    // opt-outs, instead of reading notify_email_conferences itself. (The
    // sidebar's `finalRecipients` preview applies the same `!== false`
    // semantics, so the numbers agree; the shared path is authoritative.)
    const sendAttachments = builderEventKey === null && attachSupport.enabled ? builderAttachments : [];
    const result = await queueAdHocEmail(supabase, {
      conferenceId: conference.id,
      sentBy: user.id,
      subject: builderSubject,
      blocks: builderBlocks,
      applicationIds: matchedRecipients.map(a => a.id),
      recipientFilter: recipientFilterPayload,
      attachments: sendAttachments,
      sendAgain: !!sameSend,
    });
    // The same message to the same people: say so first, the next press sends it.
    if (result.sameAs) { setSameSend(result.sameAs); setSending(false); return; }

    if (result.error && result.attachmentRefused) {
      // The outbox trigger's own sentence about the files: shown in the page
      // like the allowance sentence, and the attachments stay to be fixed.
      setBuilderError(result.error);
      setEmailsBlocked(false);
      setSending(false);
      setSendConfirmOpen(false);
      return;
    }
    if (result.error) {
      // The database's own cap ("This conference has used its N emails…")
      // stays in the page: it carries the Get more emails button.
      const capped = isEmailAllowanceMessage(result.error);
      if (capped) setBuilderError(result.error);
      else notifyErr(result.error, 'communications-builder');
      setEmailsBlocked(capped);
      setSending(false);
      setSendConfirmOpen(false);
      return;
    }
    void readEmailAllowance(supabase, conference.id).then(a => { if (a) setAllowance(a); });
    if (result.queued === 0) {
      notifyErr(result.skippedUnresolved > 0
        ? `Nothing was sent. ${result.skippedUnresolved} recipient${result.skippedUnresolved === 1 ? ' is' : 's are'} missing ${result.unresolvedFields.map(unresolvedFieldLabel).join(', ')}, which this email uses.`
        : result.optedOut > 0
        ? `Nothing was sent. Every matched recipient (${result.optedOut}) has turned off conference announcements.`
        : 'Nothing was sent. No eligible recipients.', 'communications-builder');
      setSending(false);
      setSendConfirmOpen(false);
      return;
    }

    // Optimistic: History and the Outbox Pending medallion update instantly
    // from values we already know; the silent refetches below reconcile with
    // the server (delivery may already have drained some of the outbox).
    if (result.emailSendId) {
      const sentAtIso = new Date().toISOString();
      setEmailSends(prev => [{
        id: result.emailSendId!,
        subject: builderSubject,
        recipient_filter: recipientFilterPayload,
        recipient_count: result.queued,
        scheduled_at: null,
        sent_at: sentAtIso,
        status: 'sent' as const,
        created_at: sentAtIso,
        body_html: renderEmailHtml({ blocks: withDocumentsButton(builderBlocks, sendAttachments), conference, ctx: {} }),
      }, ...prev]);
    }

    setSending(false);
    setSendConfirmOpen(false);
    setSendConfirmText('');
    closeBuilder();
    showFlash('ok', `Queued ${result.queued} email${result.queued === 1 ? '' : 's'}, sending now.${result.skippedUnresolved > 0 ? ` ${result.skippedUnresolved} not sent, missing ${result.unresolvedFields.map(unresolvedFieldLabel).join(', ')}.` : ''}`);
    void loadTemplates();
    void loadEmailSends();
    void loadOutboxFeed();
  }

  /** Read once per email, when its people are first asked for. An automatic
   *  email is one day of one event, so its rows are found by template and day. */
  async function loadSentPeople(key: string) {
    if (!session || !conferenceId || (outboxBySend[key] && outboxBySend[key] !== 'error')) return;
    const group = key.startsWith('auto:') ? autoGroups.find(g => `auto:${g.key}` === key) : undefined;
    if (!key.startsWith('send:') && !group) return;
    setOutboxBySend(prev => ({ ...prev, [key]: 'loading' }));
    const db = getAuthedClient(session.access_token);
    const cols = 'id, recipient_email, status, error, sent_at, recipient_application_id, fallback_fields';
    const reads = group
      ? group.sources.map(src => readAllRows<OutboxDetailRow>((from, to) => {
          const next = new Date(`${group.day}T00:00:00Z`);
          next.setUTCDate(next.getUTCDate() + 1);
          const q = db.from('email_outbox').select(cols)
            .eq('conference_id', conferenceId).is('email_send_id', null)
            .gte('created_at', `${group.day}T00:00:00Z`).lt('created_at', next.toISOString());
          return (src.templateId ? q.eq('template_id', src.templateId) : q.is('template_id', null).eq('subject', src.subject ?? ''))
            .order('id').range(from, to);
        }))
      : [readAllRows<OutboxDetailRow>((from, to) =>
          db.from('email_outbox').select(cols).eq('email_send_id', key.slice(5)).order('id').range(from, to))];
    const res = await Promise.all(reads);
    setOutboxBySend(prev => ({ ...prev, [key]: res.some(x => x.error) ? 'error' : res.flatMap(x => x.data) }));
  }

  function showSentPeople(v: boolean) {
    setSentPeople(v);
    if (!sentKey) return;
    if (v) void loadSentPeople(sentKey); else void loadSentBody(sentKey);
  }

  function openSent(key: string, people = false) {
    setSentKey(key);
    setSentPeople(people);
    if (people) void loadSentPeople(key); else void loadSentBody(key);
  }

  /** "See who": the newest email that somebody did not get, opened on its people. */
  function seeFailed() {
    const hit = feedItems.find(i => (i.kind === 'auto' ? i.group.failed : splitBySendId.get(i.send.id)?.failed ?? 0) > 0);
    selectTab('sent');
    if (hit) openSent(hit.kind === 'auto' ? `auto:${hit.group.key}` : `send:${hit.send.id}`, true);
  }

  // ── "Explore emails" walkthrough ──────────────────────────────────────────
  //
  // The tour drives `setView` / `setMobileTab` between steps — no router
  // involvement at all. Each step's
  // `before()` puts the page into the state the step describes; the overlay
  // then waits for that step's `data-tutorial` target to exist before measuring
  // it, and falls back to a centred bubble if it never appears.

  const tourSteps: WalkthroughStep[] = useMemo(() => [
    {
      id: 'intro',
      image: OTTER_INTRO,
      text: (
        <>
          This is <strong>Communications</strong>, every email your conference sends, and every
          message it gets back. The <TourGreen>inbox</TourGreen> is first, because people waiting
          on a reply come before anything else; under it sit what needs{' '}
          <TourGreen>a look</TourGreen> and what is <TourGreen>going out soon</TourGreen>, and
          everything ever sent sits underneath those. Let me show you around.
        </>
      ),
    },
    {
      id: 'coming-up',
      targets: ['comms-coming-up'],
      radius: 16,
      before: () => { setView('home'); setSelectedRequestId(null); },
      text: (
        <>
          <TourGold>Coming up</TourGold> is what the system is about to do: emails draining,
          scheduled releases, reminders that are due, plus the occasional gold suggestion when
          something is waiting on you. Each card has one action; dismiss what you do not need.
        </>
      ),
    },
    {
      id: 'sent-feed',
      targets: ['comms-sent-feed'],
      radius: 16,
      before: () => { setView('home'); },
      text: (
        <>
          <TourGreen>Sent</TourGreen> is the full record, emails you wrote yourself AND the
          automatic ones the platform sent for you, with delivered/failed per recipient. Hit{' '}
          <TourGold>New email</TourGold> to pick a template or start blank, write with a live
          preview beside you, and choose exactly who gets it, all on one screen. The{' '}
          <strong>Design</strong> controls ride with the editor now, so the look every email
          inherits is set beside the email you are writing.
        </>
      ),
    },
    {
      id: 'inbox',
      targets: ['comms-inbox'],
      radius: 16,
      before: () => { setView('home'); setSelectedRequestId(null); },
      text: (
        <>
          <TourGold>Inbox</TourGold> is the other direction: questions and allocation swap
          requests from advisors, head delegates and delegates land here as threads. The two
          nobody has answered sit at the front and the rest stack away behind them; open{' '}
          <TourGold>All threads</TourGold> to search and filter the pile. Reply in place, and
          approve or decline a swap without leaving the page.
        </>
      ),
    },
    {
      id: 'automatic',
      targets: ['comms-automatic'],
      radius: 16,
      before: () => { setView('automatic'); },
      text: (
        <>
          <TourGold>Automatic Emails</TourGold> send themselves. Each is tied to a moment: an
          application accepted, a payment received, an allocation released, so people hear from
          you the second it happens. Turn one <TourGreen>on</TourGreen> and our default copy goes
          out; draft your own and it sends instead. Hundreds of emails you never write again.
        </>
      ),
    },
    {
      id: 'outro',
      image: OTTER_OUTRO,
      before: () => { setView('home'); },
      text: (
        <>
          That is the whole system. Turn a couple of <TourGreen>automatic emails</TourGreen> on
          and your conference starts writing its own. Come back any time. The tour lives under{' '}
          <strong>Take the tour</strong> in the header.
        </>
      ),
    },
  ], []);

  const [tourOpen, setTourOpen] = useState(false);

  // Auto-start once per browser for an organiser who has never seen it. The flag
  // is written in `closeTour` (i.e. on finish OR skip), never on open, so a
  // mis-click cannot burn it.
  useEffect(() => {
    if (!COMMS_TOUR_LIVE) return;
    if (loading || builderOpen || tourOpen) return;
    try {
      if (window.localStorage.getItem(COMMS_TOUR_SEEN_KEY) === '1') return;
    } catch {
      return; // private mode — never nag
    }
    setTourOpen(true);
    // Intentionally not depending on `tourOpen`: this must only ever fire on the
    // transition into a loaded page, not when the tour is dismissed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, builderOpen]);

  const closeTour = useCallback(() => {
    setTourOpen(false);
    try { window.localStorage.setItem(COMMS_TOUR_SEEN_KEY, '1'); } catch { /* private mode */ }
    stampEmailsExplored();
  }, [stampEmailsExplored]);

  if (!conference) return null;

  // ── Derived cadence: everything the "Coming up" rail knows ────────────────
  // There is no cadence data model; every card below is derived read-only from
  // state already on this page.


  const daysToStart = conference.start_date
    ? Math.ceil((new Date(conference.start_date + 'T00:00:00').getTime() - Date.now()) / 86400e3)
    : null;
  const hasAllocations = applications.some(a => a.assigned_committee_id && a.role !== 'chair');
  const joinInvitesSent = outboxFeed.some(
    r => r.template_id && templateById.get(r.template_id)?.event_key === 'session_join_invite'
  );
  const sessionCodesNudge = daysToStart !== null && daysToStart >= 0 && daysToStart <= 30 && hasAllocations && !joinInvitesSent;


  const eventDef = builderEventKey ? EVENT_REGISTRY.find(e => e.key === builderEventKey) ?? null : null;
  // Recipients whose copy would still carry a ⚠field⚠ marker (a {{country}}
  // for someone with no allocation). queueAdHocEmail refuses them whatever
  // happens here; this is what lets the dialog say so before the send.
  const unresolvedSummary = builderOpen
    ? summarizeUnresolved(
        builderSubject,
        builderBlocks,
        finalRecipients.map(a => ({ id: a.id, ctx: buildContext(a) })),
      )
    : { affectedIds: [], fields: [] };
  const unresolvedCount = unresolvedSummary.affectedIds.length;
  const sendableCount = finalRecipients.length - unresolvedCount;
  const requireTypedConfirm = sendableCount > 200;
  const confirmDisabled = requireTypedConfirm && sendConfirmText.trim().toUpperCase() !== 'SEND';
  // Attachments where the conference has them on: a one-off email (for that
  // send only) or an automatic email (saved with it, prompt 133).
  const attachOn = attachSupport.enabled;
  const attachAuto = builderEventKey !== null;
  const attachProblem = attachOn ? attachmentsProblem(builderAttachments) : null;
  const shownAttachments = attachOn ? builderAttachments : [];

  // ── Emails you sent ──────────────────────────────────────────────────────

  function renderRecipientRow(r: OutboxDetailRow) {
    const app = r.recipient_application_id ? appById.get(r.recipient_application_id) : undefined;
    const name = app?.profiles?.display_name ?? app?.invited_name ?? null;
    const word = OUTBOX_WORDS[r.status] ?? { text: r.status, ink: SOFT };
    const sentLabel = formatSentAt(r.sent_at);
    const failure = r.status === 'failed' && r.error ? friendlyDeliveryError(r.error, r.recipient_email) : null;
    const noFields = r.fallback_fields?.length ? joinFieldLabels([...r.fallback_fields].sort()) : null;
    return (
      <li key={r.id} className="flex items-start gap-3 py-2.5" style={{ fontFamily: OUTFIT }}>
        <PersonFace url={app?.profiles?.avatar_url} name={name ?? r.recipient_email} size={40} />
        <div className="min-w-0 flex-1">
          <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 15.5, fontWeight: 700, lineHeight: 1.3, color: '#1C1410' }}>
            <ProfileLink userId={app?.user_id} name={name}>{name ?? r.recipient_email ?? 'No email'}</ProfileLink>
          </p>
          {name && <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 14, lineHeight: 1.4, color: SOFT }}>{r.recipient_email ?? 'No email'}</p>}
          {failure && (
            <p className="[overflow-wrap:anywhere]" style={{ margin: '3px 0 0', fontSize: 14, lineHeight: 1.45, color: RED }}>
              {failure.text}{' '}
              {failure.fixable && (
                <Link
                  href={`/manage/${conference?.slug}/import?tab=imported${r.recipient_application_id ? `&fix=${r.recipient_application_id}` : ''}`}
                  className="font-bold underline underline-offset-4 rounded focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B6871F]"
                  style={{ color: '#1B3828' }}
                >
                  Fix it now
                </Link>
              )}
            </p>
          )}
          {noFields && <p style={{ margin: '3px 0 0', fontSize: 14, lineHeight: 1.45, color: RED }}>{`Got our default copy: no ${noFields} yet`}</p>}
        </div>
        <p className="flex-shrink-0 text-end" style={{ margin: 0, fontSize: 14, lineHeight: 1.4, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
          <b className="block" style={{ color: word.ink }}>{word.text}</b>
          {sentLabel}
        </p>
      </li>
    );
  }

  function recipientList(rows: OutboxDetailRow[]) {
    // Whoever did not get it comes first.
    const sorted = [...rows].sort((a, b) => Number(b.status === 'failed') - Number(a.status === 'failed'));
    return <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{sorted.map(renderRecipientRow)}</ul>;
  }

  const quiet = (text: string) => <p style={{ margin: '8px 0 0', fontFamily: OUTFIT, fontSize: 15, color: SOFT }}>{text}</p>;

  /** "412 delivered, 3 failed", or how many people when nothing is known per person. */
  function sentCounts(c: { delivered: number; failed: number; pending: number; held?: number } | undefined, people: number): React.ReactNode {
    const parts: React.ReactNode[] = [];
    if (c?.delivered) parts.push(<span key="d">{c.delivered.toLocaleString('en-GB')} delivered</span>);
    if (c?.failed) parts.push(<span key="f" style={{ color: RED }}>{c.failed.toLocaleString('en-GB')} failed</span>);
    if (c?.pending) parts.push(<span key="p">{c.pending.toLocaleString('en-GB')} sending</span>);
    if (c?.held) parts.push(<span key="h">{c.held.toLocaleString('en-GB')} paused</span>);
    if (parts.length === 0) return peopleCount(people);
    return parts.flatMap((x, i) => (i ? [', ', x] : [x]));
  }

  const sentItems: SentItem[] = [
    ...adhocTemplates.map(t => ({ key: `draft:${t.id}`, title: t.name || t.subject || '(No subject)', line: `Draft, edited ${shortDate(t.updated_at)}`, draft: true })),
    ...feedItems.map((i): SentItem => {
      if (i.kind === 'auto') {
        const g = i.group;
        return { key: `auto:${g.key}`, title: g.label, line: `Automatic, ${shortDate(g.latestAt)}, ${peopleCount(g.count)}`, problem: g.failed ? `${g.failed} failed` : null };
      }
      const e = i.send;
      const failed = splitBySendId.get(e.id)?.failed ?? 0;
      return {
        key: `send:${e.id}`, title: e.subject || '(No subject)',
        line: [e.status === 'scheduled' ? 'Scheduled' : e.status === 'draft' ? 'Not sent' : null, shortDate(i.at), e.recipient_count > 0 ? peopleCount(e.recipient_count) : null].filter(Boolean).join(', '),
        problem: failed ? `${failed} failed` : e.status === 'failed' ? 'not sent' : null,
      };
    }),
  ];

  function sentDetail(): SentDetail | null {
    if (!sentKey) return null;
    const rows = outboxBySend[sentKey];
    const people = !rows || rows === 'loading'
      ? <div className="animate-pulse flex flex-col gap-3 mt-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} style={{ height: 44, borderRadius: 12, backgroundColor: '#E8E6E1' }} />)}</div>
      : rows === 'error'
        ? <div className="flex flex-col items-start gap-3">{quiet('The list of people could not be loaded.')}<CrispButton tone="line" onClick={() => loadSentPeople(sentKey)}>Try again</CrispButton></div>
        : rows.length === 0 ? quiet('Nothing was recorded per person for this email.') : recipientList(rows);
    if (sentDraft) {
      const t = sentDraft;
      return {
        title: t.name || t.subject || '(No subject)',
        counts: t.subject || '(No subject)',
        about: `Draft, edited ${formatDate(t.updated_at)}`,
        preview: sentRender ? { state: 'html', content: sentRender } : null,
        people: null,
        actions: (
          <>
            <CrispButton onClick={() => openBuilderForAdHoc(t)}>Edit and send</CrispButton>
            <CrispButton tone="line" disabled={duplicatingIds.has(t.id)} onClick={() => handleDuplicateTemplate(t)}>Duplicate</CrispButton>
            <CrispButton tone="line" disabled={deletingIds.has(t.id)} onClick={() => handleDeleteTemplate(t)} style={{ color: RED }}>Delete</CrispButton>
          </>
        ),
      };
    }
    if (sentGroup) {
      const g = sentGroup;
      return {
        title: g.label,
        counts: sentCounts(g, g.count),
        about: `Automatic, ${formatDate(g.latestAt)}`,
        warning: g.fallback > 0
          ? `${g.fallback === 1 ? '1 person' : `${g.fallback} people`} got our default copy: your version uses ${joinFieldLabels([...g.fallbackFields].sort())}, which they do not have yet.`
          : null,
        preview: sentRender ? { state: 'html', content: sentRender } : null,
        previewNote: 'This is how the email looks today, with sample details',
        people,
      };
    }
    const email = emailSends.find(e => `send:${e.id}` === sentKey);
    if (!email) return null;
    const body = sentBodies[email.id];
    return {
      title: email.subject || '(No subject)',
      counts: sentCounts(splitBySendId.get(email.id), email.recipient_count),
      about: `${formatFilter(email.recipient_filter, societies, committees)}, ${email.sent_at ? `sent ${formatDate(email.sent_at)}` : formatDate(email.created_at)}`,
      preview: body === undefined || body === 'loading' ? { state: 'loading' }
        : body === 'error' ? { state: 'error' }
          : !body.html ? { state: 'missing' }
            : { state: looksLikeHtmlDoc(body.html) ? 'html' : 'text', content: body.html },
      people,
    };
  }

  // ── Inbox actions ────────────────────────────────────────────────────────

  function handleOpenThread(id: string) {
    setSelectedRequestId(id);
    setReplyText('');
    clearErr('communications-reply');
    clearErr('communications-swap');
    const req = inboxRequests.find(r => r.id === id);
    // Optimistic mark-read: the unread badge clears instantly. mark_request_seen
    // (SECURITY DEFINER) stamps organizer_seen_at, fire-and-forget on a FRESH
    // client (not a token captured in this closure at page mount) — separate
    // from the legacy seen_by_organizer flag below, which other pages
    // (DelegationsView's unseen-society tracking) and the sidebar's inbox
    // badge still read, so it's kept in sync too rather than replaced.
    setInboxRequests(prev => prev.map(r => (r.id === id ? { ...r, organizer_seen_at: new Date().toISOString() } : r)));
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const { error } = await supabase.rpc('mark_request_seen', { p_request_id: id });
      if (error) console.error('[communications] mark_request_seen failed:', error);
    })();
    if (!req || req.seen_by_organizer || !session) return;
    const supabase = getAuthedClient(session.access_token);
    setInboxRequests(prev => prev.map(r => (r.id === id ? { ...r, seen_by_organizer: true } : r)));
    (async () => {
      const { error } = await supabase.from('conference_requests').update({ seen_by_organizer: true }).eq('id', id);
      if (error) throw error;
    })().then(() => {
      // The sidebar's inbox badge counts seen_by_organizer=false rows and
      // only loads once on mount, so it needs an explicit nudge to refetch.
      window.dispatchEvent(new CustomEvent('gv-inbox-read-changed'));
    }).catch(() => {
      setInboxRequests(prev => prev.map(r => (r.id === id ? { ...r, seen_by_organizer: false } : r)));
      showFlash('err', 'Could not mark this thread as read.');
    });
  }


  // Reply posts regardless of whether the notification email drafts, a
  // missing/disabled 'request_reply' template just nudges via DraftNotice.

  function handleInboxReply() {
    if (!session || !conference || !selectedRequest || !replyText.trim()) return;
    const req = selectedRequest;
    const body = replyText.trim();
    const tempId = `temp-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const prevReq = { last_message_at: req.last_message_at, seen_by_organizer: req.seen_by_organizer };

    // Optimistic: the bubble appears and the input clears instantly. Clearing
    // the input is also the double-send lock, a second Enter/click has no
    // text, so the trim() guard above rejects it.
    setInboxMessages(prev => [...prev, {
      id: tempId, request_id: req.id, sender_user_id: user!.id, is_organizer: true, body, created_at: nowIso,
    }]);
    setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, last_message_at: nowIso, seen_by_organizer: true } : r)));
    setReplyText('');
    clearErr('communications-reply');

    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { error: msgError } = await supabase.from('conference_request_messages').insert({
        request_id: req.id,
        sender_user_id: user!.id,
        is_organizer: true,
        body,
      });
      if (msgError) throw msgError;
      const { error: reqError } = await supabase.from('conference_requests').update({
        last_message_at: new Date().toISOString(),
        seen_by_organizer: true,
      }).eq('id', req.id);
      if (reqError) throw reqError;

      if (req.application_id) {
        // Secondary effect: failure surfaces inline but never rolls back the
        // already-posted reply.
        try {
          const result = await queueEventEmail(supabase, conference.id, 'request_reply', [req.application_id], {
            request_subject: req.subject,
          });
          notifyIfNeeded(result, pushDraftNotice);
        } catch {
          notifyErr('Reply posted, but the notification email could not be queued.', 'communications-reply');
        }
      }

      // Silent refetch swaps the temp message for the real server row.
      void loadInbox();
      // The rail badge counts threads waiting on a reply: this one no longer is.
      window.dispatchEvent(new CustomEvent('gv-inbox-read-changed'));
    })().catch((e: unknown) => {
      // Rollback: remove only the optimistic bubble, restore this request's
      // prior fields, and put the draft back so the text isn't lost.
      setInboxMessages(prev => prev.filter(m => m.id !== tempId));
      setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, ...prevReq } : r)));
      setReplyText(cur => (cur ? cur : body));
      notifyErr(friendlyError(e, 'Could not send the reply.'), 'communications-reply');
    });
  }

  function handleCloseReopen(close: boolean) {
    if (!session || !selectedRequest) return;
    const req = selectedRequest;
    const prevReq = { status: req.status, seen_by_organizer: req.seen_by_organizer };
    const nextStatus = close ? 'closed' : 'open';

    // Optimistic: the chip flips and the modal closes instantly.
    setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, status: nextStatus, seen_by_organizer: true } : r)));
    setCloseConfirmOpen(false);

    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { error } = await supabase.from('conference_requests').update({
        status: nextStatus,
        seen_by_organizer: true,
      }).eq('id', req.id);
      if (error) throw error;
    })().catch((e: unknown) => {
      setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, ...prevReq } : r)));
      showFlash('err', friendlyError(e, `Could not ${close ? 'close' : 'reopen'} the thread.`));
    });
  }

  // Organizer-only: hard-deletes a thread and its messages. Participants
  // never see this action, they keep only close/reopen.
  async function handleDeleteThread() {
    if (!session || !selectedRequest || deletingThread) return;
    const req = selectedRequest;
    const { confirmed } = await confirmDelete({
      title: 'Delete This Thread?',
      body: 'The thread and every message in it are permanently deleted. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!confirmed) return;

    setDeletingThread(true);
    const supabase = getAuthedClient(session.access_token);
    const { error: msgError } = await supabase.from('conference_request_messages').delete().eq('request_id', req.id);
    if (msgError) { showFlash('err', friendlyError(msgError, "Couldn't delete this thread. Please try again.")); setDeletingThread(false); return; }
    const { error } = await supabase.from('conference_requests').delete().eq('id', req.id);
    setDeletingThread(false);
    if (error) { showFlash('err', friendlyError(error, "Couldn't delete this thread. Please try again.")); return; }

    setInboxRequests(prev => prev.filter(r => r.id !== req.id));
    setInboxMessages(prev => prev.filter(m => m.request_id !== req.id));
    setSelectedRequestId(null);
    showFlash('ok', 'Thread deleted.');
  }

  async function handleSwapDecision(approve: boolean) {
    if (!session || !conference || !selectedRequest || swapActing) return;
    const req = selectedRequest;
    const { app_a, app_b } = req.metadata;
    clearErr('communications-swap');
    const supabase = getAuthedClient(session.access_token);

    // A seat change (Request Reshuffling): one RPC makes or declines the change,
    // writes the decision message and closes the thread. Nothing else is written here.
    if (isMoveRequest(req.metadata)) {
      setSwapActing(true);
      try {
        const { data, error } = await supabase.rpc('respond_delegation_move_request', { p_request: req.id, p_approve: approve, p_note: null });
        if (error) { notifyErr(friendlyError(error, 'The decision could not be saved.'), 'communications-swap'); return; }
        const result = (data ?? {}) as { ok?: boolean; error?: string };
        if (result.ok !== true) { notifyErr(plainOrFallback(result.error, 'The decision could not be saved.'), 'communications-swap'); return; }
        setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, status: 'closed', last_message_at: new Date().toISOString(), seen_by_organizer: true } : r)));
        void loadInbox();
        window.dispatchEvent(new CustomEvent('gv-inbox-read-changed'));
      } catch (e) {
        notifyErr(friendlyError(e, 'The decision could not be saved.'), 'communications-swap');
      } finally {
        setSwapActing(false);
      }
      return;
    }

    if (approve) {
      // The swap itself is a server-computed RPC whose ok/error result gates
      // everything else, so it stays awaited, busy-state on the Approve/
      // Decline buttons only (swapActing).
      if (!app_a || !app_b) { notifyErr('This request is missing the application ids to swap.', 'communications-swap'); return; }
      setSwapActing(true);
      const { data, error } = await supabase.rpc('perform_delegation_swap', { p_app_a: app_a, p_app_b: app_b });
      if (error) { notifyErr(friendlyError(error, 'Could not perform the swap.'), 'communications-swap'); setSwapActing(false); return; }
      const result = data as { ok: boolean; error?: string };
      if (!result.ok) { notifyErr(plainOrFallback(result.error, 'Could not perform the swap.'), 'communications-swap'); setSwapActing(false); return; }
      setSwapActing(false);
    }

    // Optimistic: the decision message and CLOSED state appear instantly
    // (closing also hides the Approve/Decline buttons, which is the
    // double-click lock for the decline path).
    const decisionBody = approve ? 'Swap approved and applied.' : 'Swap declined.';
    const tempId = `temp-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const prevReq = { status: req.status, last_message_at: req.last_message_at, seen_by_organizer: req.seen_by_organizer };
    setInboxMessages(prev => [...prev, {
      id: tempId, request_id: req.id, sender_user_id: user!.id, is_organizer: true, body: decisionBody, created_at: nowIso,
    }]);
    setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, status: 'closed', last_message_at: nowIso, seen_by_organizer: true } : r)));

    (async () => {
      const { error: msgError } = await supabase.from('conference_request_messages').insert({
        request_id: req.id,
        sender_user_id: user!.id,
        is_organizer: true,
        body: decisionBody,
      });
      if (msgError) throw msgError;
      const { error: reqError } = await supabase.from('conference_requests').update({
        status: 'closed',
        last_message_at: new Date().toISOString(),
        seen_by_organizer: true,
      }).eq('id', req.id);
      if (reqError) throw reqError;

      // Consolidation: delegation_swap only fires on APPROVE. Nothing was
      // actually swapped on decline, so no swap email goes out for it. If the
      // organizer wants to notify a decline, the normal reply flow (request_reply)
      // carries that news instead.
      if (approve && app_a && app_b) {
        // Secondary effect: inline error, no rollback of the decision.
        try {
          const result = await queueEventEmail(supabase, conference.id, 'delegation_swap', [app_a, app_b]);
          notifyIfNeeded(result, pushDraftNotice);
        } catch {
          notifyErr('Decision recorded, but the notification email could not be queued.', 'communications-swap');
        }
      }

      void loadInbox();
      window.dispatchEvent(new CustomEvent('gv-inbox-read-changed'));
    })().catch((e: unknown) => {
      // Rollback the thread bookkeeping only, an approved swap itself (RPC)
      // has already been applied and is not undone here.
      setInboxMessages(prev => prev.filter(m => m.id !== tempId));
      setInboxRequests(prev => prev.map(r => (r.id === req.id ? { ...r, ...prevReq } : r)));
      notifyErr(friendlyError(e, 'Could not record the decision.'), 'communications-swap');
    });
  }

  /** Threads waiting on a reply: open, not a swap notice, newest message from
   *  the participant. The same rule as the rail badge (waitingOnReply.ts). */
  const waitingCount = inboxRequests.filter(r => r.status === 'open' && r.kind !== 'swap_notice' && waitingSince(r, inboxMessagesByRequest.get(r.id) ?? []) !== null).length;

  /** The repeat settings of a reminder email, one line under its switch,
   *  shown only while the email is on. Same writes as before
   *  (handleUpdateRecurring, clamped on blur). */
  function renderReminder(template: EmailTemplate) {
    // An unfinished application: two at most, then one by itself 3 days before applications close (Peter, 28 Dec 2026).
    const draft = template.event_key === 'draft_reminder';
    const most = draft ? 2 : 10;
    const numberStyle = {
      border: CARD_BORDER, backgroundColor: '#FFFFFF', color: '#1C1410', fontFamily: OUTFIT,
      width: 64, minHeight: 40, fontSize: 16, textAlign: 'center' as const,
    };
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2.5" style={{ fontFamily: OUTFIT, fontSize: 14, color: '#1C1410' }}>
        <span className="inline-flex items-center gap-2">
          <OnOffSwitch
            on={template.recurring_enabled}
            onChange={() => handleUpdateRecurring(template, { recurring_enabled: !template.recurring_enabled })}
            label={`Repeat this reminder: ${template.recurring_enabled ? 'on' : 'off'}`}
          />
          <span aria-hidden style={{ fontWeight: 600 }}>Repeat it</span>
        </span>
        {template.recurring_enabled && (
          <>
            <span>every</span>
            <input
              type="number"
              min={3}
              max={60}
              aria-label="Days between reminders"
              value={template.recurring_interval_days ?? 3}
              onChange={(e) => {
                const raw = e.target.value === '' ? null : Number(e.target.value);
                setTemplates(ts => ts.map(t => (t.id === template.id ? { ...t, recurring_interval_days: raw } : t)));
              }}
              onBlur={(e) => {
                const clamped = Math.min(60, Math.max(3, Math.round(Number(e.target.value)) || 3));
                handleUpdateRecurring(template, { recurring_interval_days: clamped });
              }}
              className="rounded-xl px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={numberStyle}
            />
            <span>days, up to</span>
            <input
              type="number"
              min={1}
              max={most}
              aria-label="Most reminders to send"
              value={Math.min(most, template.recurring_max_sends ?? 3)}
              onChange={(e) => {
                const raw = e.target.value === '' ? null : Number(e.target.value);
                setTemplates(ts => ts.map(t => (t.id === template.id ? { ...t, recurring_max_sends: raw } : t)));
              }}
              onBlur={(e) => {
                const clamped = Math.min(most, Math.max(1, Math.round(Number(e.target.value)) || Math.min(most, 3)));
                handleUpdateRecurring(template, { recurring_max_sends: clamped });
              }}
              className="rounded-xl px-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
              style={numberStyle}
            />
            <span>times</span>
            {draft && (template.recurring_max_sends ?? 2) > 1 && (
              <span className="basis-full" style={{ color: SOFT }}>And one last time, 3 days before applications close.</span>
            )}
          </>
        )}
      </div>
    );
  }

  // ── "Your messages": the Questions tab as a messages app (InboxSplit) ──
  function splitThreadOf(r: InboxRequest): SplitThread {
    const prof = inboxProfiles.get(r.user_id);
    const app = r.application_id ? appById.get(r.application_id) : undefined;
    const last = lastMessageOf(r.id);
    const meta = r.metadata as { source?: string; sender_label?: string; contact_email?: string } | null;
    const fromContactForm = meta?.source === 'contact_form';
    return {
      id: r.id,
      userId: r.user_id,
      name: prof?.display_name ?? app?.profiles?.display_name ?? app?.invited_name
        ?? (fromContactForm ? (meta?.sender_label ?? meta?.contact_email ?? 'Contact form') : 'Unknown'),
      avatarUrl: prof?.avatar_url ?? null,
      country: app?.assigned_country_name ?? null,
      subject: r.subject,
      kind: r.kind,
      status: r.status,
      waitingSince: waitingSince(r, inboxMessagesByRequest.get(r.id) ?? []),
      lastActivity: lastActivityOf(r),
      preview: last ? { mine: last.is_organizer, body: last.body } : null,
      unread: unreadCountOf(r) > 0,
      fromContactForm,
    };
  }
  const splitThreads = inboxRequests.map(splitThreadOf);
  const splitSelected = selectedRequest ? splitThreads.find(t => t.id === selectedRequest.id) ?? null : null;
  const splitDetail: SplitDetail | null = selectedRequest ? (() => {
    const req = selectedRequest;
    const app = req.application_id ? appById.get(req.application_id) : undefined;
    const role = app?.role ?? inboxRoles.get(req.user_id);
    const committee = app?.assigned_committee ? (app.assigned_committee.abbreviation || app.assigned_committee.name) : null;
    const roleLine = [role ? roleLabel(role) : null, committee, app?.assigned_country_name ?? null].filter(Boolean).join(' · ');
    const meta = req.metadata as { sender_label?: string; contact_email?: string } | null;
    const isSwap = req.kind === 'swap_request' || req.kind === 'swap_notice';
    return {
      roleLine,
      applicationHref: req.application_id ? `/manage/${conference.slug}/applications?app=${encodeURIComponent(req.application_id)}` : null,
      messages: selectedMessages.map(m => ({
        id: m.id,
        mine: m.is_organizer,
        senderName: m.is_organizer ? 'You'
          : m.sender_user_id ? (inboxProfiles.get(m.sender_user_id)?.display_name ?? 'Participant')
          : `${meta?.sender_label ?? meta?.contact_email ?? 'Contact form'} (unverified)`,
        senderUserId: m.sender_user_id,
        showSender: !m.is_organizer && m.sender_user_id !== req.user_id,
        body: m.body,
        createdAt: m.created_at,
      })),
      swap: isSwap ? {
        lines: isMoveRequest(req.metadata)
          ? [`${req.metadata.member ?? 'Member'}: ${typeof req.metadata.before === 'string' ? req.metadata.before : 'Not set'} → ${typeof req.metadata.after === 'string' ? req.metadata.after : 'Not set'}`]
          : [
            `${req.metadata.member_a ?? 'Member A'}: ${swapSide(req.metadata.before, 'a') ?? 'Not set'} → ${swapSide(req.metadata.after, 'a') ?? 'Not set'}`,
            `${req.metadata.member_b ?? 'Member B'}: ${swapSide(req.metadata.before, 'b') ?? 'Not set'} → ${swapSide(req.metadata.after, 'b') ?? 'Not set'}`,
          ],
        canDecide: req.kind === 'swap_request' && req.status === 'open',
        isChange: isMoveRequest(req.metadata),
      } : null,
    };
  })() : null;
  const messagesTab: MessagesTab = view === 'sent' ? 'sent' : view === 'automatic' ? 'automatic' : 'questions';

  // Grouped by the participant's journey (automaticEmails.ts). The always-on
  // reminders that chase an invite are folded into that invite's row.
  const automaticRow = (ev: EventDef): AutoRow => {
    const template = templatesByEvent.get(ev.key);
    const on = ev.functional ? true : template ? template.enabled : sendsWithoutRow(ev.key);
    const copy = EVENT_COPY[ev.key as EventKey];
    const followUps = (EVENT_REGISTRY as readonly EventDef[])
      .filter(r => REMINDER_OF[r.key as EventKey] === ev.key)
      .map(r => ({ key: r.key, label: EVENT_COPY[r.key as EventKey]?.name ?? r.label }));
    return {
      key: ev.key,
      label: copy?.name ?? ev.label,
      when: copy?.when ?? ev.description,
      alwaysOn: !!ev.functional,
      on,
      toggling: togglingEventKeys.has(ev.key),
      ownWording: templateHasContent(template),
      reminder: ev.recurring && template?.enabled ? renderReminder(template) : undefined,
      // The Allocation tab's own release setting, shown here too (prompt 145).
      manualRelease: ev.key === 'allocation_assigned' && conference?.allocation_email_auto === false,
      followUps: followUps.length ? followUps : undefined,
      // The thumbnail is the preview pop-up's own render (eventEmailPreview.ts),
      // drawn only once the card is on screen. Reads nothing, writes nothing.
      thumbHtml: () => eventEmailHtml(
        eventEmailSource({ eventKey: ev.key, template: sendingTemplate(ev.key), functional: !!ev.functional }),
        ev.key, conference, testSendContext,
      ),
      thumbKey: [
        template?.enabled ?? '', template?.subject ?? '', template?.body?.length ?? 0, sendingTemplate(ev.key)?.body?.length ?? 0,
        JSON.stringify(template?.body_blocks ?? null).length, JSON.stringify(conference.email_theme ?? null),
        conference.logo_url ?? '', conference.banner_url ?? '',
      ].join('|'),
    };
  };
  const automaticGroups: AutoGroup[] = JOURNEY.map(title => ({
    title,
    rows: (EVENT_REGISTRY as readonly EventDef[])
      .filter(e => EVENT_JOURNEY[e.key as EventKey] === title && !REMINDER_OF[e.key as EventKey] && automaticEventListed(e.key))
      .map(automaticRow),
  })).filter(g => g.rows.length > 0);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className={'gv-page'}>


      {/* Emails the database refused to send because they were empty
          (29 Sep 2026). Danger colour, the server's sentence, Check templates
          opens the Automatic emails view here. */}
      {!builderOpen && (
        <EmailIssuesNotice
          conferenceId={conference.id}
          slug={conference.slug}
          onCheckTemplates={() => { setView('automatic'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
        />
      )}

      {/* The builder's own header carries BACK, the name and SAVE now. Drawing
          them here as well cost ~142px above the paper, which is exactly the
          space the email was being cut off by. */}
      {!builderOpen && (
        <DraftNoticeList
          notices={draftNotices}
          conferenceSlug={conference.slug}
          onDismiss={dismissDraftNotice}
          onTurnOn={async (eventKey) => {
            if (!session) return;
            const supabase = getAuthedClient(session.access_token);
            await turnOnDefaultEmail(supabase, conference.id, eventKey);
            void loadTemplates();
          }}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MAIN VIEW — one landing (Coming up · Sent · Inbox), plus the
          Automatic-emails registry one click away. No tabs on the first
          screen; below 1024px the inbox column becomes its own tab.
      ════════════════════════════════════════════════════════════════════════ */}
      {!builderOpen && loading && (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} />
        </div>
      )}

      {/* ═══ "YOUR MESSAGES": the title, the three tabs, Write an email and the
          one slim line of things that need the organiser ═══ */}
      {!builderOpen && !loading && (
        <MessagesHeader
          tab={messagesTab}
          onTab={selectTab}
          waitingCount={waitingCount}
          onWrite={openPicker}
          marketingHref={`/manage/${conference.slug}/store?tab=marketing&open=email`}
          failedCount={failedTotal}
          onSeeFailed={seeFailed}
          sessionCodesHint={sessionCodesNudge && railCardVisible('session-codes') ? `The conference starts ${daysToStart === 0 ? 'today' : `in ${daysToStart} day${daysToStart === 1 ? '' : 's'}`} and delegates do not have their session codes yet.` : null}
          onSessionCodes={() => {
            const def = EVENT_REGISTRY.find(e => e.key === 'session_join_invite');
            if (def) { setView('automatic'); openBuilderForEvent(def); }
          }}
          onDismissSessionCodes={() => dismissRailCard('session-codes')}
        />
      )}

      {/* ═══ AUTOMATIC EMAILS: a plain list of switches (AutomaticEmailsList) ═══ */}
      {!builderOpen && !loading && view === 'automatic' && (
        <AutomaticEmailsList
          groups={automaticGroups}
          alwaysSent={ALWAYS_ON_EMAILS}
          accent={resolveEmailTheme(conference.email_theme).accentColor}
          acronym={conference.acronym}
          onToggle={(key) => {
            const ev = EVENT_REGISTRY.find(e => e.key === key);
            if (!ev || togglingEventKeys.has(key)) return;
            handleToggleEnabled(ev, templatesByEvent.get(key));
          }}
          onPreview={(key) => { setPreviewForceDefault(false); setPreviewDefaultKey(key); }}
          onEdit={(key) => {
            const ev = EVENT_REGISTRY.find(e => e.key === key);
            if (ev) openBuilderForEvent(ev);
          }}
        />
      )}

      {/* The new-email picker is a MODAL now, not a view: it overlays the
          landing rather than replacing it, so backing out costs one Escape
          and never re-mounts the feed behind it. */}
      {pickerOpen && !builderOpen && (
        <NewEmailModal
          onClose={() => setPickerOpen(false)}
          onPick={seed => openBuilderForSeed(seed.content)}
          onCustom={() => openBuilderForAdHoc()}
          reach={seedReach}
        />
      )}

      {/* ═══ QUESTIONS: questions and swap requests as a messages app ═══ */}
      {!builderOpen && !loading && (view === 'home' || view === 'inbox') && (
        <InboxSplit
          threads={splitThreads}
          selected={splitSelected}
          detail={splitDetail}
          search={inboxSearch}
          onSearch={setInboxSearch}
          onOpen={handleOpenThread}
          onBack={() => setSelectedRequestId(null)}
          replyText={replyText}
          onReplyText={setReplyText}
          onReply={handleInboxReply}
          onMarkDone={() => setCloseConfirmOpen(true)}
          onReopen={() => handleCloseReopen(false)}
          onDelete={handleDeleteThread}
          deleting={deletingThread}
          onSwap={handleSwapDecision}
          swapActing={swapActing}
          onWrite={openPicker}
        >
          {closeConfirmOpen && selectedRequest && (
            <ConfirmModal
              title="Mark This as Done?"
              body="They will see it as closed. You can reopen it later."
              confirmLabel="Mark as done"
              onConfirm={() => handleCloseReopen(true)}
              onCancel={() => setCloseConfirmOpen(false)}
            />
          )}
        </InboxSplit>
      )}

      {/* ═══ SENT: drafts, then everything that went out, beside the chosen email ═══ */}
      {!builderOpen && !loading && view === 'sent' && (
        <SentSplit
          items={sentItems}
          openKey={sentKey}
          detail={sentDetail()}
          showPeople={sentPeople}
          onShowPeople={showSentPeople}
          onOpen={key => openSent(key)}
          onBack={() => setSentKey(null)}
          onRetry={() => { if (sentKey) void loadSentBody(sentKey); }}
          onWrite={openPicker}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          BUILDER
      ════════════════════════════════════════════════════════════════════════ */}
      {builderOpen && (
        <div>
          {builderPairError && (
            <p
              role="alert"
              className="flex items-start gap-2 text-sm mb-4"
              style={{ color: '#8B2020', fontFamily: OUTFIT, fontWeight: 600, maxWidth: 620 }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
              {builderPairError}
            </p>
          )}
          {builderError && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-xl px-4 py-3 mb-4 text-sm"
              style={{ backgroundColor: 'rgba(182,135,31,0.08)', border: '1px solid rgba(182,135,31,0.2)', color: GOLD_INK, fontFamily: OUTFIT }}
            >
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span className="flex-1" style={{ minWidth: 200 }}>{builderError}</span>
              {emailsBlocked && conference && (
                <GetMoreEmails
                  conferenceId={conference.id}
                  compact
                  onBought={(a) => { if (a) setAllowance(a); setBuilderError(''); setEmailsBlocked(false); }}
                />
              )}
            </div>
          )}

          {/* Switched on with nothing written in it. The row still sends, our
              default copy rather than theirs, and an organiser looking at an
              empty editor has no way of knowing that. Quiet, permanent while
              it is true, and never shown for an event that is off or for a
              one-off broadcast, which has no default to fall back to. */}
          {builderEventKey !== null && builderFromDefault && JSON.stringify({ subject: builderSubject, blocks: builderBlocks }) === builderInitialRef.current && (
            <p
              className="flex items-start gap-2 text-sm leading-relaxed mb-4"
              style={{ color: SOFT, fontFamily: OUTFIT, maxWidth: 620, textWrap: 'pretty' }}
            >
              <Info size={14} style={{ flexShrink: 0, marginTop: 3 }} />
              <span>This is our wording. Change anything and your version is sent instead.</span>
            </p>
          )}
          {builderEventKey !== null && !builderFromDefault && templatesByEvent.get(builderEventKey)?.enabled && !blocksHaveContent(builderBlocks) && (
            <p
              className="flex items-start gap-2 text-xs leading-relaxed mb-4"
              style={{ color: SOFT, fontFamily: OUTFIT, maxWidth: 620, textWrap: 'pretty' }}
            >
              <Info size={13} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                This email is switched on but has nothing written in it, so it uses Gavelling&apos;s default.
                Write your own subject and message here and they replace ours.{' '}
                <button
                  type="button"
                  onClick={() => { setPreviewForceDefault(true); setPreviewDefaultKey(builderEventKey); }}
                  className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded"
                  style={{ background: 'none', border: 'none', padding: 0, color: '#1B3828', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer', font: 'inherit' }}
                >
                  Preview default
                </button>
              </span>
            </p>
          )}

          {/* Event templates share this builder but have NO audience step —
              their audience is fixed by the event. About + the delivery radio
              ride above the editor instead of in a sidebar. */}
          {builderEventKey !== null && (
            <div className="rounded-2xl px-5 py-4 mb-4 flex flex-col md:flex-row md:items-start gap-x-6 gap-y-3" style={PANEL}>
              <div className="flex-1 min-w-0" style={{ fontFamily: OUTFIT }}>
                <p style={{ color: '#1C1410', fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>
                  {EVENT_COPY[builderEventKey as EventKey]?.name ?? getEventLabel(builderEventKey)}
                </p>
                <p style={{ color: SOFT, fontSize: 14, lineHeight: 1.5, marginTop: 2, maxWidth: 680, textWrap: 'pretty' }}>
                  {eventDef?.description}
                  {builderEventKey !== CHAIR_ACCEPTED_KEY && emailReaders(builderEventKey).length > 1 && (
                    builderEventKey === 'application_accepted'
                      ? ' Chairs have their own Accepted email.'
                      : ' Our wording has a version for chairs and one for your team. Once you write your own, everyone gets yours.'
                  )}
                </p>
              </div>
              {builderEventKey === 'allocation_assigned' && conference && (
                <div className="flex-shrink-0" style={{ minWidth: 220, maxWidth: 300 }}>
                  <p className="font-semibold text-sm mb-2" style={{ color: '#1C1410', fontFamily: OUTFIT }}>Release</p>
                  <span className="flex items-center gap-2" role="group" aria-label="Allocation email release mode">
                    <PillToggle value={allocationAuto} onChange={handleToggleAllocationRelease} size="sm" disabled={releasePending !== null} />
                    <span
                      onClick={() => { if (releasePending === null) handleToggleAllocationRelease(!allocationAuto); }}
                      style={{
                        fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, userSelect: 'none',
                        color: allocationAuto ? '#1B3828' : NEU.amber,
                        cursor: releasePending !== null ? 'wait' : 'pointer',
                      }}
                    >
                      {allocationAuto ? (templatesByEvent.get('allocation_assigned')?.enabled === false ? 'Showing allocations automatically, no email' : 'Sending automatically') : 'Manual release'}
                    </span>
                  </span>
                  {!allocationAuto && (
                    <p className="text-xs mt-2" style={{ color: SOFT, fontFamily: OUTFIT, lineHeight: 1.5, textWrap: 'pretty' }}>
                      Allocation emails go out when you release them from the{' '}
                      <Link href={`/manage/${conference.slug}/allocations`} style={{ color: '#1B3828', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>Allocations tab</Link>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <EmailComposer
              key={builderTemplateId ?? builderEventKey ?? 'new-adhoc'}
              /* BACK, the name and SAVE live in the composer's own header strip
                 so the paper starts as high as it can. `onNameChange` is
                 deliberately undefined for event templates: those are named by
                 the event, not by the organiser, and the field is then not
                 rendered at all. */
              backSlot={(
                <button
                  onClick={leaveBuilder}
                  className="text-sm font-semibold focus:outline-none transition-colors"
                  style={{ color: SOFT, backgroundColor: 'transparent', border: 'none', fontFamily: OUTFIT }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#1C1410'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = SOFT; }}
                >
                  ← Back
                </button>
              )}
              actionsSlot={(
                <button
                  onClick={handleSaveAndClose}
                  disabled={savingTemplate}
                  className="rounded-xl py-2 px-4 text-sm font-bold focus:outline-none transition-colors disabled:opacity-60"
                  style={{ border: `1px solid ${BORDER}`, color: '#1C1410', backgroundColor: 'transparent', fontFamily: OUTFIT }}
                  onMouseEnter={e => { if (!savingTemplate) (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.04)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                >
                  {savingTemplate ? 'Saving…' : 'Save'}
                </button>
              )}
              name={builderName}
              onNameChange={builderEventKey === null ? setBuilderName : undefined}
              conference={conference}
              conferenceId={conference.id}
              eventKey={builderEventKey}
              initialSubject={builderSubject}
              initialBlocks={builderBlocks}
              previewCandidates={previewCandidates}
              onChange={handleComposerChange}
              testSendContext={testSendContext}
              unresolvedRecipients={{ affected: unresolvedCount, total: finalRecipients.length, fields: unresolvedSummary.fields }}
              accessToken={session?.access_token ?? null}
              organizerEmail={profile?.email ?? null}
              /* THE EMAIL THEME, handed to the composer's Design rail.

                 It used to be the last fold of the LANDING page, under the
                 Sent feed, so the one place you could see what a colour did
                 and the one place you could change it were never on screen
                 together, and it sat inside the history band, which is not
                 what a theme is.

                 The controls themselves live in `email/DesignPanel`; this is
                 the whole handover. The STATE deliberately does not move: the
                 draft, the `themeTouchedRef` / `lastSavedThemeRef` guards and
                 the debounced write into `conferences.email_theme` only hold
                 their invariants while they sit together, so the panel is a
                 controlled view and this page stays the single writer.

                 `hasBanner` is a fact about the conference, not the draft: with
                 no banner image the renderer falls back to the solid bar
                 whatever `headerStyle` says, and the panel says so rather than
                 offering a choice with nothing behind it. */
              design={{
                theme: themeDraft,
                onPatch: patchTheme,
                saving: themeSaving,
                saved: themeSaved,
                error: themeError || null,
                hasBanner: !!conference.banner_url,
              }}
              /* The sending column (right): "who gets it" on top, Send at its
                 foot, the free-email count under Send. The header keeps BACK
                 and SAVE, which are about the draft; sending is about the
                 audience. */
              sendSlot={builderEventKey === null ? (
                <SendButton
                  block
                  onClick={handleOpenSendConfirm}
                  disabled={sending || openingSend || finalRecipients.length === 0 || !!attachProblem}
                  count={finalRecipients.length}
                  busy={sending ? 'Queueing…' : openingSend ? 'Saving…' : null}
                />
              ) : undefined}
              sendingNote={allowance && conference ? (
                <Link href={`/manage/${conference.slug}/store`} className="text-xs" style={{ color: '#1B3828', fontFamily: OUTFIT, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  {emailsUsedLine(allowance)}
                </Link>
              ) : undefined}
              attachmentsSlot={attachOn ? (
                <EmailAttachments
                  conferenceId={conference.id}
                  docs={attachSupport.docs}
                  guides={attachSupport.guides}
                  value={builderAttachments}
                  onChange={setBuilderAttachments}
                  sentLine={attachAuto ? 'Sent as attachments with every one of these emails' : undefined}
                />
              ) : undefined}
              previewFooter={shownAttachments.length > 0 ? <AttachmentChipsReadOnly value={shownAttachments} line={attachAuto ? 'Sent as attachments with every one of these emails' : undefined} /> : undefined}
              testAttachments={shownAttachments.length > 0 && !attachProblem ? shownAttachments : undefined}
              reachSlot={builderEventKey === null ? (
                <AudienceReach
                  sections={audienceSections}
                  onToggle={toggleAudience}
                  onClearSection={clearAudienceSection}
                  onClearAll={resetAudience}
                  dots={audienceDots}
                  reachCount={finalRecipients.length}
                  optedOutCount={optedOutCount}
                  groups={reachGroups}
                  manualQuery={manualSearch}
                  onManualQuery={setManualSearch}
                  manualMatches={reachManualMatches}
                  onAddPerson={id => {
                    setManuallyAddedIds(prev => new Set(prev).add(id));
                    setManualSearch('');
                  }}
                  onRemovePerson={handleExcludeRecipient}
                  manualAddedCount={manuallyAddedIds.size}
                  excludedCount={excludedIds.size}
                  restored={audienceRestored}
                />
              ) : undefined}
            />
        </div>
      )}

      {/* Send confirmation */}
      {sendConfirmOpen && (
        <ConfirmModal
          title={unresolvedCount > 0 ? 'Some Recipients Are Missing Details' : 'Send This Email?'}
          body={
            <div className="flex flex-col gap-2">
              <p><strong>{builderName || eventDef?.label || '(untitled)'}</strong></p>
              {/* WHO, answered where it is asked: the count, the same sentence
                  as the sending column, and the whole list to scroll and
                  search. (It used to be a "See who gets it" button beside the
                  email; the confirmation is the moment anybody checks.) */}
              <p className="flex items-baseline gap-1.5 flex-wrap" style={{ color: '#1C1410' }}>
                <span style={{ fontSize: 24, fontWeight: 900, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{finalRecipients.length.toLocaleString()}</span>
                <span style={{ fontWeight: 700 }}>{finalRecipients.length === 1 ? 'person' : 'people'}</span>
              </p>
              {builderEventKey === null && (
                <p style={{ color: SOFT, textWrap: 'pretty' }}>
                  {describeAudience(audienceSections, manuallyAddedIds.size, excludedIds.size)}
                </p>
              )}
              <div
                onKeyDown={e => {
                  // The list's search box must never send: the modal's own
                  // Enter-to-confirm listens on the window, so Enter typed
                  // here is stopped before it gets there.
                  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); }
                }}
              >
                <RecipientRoster groups={reachGroups} reachCount={finalRecipients.length} wide={false} listMaxHeight={240} />
              </div>
              {shownAttachments.length > 0 && <AttachmentChipsReadOnly value={shownAttachments} />}
              {unresolvedCount > 0 && (
                <div role="alert" className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'rgba(139,32,32,0.08)', border: '1px solid rgba(139,32,32,0.35)' }}>
                  <p className="font-semibold" style={{ color: '#8B2020' }}>
                    {unresolvedCount === finalRecipients.length
                      ? `Nobody here has every detail this email uses.`
                      : `${unresolvedCount} of ${finalRecipients.length} recipients are missing details this email uses.`}
                  </p>
                  <p className="text-xs mt-1" style={{ color: '#6B2A1E' }}>
                    Missing: {unresolvedSummary.fields.map(f => `${f.label} (${f.count})`).join(', ')}.
                    {' '}Their email would show a blank marker such as &ldquo;⚠{unresolvedSummary.fields[0]?.key ?? 'country'}⚠&rdquo; instead, so they will not be sent this email.
                    {unresolvedCount === finalRecipients.length
                      ? ' Assign them first, or remove those fields from the email.'
                      : ` Send to the ${sendableCount} with complete details, or cancel and fix the data first.`}
                  </p>
                </div>
              )}
              {sameSend && (
                <div role="alert" className="rounded-xl px-3 py-2.5" style={{ backgroundColor: 'rgba(201,154,46,0.14)', border: '1px solid rgba(201,154,46,0.6)' }}>
                  <p className="font-semibold" style={{ color: '#5A3E06' }}>{sameSendSentence(sameSend)}</p>
                </div>
              )}
              {requireTypedConfirm && (
                <div className="mt-1">
                  <label className="block text-xs font-semibold mb-1" style={{ color: '#1C1410' }}>
                    Type SEND to confirm sending to {sendableCount} people
                  </label>
                  <input
                    autoFocus
                    value={sendConfirmText}
                    onChange={e => setSendConfirmText(e.target.value)}
                    placeholder="SEND"
                    className="w-full rounded-xl px-3 py-2 text-sm focus:outline-none"
                    style={{ border: `1px solid ${BORDER}`, color: '#1C1410', backgroundColor: '#FFFFFF', fontFamily: OUTFIT }}
                  />
                </div>
              )}
            </div>
          }
          width={460}
          confirmLabel={sending ? 'Sending' : sameSend ? 'Send it again' : unresolvedCount > 0 ? `Send to ${sendableCount}` : 'Send'}
          cancelLabel="Cancel"
          loading={sending}
          confirmDisabled={confirmDisabled || sendableCount === 0 || !!attachProblem}
          onConfirm={handleConfirmSend}
          onCancel={() => { if (!sending) setSendConfirmOpen(false); }}
        />
      )}
      {deleteConfirmModal}
      {previewDefaultKey && (
        <DefaultEmailPreviewModal
          eventKey={previewDefaultKey}
          eventLabel={EVENT_COPY[previewDefaultKey as EventKey]?.name ?? getEventLabel(previewDefaultKey)}
          template={sendingTemplate(previewDefaultKey)}
          functional={!!(EVENT_REGISTRY as readonly EventDef[]).find(e => e.key === previewDefaultKey)?.functional}
          forceDefault={previewForceDefault}
          onEdit={(EVENT_REGISTRY as readonly EventDef[]).some(e => e.key === previewDefaultKey && !e.functional) && !(builderOpen && builderEventKey === previewDefaultKey) ? () => {
            const ev = EVENT_REGISTRY.find(e => e.key === previewDefaultKey);
            setPreviewDefaultKey(null);
            if (ev) openBuilderForEvent(ev);
          } : undefined}
          conference={conference}
          conferenceId={conference.id}
          previewCandidates={previewCandidates}
          accessToken={session?.access_token ?? null}
          organizerEmail={profile?.email ?? null}
          testSendContext={testSendContext}
          onClose={() => setPreviewDefaultKey(null)}
        />
      )}

      {COMMS_TOUR_LIVE && tourOpen && !builderOpen && (
        <GuidedWalkthrough
          steps={tourSteps}
          onClose={closeTour}
          label="Explore emails walkthrough"
        />
      )}
    </div>
  );
}

export default function CommunicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="gv-page flex justify-center">
          <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} />
        </div>
      }
    >
      <CommunicationsPageInner />
    </Suspense>
  );
}
