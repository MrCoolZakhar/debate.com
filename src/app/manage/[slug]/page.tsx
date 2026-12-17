'use client';

import { FoundersWelcome } from '@/components/conferences/FoundersWelcome';
import EmailIssuesNotice from '@/components/conferences/EmailIssuesNotice';
import CreateOutcomeNotice from './CreateOutcomeNotice';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { notifyOk } from '@/lib/appNotify';
import { notify } from '@/lib/sessionNotifications';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Building2, Rocket, Mail, Gavel, UsersRound, UserPlus, Wallet, Palette, Store as StoreIcon, Briefcase,
  Inbox, Globe2, CheckCircle2, AlertCircle, ArrowRight,
  Activity, UserRoundCheck, MapPin, RotateCcw,
} from 'lucide-react';
import SponsorListRow from './SponsorListRow';
import { useManage } from '@/app/manage/[slug]/layout';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import { formatFee } from '@/lib/utils';
import { LogoDisc } from '@/components/LogoDisc';
import Avatar from '@/components/Avatar';
import ProfileLink from '@/components/ProfileLink';
import {
  NeuCard, NeuInset, NeuIconDisc, NeuProgress, NeuRing,
  NeuChecklistRow, Emoji3D, NEU, NEU_GRADIENTS, OUTFIT, EASE,
} from '@/components/neu';
import Portal from '@/components/Portal';
import DecorativeBleed from '@/components/DecorativeBleed';
import ParticipantsChart, { toCumulativeSeries } from '@/components/conferences/ParticipantsChart';
import ApplicantsDial from '@/components/conferences/ApplicantsDial';
import { applicationsByRole, INVITE_ROLE_LABEL, type ChairInviteRow } from '@/components/conferences/InviteAcceptance';
import TrafficSourcesCard from '@/components/conferences/TrafficSourcesCard';
import UntoldSeatsRow from './UntoldSeatsRow';
import PrioRowsScroll from './PrioRowsScroll';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { BENTO_BORDER, BENTO_WASH_FOREST } from '@/components/conferences/bento';
import { conferencePaymentsReady } from '@/lib/payments';
import { hasExploredEmails } from '@/lib/emailsExplored';
import { hasVisitedOrganiserPage } from '@/lib/organiserVisits';
import { roleWindowState } from '@/lib/applicationWindow';
import { getConferenceIntent, intentRank } from '@/lib/conferenceIntent';
import { outstandingPledgedSpots } from '@/lib/pledgedSpots';
import { useConferenceMoney } from '@/lib/conferenceMoney';
import RevenueReadout from '@/components/conferences/RevenueReadout';
import { fetchDelegatePrices, TBD_PRICE, type DelegatePrice } from '@/lib/publicFees';
import { supabase } from '@/lib/supabase';
import { ShareLinkRow, ShareHero } from '@/components/conferences/ShareConferenceLink';
import { DASH_CSS, UnallocatedBadge, useDialSize } from '@/components/conferences/dashboardLayout';
import LaunchDashboard, { LAUNCH_TRACK_LIVE, LaunchSkeleton } from './_launch/LaunchDashboard';
import { useScrollLock } from '@/hooks/useScrollLock';
import VerifiedCheck, { minutesToCheckmarkLabel } from '@/components/VerifiedCheck';
import PublishModal from './PublishModal';
import { CircleFlag } from '@/components/CircleFlag';
import { CommitteeDisc, committeeEmblemSrc, committeeShort } from '@/app/manage/[slug]/applications/delegations/kit';


// ── First-delegate share modal ─────────────────────────────────────────────
// House recipe for "Get your first delegate": copy the public conference
// link, plus an Instagram-story prompt with a pre-written caption.

function ShareModal({
  conference,
  onClose,
}: {
  conference: { slug: string; full_name: string; acronym: string };
  onClose: () => void;
}) {
  // Modal: freeze the dashboard behind it.
  useScrollLock(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://gavelling.com';
  const publicUrl = `${origin}/conferences/${conference.slug}`;
  const caption = `Applications for ${conference.full_name} are open! Apply as a delegate here ↓\n${publicUrl}`;

  async function copy(text: string, setFlag: (v: boolean) => void) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API unavailable (http / permissions), fall back silently.
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setFlag(true);
    setTimeout(() => setFlag(false), 2000);
  }

  return (
    <Portal><div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl p-7"
        style={{ backgroundColor: NEU.surface, boxShadow: NEU.out }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-1.5">
          <Emoji3D name="Megaphone" size={30} fallback={UserPlus} fallbackColor={NEU.forest} />
          <h2 className="font-black text-xl" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
            Get your first delegate
          </h2>
        </div>
        <p className="text-sm mb-5" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
          Share your conference page. Anyone who opens it can apply as a delegate.
        </p>

        {/* Public link + copy */}
        <p style={{ fontFamily: OUTFIT, fontSize: 10, fontWeight: 800, letterSpacing: '0.14em', color: NEU.deepGold, marginBottom: 6 }}>
          YOUR PUBLIC LINK
        </p>
        <div className="flex items-center gap-2 mb-5">
          <NeuInset className="flex-1 min-w-0" style={{ padding: '9px 12px', borderRadius: 12 }}>
            <p className="[overflow-wrap:anywhere]" title={publicUrl} style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.ink, lineHeight: 1.35 }}>
              {publicUrl}
            </p>
          </NeuInset>
          <button
            onClick={() => copy(publicUrl, setCopiedLink)}
            className="flex-shrink-0 rounded-xl py-2.5 px-4 font-bold text-xs transition-colors focus:outline-none gv-lift"
            style={{
              backgroundColor: copiedLink ? '#3D7A52' : '#1B3828',
              color: NEU.gold, fontFamily: OUTFIT,
              border: 'none', cursor: 'pointer',
            }}
            onMouseEnter={(e) => { if (!copiedLink) (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
            onMouseLeave={(e) => { if (!copiedLink) (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
          >
            {copiedLink ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Instagram story prompt */}
        <div className="rounded-xl p-4 mb-5" style={{ border: '1.5px solid rgba(182,135,31,0.35)', backgroundColor: 'rgba(238,217,138,0.14)' }}>
          <div className="flex items-center gap-2 mb-2">
            <Emoji3D name="Camera with flash" size={20} fallback={ArrowRight} fallbackColor={NEU.deepGold} />
            <p style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 900, letterSpacing: '0.08em', color: NEU.ink }}>
              SHARE TO YOUR STORY
            </p>
          </div>
          <p
            className="rounded-lg p-2.5 mb-2.5"
            style={{
              fontFamily: OUTFIT, fontSize: 12, color: NEU.ink, lineHeight: 1.45,
              backgroundColor: 'color-mix(in srgb, var(--gv-main) 4%, var(--gv-surface))', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gv-main) 10%, transparent)', whiteSpace: 'pre-line', wordBreak: 'break-word',
            }}
          >
            {caption}
          </p>
          <div className="flex items-center justify-between gap-3">
            <p style={{ fontFamily: OUTFIT, fontSize: 10.5, color: NEU.muted, lineHeight: 1.4 }}>
              Paste the link into your story&apos;s link sticker.
            </p>
            <button
              onClick={() => copy(caption, setCopiedCaption)}
              className="flex-shrink-0 rounded-xl py-2 px-3.5 font-bold text-xs transition-colors focus:outline-none"
              style={{
                backgroundColor: 'transparent',
                color: copiedCaption ? '#3D7A52' : NEU.deepGold,
                border: `1.5px solid ${copiedCaption ? '#3D7A52' : 'rgba(182,135,31,0.5)'}`,
                fontFamily: OUTFIT, cursor: 'pointer',
              }}
            >
              {copiedCaption ? 'Caption copied' : 'Copy caption'}
            </button>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full rounded-xl py-2.5 font-bold text-sm transition-colors focus:outline-none"
          style={{ border: '1.5px solid #DDD4C0', color: NEU.ink, backgroundColor: 'transparent', fontFamily: OUTFIT, cursor: 'pointer' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#1B3828'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = '#DDD4C0'; }}
        >
          Done
        </button>
      </div>
    </div></Portal>
  );
}

// ── Application row shape ─────────────────────────────────────────────────
// The dashboard's one raw feed of applications. It used to also serve a
// hand-rolled revenue bar chart (with its own 24H/7D/30D/ALL bucketing
// helpers); that chart and its bucketing were removed on request, so this is
// now read only by ParticipantsChart's cumulative roll and the dial counts.

interface AppRow {
  submitted_at: string;
  status: string;
  payment_status: string | null;
  role: string;
  society_id: string | null;
  /** Pledge columns, so the headline can count a delegation's spots as the
   *  people they are. Arithmetic lives in src/lib/pledgedSpots.ts. */
  id: string;
  pledge_type: string | null;
  spots_pledged: number | null;
  advisors_pledged: number | null;
  /** Null for an imported / invited applicant who has not claimed the invite
   *  yet (claim_import_invite writes it). Read only as "is there an account";
   *  the dial counts on it (src/components/conferences/InviteAcceptance.ts). */
  user_id: string | null;
}

// ── Unallocated delegates ──────────────────────────────────────────────────
// A red count badge beside the applicants heading now (UnallocatedBadge in
// src/components/conferences/dashboardLayout.tsx). The full-width amber tile
// that used to sit here was the biggest single block of dead space on a
// laptop screen (owner, 21 Sep 2026).

// The old PipelineCell / "Delegates" pipeline card and the Applications +
// Accepted stat tiles were deleted here, not misplaced: the rewritten
// ApplicantsDial printed Applications / Accepted / Assigned / Paid in its key
// (it shows applied and accepted per role against the expected head count since 23 Sep 2026), so those cards were the same four numbers a third
// and fourth time. Removing them is most of what bought the single screen.

// ── Dashboard data shape ───────────────────────────────────────────────────

interface DashData {
  apps: AppRow[];
  allocated: number;
  /**
   * `conference_allocations.created_at` for every allocation, newest or oldest
   * order irrelevant. The dashboard used to take a head-only COUNT here, which
   * is enough for a tile but gives the Assigned series no timestamps to plot —
   * ParticipantsChart needs the actual instants. `allocated` is now derived
   * from this array's length, so the two can never disagree.
   */
  allocatedAt: (string | null)[];
  committees: { id: string; chair_user_ids: string[] | null; committee_country_slots?: { delegation_size: number | null }[] | null }[];
  organizerCount: number;
  enabledEmailCount: number;
  /**
   * Committee ids with a still-pending chair invite. A dais with an invite out
   * counts as staffed for the set-up checklist — the organiser has done their
   * part; the rest is up to the invitee.
   */
  pendingChairInviteCommitteeIds: string[];
  /** Pending co-organizer invites — one is enough to clear the secretariat row. */
  pendingOrganizerInvites: number;
  /** Pending and accepted chair invites (status + the invitee's account, never
   *  the email), for the invite-acceptance card. */
  chairInvites: ChairInviteRow[];
  /** Every role's switch and window, for the "Launch applications" row. */
  roleConfigs: { role: string; is_enabled: boolean; applications_open_at: string | null; applications_close_at: string | null }[];
}

// ── Recent activity feed ───────────────────────────────────────────────────
// The dashboard above shows the STATE of the conference (how many accepted,
// paid, allocated). This bottom strip shows its MOMENTUM: a live "what just
// happened" timeline built from the timestamps that already exist on
// applications (submitted / paid / checked-in / resubmitted) and allocations.

type ActivityKind = 'application' | 'payment' | 'checkin' | 'resubmit' | 'allocation'
  | 'accepted' | 'rejected' | 'decision';

/**
 * Organiser decisions, keyed by the status the row LANDED on. The word is what
 * the feed prints, so it reads as an outcome rather than a database value.
 * A status missing from this map produces no row at all — better silent than
 * a line nobody can parse.
 *
 * 'checked-in' is absent on purpose: check-in has its own event (checked_in_at)
 * and nothing writes decided_at for it. 'assigned' is here for chair seatings,
 * but is suppressed below whenever an allocation event already tells it better.
 */
const DECISION_WORD: Record<string, string> = {
  accepted: 'accepted',
  rejected: 'rejected',
  waitlisted: 'waitlisted',
  assigned: 'assigned',
  withdrawn: 'withdrawn',
  submitted: 'reopened for review',
};

function decisionKind(status: string): ActivityKind {
  return status === 'accepted' ? 'accepted' : status === 'rejected' ? 'rejected' : 'decision';
}

export interface ActivityEvent {
  key: string;
  ts: number;
  kind: ActivityKind;
  name: string;
  detail?: string;
  /**
   * The person the row is ABOUT. Carried so the full-list modal can show their
   * profile picture beside the sentence; the compact card deliberately does
   * not, because it already prints an event-kind disc and an actor chip in a
   * 34%-wide column and a third face per row would crowd both out.
   *
   * `id` is null for an invited-but-unclaimed applicant (no account yet) and
   * for a delegation-level allocation — in both cases there is no profile and
   * ProfileLink correctly renders the name unlinked.
   */
  subject?: { id: string | null; avatarUrl: string | null };
  /**
   * The ORGANISER who performed the action, when one is recorded and they are
   * not the subject of the row themselves. Self-service events (a delegate
   * applying, paying, resubmitting) never carry one — nor do rows written
   * before applications.checked_in_by / conference_allocations.assigned_by
   * existed, which are all null. Absent → the row renders exactly as before.
   */
  actor?: { id: string; name: string; avatarUrl: string | null };
  /** An allocation's seat: drawn as the ROUND flag and the committee emblem
   *  beside their names (owner, 21 Oct 2026), never a rectangle. */
  seat?: {
    countryCode: string | null;
    countryName: string | null;
    committee: { name: string; abbreviation: string | null; logoUrl: string | null } | null;
  };
}

/** "France in DISEC" with France's round flag and DISEC's emblem inline. */
function SeatMention({ seat }: { seat: NonNullable<ActivityEvent['seat']> }) {
  const flag = seat.countryName ? (
    <span className="inline-flex items-center gap-1" style={{ verticalAlign: 'middle' }}>
      <CircleFlag code={seat.countryCode} country={seat.countryName} label={seat.countryName} size={15} decorative />
      <span style={{ color: NEU.ink, fontWeight: 600 }}>{seat.countryName}</span>
    </span>
  ) : null;
  const committee = seat.committee ? (
    <span className="inline-flex items-center gap-1" style={{ verticalAlign: 'middle' }} title={seat.committee.name}>
      <CommitteeDisc src={committeeEmblemSrc(seat.committee.logoUrl, seat.committee.name, seat.committee.abbreviation)} size={15} />
      <span style={{ color: NEU.ink, fontWeight: 600 }}>{committeeShort(seat.committee.name, seat.committee.abbreviation)}</span>
    </span>
  ) : null;
  return <>{flag}{flag && committee ? ' in ' : ''}{committee}</>;
}

const ACTIVITY_META: Record<ActivityKind, { icon: typeof Inbox; gradient: [string, string]; verb: string }> = {
  application: { icon: Inbox,          gradient: NEU_GRADIENTS.forest, verb: 'applied' },
  payment:     { icon: Wallet,         gradient: NEU_GRADIENTS.green,  verb: 'paid' },
  checkin:     { icon: UserRoundCheck, gradient: NEU_GRADIENTS.sage,   verb: 'checked in' },
  resubmit:    { icon: RotateCcw,      gradient: NEU_GRADIENTS.amber,  verb: 'resubmitted' },
  allocation:  { icon: MapPin,         gradient: NEU_GRADIENTS.gold,   verb: 'allocated' },
  accepted:    { icon: CheckCircle2,   gradient: NEU_GRADIENTS.green,  verb: 'accepted' },
  // Shares amber with resubmit; the AlertCircle glyph is what separates them.
  rejected:    { icon: AlertCircle,    gradient: NEU_GRADIENTS.amber,  verb: 'rejected' },
  decision:    { icon: Gavel,          gradient: NEU_GRADIENTS.forest, verb: 'decided' },
};

/** Compact relative time: "just now", "5m", "3h", "2d", "3w". */
function timeAgo(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return `${Math.round(d / 7)}w ago`;
}

function roleWord(role: string): string {
  const map: Record<string, string> = {
    delegate: 'Delegate', 'head-delegate': 'Head delegate', chair: 'Chair',
    'faculty-advisor': 'Faculty advisor', observer: 'Observer', secretariat: 'Secretariat', staff: 'Staff',
  };
  return map[role] ?? String(role ?? '').replace(/-/g, ' ');
}

/**
 * How many rows the dashboard card itself paints. The rest of the feed lives
 * one click away in ActivityModal — the state is one array either way, so this
 * is a display cap, not a fetch cap.
 */
const ACTIVITY_INLINE_LIMIT = 8;

/** Absolute stamp for the modal, where there is room to be exact. */
function activityStamp(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function ActivityLine({ ev, now }: { ev: ActivityEvent; now: number }) {
  const meta = ACTIVITY_META[ev.kind];
  // Every sentence LEADS with the subject's name. The feed now lives in the
  // narrower left column beside the actor chip, so the line truncates far
  // sooner than it used to — "New delegate application from Alice" lost the
  // only word that mattered. Name first survives any truncation.
  const label =
    ev.kind === 'application' ? <><b style={{ color: NEU.ink }}>{ev.name}</b> applied{ev.detail ? ` as ${ev.detail}` : ''}</>
    : ev.kind === 'payment'   ? <><b style={{ color: NEU.ink }}>{ev.name}</b> paid{ev.detail ? ` ${ev.detail}` : ''}</>
    : ev.kind === 'checkin'   ? <><b style={{ color: NEU.ink }}>{ev.name}</b> checked in</>
    : ev.kind === 'resubmit'  ? <><b style={{ color: NEU.ink }}>{ev.name}</b> edited and resubmitted their application</>
    : ev.kind === 'accepted'  ? <><b style={{ color: NEU.ink }}>{ev.name}</b> was accepted</>
    : ev.kind === 'rejected'  ? <><b style={{ color: NEU.ink }}>{ev.name}</b> was rejected</>
    : ev.kind === 'decision'  ? <><b style={{ color: NEU.ink }}>{ev.name}</b> was {ev.detail}</>
    : ev.seat                 ? <><b style={{ color: NEU.ink }}>{ev.name}</b> allocated to <SeatMention seat={ev.seat} /></>
    :                           <><b style={{ color: NEU.ink }}>{ev.name}</b> allocated{ev.detail ? ` to ${ev.detail}` : ''}</>;
  // The same sentence as plain text, so a line cut short by the card still
  // carries its full wording (and the whole name) as a tooltip.
  const labelText =
    ev.kind === 'application' ? `${ev.name} applied${ev.detail ? ` as ${ev.detail}` : ''}`
    : ev.kind === 'payment'   ? `${ev.name} paid${ev.detail ? ` ${ev.detail}` : ''}`
    : ev.kind === 'checkin'   ? `${ev.name} checked in`
    : ev.kind === 'resubmit'  ? `${ev.name} edited and resubmitted their application`
    : ev.kind === 'accepted'  ? `${ev.name} was accepted`
    : ev.kind === 'rejected'  ? `${ev.name} was rejected`
    : ev.kind === 'decision'  ? `${ev.name} was ${ev.detail}`
    :                           `${ev.name} allocated${ev.detail ? ` to ${ev.detail}` : ''}`;
  return (
    <div className="flex items-center gap-2.5 flex-shrink-0">
      <NeuIconDisc gradient={meta.gradient} icon={meta.icon} size={26} />
      <p className="flex-1 min-w-0 [overflow-wrap:anywhere]" title={labelText} style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.muted, lineHeight: 1.3 }}>
        {label}
      </p>
      {/* Who did it. Only rendered for organiser actions on someone ELSE's
          row, so the common "you accepted them" case stays quiet. Logical
          gap/flex only, so it mirrors cleanly in RTL. */}
      {ev.actor && (
        <ProfileLink
          userId={ev.actor.id}
          name={ev.actor.name}
          /* `nested`: the whole card is a role="button" with an onClick that
             opens the full-list modal, so without this, clicking the actor
             would open BOTH their CV and the modal. The card is a div rather
             than a <button> precisely so this anchor is legal inside it. */
          nested
          className="flex items-center gap-1.5 flex-shrink-0 max-w-[38%]"
        >
          <Avatar url={ev.actor.avatarUrl} name={ev.actor.name} size={18} />
          <span className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: NEU.muted, lineHeight: 1.2 }}>
            {ev.actor.name}
          </span>
        </ProfileLink>
      )}
      <span className="flex-shrink-0" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
        {timeAgo(ev.ts, now)}
      </span>
    </div>
  );
}

/**
 * The feed now sits under the set-up checklist and CLAIMS the leftover height
 * of the left column (`flex: 1`), which is what removes the void that used to
 * open up beside the taller right column. The list itself scrolls inside the
 * card, so a busy conference never lengthens the page — the dashboard stays
 * one screen no matter how much has just happened.
 */
export function RecentActivity({ events, now, fill = false }: {
  events: ActivityEvent[];
  now: number;
  /** Paint every row, as many as the column's height shows (the rest scroll
   *  inside the card), instead of leaving a gap under eight. The dashboard
   *  always passes it: the gap showed whenever the priorities card was short,
   *  most of all once every priority was done. */
  fill?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const [hovered, setHovered] = useState(false);
  // Nothing to expand into: an empty feed opens an empty modal, which is a
  // dead end rather than a disclosure. The card stays inert until there is
  // something to show.
  const openable = events.length > 0;
  const inlineLimit = fill ? events.length : ACTIVITY_INLINE_LIMIT;
  const hidden = Math.max(0, events.length - inlineLimit);

  return (
    <>
      {/*
        WHY A MODAL AND NOT A ROUTE
        The dashboard's whole design constraint is that it fits one screen; the
        feed is the overflow valve for that. A /manage/[slug]/activity route
        would need its own nav entry, its own copy of the three queries and the
        actor-attribution pass, AND a SECTION_PERMS decision in the manage
        layout — a permission key that has to be right or the URL is open to
        every organiser. A modal reads the array this card was already handed,
        adds no route, no permission surface and no second feed, and returns the
        organiser to the dashboard where they were looking.

        The card is a div with role="button", not a <button>: each row can
        contain a ProfileLink (an <a>), and an anchor inside a button is
        invalid HTML that browsers silently unnest. The links pass `nested` so
        their click does not also open the modal.
      */}
      {/*
        A plain div, NOT <NeuCard>. NeuCard's props are a closed set
        (children/hover/onClick/href/className/style) and its body forwards only
        those — role, tabIndex, aria-label and onKeyDown passed to it are
        silently DROPPED, which would leave this card mouse-clickable but
        invisible to the keyboard and to a screen reader. JSX spread does not
        excess-property-check, so that failure is silent at compile time too.
        The style below reproduces NeuCard's surface exactly (NEU.surface,
        radius 22, NEU.out) rather than modifying the shared component.
      */}
      <div
        role={openable ? 'button' : undefined}
        tabIndex={openable ? 0 : undefined}
        aria-label={openable ? `Recent activity, ${events.length} event${events.length === 1 ? '' : 's'}. Open the full list.` : undefined}
        onClick={openable ? () => setShowAll(true) : undefined}
        onKeyDown={openable ? (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowAll(true); }
        } : undefined}
        onMouseEnter={openable ? () => setHovered(true) : undefined}
        onMouseLeave={openable ? () => setHovered(false) : undefined}
        /* focus-visible ring: the card is keyboard-operable, and without it a
           keyboard user gets no indication that Enter does anything. */
        className="flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
        style={{
          backgroundColor: NEU.surface, borderRadius: 22, border: BENTO_BORDER,
          padding: '13px 16px 14px', gap: 10, flex: 1, minHeight: 168,
          cursor: openable ? 'pointer' : 'default',
          boxShadow: openable && hovered ? NEU.outHover : NEU.out,
          transition: `box-shadow 220ms ${EASE}`,
        }}
      >
        <div className="flex items-center gap-2 flex-shrink-0">
          <Activity size={15} strokeWidth={2.4} style={{ color: NEU.deepGold }} />
          <h2 style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: NEU.deepGold }}>
            Recent Activity
          </h2>
          {openable && (
            <span
              className="inline-flex items-center gap-1 flex-shrink-0"
              style={{
                marginInlineStart: 'auto', fontFamily: OUTFIT, fontSize: 10,
                fontWeight: 800, color: NEU.deepGold,
                opacity: hovered ? 1 : 0.75, transition: `opacity 220ms ${EASE}`,
              }}
            >
              {hidden > 0 ? `+${hidden} more` : 'See all'}
              <ArrowRight size={11} />
            </span>
          )}
        </div>
        {events.length === 0 ? (
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.muted }}>
            Activity will appear here as delegates apply, pay, get allocated, and check in.
          </p>
        ) : (
          fill ? (
            /* Absolutely placed rows add no height of their own, so the card
               takes exactly the space the column has left and fills it with
               as many rows as fit (the rest scroll), never a gap. */
            <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
              <div className="flex flex-col gap-2" style={{ position: 'absolute', inset: 0, overflowY: 'auto' }}>
                {events.map(ev => <ActivityLine key={ev.key} ev={ev} now={now} />)}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
              {events.slice(0, inlineLimit).map(ev => <ActivityLine key={ev.key} ev={ev} now={now} />)}
            </div>
          )
        )}
      </div>

      {showAll && <ActivityModal events={events} now={now} onClose={() => setShowAll(false)} />}
    </>
  );
}

/**
 * The full feed. Same array the card was given, no second query — the card
 * simply stops painting after ACTIVITY_INLINE_LIMIT rows.
 *
 * The extra width buys back what the 34%-wide card had to spend: the sentence
 * is no longer truncated, the subject gets their profile picture, and the time
 * is an absolute stamp instead of "3d ago".
 */
function ActivityModal({ events, now, onClose }: { events: ActivityEvent[]; now: number; onClose: () => void }) {
  useScrollLock(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <Portal><div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
      style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="All recent activity"
        className="w-full max-w-lg rounded-2xl flex flex-col"
        style={{ backgroundColor: NEU.surface, boxShadow: NEU.out, maxHeight: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 flex-shrink-0" style={{ padding: '18px 20px 12px' }}>
          <Activity size={17} strokeWidth={2.4} style={{ color: NEU.deepGold }} />
          <div className="min-w-0">
            <h2 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink }}>Recent Activity</h2>
            <p style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
              {events.length} event{events.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex-shrink-0 rounded-xl focus:outline-none"
            style={{
              marginInlineStart: 'auto', padding: '7px 13px', border: '1.5px solid #DDD4C0',
              backgroundColor: 'transparent', color: NEU.ink, fontFamily: OUTFIT,
              fontSize: 11, fontWeight: 800, cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>

        <div className="flex flex-col" style={{ padding: '0 12px 16px', gap: 2, overflowY: 'auto', minHeight: 0 }}>
          {events.map(ev => {
            const meta = ACTIVITY_META[ev.kind];
            return (
              <div key={ev.key} className="flex items-start gap-2.5" style={{ padding: '8px 8px', borderRadius: 12 }}>
                <NeuIconDisc gradient={meta.gradient} icon={meta.icon} size={26} />
                {/* The subject's own face. `id` null (invited-but-unclaimed
                    applicant, or a delegation-level allocation) → Avatar falls
                    back to the initial disc and ProfileLink renders it
                    unlinked, which is the whole point of both components. */}
                <ProfileLink userId={ev.subject?.id} name={ev.name} className="flex-shrink-0" style={{ marginTop: 2 }}>
                  <Avatar url={ev.subject?.avatarUrl ?? null} name={ev.name} size={22} />
                </ProfileLink>
                <div className="flex-1 min-w-0">
                  <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.muted, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                    <b style={{ color: NEU.ink }}>{ev.name}</b>
                    {' '}
                    {ev.kind === 'application' ? `applied${ev.detail ? ` as ${ev.detail}` : ''}`
                      : ev.kind === 'payment'  ? `paid${ev.detail ? ` ${ev.detail}` : ''}`
                      : ev.kind === 'checkin'  ? 'checked in'
                      : ev.kind === 'resubmit' ? 'edited and resubmitted their application'
                      : ev.kind === 'accepted' ? 'was accepted'
                      : ev.kind === 'rejected' ? 'was rejected'
                      : ev.kind === 'decision' ? `was ${ev.detail}`
                      : ev.seat ? <>allocated to <SeatMention seat={ev.seat} /></>
                      : `allocated${ev.detail ? ` to ${ev.detail}` : ''}`}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 3 }}>
                    <span style={{ fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700, color: NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
                      {activityStamp(ev.ts)} · {timeAgo(ev.ts, now)}
                    </span>
                    {ev.actor && (
                      <ProfileLink
                        userId={ev.actor.id}
                        name={ev.actor.name}
                        className="inline-flex items-center gap-1.5 min-w-0"
                      >
                        <Avatar url={ev.actor.avatarUrl} name={ev.actor.name} size={16} />
                        <span className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700, color: NEU.muted }}>
                          by {ev.actor.name}
                        </span>
                      </ProfileLink>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div></Portal>
  );
}

// Revenue read-out (money card): src/components/conferences/RevenueReadout.tsx

// ── Verification strip: the road to the blue checkmark ───────────────────
// The six verification stages are the checklist minus 'store' (checklist v2).
// Minutes come from conference_setup_status() through the manage context;
// these client estimates only fill the gap before that first answer lands.
const VERIFICATION_MINUTES: Record<string, number> = {
  page: 5, committees: 10, applications: 5, financials: 5, communications: 2, chairs: 3,
};

function VerificationStrip({ fallbackMinutes }: { fallbackMinutes: number }) {
  const { conference, verification } = useManage();
  const verified = !!conference?.is_verified;
  const verifiedAt = conference?.verified_at ?? null;

  // A flip from unverified to verified during this visit earns a short
  // celebration. A conference that loads already verified gets none.
  const seenUnverified = useRef(false);
  const [justVerified, setJustVerified] = useState(false);
  useEffect(() => {
    if (!verified) { seenUnverified.current = true; return; }
    if (!seenUnverified.current) return;
    seenUnverified.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setJustVerified(true);
    const t = window.setTimeout(() => setJustVerified(false), 14000);
    return () => window.clearTimeout(t);
  }, [verified]);

  const minutes = verification ? verification.minutesLeft : fallbackMinutes;
  const headline = verified
    ? `Verified since ${verifiedAt ? new Date(verifiedAt).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' }) : 'today'}`
    : minutes <= 0
      ? 'Your blue checkmark is one refresh away'
      : minutes === 1
        ? 'About a minute to your blue checkmark'
        : `About ${minutes} minutes to your blue checkmark`;

  return (
    <div className="flex-shrink-0" style={{ marginBottom: 9 }}>
      {justVerified && (
        <div
          role="status"
          className="flex items-start gap-2"
          style={{
            padding: '8px 10px', marginBottom: 8, borderRadius: 12,
            background: 'linear-gradient(135deg, rgba(238,217,138,0.55) 0%, rgba(238,217,138,0.25) 100%)',
            boxShadow: `inset 0 0 0 1px rgba(182,135,31,0.35)`,
          }}
        >
          <VerifiedCheck verified size={18} title="Verified conference" style={{ marginTop: 1 }} />
          <p style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: NEU.forest, lineHeight: 1.35, margin: 0 }}>
            Your conference is verified. The blue checkmark now shows on the directory and your page.
          </p>
        </div>
      )}
      <div className="flex items-center gap-1.5 min-w-0">
        <VerifiedCheck
          verified={verified}
          showUnverified
          size={16}
          title={verified
            ? 'Verified conference'
            : 'Earned automatically once your page, committees, applications, payment method, a look at Communications and a chair are done.'}
        />
        <span className="truncate" title={headline} style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: verified ? NEU.forest : NEU.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
          {headline}
        </span>
      </div>
    </div>
  );
}

/**
 * Renders nothing. Asks the database to recompute the checkmark on mount and
 * whenever the checklist moves (cheap and idempotent: it only refetches the
 * row when the answer changed). It lived inside VerificationStrip, which is
 * not rendered once the priorities card collapses to the share hero, so it is
 * mounted on its own in both states.
 */
function VerificationRefresher({ doneCount }: { doneCount: number }) {
  const { refreshVerification } = useManage();
  useEffect(() => { void refreshVerification(); }, [doneCount, refreshVerification]);
  return null;
}

// ── Announcing a finished set-up priority ─────────────────────────────────
// A ticked row is REMOVED from the checklist rather than sunk to the bottom,
// so the tick itself is no longer the feedback: the row simply vanishes. The
// notification is what replaces it, and it has to say both what was finished
// and what that unlocked, because the organiser can no longer read the answer
// off a struck-through line.
//
// One sentence each, no second guessing: these fire at most nine times in the
// life of a conference.

/** Long enough to read two lines, short enough to leave on its own. */
const SETUP_NOTICE_TTL_MS = 8_000;

const SETUP_DONE_NOTICE: Record<string, { title: string; body: string }> = {
  page: {
    title: 'Your conference page is ready',
    body: 'Delegates opening your public page now see the banner and the description.',
  },
  committees: {
    title: 'Committees are ready',
    body: 'Delegates can now pick from your committees when they apply.',
  },
  chairs: {
    title: 'Team positions are set',
    body: 'Post or edit chair, secretariat and staff roles on the Job Board any time.',
  },
  applications: {
    title: 'Applications are open',
    body: 'Delegates can apply from your public page now.',
  },
  communications: {
    title: 'Communications explored',
    body: 'You have seen what goes out to applicants and where their questions land.',
  },
  store: {
    title: 'You have seen the Store',
    body: 'Spotlights and email packs are there whenever you want more delegates.',
  },
  email: {
    title: 'Emails explored',
    body: 'You have seen what goes out to applicants automatically.',
  },
  secretariat: {
    // True whichever way the stage was cleared: a co-organizer invited, or the
    // organiser saying they are running this one on their own. This card is
    // raised by SetupCompletionNotices the moment the row flips, so the solo
    // path deliberately does not raise a second one of its own.
    title: 'Your secretariat is settled',
    body: 'That stage is done. You can invite co-organizers whenever you want the help.',
  },
  financials: {
    title: 'Financial information is set',
    body: 'Delegates finally have somewhere to pay their fee, so publishing is unblocked.',
  },
  delegate: {
    title: 'Your first delegate applied',
    body: 'Review applications and start accepting people into committees.',
  },
  publish: {
    title: 'Registrations are live',
    body: 'Your conference is on gavelling.com and open to applications.',
  },
};

/**
 * Renders nothing. Watches the checklist and raises one notification per row
 * that flips from pending to done DURING this visit.
 *
 * Notifications go through `sessionNotifications.notify()` because
 * `manage/[slug]/layout` already mounts the one `<NotificationStack/>` for
 * every organiser page; there is no second toast system to reach for and
 * nothing to mount from here. `appNotify`'s `notifyOk` is the usual organiser
 * front door but it is deliberately title-only and keyed per surface, which
 * would collapse two rows finished in the same breath into one card. These
 * need a body line and a per-item key, so they call the store directly.
 *
 * Key is `setup:<row>:<conferenceId>` — it names the THING (rule 1), not the
 * instant it happened, so a re-render, a refetch or a second tab cannot stack
 * duplicates. TTL is finite: nothing here is actionable, the work is already
 * done, and a sticky card would sit on the dashboard until dismissed by hand.
 *
 * FIRST LOAD IS SILENT. The previous done-set lives in a ref that starts null;
 * the first pass after mount only records the baseline. An organiser arriving
 * at a conference with six rows already ticked gets nothing, which is the
 * whole point — only genuine transitions are news. The ref is re-baselined on
 * a conference change too, so switching conferences is equally quiet.
 */
/** Cards already shown in this browser, so a row's card appears ONCE, never
 *  again on a later visit or after a refetch flips a row back and forth. */
const SHOWN_NOTICES_KEY = 'gv-setup-notices-shown';
function noticeShown(id: string): boolean {
  try { return (JSON.parse(window.localStorage.getItem(SHOWN_NOTICES_KEY) || '[]') as string[]).includes(id); } catch { return false; }
}
function rememberNotice(id: string): void {
  try {
    const list = JSON.parse(window.localStorage.getItem(SHOWN_NOTICES_KEY) || '[]') as string[];
    if (!list.includes(id)) window.localStorage.setItem(SHOWN_NOTICES_KEY, JSON.stringify([...list, id].slice(-300)));
  } catch { /* private mode */ }
}

function SetupCompletionNotices({
  conferenceId,
  items,
  ready,
}: {
  conferenceId: string;
  items: { key: string; done: boolean }[];
  /** True once every input of the checklist has loaded. The baseline is taken
   *  only then, so rows that arrive late are never reported as just finished. */
  ready: boolean;
}) {
  const prevDone = useRef<Set<string> | null>(null);
  const prevConference = useRef<string | null>(null);
  // Compared by value, so the effect ignores the fresh array identity every
  // render produces and only wakes when a row actually flips.
  const doneSignature = items.filter(i => i.done).map(i => i.key).sort().join(',');

  useEffect(() => {
    if (!ready) return;
    const doneNow = new Set(doneSignature ? doneSignature.split(',') : []);
    const baseline = prevDone.current;
    const sameConference = prevConference.current === conferenceId;
    prevDone.current = doneNow;
    prevConference.current = conferenceId;
    // First pass for this conference: record where we started, say nothing.
    if (!baseline || !sameConference) return;
    for (const key of doneNow) {
      if (baseline.has(key)) continue;
      const copy = SETUP_DONE_NOTICE[key];
      if (!copy) continue;
      const id = `setup:${key}:${conferenceId}`;
      if (noticeShown(id)) continue;
      rememberNotice(id);
      notify({
        key: `setup:${key}:${conferenceId}`,
        kind: 'info',
        level: 'ok',
        title: copy.title,
        body: copy.body,
        ttlMs: SETUP_NOTICE_TTL_MS,
      });
    }
  }, [doneSignature, conferenceId, ready]);

  return null;
}

// ── Dashboard home, single-viewport neumorphic grid, no scroll ────────────

export default function DashboardPage() {
  const router = useRouter();
  const { conference, refreshConferenceQuiet, verification } = useManage();
  const { session } = useAuth();
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [dash, setDash] = useState<DashData | null>(null);
  // The applicants card's width decides the dial's diameter (one-screen grid).
  const [dialCardRef, dialSize] = useDialSize();
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  // `now` starts at 0 (same on server + client, no hydration mismatch) and is
  // set on mount, then ticked every minute so relative times stay fresh.
  const [now, setNow] = useState(0);
  useEffect(() => {
    void Promise.resolve().then(() => setNow(Date.now()));
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // Success toast for a redirect from /invites/organizer/[token] after
  // accepting, read via window.location rather than useSearchParams so this
  // stays a plain client-side effect (matches the pattern used for the
  // account-deletion and password-reset homepage toasts).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('organizerInvite') !== 'accepted') return;
    // Goes to the corner notification stack — the same cards the live committee
    // session raises — rather than a green strip that pushed the whole
    // dashboard down for five seconds. The store owns the countdown.
    notifyOk("Invite accepted. You're now part of the organizing team.", 'organizer-invite');
    const url = new URL(window.location.href);
    url.searchParams.delete('organizerInvite');
    window.history.replaceState({}, '', url.toString());
  }, []);

  useEffect(() => {
    if (!conference) return;
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const confId = conference.id;
    (async () => {
      const [appsRes, allocRes, committeesRes, orgRes, emailRes, chairInvRes, orgInvRes, chairInvAllRes, roleCfgRes] = await Promise.all([
        // Paged: one request stops silently at 1,000 rows, which undercounted
        // every tile of a big conference.
        fetchAllRows((from, to) => supabase
          .from('applications')
          .select('id, user_id, submitted_at, status, payment_status, role, society_id, pledge_type, spots_pledged, advisors_pledged')
          .eq('conference_id', confId)
          .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
          .order('id', { ascending: true })
          .range(from, to)),
        // created_at, not a head-only count: the Assigned series on
        // ParticipantsChart is plotted from these instants. The count the
        // tiles use is just this array's length.
        // The launch track never reads the allocations (only the old grid's chart and
        // "to assign" badge do), so it does not ask for them: one paged read less per visit.
        LAUNCH_TRACK_LIVE
          ? Promise.resolve({ data: [] as { id: string; created_at: string | null }[] })
          : fetchAllRows((from, to) => supabase
            .from('conference_allocations')
            .select('id, created_at')
            .eq('conference_id', confId)
            .order('id', { ascending: true })
            .range(from, to)),
        supabase
          .from('conference_committees')
          // committee_country_slots gives the SEAT count: a double-delegation
          // country seats two delegates, so capacity is the sum of
          // delegation_size, never a count of country rows.
          .select('id, chair_user_ids, committee_country_slots(delegation_size)')
          .eq('conference_id', confId),
        supabase
          .from('conference_organizers')
          .select('*', { count: 'exact', head: true })
          .eq('conference_id', confId),
        supabase
          .from('email_templates')
          .select('*', { count: 'exact', head: true })
          .eq('conference_id', confId)
          .eq('enabled', true),
        // Chair invites that are still out: their committee counts as staffed
        // for the "Invite chairs" checklist row. Only the committee id is
        // needed — never the invitee's email.
        supabase
          .from('conference_chair_invites')
          .select('committee_id')
          .eq('conference_id', confId)
          .eq('status', 'pending'),
        supabase
          .from('conference_organizer_invites')
          .select('*', { count: 'exact', head: true })
          .eq('conference_id', confId)
          .eq('status', 'pending'),
        // Chair invites for the invite-acceptance card: who has accepted and
        // what is still out. Declined and revoked rows are not counted.
        supabase
          .from('conference_chair_invites')
          .select('status, invited_user_id')
          .eq('conference_id', confId)
          .in('status', ['pending', 'accepted']),
        // Checklist v2, "Launch applications": is any role switched on with a
        // window that has not closed (the same rule as conference_setup_status).
        supabase
          .from('application_role_configs')
          .select('role, is_enabled, applications_open_at, applications_close_at')
          .eq('conference_id', confId),
      ]);
      const allocRows = (allocRes.data ?? []) as { created_at: string | null }[];
      setDash({
        apps: (appsRes.data ?? []) as AppRow[],
        allocated: allocRows.length,
        allocatedAt: allocRows.map(r => r.created_at),
        committees: (committeesRes.data ?? []) as { id: string; chair_user_ids: string[] | null }[],
        organizerCount: orgRes.count ?? 0,
        enabledEmailCount: emailRes.count ?? 0,
        pendingChairInviteCommitteeIds: ((chairInvRes.data ?? []) as { committee_id: string | null }[])
          .map(r => r.committee_id)
          .filter((id): id is string => !!id),
        pendingOrganizerInvites: orgInvRes.count ?? 0,
        chairInvites: (chairInvAllRes.data ?? []) as ChairInviteRow[],
        roleConfigs: (roleCfgRes.data ?? []) as DashData['roleConfigs'],
      });
    })();
  }, [conference?.id, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  // Checklist v2 (owner, 12 Oct 2026): "Go to the Communications page" and
  // "Visit the Store" are done once an organiser has opened that page. The
  // server stamps (conferences.comms_visited_at / store_visited_at, written by
  // mark_organiser_visit, scratch-checklist-v2.sql) are the truth;
  // localStorage, written by the same pages (src/lib/organiserVisits.ts and,
  // for Communications, src/lib/emailsExplored.ts), is the instant tick on the
  // way back. Read in an effect, never during render, so the server-rendered
  // markup still matches.
  const [emailsExplored, setEmailsExplored] = useState(false);
  const [commsVisited, setCommsVisited] = useState(false);
  const [storeVisited, setStoreVisited] = useState(false);
  const [visitsRead, setVisitsRead] = useState(false);
  useEffect(() => {
    if (!conference) return;
    // localStorage is an external store; it can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmailsExplored(hasExploredEmails(conference.id));
    setCommsVisited(hasVisitedOrganiserPage(conference.id, 'communications'));
    setStoreVisited(hasVisitedOrganiserPage(conference.id, 'store'));
    setVisitsRead(true);
  }, [conference?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The server's own answer per checklist key, from conference_setup_status().
   *  Re-read whenever the layout's verification answer changes (the dashboard
   *  asks for that whenever its checklist moves). Before the v2 SQL is applied
   *  it carries the old keys, and the rows below simply fall back to their
   *  client checks; nothing here assumes which keys come back. */
  // The launch track reads the same answer (it is handed down, never asked for a second time).
  const [serverDone, setServerDone] = useState<Record<string, boolean>>({});
  const [serverDoneLoaded, setServerDoneLoaded] = useState(false);
  useEffect(() => {
    if (!conference?.id || !session) return;
    let alive = true;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || !alive) return;
      const { data } = await client.rpc('conference_setup_status', { p_conference_id: conference.id });
      const items = (data as { items?: { key?: unknown; done?: unknown }[] } | null)?.items;
      if (!alive || !Array.isArray(items)) return;
      const next: Record<string, boolean> = {};
      for (const i of items) if (typeof i.key === 'string') next[i.key] = i.done === true;
      setServerDone(next);
      setServerDoneLoaded(true);
    })();
    return () => { alive = false; };
  }, [conference?.id, !!session, verification]); // eslint-disable-line react-hooks/exhaustive-deps

  // The launch track's Chairs step sent invites: re-read just the invite lists (two small reads),
  // so the step and the checklist see them at once without reloading the whole dashboard.
  const confIdForInvites = conference?.id;
  const refreshChairInvites = useCallback(async () => {
    const confId = confIdForInvites;
    if (!confId) return;
    const client = await getFreshAuthedClient();
    if (!client) return;
    const [pendingRes, allRes] = await Promise.all([
      client.from('conference_chair_invites').select('committee_id').eq('conference_id', confId).eq('status', 'pending'),
      client.from('conference_chair_invites').select('status, invited_user_id').eq('conference_id', confId).in('status', ['pending', 'accepted']),
    ]);
    if (pendingRes.error || allRes.error) return; // a failed read keeps what is on screen
    setDash(prev => prev && {
      ...prev,
      pendingChairInviteCommitteeIds: ((pendingRes.data ?? []) as { committee_id: string | null }[])
        .map(r => r.committee_id)
        .filter((id): id is string => !!id),
      chairInvites: (allRes.data ?? []) as ChairInviteRow[],
    });
  }, [confIdForInvites]);

  // True once the launch track is finished (every step done or moved past): the money shows then.
  const [trackFinished, setTrackFinished] = useState(false);

  /** "Go to the Communications page": a UNION, never a precedence chain, so a
   *  stale sibling can never outvote a true one (the old "Explore emails" row
   *  stuck for exactly that reason). emails_explored_at is the older stamp the
   *  same page has written on every first visit since Sep 2026, so it counts. */
  const commsStageDone =
    !!serverDone.communications
    || !!conference?.emails_explored_at
    || emailsExplored
    || commsVisited;
  // A verified conference has done its set-up; the Store row never nags it.
  const storeStageDone = !!serverDone.store || storeVisited || !!conference?.is_verified;

  // Money card: the payments ledger, never payment_status x fee.
  const { money } = useConferenceMoney(session?.access_token, conference?.id);
  const [delegatePrice, setDelegatePrice] = useState<DelegatePrice>(TBD_PRICE);
  useEffect(() => {
    if (!conference?.id) return;
    let alive = true;
    fetchDelegatePrices(supabase, [{ id: conference.id, fee_currency: conference.fee_currency }])
      .then(m => { if (alive) setDelegatePrice(m.get(conference.id) ?? TBD_PRICE); })
      .catch(() => { /* stays TBD: the read-out then says no fee, as before */ });
    return () => { alive = false; };
  }, [conference?.id, conference?.fee_currency]);

  // Recent-activity feed: recent applications + allocations, expanded into
  // per-timestamp events (submitted / paid / checked-in / resubmitted /
  // allocated), merged newest-first.
  useEffect(() => {
    // Only the old grid draws this feed; the launch track does not, so it is not read there
    // (five requests less per dashboard visit).
    if (LAUNCH_TRACK_LIVE) return;
    if (!conference || !session) return;
    const supabase = getAuthedClient(session.access_token);
    const confId = conference.id;
    const currency = conference.fee_currency;
    let cancelled = false;
    (async () => {
      const [appsRes, allocRes, decisionRes, payRes] = await Promise.all([
        supabase
          .from('applications')
          .select('id, user_id, role, submitted_at, checked_in_at, checked_in_by, resubmitted_at, invited_name, profiles(id, display_name, avatar_url)')
          .eq('conference_id', confId)
          .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
          .order('submitted_at', { ascending: false })
          .limit(25),
        supabase
          .from('conference_allocations')
          .select('id, created_at, country_code, country_name, user_id, application_id, assigned_by, conference_committees:conference_committee_id(name, abbreviation, logo_url), profiles:user_id(id, display_name, avatar_url), societies:society_id(name)')
          .eq('conference_id', confId)
          .order('created_at', { ascending: false })
          .limit(15),
        // Decisions get their OWN window rather than riding along on the query
        // above. That one takes the newest 25 by submitted_at, so accepting a
        // six-month-old application — exactly the case a "who did this" feed
        // exists for — would fall outside it and never show. Ordering by
        // decided_at is also what the partial index is built for.
        supabase
          .from('applications')
          .select('id, user_id, status, decided_at, decided_by, invited_name, profiles(id, display_name, avatar_url)')
          .eq('conference_id', confId)
          .not('decided_at', 'is', null)
          .order('decided_at', { ascending: false })
          .limit(15),
        // Real payments from the payments ledger (prompt 59), one row per payment. A failed read adds none.
        Promise.resolve(supabase.rpc('recent_payments', { p_conference_id: confId, p_limit: 15 })).catch(() => ({ data: null, error: true })),
      ]);
      if (cancelled) return;
      const evs: ActivityEvent[] = [];
      // Actor id -> subject id, collected as events are built. The actor
      // columns are FKs to auth.users, NOT to public.profiles, so PostgREST
      // has no relationship to embed a second profiles join through — the
      // names/avatars come from one follow-up lookup keyed by these ids.
      const actorBySubject: { key: string; actorId: string; subjectId: string | null }[] = [];

      type ActApp = { id: string; user_id: string | null; role: string; submitted_at: string | null; checked_in_at: string | null; checked_in_by: string | null; resubmitted_at: string | null; invited_name: string | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null };
      type PayRow = { key: string; at: string; user_id: string | null; name: string | null; avatar_url: string | null; total_cents: number; currency: string | null };
      if (!payRes.error && Array.isArray(payRes.data)) {
        for (const p of payRes.data as PayRow[]) {
          const ts = new Date(p.at).getTime();
          if (!Number.isFinite(ts)) continue;
          evs.push({ key: `pay-${p.key}`, ts, kind: 'payment', name: p.name ?? 'Someone', subject: { id: p.user_id, avatarUrl: p.avatar_url }, detail: formatFee(Number(p.total_cents) / 100, p.currency || currency) });
        }
      }
      for (const a of (appsRes.data ?? []) as unknown as ActApp[]) {
        const name = a.profiles?.display_name ?? a.invited_name ?? 'Someone';
        const subject = { id: a.profiles?.id ?? null, avatarUrl: a.profiles?.avatar_url ?? null };
        // submitted / resubmitted are the applicant's OWN doing —
        // self-service, so they deliberately carry no actor.
        if (a.submitted_at) evs.push({ key: `sub-${a.id}`, ts: new Date(a.submitted_at).getTime(), kind: 'application', name, subject, detail: roleWord(a.role).toLowerCase() });
        if (a.checked_in_at) {
          const key = `chk-${a.id}`;
          evs.push({ key, ts: new Date(a.checked_in_at).getTime(), kind: 'checkin', name, subject });
          if (a.checked_in_by) actorBySubject.push({ key, actorId: a.checked_in_by, subjectId: a.user_id });
        }
        if (a.resubmitted_at) evs.push({ key: `res-${a.id}`, ts: new Date(a.resubmitted_at).getTime(), kind: 'resubmit', name, subject });
      }

      type ActAlloc = { id: string; created_at: string | null; country_code: string | null; country_name: string | null; user_id: string | null; application_id: string | null; assigned_by: string | null; conference_committees: { name: string; abbreviation: string | null; logo_url: string | null } | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null; societies: { name: string } | null };
      // Applications that already have an allocation event this pass; their
      // 'assigned' decision is the same moment told twice, so it is dropped.
      const allocatedAppIds = new Set<string>();
      for (const al of (allocRes.data ?? []) as unknown as ActAlloc[]) {
        if (!al.created_at) continue;
        const who = al.profiles?.display_name ?? al.societies?.name ?? 'A delegation';
        const committee = al.conference_committees?.abbreviation ?? al.conference_committees?.name;
        const detail = [al.country_name, committee].filter(Boolean).join(' in ') || undefined;
        const cc = al.conference_committees;
        const key = `alloc-${al.id}`;
        evs.push({
          key, ts: new Date(al.created_at).getTime(), kind: 'allocation', name: who, detail,
          seat: (al.country_name || cc) ? {
            countryCode: al.country_code,
            countryName: al.country_name,
            committee: cc ? { name: cc.name, abbreviation: cc.abbreviation, logoUrl: cc.logo_url } : null,
          } : undefined,
          // A delegation-level allocation has no `profiles` row — `who` is the
          // society's name, which is an organisation and not a face.
          subject: { id: al.profiles?.id ?? null, avatarUrl: al.profiles?.avatar_url ?? null },
        });
        if (al.application_id) allocatedAppIds.add(al.application_id);
        if (al.assigned_by) actorBySubject.push({ key, actorId: al.assigned_by, subjectId: al.user_id });
      }

      // Organiser decisions — the "someone else did this" case the actor chip
      // exists for. Built from their own query so an old application decided
      // today is never outside the window.
      type ActDecision = { id: string; user_id: string | null; status: string; decided_at: string | null; decided_by: string | null; invited_name: string | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null };
      for (const d of (decisionRes.data ?? []) as unknown as ActDecision[]) {
        if (!d.decided_at) continue;
        const word = DECISION_WORD[d.status];
        if (!word) continue;
        // The allocation event already says this, with country and committee.
        // Chair seatings have no allocation row, so they still come through.
        if (d.status === 'assigned' && allocatedAppIds.has(d.id)) continue;
        const key = `dec-${d.id}`;
        evs.push({
          key,
          ts: new Date(d.decided_at).getTime(),
          kind: decisionKind(d.status),
          name: d.profiles?.display_name ?? d.invited_name ?? 'Someone',
          subject: { id: d.profiles?.id ?? null, avatarUrl: d.profiles?.avatar_url ?? null },
          detail: word,
        });
        if (d.decided_by) actorBySubject.push({ key, actorId: d.decided_by, subjectId: d.user_id });
      }

      evs.sort((x, y) => y.ts - x.ts);

      // The WHOLE list is kept in state now, not the top 8. The card still
      // paints only its first few rows (ACTIVITY_INLINE_LIMIT) — clicking it
      // opens the rest in a modal, and that modal reads this same array. One
      // feed, one query, one attribution pass; no second fetch on open.
      //
      // Attribution therefore has to cover every event rather than only the
      // visible slice. That is still ONE lookup: the ids are de-duplicated,
      // and the three queries above are capped at 25/15/15 rows between them,
      // so the distinct actors are a handful of organisers however busy the
      // conference is.
      const pending = actorBySubject.filter(r => r.actorId !== r.subjectId);
      if (pending.length > 0) {
        const { data: actorRows } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url')
          .in('id', Array.from(new Set(pending.map(r => r.actorId))));
        if (cancelled) return;
        const byId = new Map(
          ((actorRows ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[])
            .map(p => [p.id, { id: p.id, name: p.display_name ?? 'An organiser', avatarUrl: p.avatar_url }]),
        );
        const actorByKey = new Map(pending.map(r => [r.key, byId.get(r.actorId)]));
        for (const ev of evs) {
          const actor = actorByKey.get(ev.key);
          if (actor) ev.actor = actor;
        }
      }
      setActivity(evs);
    })();
    return () => { cancelled = true; };
  }, [conference?.id, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cumulative funnel series for ParticipantsChart. Rolled here (before the
  // loading return, so hook order never changes) and only when the fetched
  // data actually changes — the roll is O(rows x buckets).
  const participantSeries = useMemo(
    () => (dash ? toCumulativeSeries(dash.apps, dash.allocatedAt) : []),
    [dash],
  );

  // ── Loading skeleton, mirrors the fixed one-viewport grid ───────────────
  if (!conference || !dash) {
    // The launch track's own shape in grey (never the old grid, even for a moment).
    if (LAUNCH_TRACK_LIVE) {
      return (
        <div className="gv-dash">
          <style>{DASH_CSS}</style>
          <LaunchSkeleton />
        </div>
      );
    }
    const bone = (style: React.CSSProperties, className = '') => (
      <div className={`rounded-[22px] animate-pulse ${className}`} style={{ backgroundColor: NEU.surface, boxShadow: NEU.out, ...style }} />
    );
    return (
      <div className="gv-dash">
        <style>{DASH_CSS}</style>
        {bone({ height: 44, marginBottom: 12, flexShrink: 0 })}
        <div className="gv-dash-grid">
          <div className="gv-dash-col1">
            {bone({ height: 360 }, 'gv-dash-prio')}
            {bone({ minHeight: 170 }, 'gv-dash-activity')}
          </div>
          {bone({ height: 250 }, 'gv-dash-dial')}
          {bone({ height: 250 }, 'gv-dash-traffic')}
          {bone({}, 'gv-dash-chart')}
        </div>
      </div>
    );
  }

  const slug = conference.slug;
  const confYear = conference.start_date ? new Date(conference.start_date + 'T00:00:00').getFullYear() : null;

  // ── Derived numbers ──────────────────────────────────────────────────────
  // Accepted = accepted-or-beyond. Allocating flips an application's status to
  // 'assigned' (and check-in to 'checked-in'), so a naive status === 'accepted'
  // count would exclude everyone already allocated and read *lower* than the
  // allocated number — an impossibility, since Allocated ⊆ Accepted. Counting
  // all three states keeps Allocated a true subset of Accepted.
  const acceptedApps = dash.apps.filter(
    a => a.status === 'accepted' || a.status === 'assigned' || a.status === 'checked-in'
  ).length;
  const delegateApps = dash.apps.filter(a => a.role === 'delegate' || a.role === 'head-delegate').length;
  const societies = new Set(dash.apps.map(a => a.society_id).filter(Boolean)).size;
  // People a delegation has pledged to bring who have no application row yet,
  // net of anyone already registered under that delegation, so a spot is never
  // counted twice (src/lib/pledgedSpots.ts). They join the dial's headline.
  const pledgedSpots = outstandingPledgedSpots(dash.apps);
  const committeeCount = dash.committees.length;
  // A dais counts as handled once a chair is ASSIGNED (chair_user_ids) or
  // INVITED (a pending conference_chair_invites row). Chasing an organiser about
  // a committee whose invite is already sitting in someone's inbox is noise.
  const invitedChairCommittees = new Set(dash.pendingChairInviteCommitteeIds);
  const committeesNeedingChairs = dash.committees.filter(
    c => (!c.chair_user_ids || c.chair_user_ids.length === 0) && !invitedChairCommittees.has(c.id)
  ).length;
  // Seats delegates can actually occupy, vs how many the organiser says they
  // expect. 3 committees x 20 seats does not host 150 people.
  const seatCapacity = dash.committees.reduce(
    (sum, c) => sum + (c.committee_country_slots ?? []).reduce((n, s) => n + (s.delegation_size ?? 1), 0),
    0,
  );
  const expectedDelegates = conference.expected_delegates ?? 0;
  // The 0.70 now only shapes a hint: the committees row's line here, the todo
  // text of conference_setup_status() and admin/ConferencesTab isShortOnSeats
  // (change all three together). It no longer decides whether the step is done
  // (owner, 8 Nov 2026: one committee is enough).
  const SEAT_COVERAGE = 0.70;
  const requiredSeats = expectedDelegates > 0 ? Math.ceil(expectedDelegates * SEAT_COVERAGE) : 0;
  const seatShortfall = expectedDelegates > 0 ? Math.max(0, requiredSeats - seatCapacity) : 0;
  // Allocated (dash.allocated = conference_allocations rows) is now always a
  // subset of Accepted, so unallocated = accepted − allocated is non-negative;
  // the Math.max stays purely as a defensive floor against transient races.
  const allocated = Math.min(dash.allocated, acceptedApps);
  const unallocated = Math.max(0, acceptedApps - allocated);
  // The delegate price from the delegate role config (the same rule as the
  // public page, src/lib/publicFees.ts), never conferences.fee_amount, which is
  // a stale denormalised column: NMUN 2026 read 0 GBP there while its delegate
  // fee was a 150 INR phase, so the dashboard said "No delegate fee set".
  const fee = delegatePrice.kind === 'paid' ? delegatePrice.amount : 0;
  const feeCurrency = delegatePrice.kind === 'paid' ? delegatePrice.currency : conference.fee_currency;

  // Applied and accepted per role (delegates, faculty advisors, observers,
  // chairs), against the expected head count. The definitions are written at
  // the top of src/components/conferences/InviteAcceptance.ts. They feed the
  // dial: per role a solid accepted band and a tinted pending band, the centre
  // applied of expected. Chairs deep-link to the committees page, where chairs
  // are invited; the other roles to the applications table.
  const dialStages = applicationsByRole(dash.apps, dash.chairInvites).map(r => ({
    key: r.key,
    label: INVITE_ROLE_LABEL[r.key],
    applied: r.applied,
    accepted: r.accepted,
    href: r.key === 'chairs' ? `/manage/${slug}/committees` : `/manage/${slug}/applications`,
  }));

  // ── Set-up priorities: 7 detection checks, in journey order ──────────────
  // Checklist v2 (owner, 12 Oct 2026): page → committees → applications →
  // financials → communications → chairs → store, the same seven keys and
  // order as conference_setup_status() in scratch-checklist-v2.sql (pending).
  // The blue checkmark is all seven since 20 Oct 2026 (owner; the conferences
  // verified that day are exempt from 'store', checkmark_store_exempt). 'email',
  // 'secretariat' and 'publish' left the list (Publish lives in the manage
  // header). Done rows are
  // filtered out entirely rather than sorted to the bottom, and what is left is
  // then reordered around the organiser's stated intent — both in
  // `pendingChecklist` below, which is where the render order is decided.
  //
  // "Set up awards" was the ninth row. Awards are behind a coming-soon screen
  // in Settings, so nudging an organiser to configure them would be nudging
  // them at a holding page. The same row was removed from the SQL twin
  // `conference_setup_status()` (which drives the nudge emails and /admin) in
  // the same change. ("Get your first delegate" was removed on 8 Sep, so
  // setup_total is now 7 in both places, all of them verification stages.) It was never a
  // verification criterion, so the blue checkmark is untouched.
  // Client twin of conference_setup_status()'s 'page' item: real dates are
  // part of what "set up" means. A conference with dates to be decided CAN be
  // public since 12 Oct 2026 (Explore lists it under Dates to Be Decided), so
  // the copy no longer says it cannot be published.
  const pageNeedsDates = conference.dates_tbd || !conference.start_date;
  // Checklist v2, "Launch applications" (client twin of conference_setup_status).
  const rolesSwitchedOn = dash.roleConfigs.some(r => r.is_enabled);
  const applicationsLaunched = !!serverDone.applications || dash.roleConfigs.some(r => {
    const state = roleWindowState(r, now);
    return state === 'open' || state === 'not_open';
  });
  const checklist = [
    {
      key: 'page',
      icon: Palette,
      emoji: 'Artist palette',
      gradient: NEU_GRADIENTS.amber,
      title: 'Set up your conference page',
      sub: pageNeedsDates
        ? ((!conference.banner_url || !conference.description?.trim())
          ? 'Add your conference dates, a banner and a description.'
          : 'Add your conference dates so delegates can plan their trip.')
        : 'Add a banner and a description delegates will see.',
      done: !!conference.banner_url && !!conference.description?.trim() && !conference.dates_tbd && !!conference.start_date,
      onClick: () => router.push(pageNeedsDates
        ? `/manage/${slug}/settings?tab=conference&focus=dates`
        : `/manage/${slug}/settings?tab=conference`),
    },
    {
      key: 'committees',
      icon: Building2,
      emoji: 'Classical building',
      gradient: NEU_GRADIENTS.forest,
      title: 'Add committees',
      // The step is done at one committee (server rule); the allocation gap is a hint only.
      sub: committeeCount === 0
        ? 'Create committees and their topics.'
        : seatShortfall > 0
          ? `${committeeCount} committee${committeeCount === 1 ? '' : 's'}, ${seatCapacity} allocations. About ${seatShortfall} more would cover most of the ${expectedDelegates} delegates you expect.`
          : `${committeeCount} committee${committeeCount === 1 ? '' : 's'}, ${seatCapacity} allocations.`,
      done: committeeCount > 0,
      onClick: () => router.push(`/manage/${slug}/committees`),
    },
    {
      key: 'financials',
      icon: Wallet,
      emoji: 'Money bag',
      gradient: NEU_GRADIENTS.amber,
      title: 'Add financial information',
      // Mirrors conference_payments_ready: a non-null fee_amount alone was
      // never a real signal (the creation page always writes one), this row
      // only clears once delegates actually have somewhere to pay.
      done: conferencePaymentsReady(conference),
      sub: 'Choose how you get paid so delegates can actually pay you.',
      onClick: () => router.push(`/manage/${slug}/financials?open=payment`),
    },
    {
      // Checklist v2: at least one role switched on with a window that has not
      // closed (a window opening later counts). The server also counts a
      // conference that already has applicants' own applications, so closed
      // windows never take the step back; its answer joins in as a union.
      key: 'applications',
      icon: Rocket,
      emoji: 'Ballot box with ballot',
      gradient: NEU_GRADIENTS.forest,
      title: 'Launch applications',
      sub: applicationsLaunched
        ? 'Applications are open.'
        : rolesSwitchedOn
          ? 'Your application windows have closed. Reopen a role or move its closing date.'
          : !conferencePaymentsReady(conference)
            ? 'Add your financial information, then open applications for at least one role.'
            : 'Open applications for at least one role so delegates can apply.',
      done: applicationsLaunched,
      // With no applications yet, the Applications page carries the one-click
      // "Open delegate applications" card (OpenDelegateApplications.tsx);
      // otherwise the role switches live in Settings → Applications.
      onClick: () => router.push(dash.apps.length === 0
        ? `/manage/${slug}/applications`
        : `/manage/${slug}/settings?tab=applications`),
    },
    {
      key: 'communications',
      icon: Mail,
      emoji: 'Envelope',
      gradient: NEU_GRADIENTS.gold,
      title: 'Go to the Communications page',
      sub: 'See the emails applicants get and the questions they send you.',
      // Ticked by opening the page once. See `commsStageDone` above.
      done: commsStageDone,
      onClick: () => router.push(`/manage/${slug}/communications`),
    },
    {
      // Job Board prompt 14 (owner, 21 Oct 2026): the step is about the whole
      // team and opens the Job Board. Done by the client's committee-chair
      // rule (ONE chair invited or assigned is enough) OR the server's answer,
      // which also counts a published job listing or "Do it Later"
      // (conferences.jobs_later_at), so nobody is blocked.
      key: 'chairs',
      icon: Briefcase,
      emoji: 'Balance scale',
      gradient: NEU_GRADIENTS.gold,
      title: 'List Chair, Secretariat or Staff Positions',
      sub: 'Post your chair, secretariat and staff roles on the Job Board so people can apply.',
      done: (committeeCount > 0 && committeesNeedingChairs < committeeCount) || !!serverDone.chairs,
      onClick: () => router.push(`/manage/${slug}/team?tab=jobs`),
    },
    {
      key: 'store',
      icon: StoreIcon,
      emoji: 'Shopping bags',
      gradient: NEU_GRADIENTS.amber,
      title: 'Visit the Store',
      sub: 'See how Spotlights and email packs bring you more delegates.',
      // Ticked by opening the Store once. Not a checkmark criterion.
      done: storeStageDone,
      onClick: () => router.push(`/manage/${slug}/store`),
    },
  ];
  const doneCount = checklist.filter(c => c.done).length;
  // Used only while the server's own estimate has not arrived yet: the
  // verification stages are the checklist minus 'store'.
  const fallbackMinutes = checklist
    .filter(c => !c.done && c.key in VERIFICATION_MINUTES)
    .reduce((sum, c) => sum + VERIFICATION_MINUTES[c.key], 0);
  const sealTitle = conference.is_verified
    ? 'Verified conference'
    : verification ? minutesToCheckmarkLabel(verification.minutesLeft) : 'Not verified yet';
  // Done rows LEAVE the list. They used to sink to the bottom, which meant a
  // well-run conference spent the whole season looking at a card that was
  // mostly finished work; the priorities card is a to-do list, and a to-do
  // list that never shrinks stops reading as one. The completion itself is
  // reported by SetupCompletionNotices as the row disappears, so nothing is
  // lost by removing it.
  //
  // `doneCount` above is deliberately still counted over the FULL checklist —
  // the heading, the ring and the progress bar all report total progress, and
  // they would be meaningless read against a list that only holds what is
  // left. Only the rendered rows are filtered.
  //
  // The pending rows are then ordered around what the organiser told us at the
  // end of creation (`conferences.intent`). This is presentation only: the sort
  // runs on the FILTERED COPY, so `checklist` itself, `doneCount`, the ring, the
  // progress bar and SetupCompletionNotices all still read the full nine rows in
  // journey order and cannot disagree with each other. Nothing is ever dropped —
  // `financials` in particular gates the blue checkmark and publishing itself,
  // so a conference that hid it could neither publish nor be told why.
  //
  // Stable by construction: the comparator returns 0 for equal ranks, so within
  // each band the journey order survives untouched. An intent of `{}` (every
  // conference created before this shipped, and anyone who skipped) boosts
  // nothing, so every row scores 1 except `store` at 2 — and `store` is
  // already last in the array, which makes the order for them exactly the
  // owner's journey order.
  const intent = getConferenceIntent(conference.intent);
  const intentRankOf = intentRank(intent);
  const pendingInJourneyOrder = checklist.filter(c => !c.done);
  const pendingChecklist = [...pendingInJourneyOrder]
    .sort((a, b) => intentRankOf(a.key) - intentRankOf(b.key));
  // Only worth a line when the answer actually moved a row on THIS screen.
  // Compared row by row rather than inferred from the answer, so a conference
  // whose order happens to come out identical (marketing boosts `page`, which
  // already leads) never claims a change the organiser cannot see.
  const intentReordered =
    intent.keys.length > 0 &&
    pendingChecklist.some((c, i) => c.key !== pendingInJourneyOrder[i].key);

  async function handlePublished() {
    // Quiet: swaps the conference row in without flipping the layout's
    // full-screen loading flag, no reason to unmount this page (and lose
    // the just-closed modal state) for a routine post-write confirmation.
    await refreshConferenceQuiet();
    setShowPublishModal(false);
  }

  // Everything done AND verified: the priorities card collapses to one line
  // and the share action becomes its protagonist (owner, 21 Sep 2026).
  const allSetAndVerified = pendingChecklist.length === 0 && !!conference.is_verified;

  return (
    <div
      className="gv-dash relative"
      style={{ fontFamily: OUTFIT, isolation: 'isolate', overflowX: 'clip' }}
    >
      <style>{DASH_CSS}</style>
      <FoundersWelcome conferenceId={conference.id} />
      {/* Decorative bleed: faded organiser glyphs off the dashboard edges,
          tucked behind the content (zIndex -1). */}
      <DecorativeBleed
        zIndex={-1}
        items={[
          { Icon: Gavel, size: 170, top: '-30px', right: '-40px', opacity: 0.045, rotate: -12 },
          // bottom 0, never negative: overflow-x is clipped but overflow-y is
          // not, so a glyph hanging below the page used to add a scroll of its own.
          { Icon: UsersRound, size: 150, bottom: 0, left: '-38px', opacity: 0.04 },
          { Icon: Globe2, size: 110, top: '55%', right: '-24px', opacity: 0.035 },
        ]}
      />

      {/* ── Header, one row: identity, the money strip, status ──
          The money is one line here now instead of a card inside the
          applicants tile (owner: "make the financials much smaller"). */}
      <div className="flex items-center gap-x-4 gap-y-2 flex-wrap flex-shrink-0" style={{ marginBottom: 12 }}>
        <div className="flex items-center gap-3 min-w-0" style={{ flex: '1 1 260px' }}>
          <LogoDisc
            src={conference.logo_url}
            alt={conference.acronym}
            size={36}
            fallbackText={conference.acronym.slice(0, 2)}
          />
          <div className="min-w-0">
            <p style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.deepGold }}>
              {conference.acronym}{confYear ? ` · ${confYear}` : ''} · Dashboard
            </p>
            <h1 className="font-black flex items-center gap-1.5 min-w-0" style={{ color: NEU.ink, fontFamily: OUTFIT, fontSize: 18, lineHeight: 1.15, marginTop: 1 }}>
              <span className="min-w-0 [overflow-wrap:anywhere]">{conference.full_name}</span>
              <VerifiedCheck verified={conference.is_verified} showUnverified size={18} title={sealTitle} />
            </h1>
          </div>
        </div>
        {/* No money until there is something to show: from the first minute it only said 0.00.
            The launch track shows it once the conference is verified or every step is done. */}
        {(!LAUNCH_TRACK_LIVE || conference.is_verified || trackFinished) && (
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <RevenueReadout
              fee={fee}
              currency={feeCurrency}
              money={money}
              href={`/manage/${slug}/financials`}
            />
          </div>
        )}
      </div>

      {/* Emails the database refused to send because they were empty
          (29 Sep 2026). Nothing is drawn while there is none. */}
      <EmailIssuesNotice conferenceId={conference.id} slug={slug} compact />

      {/* ── The one-screen grid (src/components/conferences/dashboardLayout.tsx).
          From 1024x600 up it takes exactly the window under the top bar and
          nothing grows the page; below that it stacks and scrolls. ── */}
      {LAUNCH_TRACK_LIVE ? (
        <>
          {/* Headless, as in the grid below: the stored checkmark, the
              wizard's outcome and the step-done cards keep working. */}
          <VerificationRefresher doneCount={doneCount} />
          <CreateOutcomeNotice />
          <SetupCompletionNotices
            conferenceId={conference.id}
            items={checklist.map(c => ({ key: c.key, done: c.done }))}
            ready={!!dash && serverDoneLoaded && visitsRead}
          />
          <LaunchDashboard
            conference={conference}
            slug={slug}
            apps={dash.apps}
            acceptedChairs={dialStages.find(s => s.key === 'chairs')?.applied ?? 0}
            money={money}
            statusKeys={serverDone}
            statusLoaded={serverDoneLoaded}
            onChairsProgress={refreshChairInvites}
            onFinishedChange={setTrackFinished}
            truth={{
              page: checklist.find(c => c.key === 'page')?.done ?? false,
              committees: committeeCount > 0,
              applications: applicationsLaunched,
              financials: conferencePaymentsReady(conference),
              chairs: checklist.find(c => c.key === 'chairs')?.done ?? false,
              communications: commsStageDone,
              store: storeStageDone,
            }}
          />
        </>
      ) : (
      <div className="gv-dash-grid">

        {/* Column 1: priorities (shrinks, its rows scroll inside) over the
            activity feed (takes the rest). The feed rises as the priorities
            get done, and owns almost the whole column once they are. */}
        <div className="gv-dash-col1">

        {/* Headless: keeps the stored checkmark in step with the checklist in
            both card states. */}
        <VerificationRefresher doneCount={doneCount} />
        {/* Headless. Says once if the wizard's Publish or a chair invite failed. */}
        <CreateOutcomeNotice />
        {/* Headless. Raises a card as each row leaves the list. */}
        <SetupCompletionNotices
          conferenceId={conference.id}
          items={checklist.map(c => ({ key: c.key, done: c.done }))}
          ready={!!dash && serverDoneLoaded && visitsRead}
        />

        {allSetAndVerified ? (
          <NeuCard className="gv-dash-prio flex flex-col" style={{ padding: '14px 15px', border: BENTO_BORDER, backgroundColor: BENTO_WASH_FOREST, overflowY: 'auto' }}>
            <ShareHero conference={conference} />
            <SponsorListRow />
            <UntoldSeatsRow conferenceId={conference.id} slug={slug} />
          </NeuCard>
        ) : (
        <NeuCard className="gv-dash-prio flex flex-col" style={{ padding: '13px 15px 11px', border: BENTO_BORDER, backgroundColor: BENTO_WASH_FOREST }}>
          <div className="flex items-center justify-between gap-3 flex-shrink-0" style={{ marginBottom: 7 }}>
            <div className="min-w-0">
              <h2 style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 900, color: NEU.ink }}>Set-up Priorities</h2>
              <p style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.muted, marginTop: 1, fontVariantNumeric: 'tabular-nums' }}>
                {doneCount} of {checklist.length} done{doneCount === checklist.length ? '. You are all set.' : ''}
                {' · '}Stuck? See the{' '}
                <Link href="/help#organizers" className="rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ color: NEU.forest, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 2 }}>
                  Help Center
                </Link>
              </p>
            </div>
            <NeuRing value={doneCount} max={checklist.length} size={44} strokeWidth={6} gradient={NEU_GRADIENTS.gold}>
              <span style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 12, color: NEU.ink, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                {doneCount}<span style={{ fontSize: 9, color: NEU.muted }}>/{checklist.length}</span>
              </span>
            </NeuRing>
          </div>

          <VerificationStrip fallbackMinutes={fallbackMinutes} />

          <NeuProgress value={doneCount} max={checklist.length} gradient={NEU_GRADIENTS.gold} thumb height={8} style={{ marginBottom: 9, flexShrink: 0 }} />

          {/* The rows scroll inside the card in the one-screen grid, so a long
              list never pushes the feed below the fold. Finished rows are gone,
              not greyed; the share row is always last. */}
          {/* Pending checkmark steps first, in checklist order; warnings that are
              not steps follow them (prompt 81). The rows scroll inside the card
              with a fade and a chevron while there is more below. */}
          <PrioRowsScroll>
            {pendingChecklist.length === 0 ? (
              /* Every stage is done but the checkmark has not landed yet (the
                 database recomputes it on this visit). The share row below is
                 already the next thing to do. */
              <div
                className="flex items-center gap-2.5 flex-shrink-0"
                style={{
                  padding: '9px 12px', borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(61,122,82,0.18) 0%, rgba(61,122,82,0.06) 100%)',
                  boxShadow: 'inset 0 0 0 1px rgba(61,122,82,0.30)',
                }}
              >
                <Emoji3D name="Party popper" size={24} fallback={CheckCircle2} fallbackColor={NEU.forest} />
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 900, color: NEU.forest, margin: 0, lineHeight: 1.3 }}>
                  Every priority is done
                </p>
              </div>
            ) : (
              <>
                {/* One quiet line, and only when the answer actually moved a
                    row, so the order never looks arbitrary. */}
                {intentReordered && (
                  <p className="flex-shrink-0" style={{ fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 600, color: NEU.muted, margin: '0 0 1px 2px' }}>
                    {/* No "Change this" link: the answer is asked once at creation
                        and is no longer edited in Settings (owner, 12 Oct 2026). */}
                    Ordered around what you told us you need.
                  </p>
                )}
                {pendingChecklist.map(item => (
                  <div key={item.key} className="flex-shrink-0">
                    <NeuChecklistRow
                      done={item.done}
                      icon={item.icon}
                      emoji={item.emoji}
                      gradient={item.gradient}
                      title={item.title}
                      sub={item.sub}
                      onClick={item.onClick}
                      dense
                    />
                  </div>
                ))}
              </>
            )}
            {/* Work, not set-up: outside `checklist`, so the ring never counts it. */}
            <UntoldSeatsRow conferenceId={conference.id} slug={slug} />
            <ShareLinkRow conference={conference} />
          </PrioRowsScroll>
        </NeuCard>
        )}

        {/* Secretariat activity, fills whatever height column 1 has left. */}
        <div className="gv-dash-activity">
          <RecentActivity events={activity} now={now} fill />
        </div>

        </div>

        {/* Applicants against target, per role, on the original applicants dial
            (owner, 23 Sep 2026: applied against the expected head count, with
            accepted inside it). The red "to assign" badge beside the heading,
            one quiet footer line. */}
        <div className="gv-dash-dial gv-dash-cell">
        <NeuCard className="flex flex-col" style={{ padding: '13px 16px 12px', border: BENTO_BORDER, height: '100%' }}>
          <div className="flex items-center justify-between gap-3 flex-shrink-0" style={{ marginBottom: 6, minHeight: 28 }}>
            <h2 className="min-w-0" style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 900, color: NEU.ink, lineHeight: 1.2 }}>
              Applicants Against Target
            </h2>
            <UnallocatedBadge count={unallocated} href={`/manage/${slug}/allocations`} />
          </div>
          <div ref={dialCardRef} className="flex items-center" style={{ flex: 1, minHeight: 0 }}>
            <ApplicantsDial
              stages={dialStages}
              expected={expectedDelegates}
              pledged={pledgedSpots}
              size={dialSize}
              onNavigate={(href) => router.push(href)}
            />
          </div>
          <div className="flex items-center justify-between gap-3 flex-shrink-0" style={{ marginTop: 6 }}>
            <span className="min-w-0" style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
              {societies} delegation{societies === 1 ? '' : 's'} · {committeeCount} committee{committeeCount === 1 ? '' : 's'}
            </span>
            <Link
              href={expectedDelegates > 0 ? `/manage/${slug}/applications` : `/manage/${slug}/settings?tab=conference`}
              className="inline-flex items-center gap-1.5 flex-shrink-0 transition-opacity hover:opacity-70 focus:outline-none"
              style={{
                fontFamily: OUTFIT, fontSize: 11, fontWeight: 800,
                color: NEU.deepGold, textDecoration: 'none',
              }}
            >
              {expectedDelegates > 0 ? 'Review applications' : 'Set an expected head count'}
              <ArrowRight size={12} />
            </Link>
          </div>
        </NeuCard>
        </div>

        <div className="gv-dash-traffic gv-dash-cell">
          <TrafficSourcesCard conferenceId={conference.id} />
        </div>

        {/* Participants over time, across both right-hand columns, taking
            every pixel of height row 2 has (fill mode draws 1:1, so the axis
            type never scales with the card). */}
        <div className="gv-dash-chart gv-dash-cell">
        <NeuCard className="flex flex-col" style={{ padding: '12px 16px 12px', border: BENTO_BORDER, height: '100%' }}>
          {/* The title, legend and an 80 px plot always fit (prompt 68): the card grows rather than squeeze them. */}
          <div style={{ flex: 1, minHeight: 140 }}>
            <ParticipantsChart points={participantSeries} fill />
          </div>
        </NeuCard>
        </div>
      </div>
      )}

      {showPublishModal && (
        <PublishModal
          conference={conference}
          onClose={() => setShowPublishModal(false)}
          onPublished={handlePublished}
        />
      )}

      {showShareModal && (
        <ShareModal
          conference={conference}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
