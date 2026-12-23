'use client';

import { openAuth } from '@/lib/authModal';
import { PayLink } from './participant/PaymentsLocked';
import { Fragment, useEffect, useLayoutEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Globe, MessageCircle, Music, Users, GraduationCap, Monitor, Mail, Landmark, ChevronDown, ChevronLeft, ChevronRight, Check, Circle, X, Plus, ArrowUp, ArrowDown, ArrowUpDown, Star, LayoutDashboard, UserRound, CreditCard, Languages, Cake, Clock, CheckCircle2, Hourglass, XCircle, MinusCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { committeeLanguageCode, committeeLanguageFlag } from '@/lib/committeeLanguage';
import { CircleFlag } from '@/components/CircleFlag';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import Portal from '@/components/Portal';
import RichDescriptionText from '@/components/RichDescriptionText';
import RichDescriptionEditor from '@/components/RichDescriptionEditor';
import { DifficultyTile, levelAccent } from '@/components/DifficultyTile';
import { CardTopic, CommitteeDais, CommitteeInfoDialog, PersonAvatar, committeeHasMore } from '@/app/conferences/[slug]/CommitteeInfoDialog';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { supabase as anonSupabase } from '@/lib/supabase';
import { fetchConferenceCreditSponsored, creditSponsoredLine, useGavellingSponsoredNow } from '@/lib/creditSponsored';
import { CreditSponsoredMark } from '@/components/conferences/SpotlightTag';
import { getFlagUrl, getCountryByName } from '@/lib/countries';
import { effectiveSlotArt, parseGroups, type SlotGroup } from '@/lib/slotGroups';
import { OrganizerPencil } from '@/components/OrganizerPencil';
import ProfileLink from '@/components/ProfileLink';
import { LogoDisc, discLetters } from '@/components/LogoDisc';
import { LogoCropModal } from '@/components/LogoCropModal';
import { uploadConferenceAsset } from '@/lib/conferenceAssets';
// Compact: public price displays abbreviate at 10k (Rp300000 -> Rp300k).
// Checkout/invoice surfaces deliberately keep the exact formatFee.
import { formatFeeCompact } from '@/lib/utils';
import { activeFeePhase, activePhaseFee, type FeePhase } from '@/lib/finance';
import { fetchDelegatePrices, displayDelegatePrice, displayRolePrice, delegatePriceLabel, priceDate, upcomingOpening, type DelegatePrice } from '@/lib/publicFees';
import { hasNothingToPay } from '@/lib/freeRegistration';
import { normalizeSocialUrl } from '@/lib/socialLinks';
import { normalizeBlocks } from '@/lib/customQuestions';
import { appendEditionYear, matchPresetEmblem } from '@/lib/presetNames';
import { conferenceAcronymLabel, conferenceFullNameLabel, conferenceLabels } from '@/lib/conferenceLabels';
import type { PartnerEntry } from '@/components/ConferencePartners';
import PartnerOrbit from '@/components/PartnerOrbit';
import { formatConferenceDates } from '@/lib/conferenceDates';
import ParticipantView from '@/app/conferences/[slug]/participant/ParticipantView';
import { effectiveReleaseTime } from '@/app/conferences/[slug]/participant/shared';
import type { ParticipantAllocation } from '@/app/conferences/[slug]/participant/types';
import RegistrationConfirmation from '@/components/RegistrationConfirmation';
import { NEU, NEU_GRADIENTS, NeuIconDisc } from '@/components/neu';
import { SidebarCardSkeleton } from '@/components/Skeleton';
import Loader from '@/components/Loader';
import VerifiedCheck from '@/components/VerifiedCheck';
import {
  CommitteeEditorModal,
  ModalOverlay,
  MODAL_PANEL_MAX_HEIGHT,
  type EditableCommittee,
} from '@/components/CommitteeEditorModal';
import { useScrollLock } from '@/hooks/useScrollLock';
import { themeCssVars, type ConferenceTheme } from '@/lib/theme';
import { isPreviewFrame, onPreviewMessage } from '@/lib/previewFrame';
import { friendlyError } from '@/lib/friendlyError';
import { reportCrash } from '@/lib/reportCrash';

/** How long the conference page may show nothing but its loader before it offers a
 *  way out. Long enough for a slow phone on venue Wi-Fi, short enough that nobody
 *  sits looking at a spinner wondering whether it is broken. */
const LOAD_WATCHDOG_MS = 12_000;
import { useServerNow } from '@/lib/applicationWindow';
import { RoleApplyCards, type RoleTile } from './RoleApplyCards';
import OtherRolesBlock from './OtherRolesBlock';
import { useFitSticky } from './useFitSticky';
import { ContactOrganisers, conferenceContactEmails, copyEmailWithToast } from './ContactOrganisers';
import { BottomToastHost } from './BottomToast';
import { isGavellingListing, listingMeta } from '@/lib/listings';
import { editionIsOver, todayUtcIso, type NextEdition } from '@/lib/nextEdition';
import { isTestConference } from '@/lib/publicConferences';
import { conferenceImageSrc } from '@/lib/listingImage';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { ListingCta, ListingSourceNote } from './ListingParts';
import EndedEdition from './EndedEdition';
import RemindMeBell from './RemindMeBell';
import JoinTheTeam from './JoinTheTeam';
import ConferenceReviewGate from '@/components/reviews/ConferenceReviewGate';
import ConferenceReviewDialog from '@/components/reviews/ConferenceReviewDialog';
import { reviewWindowOpen } from '@/lib/conferenceReviews';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

const EASE = 'cubic-bezier(0.22,1,0.36,1)';
// The You tab widens the page and drops the rail in place (no reload): the
// width and side padding glide instead of jumping when the tab changes.
const WIDTH_TRANSITION = `max-width 420ms ${EASE}, padding 420ms ${EASE}`;

// Bundled banner presets, same list as manage/[slug]/settings BANNER_PRESETS.
const BANNER_PRESETS = [
  '/banners/preset-1.jpg',
  '/banners/preset-2.jpg',
  '/banners/preset-3.jpg',
  '/banners/preset-4.jpg',
  '/banners/preset-5.jpg',
];

// House modal form styles, same recipe as CommitteeEditorModal.
const modalInputStyle: React.CSSProperties = {
  width: '100%',
  border: '1px solid var(--gv-border)',
  borderRadius: 8,
  padding: '8px 12px',
  fontSize: 14,
  color: 'var(--gv-on-surface)',
  backgroundColor: 'var(--gv-surface)',
  outline: 'none',
  fontFamily: "var(--font-brand), sans-serif",
};

const modalLabelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 11,
  fontWeight: 700,
  color: '#6E5F4E',
  fontFamily: "var(--font-brand), sans-serif",
  letterSpacing: '0.01em',
  marginBottom: 4,
};

// ── Types ──────────────────────────────────────────────────────────────────

interface Conference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  country: string;
  city: string;
  format: string;
  student_level: string;
  start_date: string | null;
  end_date: string | null;
  dates_tbd: boolean | null;
  fee_amount: number;
  fee_currency: string;
  expected_delegates: number;
  description: string | null;
  logo_url: string | null;
  banner_url: string | null;
  is_public: boolean;
  is_verified?: boolean;
  status: string;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  whatsapp_url: string | null;
  website_url: string | null;
  /** A partner that takes applications on its own site (prompt 124, set by us only): every Apply opens it. */
  external_apply_url?: string | null;
  contact_email: string | null;
  organizer_id: string;
  min_age: number | null;
  max_age: number | null;
  allocation_swap_mode: string;
  display_secretariat: SecretariatMember[] | null;
  connect_onboarding_status: string;
  /** The ACTIVE payout method ('stripe' | 'manual' | null) — mutually
   *  exclusive, but each keeps its own setup dormant while inactive. */
  payment_method: string | null;
  external_payment_url: string | null;
  external_payment_note: string | null;
  financial_aid_enabled: boolean;
  aid_questions: unknown[];
  aid_intro: string | null;
  theme: ConferenceTheme | null;
  theme_draft: ConferenceTheme | null;
  show_committees: boolean;
  show_committee_counts: boolean;
  show_taken_countries: boolean;
  /** 'gavelling' on a listing (src/lib/listings.ts): no Apply, our inbox as contact_email. */
  listed_by?: string | null;
  listing_meta?: unknown;
}

interface SecretariatMember {
  name: string;
  avatar_url: string | null;
  title: string | null;
  /** profiles.id, links to the public MUN CV. Absent on rosters written before 18 Sep 2026. */
  user_id?: string | null;
}

interface PartnerConference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
}

/** One `conference_partners` row as this page reads it. Either shape: a linked
 *  conference (partner_conference_id set) or a company typed in by the
 *  organiser (partner_conference_id null + company_* columns). */
interface PartnerLinkRow {
  id: string;
  partner_conference_id: string | null;
  company_name: string | null;
  company_logo_url: string | null;
  company_description: string | null;
  sort_order: number;
  featured: boolean;
  company_url: string | null;
}

interface DisplayChair {
  name: string;
  avatar_url: string | null;
}

interface Committee {
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[] | null;
  difficulty: string;
  committee_type: string;
  /** `conference_committees.groups` jsonb; read through `parseGroups`. */
  groups?: unknown;
  total_slots: number | null;
  delegation_size: number;
  display_chairs: DisplayChair[] | null;
  chair_user_ids: string[] | null;
  logo_url: string | null;
  /** conference_committees.working_language; null = not set (src/lib/committeeLanguage.ts). */
  working_language?: string | null;
}

interface CommitteeSlot {
  country_code: string;
  country_name: string;
  delegation_size: number;
  /** Seat crest and group, see `src/lib/slotGroups.ts`. */
  logo_url?: string | null;
  group_id?: string | null;
}

interface RoleConfig {
  role: string;
  is_enabled: boolean;
  applications_open_at: string | null;
  applications_close_at: string | null;
  fee_amount: number | null;
  fee_currency: string | null;
  auto_accept: boolean;
  payment_timing: string;
  allow_partial_payments: boolean;
  fee_phases: FeePhase[] | null;
  allow_resubmission: boolean;
  hide_dashboard_until_paid?: boolean;
}

/** Order of "most current" for a person's applications here: holding a role,
 *  then under review, then waitlisted, then rejected, then withdrawn. */
const APP_STATUS_RANK: Record<string, number> = {
  accepted: 0, assigned: 0, 'checked-in': 0, submitted: 1, waitlisted: 2, rejected: 3, withdrawn: 4,
};
function appStatusRank(status: string): number {
  return APP_STATUS_RANK[status] ?? 5;
}

interface MyApplication {
  id: string;
  role: string;
  status: string;
  payment_status: string;
  amount_paid: number;
  society_id: string | null;
  self_paid: boolean;
  pledge_type: 'delegation' | null;
  spots_pledged: number | null;
  pledge_confirmed_at: string | null;
  organizer_note: string | null;
  is_head_delegate?: boolean | null;
}

interface ConferenceReview {
  id: string;
  user_id: string;
  rating: number;
  review_text: string | null;
  display_name: string | null;
  created_at: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDateRange(start: string | null, end: string | null): string {
  return formatConferenceDates(start, end, { style: 'dmy-end-year-spaced' });
}

function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// The committee card's shadow. The first layer is the one the card always had,
// tinted by the conference theme. A committee with a level gets a second, much
// fainter layer in that level's own hue (the accent of its level marker), so a
// beginner card and an advanced card differ only when seen side by side.
// Layered rather than swapped, so a custom theme still tints every card.
const COMMITTEE_CARD_SHADOW = '0 10px 30px color-mix(in srgb, var(--gv-main) 8%, transparent)';
function committeeCardShadow(level: string | null | undefined): string {
  const accent = levelAccent(level);
  return accent
    ? `${COMMITTEE_CARD_SHADOW}, 0 6px 18px color-mix(in srgb, ${accent} 10%, transparent)`
    : COMMITTEE_CARD_SHADOW;
}

const ROLE_LABELS: Record<string, string> = {
  delegate: 'Delegate',
  chair: 'Chair',
  'head-delegate': 'Head Delegate',
  'faculty-advisor': 'Faculty Advisor',
  observer: 'Observer',
  crisis: 'Crisis Staff',
  press: 'Press',
  staff: 'Staff',
};

function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? capitalize(role.replace(/-/g, ' '));
}

function fmtReviewDate(iso: string): string {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const d = new Date(iso);
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

// ── Sub-components ────────────────────────────────────────────────────────

/** Small age-limit chip shown near the apply CTA on the dark green card.
 *  Reads "16+", "up to 26" or "16–26" depending on which bounds are set.
 *  A button: hover, focus or a tap shows the explanation in a small popover
 *  (through Portal at fixed coordinates, flipped near the edges), because a
 *  title tooltip never shows on a phone. Escape, a press outside or a scroll
 *  closes it. */
function MinAgeChip({ minAge, maxAge }: { minAge: number | null; maxAge: number | null }) {
  const label =
    minAge != null && maxAge != null ? `${minAge}–${maxAge}`
      : minAge != null ? `${minAge}+`
        : `Up to ${maxAge}`;
  const requirement =
    minAge != null && maxAge != null ? `between ${minAge} and ${maxAge} years old`
      : minAge != null ? `at least ${minAge} years old`
        : `no older than ${maxAge}`;
  const explanation = `This conference requires delegates to be ${requirement} at its start date.`;
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<number | null>(null);
  const openedAt = useRef(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const tipId = `age-tip-${minAge ?? 'x'}-${maxAge ?? 'x'}`;

  const show = useCallback(() => {
    if (closeTimer.current) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const W = Math.min(260, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.right - W, window.innerWidth - W - 12));
    const below = r.bottom + 8;
    const top = below + 90 > window.innerHeight ? Math.max(12, r.top - 98) : below;
    setPos((prev) => { if (!prev) openedAt.current = Date.now(); return { left, top }; });
  }, []);
  const hide = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setPos(null);
  }, []);
  const hideSoon = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => { closeTimer.current = null; setPos(null); }, 150);
  }, []);

  useEffect(() => {
    if (!pos) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      hide();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { hide(); btnRef.current?.focus(); } };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [pos, hide]);
  useEffect(() => () => { if (closeTimer.current) window.clearTimeout(closeTimer.current); }, []);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={`Age limit ${label}. ${explanation}`}
        aria-expanded={!!pos}
        aria-describedby={pos ? tipId : undefined}
        onClick={() => {
          // A tap also fires focus (and emulated hover) first; only a press on
          // an already-open tip closes it.
          if (pos && Date.now() - openedAt.current > 400) hide();
          else show();
        }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(); }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideSoon(); }}
        onFocus={show}
        onBlur={hideSoon}
        className="flex-shrink-0 inline-flex items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)] rounded-full"
        style={{
          color: 'var(--gv-on-main)',
          fontFamily: "var(--font-brand), sans-serif",
          fontSize: '12.5px',
          fontWeight: 700,
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          minHeight: 44,
          minWidth: 44,
          padding: '0 6px',
          margin: '-12px -6px',
        }}
      >
        <Cake size={14} strokeWidth={2.2} aria-hidden />
        {label}
      </button>
      {pos && (
        <Portal>
          <div
            ref={popRef}
            id={tipId}
            role="tooltip"
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(); }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideSoon(); }}
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: 'min(260px, calc(100vw - 24px))',
              zIndex: 1200,
              backgroundColor: 'white',
              color: '#3B342C',
              borderRadius: 12,
              padding: '10px 12px',
              boxShadow: '0 8px 28px color-mix(in srgb, var(--gv-main) 22%, transparent)',
              fontFamily: "var(--font-brand), sans-serif",
              fontSize: 13,
              lineHeight: 1.45,
            }}
          >
            {explanation}
          </div>
        </Portal>
      )}
    </>
  );
}

/** The conference description. On phones (below 640px) it is clamped to 10
 *  lines with a "Read more" / "Show less" button; the whole text is always in
 *  the HTML (the clamp is CSS only), so crawlers and screen readers get all of
 *  it. The button shows only when the clamp actually hides something. */
function ConferenceDescription({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const measure = () => {
      const next = el.scrollHeight - el.clientHeight > 2;
      setOverflows((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [expanded, text]);
  const id = 'conference-description';
  return (
    <>
      <p
        id={id}
        ref={ref}
        className={`text-[15px] ${expanded ? '' : 'max-sm:line-clamp-10'}`}
        style={{ color: '#3B342C', fontFamily: "var(--font-brand), sans-serif", whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.9, margin: 0 }}
      >
        <RichDescriptionText text={text} />
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => {
            if (expanded) {
              // Collapsing from far down the text: bring its start back into view.
              const el = ref.current;
              if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
            }
            setExpanded((v) => !v);
          }}
          className="sm:hidden mt-2 min-h-11 focus:outline-none focus-visible:underline"
          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--gv-main)', fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: 14, textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </>
  );
}

/** An application status as an icon plus a plain word (CLAUDE.md §8), never a
 *  capitals chip. Presentation only: the stored status value is untouched. */
const APP_STATUS_MARK: Record<string, { word: string; icon: LucideIcon }> = {
  submitted: { word: 'Submitted', icon: Clock },
  accepted: { word: 'Accepted', icon: CheckCircle2 },
  assigned: { word: 'Allocated', icon: CheckCircle2 },
  'checked-in': { word: 'Checked in', icon: CheckCircle2 },
  waitlisted: { word: 'Waitlisted', icon: Hourglass },
  rejected: { word: 'Not accepted', icon: XCircle },
  withdrawn: { word: 'Withdrawn', icon: MinusCircle },
};
function appStatusMark(status: string): { word: string; icon: LucideIcon } {
  return APP_STATUS_MARK[status] ?? { word: status.charAt(0).toUpperCase() + status.slice(1).replace(/-/g, ' '), icon: Clock };
}

function StarRow({ rating, size = 13 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          size={size}
          strokeWidth={1.8}
          style={{
            color: i <= rating ? 'var(--gv-accent)' : 'rgba(154,138,120,0.4)',
            fill: i <= rating ? 'var(--gv-accent)' : 'none',
          }}
        />
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: ConferenceReview }) {
  return (
    <div
      className="rounded-2xl px-5 py-4"
      style={{ border: '1px solid color-mix(in srgb, var(--gv-border) 70%, transparent)', backgroundColor: 'rgba(237,231,216,0.25)' }}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="flex items-center justify-center flex-shrink-0"
            style={{
              width: '30px', height: '30px', borderRadius: '9999px',
              backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)',
              fontSize: '12px', fontWeight: 700, fontFamily: "var(--font-brand), sans-serif",
            }}
          >
            {(review.display_name ?? 'V').charAt(0).toUpperCase()}
          </span>
          <span className="text-[13.5px] font-semibold min-w-0 [overflow-wrap:anywhere]" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
            {review.display_name ?? 'Verified delegate'}
          </span>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <StarRow rating={review.rating} />
          <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 500, fontVariantNumeric: 'tabular-nums', fontSize: '10px', color: 'var(--gv-muted)', letterSpacing: '0.01em' }}>
            {fmtReviewDate(review.created_at)}
          </span>
        </div>
      </div>
      {review.review_text && (
        <p className="text-[13.5px] mt-3" style={{ color: '#3B342C', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.75, margin: '12px 0 0 0' }}>
          {review.review_text}
        </p>
      )}
    </div>
  );
}

function SortButton({ label, dir, onClick }: { label: string; dir: 'asc' | 'desc' | null; onClick: () => void }) {
  const active = dir !== null;
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-3.5 py-2 min-h-11 sm:min-h-0 rounded-full text-[10.5px] font-bold transition-colors focus:outline-none gv-lift"
      style={{
        backgroundColor: active ? 'var(--gv-main)' : 'rgba(237,231,216,0.5)',
        color: active ? 'var(--gv-on-main)' : '#6B5F52',
        border: active ? '1px solid var(--gv-main)' : '1px solid color-mix(in srgb, var(--gv-border) 90%, transparent)',
        fontFamily: "var(--font-brand), sans-serif",
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {label}
      {dir === 'asc' ? (
        <ArrowDown size={12} strokeWidth={2.4} />
      ) : dir === 'desc' ? (
        <ArrowUp size={12} strokeWidth={2.4} />
      ) : (
        <ArrowUpDown size={12} strokeWidth={2} style={{ opacity: 0.5 }} />
      )}
    </button>
  );
}

/** Cycling committee-type filter pill: all → GA only → crisis only → all. Shares the SortButton pill styling. */
function TypeFilterButton({ mode, onClick }: { mode: 'ga' | 'crisis' | null; onClick: () => void }) {
  const active = mode !== null;
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-3.5 py-2 min-h-11 sm:min-h-0 rounded-full text-[10.5px] font-bold transition-colors focus:outline-none gv-lift"
      style={{
        backgroundColor: active ? 'var(--gv-main)' : 'rgba(237,231,216,0.5)',
        color: active ? 'var(--gv-on-main)' : '#6B5F52',
        border: active ? '1px solid var(--gv-main)' : '1px solid color-mix(in srgb, var(--gv-border) 90%, transparent)',
        fontFamily: "var(--font-brand), sans-serif",
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {mode === 'ga' ? 'GA only' : mode === 'crisis' ? 'Crisis only' : 'GA / Crisis'}
      {active ? (
        <Check size={12} strokeWidth={2.4} />
      ) : (
        <ArrowUpDown size={12} strokeWidth={2} style={{ opacity: 0.5 }} />
      )}
    </button>
  );
}

function SectionCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-[20px] p-6 md:p-7 ${className}`}
      style={{
        backgroundColor: 'var(--gv-surface)',
        border: '1px solid var(--gv-border)',
        boxShadow: '0 1px 3px color-mix(in srgb, var(--gv-main) 4%, transparent)',
      }}
    >
      {children}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────

type TabKey = 'overview' | 'participant' | 'reviews';
/** Left-to-right order of the tab strip. A switch slides the incoming pane in
 *  from the right when moving forward through this list, from the left when
 *  moving back. */
const TAB_ORDER: readonly TabKey[] = ['overview', 'participant', 'reviews'];

export interface ConferenceDetailClientProps {
  /** Which route segment mounted this component: the plain landing page
   *  (description-only), a /role or /role/[role] participant route, or
   *  /reviews. Seeds the tab, so every one of those URLs stays a real,
   *  shareable deep link; thin page.tsx files pass it in explicitly from
   *  their own route rather than the component guessing it from the URL.
   *  After mount the tab is client state — see `showTab`. */
  initialView: TabKey;
  /** The conference row, fetched on the server so the page's real content —
   *  name, acronym, dates, place — is in the HTML a crawler receives rather
   *  than arriving later behind a spinner. Null for a private conference,
   *  where the server deliberately fetches nothing and the client's authed
   *  path takes over. */
  initialConference?: Conference | null;
  /** Committee names and topics, same reason. */
  initialCommittees?: Committee[];
  /** The role segment from /conferences/[slug]/role/[role], or null on the
   *  bare /role resolver route (initialView === 'overview' | 'reviews'
   *  never carry a role). Seeds `activeRole`. */
  initialRole?: string | null;
  /** Server-rendered content drawn at the foot of Overview (page.tsx passes
   *  ConferenceFacts: the plain summary and the hub links), so it is in the
   *  raw HTML. Only the landing page passes it. */
  overviewFooter?: React.ReactNode;
  /** The hubs the hero's place links to (src/lib/countryHubs.ts), worked out
   *  on the server so the link is in the raw HTML and never points at a hub
   *  that does not exist: the country (its ISO code in the hero) and, for an
   *  online conference, the online hub. Only the landing page passes it. */
  placeLinks?: { country: { href: string; label: string } | null; online: { href: string; label: string } | null } | null;
  /** Server-built "About" section (ConferenceAbout.tsx) for a thin
   *  description, mounted right below the description on Overview. */
  aboutFallback?: React.ReactNode;
  /** The same About facts without a card or heading, drawn inside the description card. */
  aboutInline?: React.ReactNode;
  /** The UTC day the server drew this page ('YYYY-MM-DD'), so the first paint agrees with it on
   *  whether the conference is over. Only the landing page passes it and `nextEdition`. */
  renderedOn?: string;
  /** Where a finished conference points (src/lib/nextEdition.ts). */
  nextEdition?: NextEdition | null;
}

/** The roles whose opening sends the reminder email (_conference_taking_applications). */
const REMINDER_ROLES = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'];

export default function ConferenceDetailClient({ initialView, initialRole = null, initialConference = null, initialCommittees = [], overviewFooter = null, placeLinks = null, aboutFallback = null, aboutInline = null, renderedOn, nextEdition = null }: ConferenceDetailClientProps) {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();
  const { user, session, loading: authLoading } = useAuth();

  // Organizer theme preview (?preview=1): same shape as the apply flow's own
  // preview gate. A stranger appending ?preview=1 gets canPreview false and
  // therefore the published theme, exactly as today. Read via
  // window.location.search like every other query flag on this page (see the
  // ?tab=/?role=/?payment= effects below) rather than next/navigation's
  // useSearchParams(), which would force a Suspense boundary around this
  // component and opt the page out of the static/ISR rendering the server
  // component above deliberately seeds for crawlers.
  const [isPreview, setIsPreview] = useState(false);
  useEffect(() => {
    setIsPreview(new URLSearchParams(window.location.search).get('preview') === '1');
  }, []);
  const [canPreview, setCanPreview] = useState(false);
  const previewing = isPreview && canPreview;

  // The organiser dashboard's phone (src/lib/previewFrame.ts): this same page inside an iframe,
  // seen as a visitor sees it. In there nothing is counted, no site-wide pop-up opens, the
  // organiser's own controls and reads are skipped, and the dashboard can push colours and a
  // description in while they are being typed (before anything is saved). Decided in an effect,
  // so the server HTML and the first client render are identical.
  const [inFrame, setInFrame] = useState(false);
  const [liveTheme, setLiveTheme] = useState<ConferenceTheme | null>(null);
  const [liveDescription, setLiveDescription] = useState<string | null>(null);
  // A banner or logo saved a moment ago on the dashboard: a key that is present wins over the
  // page's own copy (null clears it), so the phone changes at once, before any reload.
  const [liveImages, setLiveImages] = useState<{ banner_url?: string | null; logo_url?: string | null }>({});
  useEffect(() => {
    if (!isPreviewFrame()) return;
    setInFrame(true);
    // The phone is only the page: a tap on a link must not take it somewhere else (scrolling still
    // works). Next's Link skips its own navigation when the click is already default-prevented.
    const blockLinks = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') ?? '';
      if (href.startsWith('#')) return;
      e.preventDefault();
    };
    document.addEventListener('click', blockLinks, true);
    document.addEventListener('auxclick', blockLinks, true);
    const off = onPreviewMessage((msg) => {
      if (msg.type === 'theme') setLiveTheme(msg.theme ?? {});
      else if (msg.type === 'description') setLiveDescription(typeof msg.description === 'string' ? msg.description : '');
      else if (msg.type === 'images') {
        setLiveImages(prev => ({
          ...prev,
          ...('banner_url' in msg ? { banner_url: msg.banner_url ?? null } : {}),
          ...('logo_url' in msg ? { logo_url: msg.logo_url ?? null } : {}),
        }));
      }
    });
    return () => {
      off();
      document.removeEventListener('click', blockLinks, true);
      document.removeEventListener('auxclick', blockLinks, true);
    };
  }, []);

  const [conference, setConference] = useState<Conference | null>(initialConference);
  const [committees, setCommittees] = useState<Committee[]>(initialCommittees);
  const [roleConfigs, setRoleConfigs] = useState<RoleConfig[]>([]);
  // The roles were really read: "nothing is open" from a failed read must not offer a reminder.
  const [rolesRead, setRolesRead] = useState(false);
  const [today, setToday] = useState(() => renderedOn ?? todayUtcIso());
  useEffect(() => { setToday(todayUtcIso()); }, []);
  /* Pricing read through the RLS-bypassing fees view, so an unpublished
     conference still shows its real price to a visitor holding the link. */
  const [viewPrice, setViewPrice] = useState<DelegatePrice | null>(null);
  const [myApplications, setMyApplications] = useState<MyApplication[]>([]);
  const [loading, setLoading] = useState(!initialConference);
  const [notFound, setNotFound] = useState(false);
  /**
   * THIS PAGE MUST NEVER SIT ON ITS LOADER FOREVER (7 Oct 2026, owner: a conference page
   * "is not loading").
   *
   * `fetchAll` is a long sequence of awaits with no try/catch, called from an effect with
   * no `.catch`. One rejected await left `loading` and `participantDataLoading` true for
   * good: a full-screen spinner, no error boundary (an unhandled rejection is not a render
   * error, so nothing was reported either) and nothing the reader could do but guess. An
   * await that never SETTLES did the same, which is reachable whenever a token refresh
   * hangs on a page a signed-in viewer opens.
   *
   * So there are now two guards: the catch below, and a watchdog that gives up on the
   * spinner. Both end in the same recoverable screen with Try again.
   */
  const [loadError, setLoadError] = useState('');
  const [myAllocation, setMyAllocation] = useState<ParticipantAllocation | null>(null);
  // Distinct from `loading`: the conference/committees essentials resolve
  // (and clear `loading`) before this signed-in viewer's own applications and
  // allocation are fetched, further down in the same fetchAll pass. Without
  // this its own flag, the participant column and sidebar card would render
  // their real empty states ("No open applications", not-assigned copy) for a
  // beat before the actual data lands and overwrites them — an empty state
  // must be a conclusion, never a placeholder. True whenever auth is still
  // resolving too, since there's nothing to show until we know who's asking.
  const [participantDataLoading, setParticipantDataLoading] = useState(true);
  // Existing-user claim (claim_my_imported_applications): a person who
  // already had an account when an organizer imported them never went
  // through the signup claim flow. Attempted once per conference per page
  // load (the ref survives re-renders and silent refreshes alike, so it
  // never re-fires just because fetchAll runs again), before the
  // applications/allocation fetch below so a newly-attached row shows up in
  // the very first real fetch rather than needing a second reload.
  const claimAttemptedForRef = useRef<string | null>(null);
  const [justClaimedCount, setJustClaimedCount] = useState(0);
  // Which tab is showing is client state, seeded from whichever route mounted
  // this component. /conferences/[slug], /role[/role] and /reviews all remain
  // real routes and valid deep links — they just decide where you land.
  // Switching afterwards never navigates: `showTab` moves this state and
  // rewrites the URL with history.pushState, so the conference, committees,
  // reviews, applications and allocation are fetched once per visit rather
  // than once per tab, and coming back to a tab shows what's already here.
  const [activeTab, setActiveTab] = useState<TabKey>(initialView);
  const [activeRole, setActiveRole] = useState<string | null>(initialRole);
  // Bumped by ?ask=organisers (the locked pay buttons' Contact link):
  // ParticipantView opens its Ask the Organisers section, then resets it to 0.
  const [askOrganisersRequest, setAskOrganisersRequest] = useState(0);
  /** +1 = the incoming pane slides in from the right, -1 from the left. */
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  // The pane animation is for *switching*, not for arriving. Without this the
  // keyframes (which start at opacity 0) would also run on first paint, giving
  // every page load a gratuitous fade — and leaving the column invisible until
  // shown if the page was opened in a background tab, where Chrome freezes
  // animations. Nothing animates until the reader actually changes tab.
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false);
  // Read by popstate and by callbacks that would otherwise close over a stale
  // tab; assigned eagerly in showTab so back-to-back switches read the truth.
  const activeTabRef = useRef<TabKey>(initialView);
  const paneRef = useRef<HTMLDivElement | null>(null);
  // The Overview / You / Reviews bar. Every scroll that brings the views back
  // to their top lands on THIS bar, below the fixed site-nav pill (its
  // scroll-margin is 84px from lg, where the pill exists), never on the pane:
  // landing the pane at the top left the bar sitting under the pill.
  const viewsRef = useRef<HTMLElement | null>(null);
  // The segmented switcher's sliding white segment, measured from the active
  // tab (owner, 19 Oct 2026: the plain text tabs did not read as sections).
  const [viewsThumb, setViewsThumb] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const nav = viewsRef.current;
    if (!nav) return;
    const measure = () => {
      const on = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!on) return;
      setViewsThumb((prev) => (prev && prev.left === on.offsetLeft && prev.width === on.offsetWidth
        ? prev : { left: on.offsetLeft, width: on.offsetWidth }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  });

  const tabHref = useCallback((tab: TabKey, role: string | null) => {
    if (tab === 'reviews') return `/conferences/${slug}/reviews`;
    if (tab === 'participant') {
      return role ? `/conferences/${slug}/role/${encodeURIComponent(role)}` : `/conferences/${slug}/role`;
    }
    return `/conferences/${slug}`;
  }, [slug]);

  /**
   * Switch tab without navigating.
   *
   * `historyMode`: 'push' leaves a history entry so Back returns to the
   * previous tab, 'replace' rewrites in place (URL cleanups, role resolution),
   * 'none' skips the write entirely (used when *responding* to popstate).
   *
   * Native pushState rather than router.push on purpose: Next patches
   * pushState/replaceState so usePathname stays in sync and the internal route
   * tree is copied onto the new entry — which means popstate later restores
   * (ACTION_RESTORE) instead of reloading, and nothing remounts or refetches.
   */
  const showTab = useCallback((
    tab: TabKey,
    role: string | null = null,
    historyMode: 'push' | 'replace' | 'none' = 'push',
  ) => {
    const from = TAB_ORDER.indexOf(activeTabRef.current);
    const to = TAB_ORDER.indexOf(tab);
    if (to !== from) {
      setSlideDir(to > from ? 1 : -1);
      setHasSwitchedTab(true);
    }
    activeTabRef.current = tab;
    setActiveTab(tab);
    setActiveRole(tab === 'participant' ? role : null);
    if (historyMode !== 'none') {
      const href = tabHref(tab, tab === 'participant' ? role : null);
      // A leftover query (?payment=…, legacy ?tab=…) counts as a difference —
      // the rewrite is what strips it.
      if (href !== window.location.pathname || window.location.search) {
        window.history[historyMode === 'replace' ? 'replaceState' : 'pushState'](null, '', href);
      }
    }
  }, [tabHref]);

  // Scroll correction, AFTER the swap has actually laid out — measuring inside
  // showTab reads the outgoing pane and is useless. The panes are wildly
  // different heights (Reviews is short, Overview carries the committee
  // carousel), and when the short one grows Chrome's scroll anchoring keeps the
  // footer put by shoving scrollY down — observed jumping a reader from 874 to
  // 3530, i.e. into the middle of a pane they'd never seen the top of. If the
  // pane has ended up above the viewport, put them back at its top. Instant,
  // not smooth: a second-long glide across 2500px reads as the page running
  // away, and this way there is no motion to reduce. Already-in-view (the
  // normal case, switching from the top) is left alone.
  useEffect(() => {
    if (!hasSwitchedTab) return;
    const el = paneRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top >= 0) return;
    // Land the views bar itself just below the site-nav pill (its
    // scroll-margin), so the bar is never left under the pill. It used to put
    // the PANE at 78px, which parked the 49px bar (plus its 28px margin) at
    // y 1 to 50: exactly where the fixed pill sits from 1024px.
    const views = viewsRef.current;
    if (views) views.scrollIntoView({ block: 'start', behavior: 'auto' });
    else window.scrollTo({ top: Math.max(0, window.scrollY + top - 161), behavior: 'auto' });
  }, [activeTab, hasSwitchedTab]);

  // Stable identities: ParticipantView's role-resolution effect depends on
  // these, and a fresh arrow every render would re-run it every render.
  const resolveRole = useCallback((role: string) => showTab('participant', role, 'replace'), [showTab]);
  const selectRole = useCallback((role: string) => showTab('participant', role), [showTab]);

  // Back/Forward. Next's own popstate handler restores its route tree (which
  // is identical across these three entries, so it re-renders nothing); this
  // reads the tab back out of the URL it landed on. Any other path belongs to
  // a genuinely different route — leave it to Next.
  useEffect(() => {
    const base = `/conferences/${slug}`;
    const onPop = () => {
      const path = window.location.pathname.replace(/\/+$/, '') || '/';
      if (path === base) showTab('overview', null, 'none');
      else if (path === `${base}/reviews`) showTab('reviews', null, 'none');
      else if (path === `${base}/role`) showTab('participant', null, 'none');
      else if (path.startsWith(`${base}/role/`)) {
        showTab('participant', decodeURIComponent(path.slice(`${base}/role/`.length)), 'none');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [slug, showTab]);

  // NOTE ON <title>: each of the three URLs is still its own route with its own
  // generateMetadata, and anyone arriving at one directly — a person, a crawler,
  // a link unfurler — gets that route's server-rendered title, canonical and OG
  // tags exactly as before. What no longer happens is the title changing as you
  // move between tabs in a session: the mounted route is the one you entered on,
  // and React keeps that route's <title> in the head. Setting document.title
  // imperatively here does NOT fix it (React re-inserts the mounted route's
  // title above it in tree order, so the browser reads the old one and you're
  // left with two disagreeing title elements) — don't reach for that again.

  // Backward compatibility: the tab/role state used to live in query params
  // on this one URL (?tab=participant, ?tab=reviews, ?role=<x>), so every
  // link already sent in an email or bookmarked still carries them. They can
  // only ever arrive on the plain landing route (the only URL that existed
  // before /role and /reviews did), translate once, on mount — in place now,
  // so an old link costs one render instead of a second page load.
  useEffect(() => {
    if (initialView !== 'overview') return;
    const qs = new URLSearchParams(window.location.search);
    const tab = qs.get('tab');
    const role = qs.get('role');
    if (tab === 'reviews') {
      showTab('reviews', null, 'replace');
      return;
    }
    if (tab === 'participant' || role) {
      showTab('participant', role, 'replace');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Every participant lands on You (owner, 19 Oct 2026; widened 21 Oct 2026:
  // "anyone with an application or role in this conference", organisers who
  // also applied included). A plain visit to the landing URL opens their
  // dashboard in place, once per visit, never after the reader picked a tab
  // and never on a ?tab= or ?preview= link. Visitors without a role keep the
  // public Overview. No flash of Overview on a repeat visit: a per-user,
  // per-conference hint in localStorage switches the moment the user is known
  // (before the applications arrive; You shows its own skeleton meanwhile),
  // and the read then confirms or undoes it. The switch is silent: no slide,
  // no scroll, the URL rewritten in place.
  const autoYouDoneRef = useRef(false);
  const autoYouByHintRef = useRef(false);
  // While the hinted switch waits for the applications, the page already takes
  // the You layout (no rail), so nothing jumps when they arrive.
  const [youHinted, setYouHinted] = useState(false);
  const autoYouHintKey = user ? `gavelling-conf-you:${slug}:${user.id}` : null;
  const silentShowTab = useCallback((tab: TabKey) => {
    activeTabRef.current = tab;
    setActiveTab(tab);
    setActiveRole(null);
    const href = tabHref(tab, null);
    if (href !== window.location.pathname || window.location.search) window.history.replaceState(null, '', href);
  }, [tabHref]);
  const autoYouBlocked = () => {
    if (initialView !== 'overview' || hasSwitchedTab) return true;
    const qs = new URLSearchParams(window.location.search);
    return qs.has('tab') || qs.has('role') || qs.has('preview') || qs.has('payment') || qs.has('ask');
  };
  useEffect(() => {
    if (!autoYouHintKey || autoYouDoneRef.current || autoYouByHintRef.current) return;
    if (autoYouBlocked() || activeTabRef.current !== 'overview') return;
    let hinted = false;
    try { hinted = localStorage.getItem(autoYouHintKey) === '1'; } catch { /* storage blocked */ }
    if (!hinted) return;
    autoYouByHintRef.current = true;
    setYouHinted(true);
    silentShowTab('participant');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoYouHintKey]);
  useEffect(() => {
    if (autoYouDoneRef.current || participantDataLoading || authLoading) return;
    autoYouDoneRef.current = true;
    setYouHinted(false);
    const participant = myApplications.some(a => a.status !== 'withdrawn');
    if (autoYouHintKey) {
      try {
        if (participant) localStorage.setItem(autoYouHintKey, '1');
        else localStorage.removeItem(autoYouHintKey);
      } catch { /* storage blocked */ }
    }
    if (autoYouByHintRef.current) {
      // The hint was wrong (no role any more) and the reader has not moved: back to Overview.
      if (!participant && !hasSwitchedTab && activeTabRef.current === 'participant') silentShowTab('overview');
      return;
    }
    if (!participant || autoYouBlocked() || activeTabRef.current !== 'overview') return;
    silentShowTab('participant');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [participantDataLoading, authLoading, myApplications]);
  // Perceived-perf: warm the apply route's JS chunk + loading UI so the "Apply"
  // CTA (which navigates via router.push) feels instant. Prefetch is a no-op in
  // dev and safe/idempotent in prod; does not change any data semantics.
  const conferenceKnown = !!conference;
  const externalApplyUrl = conference?.external_apply_url ?? null;
  useEffect(() => {
    if (!slug || !conferenceKnown || externalApplyUrl) return; // applications on their own site: the form is never opened
    if (isPreviewFrame()) return; // the dashboard's phone: nothing is warmed for a page nobody applies on
    router.prefetch(`/conferences/${slug}/apply`);
  }, [slug, router, conferenceKnown, externalApplyUrl]);
  /** THE one way a role card opens an application: our form, or the partner's own site. */
  const openApply = (role: string) => {
    if (externalApplyUrl) window.open(externalApplyUrl, '_blank', 'noopener,noreferrer');
    else router.push(`/conferences/${slug}/apply?role=${role}`);
  };
  // Stripe checkout return (?payment=success|cancelled from create-checkout's
  // success_url/cancel_url, still targets the plain landing URL). Off the
  // participant tab, switch to it in place so the confirmation banner below
  // actually has somewhere to render (this used to be a router.replace to
  // /role, i.e. a second full page load on the way back from Stripe). Either
  // way the query is consumed once and stripped, so a refresh never
  // re-triggers it.
  const [paymentReturn, setPaymentReturn] = useState<'success' | 'cancelled' | null>(null);
  const [paymentConfirming, setPaymentConfirming] = useState(false);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [paymentTimedOut, setPaymentTimedOut] = useState(false);
  const pollStartedRef = useRef(false);
  useEffect(() => {
    const payment = new URLSearchParams(window.location.search).get('payment');
    if (payment !== 'success' && payment !== 'cancelled') return;
    if (initialView !== 'participant') showTab('participant', null, 'replace');
    else window.history.replaceState(null, '', window.location.pathname);
    setPaymentReturn(payment);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The webhook is the only authority on payment state — this just polls the
  // application row every 2s (max ~20s) waiting for it to reflect what the
  // webhook already applied, then refreshes the panel. Never marks anything
  // paid client-side.
  useEffect(() => {
    if (paymentReturn !== 'success') return;
    if (authLoading || loading || !user || !session || !conference) return;
    if (pollStartedRef.current) return;
    pollStartedRef.current = true;

    setPaymentConfirming(true);
    const conferenceId = conference.id;
    const userId = user.id;
    const accessToken = session.access_token;
    const snapshot = new Map(myApplications.map(a => [a.id, `${a.payment_status}:${a.amount_paid}`]));
    let attempts = 0;
    let cancelled = false;

    const tick = async () => {
      attempts++;
      const authed = getAuthedClient(accessToken);
      const { data } = await authed
        .from('applications')
        .select('id, payment_status, amount_paid')
        .eq('conference_id', conferenceId)
        .eq('user_id', userId);
      if (cancelled) return;
      const rows = (data ?? []) as { id: string; payment_status: string; amount_paid: number }[];
      const changed = rows.some(r => {
        const prev = snapshot.get(r.id);
        return prev !== undefined && prev !== `${r.payment_status}:${r.amount_paid}`;
      });
      if (changed) {
        setPaymentConfirming(false);
        setPaymentConfirmed(true);
        fetchAll({ silent: true });
        return;
      }
      if (attempts >= 10) {
        setPaymentConfirming(false);
        setPaymentTimedOut(true);
        return;
      }
      setTimeout(tick, 2000);
    };
    tick();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentReturn, authLoading, loading, user, session, conference]);
  // The delegation name on the confirmation pass. `applications` only carries
  // society_id, so the name is one extra read, and only ever when the moment
  // is actually on screen.
  const [confirmationDelegation, setConfirmationDelegation] = useState<string | null>(null);
  useEffect(() => {
    if (paymentReturn !== 'success' || !session) return;
    const app = myApplications.find(a => a.role === activeRole) ?? myApplications[0] ?? null;
    const societyId = app?.society_id ?? null;
    if (!societyId) { setConfirmationDelegation(null); return; }
    let cancelled = false;
    (async () => {
      const { data } = await getAuthedClient(session.access_token)
        .from('societies')
        .select('name')
        .eq('id', societyId)
        .maybeSingle();
      if (!cancelled) setConfirmationDelegation((data as { name?: string } | null)?.name ?? null);
    })();
    return () => { cancelled = true; };
  }, [paymentReturn, session, myApplications, activeRole]);
  // Committee roster / occupancy (public reads)
  const [committeeSlots, setCommitteeSlots] = useState<Record<string, CommitteeSlot[]>>({});
  // Per committee, country_code -> seats_taken (1 or 2) — a double country
  // can be half-filled, so this needs the count, not just membership.
  const [committeeOccupied, setCommitteeOccupied] = useState<Record<string, Record<string, number>>>({});
  // The public page names a chair only once they have accepted
  // (`display_chairs`); an unanswered invite shows nothing at all.
  // The committee whose "Show more" pop-up is open.
  const [committeeInfoId, setCommitteeInfoId] = useState<string | null>(null);
  const [expandedRoster, setExpandedRoster] = useState<string | null>(null);
  // The committee roster modal is a modal — freeze the conference page behind it.
  useScrollLock(!!expandedRoster);
  // The right rail sticks below the nav pill only while it fits the window;
  // taller, it sticks by its bottom edge instead (useFitSticky).
  const railRef = useRef<HTMLDivElement>(null);
  useFitSticky(railRef, !loading && !authLoading);
  const [pricingOpen, setPricingOpen] = useState(false);
  // Committee carousel + sorting (click: asc -> desc -> reset)
  const carouselRef = useRef<HTMLDivElement>(null);
  const [sortKey, setSortKey] = useState<'' | 'difficulty' | 'availability' | 'type'>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  // Anchor the committee slider to the MIDDLE: when the set fits, `justify-content: safe center`
  // (on the track's inline style) centers it; when it overflows, start scrolled to the centre so
  // the user pans out to the sides. Re-centres on a new arrangement (list / sort / tab change) and
  // on resize, but never fights the user once they've scrolled.
  const committeeUserScrolledRef = useRef(false);
  const committeeProgrammaticScrollRef = useRef(false);
  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    // New arrangement: allow a fresh re-centre.
    committeeUserScrolledRef.current = false;
    const centre = () => {
      const node = carouselRef.current;
      if (!node) return;
      const overflow = node.scrollWidth - node.clientWidth;
      if (overflow > 1 && !committeeUserScrolledRef.current) {
        committeeProgrammaticScrollRef.current = true;
        node.scrollLeft = overflow / 2;
        requestAnimationFrame(() => { committeeProgrammaticScrollRef.current = false; });
      }
    };
    const onScroll = () => {
      if (committeeProgrammaticScrollRef.current) return;
      committeeUserScrolledRef.current = true; // honour manual scrolling
    };
    const onResize = () => centre();
    // Measure after paint so scrollWidth/clientWidth are final. rAF handles the normal
    // (visible) case; a short timeout is a fallback for when rAF is throttled (e.g. the
    // page mounts in a hidden/background tab).
    const raf = requestAnimationFrame(centre);
    const to = setTimeout(centre, 80);
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(to);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
    // `loading` / `authLoading` matter because the whole page early-returns a skeleton
    // while either is true — the carousel (and its ref) only mounts once they clear.
  }, [committees, sortKey, sortDir, activeTab, loading, authLoading]);
  // Role-aware sidebar: organizer detection + one-button apply role picker
  const [organizerRole, setOrganizerRole] = useState<string | null>(null);
  // Reviews
  const [reviews, setReviews] = useState<ConferenceReview[]>([]);
  const [predReviews, setPredReviews] = useState<ConferenceReview[]>([]);
  const [predAcronym, setPredAcronym] = useState<string | null>(null);
  // The review pop-up opened from the Reviews tab (the automatic one is
  // ConferenceReviewGate, src/components/reviews/).
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  // Partners: mutually-approved conferences and organiser-added companies,
  // flattened into one display shape by the loader below. Shown as circles on
  // the rim of the header logo (PartnerOrbit, owner 21 Oct 2026); there is no
  // partners strip in the Overview any more.
  const [partners, setPartners] = useState<PartnerEntry[]>([]);
  // Organizer in-place editing (only reachable when isOrganizerViewer)
  const [editModal, setEditModal] = useState<null | 'banner' | 'logo' | 'description' | 'about'>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [assetUploading, setAssetUploading] = useState(false);
  // Logo picked but not yet uploaded, the drag-to-fit crop modal is open.
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);
  const [descDraft, setDescDraft] = useState('');
  const [aboutDraft, setAboutDraft] = useState({
    contact_email: '', instagram_url: '', facebook_url: '', tiktok_url: '', whatsapp_url: '', website_url: '',
  });
  // Committee editor, { committee: null } = create flow, set = edit flow
  const [committeeEditor, setCommitteeEditor] = useState<{ committee: EditableCommittee | null } | null>(null);

  useEffect(() => {
    if (authLoading) return;
    setLoadError('');
    fetchAll().catch((e) => {
      // Never leave the spinner up: clear both flags, say something a person can
      // read (never a raw error), and REPORT it, so the next time this happens
      // there is a record instead of a blank page.
      setLoading(false);
      setParticipantDataLoading(false);
      setLoadError(friendlyError(e, 'Something went wrong while loading it.'));
      reportCrash(e instanceof Error ? e : new Error(String(e)), 'route');
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, authLoading, user?.id]);

  // The watchdog for the OTHER failure: an await that never settles (a hung token
  // refresh, a dropped connection mid-sequence) rejects nothing, so the catch above
  // never runs. After LOAD_WATCHDOG_MS of nothing, offer the reader a way out
  // rather than a spinner with no end. It only ever ADDS the retry screen; a load
  // that finishes late still renders normally, because `conference` arriving clears
  // the error.
  useEffect(() => {
    if (authLoading || !loading) return;
    const id = setTimeout(() => {
      setLoadError((prev) => prev || 'This is taking longer than it should.');
    }, LOAD_WATCHDOG_MS);
    return () => clearTimeout(id);
  }, [authLoading, loading, slug, user?.id]);

  useEffect(() => { if (conference) setLoadError(''); }, [conference]);

  async function fetchAll(opts?: { silent?: boolean }) {
    if (!opts?.silent) setLoading(true);
    if (!opts?.silent) setParticipantDataLoading(true);
    const supabase = anonSupabase;

    let { data: confData } = await supabase
      .from('conferences')
      .select(`
        id, slug, full_name, acronym, country, city, format, student_level,
        start_date, end_date, dates_tbd, fee_amount, fee_currency, expected_delegates,
        description, logo_url, banner_url, is_public, status,
        instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, external_apply_url,
        contact_email, organizer_id, min_age, max_age, allocation_swap_mode, display_secretariat,
        connect_onboarding_status, payment_method, external_payment_url, external_payment_note,
        financial_aid_enabled, aid_questions, aid_intro, theme, theme_draft, is_verified,
        show_committees, show_committee_counts, show_taken_countries, listed_by, listing_meta
      `)
      .eq('slug', slug)
      .maybeSingle();

    if (!confData) {
      // Retry with authed client, may be a private conference the logged-in user owns
      if (session) {
        const authedRetry = getAuthedClient(session.access_token);
        const { data: privateConfData } = await authedRetry
          .from('conferences')
          .select(`
            id, slug, full_name, acronym, country, city, format, student_level,
            start_date, end_date, dates_tbd, fee_amount, fee_currency, expected_delegates,
            description, logo_url, banner_url, is_public, status,
            instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, external_apply_url,
            contact_email, organizer_id, min_age, max_age, allocation_swap_mode, display_secretariat,
            connect_onboarding_status, payment_method, external_payment_url, external_payment_note,
            financial_aid_enabled, aid_questions, aid_intro, theme, theme_draft, is_verified,
            show_committees, show_committee_counts, show_taken_countries, listed_by, listing_meta
          `)
          .eq('slug', slug)
          .maybeSingle();
        if (!privateConfData) {
          setNotFound(true);
          setLoading(false);
          return;
        }
        // Continue with privateConfData, reassign and fall through
        confData = privateConfData;
      } else {
        setNotFound(true);
        setLoading(false);
        return;
      }
    }

    const conf = confData as Conference;
    // Some clients rewrite the Accept header and `.single()` then answers with a list: never read on with no id.
    if (!conf.id) { setLoadError('Something went wrong while loading it.'); setLoading(false); setParticipantDataLoading(false); return; }

    setConference(conf);

    // Theme preview eligibility. Read-only, and deliberately not gated on
    // ?preview=1 alone — see `previewing` above. Needs the authed client: the
    // RPC reads auth.uid(), and the anon client this function otherwise uses
    // for a public conference carries no session.
    if (session && !isPreviewFrame()) {
      const authedForPreview = getAuthedClient(session.access_token);
      authedForPreview.rpc('is_conference_organizer', { conf_id: conf.id }).then(({ data }) => {
        setCanPreview(!!data);
      });
    }

    const [committeesRes, roleConfigsRes] = await Promise.all([
      supabase
        .from('conference_committees')
        .select('id, name, abbreviation, topics, difficulty, committee_type, total_slots, delegation_size, display_chairs, chair_user_ids, logo_url, groups, working_language')
        .eq('conference_id', conf.id)
        .order('name', { ascending: true }),
      supabase
        .from('application_role_configs')
        .select('role, is_enabled, applications_open_at, applications_close_at, fee_amount, fee_currency, auto_accept, payment_timing, allow_partial_payments, fee_phases, allow_resubmission, hide_dashboard_until_paid')
        .eq('conference_id', conf.id),
    ]);

    setCommittees((committeesRes.data as Committee[]) ?? []);
    setRoleConfigs((roleConfigsRes.data as RoleConfig[]) ?? []);
    setRolesRead(!roleConfigsRes.error);

    /* Only needed when the role-config read was refused — i.e. an unpublished
       conference seen by someone who is not an organiser. Skipping it when the
       configs came through keeps the published path at its current query count. */
    if (!(roleConfigsRes.data as RoleConfig[] | null)?.some(r => r.role === 'delegate')) {
      const prices = await fetchDelegatePrices(supabase, [conf]);
      setViewPrice(prices.get(conf.id) ?? null);
    }

    // Paint NOW. The hero, stat strip, committees and apply CTA only need the
    // conference + committees + role configs above. Everything below (partner
    // conferences, reviews, previous edition, live occupancy, and the viewer's
    // own applications) streams in afterward via its own state — no reason to
    // hold a full-page spinner on ~6 more sequential round-trips.
    setLoading(false);

    // Partners. A row is a linked conference (partner_conference_id set) or a
    // free-form company (partner_conference_id null + company_* columns) —
    // never both, per the conference_partners_one_shape check constraint.
    //
    // READ AS THE VIEWER, not anonymously. The RLS policy exposes a partner
    // three ways: approved-on-a-public-conference, you organise the host, or
    // you organise the partner. An anon client can only ever satisfy the
    // first, so an organiser previewing their own UNPUBLISHED conference saw
    // no partners at all — they added one, came to look, and the section was
    // simply absent. That is the same situation the conference row itself
    // handles with an authed retry a few dozen lines above; partners never got
    // the same treatment.
    //
    // Anonymous visitors are unaffected: with no session this is still the
    // anon client, and RLS still hides unapproved links and private hosts.
    // The gate is the policy, not the choice of client.
    const partnerClient = session ? getAuthedClient(session.access_token) : supabase;
    const { data: partnerLinks } = await partnerClient
      .from('conference_partners')
      .select('id, partner_conference_id, company_name, company_logo_url, company_description, sort_order, featured, company_url')
      .eq('conference_id', conf.id)
      .eq('approved', true)
      .order('sort_order', { ascending: true });
    const partnerRows = (partnerLinks ?? []) as PartnerLinkRow[];
    const partnerIds = partnerRows
      .map(r => r.partner_conference_id)
      .filter((id): id is string => id !== null);

    let confById = new Map<string, PartnerConference>();
    if (partnerIds.length > 0) {
      // Same client for the same reason: a partner conference that is still
      // private is readable by ITS organiser, and dropping it here would leave
      // a linked row with no name to render.
      const { data: partnerConfs } = await partnerClient
        .from('conferences')
        .select('id, slug, full_name, acronym, logo_url, city, country, start_date')
        .in('id', partnerIds);
      confById = new Map(((partnerConfs ?? []) as PartnerConference[]).map(c => [c.id, c]));
    }

    // Sort order is already applied by the query; mapping in place keeps it.
    // A conference partner whose row RLS hid (it went private) has no details
    // to show, so it is dropped rather than rendered as an unnamed disc.
    setPartners(
      partnerRows.flatMap<PartnerEntry>(row => {
        if (row.partner_conference_id === null) {
          return [{
            id: row.id,
            kind: 'company',
            name: (row.company_name ?? '').trim() || 'Partner',
            fullName: null,
            logoUrl: row.company_logo_url,
            description: row.company_description,
            href: null,
            location: null,
            featured: row.featured,
            websiteUrl: row.company_url,
          }];
        }
        const c = confById.get(row.partner_conference_id);
        if (!c) return [];
        const labels = conferenceLabels(c);
        return [{
          id: row.id,
          kind: 'conference',
          name: labels.primary,
          fullName: labels.secondary,
          logoUrl: c.logo_url,
          description: null,
          href: `/conferences/${c.slug}`,
          location: [c.city?.trim(), c.country?.trim()].filter(Boolean).join(', ') || null,
          // The editor never offers the featured/website controls on a linked
          // conference row (its logo and page belong to the other team), but
          // the column still exists on every row, so pass it through honestly
          // rather than hardcoding false.
          featured: row.featured,
          websiteUrl: null,
        }];
      })
    );

    // Reviews, public content, anon client
    const { data: reviewsData } = await supabase
      .from('conference_reviews')
      .select('id, user_id, rating, review_text, display_name, created_at')
      .eq('conference_id', conf.id)
      .order('created_at', { ascending: false });
    setReviews((reviewsData as ConferenceReview[]) ?? []);

    // Previous edition, defensive: the predecessor columns may not exist yet.
    // Separate select so a missing-column error never breaks the page.
    setPredReviews([]);
    setPredAcronym(null);
    try {
      const { data: predRow, error: predError } = await supabase
        .from('conferences')
        .select('predecessor_conference_id, predecessor_approved')
        .eq('id', conf.id)
        .maybeSingle();
      const predId = !predError ? (predRow as { predecessor_conference_id?: string | null; predecessor_approved?: boolean | null } | null)?.predecessor_conference_id : null;
      const predApproved = !predError ? (predRow as { predecessor_approved?: boolean | null } | null)?.predecessor_approved : false;
      if (predId && predApproved) {
        const [predConfRes, predReviewsRes] = await Promise.all([
          supabase.from('conferences').select('acronym').eq('id', predId).maybeSingle(),
          supabase
            .from('conference_reviews')
            .select('id, user_id, rating, review_text, display_name, created_at')
            .eq('conference_id', predId)
            .order('created_at', { ascending: false }),
        ]);
        setPredAcronym((predConfRes.data as { acronym?: string } | null)?.acronym ?? null);
        setPredReviews((predReviewsRes.data as ConferenceReview[]) ?? []);
      }
    } catch {
      // Columns not deployed yet, ignore.
    }

    // Public committee extras: full rosters, live occupancy
    const ccIds = ((committeesRes.data as Committee[]) ?? []).map(c => c.id);
    if (ccIds.length > 0) {
      const [slotsRes, occRes] = await Promise.all([
        supabase
          .from('committee_country_slots')
          .select('conference_committee_id, country_code, country_name, delegation_size, logo_url, group_id')
          .in('conference_committee_id', ccIds)
          .order('country_name', { ascending: true }),
        supabase.rpc('get_committee_occupancy', { p_committee_ids: ccIds }),
      ]);
      const slotsMap: Record<string, CommitteeSlot[]> = {};
      for (const row of ((slotsRes.data ?? []) as (CommitteeSlot & { conference_committee_id: string })[])) {
        (slotsMap[row.conference_committee_id] ??= []).push({ country_code: row.country_code, country_name: row.country_name, delegation_size: row.delegation_size, logo_url: row.logo_url ?? null, group_id: row.group_id ?? null });
      }
      const occMap: Record<string, Record<string, number>> = {};
      for (const row of ((occRes.data ?? []) as { conference_committee_id: string; country_code: string; seats_taken: number }[])) {
        (occMap[row.conference_committee_id] ??= {})[row.country_code] = row.seats_taken;
      }
      setCommitteeSlots(slotsMap);
      setCommitteeOccupied(occMap);
    }

    // The dashboard's phone shows the page as a visitor sees it: none of the signed-in person's own
    // reads, and above all not the claim below, which writes (src/lib/previewFrame.ts).
    if (user && session && !isPreviewFrame()) {
      const authedSupabase = getAuthedClient(session.access_token);

      // Existing-user claim: attaches any imported applications/allocations
      // matching this signed-in user's email. Idempotent server-side, but
      // only actually called once per conference per page load here.
      if (claimAttemptedForRef.current !== conf.id) {
        claimAttemptedForRef.current = conf.id;
        const { data: claimData } = await authedSupabase.rpc('claim_my_imported_applications');
        const claimResult = claimData as { ok?: boolean; claimed?: number } | null;
        if (claimResult?.ok && (claimResult.claimed ?? 0) > 0) {
          setJustClaimedCount(claimResult.claimed ?? 0);
          refreshCreditsEverywhere();
        }
      }

      // Organizer/secretariat detection, RLS only exposes rows to organizers themselves,
      // so this returns the viewer's own row or nothing.
      const { data: orgRow } = await authedSupabase
        .from('conference_organizers')
        .select('role')
        .eq('conference_id', conf.id)
        .eq('user_id', user.id)
        .maybeSingle();
      setOrganizerRole(
        (orgRow as { role: string } | null)?.role ?? (user.id === conf.organizer_id ? 'owner' : null)
      );

      const { data: appsData } = await authedSupabase
        .from('applications')
        .select('id, role, status, payment_status, society_id, self_paid, pledge_type, spots_pledged, pledge_confirmed_at, organizer_note, is_head_delegate, rejection_count')
        .eq('conference_id', conf.id)
        .eq('user_id', user.id);

      // amount_paid is added by the finance ledger work and may not exist yet —
      // a separate defensive select so a missing column never breaks the page.
      const amountPaidMap = new Map<string, number>();
      const { data: amountData, error: amountErr } = await authedSupabase
        .from('applications')
        .select('id, amount_paid')
        .eq('conference_id', conf.id)
        .eq('user_id', user.id);
      if (!amountErr) {
        for (const row of (amountData ?? []) as { id: string; amount_paid: number | null }[]) {
          amountPaidMap.set(row.id, row.amount_paid ?? 0);
        }
      }
      // Most current first, so myApplications[0] is the live one when a
      // person has, say, a rejected chair application and a new delegate one
      // (owner, 18 Nov 2026). Array sort is stable: ties keep their order.
      setMyApplications(
        ((appsData ?? []) as Omit<MyApplication, 'amount_paid'>[])
          .map(a => ({ ...a, amount_paid: amountPaidMap.get(a.id) ?? 0 }))
          .sort((a, b) => appStatusRank(a.status) - appStatusRank(b.status))
      );

      const committeeIds = (committeesRes.data as Committee[] ?? []).map(c => c.id);
      if (committeeIds.length > 0) {
        const { data: allocData } = await authedSupabase
          .from('conference_allocations')
          .select('id, country_code, country_name, conference_committee_id, conference_committees (name, position_paper_deadline, session_code, released_to_delegates_at)')
          .eq('user_id', user.id)
          .in('conference_committee_id', committeeIds)
          // Only a SENT allocation is the person's seat (prompt 84): an unsent one reads "No allocation yet".
          .eq('allocation_sent', true)
          .maybeSingle();
        setMyAllocation((allocData as unknown as ParticipantAllocation) ?? null);
      }
    } else {
      setOrganizerRole(null);
      setMyApplications([]);
      setMyAllocation(null);
    }
    // loading was already cleared right after the essentials loaded above;
    // participantDataLoading only clears once applications/allocation are
    // actually known (either branch above), so the sidebar and participant
    // column never render an empty state before it's true.
    setParticipantDataLoading(false);
  }

  async function refreshReviews(conferenceId: string) {
    const { data } = await anonSupabase
      .from('conference_reviews')
      .select('id, user_id, rating, review_text, display_name, created_at')
      .eq('conference_id', conferenceId)
      .order('created_at', { ascending: false });
    setReviews((data as ConferenceReview[]) ?? []);
  }

  /** A review landed (the pop-up saves it): re-read the list, so `myReview`
   *  is found and every review prompt on the page goes. */
  function handleReviewSubmitted() {
    setReviewDialogOpen(false);
    if (conference) void refreshReviews(conference.id);
  }

  // Study guides / position paper submission now live entirely in the
  // participant/ tree (StudyGuideCard, PositionPaperCard), driven only by
  // myAllocation above.

  // ── Organizer in-place editing ────────────────────────────────────────────
  // Every save: authed conferences.update(...) then a silent fetchAll() so the
  // page re-renders with fresh data without flashing the loading spinner.

  function openEdit(modal: 'banner' | 'logo' | 'description' | 'about') {
    if (!conference) return;
    setEditError('');
    if (modal === 'description') setDescDraft(conference.description ?? '');
    if (modal === 'about') {
      setAboutDraft({
        contact_email: conference.contact_email ?? '',
        instagram_url: conference.instagram_url ?? '',
        facebook_url: conference.facebook_url ?? '',
        tiktok_url: conference.tiktok_url ?? '',
        whatsapp_url: conference.whatsapp_url ?? '',
        website_url: conference.website_url ?? '',
      });
    }
    setEditModal(modal);
  }

  async function saveConferenceFields(fields: Record<string, string | null>): Promise<boolean> {
    if (!session || !conference) return false;
    setEditSaving(true);
    setEditError('');
    const authed = getAuthedClient(session.access_token);
    const { error } = await authed.from('conferences').update(fields).eq('id', conference.id);
    if (error) {
      setEditError(friendlyError(error, "Couldn't save your changes. Please try again."));
      setEditSaving(false);
      return false;
    }
    await fetchAll({ silent: true });
    setEditSaving(false);
    return true;
  }

  async function handleSaveDescription() {
    const ok = await saveConferenceFields({ description: descDraft.trim() || null });
    if (ok) setEditModal(null);
  }

  async function handleSaveAbout() {
    const ok = await saveConferenceFields({
      contact_email: aboutDraft.contact_email.trim() || null,
      instagram_url: aboutDraft.instagram_url.trim() || null,
      facebook_url: aboutDraft.facebook_url.trim() || null,
      tiktok_url: aboutDraft.tiktok_url.trim() || null,
      whatsapp_url: aboutDraft.whatsapp_url.trim() || null,
      website_url: aboutDraft.website_url.trim() || null,
    });
    if (ok) setEditModal(null);
  }

  async function handleAssetSelect(folder: 'banners' | 'logos', file: File) {
    if (!session || !conference || assetUploading) return;
    setEditError('');
    setAssetUploading(true);
    const authed = getAuthedClient(session.access_token);
    const res = await uploadConferenceAsset(authed, folder, conference.id, file);
    if (res.error !== undefined) {
      setEditError(res.error);
      setAssetUploading(false);
      return;
    }
    const ok = await saveConferenceFields(folder === 'banners' ? { banner_url: res.url } : { logo_url: res.url });
    setAssetUploading(false);
    if (ok) setEditModal(null);
  }

  async function handleBannerPreset(path: string) {
    if (assetUploading || editSaving) return;
    const ok = await saveConferenceFields({ banner_url: path });
    if (ok) setEditModal(null);
  }

  // Committee pencil, the public select lacks session_id, so fetch the full
  // editable row with the authed client before opening the shared editor.
  async function openCommitteeEditor(committeeId: string) {
    if (!session) return;
    const authed = getAuthedClient(session.access_token);
    const { data } = await authed
      .from('conference_committees')
      .select('id, name, abbreviation, topics, difficulty, committee_type, session_id, logo_url')
      .eq('id', committeeId)
      .single();
    if (data) setCommitteeEditor({ committee: data as EditableCommittee });
  }

  // ?ask=organisers (prompt 108): opens the participant dashboard's "Ask the
  // Organisers" thread. The locked pay
  // buttons' "Contact" link uses it (from /pay and from the dashboard itself).
  // Read from window.location (no useSearchParams, see above); re-checked when
  // the in-page link changes the URL without a reload.
  const askHandledFor = useRef<string | null>(null);
  const firstAppRole = myApplications[0]?.role ?? null;
  useEffect(() => {
    if (typeof window === 'undefined' || !user || authLoading || participantDataLoading || !firstAppRole) return;
    const check = () => {
      const url = new URL(window.location.href);
      if (url.searchParams.get('ask') !== 'organisers') return;
      const key = url.href;
      if (askHandledFor.current === key) return;
      askHandledFor.current = key;
      showTab('participant', firstAppRole, 'replace');
      setAskOrganisersRequest(n => n + 1);
    };
    void Promise.resolve().then(check);
    window.addEventListener('gv-ask-organisers', check);
    return () => window.removeEventListener('gv-ask-organisers', check);
  }, [user, authLoading, participantDataLoading, firstAppRole, showTab]);

  // Which palette renders. `conference` can still be null here (before the
  // first fetch resolves for a client-only private conference), so this stays
  // optional-chained — the loading/404 wrappers below need it before the
  // conference is guaranteed to exist, and the main return further down
  // reuses the same value once it is.
  const activeTheme: ConferenceTheme = liveTheme ?? (previewing ? (conference?.theme_draft ?? {}) : (conference?.theme ?? {}));

  // The dashboard's live description (see inFrame above): shown exactly like the saved one, through
  // the same rich-description component. Re-applied if a refresh brings the saved text back.
  const savedDescription = conference?.description;
  const hasConference = !!conference;
  useEffect(() => {
    if (liveDescription === null || !hasConference || savedDescription === liveDescription) return;
    setConference((c) => (c && c.description !== liveDescription ? { ...c, description: liveDescription } : c));
  }, [liveDescription, hasConference, savedDescription]);
  const themeVars = themeCssVars(activeTheme);
  // The database's clock, so whether a role is open is decided the way
  // guard_application_write() decides it, not by a phone set a day off.
  const serverNowMs = useServerNow();

  // Loading.
  //
  // `authLoading` is true during the server render and on first client paint,
  // so gating on it alone meant this component ALWAYS returned a spinner to a
  // crawler — the whole page was invisible to search. With a server-seeded
  // conference there is something real to draw immediately, and the viewer's
  // own applications/allocation arrive under `participantDataLoading` without
  // holding the page back.
  // "Credit sponsored": the conference's Store pays applicants' Gavelling
  // credit (conference_credit_sponsored). Shown under the price medallion.
  // Declared ABOVE the early returns below: a hook after them ran on the
  // second render only and React threw "Rendered more hooks than during the
  // previous render" on every conference page (25 Sep 2026).
  const sponsoredConfId = conference?.id ?? null;
  const [creditSponsored, setCreditSponsored] = useState(false);
  // Advent gift 10: on Gavelling's sponsored day the words say Gavelling pays.
  const gavellingSponsors = useGavellingSponsoredNow();
  useEffect(() => {
    if (!sponsoredConfId) return;
    let cancelled = false;
    void fetchConferenceCreditSponsored(sponsoredConfId).then(v => { if (!cancelled) setCreditSponsored(v); });
    return () => { cancelled = true; };
  }, [sponsoredConfId]);

  // The Registration Fee (prompt 117): public_registration_fee answers null when the
  // conference has none, else { label, amount_cents, currency, applies_to }. Shown under
  // the price medallion and as the last row of Pricing details. A failed read shows nothing.
  const [regFee, setRegFee] = useState<{ label: string; amount_cents: number; currency: string; applies_to: string; independents_pay: boolean } | null>(null);
  useEffect(() => {
    if (!sponsoredConfId) return;
    let cancelled = false;
    void Promise.resolve(anonSupabase.rpc('public_registration_fee', { p_conference_id: sponsoredConfId })).then(({ data, error }) => {
      if (cancelled || error || !data || typeof data !== 'object') return;
      const f = data as { label?: string | null; amount_cents?: number; currency?: string | null; applies_to?: string | null; independents_pay?: boolean | null };
      if (typeof f.amount_cents !== 'number' || f.amount_cents <= 0) return;
      setRegFee({
        label: (f.label ?? '').trim() || 'Registration Fee',
        amount_cents: f.amount_cents,
        currency: (f.currency ?? 'USD').toUpperCase(),
        applies_to: f.applies_to ?? 'per_delegation',
        independents_pay: !!f.independents_pay,
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [sponsoredConfId]);

  // Option prices (prompt 119): public_answer_fees lists the special fees a person picks
  // by an answer on the form (a ticket with accommodation), at today's price. Shown under
  // the price medallion and under each role in Pricing details. A failed read shows nothing.
  const [answerFees, setAnswerFees] = useState<{ name: string; amount: number; currency: string; roles: string[] }[]>([]);
  useEffect(() => {
    if (!sponsoredConfId) return;
    let cancelled = false;
    void Promise.resolve(anonSupabase.rpc('public_answer_fees', { p_conference_id: sponsoredConfId })).then(({ data, error }) => {
      if (cancelled || error || !Array.isArray(data)) return;
      const list: { name: string; amount: number; currency: string; roles: string[] }[] = [];
      for (const raw of data as { name?: unknown; amount?: unknown; currency?: unknown; roles?: unknown }[]) {
        if (!raw || typeof raw !== 'object') continue;
        const name = typeof raw.name === 'string' ? raw.name.trim() : '';
        if (!name || typeof raw.amount !== 'number' || !(raw.amount > 0) || !Array.isArray(raw.roles)) continue;
        list.push({
          name,
          amount: raw.amount,
          currency: (typeof raw.currency === 'string' && raw.currency ? raw.currency : 'USD').toUpperCase(),
          roles: raw.roles.filter((x): x is string => typeof x === 'string'),
        });
      }
      setAnswerFees(list);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [sponsoredConfId]);

  // `loadError && !conference` belongs in THIS guard, not the 404 below: the catch
  // clears `loading`, so without it a failed load fell through to "Conference Not
  // Found", which is a lie about a conference that exists. A genuine 404 still
  // reaches the next branch, because `notFound` is set with no loadError.
  if ((authLoading && !conference) || loading || (loadError && !conference)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ ...themeVars, backgroundColor: 'var(--gv-bg)' }}>
        {loadError ? (
          // The load failed, or took so long that the watchdog gave up. A readable
          // sentence and one button, never a spinner with no end (CLAUDE.md §8).
          <div className="flex flex-col items-center text-center px-6" style={{ maxWidth: 420 }}>
            <h1 className="font-black text-xl mb-2" style={{ color: 'var(--gv-on-bg)', fontFamily: "var(--font-brand), sans-serif" }}>
              We couldn&apos;t load this conference
            </h1>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
              {loadError} If it keeps happening, signing out and back in usually clears it.
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadError('');
                setLoading(true);
                setParticipantDataLoading(true);
                fetchAll().catch((e) => {
                  setLoading(false);
                  setParticipantDataLoading(false);
                  setLoadError(friendlyError(e, 'Something went wrong while loading it.'));
                  reportCrash(e instanceof Error ? e : new Error(String(e)), 'route');
                });
              }}
              className="rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif" }}
            >
              Try again
            </button>
          </div>
        ) : (
          <Loader size={72} label="Loading conference" />
        )}
      </div>
    );
  }

  // 404
  if (notFound || !conference) {
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeVars, backgroundColor: 'var(--gv-bg)' }}>
        <SiteNav />
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <p className="text-xs font-mono tracking-widest mb-4" style={{ color: 'var(--gv-muted)' }}>404</p>
          <h1 className="font-black text-2xl mb-2" style={{ color: 'var(--gv-on-bg)', fontFamily: "var(--font-brand), sans-serif" }}>Conference Not Found</h1>
          <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>This conference may be private or doesn&apos;t exist.</p>
          <Link
            href="/conferences/explore"
            className="rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none"
            style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
          >
            Explore conferences
          </Link>
        </div>
      </div>
    );
  }

  // Derived
  const isOrganizer = user?.id === conference.organizer_id;
  // A Gavelling listing (src/lib/listings.ts): a real conference we list from its own website.
  // It shows only the Overview, "Visit their website" and "Claim it free" instead of Apply, no
  // prices, no organiser email (it is our inbox), no secretariat, no reviews, and the Delegates
  // stat only when the conference publishes its head count.
  const isListing = isGavellingListing(conference);
  const listingInfo = isListing ? listingMeta(conference) : null;
  const pane: TabKey = isListing ? 'overview' : activeTab;
  // A listing's images may be third party: drawn through our own route (src/lib/listingImage.ts).
  const bannerSrc = conferenceImageSrc(conference, 'banner', 'banner_url' in liveImages ? liveImages.banner_url : conference.banner_url);
  const logoSrc = conferenceImageSrc(conference, 'logo', 'logo_url' in liveImages ? liveImages.logo_url : conference.logo_url);
  // A listing (not on Gavelling yet) shows no partners.
  const orbitPartners = isListing ? [] : partners;
  const countryObj = getCountryByName((conference.country ?? "").trim());
  const flagUrl = countryObj ? getFlagUrl(countryObj.code) : null;
  const enabledRoles = roleConfigs.filter(r => r.is_enabled);
  const now = new Date(serverNowMs);
  // The hero's headline price is displayDelegatePrice (src/lib/publicFees.ts):
  // TBD until delegate applications are launched, then the delegate price of
  // the current fee stage, "Free" at 0. Two sources for the delegate config:
  // the role configs read above, or, when that read is RLS-refused (an
  // unpublished conference seen by a visitor holding the link), the
  // RLS-bypassing fees view (`viewPrice`). Null while neither has arrived
  // (the server seed paints before the role configs), so the medallion does
  // not flash TBD on a conference that has a price.
  const delegateRoleConfig = roleConfigs.find(r => r.role === 'delegate') ?? null;
  const heroPrice: DelegatePrice | null = delegateRoleConfig
    ? displayDelegatePrice(delegateRoleConfig, conference.fee_currency, now)
    : viewPrice;
  // Pricing details (and the role picker's prices) only once delegate
  // applications are set up (enabled), open now or opening later.
  const pricingVisible = heroPrice !== null && heroPrice.kind !== 'tbd' && enabledRoles.length > 0;
  // Option prices under the medallion: delegate options only, beside a real (paid or free) price.
  const medallionOptions = heroPrice !== null && heroPrice.kind !== 'tbd'
    ? answerFees.filter((o) => o.roles.includes('delegate'))
    : [];
  function getRoleWindowStatus(r: RoleConfig): 'open' | 'closed' | 'opens-soon' | 'open-always' {
    if (!r.applications_open_at && !r.applications_close_at) return 'open-always';
    const openAt = r.applications_open_at ? new Date(r.applications_open_at) : null;
    const closeAt = r.applications_close_at ? new Date(r.applications_close_at) : null;
    if (closeAt && now > closeAt) return 'closed';
    if (openAt && now < openAt) return 'opens-soon';
    return 'open';
  }

  // "1 April", with the year only when it is not this year.
  function fmtUntil(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function isRoleOpen(r: RoleConfig): boolean {
    const s = getRoleWindowStatus(r);
    return s === 'open' || s === 'open-always';
  }

  // The other roles this person can still apply for (OtherRolesBlock), on the
  // You card and, after a turn-down, on the role page's You view (prompt 83).
  const otherRolesFor = (primaryRole: string, tone: 'main' | 'light') => (
    <OtherRolesBlock
      slug={slug}
      apps={myApplications}
      primaryRole={primaryRole}
      tone={tone}
      tiles={enabledRoles.map((r): RoleTile => {
        const windowStatus = getRoleWindowStatus(r);
        return {
          role: r.role,
          label: roleLabel(r.role),
          state: windowStatus === 'closed' ? 'closed' : windowStatus === 'opens-soon' ? 'opens-soon' : 'open',
          price: delegatePriceLabel(displayRolePrice(r, conference.fee_currency, now)),
          opensLabel: windowStatus === 'opens-soon' && r.applications_open_at
            ? `Opens ${fmtWindowDate(r.applications_open_at)}`
            : null,
          closesLabel: windowStatus === 'open' && r.applications_close_at ? `Open until ${fmtUntil(r.applications_close_at)}` : null,
        };
      })}
      onPick={openApply}
    />
  );

  const openRoles = enabledRoles.filter(isRoleOpen);
  const hasOpenRoles = openRoles.length > 0;

  const isOnline = conference.format === 'online';

  // Over (owner, 22 Dec 2026): the rail says so and offers the next edition, nothing else.
  const isOver = editionIsOver(conference, today);
  // "Remind me" only while the email can still come: public, not started, delegates not closed, and
  // none of the roles that send it open already (the database would count the person as told).
  const reminderRoles = enabledRoles.filter(r => REMINDER_ROLES.includes(r.role));
  const bellShown = conference.is_public && !isOver && !isTestConference(conference)
    && (conference.dates_tbd || !conference.start_date || conference.start_date.slice(0, 10) > today)
    && (isListing || (rolesRead
      && reminderRoles.every(r => !isRoleOpen(r))
      && !reminderRoles.some(r => r.role === 'delegate' && getRoleWindowStatus(r) === 'closed')));
  const someRoleOpensSoon = enabledRoles.some(r => getRoleWindowStatus(r) === 'opens-soon');
  const bell = bellShown ? (
    <RemindMeBell
      listing={isListing}
      disabled={inFrame}
      conference={{
        id: conference.id, slug: conference.slug, acronym: conference.acronym, full_name: conference.full_name,
        logo_url: conference.logo_url, listed_by: conference.listed_by ?? null, city: conference.city, country: conference.country,
        start_date: conference.start_date, end_date: conference.end_date, dates_tbd: !!conference.dates_tbd, past: false, open: false,
      }}
    />
  ) : null;

  // Role-aware sidebar state
  // In the dashboard's phone the organiser sees what a delegate sees: no edit pencils, no pop-ups to edit with.
  const isOrganizerViewer = (!!organizerRole || isOrganizer) && !inFrame;
  // The rail rides up over the banner beside the stat tiles (owner, 19 Oct
  // 2026). On the You tab of anyone with an application (organisers who also
  // applied included) the rail is gone at every width and the page widens to
  // 1440, so the dashboard uses the whole page instead of a squeezed middle
  // column (owner, 19 Oct 2026). Overview keeps the rail.
  const youWide = pane === 'participant' && !authLoading
    && (participantDataLoading ? youHinted : !!myApplications[0]);
  const railBesideHero = !youWide;
  const pageMaxWidth = youWide ? '1440px' : '1200px';

  // The three public-page visibility switches (Settings → Conference →
  // "What people can see"). An organiser sees everything on their own page,
  // since they need it to run the conference, except in preview mode, where
  // the whole point is to see what a visitor sees. !== false (not truthiness)
  // so a row that predates these columns, or a null slipping through, still
  // shows everything rather than going hidden by accident.
  const asVisitor = !isOrganizerViewer || isPreview;
  const showCommitteesSection = !asVisitor || conference.show_committees !== false;
  const showCounts = !asVisitor || conference.show_committee_counts !== false;
  const showTakenCountries = !asVisitor || conference.show_taken_countries !== false;

  const myApp = myApplications[0] ?? null;

  /* ── The confirmation moment, arrival 2: back from Stripe ─────────────
     The webhook is still the only authority on payment state (the poll above
     is untouched). This block only decides what the pass SHOWS:
       - `state` comes straight off application.payment_status
       - while the poll is still running, or has timed out without the row
         changing, `processing` shows the reassurance line and holds the Pay
         CTA back rather than pretending the charge landed.
     It takes over the participant pane until "Go to my conference" dismisses
     it, which is the same setPaymentReturn(null) the old banner's X did. */
  const confirmationApp = myApplications.find(a => a.role === activeRole) ?? myApplications[0] ?? null;
  const showPaymentConfirmation =
    paymentReturn === 'success' && !authLoading && !participantDataLoading && !!confirmationApp;
  const confirmationRoleConfig = confirmationApp
    ? roleConfigs.find(rc => rc.role === confirmationApp.role) ?? null
    : null;
  const confirmationFee = activePhaseFee({
    fee_amount: confirmationRoleConfig?.fee_amount ?? conference.fee_amount ?? 0,
    fee_phases: confirmationRoleConfig?.fee_phases ?? null,
  }).amount;
  const confirmationCurrency =
    conference.fee_currency || confirmationRoleConfig?.fee_currency || 'USD';
  const confirmationPaid = confirmationApp?.payment_status === 'paid';
  const confirmationAmount = confirmationPaid
    ? Number(confirmationApp?.amount_paid ?? 0)
    : Math.max(0, (Number(confirmationFee) || 0) - Number(confirmationApp?.amount_paid ?? 0));
  // Only a RELEASED allocation names a committee; anything else reads
  // "Not allocated yet", and no date is promised either way.
  const confirmationReleaseMs = effectiveReleaseTime(
    myAllocation?.conference_committees?.released_to_delegates_at ?? null,
    conference.start_date,
  );
  const confirmationCommittee =
    confirmationReleaseMs !== null && confirmationReleaseMs <= Date.now()
      ? myAllocation?.conference_committees?.name ?? null
      : null;

  const attended = myApplications.some(a => a.status === 'assigned' || a.status === 'checked-in') || !!myAllocation;
  const myReview = user ? reviews.find(r => r.user_id === user.id) : undefined;
  // Owner, 21 Oct 2026: never offered before the conference's last day has
  // passed (dates to be decided: never). `reviewWindowOpen` is the one test.
  const canReview = !!user && attended && !myReview && !isListing && reviewWindowOpen(conference);

  // Reviews aggregates, current edition + approved predecessor edition
  const allReviews = [...reviews, ...predReviews];
  const reviewCount = allReviews.length;
  const avgRating = reviewCount > 0 ? allReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount : 0;

  /* Show the TIME, not just the day.
     An open moment is a timestamp, and rendering only "28 Aug" for a window
     that opens at 18:00 that same day reads as broken to anyone looking on the
     28th: the date has arrived, the button has not. That is not a gate bug —
     it is this label omitting the half of the value that matters.
     `new Date(iso)` puts it in the viewer's own timezone, which is what an
     applicant needs; a Turkish organiser opening at 21:00 local should not
     have a Spanish applicant reading a UTC time. */
  const fmtWindowDate = (iso: string) => {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const d = new Date(iso);
    const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

    const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
    if (days === 0) return `today ${time}`;
    if (days === 1) return `tomorrow ${time}`;
    return `${d.getDate()} ${months[d.getMonth()]}, ${time}`;
  };

  return (
    <div className="min-h-screen flex flex-col relative" style={{ ...themeVars, backgroundColor: 'var(--gv-bg)', overflowX: 'clip' }}>
      {/* Grain */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: GRAIN,
          backgroundRepeat: 'repeat',
          backgroundSize: '300px 300px',
          mixBlendMode: 'multiply',
          opacity: 0.18,
        }}
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Overlay nav: floats over the hero so the banner reaches the very top */}
        {!inFrame && <SiteNav overlay />}

        {/* After SiteNav, not before: SiteNav's floating pill otherwise sits on
            top of the banner text. Same shape as the apply flow's own preview
            banner. */}
        {previewing && (
          <div
            className="relative w-full text-center"
            style={{
              backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif",
              fontSize: 12, fontWeight: 800, letterSpacing: '0.08em',
              padding: '9px 16px', zIndex: 20,
            }}
          >
            PREVIEW MODE. These colours are not live yet. Publish them from Settings.
          </div>
        )}

        {/* ── Hero ───────────────────────────────────────────────────── */}
        <div
          className="relative w-full overflow-hidden flex-shrink-0"
          style={{ height: 'clamp(392px, 44vw, 512px)' }}
        >
          {bannerSrc ? (
            <>
              <img
                src={bannerSrc}
                alt={conference.full_name}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
              {/* Layered scrim, deep at the base, airy on top */}
              <div
                style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(to top, rgba(16,28,21,0.88) 0%, rgba(20,36,27,0.45) 42%, rgba(20,36,27,0.18) 75%, rgba(20,36,27,0.3) 100%)',
                }}
              />
              <div
                style={{
                  position: 'absolute', inset: 0,
                  background: 'linear-gradient(100deg, rgba(16,28,21,0.55) 0%, transparent 55%)',
                }}
              />
            </>
          ) : (
            <>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #16301F 0%, var(--gv-main) 55%, #234A31 100%)' }} />
              <div
                style={{
                  position: 'absolute', inset: 0,
                  backgroundImage: GRAIN,
                  backgroundRepeat: 'repeat',
                  backgroundSize: '300px 300px',
                  mixBlendMode: 'overlay',
                  opacity: 0.08,
                }}
              />
            </>
          )}



          {/* Bottom-left content */}
          <div className="absolute bottom-0 left-0 right-0 px-6 md:px-14 z-10" style={{ paddingBottom: '68px' }}>
            {/* sm:gap-7 leaves room for the partner circles that reach 20px
                past the logo's right edge (PartnerOrbit), clear of the title. */}
            <div className="flex items-end gap-5 sm:gap-7">
              {/* Partners ride the logo's rim. Without a logo a visitor still
                  gets the monogram disc when there are partners to hang on it. */}
              {logoSrc || (orbitPartners.length > 0 && !isOrganizerViewer) ? (
                <PartnerOrbit partners={orbitPartners} size={150} dot={30} maxSlots={9} className="hidden sm:block flex-shrink-0">
                  <LogoDisc
                    src={logoSrc}
                    alt={conference.acronym}
                    size={150}
                    fallbackText={discLetters(conference.acronym)}
                    style={{ boxShadow: '0 14px 28px rgba(0,0,0,0.45)' }}
                  />
                  {isOrganizerViewer && (
                    <OrganizerPencil
                      variant="cover"
                      ariaLabel="Edit logo"
                      onClick={() => openEdit('logo')}
                      style={{ zIndex: 30, borderRadius: '9999px' }}
                    />
                  )}
                </PartnerOrbit>
              ) : isOrganizerViewer ? (
                <button
                  type="button"
                  onClick={() => openEdit('logo')}
                  className="hidden sm:flex relative flex-col items-center justify-center gap-2 flex-shrink-0 focus:outline-none"
                  style={{
                    width: '150px', height: '150px', borderRadius: '20px',
                    border: '1.5px dashed rgba(255,255,255,0.55)',
                    backgroundColor: 'rgba(16,28,21,0.28)',
                    color: '#FFFFFF', cursor: 'pointer', zIndex: 30,
                    transition: `background-color 250ms ${EASE}, border-color 250ms ${EASE}`,
                  }}
                  onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'rgba(16,28,21,0.5)'; el.style.borderColor = 'rgba(255,255,255,0.85)'; }}
                  onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'rgba(16,28,21,0.28)'; el.style.borderColor = 'rgba(255,255,255,0.55)'; }}
                >
                  <Plus size={20} strokeWidth={2.2} />
                  <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '11px' }}>
                    Add logo
                  </span>
                </button>
              ) : null}
              <div className="min-w-0">
                {/* Phones hide the big logo; with partners a small one sits on
                    its own row above the title, partners on its rim. */}
                {orbitPartners.length > 0 && (
                  <PartnerOrbit partners={orbitPartners} size={60} dot={18} maxSlots={6} className="sm:hidden" style={{ marginBottom: 18 }}>
                    <LogoDisc src={logoSrc} alt={conference.acronym} size={60} fallbackText={discLetters(conference.acronym)} style={{ boxShadow: '0 8px 18px rgba(0,0,0,0.4)' }} />
                  </PartnerOrbit>
                )}
                <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '11px', color: 'var(--gv-on-main)', letterSpacing: '0.14em', marginBottom: '6px' }}>
                  {conferenceAcronymLabel(conference)}
                </p>
                <h1 style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 900, color: 'white', fontSize: 'clamp(26px, 4vw, 54px)', lineHeight: 1.05, marginBottom: '10px', textShadow: '0 2px 24px rgba(0,0,0,0.3)' }}>
                  {conferenceFullNameLabel(conference)}
                  {/* Inline after the last word, so it rides the final line of a wrapped title instead of dropping beneath it. */}
                  <VerifiedCheck verified={!isListing && !!conference.is_verified} size={32} title="Verified conference" style={{ marginLeft: '0.3em', verticalAlign: '-0.08em', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.35))' }} />
                </h1>
                <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5">
                  <span className="flex items-center gap-2">
                    {!isOnline && flagUrl && (
                      <img
                        src={flagUrl}
                        alt={conference.country}
                        style={{ width: '20px', height: '14px', borderRadius: '3px', objectFit: 'cover', flexShrink: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
                      />
                    )}
                    <span style={{ fontSize: '14px', color: 'rgba(237,231,216,0.92)', fontFamily: "var(--font-brand), sans-serif", fontWeight: 500 }}>
                      {/* City in full, country as its ISO code, the flag already
                          names the country, so the full name would repeat it. */}
                      {/* The country code (or Online) links to its hub when
                          the server found one; same words, underlined. */}
                      {isOnline ? (
                        placeLinks?.online ? (
                          <Link href={placeLinks.online.href} title={placeLinks.online.label} className="focus:outline-none" style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3, textDecorationColor: 'rgba(237,231,216,0.55)' }}>Online</Link>
                        ) : 'Online'
                      ) : (() => {
                        const city = (conference.city ?? '').trim();
                        const code = (countryObj?.code ?? conference.country ?? '').trim().toUpperCase();
                        const countryLink = placeLinks?.country;
                        return (
                          <>
                            {city}
                            {city && code ? ', ' : ''}
                            {code && countryLink ? (
                              <Link href={countryLink.href} title={countryLink.label} aria-label={countryLink.label} className="focus:outline-none" style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3, textDecorationColor: 'rgba(237,231,216,0.55)' }}>{code}</Link>
                            ) : code}
                          </>
                        );
                      })()}
                    </span>
                  </span>
                  {/* Dates to be decided: a public TBD conference (allowed since
                      12 Oct 2026) says so to everyone, never a made-up date. */}
                  {!conference.dates_tbd && conference.start_date ? (
                    <>
                      <span aria-hidden style={{ color: 'color-mix(in srgb, var(--gv-accent-light) 50%, transparent)', fontSize: '10px' }}>◆</span>
                      <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 500, fontVariantNumeric: 'tabular-nums', letterSpacing: '0.01em', fontSize: '12px', color: 'rgba(237,231,216,0.78)' }}>
                        {formatDateRange(conference.start_date, conference.end_date)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden style={{ color: 'color-mix(in srgb, var(--gv-accent-light) 50%, transparent)', fontSize: '10px' }}>◆</span>
                      <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 500, letterSpacing: '0.01em', fontSize: '12px', color: 'rgba(237,231,216,0.78)' }}>
                        Dates to be decided
                      </span>
                    </>
                  )}
                  {/* Credit sponsored, beside the dates, so it is seen the
                      moment the page opens (the line under the price
                      medallion stays too). */}
                  {isListing && (
                    <>
                      <span aria-hidden style={{ color: 'color-mix(in srgb, var(--gv-accent-light) 50%, transparent)', fontSize: '10px' }}>◆</span>
                      <NotOnGavellingMark tone="dark" size="md" />
                    </>
                  )}
                  {creditSponsored && !isListing && (
                    <>
                      <span aria-hidden style={{ color: 'color-mix(in srgb, var(--gv-accent-light) 50%, transparent)', fontSize: '10px' }}>◆</span>
                      <span
                        style={{ display: 'inline-flex', alignItems: 'center', backgroundColor: 'rgba(250,248,243,0.94)', borderRadius: 9999, padding: '2px 9px' }}
                      >
                        <CreditSponsoredMark size="sm" gavellingHint="Free to apply today, sponsored by Gavelling" />
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Organizer: hover grey-out + pencil over the banner. Sits below the
              z-10 hero content so the title, pills and logo stay crisp and the
              logo keeps its own cover pencil. */}
          {isOrganizerViewer && (
            <OrganizerPencil
              variant="cover"
              label="Edit banner"
              ariaLabel="Edit banner"
              onClick={() => openEdit('banner')}
              style={{ zIndex: 5 }}
            />
          )}
        </div>

        {/* ── Neu stat strip, three soft tiles overlapping the hero ──── */}
        <div className={`relative z-20 px-6 ${youWide ? 'md:px-10' : 'md:px-14'}`} style={{ marginTop: '-44px', transition: WIDTH_TRANSITION }}>
          <div style={{ maxWidth: pageMaxWidth, margin: '0 auto', transition: WIDTH_TRANSITION }} className={railBesideHero ? 'md:pr-[372px]' : undefined}>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {/* Dates + location live in the hero overlay (flag, city, date
                  range), only facts NOT already shown above appear here.
                  Each fact is its own extruded neu tile. On phones the tiles
                  shrink to compact icon+value bubbles (label hidden, stacked)
                  so the three markers fit one tight row instead of three tall
                  stacked cards; on ≥sm they open into the full label/value row. */}
              {[
                { icon: Monitor, gradient: NEU_GRADIENTS.forest, label: 'Format', value: capitalize(conference.format.replace('-', ' ')) },
                { icon: GraduationCap, gradient: NEU_GRADIENTS.amber, label: 'Level', value: conference.student_level === 'school' ? 'High School' : conference.student_level === 'both' ? 'University and High School' : capitalize(conference.student_level) },
                ...(conference.expected_delegates > 0 && (!isListing || listingInfo?.delegates_known)
                  ? [{ icon: Users, gradient: NEU_GRADIENTS.green, label: 'Delegates', value: conference.expected_delegates.toLocaleString() }]
                  : []),
              ].map((cell, i) => (
                <div
                  key={cell.label}
                  className="conf-rise flex flex-col sm:flex-row items-center sm:items-center gap-1.5 sm:gap-3 text-center sm:text-left px-1.5 py-2 sm:px-3.5 sm:py-2.5"
                  style={{
                    animationDelay: `${i * 60}ms`,
                    backgroundColor: NEU.surface,
                    borderRadius: 16,
                    boxShadow: NEU.outSm,
                    minWidth: 0,
                  }}
                >
                  <span className="sm:hidden">
                    <NeuIconDisc gradient={cell.gradient} icon={cell.icon} size={30} />
                  </span>
                  <span className="hidden sm:block">
                    <NeuIconDisc gradient={cell.gradient} icon={cell.icon} size={38} />
                  </span>
                  <div className="min-w-0">
                    <p
                      className="hidden sm:block"
                      style={{
                        fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9.5px',
                        letterSpacing: '0.14em', textTransform: 'uppercase', color: NEU.muted, margin: '0 0 3px 0',
                      }}
                    >
                      {cell.label}
                    </p>
                    <p
                      className="text-[12px] sm:text-[15px] font-extrabold leading-tight"
                      style={{ color: NEU.ink, fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums', margin: 0 }}
                    >
                      {cell.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Main content ───────────────────────────────────────────── */}
        <div style={{ maxWidth: pageMaxWidth, margin: '0 auto', width: '100%', isolation: 'isolate', zIndex: 21, transition: WIDTH_TRANSITION }} className={`relative px-6 ${youWide ? 'md:px-10' : 'md:px-14'} pt-5 pb-14 flex-1`}>
          {/* No decorative glyphs here (owner, 18 Oct 2026: the faded gavel
              and scroll behind the columns read as random floating icons on a
              phone, peeking out wherever the cards left a gap). */}
          <div className="relative flex flex-col md:flex-row gap-8" style={{ zIndex: 1 }}>

            {/* Left column */}
            <div className="flex-1 min-w-0">

              {/* The review pop-up (owner, 21 Oct 2026): every visit until the
                  attendee has reviewed, once the conference is over. Replaces
                  the old in-page prompt, which showed before the conference. */}
              <ConferenceReviewGate
                conference={conference}
                eligible={canReview && !previewing}
                themeStyle={themeVars}
                onSubmitted={handleReviewSubmitted}
              />
              {reviewDialogOpen && canReview && (
                <ConferenceReviewDialog
                  conference={conference}
                  themeStyle={themeVars}
                  onClose={() => setReviewDialogOpen(false)}
                  onSubmitted={handleReviewSubmitted}
                />
              )}

              {/* The view switcher. 26 Sep 2026, twice: the floating glass pill
                  covered content while scrolling, then the sticky bar that
                  replaced it sat on a square-cornered tinted band with a heavy
                  forest pill ("screwed", CLAUDE.md §8 "No random rectangles").
                  Now it is the site nav's own idiom on the page ground: text
                  tabs, each an icon with its word, the active one in ink with
                  a short forest underline. No band, no pill, not sticky, so
                  nothing ever scrolls under it. Same three destinations, same
                  state and URLs. */}
              {!isListing && (
              <nav
                ref={viewsRef}
                aria-label="Conference views"
                data-conference-views=""
                className="relative inline-flex items-center gap-1 mb-5 scroll-mt-3 lg:scroll-mt-[84px] max-w-full"
                style={{
                  padding: 5, borderRadius: 16,
                  backgroundColor: 'color-mix(in srgb, var(--gv-main) 7%, transparent)',
                  boxShadow: 'inset 0 1px 2px color-mix(in srgb, var(--gv-main) 10%, transparent)',
                }}
              >
                {/* The white segment slides to the active view. */}
                {viewsThumb && (
                  <span
                    aria-hidden
                    style={{
                      position: 'absolute', top: 5, bottom: 5, left: 0,
                      width: viewsThumb.width, transform: `translateX(${viewsThumb.left}px)`,
                      borderRadius: 12, backgroundColor: '#FFFFFF',
                      boxShadow: '0 1px 2px color-mix(in srgb, var(--gv-main) 10%, transparent), 0 4px 12px color-mix(in srgb, var(--gv-main) 10%, transparent)',
                      transition: `transform 320ms ${EASE}, width 320ms ${EASE}`,
                    }}
                  />
                )}
                {/* Real anchors, so the view a visitor is on is still copyable,
                    middle-clickable and openable in a new tab, but a plain
                    left click is handled in place by showTab and never
                    navigates. Modified clicks fall through to the browser. */}
                {([
                  { key: 'overview' as const, label: 'Overview', icon: Landmark },
                  { key: 'participant' as const, label: 'You', icon: UserRound },
                  { key: 'reviews' as const, label: 'Reviews', icon: Star },
                ]).map(({ key, label, icon: TabIcon }) => {
                  const on = pane === key;
                  return (
                    <a
                      key={key}
                      href={tabHref(key, key === 'participant' ? activeRole : null)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        showTab(key, key === 'participant' ? activeRole : null);
                      }}
                      aria-current={on ? 'page' : undefined}
                      onMouseEnter={(e) => { if (!on) (e.currentTarget as HTMLElement).style.color = 'var(--gv-on-surface)'; }}
                      onMouseLeave={(e) => { if (!on) (e.currentTarget as HTMLElement).style.color = '#6B5F52'; }}
                      className="relative inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)] active:scale-[0.97]"
                      style={{
                        minHeight: 40, padding: '0 18px', borderRadius: 12,
                        backgroundColor: on && !viewsThumb ? '#FFFFFF' : 'transparent',
                        color: on ? 'var(--gv-on-surface)' : '#6B5F52',
                        fontFamily: "var(--font-brand), sans-serif", fontSize: 14.5, fontWeight: on ? 800 : 600,
                        textDecoration: 'none', whiteSpace: 'nowrap',
                        transition: `color 180ms ${EASE}, transform 120ms ${EASE}`,
                      }}
                    >
                      <TabIcon
                        size={17}
                        strokeWidth={2.1}
                        aria-hidden
                        style={{ color: on ? 'var(--gv-main)' : 'currentColor', transition: `color 180ms ${EASE}` }}
                      />
                      {label}
                    </a>
                  );
                })}
              </nav>
              )}

              {/* Tab panes. Only the active one is mounted (as before), but the
                  swap is now a state change rather than a navigation, so the
                  incoming pane is animated in from the direction of travel.
                  overflow-x: clip (not hidden — it must not become a scroll
                  container, sticky children depend on that) keeps the 26px
                  slide from widening the page on a narrow screen. */}
              <div ref={paneRef} style={{ overflowX: 'clip' }}>
              <div
                key={pane}
                className={hasSwitchedTab ? 'conf-tab-pane' : undefined}
                style={{ '--conf-slide-from': slideDir > 0 ? '26px' : '-26px' } as React.CSSProperties}
              >

              {/* About */}
              {pane === 'overview' && (conference.description || isOrganizerViewer) && (
                <SectionCard className="mb-6 relative">
                  {isOrganizerViewer && conference.description && (
                    <OrganizerPencil
                      variant="corner"
                      ariaLabel="Edit description"
                      onClick={() => openEdit('description')}
                      style={{ position: 'absolute', top: 12, right: 12 }}
                    />
                  )}
                  <h2
                    className="text-[19px] sm:text-[21px] font-bold"
                    style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: '0 0 12px 0', letterSpacing: '-0.01em' }}
                  >
                    About the Conference
                  </h2>
                  {conference.description ? (
                    <>
                      <ConferenceDescription text={conference.description} />
                      {aboutInline}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEdit('description')}
                      className="w-full rounded-2xl py-6 text-[13.5px] font-semibold focus:outline-none transition-colors"
                      style={{
                        border: '1.5px dashed rgba(154,138,120,0.6)',
                        backgroundColor: 'rgba(237,231,216,0.25)',
                        color: 'var(--gv-muted)',
                        fontFamily: "var(--font-brand), sans-serif",
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--gv-main)'; el.style.color = 'var(--gv-main)'; el.style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 4%, transparent)'; }}
                      onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'rgba(154,138,120,0.6)'; el.style.color = 'var(--gv-muted)'; el.style.backgroundColor = 'rgba(237,231,216,0.25)'; }}
                    >
                      Add a description, tell delegates what your conference is about
                    </button>
                  )}
                </SectionCard>
              )}
              {pane === 'overview' && !conference.description && aboutFallback}


              {/* Organiser */}
              {pane === 'overview' && (
                <SectionCard className="mb-6 relative">
                  {isOrganizerViewer && (
                    <OrganizerPencil
                      variant="corner"
                      ariaLabel="Edit contact and social links"
                      onClick={() => openEdit('about')}
                      style={{ position: 'absolute', top: 12, right: 12 }}
                    />
                  )}
                  <p className="mb-3" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-accent)', margin: '0 0 12px 0' }}>
                    ORGANISED BY
                  </p>
                  <div
                    className="flex items-center gap-4"
                    style={{ backgroundColor: NEU.base, borderRadius: 16, boxShadow: NEU.inSm, padding: '14px 16px' }}
                  >
                    {logoSrc && (
                      <LogoDisc
                        src={logoSrc}
                        alt={conference.acronym}
                        size={80}
                        fallbackText={discLetters(conference.acronym)}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px]" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>{conference.full_name}</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", fontWeight: 500, margin: 0 }}>{conferenceAcronymLabel(conference)}</p>
                      {/* Copies like the Apply card's email (18 Oct 2026). */}
                      {/* A listing's contact_email is our own inbox: never shown as the organisers'. */}
                      {(isListing ? [] : conferenceContactEmails(conference.contact_email)).map(address => (
                        <button
                          key={address}
                          type="button"
                          onClick={(e) => { void copyEmailWithToast(address, e.currentTarget.querySelector<HTMLElement>('[data-contact-address]')); }}
                          title="Copy email address"
                          aria-label={`Copy the organisers' email, ${address}`}
                          className="flex items-center gap-1.5 text-xs mt-1 transition-colors min-h-11 sm:min-h-0 text-left focus:outline-none"
                          style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-main)'; }}
                          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-muted)'; }}
                        >
                          <Mail size={12} className="shrink-0" aria-hidden />
                          <span data-contact-address className="min-w-0 [overflow-wrap:anywhere]">{address}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {(conference.instagram_url || conference.facebook_url || conference.tiktok_url || conference.whatsapp_url || conference.website_url) && (
                    <div className="flex gap-2 mt-4 pt-4" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-border) 60%, transparent)' }}>
                      {conference.instagram_url && (
                        <a
                          href={normalizeSocialUrl(conference.instagram_url, 'instagram') ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Instagram"
                          className="flex items-center justify-center rounded-full"
                          style={{ width: '44px', height: '44px', color: 'var(--gv-muted)', backgroundColor: NEU.surface, boxShadow: NEU.outSm, transition: `box-shadow 200ms ${EASE}, color 200ms ${EASE}, transform 200ms ${EASE}` }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-main)'; el.style.boxShadow = NEU.outSmHover; el.style.transform = 'translateY(-2px)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.boxShadow = NEU.outSm; el.style.transform = 'translateY(0)'; }}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
                            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
                          </svg>
                        </a>
                      )}
                      {conference.facebook_url && (
                        <a
                          href={normalizeSocialUrl(conference.facebook_url, 'facebook') ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Facebook"
                          className="flex items-center justify-center rounded-full"
                          style={{ width: '44px', height: '44px', color: 'var(--gv-muted)', backgroundColor: NEU.surface, boxShadow: NEU.outSm, transition: `box-shadow 200ms ${EASE}, color 200ms ${EASE}, transform 200ms ${EASE}` }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-main)'; el.style.boxShadow = NEU.outSmHover; el.style.transform = 'translateY(-2px)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.boxShadow = NEU.outSm; el.style.transform = 'translateY(0)'; }}
                        >
                          <Globe size={15} />
                        </a>
                      )}
                      {conference.tiktok_url && (
                        <a
                          href={normalizeSocialUrl(conference.tiktok_url, 'tiktok') ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="TikTok"
                          className="flex items-center justify-center rounded-full"
                          style={{ width: '44px', height: '44px', color: 'var(--gv-muted)', backgroundColor: NEU.surface, boxShadow: NEU.outSm, transition: `box-shadow 200ms ${EASE}, color 200ms ${EASE}, transform 200ms ${EASE}` }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-main)'; el.style.boxShadow = NEU.outSmHover; el.style.transform = 'translateY(-2px)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.boxShadow = NEU.outSm; el.style.transform = 'translateY(0)'; }}
                        >
                          <Music size={15} />
                        </a>
                      )}
                      {conference.whatsapp_url && (
                        <a
                          href={normalizeSocialUrl(conference.whatsapp_url, 'whatsapp') ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="WhatsApp"
                          className="flex items-center justify-center rounded-full"
                          style={{ width: '44px', height: '44px', color: 'var(--gv-muted)', backgroundColor: NEU.surface, boxShadow: NEU.outSm, transition: `box-shadow 200ms ${EASE}, color 200ms ${EASE}, transform 200ms ${EASE}` }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-main)'; el.style.boxShadow = NEU.outSmHover; el.style.transform = 'translateY(-2px)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.boxShadow = NEU.outSm; el.style.transform = 'translateY(0)'; }}
                        >
                          <MessageCircle size={15} />
                        </a>
                      )}
                      {conference.website_url && (
                        <a
                          href={normalizeSocialUrl(conference.website_url) ?? '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Website"
                          className="flex items-center justify-center rounded-full"
                          style={{ width: '44px', height: '44px', color: 'var(--gv-muted)', backgroundColor: NEU.surface, boxShadow: NEU.outSm, transition: `box-shadow 200ms ${EASE}, color 200ms ${EASE}, transform 200ms ${EASE}` }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-main)'; el.style.boxShadow = NEU.outSmHover; el.style.transform = 'translateY(-2px)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.boxShadow = NEU.outSm; el.style.transform = 'translateY(0)'; }}
                        >
                          <Globe size={15} />
                        </a>
                      )}
                    </div>
                  )}
                </SectionCard>
              )}

              {/* The Secretariat, trigger-maintained public roster */}
              {pane === 'overview' && !isListing && (conference.display_secretariat?.length ?? 0) > 0 && (
                <SectionCard className="mb-6">
                  <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-accent)', margin: '0 0 18px 0' }}>
                    THE SECRETARIAT
                  </p>
                  <div className="flex flex-wrap justify-center gap-x-7 gap-y-6">
                    {(conference.display_secretariat ?? []).map((m, i) => {
                      const inner = (
                        <>
                          <PersonAvatar name={m.name} url={m.avatar_url} px={72} />
                          <span className="text-[13.5px] font-semibold mt-2.5 leading-tight" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                            {m.name}
                          </span>
                          {m.title && (
                            <span className="mt-1" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '10px', letterSpacing: '0.1em', color: 'var(--gv-accent)', textTransform: 'uppercase' }}>
                              {m.title}
                            </span>
                          )}
                        </>
                      );
                      // Linked to the public MUN CV when the roster carries the
                      // account; plain for an entry without one.
                      if (!m.user_id) {
                        return (
                          <div key={`${m.name}-${i}`} className="flex flex-col items-center text-center" style={{ width: '108px' }}>
                            {inner}
                          </div>
                        );
                      }
                      return (
                        <ProfileLink
                          key={`${m.name}-${i}`}
                          userId={m.user_id}
                          name={m.name}
                          className="flex flex-col items-center text-center rounded-lg transition-transform hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--gv-main)]"
                          style={{ width: '108px' }}
                        >
                          {inner}
                        </ProfileLink>
                      );
                    })}
                  </div>
                </SectionCard>
              )}

              {/* Person tab, participant view */}
              {pane === 'participant' && (
                <>
                  {showPaymentConfirmation && confirmationApp && (
                    <div className="py-6 mb-2">
                      <RegistrationConfirmation
                        conference={conference}
                        state={confirmationPaid ? 'paid' : 'due'}
                        role={confirmationApp.role}
                        delegation={confirmationDelegation}
                        committee={confirmationCommittee}
                        amount={confirmationAmount}
                        currency={confirmationCurrency}
                        // True while the webhook has not landed yet, and after
                        // the poll gives up without the row changing.
                        processing={!confirmationPaid && (paymentConfirming || paymentTimedOut || !paymentConfirmed)}
                        onContinue={() => setPaymentReturn(null)}
                        payHref={`/conferences/${conference.slug}/pay`}
                        conferenceId={conference.id}
                      />
                    </div>
                  )}
                  {paymentReturn === 'cancelled' && (
                    <SectionCard className="!py-3 !px-5 mb-6">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[13px]" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif" }}>
                          Payment cancelled. You can try again anytime.
                        </p>
                        <button
                          onClick={() => setPaymentReturn(null)}
                          className="flex-shrink-0 focus:outline-none"
                          style={{ color: 'var(--gv-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
                          aria-label="Dismiss"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </SectionCard>
                  )}
                {/* The confirmation moment owns the pane until it is
                    dismissed. Everything below it is one click away. */}
                <div style={showPaymentConfirmation ? { display: 'none' } : undefined}>
                <ParticipantView
                  conferenceId={conference.id}
                  conferenceSlug={conference.slug}
                  conferenceStartDate={conference.start_date}
                  conferenceName={conference.acronym || conference.full_name}
                  isOrganizer={isOrganizerViewer}
                  myApplications={myApplications}
                  roleConfigs={roleConfigs}
                  myAllocation={myAllocation}
                  committees={committees}
                  externalApplyUrl={externalApplyUrl}
                  allocationSwapMode={conference.allocation_swap_mode}
                  financialAidEnabled={conference.financial_aid_enabled}
                  aidBlocks={normalizeBlocks(conference.aid_questions)}
                  aidIntro={conference.aid_intro}
                  initialRole={activeRole}
                  // Role selection is a URL change inside the same tab. It used
                  // to be router.replace/router.push, i.e. a reload for what is
                  // really just picking one of the applications already in
                  // memory here; both now stay on the page.
                  onResolveRole={resolveRole}
                  onSelectRole={selectRole}
                  participantDataLoading={authLoading || participantDataLoading}
                  justClaimedCount={justClaimedCount}
                  openSupportRequest={askOrganisersRequest}
                  onSupportRequestHandled={() => setAskOrganisersRequest(0)}
                  // Patch in place rather than refetching the conference: the
                  // RPC has already committed, and this is the only row that
                  // changed.
                  otherRoles={(role) => otherRolesFor(role, 'light')}
                  onApplicationWithdrawn={(applicationId) => {
                    setMyApplications(prev => prev.map(a => (
                      a.id === applicationId ? { ...a, status: 'withdrawn' } : a
                    )).sort((a, b) => appStatusRank(a.status) - appStatusRank(b.status)));
                  }}
                />
                </div>
                </>
              )}

              {/* Reviews tab */}
              {pane === 'reviews' && (
                <div className="flex flex-col gap-6">
                  <SectionCard>
                    <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-accent)', margin: '0 0 14px 0' }}>
                      DELEGATE REVIEWS
                    </p>
                    {reviewCount === 0 ? (
                      <div className="flex flex-col items-center text-center py-8">
                        <div
                          className="flex items-center justify-center mb-4"
                          style={{ width: '56px', height: '56px', borderRadius: '9999px', backgroundColor: 'color-mix(in srgb, var(--gv-accent) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent) 25%, transparent)' }}
                        >
                          <Star size={22} strokeWidth={1.8} style={{ color: 'var(--gv-accent)' }} />
                        </div>
                        <p className="text-[14px] font-semibold mb-1" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                          No reviews yet
                        </p>
                        <p className="text-[13px] max-w-[360px]" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
                          Reviews appear once delegates attend an edition of this conference
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-5">
                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 900, fontVariantNumeric: 'tabular-nums', fontSize: '44px', color: 'var(--gv-on-surface)', lineHeight: 1 }}>
                          {avgRating.toFixed(1)}
                        </span>
                        <div className="flex flex-col gap-1">
                          <StarRow rating={Math.round(avgRating)} size={16} />
                          <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontVariantNumeric: 'tabular-nums', fontSize: '10.5px', letterSpacing: '0.1em', color: 'var(--gv-muted)' }}>
                            {reviewCount} {reviewCount === 1 ? 'REVIEW' : 'REVIEWS'}
                          </span>
                        </div>
                      </div>
                    )}
                  </SectionCard>

                  {/* Write a review: attendees, once the conference is over */}
                  {canReview && (
                    <SectionCard>
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex-1 min-w-[200px]">
                          <p className="text-[15px] font-semibold [overflow-wrap:anywhere]" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>
                            How was {conferenceAcronymLabel(conference) || conferenceFullNameLabel(conference)}?
                          </p>
                          <p className="text-[13px]" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", margin: '2px 0 0 0' }}>
                            Your review helps future delegates
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReviewDialogOpen(true)}
                          className="rounded-xl px-5 font-semibold text-[13px] focus:outline-none transition-transform active:scale-[0.97]"
                          style={{ minHeight: 44, backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", border: 'none', cursor: 'pointer' }}
                        >
                          Write a review
                        </button>
                      </div>
                    </SectionCard>
                  )}

                  {/* Current edition reviews */}
                  {reviews.length > 0 && (
                    <div className="flex flex-col gap-3">
                      {reviews.map(r => <ReviewCard key={r.id} review={r} />)}
                    </div>
                  )}

                  {/* Previous edition reviews */}
                  {predReviews.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3 mt-1">
                        <span className="flex-1" style={{ height: '1px', backgroundColor: 'color-mix(in srgb, var(--gv-border) 90%, transparent)' }} />
                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-muted)', whiteSpace: 'nowrap' }}>
                          FROM PREVIOUS EDITION{predAcronym ? ` · ${predAcronym.toUpperCase()}` : ''}
                        </span>
                        <span className="flex-1" style={{ height: '1px', backgroundColor: 'color-mix(in srgb, var(--gv-border) 90%, transparent)' }} />
                      </div>
                      {predReviews.map(r => <ReviewCard key={r.id} review={r} />)}
                    </div>
                  )}
                </div>
              )}

              </div>
              </div>

            </div>

            {/* Right column, sticky rail — on mobile it jumps to the very top so
                the Apply CTA is the first thing a delegate reaches. Not on a
                phone's or tablet's You tab for someone who has applied (10 Oct
                2026): there it pushed the dashboard below a status card and a
                price that the dashboard itself already answers, so You opened
                on the wrong things, and on a tablet it squeezed the one-page
                dashboard into a 280px column. Overview keeps it, and from xl
                (where the dashboard has its sub-nav) it is unchanged. */}
            <div className={`${youWide ? 'hidden ' : ''}${railBesideHero ? 'md:-mt-[96px] ' : ''}conf-rise w-full md:w-[340px] md:flex-shrink-0 order-first md:order-none`} style={{ animationDelay: '120ms' }}>
              <div ref={railRef} className="flex flex-col gap-4 md:sticky md:top-3 lg:top-[84px]">

                {isOver && (
                  <EndedEdition key={conference.id} conference={conference} initialNext={nextEdition}>
                    {isListing && (
                      <ListingCta
                        past
                        fullName={conference.full_name}
                        shortName={conferenceAcronymLabel(conference) || conference.full_name}
                        slug={conference.slug}
                        website_url={conference.website_url}
                        instagram_url={conference.instagram_url}
                      />
                    )}
                  </EndedEdition>
                )}
                {/* A listing: the bell, "Visit their website" and the claim instead of Apply, and no prices
                    (its roles are closed and its fees are not ours to show). Once it is over, only
                    someone who organises or took part keeps their own card below the one above. */}
                {isOver && (isListing || !(isOrganizerViewer || myApplications[0])) ? null : isListing ? (
                  <ListingCta
                    fullName={conference.full_name}
                    shortName={conferenceAcronymLabel(conference) || conference.full_name}
                    slug={conference.slug}
                    website_url={conference.website_url}
                    instagram_url={conference.instagram_url}
                    past={false}
                    bell={bell}
                  />
                ) : (<>
                {/* Apply CTA, always first */}
                <div
                  className="relative rounded-[20px] p-6 overflow-hidden"
                  style={{ backgroundColor: 'var(--gv-main)', boxShadow: '0 16px 40px color-mix(in srgb, var(--gv-main) 28%, transparent)' }}
                >
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px', mixBlendMode: 'overlay', opacity: 0.07 }}
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute"
                    style={{
                      top: '-60px', right: '-40px', width: '200px', height: '200px',
                      background: 'radial-gradient(circle, color-mix(in srgb, var(--gv-accent-light) 14%, transparent) 0%, transparent 65%)',
                    }}
                  />
                  <div className="relative">
                    {(authLoading || participantDataLoading) ? (
                      /* 0, Applications/allocation not yet resolved: skeleton,
                         never the empty/apply states below, which are only
                         ever true conclusions once the data has landed. */
                      <SidebarCardSkeleton />
                    ) : isOrganizerViewer ? (
                      /* 1, Organizer/secretariat: manage affordances, never apply buttons */
                      <>
                        <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-on-main)', margin: '0 0 8px 0' }}>
                          {(organizerRole ?? 'owner').toUpperCase()}
                        </p>
                        <p className="font-bold text-base mb-1" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif" }}>
                          You run this conference
                        </p>
                        <p className="text-xs mb-4" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 70%, transparent)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6 }}>
                          Manage applications, committees, and your public page
                        </p>
                        {myApp && (
                          <div
                            className="flex items-center justify-between rounded-xl px-3.5 py-2.5 mb-3"
                            style={{ backgroundColor: 'color-mix(in srgb, var(--gv-accent-light) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent-light) 18%, transparent)' }}
                          >
                            <span className="text-[12px] font-semibold" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 90%, transparent)', fontFamily: "var(--font-brand), sans-serif" }}>
                              Also applied as {roleLabel(myApp.role)}
                            </span>
                            {(() => {
                              const m = appStatusMark(myApp.status);
                              const Icon = m.icon;
                              return (
                                <span className="inline-flex items-center gap-1" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '12px', color: 'var(--gv-on-main)' }}>
                                  <Icon size={14} strokeWidth={2.2} aria-hidden />
                                  {m.word}
                                </span>
                              );
                            })()}
                          </div>
                        )}
                        <Link
                          href={`/manage/${slug}`}
                          className="flex items-center justify-center gap-2 w-full rounded-xl py-3 font-bold text-sm transition-colors focus:outline-none"
                          style={{ backgroundColor: 'var(--gv-accent)', color: 'var(--gv-on-accent)', fontFamily: "var(--font-brand), sans-serif", boxShadow: '0 4px 16px rgba(0,0,0,0.2)', textDecoration: 'none' }}
                          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'white'; }}
                          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-accent)'; }}
                        >
                          <LayoutDashboard size={15} strokeWidth={2.2} />
                          Manage conference
                        </Link>
                      </>
                    ) : myApp ? (
                      /* 2, Existing applicant/participant: status card, no apply buttons */
                      (() => {
                        const STATUS_META: Record<string, { color: string; hint: string }> = {
                          submitted:    { color: 'var(--gv-on-main)',              hint: 'Your application is under review.' },
                          accepted:     { color: '#A8D5B8',              hint: 'You are in. Your allocation will follow.' },
                          assigned:     { color: '#A8D5B8',              hint: '' },
                          'checked-in': { color: '#A8D5B8',              hint: '' },
                          waitlisted:   { color: 'color-mix(in srgb, var(--gv-on-main) 80%, transparent)', hint: 'You are on the waitlist. We will notify you if a spot opens.' },
                          rejected:     { color: '#E8A9A9',              hint: 'Your application was not accepted this time.' },
                          withdrawn:    { color: 'color-mix(in srgb, var(--gv-on-main) 80%, transparent)', hint: 'You withdrew this application. Contact the organizing team if you want this role back.' },
                        };
                        const meta = STATUS_META[myApp.status] ?? { color: 'color-mix(in srgb, var(--gv-on-main) 80%, transparent)', hint: '' };
                        const statusMark = appStatusMark(myApp.status);
                        const StatusIcon = statusMark.icon;
                        const allocCountry = myAllocation ? getCountryByName(myAllocation.country_name) : null;
                        const allocFlag = allocCountry ? getFlagUrl(allocCountry.code) : null;
                        // The conference application fee (if any) is always
                        // payable pre-acceptance, so the entry point shows as
                        // soon as the application is submitted, regardless of
                        // the role fee's own payment_timing.
                        //
                        // ...but not when there is nothing to pay. A free role
                        // whose application the database has already stamped
                        // 'paid'/'waived' owes nothing at all, and sending them
                        // to a payment page was the whole "free conference
                        // still gates behind payment" complaint. Both halves
                        // are needed: a free role that is still 'unpaid' means
                        // a surcharge, a delegation pledge or a leftover
                        // invoice IS owed, so the route must stay open (see
                        // src/lib/freeRegistration.ts).
                        const myAppRoleConfig = roleConfigs.find(rc => rc.role === myApp.role) ?? null;
                        const nothingToPay = hasNothingToPay(myAppRoleConfig, myApp.payment_status);
                        const payable = !nothingToPay && (myApp.status === 'submitted' || myApp.status === 'accepted'
                          || myApp.status === 'assigned' || myApp.status === 'checked-in');
                        // Financial aid is a real second thing this button
                        // leads to, so it only earns a place in the label when
                        // the conference actually runs an aid programme.
                        const payLabel = conference.financial_aid_enabled ? 'Payments and aid' : 'Payments';
                        return (
                          <>
                            <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '9px', letterSpacing: '0.14em', color: 'var(--gv-on-main)', margin: '0 0 8px 0' }}>
                              YOUR APPLICATION
                            </p>
                            <div className="flex items-center justify-between gap-3 mb-1">
                              <p className="font-bold text-base" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>
                                {roleLabel(myApp.role)}
                              </p>
                              <span
                                className="flex-shrink-0 inline-flex items-center gap-1"
                                style={{ color: meta.color, fontFamily: "var(--font-brand), sans-serif", fontSize: '12.5px', fontWeight: 700 }}
                              >
                                <StatusIcon size={15} strokeWidth={2.2} aria-hidden />
                                {statusMark.word}
                              </span>
                            </div>
                            {meta.hint && (
                              <p className="text-xs" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 70%, transparent)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6, margin: '4px 0 0 0' }}>
                                {meta.hint}
                              </p>
                            )}
                            {payable && (
                              // Locked, with a note, while the conference has not set up payments (prompt 108).
                              <PayLink
                                conferenceId={conference.id}
                                slug={slug}
                                className="w-full flex items-center justify-center gap-2 rounded-xl py-3 mt-4 font-bold text-sm transition-colors focus:outline-none"
                                style={{ backgroundColor: 'var(--gv-accent)', color: 'var(--gv-on-accent)', fontFamily: "var(--font-brand), sans-serif", boxShadow: '0 4px 16px rgba(0,0,0,0.2)', textDecoration: 'none', border: 'none' }}
                                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'white'; }}
                                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-accent)'; }}
                              >
                                <CreditCard size={15} strokeWidth={2.2} />
                                {payLabel}
                              </PayLink>
                            )}
                            {myAllocation && (
                              <div
                                className="mt-4 rounded-xl px-4 py-3.5"
                                style={{ backgroundColor: 'color-mix(in srgb, var(--gv-accent-light) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent-light) 18%, transparent)' }}
                              >
                                <p style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '8.5px', letterSpacing: '0.14em', color: 'color-mix(in srgb, var(--gv-on-main) 75%, transparent)', margin: '0 0 6px 0' }}>
                                  YOUR ALLOCATION
                                </p>
                                <p className="text-[13.5px] font-bold" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>
                                  {myAllocation.conference_committees?.name ?? 'Committee'}
                                </p>
                                <div className="flex items-center gap-2 mt-1.5">
                                  {allocFlag && (
                                    <img
                                      src={allocFlag}
                                      alt=""
                                      style={{ width: '18px', height: '12px', borderRadius: '2px', objectFit: 'cover', flexShrink: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.4)' }}
                                    />
                                  )}
                                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif" }}>
                                    {myAllocation.country_name}
                                  </span>
                                </div>
                              </div>
                            )}
                            {/* Still a real link (copy/new-tab work), but a plain
                                click is the same in-place tab switch as the
                                strip above rather than a page load. */}
                            <a
                              href={`/conferences/${slug}/role/${myApp.role}`}
                              onClick={(e) => {
                                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                e.preventDefault();
                                showTab('participant', myApp.role);
                              }}
                              className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 mt-3 font-bold text-xs transition-colors focus:outline-none"
                              style={{ backgroundColor: 'color-mix(in srgb, var(--gv-accent-light) 8%, transparent)', color: 'var(--gv-on-main)', border: '1px solid color-mix(in srgb, var(--gv-accent-light) 22%, transparent)', fontFamily: "var(--font-brand), sans-serif", textDecoration: 'none' }}
                              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'color-mix(in srgb, var(--gv-accent-light) 16%, transparent)'; }}
                              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'color-mix(in srgb, var(--gv-accent-light) 8%, transparent)'; }}
                            >
                              View your dashboard
                            </a>
                            {/* Several roles per person (9 Nov 2026): the other roles they can still apply for. */}
                            {!isOver && otherRolesFor(myApp.role, 'main')}
                          </>
                        );
                      })()
                    ) : enabledRoles.length === 0 ? (
                      bell ? (
                        <>
                          <div className="flex items-start justify-between gap-2 mb-4">
                            <p className="font-bold" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", margin: 0, fontSize: 19, lineHeight: 1.2 }}>Applications Are Not Open Yet</p>
                            {(conference.min_age != null || conference.max_age != null) && <MinAgeChip minAge={conference.min_age} maxAge={conference.max_age} />}
                          </div>
                          {bell}
                        </>
                      ) : !user ? (
                        /* 4, Signed out, nothing set up yet: one Apply now through sign-in */
                        <>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="font-bold text-base" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>Ready to take the floor?</p>
                            {(conference.min_age != null || conference.max_age != null) && <MinAgeChip minAge={conference.min_age} maxAge={conference.max_age} />}
                          </div>
                          <p className="text-xs mb-4" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 70%, transparent)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6 }}>
                            Sign in with a free account to start your application.
                          </p>
                          <button
                            onClick={() => openAuth()}
                            className="w-full rounded-xl py-3 font-bold text-sm focus:outline-none"
                            style={{ backgroundColor: 'var(--gv-accent)', color: 'var(--gv-on-accent)', fontFamily: "var(--font-brand), sans-serif", boxShadow: '0 4px 16px rgba(0,0,0,0.2)', border: 'none', cursor: 'pointer', transition: `background-color 200ms ${EASE}, transform 160ms ${EASE}` }}
                            onMouseEnter={(e) => { const el = (e.currentTarget as HTMLElement); el.style.backgroundColor = 'white'; el.style.color = 'var(--gv-main)'; }}
                            onMouseLeave={(e) => { const el = (e.currentTarget as HTMLElement); el.style.backgroundColor = 'var(--gv-accent)'; el.style.color = 'var(--gv-on-accent)'; }}
                          >
                            Apply now
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="font-bold text-base" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif" }}>No open applications</p>
                          <p className="text-xs mt-1" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 70%, transparent)', fontFamily: "var(--font-brand), sans-serif" }}>
                            Check back when applications open.
                          </p>
                        </>
                      )
                    ) : (
                      /* 3 and 4, no involvement yet: one tile per role. An open
                         tile always goes straight to that role's form, signed
                         in or not: a guest fills it all in and signs in only at
                         Submit (Option A; the 12 Oct 2026 regression that
                         opened sign-in here first is fixed). */
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold" style={{ color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", margin: 0, fontSize: 19, lineHeight: 1.2 }}>
                            {hasOpenRoles ? 'Choose how you apply' : someRoleOpensSoon ? 'Applications Open Soon' : 'Applications are closed'}
                          </p>
                          {(conference.min_age != null || conference.max_age != null) && <MinAgeChip minAge={conference.min_age} maxAge={conference.max_age} />}
                        </div>
                        {!hasOpenRoles && !bell && (
                          <p className="text-xs" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 72%, transparent)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.55, margin: '6px 0 0 0' }}>
                            Check back when applications open.
                          </p>
                        )}
                        <div style={{ height: 12 }} aria-hidden />
                        <RoleApplyCards
                          tiles={enabledRoles.map((r): RoleTile => {
                            const windowStatus = getRoleWindowStatus(r);
                            return {
                              role: r.role,
                              label: roleLabel(r.role),
                              state: windowStatus === 'closed' ? 'closed' : windowStatus === 'opens-soon' ? 'opens-soon' : 'open',
                              // The current stage's price (or the stage that
                              // applies at opening), same rule as the headline.
                              price: delegatePriceLabel(displayRolePrice(r, conference.fee_currency, now)),
                              opensLabel: windowStatus === 'opens-soon' && r.applications_open_at
                                ? `Opens ${fmtWindowDate(r.applications_open_at)}`
                                : null,
                              closesLabel: windowStatus === 'open' && r.applications_close_at ? `Open until ${fmtUntil(r.applications_close_at)}` : null,
                            };
                          })}
                          onPick={openApply}
                        />
                        {externalApplyUrl && (
                          <p className="text-xs" style={{ color: 'color-mix(in srgb, var(--gv-on-main) 72%, transparent)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.55, margin: '12px 0 0 0' }}>
                            Applications for {conference.acronym || conference.full_name}{' '}are on their website. You&apos;ll join on Gavelling once they import you.
                          </p>
                        )}
                        {bell && <div className="mt-4">{bell}</div>}
                      </>
                    )}
                    {/* The organisers' email (18 Oct 2026): straight under
                        Apply, a white card per address that copies it with
                        "Email copied" from the bottom. Nothing without a
                        public address. Never for the organising team. */}
                    {!isOrganizerViewer && <ContactOrganisers email={conference.contact_email} />}
                  </div>
                </div>

                {/* Pricing medallion */}
                <SectionCard>
                  <div className="flex flex-col items-center pt-2">
                    <div
                      className="relative flex flex-col items-center justify-center"
                      style={{
                        width: '150px', height: '150px', borderRadius: '9999px',
                        background: 'radial-gradient(circle at 50% 36%, color-mix(in srgb, var(--gv-accent-light) 30%, transparent) 0%, rgba(250,248,243,0) 72%)',
                        border: '1.5px solid color-mix(in srgb, var(--gv-accent) 42%, transparent)',
                        boxShadow: '0 10px 30px color-mix(in srgb, var(--gv-main) 10%, transparent), 0 0 0 8px color-mix(in srgb, var(--gv-accent-light) 12%, transparent)',
                      }}
                    >
                      {heroPrice === null ? (
                        <span aria-hidden style={{ display: 'block', height: '30px' }} />
                      ) : heroPrice.kind === 'tbd' ? (
                        <span title="Price to be announced" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 900, fontSize: '30px', color: 'var(--gv-muted)', lineHeight: 1 }}>TBD</span>
                      ) : heroPrice.kind === 'free' ? (
                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 900, fontSize: '30px', color: 'var(--gv-main)', lineHeight: 1 }}>FREE</span>
                      ) : (
                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 900, fontVariantNumeric: 'tabular-nums', fontSize: '38px', color: 'var(--gv-on-surface)', lineHeight: 1 }}>
                          {formatFeeCompact(heroPrice.amount, heroPrice.currency)}
                        </span>
                      )}
                      <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '8.5px', letterSpacing: '0.14em', color: 'var(--gv-muted)', marginTop: '7px' }}>
                        PER DELEGATE
                      </span>
                    </div>
                    {regFee && heroPrice !== null && (
                      <p className="text-center" style={{ margin: '12px 0 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '12.5px', fontWeight: 600, color: 'var(--gv-muted)', overflowWrap: 'anywhere' }}>
                        + {regFee.label}
                      </p>
                    )}
                    {medallionOptions.map((o, oi) => (
                      <p key={`${o.name}-${oi}`} className="text-center" style={{ margin: oi === 0 && !(regFee && heroPrice !== null) ? '12px 0 0' : '4px 0 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '12.5px', fontWeight: 600, color: 'var(--gv-muted)', overflowWrap: 'anywhere' }}>
                        {o.name}: {formatFeeCompact(o.amount, o.currency)}
                      </p>
                    ))}
                    {creditSponsored && (
                      <div className={`${(regFee && heroPrice !== null) || medallionOptions.length > 0 ? 'mt-4' : 'mt-3'} flex flex-col items-center gap-1 text-center`}>
                        <CreditSponsoredMark gavellingHint="Free to apply today, sponsored by Gavelling" />
                        <p style={{ margin: 0, fontFamily: "var(--font-brand), sans-serif", fontSize: '12.5px', lineHeight: 1.45, color: 'var(--gv-on-surface)' }}>
                          {creditSponsoredLine(conference.acronym || conference.full_name, gavellingSponsors)}
                        </p>
                      </div>
                    )}

                    {pricingVisible && (<>
                    <button
                      onClick={() => setPricingOpen(v => !v)}
                      /* 17px tall before: the only way into the fee breakdown
                         was a hairline of text. 44px on a phone, unchanged
                         from `sm` up. */
                      className="mt-4 flex items-center gap-1.5 text-[11px] font-bold focus:outline-none transition-colors min-h-11 sm:min-h-0 px-2 -mx-2 sm:px-0 sm:mx-0"
                      style={{ color: 'var(--gv-main)', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em', background: 'none', border: 'none', cursor: 'pointer' }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-accent)'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-main)'; }}
                    >
                      PRICING DETAILS
                      <ChevronDown
                        size={13}
                        style={{ transform: pricingOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 240ms ease' }}
                      />
                    </button>

                    {pricingOpen && (
                      <div className="w-full mt-4 pt-3" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-border) 60%, transparent)' }}>
                        {enabledRoles.map((r, i) => {
                          const phases = r.fee_phases ?? [];
                          // Highlight the stage that applies now, or at opening.
                          // A closed role has no current stage: nobody can apply
                          // at any price, so no phase is marked CURRENT.
                          const roleClosed = getRoleWindowStatus(r) === 'closed';
                          const activePhase = roleClosed ? null : activeFeePhase(phases, priceDate(r, now));
                          const currency = r.fee_currency ?? conference.fee_currency;
                          const opensAt = upcomingOpening(r, now);
                          const fmtPhaseDate = (iso: string) =>
                            new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
                          return (
                            <div key={r.role} style={{ borderTop: i === 0 ? 'none' : '1px solid color-mix(in srgb, var(--gv-border) 40%, transparent)' }}>
                              <div className="flex items-center justify-between py-2">
                                <span className="text-[13px] font-medium" style={{ color: '#4A4238', fontFamily: "var(--font-brand), sans-serif" }}>
                                  {capitalize(r.role.replace(/-/g, ' '))}
                                </span>
                                <span className="text-[13px] font-bold" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                                  {roleClosed ? 'Closed' : delegatePriceLabel(displayRolePrice(r, conference.fee_currency, now))}
                                </span>
                              </div>
                              {opensAt && r.applications_open_at && (
                                <p className="text-[11px] -mt-1 pb-1.5" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                                  Applications open {fmtWindowDate(r.applications_open_at)}
                                </p>
                              )}
                              {roleClosed && r.applications_close_at && (
                                <p className="text-[11px] -mt-1 pb-1.5" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}>
                                  Applications closed {fmtWindowDate(r.applications_close_at)}
                                </p>
                              )}
                              {!roleClosed && answerFees.filter((o) => o.roles.includes(r.role)).map((o, oi) => (
                                <div key={`${o.name}-${oi}`} className="pb-1.5" style={{ paddingLeft: '12px' }}>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[13px] font-medium min-w-0 [overflow-wrap:anywhere]" style={{ color: '#4A4238', fontFamily: "var(--font-brand), sans-serif" }}>
                                      {o.name}
                                    </span>
                                    <span className="text-[13px] font-bold flex-shrink-0" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                                      {formatFeeCompact(o.amount, o.currency)}
                                    </span>
                                  </div>
                                  <p className="text-[11px]" style={{ margin: 0, color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                                    Chosen on the application form
                                  </p>
                                </div>
                              ))}
                              {/* Fee phases breakdown, rendered only when the
                                  organizer configured date-windowed pricing */}
                              {phases.length > 0 && (
                                <div className="pb-2 flex flex-col gap-1">
                                  {phases.map((p, pi) => {
                                    const isCurrent = activePhase !== null && p === activePhase;
                                    return (
                                      <div
                                        key={pi}
                                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5"
                                        style={{
                                          backgroundColor: isCurrent ? 'color-mix(in srgb, var(--gv-main) 8%, transparent)' : 'transparent',
                                          border: isCurrent ? '1px solid color-mix(in srgb, var(--gv-main) 25%, transparent)' : '1px solid transparent',
                                        }}
                                      >
                                        <span className="flex items-center gap-1.5 min-w-0">
                                          <span
                                            className="text-[11.5px] font-semibold min-w-0 [overflow-wrap:anywhere]"
                                            style={{ color: isCurrent ? 'var(--gv-main)' : '#4A4238', fontFamily: "var(--font-brand), sans-serif" }}
                                          >
                                            {p.label || 'Phase'}
                                          </span>
                                          {isCurrent && (
                                            <span
                                              className="flex-shrink-0 text-[10.5px] font-bold"
                                              style={{ color: 'var(--gv-main)', fontFamily: "var(--font-brand), sans-serif" }}
                                            >
                                              Current
                                            </span>
                                          )}
                                        </span>
                                        <span className="flex items-center gap-2 flex-shrink-0">
                                          {p.start_date && p.end_date && (
                                            <span className="text-[10.5px]" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                                              {fmtPhaseDate(p.start_date)} – {fmtPhaseDate(p.end_date)}
                                            </span>
                                          )}
                                          <span
                                            className="text-[11.5px] font-bold"
                                            style={{ color: isCurrent ? 'var(--gv-main)' : 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}
                                          >
                                            {p.amount > 0 ? formatFeeCompact(p.amount, currency) : 'Free'}
                                          </span>
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {regFee && (
                          <div style={{ borderTop: enabledRoles.length ? '1px solid color-mix(in srgb, var(--gv-border) 40%, transparent)' : 'none' }}>
                            <div className="flex items-center justify-between gap-3 py-2">
                              <span className="text-[13px] font-medium min-w-0 [overflow-wrap:anywhere]" style={{ color: '#4A4238', fontFamily: "var(--font-brand), sans-serif" }}>
                                {regFee.label}
                              </span>
                              <span className="text-[13px] font-bold flex-shrink-0" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                                {formatFeeCompact(regFee.amount_cents / 100, regFee.currency)}
                              </span>
                            </div>
                            <p className="text-[11px] -mt-1 pb-1.5" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                              {regFee.applies_to === 'per_delegate' ? 'Per delegate' : regFee.independents_pay ? 'Per delegation or independent delegate' : 'Per delegation'}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                    </>)}
                  </div>
                </SectionCard>
                </>)}

              </div>
            </div>
          </div>

              {/* The rest of Overview, full width below the two columns. Fades
                  rather than slides — see .conf-tab-fade in globals.css. */}
              {pane === 'overview' && (
              <div className={hasSwitchedTab ? 'conf-tab-fade' : undefined}>

              {/* Committees, sortable horizontal slider */}
              {(() => {
                // Organiser has turned the whole section off: an empty-state
                // card announcing committees would be worse than nothing.
                // Data fetches feeding this (committeeSlots, committeeOccupied,
                // get_committee_occupancy) keep running regardless, this is a
                // display switch, not a privacy boundary.
                if (!showCommitteesSection) return null;

                const committeeStats = (c: Committee) => {
                  const slots = committeeSlots[c.id] ?? [];
                  const occ = committeeOccupied[c.id] ?? {};
                  const isCrisis = c.committee_type === 'crisis';
                  const countryCapacity = slots.length || c.total_slots || 0;
                  const countriesTaken = Object.values(occ).filter(n => n > 0).length;
                  const seatsTaken = Object.values(occ).reduce((sum, n) => sum + n, 0);
                  // Crisis committees are always 1 seat per role regardless of what a
                  // slot's delegation_size happens to hold.
                  const seatCapacity = slots.length > 0
                    ? slots.reduce((sum, s) => sum + (isCrisis ? 1 : (s.delegation_size || 1)), 0)
                    : countryCapacity;
                  // Seats and countries coincide when nothing is a double, so this pct
                  // is already correct for single-seat committees too.
                  const pct = seatCapacity > 0 ? Math.min(100, Math.round((seatsTaken / seatCapacity) * 100)) : 0;
                  return { slots, countryCapacity, countriesTaken, seatCapacity, seatsTaken, pct, hasDoubles: seatCapacity !== countryCapacity };
                };
                // Fill is shown to visitors only once EVERY committee of this
                // conference holds at least one allocation (owner, 19 Sep 2026):
                // a page where most committees read 0% advertises an empty
                // conference. Until then no committee shows a count, a bar,
                // TAKEN/OPEN chips or the availability sort. The organiser's
                // own view (not preview) is unaffected. Counts come from
                // get_committee_occupancy, which is empty until it loads, so
                // nothing flashes 0% first. The apply flow keeps its own
                // availability (get_taken_allocations) regardless.
                const everyCommitteeAllocated = committees.length > 0
                  && committees.every(c => Object.values(committeeOccupied[c.id] ?? {}).some(n => n > 0));
                const showFill = showCounts && (!asVisitor || everyCommitteeAllocated);
                const showSeatChips = showTakenCountries && (!asVisitor || everyCommitteeAllocated);
                const DIFF_ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };
                let sortedCommittees = [...committees];
                if (sortKey === 'type') {
                  // Filter, not sort: first click shows GA-style committees only,
                  // second click shows crisis only, third click resets.
                  const wantCrisis = sortDir === 'desc';
                  sortedCommittees = sortedCommittees.filter(c => (c.committee_type === 'crisis') === wantCrisis);
                } else if (sortKey) {
                  sortedCommittees.sort((a, b) => {
                    let va = 0, vb = 0;
                    if (sortKey === 'difficulty') {
                      va = DIFF_ORDER[(a.difficulty ?? '').toLowerCase()] ?? 99;
                      vb = DIFF_ORDER[(b.difficulty ?? '').toLowerCase()] ?? 99;
                    } else {
                      // Availability = open seats (seatCapacity minus seatsTaken).
                      const sa = committeeStats(a);
                      const sb = committeeStats(b);
                      va = sa.seatCapacity - sa.seatsTaken;
                      vb = sb.seatCapacity - sb.seatsTaken;
                    }
                    return sortDir === 'asc' ? va - vb : vb - va;
                  });
                }
                const cycleSort = (key: 'difficulty' | 'availability' | 'type') => {
                  if (sortKey !== key) { setSortKey(key); setSortDir('asc'); }
                  else if (sortDir === 'asc') { setSortDir('desc'); }
                  else { setSortKey(''); setSortDir('asc'); }
                };
                const ROMAN = ['I', 'II', 'III'];
                const rosterCommittee = expandedRoster ? committees.find(x => x.id === expandedRoster) : null;

                return (
                  <div
                    className="mb-6"
                    style={{
                      // Full-bleed: break out of the centered 1200px column so the
                      // committee slider spans the entire viewport width and many
                      // more committees are visible at once.
                      width: '100vw',
                      marginLeft: 'calc(50% - 50vw)',
                      marginRight: 'calc(50% - 50vw)',
                      paddingLeft: 'clamp(20px, 4vw, 56px)',
                      paddingRight: 'clamp(20px, 4vw, 56px)',
                      boxSizing: 'border-box',
                    }}
                  >
                    {/* Sort bar */}
                    {committees.length > 1 && (
                      <div
                        className="inline-flex flex-wrap items-center gap-1.5 rounded-full px-2 py-1.5 mb-4"
                        style={{
                          backgroundColor: 'rgba(250,248,243,0.72)',
                          backdropFilter: 'blur(16px) saturate(1.4)',
                          WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
                          border: '1px solid color-mix(in srgb, var(--gv-border) 85%, transparent)',
                          boxShadow: '0 6px 20px color-mix(in srgb, var(--gv-main) 7%, transparent)',
                        }}
                      >
                        <SortButton
                          label="Difficulty"
                          dir={sortKey === 'difficulty' ? sortDir : null}
                          onClick={() => cycleSort('difficulty')}
                        />
                        {showFill && (
                          <SortButton
                            label="Availability"
                            dir={sortKey === 'availability' ? sortDir : null}
                            onClick={() => cycleSort('availability')}
                          />
                        )}
                        <TypeFilterButton
                          mode={sortKey === 'type' ? (sortDir === 'asc' ? 'ga' : 'crisis') : null}
                          onClick={() => cycleSort('type')}
                        />
                      </div>
                    )}

                    {committees.length === 0 && !isOrganizerViewer ? (
                      <SectionCard>
                        <p className="text-sm" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                          Committees will be announced soon.
                        </p>
                      </SectionCard>
                    ) : sortedCommittees.length === 0 && !isOrganizerViewer ? (
                      <SectionCard>
                        <p className="text-sm" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                          No {sortDir === 'desc' ? 'crisis' : 'General Assembly'} committees at this conference.
                        </p>
                      </SectionCard>
                    ) : (
                      <div className="relative">
                        {/* Slider arrows */}
                        {sortedCommittees.length > 2 && (
                          <>
                            <button
                              aria-label="Scroll committees left"
                              onClick={() => carouselRef.current?.scrollBy({ left: -324, behavior: 'smooth' })}
                              className="hidden md:flex items-center justify-center absolute z-20 focus:outline-none"
                              style={{
                                left: '-16px', top: '50%', transform: 'translateY(-50%)',
                                width: '38px', height: '38px', borderRadius: '9999px',
                                backgroundColor: 'rgba(250,248,243,0.88)',
                                backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
                                border: '1px solid color-mix(in srgb, var(--gv-border) 95%, transparent)',
                                boxShadow: '0 6px 18px color-mix(in srgb, var(--gv-main) 16%, transparent)',
                                color: 'var(--gv-main)', cursor: 'pointer',
                              }}
                            >
                              <ChevronLeft size={18} />
                            </button>
                            <button
                              aria-label="Scroll committees right"
                              onClick={() => carouselRef.current?.scrollBy({ left: 324, behavior: 'smooth' })}
                              className="hidden md:flex items-center justify-center absolute z-20 focus:outline-none"
                              style={{
                                right: '-16px', top: '50%', transform: 'translateY(-50%)',
                                width: '38px', height: '38px', borderRadius: '9999px',
                                backgroundColor: 'rgba(250,248,243,0.88)',
                                backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
                                border: '1px solid color-mix(in srgb, var(--gv-border) 95%, transparent)',
                                boxShadow: '0 6px 18px color-mix(in srgb, var(--gv-main) 16%, transparent)',
                                color: 'var(--gv-main)', cursor: 'pointer',
                              }}
                            >
                              <ChevronRight size={18} />
                            </button>
                          </>
                        )}

                        {/* Card slider */}
                        <div
                          ref={carouselRef}
                          className="flex gap-4 overflow-x-auto"
                          style={{
                            // `safe center` centres the set when it fits, and falls back to
                            // start-alignment (no clipping, scroll still reaches the first card)
                            // when it overflows — the effect then scrolls to the middle.
                            justifyContent: 'safe center',
                            scrollSnapType: 'x proximity',
                            overscrollBehaviorX: 'contain',
                            scrollbarWidth: 'none',
                            msOverflowStyle: 'none',
                            padding: '4px 4px 12px 4px',
                            margin: '-4px -4px 0 -4px',
                          }}
                        >
                          {sortedCommittees.map(c => {
                            const isCrisis = c.committee_type === 'crisis';
                            // The disc shows a REAL short label only: the
                            // committee's own abbreviation, or a name that is
                            // itself short ("UNSC"). Never a word cut short
                            // ("CHINES" from "Chinese Famine"): with neither,
                            // the disc draws an icon and the full name below
                            // carries the identity.
                            const abbrClean = (c.abbreviation ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
                            const nameClean = c.name.trim();
                            // Every committee shows an emblem (owner, 19 Oct 2026): its own logo,
                            // else the preset that matches its name, else the UN emblem.
                            const emblemSrc = c.logo_url || matchPresetEmblem(c.name, c.abbreviation) || '/logos/un.svg';
                            const monogram = abbrClean && abbrClean.length <= 7
                              ? abbrClean
                              : /^[A-Za-z0-9]{2,6}$/.test(nameClean) ? nameClean.toUpperCase() : '';
                            const chairs = c.display_chairs ?? [];
                            const { countryCapacity, countriesTaken, seatCapacity, seatsTaken, pct, hasDoubles } = committeeStats(c);

                            return (
                              <article
                                key={c.id}
                                className="relative flex-shrink-0 flex flex-col rounded-[24px]"
                                style={{
                                  width: '298px',
                                  scrollSnapAlign: 'start',
                                  backgroundColor: 'rgba(250,248,243,0.82)',
                                  backdropFilter: 'blur(12px)',
                                  WebkitBackdropFilter: 'blur(12px)',
                                  border: '1px solid color-mix(in srgb, var(--gv-border) 95%, transparent)',
                                  boxShadow: committeeCardShadow(c.difficulty),
                                }}
                              >
                                {/* The pencil sits top-LEFT: top-right is the
                                    level marker's corner, below. */}
                                {isOrganizerViewer && (
                                  <OrganizerPencil
                                    variant="corner"
                                    ariaLabel={`Edit ${c.abbreviation ?? c.name}`}
                                    onClick={() => openCommitteeEditor(c.id)}
                                    style={{ position: 'absolute', top: 12, left: 12, zIndex: 10 }}
                                  />
                                )}
                                {/* WORKING LANGUAGE, TOP-LEFT (owner, 23 Sep 2026).
                                    Only when a language is set; the two-letter tag
                                    keeps it inside the 77px beside the emblem, the
                                    full name is its tooltip. Below the organiser's
                                    pencil when that is shown. The acronym used to
                                    stack here too; it now sits small above the
                                    name, under the emblem. */}
                                {c.working_language && (
                                  <span
                                    className="absolute inline-flex items-center gap-1"
                                    title={`Working language: ${c.working_language}`}
                                    aria-label={`Working language: ${c.working_language}`}
                                    style={{ top: isOrganizerViewer ? 50 : 16, left: 16, fontFamily: "var(--font-brand), sans-serif", fontSize: 11, fontWeight: 700, color: '#6B5F52', letterSpacing: '0.06em' }}
                                  >
                                    {committeeLanguageFlag(c.working_language)
                                      ? <CircleFlag code={committeeLanguageFlag(c.working_language)!} size={14} decorative />
                                      : <Languages size={12} strokeWidth={2.2} aria-hidden style={{ color: 'var(--gv-accent)' }} />}
                                    {committeeLanguageCode(c.working_language)}
                                  </span>
                                )}
                                {/* LEVEL MARKER, TOP-RIGHT: the same DifficultyTile
                                    the organiser committees page stamps on its
                                    cards. Absolutely positioned, unlike there,
                                    because this card has the room: it is 298px
                                    wide with a 104px centred emblem, which leaves
                                    77px either side of the emblem, and the widest
                                    tile ("Intermediate") needs about 75. At
                                    right 16 it clears the emblem by a few pixels
                                    and adds no height to the card. */}
                                {c.difficulty && (
                                  <div className="absolute" style={{ top: 16, right: 16 }}>
                                    <span className="sr-only">Difficulty: </span>
                                    <DifficultyTile level={c.difficulty} size="xs" />
                                  </div>
                                )}
                                <div className="flex flex-col items-center px-5 pt-7 flex-1">
                                  {/* Emblem, free-floating */}
                                  {emblemSrc ? (
                                    <img
                                      src={emblemSrc}
                                      alt={c.abbreviation ?? c.name}
                                      style={{
                                        width: '104px', height: '104px', objectFit: 'contain', flexShrink: 0,
                                        filter: 'drop-shadow(0 10px 18px color-mix(in srgb, var(--gv-main) 28%, transparent))',
                                      }}
                                    />
                                  ) : (
                                    <div
                                      className="relative flex items-center justify-center overflow-hidden flex-shrink-0"
                                      style={{
                                        width: '96px', height: '96px', borderRadius: '9999px',
                                        background: isCrisis
                                          ? 'linear-gradient(135deg, #3C1414 0%, #6E1E1E 100%)'
                                          : 'linear-gradient(135deg, #16301F 0%, var(--gv-main-mid) 100%)',
                                        boxShadow: '0 10px 24px color-mix(in srgb, var(--gv-main) 26%, transparent)',
                                      }}
                                    >
                                      <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: GRAIN, backgroundSize: '300px', mixBlendMode: 'overlay', opacity: 0.12 }} />
                                      {monogram ? (
                                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: monogram.length > 4 ? '13px' : '16px', fontWeight: 700, color: 'var(--gv-on-main)', letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums' }}>
                                          {monogram}
                                        </span>
                                      ) : (
                                        <Landmark size={34} strokeWidth={1.6} aria-hidden style={{ color: 'var(--gv-on-main)', position: 'relative' }} />
                                      )}
                                    </div>
                                  )}

                                  {/* Acronym, small, directly above the name (owner,
                                      23 Sep 2026: out of the top-left corner). Not
                                      repeated when it is the name itself. */}
                                  {(() => {
                                    const acr = c.abbreviation?.trim();
                                    // Not when the disc above already shows the
                                    // same letters (no logo): "FAO" twice in a
                                    // row read as "FAO / FAO".
                                    const showAcr = !!acr
                                      && acr.toUpperCase() !== c.name.trim().toUpperCase()
                                      && (!!emblemSrc || acr.replace(/[^A-Za-z0-9]/g, '').toUpperCase() !== monogram);
                                    return (
                                      <>
                                        {showAcr && (
                                          <p
                                            className="max-w-full text-center [overflow-wrap:anywhere]"
                                            style={{ margin: '16px 0 0 0', fontFamily: "var(--font-brand), sans-serif", fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', color: 'var(--gv-accent)' }}
                                          >
                                            {acr!.toUpperCase()}
                                          </p>
                                        )}
                                        {/* Name */}
                                        <h3
                                          className="text-center font-bold text-[15.5px] leading-snug"
                                          style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: showAcr ? '3px 0 0 0' : '18px 0 0 0', minHeight: '2.6em' }}
                                        >
                                          {c.name}
                                        </h3>
                                      </>
                                    );
                                  })()}

                                  {/* Meta row. Difficulty is no longer here: it is
                                      the level marker in the card's top-right
                                      corner (DifficultyTile, below the pencil
                                      block), so this row leads with the seats. */}
                                  <div className="flex items-center gap-2 mt-1.5">
                                    <span className="text-[12px] font-semibold" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif" }}>
                                      {!isCrisis && c.delegation_size >= 2 ? `${countryCapacity} ${countryCapacity === 1 ? 'country' : 'countries'} · ${c.delegation_size} delegates each` : `${countryCapacity} ${isCrisis ? (countryCapacity === 1 ? 'role' : 'roles') : (countryCapacity === 1 ? 'place' : 'places')}`}
                                    </span>
                                    {isCrisis && (
                                      <>
                                        <span aria-hidden style={{ color: 'color-mix(in srgb, var(--gv-accent) 55%, transparent)', fontSize: '7px' }}>◆</span>
                                        <span className="text-[10px] font-bold" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em' }}>
                                          CRISIS
                                        </span>
                                      </>
                                    )}
                                  </div>

                                  {/* Topics, roman numerals */}
                                  {c.topics && c.topics.length > 0 && (
                                    <div className="w-full mt-5 pt-4" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-border) 55%, transparent)' }}>
                                      {c.topics.map((topic, ti) => (
                                        <div key={topic} className="flex items-start gap-2.5 py-1">
                                          <span
                                            className="flex-shrink-0 text-right"
                                            style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '11px', color: 'var(--gv-accent)', width: '18px', lineHeight: '19px' }}
                                          >
                                            {ROMAN[ti] ?? String(ti + 1)}.
                                          </span>
                                          <span className="text-[12.5px] font-medium" style={{ color: '#2E2820', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.55, overflowWrap: 'anywhere', minWidth: 0 }}>
                                            {/* First 120 characters, cut at a word. One Show more per committee, below. */}
                                            <CardTopic text={topic} />
                                          </span>
                                        </div>
                                      ))}
                                      {committeeHasMore(c.topics) && (
                                        <button
                                          type="button"
                                          onClick={() => setCommitteeInfoId(c.id)}
                                          aria-haspopup="dialog"
                                          className="mt-1.5 ml-[28px] rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-[color:var(--gv-main)]"
                                          style={{
                                            fontFamily: "var(--font-brand), sans-serif", fontSize: '11.5px', fontWeight: 700,
                                            color: 'var(--gv-main)', background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                                            textDecoration: 'underline', textDecorationColor: 'color-mix(in srgb, var(--gv-main) 35%, transparent)', textUnderlineOffset: 3,
                                          }}
                                        >
                                          Show more
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {/* Dais, pinned to the card bottom. Only chairs
                                      who accepted; nothing for an open invite. */}
                                  <div className="w-full mt-auto">
                                  {chairs.length > 0 && (
                                  <div className="w-full mt-4 pt-4" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-border) 55%, transparent)' }}>
                                    <CommitteeDais chairs={chairs} chairIds={c.chair_user_ids} />
                                  </div>
                                  )}

                                  {/* Capacity. Counts hidden: the card simply
                                      ends after the chairs row above, no gap
                                      left where this was. */}
                                  {showFill && (
                                  <div className="w-full mt-4">
                                    <div className="flex items-center justify-between mb-1.5">
                                      <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '9.5px', letterSpacing: '0.08em', color: '#6B5F52' }}>
                                        {hasDoubles
                                          ? `${countriesTaken}/${countryCapacity} · ${seatsTaken}/${seatCapacity} places`
                                          : `${countriesTaken}/${countryCapacity} FILLED`}
                                      </span>
                                      <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '9.5px', color: 'var(--gv-muted)' }}>
                                        {pct}%
                                      </span>
                                    </div>
                                    <div className="rounded-full overflow-hidden" style={{ height: '6px', backgroundColor: 'color-mix(in srgb, var(--gv-border) 65%, transparent)' }}>
                                      <div
                                        style={{
                                          width: `${pct}%`, height: '100%', borderRadius: '9999px',
                                          background: 'linear-gradient(to right, var(--gv-main-mid), var(--gv-main-light))',
                                          transition: 'width 500ms cubic-bezier(0.22,1,0.36,1)',
                                        }}
                                      />
                                    </div>
                                  </div>
                                  )}
                                  </div>
                                </div>

                                {/* View members */}
                                <div className="px-5 pb-5 pt-4">
                                  <button
                                    onClick={() => setExpandedRoster(c.id)}
                                    className="w-full rounded-xl py-2.5 text-[11px] font-bold transition-colors focus:outline-none gv-lift min-h-11 sm:min-h-0"
                                    style={{
                                      backgroundColor: 'transparent',
                                      color: 'var(--gv-main)',
                                      border: '1.5px solid color-mix(in srgb, var(--gv-main) 35%, transparent)',
                                      fontFamily: "var(--font-brand), sans-serif",
                                      cursor: 'pointer',
                                    }}
                                    onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'var(--gv-main)'; el.style.color = 'var(--gv-on-main)'; }}
                                    onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'transparent'; el.style.color = 'var(--gv-main)'; }}
                                  >
                                    View {isCrisis ? 'roles' : 'members'}
                                  </button>
                                </div>
                              </article>
                            );
                          })}

                          {/* Organizer: add a committee straight from the public page */}
                          {isOrganizerViewer && (
                            <button
                              type="button"
                              onClick={() => setCommitteeEditor({ committee: null })}
                              className="flex-shrink-0 flex flex-col items-center justify-center gap-3 rounded-[24px] focus:outline-none"
                              style={{
                                width: '298px',
                                minHeight: '320px',
                                scrollSnapAlign: 'start',
                                border: '1.5px dashed color-mix(in srgb, var(--gv-main) 40%, transparent)',
                                backgroundColor: 'color-mix(in srgb, var(--gv-main) 3%, transparent)',
                                color: 'var(--gv-main)',
                                cursor: 'pointer',
                                transition: `background-color 250ms ${EASE}, border-color 250ms ${EASE}`,
                              }}
                              onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 7%, transparent)'; el.style.borderColor = 'color-mix(in srgb, var(--gv-main) 60%, transparent)'; }}
                              onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 3%, transparent)'; el.style.borderColor = 'color-mix(in srgb, var(--gv-main) 40%, transparent)'; }}
                            >
                              <span
                                className="flex items-center justify-center"
                                style={{
                                  width: '52px', height: '52px', borderRadius: '9999px',
                                  border: '1.5px dashed color-mix(in srgb, var(--gv-main) 40%, transparent)',
                                  backgroundColor: 'color-mix(in srgb, var(--gv-main) 4%, transparent)',
                                }}
                              >
                                <Plus size={20} strokeWidth={2.2} />
                              </span>
                              <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '12px' }}>
                                Add committee
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Show more: the committee's full information */}
                    {(() => {
                      const c = committeeInfoId ? committees.find(x => x.id === committeeInfoId) : null;
                      if (!c) return null;
                      const isCrisis = c.committee_type === 'crisis';
                      const { countryCapacity } = committeeStats(c);
                      const seatsLine = !isCrisis && c.delegation_size >= 2
                        ? `${countryCapacity} ${countryCapacity === 1 ? 'country' : 'countries'} · ${c.delegation_size} delegates each`
                        : `${countryCapacity} ${isCrisis ? (countryCapacity === 1 ? 'role' : 'roles') : (countryCapacity === 1 ? 'place' : 'places')}`;
                      return <CommitteeInfoDialog committee={c} seatsLine={seatsLine} onClose={() => setCommitteeInfoId(null)} />;
                    })()}

                    {/* Roster modal, list format */}
                    {rosterCommittee && (() => {
                      const c = rosterCommittee;
                      const isCrisis = c.committee_type === 'crisis';
                      const { slots, countryCapacity, countriesTaken, seatCapacity, seatsTaken, pct, hasDoubles } = committeeStats(c);
                      const occ = committeeOccupied[c.id] ?? {};
                      // Parliamentary committees list their seats by group under a
                      // small header; ungrouped seats last. Everything else is flat.
                      const groups: SlotGroup[] = c.committee_type === 'custom' ? parseGroups(c.groups) : [];
                      const orderedSlots: { slot: CommitteeSlot; header: { name: string; color: string | null } | null }[] = [];
                      if (groups.length > 0) {
                        for (const g of groups) {
                          slots.filter(s => s.group_id === g.id).forEach((slot, gi) => orderedSlots.push({ slot, header: gi === 0 ? { name: g.name, color: g.color } : null }));
                        }
                        slots.filter(s => !s.group_id || !groups.some(g => g.id === s.group_id)).forEach((slot, gi) => orderedSlots.push({ slot, header: gi === 0 ? { name: 'Ungrouped', color: null } : null }));
                      } else {
                        for (const slot of slots) orderedSlots.push({ slot, header: null });
                      }
                      return (
                        <Portal>
                        <div
                          className="fixed inset-0 z-[100] flex items-center justify-center px-6"
                          style={{ backgroundColor: 'color-mix(in srgb, var(--gv-on-bg) 45%, transparent)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)' }}
                          onClick={() => setExpandedRoster(null)}
                        >
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md rounded-[24px] overflow-hidden"
                            style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', boxShadow: '0 28px 72px rgba(16,28,21,0.35)' }}
                          >
                            <div className="px-6 pt-6 pb-4">
                              <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0">
                                  <p className="font-bold text-[16px] leading-snug" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>
                                    {c.name}
                                  </p>
                                  {showFill && (
                                  <p className="mt-1" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '10px', letterSpacing: '0.1em', color: 'var(--gv-muted)', margin: '4px 0 0 0' }}>
                                    {hasDoubles
                                      ? `${seatsTaken}/${seatCapacity} PLACES FILLED`
                                      : `${countriesTaken}/${countryCapacity} ${isCrisis ? 'ROLES' : 'PLACES'} FILLED`}
                                  </p>
                                  )}
                                </div>
                                <button
                                  onClick={() => setExpandedRoster(null)}
                                  aria-label="Close"
                                  className="flex items-center justify-center flex-shrink-0 rounded-full focus:outline-none transition-colors"
                                  style={{ width: '32px', height: '32px', border: '1px solid var(--gv-border)', color: 'var(--gv-muted)', backgroundColor: 'transparent', cursor: 'pointer' }}
                                  onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-on-surface)'; el.style.borderColor = 'var(--gv-muted)'; }}
                                  onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = 'var(--gv-muted)'; el.style.borderColor = 'var(--gv-border)'; }}
                                >
                                  <X size={15} />
                                </button>
                              </div>
                              {showFill && (
                              <div className="mt-3 rounded-full overflow-hidden" style={{ height: '6px', backgroundColor: 'color-mix(in srgb, var(--gv-border) 65%, transparent)' }}>
                                <div style={{ width: `${pct}%`, height: '100%', borderRadius: '9999px', background: 'linear-gradient(to right, var(--gv-main-mid), var(--gv-main-light))' }} />
                              </div>
                              )}
                            </div>
                            <div className="px-3 pb-4 overflow-y-auto" style={{ maxHeight: '54dvh' }}>
                              {slots.length === 0 ? (
                                <p className="text-sm px-3 py-4" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                                  The {isCrisis ? 'character' : 'country'} roster will be announced soon.
                                </p>
                              ) : (
                                orderedSlots.map(({ slot: s, header }, i) => {
                                  // Crisis roles are always 1 per slot regardless of what
                                  // delegation_size holds, same rule as committeeStats.
                                  const seatSize = isCrisis ? 1 : (s.delegation_size || 1);
                                  // Bad data could have seats_taken exceed delegation_size;
                                  // never render more TAKEN chips than the slot actually has.
                                  const seatsTakenHere = Math.min(occ[s.country_code] ?? 0, seatSize);
                                  const openHere = seatSize - seatsTakenHere;
                                  const co = getCountryByName(s.country_name);
                                  const flag = co ? getFlagUrl(co.code) : null;
                                  const art = effectiveSlotArt(s, groups);
                                  const logo = art.kind === 'logo' ? art : null;
                                  return (
                                    <Fragment key={s.country_code}>
                                    {header && (
                                      <div className="flex items-center gap-1.5 px-3 pt-3 pb-1">
                                        <span aria-hidden style={{ width: 7, height: 7, borderRadius: '9999px', backgroundColor: header.color ?? '#9A8A78', flexShrink: 0 }} />
                                        <span style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontSize: '10px', letterSpacing: '0.1em', color: '#9A8A78', textTransform: 'uppercase' }}>{header.name}</span>
                                      </div>
                                    )}
                                    <div
                                      className="flex items-center gap-3 px-3 py-2.5"
                                      style={{ borderTop: i === 0 || header ? 'none' : '1px solid color-mix(in srgb, var(--gv-border) 45%, transparent)' }}
                                    >
                                      {logo ? (
                                        <span
                                          className="flex items-center justify-center flex-shrink-0"
                                          style={{ width: '22px', height: '22px', borderRadius: '5px', backgroundColor: 'rgba(250,248,243,0.85)', overflow: 'hidden', boxShadow: '0 1px 3px color-mix(in srgb, var(--gv-main) 18%, transparent)' }}
                                          title={logo.label}
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img src={logo.url} alt={logo.label} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                                        </span>
                                      ) : flag ? (
                                        <img
                                          src={flag}
                                          alt=""
                                          style={{ width: '22px', height: '15px', borderRadius: '3px', objectFit: 'cover', flexShrink: 0, boxShadow: '0 1px 3px color-mix(in srgb, var(--gv-main) 25%, transparent)' }}
                                        />
                                      ) : (
                                        <span
                                          className="flex items-center justify-center flex-shrink-0"
                                          style={{ width: '22px', height: '22px', borderRadius: '9999px', backgroundColor: 'color-mix(in srgb, var(--gv-main) 8%, transparent)', fontFamily: "var(--font-brand), sans-serif", fontSize: '8px', fontWeight: 700, letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums', color: 'var(--gv-main)' }}
                                        >
                                          {s.country_code.slice(0, 2)}
                                        </span>
                                      )}
                                      <span
                                        className="flex-1 min-w-0 text-[13px] font-medium [overflow-wrap:anywhere]"
                                        style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}
                                      >
                                        {s.country_name}
                                      </span>
                                      {showSeatChips && (
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        {Array.from({ length: seatsTakenHere }, (_, ti) => (
                                          <span
                                            key={`taken-${ti}`}
                                            className="flex items-center gap-1 text-[11px] font-bold"
                                            style={{ color: 'var(--gv-main)', fontFamily: "var(--font-brand), sans-serif" }}
                                          >
                                            <Check size={12} strokeWidth={2.6} />
                                            Taken
                                          </span>
                                        ))}
                                        {Array.from({ length: openHere }, (_, oi) => (
                                          <span
                                            key={`open-${oi}`}
                                            className="flex items-center gap-1 text-[11px] font-semibold"
                                            style={{ color: 'var(--gv-main-mid)', fontFamily: "var(--font-brand), sans-serif" }}
                                          >
                                            <Circle size={11} strokeWidth={2.2} />
                                            Open
                                          </span>
                                        ))}
                                      </div>
                                      )}
                                    </div>
                                    </Fragment>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>
                        </Portal>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Join the Team: this conference's live Job Board listings; renders nothing when there are none. */}
              {!isListing && !isOver && <JoinTheTeam conferenceId={conference.id} />}

              {overviewFooter}

              {/* A listing says where its facts came from and how to fix them (owner, 19 Oct 2026). */}
              {isListing && <ListingSourceNote meta={listingInfo} fullName={conference.full_name} slug={conference.slug} />}

              </div>
              )}
        </div>

        {/* ── Organizer edit modals ──────────────────────────────────── */}
        {isOrganizerViewer && editModal === 'banner' && (
          <ModalOverlay onClose={() => { if (!assetUploading && !editSaving) setEditModal(null); }}>
            <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', width: 'min(520px, 92vw)', maxHeight: MODAL_PANEL_MAX_HEIGHT, overflowY: 'auto' }}>
              <div className="flex items-center justify-between mb-4">
                <p className="text-base font-bold" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>Conference Banner</p>
                <button onClick={() => { if (!assetUploading && !editSaving) setEditModal(null); }} className="focus:outline-none" style={{ color: 'var(--gv-muted)', background: 'none', border: 'none', cursor: 'pointer' }} aria-label="Close"><X size={18} /></button>
              </div>
              <div
                onClick={() => { if (!assetUploading && !editSaving) document.getElementById('public-banner-upload')?.click(); }}
                className="rounded-2xl"
                style={{
                  border: '1.5px dashed rgba(154,138,120,0.6)', padding: '26px 12px', textAlign: 'center',
                  cursor: assetUploading || editSaving ? 'wait' : 'pointer', backgroundColor: 'rgba(237,231,216,0.25)',
                  transition: `border-color 200ms ${EASE}, background-color 200ms ${EASE}`,
                }}
                onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--gv-main)'; el.style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 4%, transparent)'; }}
                onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'rgba(154,138,120,0.6)'; el.style.backgroundColor = 'rgba(237,231,216,0.25)'; }}
              >
                {assetUploading ? (
                  <div className="flex justify-center py-2">
                    <Loader size={48} />
                  </div>
                ) : (
                  <>
                    <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", marginBottom: 4 }}>Click to upload a banner</p>
                    <p style={{ fontSize: 11, color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>Recommended 1200x630px · max 5MB</p>
                  </>
                )}
              </div>
              <input
                id="public-banner-upload"
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleAssetSelect('banners', f); e.target.value = ''; }}
              />
              <p style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: 12, fontWeight: 600, color: '#7A6E5E', margin: '16px 0 8px 0' }}>
                Or pick a preset
              </p>
              <div className="flex flex-wrap gap-2">
                {BANNER_PRESETS.map(p => {
                  const selected = conference.banner_url === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleBannerPreset(p)}
                      disabled={assetUploading || editSaving}
                      aria-label={'Use preset banner ' + p}
                      style={{
                        width: 84, height: 48, padding: 0, borderRadius: 10, overflow: 'hidden',
                        cursor: assetUploading || editSaving ? 'wait' : 'pointer',
                        border: selected ? '2px solid var(--gv-accent)' : '1.5px solid var(--gv-border)',
                        boxShadow: selected ? '0 0 0 3px color-mix(in srgb, var(--gv-accent-light) 55%, transparent)' : 'none',
                        opacity: (assetUploading || editSaving) && !selected ? 0.6 : 1,
                        transition: 'border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
                        backgroundColor: 'var(--gv-bg)',
                      }}
                      onMouseEnter={(e) => { if (!selected) (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; }}
                    >
                      <img src={p} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    </button>
                  );
                })}
              </div>
              {editError && <p className="text-xs mt-3" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", margin: '12px 0 0 0' }}>{editError}</p>}
            </div>
          </ModalOverlay>
        )}

        {isOrganizerViewer && editModal === 'logo' && (
          <ModalOverlay onClose={() => { if (!assetUploading && !editSaving) setEditModal(null); }}>
            <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', width: 'min(420px, 92vw)' }}>
              <div className="flex items-center justify-between mb-4">
                <p className="text-base font-bold" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>Conference Logo</p>
                <button onClick={() => { if (!assetUploading && !editSaving) setEditModal(null); }} className="focus:outline-none" style={{ color: 'var(--gv-muted)', background: 'none', border: 'none', cursor: 'pointer' }} aria-label="Close"><X size={18} /></button>
              </div>
              <div className="flex items-center gap-4">
                <div
                  onClick={() => { if (!assetUploading && !editSaving) document.getElementById('public-logo-upload')?.click(); }}
                  className="flex items-center justify-center flex-shrink-0"
                  style={{
                    width: 96, height: 96, borderRadius: 20,
                    border: '1.5px dashed var(--gv-border)', backgroundColor: '#FFFFFF',
                    overflow: 'hidden', cursor: assetUploading || editSaving ? 'wait' : 'pointer',
                    transition: `border-color 200ms ${EASE}`,
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-main)'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-border)'; }}
                >
                  {assetUploading ? (
                    <Loader size={48} />
                  ) : logoSrc ? (
                    <LogoDisc src={logoSrc} alt={conference.acronym} size={80} fallbackText={discLetters(conference.acronym)} />
                  ) : (
                    <Plus size={20} strokeWidth={2.2} style={{ color: 'var(--gv-muted)' }} />
                  )}
                </div>
                <p className="text-[12px]" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6, margin: 0 }}>
                  Click the box to upload a new logo. Square, transparent PNG works best. Max 5MB.
                </p>
              </div>
              <input
                id="public-logo-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/svg+xml"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  if (f.size > 5 * 1024 * 1024) { setEditError('Image must be under 5MB.'); return; }
                  setEditError('');
                  setLogoCropFile(f);
                }}
              />
              {editError && <p className="text-xs mt-3" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", margin: '12px 0 0 0' }}>{editError}</p>}
            </div>
          </ModalOverlay>
        )}

        {/* Drag-to-fit crop step, flattens the chosen framing into a square
            transparent PNG, then hands off to the existing upload path. */}
        {isOrganizerViewer && logoCropFile && (
          <LogoCropModal
            file={logoCropFile}
            onCancel={() => setLogoCropFile(null)}
            onSave={(blob) => {
              setLogoCropFile(null);
              handleAssetSelect('logos', new File([blob], 'logo.png', { type: blob.type || 'image/png' }));
            }}
          />
        )}

        {isOrganizerViewer && editModal === 'description' && (
          <ModalOverlay onClose={() => { if (!editSaving) setEditModal(null); }}>
            <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', width: 'min(560px, 92vw)' }}>
              <div className="flex items-center justify-between mb-4">
                <p className="text-base font-bold" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>About the Conference</p>
                <button onClick={() => { if (!editSaving) setEditModal(null); }} className="focus:outline-none" style={{ color: 'var(--gv-muted)', background: 'none', border: 'none', cursor: 'pointer' }} aria-label="Close"><X size={18} /></button>
              </div>
              <RichDescriptionEditor
                value={descDraft}
                onChange={setDescDraft}
                aria-label="About the conference"
                minHeight={190}
                placeholder="Tell delegates what your conference is about: history, venue, what makes it special..."
                className="w-full rounded-xl text-sm"
                style={{ border: '1px solid var(--gv-border)', backgroundColor: 'rgba(237,231,216,0.25)', color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}
              />
              {editError && <p className="text-xs mt-2" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", margin: '8px 0 0 0' }}>{editError}</p>}
              <div className="flex gap-3 mt-5">
                <button onClick={() => { if (!editSaving) setEditModal(null); }} className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none gv-lift" style={{ border: '1.5px solid var(--gv-border)', color: 'var(--gv-on-surface)', backgroundColor: 'transparent', fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer' }}>Cancel</button>
                <button onClick={handleSaveDescription} disabled={editSaving} className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none gv-lift" style={{ backgroundColor: editSaving ? 'var(--gv-border)' : 'var(--gv-main)', color: editSaving ? 'var(--gv-muted)' : 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", border: 'none', cursor: editSaving ? 'default' : 'pointer' }}>{editSaving ? 'Saving…' : 'Save'}</button>
              </div>
            </div>
          </ModalOverlay>
        )}

        {isOrganizerViewer && editModal === 'about' && (
          <ModalOverlay onClose={() => { if (!editSaving) setEditModal(null); }}>
            <div className="rounded-2xl p-6" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', width: 'min(480px, 92vw)', maxHeight: MODAL_PANEL_MAX_HEIGHT, overflowY: 'auto' }}>
              <div className="flex items-center justify-between mb-4">
                <p className="text-base font-bold" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>Contact &amp; Social Links</p>
                <button onClick={() => { if (!editSaving) setEditModal(null); }} className="focus:outline-none" style={{ color: 'var(--gv-muted)', background: 'none', border: 'none', cursor: 'pointer' }} aria-label="Close"><X size={18} /></button>
              </div>
              <div className="flex flex-col gap-3.5">
                {([
                  { key: 'contact_email' as const, label: 'Contact Email', placeholder: 'hello@yourmun.org', type: 'email' },
                  { key: 'instagram_url' as const, label: 'Instagram URL', placeholder: 'https://instagram.com/...', type: 'url' },
                  { key: 'facebook_url' as const, label: 'Facebook URL', placeholder: 'https://facebook.com/...', type: 'url' },
                  { key: 'tiktok_url' as const, label: 'TikTok URL', placeholder: 'https://tiktok.com/@...', type: 'url' },
                  { key: 'whatsapp_url' as const, label: 'WhatsApp URL', placeholder: 'https://chat.whatsapp.com/...', type: 'url' },
                  { key: 'website_url' as const, label: 'Website URL', placeholder: 'https://yourmun.org', type: 'url' },
                ]).map(f => (
                  <div key={f.key}>
                    <label style={modalLabelStyle}>{f.label}</label>
                    <input
                      type={f.type}
                      value={aboutDraft[f.key]}
                      onChange={(e) => setAboutDraft(d => ({ ...d, [f.key]: e.target.value }))}
                      placeholder={f.placeholder}
                      style={modalInputStyle}
                      onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--gv-main)'; }}
                      onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--gv-border)'; }}
                    />
                  </div>
                ))}
              </div>
              {editError && <p className="text-xs mt-3" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", margin: '12px 0 0 0' }}>{editError}</p>}
              <div className="flex gap-3 mt-5">
                <button onClick={() => { if (!editSaving) setEditModal(null); }} className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none gv-lift" style={{ border: '1.5px solid var(--gv-border)', color: 'var(--gv-on-surface)', backgroundColor: 'transparent', fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer' }}>Cancel</button>
                <button onClick={handleSaveAbout} disabled={editSaving} className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none gv-lift" style={{ backgroundColor: editSaving ? 'var(--gv-border)' : 'var(--gv-main)', color: editSaving ? 'var(--gv-muted)' : 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", border: 'none', cursor: editSaving ? 'default' : 'pointer' }}>{editSaving ? 'Saving…' : 'Save'}</button>
              </div>
            </div>
          </ModalOverlay>
        )}

        {/* Shared committee editor, create (committee: null) and edit flows */}
        {isOrganizerViewer && committeeEditor && (
          <CommitteeEditorModal
            conference={{ id: conference.id }}
            committee={committeeEditor.committee}
            onSaved={() => { fetchAll({ silent: true }); }}
            onClose={() => setCommitteeEditor(null)}
          />
        )}

        {!inFrame && <SiteFooter />}
      </div>
      <BottomToastHost />
    </div>
  );
}
