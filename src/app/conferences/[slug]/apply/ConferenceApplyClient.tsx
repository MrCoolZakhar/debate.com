'use client';

import { openAuth } from '@/lib/authModal';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import Portal from '@/components/Portal';
import { useAuth } from '@/components/AuthProvider';
import { notifyDraftsChanged } from '@/hooks/useDraftCount';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { supabase as anonSupabase } from '@/lib/supabase';
import { fetchConferenceCreditSponsored, creditSponsoredLine, useGavellingSponsoredNow } from '@/lib/creditSponsored';
import { CreditSponsoredMark } from '@/components/conferences/SpotlightTag';
import { useCredits } from '@/hooks/useCredits';
import { getFlagUrl, getCountryByName } from '@/lib/countries';
import { ageAt } from '@/lib/age';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { formatFee } from '@/lib/utils';
import { LevelInsignia, LEVEL_ACCENT } from '@/app/account/accountUi';
import { experienceProgress, EXPERIENCE_BANDS } from '@/lib/munExperience';
import { openCreditsPopup, openUnlimitedPopup } from '@/lib/purchasePopup';
import { computeCheckout, activePhaseFee, type VoucherInput, type FeePhase } from '@/lib/finance';
import { queueParticipantEventEmail } from '@/lib/emailEvents';
import { reportBlocked } from '@/lib/reportCrash';
import { friendlyError, UserFacingError } from '@/lib/friendlyError';
import { ensureRealName, isNameRefusal, openNameGateOnRefusal } from '@/lib/requireName';
import { roleWindowState, useServerNow, isApplicationWindowRefusal, formatWindowInstant } from '@/lib/applicationWindow';
import { themeCssVars, type ConferenceTheme } from '@/lib/theme';
import {
  type ApplyDraftAnswers, type ApplyDraftRow,
  loadApplyDraft, saveApplyDraft, discardApplyDraft,
  saveApplyDraftOnTeardown, resyncDraftRevision,
  draftHasContent, newDraftClientId, fingerprintDraft,
  draftWorthResumePrompt, consumeApplyCheckoutRoundTrip,
  discardOtherRoleDrafts,
} from '@/lib/applyDraft';
import ResumeDraftDialog from './ResumeDraftDialog';
import {
  type GuestApplyAnswers,
  saveGuestDraft, loadGuestDraft, clearGuestDraft,
} from '@/lib/guestApplyDraft';
import AlreadyAppliedActions from './AlreadyAppliedActions';
import { NEU, NeuInset, NeuCard, OUTFIT, EASE, Emoji3D } from '@/components/neu';
import { WizardShell, TwoTabPick } from '@/components/wizard';
import { CVEntryModal, type CVEntry, type ExperienceEntry } from '@/components/CVEntryModal';
import { CVSummaryRow } from '@/components/CVSummaryRow';
import { LogoDisc } from '@/components/LogoDisc';
import { FlagImg } from '@/components/FlagImg';
import { DatePicker } from '@/components/DatePicker';
import { CountryField } from '@/components/CountryField';
import { GeoGuessNote, useNationalityPrefill } from '@/components/GeoCountryGuess';
import ApplicationQuestionsStage, { ConferencePlate, SectionStrip, MissingSummary, countQuestions } from '@/components/ApplicationQuestionsStage';
import { focusQuestion } from '@/components/ApplicationQuestionCard';
import { buildQuestionPages, leadTitleBlock } from '@/lib/applyQuestionPages';
import Loader from '@/components/Loader';
import ApplyCommitteeCard from './ApplyCommitteeCard';
import { rankSocieties, isSameSocietyName, societyDedupeKey, looksIndependentName, MAX_SOCIETY_NAME_CHARS } from './societyMatch';
import {
  NoDelegationMatch, CreateDelegationButton, CreateDelegationRow, CreateDelegationDialog, RoleSwitchedNotice,
  type DelegationSwitchRole, useHeadDelegateAvailability,
} from './CreateDelegationPrompt';
import { NewDelegationCard, DelegationPlaceholder } from './NewDelegationCard';
import {
  EMPTY_NEW_DELEGATION, hasNewDelegationProblems, newDelegationProblems, normalizeNewDelegation, societyInsertRow,
  type NewDelegationDetails,
} from '@/lib/delegationCreate';
import { validateBasics } from '@/lib/pendingBasics';
import { type CustomAnswers, normalizeBlocks, questionsOf, validateAnswers, answerIsEmpty, displayAnswer } from '@/lib/customQuestions';
import { readFirstTouch, ensureFirstTouch } from '@/lib/trafficSource';
import {
  Gavel, Users, Sprout,
  GraduationCap, Trophy, Crown, Sparkles,
  MapPin, Landmark, Check, X, Plus, ArrowRight, CalendarClock,
  Ticket, Infinity as InfinityIcon, Globe, Lock, ChevronUp, ChevronDown,
  Info, Coins, Pencil, Ban, Cake, CircleAlert, Upload, UserCheck, Minus,
} from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { readDelegationCover, setDelegationCover, setDelegationExpectedSize, type CoverMode } from '../participant/delegation/coverApi';
import CvImportPopup from '@/components/cv/CvImportPopup';
import { draftToInsert, type CvDraft } from '@/lib/cvImport';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { CHARGED_ROLES, HOLDING_STATUSES, heldRoleSwapLine, rolesCombine, roleWithArticle } from '@/lib/roleCombos';
import { specialFeeSentence, ticketNameFor, toSpecialFeeInfo, type SpecialFeeInfo } from '@/lib/specialFeeReason';
import SpecialFeeInfoButton from '@/components/SpecialFeeInfoButton';
import { ListingApplyLine, ListingClaimNote, useListingClaim, useListingForApply, useListingCommitteePrefill } from './ListingApplyLine';

/** Destructive-action red, matching /drafts/[token] exactly. */
const DANGER = '#8B2020';

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

// ── Types ──────────────────────────────────────────────────────────────────

/** Organiser-controlled: what a delegate may express as preferences. */
type PreferenceMode =
  | 'committees_and_countries'
  | 'committees_only'
  | 'countries_only'
  | 'none';

interface Conference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  fee_amount: number;
  fee_currency: string;
  start_date: string;
  min_age: number | null;
  max_age: number | null;
  logo_url: string | null;
  /** Used as the Questions-stage plate image when the conference has one;
   *  falls back to a deterministic /public/onboarding photo. */
  banner_url: string | null;
  credits_sponsored: boolean;
  /** A partner that takes applications on its own site (prompt 124): this page shows no form. */
  external_apply_url: string | null;
  /** The PUBLISHED colour theme. Empty object means "use Gavelling's own
   *  palette" — see src/lib/theme.ts. */
  theme: ConferenceTheme;
  /** The unpublished draft; an organizer previewing sees this instead. */
  theme_draft: ConferenceTheme;
}

interface RoleConfig {
  role: string;
  is_enabled: boolean;
  applications_open_at: string | null;
  applications_close_at: string | null;
  fee_amount: number;
  fee_currency: string;
  auto_accept: boolean;
  pay_at_application: boolean;
  payment_timing: 'after_acceptance' | 'anytime' | 'with_application' | string; // 'after_application' merged into 'anytime', 29 Sep 2026
  custom_questions: unknown[];
  fee_phases: FeePhase[] | null;
  /** Organiser-controlled, per role: what this role may express as
   *  preferences on the apply form. 'none' for any role that can't. */
  preference_mode: PreferenceMode;
  /** Chair/secretariat only (DB CHECK enforces this) — whether this role gets
   *  the dedicated MUN-experience step instead of the generic rank step. */
  collect_mun_experience: boolean;
  /** Remove Taken Allocations (default on): taken allocations are hidden from
   *  the preference picker; off, they show and can be ranked like any other. */
  remove_taken_allocations?: boolean;
}

interface CommitteeOption {
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[];
  difficulty: string;
  total_slots: number;
  logo_url: string | null;
  committee_type: string | null;
}

interface CountrySlot {
  id: string;
  country_code: string;
  country_name: string;
}

interface Society {
  id: string;
  name: string;
  name_normalized: string;
}

interface Preference {
  committeeId: string;
  committeeName: string;
  countryCode: string;
  countryName: string;
}

/** The applicant's own existing application for this role — the "already
 *  applied" gate, and (when editable) the prefill source for edit mode. */
interface ExistingApp {
  id: string;
  status: string;
  is_independent: boolean;
  society_id: string | null;
  experience_level: string | null;
  custom_answers: CustomAnswers | null;
  pledge_type: 'delegation' | null;
  spots_pledged: number | null;
  advisors_pledged: number | null;
  rejection_count?: number | null;
}

/** An active (submitted/accepted/assigned/checked-in) application the user
 *  holds at this SAME conference under a DIFFERENT role — the one-active-
 *  application-per-conference gate. Rejected/withdrawn never populate this. */
interface OtherActiveApp {
  id: string;
  role: string;
  status: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

type IconType = typeof Gavel;

/** Escalating insignia per experience level (recruit → prestige). */
const EXPERIENCE_ICON: Record<string, IconType> = {
  beginner: Sprout,
  intermediate: GraduationCap,
  advanced: Trophy,
  expert: Crown,
};

const EXPERIENCE_ACCENT: Record<string, string> = {
  beginner: '#4A7896',
  intermediate: 'var(--gv-main-mid)',
  advanced: '#B8844A',
  expert: 'var(--gv-accent)',
};

/** Committee difficulty tier → label, accent colour and insignia. The four
 *  difficulty values map 1:1 to the experience tiers, so they reuse the same
 *  escalating insignia language. */
const DIFFICULTY_META: Record<string, { label: string; accent: string; icon: IconType }> = {
  beginner: { label: 'Beginner', accent: '#4A7896', icon: Sprout },
  intermediate: { label: 'Intermediate', accent: 'var(--gv-main-mid)', icon: GraduationCap },
  advanced: { label: 'Advanced', accent: '#B8844A', icon: Trophy },
  expert: { label: 'Expert', accent: 'var(--gv-accent)', icon: Crown },
};

/**
 * Shared step footer — the SAME centered pill button the delegate onboarding
 * wizard uses (src/app/auth/onboarding StepFooter): a filled forest/gold pill
 * for a real "Continue" / "Submit", or an underlined muted link when the step
 * is genuinely optional and nothing has been chosen ("Skip this question →").
 * WizardShell already owns the back arrow, so no back button lives here.
 *
 * `margin-top: auto` is what makes STEP_MIN_BODY work: inside WizardShell's
 * opt-in min-height flex column the footer is pushed to the bottom of that
 * column, so the primary action sits at the same y on every step instead of
 * wandering with the content height. Without a `minBodyHeight` on the shell
 * the auto margin resolves to 0 and only the 26px top spacing applies, which
 * is exactly the old behaviour.
 */
function WizardFooter({
  onNext,
  nextLabel,
  primary,
  disabled = false,
}: {
  onNext: () => void;
  nextLabel: string;
  /** true → filled pill (Continue/Submit); false → underlined skip link. */
  primary: boolean;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <div className="flex justify-center" style={{ marginTop: 'auto', paddingTop: 26 }}>
      <button
        type="button"
        onClick={onNext}
        disabled={disabled}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        className="inline-flex items-center gap-2 focus:outline-none"
        style={{
          fontFamily: OUTFIT,
          fontWeight: 800,
          fontSize: 14,
          padding: '14px 34px',
          borderRadius: 999,
          border: 'none',
          cursor: disabled ? 'default' : 'pointer',
          // The skip link is a real sentence the applicant has to read to know
          // they may move on. NEU.muted is 2.71:1 and fails AA; inkSoft is
          // 6.44:1 on the ivory page.
          color: primary ? NEU.gold : NEU.inkSoft,
          background: primary ? NEU.forest : 'transparent',
          boxShadow: primary ? (hover ? NEU.outSmHover : NEU.outSm) : 'none',
          textDecoration: primary ? 'none' : 'underline',
          textUnderlineOffset: 4,
          opacity: disabled ? 0.6 : 1,
          transform: `${primary && hover && !disabled ? 'translateY(-1px)' : 'translateY(0)'}${pressed && !disabled ? ' scale(0.96)' : ''}`,
          transition: `background-color 220ms ${EASE}, box-shadow 220ms ${EASE}, transform 160ms ${EASE}, opacity 220ms ${EASE}`,
        }}
      >
        {nextLabel}
        <ArrowRight size={16} strokeWidth={2.6} />
      </button>
    </div>
  );
}

/**
 * One question + answer in the Overview recap, as a control that takes the
 * applicant back to that exact question.
 *
 * Read-only recaps that cannot be acted on are the reason people abandon a
 * review screen: spotting a typo in answer 4 meant walking the whole Questions
 * step again to reach it. The whole row is the target (not a tiny "edit" link)
 * and it is 44px tall at minimum, so it is usable with a thumb at 375px.
 *
 * The answer text is `NEU.inkSoft`, never `NEU.muted` — muted is a 2.71:1
 * wash, and this is the applicant's own words being read back to them.
 */
function QuestionRecapRow({
  label, answer, onEdit,
}: {
  label: string;
  answer: string;
  onEdit: () => void;
}) {
  const [hover, setHover] = useState(false);
  const missing = !answer;
  return (
    <button
      type="button"
      onClick={onEdit}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className="w-full flex items-start gap-2.5 text-left focus:outline-none"
      aria-label={`Edit your answer to: ${label}`}
      style={{
        minHeight: 44,
        padding: '7px 8px',
        margin: '0 -8px',
        borderRadius: 10,
        border: 'none',
        cursor: 'pointer',
        backgroundColor: hover ? 'color-mix(in srgb, var(--gv-main) 6%, transparent)' : 'transparent',
        transition: `background-color 180ms ${EASE}`,
      }}
    >
      <span className="flex-1 min-w-0">
        <span
          className="block"
          style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 12, color: NEU.ink, marginBottom: 2 }}
        >
          {label}
        </span>
        <span
          className="block whitespace-pre-wrap"
          style={{
            fontFamily: OUTFIT,
            fontSize: 12.5,
            color: missing ? '#8B2020' : NEU.inkSoft,
            fontStyle: missing ? 'italic' : 'normal',
            overflowWrap: 'anywhere',
          }}
        >
          {answer || 'No answer provided.'}
        </span>
      </span>
      <span
        aria-hidden
        className="flex-shrink-0 inline-flex items-center justify-center"
        style={{
          width: 26, height: 26, borderRadius: 999, marginTop: 1,
          backgroundColor: hover ? 'color-mix(in srgb, var(--gv-main) 10%, transparent)' : 'transparent',
          color: hover ? NEU.forest : NEU.inkSoft,
          opacity: hover ? 1 : 0.55,
          transition: `opacity 180ms ${EASE}, background-color 180ms ${EASE}, color 180ms ${EASE}`,
        }}
      >
        <Pencil size={13} strokeWidth={2.4} />
      </span>
    </button>
  );
}

const PREF_COMMITTEE_GONE = 'One of the committees you picked is no longer offered. Pick your committees again.';

/** The wizard's stages. The old inline `as const` array widened to string[]
 *  through its conditional spreads, so the step kind was never actually
 *  narrowed — naming the union here fixes that and types the label lookup. */
type StepKindName = 'society' | 'invoicing' | 'preferences' | 'experience' | 'munExperience' | 'questions' | 'overview';

/**
 * Floor height (px) for a step's title block + body, passed to every
 * WizardShell in this flow.
 *
 * THE PROBLEM IT SOLVES: each step's content is a different height, so the
 * Continue pill sat at a different y on every screen and slid out from under
 * the pointer on each advance. Measured on the LIMUN delegate flow at a 936px
 * viewport, the button's page y ran 694 (Questions, "Logistics") → 794 → 837 →
 * 769 (Experience) → 744 (Society) → 913 (Preferences) — a 300px+ wander
 * between consecutive clicks.
 *
 * 700 puts the pill at a consistent ~867 for every step whose content fits,
 * which is all of them except Overview and a Preferences step the applicant
 * has filled with ranked choices — pages that are genuinely long, scroll
 * anyway, and were never the ones jumping under the cursor.
 *
 * Derivation, if it ever needs retuning: buttonY = railTop(152) + railHeight
 * (30) + railMargin(26) + STEP_MIN_BODY − footerHeight(49).
 *
 * WizardShell caps this at `calc(100dvh - 200px)`, so on a short phone it
 * simply goes inert rather than inventing a scrollbar.
 */
const STEP_MIN_BODY = 700;

/** Height of the preview banner, in px. WizardShell subtracts this from its
 *  viewport cap so the Continue pill sits where it does in the real flow. */
const PREVIEW_BANNER_H = 35;

/** The Preferences committee list. A scrollport on a pointer screen, plain
 *  page flow on a phone — see the comment at its render site. `dvh` rather
 *  than `vh` so an iOS toolbar cannot push the box past the visible area;
 *  the two are identical on a desktop browser. */
const PREF_PICKER_CSS = `
@media (min-width:640px){
  .pref-picker-scroll{max-height:58dvh;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
}
`;

/** Human names for the wizard stages, shown on the WizardShell progress rail. */
const STEP_LABEL: Record<StepKindName, string> = {
  society: 'Society',
  invoicing: 'Invoicing',
  preferences: 'Preferences',
  experience: 'Experience',
  munExperience: 'MUN experience',
  questions: 'Questions',
  overview: 'Overview',
};

/** Roles a Gavelling credit is charged for at submission — chairs and any
 *  other role are exempt (see consume_credit_for_application). */
const CREDIT_CHARGED_ROLES = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'];

/**
 * The "ℹ️" credit explainer. Per the UI rules, hint/info affordances reveal on
 * HOVER (not click), and — since the Overview card that hosts it doesn't clip
 * overflow — still goes through Portal at fixed viewport coordinates so it can
 * never be cut off if that card's styling changes later (mirrors PaymentMenu's
 * portal pattern in the applications page).
 */
function CreditInfoTip() {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const place = useCallback(() => {
    const b = btnRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const panelW = Math.min(280, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.right - panelW), window.innerWidth - panelW - 8);
    // FLIP ABOVE when the panel will not fit below. `left` was clamped both
    // ways, `top` was not — and this tip sits in the cost card near the foot
    // of the Overview step, so on a phone its ~230px of copy opened off the
    // bottom of a `position: fixed` layer that no amount of scrolling reaches.
    const panelH = 240;
    const top = r.bottom + 8 + panelH <= window.innerHeight
      ? r.bottom + 8
      : Math.max(8, r.top - 8 - panelH);
    setPos({ top, left });
  }, []);

  const openNow = () => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    place();
    setOpen(true);
  };
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 200);
  };

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="What are Gavelling credits?"
        onMouseEnter={openNow}
        onMouseLeave={scheduleClose}
        onFocus={openNow}
        onBlur={scheduleClose}
        // Hover is the rule on a pointer screen, but a phone has no hover, so
        // the only explanation of what a credit buys was unreachable there.
        // A tap opens it (and it closes on blur or a tap elsewhere); the
        // pointer behaviour is untouched. Deliberately not a toggle: iOS fires
        // focus before click, so a toggle would close what focus just opened.
        onClick={openNow}
        className="flex items-center justify-center rounded-full focus:outline-none"
        style={{ width: 24, height: 24, backgroundColor: 'color-mix(in srgb, var(--gv-main) 8%, transparent)', border: 'none', cursor: 'pointer' }}
      >
        <Info size={13} strokeWidth={2.4} style={{ color: NEU.forest }} />
      </button>
      {open && pos && (
        <Portal>
          <div
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed', top: pos.top, left: pos.left, zIndex: 9999, width: 280,
              backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', borderRadius: 14,
              boxShadow: '0 10px 30px color-mix(in srgb, var(--gv-main) 18%, transparent)', padding: 14,
            }}
          >
            <p className="text-xs leading-relaxed mb-2" style={{ color: 'color-mix(in srgb, var(--gv-on-bg) 80%, transparent)', fontFamily: OUTFIT }}>
              Credits are how Gavelling covers processing and platform automation. They&apos;re separate from what you pay the conference itself.
            </p>
            <p className="text-xs leading-relaxed mb-2" style={{ color: 'color-mix(in srgb, var(--gv-on-bg) 80%, transparent)', fontFamily: OUTFIT }}>
              Credits can be bought individually or in bulk, and they&apos;re included with every subscription.
            </p>
            <p className="text-xs leading-relaxed font-semibold" style={{ color: NEU.forest, fontFamily: OUTFIT }}>
              Credits are refunded if your application is rejected, or if you no longer attend the conference.
            </p>
          </div>
        </Portal>
      )}
    </>
  );
}

/** SSR-safe prefers-reduced-motion hook. */
function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener?.('change', onChange);
  return () => mq.removeEventListener?.('change', onChange);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}

// ── Preference-picker building blocks ─────────────────────────────────────

/** Difficulty tier chip: the SAME escalating delegate-rank insignia used for a
 *  delegate's MUN level (chevron marks + crowned star) — so a committee's level
 *  reads with the exact iconography as a delegate's rank. */
function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const key = (difficulty ?? '').toLowerCase();
  const meta = DIFFICULTY_META[key];
  if (!meta) return null;
  const accent = LEVEL_ACCENT[key] ?? meta.accent;
  return (
    <span
      className="inline-flex items-center gap-1"
      style={{
        fontFamily: OUTFIT,
        fontWeight: 700,
        fontSize: 12,
        color: accent,
      }}
    >
      <LevelInsignia level={key} size={14} />
      {meta.label}
    </span>
  );
}

/** Country slot as a flag chip. Taken → greyed + lock; selectable → tactile. */
function CountryChip({
  code, name, committeeLabel, taken, selected, onClick, reducedMotion,
}: {
  code: string;
  name: string;
  committeeLabel?: string;
  taken: boolean;
  selected: boolean;
  onClick: () => void;
  reducedMotion: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const resolved = code || getCountryByName(name)?.code || '';
  return (
    <button
      type="button"
      onClick={taken ? undefined : onClick}
      disabled={taken}
      aria-pressed={selected}
      title={taken ? `${name}, already taken` : name}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      className="relative inline-flex items-center gap-2 focus:outline-none"
      style={{
        padding: '7px 12px 7px 9px',
        borderRadius: 999,
        backgroundColor: selected ? NEU.forest : NEU.surface,
        border: selected ? '1.5px solid transparent' : taken ? '1.5px solid transparent' : '1.5px solid transparent',
        boxShadow: taken ? NEU.inSm : selected ? `0 3px 8px color-mix(in srgb, var(--gv-main) 28%, transparent), ${NEU.outSm}` : hovered ? NEU.outSmHover : NEU.outSm,
        opacity: taken ? 0.5 : 1,
        cursor: taken ? 'not-allowed' : 'pointer',
        transform: `${!taken && !reducedMotion && hovered && !selected ? 'translateY(-1px)' : 'translateY(0)'}${pressed && !taken && !reducedMotion ? ' scale(0.96)' : ''}`,
        transition: reducedMotion ? 'none' : `box-shadow 200ms ${EASE}, transform 200ms ${EASE}`,
        filter: taken ? 'grayscale(1)' : 'none',
      }}
    >
      <FlagImg code={resolved} size={22} />
      <span className="min-w-0">
        <span className="block [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5, lineHeight: 1.25, color: selected ? NEU.gold : NEU.ink, maxWidth: 150 }}>
          {name}
        </span>
        {committeeLabel && (
          <span className="block [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 9.5, lineHeight: 1.25, color: selected ? 'color-mix(in srgb, var(--gv-accent) 70%, transparent)' : NEU.muted, maxWidth: 150 }}>
            {committeeLabel}
          </span>
        )}
      </span>
      {taken ? (
        <Lock size={12} strokeWidth={2.4} style={{ color: '#8B2020', flexShrink: 0 }} />
      ) : selected ? (
        <Check size={14} strokeWidth={3} style={{ color: NEU.gold, flexShrink: 0 }} />
      ) : (
        <Plus size={14} strokeWidth={2.6} style={{ color: NEU.muted, flexShrink: 0 }} />
      )}
    </button>
  );
}

/** A confirmed preference in the ranked list: rank medallion + emblem/flag +
 *  a pair of up/down buttons.
 *
 *  This ranking is what allocation runs on, so reordering has to work for
 *  everyone. It used to offer exactly two paths, native HTML5 drag and
 *  ArrowUp/ArrowDown on the grip, and NEITHER reaches a phone: HTML5 drag
 *  events do not fire on touch, and a delegate on a phone has no keyboard
 *  focus ring to put on the grip. The only visible control was a 26px remove
 *  button, so the whole workaround was "delete everything below this and add
 *  it back in order".
 *
 *  The up/down buttons are therefore the primary control, at a 44px tap
 *  target, on every viewport. Drag survives as a desktop accelerator (the row
 *  is still `draggable` and the grip still takes ArrowUp/ArrowDown), but the
 *  grip is hidden below `sm` where it can do nothing. */
function RankedRow({
  index, total, committee, countryCode, countryName, onMove, onRemove, reducedMotion, isDragging,
  onDragStart, onDragOver, onDrop, onDragEnd,
}: {
  index: number;
  total: number;
  committee: CommitteeOption | undefined;
  countryCode: string;
  countryName: string;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  reducedMotion: boolean;
  isDragging: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  onDragEnd: () => void;
}) {
  const monogram = committee ? (committee.abbreviation || committee.name).slice(0, 3).toUpperCase() : '?';
  const resolved = countryCode || (countryName ? getCountryByName(countryName)?.code || '' : '');
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      /* Wraps on a phone. The rank medallion (26), committee disc (34), flag
         (22) and the three controls (44 + 44 + 36) are all non-shrinking, so
         at 375px they left the name column 39px and the delegate read their
         own ranked choice as "Arg ent...". Below `sm` the controls take their
         own line; from `sm` up the row is the single unwrapped line it was. */
      className="flex flex-wrap sm:flex-nowrap items-center gap-2"
      style={{
        padding: '6px 8px 6px 10px', borderRadius: 16, backgroundColor: NEU.surface, boxShadow: NEU.outSm,
        opacity: isDragging ? 0.5 : 1,
        cursor: 'grab',
        transition: reducedMotion ? 'none' : `opacity 160ms ${EASE}`,
      }}
    >
      {/* Drag handle, dotted grip — keyboard-focusable so ArrowUp/ArrowDown
          reorder without a drag gesture. Desktop only: it is inert on touch,
          and hiding it there gives the row the width the buttons need. */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Reorder ${countryName || committee?.name || 'preference'}, currently rank ${index + 1} of ${total}`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); onMove(-1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); onMove(1); }
        }}
        className="shrink-0 hidden sm:flex flex-col gap-[3px] px-1 py-2 focus:outline-none"
        style={{ cursor: 'grab' }}
      >
        {[0, 1, 2].map(r => (
          <div key={r} className="flex gap-[3px]">
            {[0, 1].map(c => <div key={c} className="w-[3px] h-[3px] rounded-full" style={{ backgroundColor: '#C5B9A8' }} />)}
          </div>
        ))}
      </div>

      <span
        className="flex items-center justify-center flex-shrink-0"
        style={{
          width: 26, height: 26, borderRadius: 999,
          background: 'linear-gradient(150deg, var(--gv-accent), var(--gv-accent))',
          fontFamily: OUTFIT, fontWeight: 900, fontSize: 12.5, color: '#3A2A08',
          fontVariantNumeric: 'tabular-nums', boxShadow: '0 2px 6px color-mix(in srgb, var(--gv-accent) 35%, transparent)',
        }}
      >
        {index + 1}
      </span>

      {committee && <LogoDisc src={committee.logo_url} alt={committee.name} size={34} fallbackText={monogram} />}
      {countryCode ? <FlagImg code={resolved} size={22} /> : null}

      <div className="min-w-0 flex-1">
        {/* Wraps to a second line rather than truncating: the reorder buttons
            take real width on a phone, and a rank the delegate cannot read is
            worse than a rank that takes two lines. */}
        <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, lineHeight: 1.25, color: NEU.ink, overflowWrap: 'anywhere' }}>
          {countryName || committee?.abbreviation || committee?.name || 'Preference'}
        </p>
        <p style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 10.5, lineHeight: 1.3, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
          {countryName && committee ? (committee.abbreviation || committee.name) : committee ? committee.name : ''}
        </p>
      </div>

      <div className="flex items-center flex-shrink-0 w-full justify-end sm:w-auto">
        <button
          type="button"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={`Move ${countryName || committee?.abbreviation || committee?.name || 'this preference'} up to rank ${index}`}
          className="flex items-center justify-center rounded-lg focus:outline-none"
          style={{
            width: 44, height: 44, border: 'none', background: 'none',
            color: index === 0 ? '#C5B9A8' : NEU.forest,
            cursor: index === 0 ? 'default' : 'pointer',
          }}
        >
          <ChevronUp size={18} strokeWidth={2.6} />
        </button>
        <button
          type="button"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
          aria-label={`Move ${countryName || committee?.abbreviation || committee?.name || 'this preference'} down to rank ${index + 2}`}
          className="flex items-center justify-center rounded-lg focus:outline-none"
          style={{
            width: 44, height: 44, border: 'none', background: 'none',
            color: index === total - 1 ? '#C5B9A8' : NEU.forest,
            cursor: index === total - 1 ? 'default' : 'pointer',
          }}
        >
          <ChevronDown size={18} strokeWidth={2.6} />
        </button>
        <button
          type="button" onClick={onRemove} aria-label="Remove preference"
          className="flex items-center justify-center rounded-lg focus:outline-none"
          style={{ width: 36, height: 44, border: 'none', background: 'none', color: NEU.muted, cursor: 'pointer' }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.muted; }}
        >
          <X size={16} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}

/** A transport failure (the request never got an answer), as opposed to a
 *  PostgREST refusal. supabase-js THROWS these out of `executeWithRetry`
 *  ("TypeError: Failed to fetch" in Chrome, "NetworkError" in Firefox,
 *  "Load failed" in Safari); a refusal is resolved with `error` set. */
function isNetworkError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : (err as { message?: string } | null)?.message ?? '';
  return /Failed to fetch|NetworkError|Load failed|network/i.test(message);
}

/** Inline text button inside the red out-of-credits strips. */
const CREDIT_STRIP_LINK: React.CSSProperties = {
  color: '#8B2020', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3,
  background: 'none', border: 'none', padding: 0, font: 'inherit', cursor: 'pointer',
};

/**
 * Small pill button for the "Need more credits?" row, in the wizard's own
 * button idiom (WizardFooter): a filled forest pill for the primary action, an
 * outlined one beside it. Each opens a global purchase pop-up; no price here.
 */
function CreditPillButton({
  label, onClick, primary = false, icon,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  icon?: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  const [pressed, setPressed] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setPressed(false); }}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      className="inline-flex items-center gap-2 focus:outline-none"
      style={{
        fontFamily: OUTFIT,
        fontWeight: 800,
        fontSize: 13,
        padding: '10px 20px',
        borderRadius: 999,
        border: primary ? 'none' : `1.5px solid color-mix(in srgb, ${NEU.forest} 28%, transparent)`,
        cursor: 'pointer',
        color: primary ? NEU.gold : NEU.forest,
        background: primary ? NEU.forest : NEU.surface,
        boxShadow: hover ? NEU.outSmHover : NEU.outSm,
        transform: `${hover ? 'translateY(-1px)' : 'translateY(0)'}${pressed ? ' scale(0.96)' : ''}`,
        transition: `box-shadow 220ms ${EASE}, transform 160ms ${EASE}`,
      }}
    >
      {icon}
      {label}
    </button>
  );
}

// ── Inner component (requires Suspense for useSearchParams) ────────────────

function ConferenceApplyInner() {
  const { slug } = useParams() as { slug: string };
  // Arrived straight on the apply link: keep where they came from (category only).
  useEffect(() => { ensureFirstTouch(slug); }, [slug]);
  const searchParams = useSearchParams();
  const role = searchParams.get('role') ?? 'delegate';
  // Delegation-invite token (?role=delegate&delegationInvite=<token>). We only
  // CONSUME it here — resolve it via the resolve_delegation_invite RPC and
  // pre-select the invited delegation (the invite creation + landing route +
  // RPCs are built elsewhere).
  const delegationInviteToken = searchParams.get('delegationInvite');
  // Prefill (?role=delegate&delegation=<society id>), e.g. the delegation
  // portal's invite link. Only honoured when the id is a delegation of THIS
  // conference (checked against the loaded list in fetchAll), never in edit
  // mode, and never over a delegation invite token, which wins.
  const delegationParam = searchParams.get('delegation');
  // Edit-and-resubmit: opens the same stepper prefilled from the applicant's
  // own existing application for this role, instead of the fresh-apply flow.
  // Only takes effect once fetchAll confirms the application is actually in
  // an editable status (rejected or submitted), see `canEdit` below — never
  // trust the query param alone.
  const isEditMode = searchParams.get('edit') === '1';
  // Organizer preview (?preview=1): lets an organizer see exactly what an
  // applicant sees for a role before turning it on, without writing anything.
  // Mutually exclusive with edit mode — every isEditMode branch below treats
  // preview as if edit were off.
  const isPreview = searchParams.get('preview') === '1';
  // Job Board listing that sent them here (?listing=<id>): ListingApplyLine.tsx.
  const listingParam = searchParams.get('listing');
  const applyListing = useListingForApply(listingParam, slug, role);
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { user, session, loading: authLoading } = useAuth();

  // ── Data
  const [conference, setConference] = useState<Conference | null>(null);
  const [roleConfig, setRoleConfig] = useState<RoleConfig | null | undefined>(undefined);
  const [committees, setCommittees] = useState<CommitteeOption[]>([]);
  const [societies, setSocieties] = useState<Society[]>([]);
  const [existingApp, setExistingApp] = useState<ExistingApp | null | undefined>(undefined);
  // This person's other live applications at this conference (several roles per person, 9 Nov 2026).
  const [otherRoleApps, setOtherRoleApps] = useState<OtherActiveApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // Whether the signed-in user may preview this conference at all — set once
  // fetchAll loads the conference, via the is_conference_organizer RPC.
  // ?preview=1 alone is never enough: a stranger who appends it must see the
  // walls exactly as today.
  const [canPreview, setCanPreview] = useState(false);
  // The ONLY flag every preview branch below reads. ?preview=1 from a
  // stranger, with canPreview still false, leaves this false and the page
  // behaves exactly as it does today, walls and all.
  const previewing = isPreview && canPreview;
  // The database's clock, ticking, so the role's window is judged exactly as
  // guard_application_write() judges it, and a form left open past the
  // closing minute turns into the closed screen by itself.
  const appNow = useServerNow();
  // Plural, for "Applications for delegates closed on ...".
  const roleNouns = role === 'staff' ? 'staff' : role === 'secretariat' ? 'secretariat members' : `${role.replace(/-/g, ' ')}s`;
  /** One plain sentence for a role that cannot take a new application now. */
  function windowClosedSentence(w: ReturnType<typeof roleWindowState>): string {
    if (w === 'not_open' && roleConfig?.applications_open_at) {
      return `Applications for ${roleNouns} open on ${formatWindowInstant(roleConfig.applications_open_at)}. Your answers are saved, so you can send them then.`;
    }
    if (w === 'closed' && roleConfig?.applications_close_at) {
      return `Applications for ${roleNouns} closed on ${formatWindowInstant(roleConfig.applications_close_at)}, so this application can't be sent. Your answers are saved.`;
    }
    return `Applications for ${roleNouns} are not open right now, so this application can't be sent. Your answers are saved.`;
  }
  // An organizer previewing sees their unpublished draft colours; everyone
  // else sees the published ones. conference can be null before it loads.
  const activeTheme: ConferenceTheme = previewing ? (conference?.theme_draft ?? {}) : (conference?.theme ?? {});
  // WizardShell's viewport cap needs to know about the banner's chrome too,
  // or a short window pushes the Continue pill below the fold in preview.
  const wizardExtraChrome = previewing ? PREVIEW_BANNER_H : 0;

  // ── Basics wall (nationality + date of birth), both read from the profile.
  // Nationality drives allocation, date of birth drives every age check a
  // conference runs. A Google sign-up never passes through the e-mail sign-up
  // form that asks for them, so those accounts arrive here with both blank —
  // and this wall used to ask only for the date of birth, and only when the
  // conference had an age gate, so an applicant could get all the way to
  // submitted with neither field set.
  const [myNationality, setMyNationality] = useState<string | null>(null);
  const [myDob, setMyDob] = useState<string | null>(null);
  const [natInput, setNatInput] = useState('');
  const [dobInput, setDobInput] = useState('');
  const [basicsSaving, setBasicsSaving] = useState(false);
  const [basicsError, setBasicsError] = useState('');

  // ── Step
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [resubmitNeedsCredit, setResubmitNeedsCredit] = useState(false);
  // Withdraw (edit mode, submitted applications only) — two-step confirm.
  const [withdrawConfirm, setWithdrawConfirm] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  // ── Step 2, Society
  const [isIndependent, setIsIndependent] = useState(false);
  const [societyInput, setSocietyInput] = useState('');
  const [societySuggestions, setSocietySuggestions] = useState<Society[]>([]);
  const [selectedSocietyId, setSelectedSocietyId] = useState<string | null>(null);
  const [societyDropdownOpen, setSocietyDropdownOpen] = useState(false);
  const [societyError, setSocietyError] = useState('');
  // Delegations that ALREADY have a leader at this conference: a head-delegate
  // or faculty-advisor application (the conference_taken_society_ids RPC).
  //
  // IT BLOCKS NOBODY (owner, 1 Oct 2026). A delegation can have several head
  // delegates and several faculty advisors, so a leader picking a led
  // delegation simply JOINS it: joiningLedDelegation below leaves the ticket
  // step out (the delegation's tickets were already bought by whoever created
  // it, and more can be bought from the payments page once accepted) and the
  // application carries no pledge. It used to grey led delegations out for
  // both leader roles, so no delegation could ever get a second leader, even
  // the 20 that had bought extra advisor tickets. A delegate never read this.
  const [ledSocietyIds, setLedSocietyIds] = useState<Set<string>>(new Set());
  // The delegation of the application being edited, when that application
  // bought tickets: its applicant created (or funds) the delegation, so they
  // are not "joining" it and still see the ticket step.
  const [ownPledgedSocietyId, setOwnPledgedSocietyId] = useState<string | null>(null);
  // Delegation-invite consume (?delegationInvite=<token>): the resolved society
  // is pre-selected AND bypasses the "already applied" grayout, since the
  // applicant was explicitly invited to join it.
  const [invitedSocietyId, setInvitedSocietyId] = useState<string | null>(null);
  const [inviteSocietyName, setInviteSocietyName] = useState<string | null>(null);
  // "Create this delegation": a delegate whose delegation does not exist yet
  // can switch to Head Delegate / Faculty Advisor, the roles that create one.
  // See switchToDelegationRole and ./CreateDelegationPrompt.tsx.
  const [createDelegationOpen, setCreateDelegationOpen] = useState(false);
  // Where a delegation this applicant CREATES is based, and its picture
  // (./NewDelegationCard.tsx, src/lib/delegationCreate.ts). Only used when the
  // typed name matches no delegation here (creatingDelegation below).
  const [newDelegation, setNewDelegation] = useState<NewDelegationDetails>(EMPTY_NEW_DELEGATION);
  const [newDelegationChecked, setNewDelegationChecked] = useState(false);
  /** The ?delegation= society, once fetchAll confirmed it belongs here. A
   *  draft restored afterwards must not replace it. */
  const delegationParamRef = useRef<{ id: string; name: string } | null>(null);
  /** Put the ?delegation= pick back after a draft restore overwrote it. Refs
   *  and setters only, so it is safe inside the restore callbacks. */
  function reapplyDelegationParam() {
    const hit = delegationParamRef.current;
    if (!hit) return;
    setIsIndependent(false);
    setSelectedSocietyId(hit.id);
    setSocietyInput(hit.name);
  }
  /** The delegation a ?delegationInvite= token resolved to, once fetchAll
   *  confirmed it belongs here. The draft restore runs AFTER fetchAll and used
   *  to overwrite the name with the draft's (often empty) one while the invite
   *  banner stayed: the field was locked and empty and Continue kept asking for
   *  a society name (owner, 30 Nov 2026, FDNU). The invite in the URL wins. */
  const inviteRef = useRef<{ id: string; name: string } | null>(null);
  function reapplyInvite(a?: { isIndependent: boolean; invitedSocietyId?: string | null; inviteSocietyName?: string | null; societyInput: string }) {
    const hit = inviteRef.current
      ?? (a && !a.isIndependent && a.invitedSocietyId
        ? { id: a.invitedSocietyId, name: a.inviteSocietyName || a.societyInput }
        : null);
    if (!hit) return;
    setIsIndependent(false);
    setInvitedSocietyId(hit.id);
    setSelectedSocietyId(hit.id);
    if (hit.name) { setInviteSocietyName(hit.name); setSocietyInput(hit.name); }
  }
  /** `focus`: move focus to the notice once, right after the switch. */
  const [roleSwitchNotice, setRoleSwitchNotice] = useState<{ role: DelegationSwitchRole; name: string; focus: boolean } | null>(null);
  /** Set by switchToDelegationRole until the new role's config has loaded;
   *  the effect after fetchAll then tidies what no longer applies. */
  const roleSwitchRef = useRef<{ to: string; prefMode: PreferenceMode } | null>(null);
  // The delegation name field and its suggestion list, so focus moving
  // between them does not close the list (keyboard users can reach the rows).
  const societyFieldRef = useRef<HTMLInputElement | null>(null);
  const societyListRef = useRef<HTMLDivElement | null>(null);

  // ── Step, Invoicing (head-delegate / faculty-advisor only). A pledge is
  // ONLY about paying for delegation spots, everyone's own fee flows through
  // the normal payment system, so this is a plain yes/no.
  const [willPledgeSpots, setWillPledgeSpots] = useState<boolean | null>(null);
  // Who the delegation's tickets cover (prompt 61): all, some (the leaders pick) or none. Drives the
  // pick; willPledgeSpots stays the pledge (true for all and some) so every pledge rule is unchanged.
  const [coverMode, setCoverMode] = useState<CoverMode | null>(null);
  const [spotsPledged, setSpotsPledged] = useState<number | ''>('');
  // Under Some (prompt 99): how many of the Expected size the leader pays for; null = all of them.
  const [payForCount, setPayForCount] = useState<number | null>(null);
  const expectedTyped = Number(spotsPledged) || 0;
  const payFor = Math.max(1, Math.min(payForCount ?? expectedTyped, expectedTyped || 1));
  // Parallel question, same step: paying for advisor tickets for the
  // delegation, priced and materialized server-side exactly like delegate
  // spots (see add_pledged_advisor_spots).
  // A faculty advisor's own ticket is always their own role fee, so the
  // question only counts the ADDITIONAL advisors coming with them (prompt 127)
  // and starts on "No, just me": nobody buys an extra ticket by accident.
  const [willPledgeAdvisors, setWillPledgeAdvisors] = useState<boolean | null>(role === 'faculty-advisor' ? false : null);
  const [advisorsPledged, setAdvisorsPledged] = useState<number | ''>('');
  const [invoicingError, setInvoicingError] = useState('');

  // ── Step 3, Preferences
  const [preferences, setPreferences] = useState<Preference[]>([]);
  const [countrySlots, setCountrySlots] = useState<Record<string, CountrySlot[]>>({});
  // Taken country_codes per committee (from get_taken_allocations RPC —
  // conference_allocations RLS hides other people's allocations, so a
  // privacy-safe SECURITY DEFINER function returns only the taken pairs).
  const [takenByCommittee, setTakenByCommittee] = useState<Record<string, Set<string>>>({});
  const [prefDataLoading, setPrefDataLoading] = useState(false);
  const [prefDataLoaded, setPrefDataLoaded] = useState(false);
  // full mode: which committee's country tray is expanded for picking.
  const [expandedCommitteeId, setExpandedCommitteeId] = useState<string | null>(null);
  const [prefError, setPrefError] = useState('');
  // The conference's current committees, read by the preference restores and
  // the submit (a draft can hold a committee deleted since: the OMUN error).
  const committeesRef = useRef<CommitteeOption[]>([]);
  // Scroll-anchor for the preference list. The "YOUR RANKING" panel sits ABOVE
  // the picker, so adding/removing a preference changes the document height and
  // drifts whatever chip you're clicking on. Before each mutation we snapshot
  // scrollY + document height; a layout effect then re-anchors the viewport by
  // the exact height delta so the picker stays put under the cursor (no jump).
  const prefScrollAnchor = useRef<{ y: number; h: number } | null>(null);
  const anchorPrefScroll = useCallback(() => {
    if (typeof window === 'undefined') return;
    prefScrollAnchor.current = { y: window.scrollY, h: document.documentElement.scrollHeight };
  }, []);
  // Native HTML5 drag reorder for the ranking list, same mechanics as
  // QuestionBuilder's block reorder (dragIndexRef + dragOverIndex + the
  // insertion line). anchorPrefScroll still fires on drop so the layout
  // effect above never fights it, though a reorder never changes document
  // height, so in practice the delta it computes is always 0.
  const prefDragIndexRef = useRef<number | null>(null);
  const [prefDragOverIndex, setPrefDragOverIndex] = useState<number | null>(null);

  // ── Step 4, Experience & Questions
  // experienceLevel is NO LONGER user-chosen. It is auto-derived from the
  // applicant's MUN CV (count of mun_cv_entries → experienceProgress) and shown
  // read-only. It still feeds the submit payload so the organiser sees the rank.
  const [experienceLevel, setExperienceLevel] = useState('');
  const [cvEntryCount, setCvEntryCount] = useState(0);
  // "Add to / import from my MUN CV" affordances on the Experience step — the
  // derived rank re-reads the live CV count, and the shared CVEntryModal lets
  // the applicant add a conference without leaving the flow.
  const [cvModalOpen, setCvModalOpen] = useState(false);
  const [cvRefreshing, setCvRefreshing] = useState(false);

  // ── MUN experience step (chair/secretariat only, toggled per role by the
  // organiser). A list of real conferences OWNED by this application — a
  // snapshot, not a live view of the MUN CV. Never written to mun_cv_entries
  // except via the two explicit actions below (Import / Save to my MUN CV).
  const [experienceEntries, setExperienceEntries] = useState<ExperienceEntry[]>([]);
  // This applicant's actual mun_cv_entries rows — null until first loaded.
  // Backs both "Import from my MUN CV" and the "already on your CV" dedup
  // check Save-to-CV relies on.
  const [munCvRows, setMunCvRows] = useState<CVEntry[] | null>(null);
  const [munExpModalOpen, setMunExpModalOpen] = useState(false);
  // null = adding a fresh entry; otherwise the entry being edited.
  const [munExpEditing, setMunExpEditing] = useState<ExperienceEntry | null>(null);
  const [savingToCv, setSavingToCv] = useState(false);
  const [cvSaveResult, setCvSaveResult] = useState<{ addedCount: number } | null>(null);
  const [cvSaveError, setCvSaveError] = useState('');
  // A confirmed "Added N…" state must never outlive the list it described —
  // any further add/remove/edit invalidates it rather than leaving a stale
  // banner claiming something about the current list that isn't true.
  useEffect(() => {
    setCvSaveResult(null);
    setCvSaveError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experienceEntries]);
  // The choosable experience slider's track — pointer x is mapped to a band.
  const expTrackRef = useRef<HTMLDivElement | null>(null);
  const [customAnswers, setCustomAnswers] = useState<CustomAnswers>({});
  const [customMissingIds, setCustomMissingIds] = useState<string[]>([]);
  // File answers still uploading on the questions page: Next waits for them (8 Nov 2026).
  const [uploadsBusy, setUploadsBusy] = useState(0);
  // Custom questions render as one Section per page within this step.
  const [questionPage, setQuestionPage] = useState(0);
  // ── Jumping to ONE question (Overview → that answer; failed submit → the
  // first missing one). `pendingFocusQid` survives the step/page switch and is
  // consumed by an effect once the target card has actually rendered — calling
  // focusQuestion() at click time would run against the Overview DOM, where
  // the card does not exist. `returnStepAfterJump` remembers where the jump
  // came FROM, so finishing that one question lands back on Overview instead
  // of walking every remaining section page again.
  const [pendingFocusQid, setPendingFocusQid] = useState<string | null>(null);
  const [returnStepAfterJump, setReturnStepAfterJump] = useState<number | null>(null);

  // ── Checkout: vouchers + fee waivers (finance.ts is the single math source)
  const [financeProfile, setFinanceProfile] = useState({
    is_ambassador: false, unlimited_conferences_remaining: 0, has_active_subscription: false,
    subscription_plan: null as string | null, subscription_period_end: null as string | null,
  });
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherChecking, setVoucherChecking] = useState(false);
  const [voucherError, setVoucherError] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherInput | null>(null);
  // ── Credits, the personal balance comes from the shared header hook; the
  // pooled/delegation balance is fetched separately for whichever society
  // this application would attach to (see previewSocietyId below).
  const { balance: creditBalance, loading: creditBalanceLoading, refresh: refreshCredits } = useCredits();
  // Whether the anticipated delegation's pool covers this credit. A boolean on
  // purpose: a member is only ever told "covered" or not, never a count.
  const [poolCovers, setPoolCovers] = useState(false);
  // The conference's Store pays applicants' credit (conference_credit_sponsored).
  const [creditSponsored, setCreditSponsored] = useState(false);
  // False until conference_credit_sponsored has answered (or failed): Submit
  // never opens the credits pop-up on a guess.
  const [creditSponsoredLoaded, setCreditSponsoredLoaded] = useState(false);
  const sponsoredConfId = conference?.id ?? null;
  // Advent gift 10: on Gavelling's sponsored day the words say Gavelling pays.
  const gavellingSponsors = useGavellingSponsoredNow();
  useEffect(() => {
    if (!sponsoredConfId) return;
    let cancelled = false;
    void fetchConferenceCreditSponsored(sponsoredConfId)
      .then(v => { if (!cancelled) setCreditSponsored(v); })
      .catch(() => { /* not sponsored as far as the page knows; the database decides at submit */ })
      .finally(() => { if (!cancelled) setCreditSponsoredLoaded(true); });
    return () => { cancelled = true; };
  }, [sponsoredConfId]);
  // conference_payments_ready, the same read as PaymentsLocked.tsx (prompt 10):
  // a Pay when they apply role is an ordinary application while payments are
  // not set up. Null while it is read or when the read fails: treated as ready.
  const [paymentsReadyAns, setPaymentsReadyAns] = useState<{ id: string; v: boolean } | null>(null);
  const readyUid = user?.id ?? null;
  useEffect(() => {
    if (!sponsoredConfId) return;
    let alive = true;
    void (async () => {
      try {
        const c = (await getFreshAuthedClient()) ?? anonSupabase;
        const { data, error } = await c.rpc('conference_payments_ready', { p_conference_id: sponsoredConfId });
        if (alive && !error && typeof data === 'boolean') setPaymentsReadyAns({ id: sponsoredConfId, v: data });
      } catch { /* treated as ready; the database decides at insert */ }
    })();
    return () => { alive = false; };
  }, [sponsoredConfId, readyUid]);
  const paymentsReady = paymentsReadyAns && paymentsReadyAns.id === sponsoredConfId ? paymentsReadyAns.v : null;
  const [recapOpen, setRecapOpen] = useState(false);

  /** Human copy for validate_voucher's machine reasons. */
  function voucherReasonText(reason: string): string {
    switch (reason) {
      case 'not_found': return 'That code doesn’t match any code for this conference.';
      case 'inactive': return 'This voucher is no longer active.';
      case 'expired': return 'This voucher has expired.';
      case 'limit_reached': return 'This voucher has reached its redemption limit.';
      case 'already_redeemed': return 'You’ve already used this voucher.';
      default: return 'That code could not be applied. Please check it and try again.';
    }
  }

  async function handleApplyVoucher() {
    const code = voucherCode.trim().toUpperCase();
    if (!code || !session || !conference) return;
    setVoucherChecking(true);
    setVoucherError('');
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase.rpc('validate_voucher', {
      p_code: code,
      p_conference_id: conference.id,
      p_context: 'conference_signup',
    });
    setVoucherChecking(false);
    const res = data as { valid: boolean; reason: string | null; voucher_id: string; kind: 'percent' | 'flat' | 'referral'; amount: number; currency: string | null } | null;
    if (error || !res) {
      setVoucherError('Could not check that code right now. Please try again.');
      return;
    }
    if (!res.valid) {
      setVoucherError(voucherReasonText(res.reason ?? ''));
      return;
    }
    // Referral codes were removed on 17 Oct 2026 (owner: referrals are counted only
    // through WorldMUN's own application question). Any left in the table are refused.
    if (res.kind === 'referral') {
      setVoucherError('That code is not valid for this conference.');
      return;
    }
    setAppliedVoucher({ voucherId: res.voucher_id, code, kind: res.kind, amount: Number(res.amount), currency: res.currency });
  }

  // ── Age gate derivations, age is computed at the conference START DATE.
  // Both bounds are inclusive and either may be absent.
  const minAgeLimit = conference?.min_age ?? null;
  const maxAgeLimit = conference?.max_age ?? null;
  const hasAgeGate = minAgeLimit != null || maxAgeLimit != null;
  const ageAtStart = hasAgeGate && myDob && conference ? ageAt(myDob, conference.start_date) : null;
  const underAge = minAgeLimit != null && ageAtStart !== null && ageAtStart < minAgeLimit;
  const overAge = maxAgeLimit != null && ageAtStart !== null && ageAtStart > maxAgeLimit;
  // A signed-out visitor has no profile date of birth for the checks above
  // to run against. On an age-gated conference, asking once up front (never
  // stored — see the guest date-of-birth screen below) saves them filling a
  // long form only to be refused at Submit. `ask` -> `passed` lets them into
  // the wizard; `ask` -> `blocked` shows the guest variant of the age
  // screen, with its own way back to `ask` to correct a mistyped date.
  const [guestDobInput, setGuestDobInput] = useState('');
  const [guestDobStage, setGuestDobStage] = useState<'ask' | 'passed' | 'blocked'>('ask');
  // The basics wall fires whenever EITHER field is missing, age gate or not.
  // It sits in front of the age screens, so the age gate keeps working on top
  // of it: with no date of birth `ageAtStart` is null and underAge/overAge are
  // both false, so the applicant fills the wall in first and the age screen
  // then judges them on a date of birth that actually exists. Preview never
  // shows it and never writes.
  const needsBasics = !!user && !previewing && (!myNationality || !myDob);
  // Nationality guessed from /api/geo (Vercel's IP-country header), exactly as
  // CompleteBasicsGate does: prefilled only once the profile has been read (the
  // load writes natInput and would wipe an earlier guess), labelled as a guess,
  // and saved only when the applicant presses Save and continue.
  const natGuess = useNationalityPrefill(
    natInput,
    setNatInput,
    needsBasics && !loading && !authLoading && !(myNationality ?? '').trim(),
  );
  /** One sentence stating the requirement, whichever bounds are set. */
  const ageRequirementText =
    minAgeLimit != null && maxAgeLimit != null
      ? `between ${minAgeLimit} and ${maxAgeLimit} years old`
      : minAgeLimit != null
        ? `at least ${minAgeLimit} years old`
        : `no older than ${maxAgeLimit}`;
  /** The eyebrow chip's shorthand: "16+", "under 26", or "16–26". */
  const ageChipText =
    minAgeLimit != null && maxAgeLimit != null
      ? `${minAgeLimit}–${maxAgeLimit}`
      : minAgeLimit != null
        ? `${minAgeLimit}+`
        : `Up to ${maxAgeLimit}`;

  // Not hardcoded to delegate/head-delegate any more: a role expresses
  // preferences exactly when its own role config says so.
  const isPreferenceRole = (roleConfig?.preference_mode ?? 'none') !== 'none';
  const isObserver = role === 'observer';
  const isInvoicingRole = role === 'head-delegate' || role === 'faculty-advisor';
  // Editing a saved application never re-picks, re-checks or re-creates the
  // delegation: it is part of what was already submitted, and
  // resubmit_application ignores society_id / is_independent outright. Exactly
  // the condition fetchAll prefills edit mode on, so the step that shows the
  // saved delegation and the load that filled it can never disagree.
  const delegationLocked = isEditMode && !!existingApp
    && (existingApp.status === 'submitted' || existingApp.status === 'rejected');
  /** The saved delegation's name, once the societies list has loaded. */
  const lockedSocietyName = existingApp?.society_id
    ? (societies.find(s => s.id === existingApp.society_id)?.name ?? null)
    : null;
  // Chairs, observers, secretariat and staff are never part of a
  // society/delegation — the Independent/With-a-society step has nothing to
  // ask them.
  const showSocietyStep = role !== 'chair' && role !== 'observer' && role !== 'secretariat' && role !== 'staff';

  // ── Preference mode (organiser-controlled, per role). Governs whether the
  // Preferences step appears at all, and which pickers it shows. Falls back
  // to 'none' (not the fullest mode) while roleConfig is still loading, so a
  // slow load shows no preference step rather than briefly showing the wrong
  // one.
  const prefMode: PreferenceMode = roleConfig?.preference_mode ?? 'none';
  const showPreferenceStep = isPreferenceRole && prefMode !== 'none';
  const showCommitteePick = prefMode === 'committees_and_countries' || prefMode === 'committees_only';
  const showCountryPick = prefMode === 'committees_and_countries' || prefMode === 'countries_only';
  const committeesOnly = prefMode === 'committees_only';
  const countriesOnly = prefMode === 'countries_only';
  // Remove Taken Allocations (prompt 24): on, the picker hides taken allocations
  // (a saved choice of one stays in the ranking); off, they are ordinary chips.
  const hideTaken = roleConfig?.remove_taken_allocations !== false;

  // Availability, derived from the loaded slot + taken-allocation data.
  const committeeSlotInfo = (id: string) => {
    const slots = countrySlots[id] ?? [];
    const taken = takenByCommittee[id] ?? new Set<string>();
    const openCount = slots.filter(s => !taken.has(s.country_code)).length;
    return { slots, taken, total: slots.length, openCount, full: slots.length > 0 && openCount === 0 };
  };
  // committees_only ranks whole committees; the other modes rank countries.
  const availableUnitCount = committeesOnly
    ? committees.filter(c => !committeeSlotInfo(c.id).full).length
    : committees.reduce((n, c) => n + committeeSlotInfo(c.id).openCount, 0);
  const minPrefs = Math.min(3, availableUnitCount);

  // F15: faculty advisors, staff and observers skip Experience entirely.
  // None of them sit in a committee, so MUN experience level has no bearing
  // on their application and experience_level submits null for these roles.
  // Chair and secretariat ALSO never see this generic beginner-to-expert rank
  // step, whether or not the dedicated MUN-experience section (below) is
  // switched on for them — that rank is meaningless for someone who is
  // chairing. They get their own step instead (renderStepMunExperience).
  const skipExperience = role === 'faculty-advisor' || role === 'staff' || role === 'observer'
    || role === 'chair' || role === 'secretariat';

  // Organiser-toggled, chair/secretariat only (the DB CHECK on
  // application_role_configs refuses true for every other role). When off,
  // these two roles simply have no experience step at all — that's correct
  // and is the default.
  const showMunExperienceStep = (role === 'chair' || role === 'secretariat') && (roleConfig?.collect_mun_experience ?? false);

  // Custom questions live in their OWN step (shown for ANY role that has them,
  // placed right before Overview) — NOT bolted onto Experience. Advisors skip
  // Experience, so hosting questions there meant their questions never
  // rendered and Submit silently stalled trying to jump to a step they don't
  // have; a dedicated 'questions' step fixes that for every role.
  const hasCustomQuestions = questionsOf(normalizeBlocks(roleConfig?.custom_questions ?? [])).length > 0;

  // ── Credit coverage — same logic backs Step 1's note and the Overview
  // step's gate, so it's computed once here. previewSocietyId anticipates
  // the society this application would attach to (mirrors handleSubmit's
  // own societyId resolution for the already-selected-society case; a
  // brand-new society created at submit time has no pool balance yet, so
  // it's correctly treated as uncovered until then).
  const isExemptRole = !CREDIT_CHARGED_ROLES.includes(role);
  const hasUnlimited = financeProfile.has_active_subscription;
  const previewSocietyId = !isIndependent && !isObserver ? selectedSocietyId : null;
  const poolCovered = !!previewSocietyId && poolCovers;
  // The conference covers the credit when it is Gavelling-sponsored, free credits only, or has
  // Store sponsorship credits left (conference_credit_sponsored); the database decides what is actually taken.
  const creditsSponsored = (conference?.credits_sponsored ?? false) || creditSponsored;
  // Only the column means Gavelling itself pays: the copy that says so reads this, never the wider rule.
  const gavellingSponsored = conference?.credits_sponsored ?? false;
  // Several roles per person (9 Nov 2026): one credit per person per conference,
  // so a live application in another charged role means this one takes none.
  const creditTakenElsewhere = !isExemptRole && otherRoleApps.some(o => CHARGED_ROLES.has(o.role));
  // A role they already HOLD that cannot combine with this one (16 Nov 2026): no wall,
  // one line above the form saying accepting this role removes that place.
  const heldBlocking = otherRoleApps.find(o => HOLDING_STATUSES.has(o.status) && !rolesCombine(o.role, role)) ?? null;
  // Another application under review: no wall, one notice at the top of the form.
  const otherUnderReview = otherRoleApps.find(o => o.status === 'submitted') ?? null;
  const canApply = creditsSponsored || isExemptRole || hasUnlimited || poolCovered || creditTakenElsewhere || (creditBalance ?? 0) >= 1;
  // Pay when they apply (1 Dec 2026): the application is saved as payment_pending
  // and the database takes the credit once it is paid; the credit is handled on
  // the pay step (apply/finish), never before the insert.
  // Payments not set up (prompt 10): the database saves it as a normal submitted
  // application, so every Pay when they apply branch is off.
  const payWithApplication = roleConfig?.payment_timing === 'with_application' && paymentsReady !== false;

  // Redesign: the flow no longer opens on a price/credit ('role') step. It
  // starts straight at the Independent-vs-Delegation ('society') choice; any
  // fee/voucher detail for non-sponsored conferences is now surfaced minimally
  // on the final 'overview' review instead.
  // A head delegate or faculty advisor picking a delegation that already has
  // a leader JOINS it (owner, 1 Oct 2026): no ticket step, no pledge. Their
  // own ticket follows the delegate rules (a free ticket of their pool covers
  // them at acceptance, otherwise they pay their own). Invited or not
  // (prompt 99: a second leader never adds tickets); never for the one their
  // own edited application bought tickets for. selectedSocietyId is the
  // delegation by the time the ticket step would come (Continue on the
  // society step turns a matched name into the selection).
  const joiningLedDelegation = isInvoicingRole && !isIndependent && !!selectedSocietyId
    && ledSocietyIds.has(selectedSocietyId)
    && selectedSocietyId !== ownPledgedSocietyId;
  const stepSequence: StepKindName[] = [
    ...(showSocietyStep ? (['society'] as const) : []),
    ...(isInvoicingRole && !joiningLedDelegation ? (['invoicing'] as const) : []),
    ...(showPreferenceStep ? (['preferences'] as const) : []),
    ...(skipExperience ? [] : (['experience'] as const)),
    ...(showMunExperienceStep ? (['munExperience'] as const) : []),
    ...(hasCustomQuestions ? (['questions'] as const) : []),
    'overview',
  ];
  type StepKind = StepKindName;
  const totalSteps = stepSequence.length;
  // Surfaced on the WizardShell rail — these names existed here unused while
  // the applicant saw six anonymous dots.
  const stepLabels: string[] = stepSequence.map((kind) => STEP_LABEL[kind]);
  // 'role' used to be a real first step; the fallback outlived it and matched
  // no render branch. Clamp to the last real stage instead of a dead sentinel.
  const currentStepKind: StepKind = stepSequence[step - 1] ?? stepSequence[stepSequence.length - 1];

  // A special fee is never hidden (owner, 12 Nov 2026): on the overview the
  // fee comes from special_fee_quote for the answers on screen, read again
  // 400 ms after any of them change. The last answer stays while a read runs;
  // a failed read keeps the normal fee.
  // instalments (prompt 65): 2 for a two-part fee (special_fee_quote), else 1.
  const [feeQuote, setFeeQuote] = useState<(SpecialFeeInfo & { instalments?: number; label?: string | null }) | null>(null);
  const quoteConfId = conference?.id ?? null;
  const quoteAppId = existingApp?.id ?? null;
  const quoteCommittees = preferences.map(p => p.committeeId).join(',');
  const quoteAnswers = JSON.stringify(customAnswers);
  useEffect(() => {
    if (currentStepKind !== 'overview' || !quoteConfId) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const client = session ? getAuthedClient(session.access_token) : anonSupabase;
          const { data, error } = await client.rpc('special_fee_quote', {
            p_conference_id: quoteConfId,
            p_role: role,
            p_answers: JSON.parse(quoteAnswers),
            p_level: experienceLevel || null,
            p_committee_ids: quoteCommittees ? quoteCommittees.split(',') : [],
            p_society_id: selectedSocietyId || null,
            p_application_id: quoteAppId,
          });
          if (cancelled || error) return;
          const d = (data ?? null) as { ok?: boolean; instalments?: unknown; label?: unknown } | null;
          if (d?.ok) {
            const info = toSpecialFeeInfo(d);
            // The special fee's own name, as the organiser typed it (prompt 90).
            const label = typeof d.label === 'string' && d.label.trim() ? d.label.trim() : null;
            setFeeQuote(info ? { ...info, instalments: Number(d.instalments ?? 1) || 1, label } : null);
          }
        } catch { /* keep the normal fee */ }
      })();
    }, 400);
    return () => { cancelled = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepKind, quoteConfId, role, quoteAnswers, experienceLevel, quoteCommittees, selectedSocietyId, quoteAppId, !!session]);

  // The whole invoice on the overview (prompt 18, owner Christian, 2 Dec 2026):
  // application_invoice_quote is a dry run of the real invoice sync, so the lines
  // it answers (the registration fee, Delegate and Advisor Tickets) are the ones
  // /pay will show. Read like special_fee_quote; signed out, nothing is read and
  // a null or failed answer draws the own ticket only, as before.
  const [invoiceQuote, setInvoiceQuote] = useState<{ kind: string; label: string; amount_cents: number; currency: string }[] | null>(null);
  const quoteNewDelegation = isInvoicingRole && !isIndependent && !selectedSocietyId;
  // Under Some the leader owes only the tickets they pay for (prompt 100).
  const quoteSpots = willPledgeSpots && !joiningLedDelegation ? (coverMode === 'some' ? payFor : (Number(spotsPledged) || 0)) : 0;
  const quoteAdvisors = willPledgeAdvisors && !joiningLedDelegation ? (Number(advisorsPledged) || 0) : 0;
  const quoteSociety = !isIndependent ? (selectedSocietyId || null) : null;
  useEffect(() => {
    if (currentStepKind !== 'overview' || !quoteConfId || !session) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const { data, error } = await getAuthedClient(session.access_token).rpc('application_invoice_quote', {
            p_conference_id: quoteConfId,
            p_role: role,
            p_society_id: quoteSociety,
            p_new_delegation: quoteNewDelegation,
            p_spots_pledged: quoteSpots,
            p_advisors_pledged: quoteAdvisors,
            p_answers: JSON.parse(quoteAnswers),
            p_level: experienceLevel || null,
            p_committee_ids: quoteCommittees ? quoteCommittees.split(',') : [],
          });
          if (cancelled || error || !Array.isArray(data)) return;
          setInvoiceQuote((data as { kind?: unknown; label?: unknown; amount_cents?: unknown; currency?: unknown }[])
            .filter(l => typeof l?.kind === 'string')
            .map(l => ({
              kind: l.kind as string,
              label: typeof l.label === 'string' ? l.label : '',
              amount_cents: Number(l.amount_cents) || 0,
              currency: typeof l.currency === 'string' ? l.currency : '',
            })));
        } catch { /* the own ticket only */ }
      })();
    }, 400);
    return () => { cancelled = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentStepKind, quoteConfId, role, quoteSociety, quoteNewDelegation, quoteSpots, quoteAdvisors, quoteAnswers, experienceLevel, quoteCommittees, !!session]);

  // A role switch mid-flow means a different question set (different pages),
  // so any in-progress section pagination is stale — start over. Forward/back
  // step transitions into Experience reset the page themselves, right beside
  // the setStep call (see advanceStep and the Overview "back" button), so
  // handleSubmit's targeted redirect to the page holding a missing answer
  // isn't immediately clobbered by a separate effect.
  useEffect(() => {
    setQuestionPage(0);
  }, [role]);

  // The sign-in href for a guest who needs to authenticate before Submit —
  // built once here and reused by the "Sign in and submit" button on
  // Overview (Option A no longer redirects on load, see the effect below).
  const buildSignInReturn = useCallback((): string => {
    // Round-trip the WHOLE query string, not just ?role. Rebuilding it as
    // `?role=${role}` dropped ?delegationInvite=<token> (an invited delegate
    // who had to sign in lost their invite and landed in the generic flow)
    // and ?edit=1 (an edit link bounced back as a fresh application).
    const query = searchParams.toString();
    return `/conferences/${slug}/apply?${query || `role=${role}`}`;
  }, [searchParams, slug, role]);

  // ── Auth gate + fetch
  useEffect(() => {
    if (authLoading) return;
    fetchAll();
  // Keyed on the USER ID, never the session or its token (11 Oct 2026). The
  // token changes about once an hour (TOKEN_REFRESHED), and refetching here
  // flips the whole apply flow back to its loader under someone filling in
  // the form: the "weird reload" the owner reported. The id arrives in the
  // same render as the session, so a sign-in still loads; the authed client
  // always sends the CURRENT token (supabase-auth.ts), so nothing goes stale.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, slug, role]);

  // ══ DRAFT AUTOSAVE & RESUME ═══════════════════════════════════════════
  // The apply flow saves itself to `application_drafts` as it is filled in,
  // so closing the tab, losing the laptop, or bouncing through a Stripe
  // checkout all resume where the applicant left off — including the step
  // they were on. This replaces the old localStorage snapshot entirely (see
  // the file header of src/lib/applyDraft.ts for why that key had to go).
  //
  // Never runs in edit mode: that flow prefills from the existing
  // application, and `save_application_draft` refuses outright once an
  // `applications` row exists for the same (conference, user, role).

  /** How long after the last keystroke the draft is written. */
  const DRAFT_DEBOUNCE_MS = 800;

  /** The `applications` row this submit already created, if a later step then
   *  failed and sent the applicant back to press Submit again. Pressing Submit
   *  a second time must finish the same application, never file a duplicate.
   *  Cleared only by leaving the page (a successful submit redirects). */
  const submittedAppIdRef = useRef<string | null>(null);

  /** This tab's id, so the row records which tab last wrote it. Lazily
   *  initialised once — a new one per tab is exactly the point. */
  const draftClientIdRef = useRef<string>('');
  if (!draftClientIdRef.current) draftClientIdRef.current = newDraftClientId();

  /** Optimistic-concurrency counter as this tab last saw it. 0 = no row yet. */
  const draftRevisionRef = useRef(0);
  const draftTokenRef = useRef<string | null>(null);
  /** Once true the creation gate is satisfied for good and every later change
   *  saves unconditionally — including back to empty. */
  const draftExistsRef = useRef(false);
  /** Render mirror of draftExistsRef. The ref is read inside the saver and
   *  must not trigger a render there, but the "discard application" escape
   *  hatch at the top of the flow only exists once a row really does — so it
   *  needs a state companion. Set wherever draftExistsRef is. */
  const [hasDraft, setHasDraft] = useState(false);
  /** Hard off switch: conflict, submit in flight, or a refusal we can't fix. */
  const draftOffRef = useRef(false);
  const draftInFlightRef = useRef(false);
  const draftPendingRef = useRef(false);
  const draftFingerprintRef = useRef<string | null>(null);
  /** Set by the pagehide save, which cannot read back the revision it wrote. */
  const draftRevisionUnknownRef = useRef(false);
  const draftLoadStartedRef = useRef(false);
  /** A delegation invite token carried by the draft rather than the URL. */
  const draftInviteTokenRef = useRef<string | null>(null);
  /** Restore has been attempted — autosave stays shut until it has, or a
   *  first empty render would race the restore and save over the draft. */
  const [draftReady, setDraftReady] = useState(false);
  /** Another tab owns this draft. We stop saving and say so — see below. */
  const [draftConflict, setDraftConflict] = useState(false);
  /** Two-stage confirm for the "discard application" control. Armed only by
   *  an explicit click, exactly like /drafts/[token]: deleting somebody's
   *  half-written application must never be one stray tap away. */
  const [discardArmed, setDiscardArmed] = useState(false);
  /** "Application in progress": a saved draft past step 1 was found on
   *  arrival. Nothing is restored (and nothing autosaves) until the applicant
   *  picks Continue or Start again (ResumeDraftDialog.tsx). */
  const [resumePrompt, setResumePrompt] = useState<
    | { kind: 'server'; row: ApplyDraftRow }
    | { kind: 'guest'; answers: GuestApplyAnswers; step: number; savedAt: number }
    | null
  >(null);
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState('');

  const draftAnswers: ApplyDraftAnswers = {
    isIndependent,
    societyInput,
    selectedSocietyId,
    invitedSocietyId,
    inviteSocietyName,
    delegationInviteToken: delegationInviteToken ?? draftInviteTokenRef.current,
    willPledgeSpots,
    coverMode,
    spotsPledged,
    willPledgeAdvisors,
    advisorsPledged,
    preferences,
    experienceEntries,
    experienceLevel,
    customAnswers,
    questionPage,
    voucherCode,
    newDelegation,
  };
  const draftFingerprint = fingerprintDraft(draftAnswers, step);

  const draftEnabled =
    !isEditMode && !authLoading && !loading && !draftConflict &&
    !!session && !!conference && !conference.external_apply_url && !!user && !existingApp && !previewing;

  // The guest equivalent, for a signed-out visitor. Separate mechanism from
  // the server draft above (see guestApplyDraft.ts) — the two must never both
  // be writing for the same person, so this deliberately keeps its own !user.
  const guestDraftEnabled = !isEditMode && !authLoading && !loading && !user && !!conference && !conference.external_apply_url && !previewing;

  // The listing's committee as the 1st preference, once, only while the
  // ranking is empty and after any draft restore has settled.
  const prefillListingCommittee = useCallback((c: CommitteeOption) => {
    setPreferences(prev => (prev.length > 0 ? prev : [{ committeeId: c.id, committeeName: c.name, countryCode: '', countryName: '' }]));
  }, []);
  // Answers given signed out on /jobs: claimed once signed in and applied (ListingApplyLine.tsx).
  const listingClaim = useListingClaim(applyListing, { signedIn: !!user, hasApplication: !!existingApp });
  useListingCommitteePrefill(applyListing, {
    ready: !authLoading && !loading && (!draftEnabled || draftReady),
    enabled: showPreferenceStep && committeesOnly && !isEditMode && !hasDraft,
    committees,
    prefillIfEmpty: prefillListingCommittee,
  });

  // Live mirrors for the saver, which is called from event listeners and from
  // async continuations and must never read a stale closure. Declared BEFORE
  // the flush effects so it has already run for this commit when they fire.
  const draftStateRef = useRef<{ answers: ApplyDraftAnswers; step: number } | null>(null);
  const draftEnabledRef = useRef(false);
  const draftCtxRef = useRef<{ token: string; conferenceId: string; userId: string; role: string } | null>(null);
  useEffect(() => {
    draftStateRef.current = { answers: draftAnswers, step };
    // Belt-and-braces: draftEnabled already folds in !previewing, but the
    // draft system must never write in preview under any circumstance.
    draftEnabledRef.current = draftEnabled && !previewing;
    draftCtxRef.current = session && conference && user
      ? { token: session.access_token, conferenceId: conference.id, userId: user.id, role }
      : null;
  });

  /**
   * Write the draft now. Reads everything from refs, so it is safe to call
   * from a listener registered once, and safe to leave stale in a closure.
   * Fire-and-forget by contract (AGENTS.md RULE 5) — the only callers that
   * await it are the ones about to navigate away to a payment provider.
   */
  const saveDraftNow = useCallback(async () => {
    if (draftOffRef.current || !draftEnabledRef.current) return;
    if (draftInFlightRef.current) { draftPendingRef.current = true; return; }
    const ctx = draftCtxRef.current;
    if (!ctx) return;

    draftInFlightRef.current = true;
    try {
      // A teardown save (pagehide) fired blind and never told us the revision
      // it produced. The page is evidently back — re-sync before writing, or
      // every later save would present a revision one behind and self-conflict.
      if (draftRevisionUnknownRef.current) {
        const sync = await resyncDraftRevision(getAuthedClient(ctx.token), {
          conferenceId: ctx.conferenceId, userId: ctx.userId, role: ctx.role,
          clientId: draftClientIdRef.current,
        });
        if (sync.status === 'error') return; // try again on the next change
        if (sync.status === 'conflict') {
          // Someone else's tab owns the row now — genuinely not ours to write.
          draftOffRef.current = true;
          setDraftConflict(true);
          return;
        }
        draftRevisionUnknownRef.current = false;
        if (sync.status === 'gone') {
          draftExistsRef.current = false;
          setHasDraft(false);
          draftRevisionRef.current = 0;
        } else {
          draftRevisionRef.current = sync.revision;
        }
      }

      // Coalesce: anything typed while a save was in flight is picked up here
      // rather than by recursing, so a fast typist can't stack up requests.
      for (;;) {
        draftPendingRef.current = false;
        const snap = draftStateRef.current;
        if (!snap) return;
        const print = fingerprintDraft(snap.answers, snap.step);
        // Nothing actually changed since the last write.
        if (print === draftFingerprintRef.current) return;
        // THE CREATION GATE. Opening /apply and walking away must not create
        // a draft row — otherwise the applicant gets reminder emails about an
        // application they never began. Only creation is gated; once the row
        // exists, saving back to empty is a real, persisted act.
        if (!draftExistsRef.current && !draftHasContent(snap.answers, snap.step)) return;

        draftFingerprintRef.current = print;
        const res = await saveApplyDraft(getAuthedClient(ctx.token), {
          conferenceId: ctx.conferenceId,
          role: ctx.role,
          answers: snap.answers,
          step: snap.step,
          revision: draftRevisionRef.current,
          clientId: draftClientIdRef.current,
        });

        if (res.ok) {
          draftExistsRef.current = true;
          setHasDraft(true);
          draftRevisionRef.current = res.revision;
          if (draftPendingRef.current && !draftOffRef.current) continue;
          return;
        }

        // Failed — forget the fingerprint so the next change retries.
        draftFingerprintRef.current = null;
        if (res.conflict) {
          // ANOTHER TAB HAS WRITTEN THIS DRAFT. Re-saving with the fresh
          // revision would be last-write-wins, which silently eats whatever
          // was typed in the other tab with nothing on screen to notice it
          // by. Stop, and tell the applicant instead.
          draftOffRef.current = true;
          setDraftConflict(true);
          return;
        }
        // Permanent refusals: retrying can only fail the same way.
        if (res.reason === 'already_applied' || res.reason === 'unauthenticated'
          || res.reason === 'invalid_role' || res.reason === 'no_conference') {
          draftOffRef.current = true;
        }
        return; // transient (network) — the next change tries again
      }
    } finally {
      draftInFlightRef.current = false;
    }
  }, []);

  // ── Resume. Waits for the same auth/load gate the rest of the flow uses,
  // so roleConfig/committees are already in place and totalSteps is final.
  useEffect(() => {
    if (isEditMode || authLoading || loading) return;
    if (!session || !conference || !user || conference.external_apply_url) return;
    // An applicant who already has an application for this role sees the
    // "already applied" screen; there is nothing to resume into.
    if (existingApp) return;
    // Preview always starts on a clean step 1 — never resumes a real draft.
    if (previewing) return;
    if (draftLoadStartedRef.current) return; // also guards StrictMode's double effect
    draftLoadStartedRef.current = true;

    let cancelled = false;
    (async () => {
      // ADOPTION STEP. A guest draft from before signing in, if there is one,
      // is reconciled with the server BEFORE the ordinary load a few lines
      // below — which this can skip entirely in the common case. See
      // guestApplyDraft.ts's file header for the full reasoning.
      const guestRow = loadGuestDraft(slug, role);
      if (guestRow) {
        const client = getAuthedClient(session.access_token);
        const guestAsFull: ApplyDraftAnswers = {
          ...guestRow.answers,
          delegationInviteToken: draftInviteTokenRef.current ?? delegationInviteToken ?? null,
        };
        // Presenting revision 0 both creates the row when none exists yet
        // (the common case — a brand-new account cannot have a server
        // draft) AND, for free, tells us whether one already did: an
        // existing row with a real revision refuses this as a conflict.
        const attempt = await saveApplyDraft(client, {
          conferenceId: conference.id,
          role,
          answers: guestAsFull,
          step: guestRow.step,
          revision: 0,
          clientId: draftClientIdRef.current,
        });
        if (cancelled) { draftLoadStartedRef.current = false; return; }

        if (attempt.ok) {
          // No server draft existed. Silent adopt: the guest draft IS the
          // server draft now, and the guest key is gone because it has
          // genuinely moved, not because it was discarded.
          clearGuestDraft(slug, role);
          applyGuestAnswers(guestRow.answers, guestRow.step);
          const clampedStep = Math.min(Math.max(1, Math.trunc(guestRow.step) || 1), totalSteps);
          draftRevisionRef.current = attempt.revision;
          draftExistsRef.current = true;
          setHasDraft(true);
          draftFingerprintRef.current = fingerprintDraft(guestAsFull, clampedStep);
          refreshCredits();
          setDraftReady(true);
          return;
        }

        if (attempt.conflict) {
          // COLLISION: a server draft already exists. The conflict response
          // only carries a revision, not the content, so it has to be loaded
          // — the one case this effect still calls loadApplyDraft with a
          // guest draft present — and the applicant chooses, rather than
          // either copy being picked for them or silently overwritten.
          const serverRow = await loadApplyDraft(client, conference.id, user.id, role);
          if (cancelled) { draftLoadStartedRef.current = false; return; }
          if (serverRow) {
            // Prompt 11 (1 Dec 2026): no choice up front. The answers they
            // just filled in are kept quietly, and one small line offers the
            // older saved draft for 15 seconds (keptGuestNotice).
            keepGuestOverServer({ guestAnswers: guestRow.answers, guestStep: guestRow.step, serverRow });
            return;
          }
          // The server draft vanished between the conflict and this read —
          // fall through to the ordinary load below, which will find nothing.
        }
        // Any other refusal — including 'already_applied', when an
        // `applications` row already exists for this (conference, user,
        // role) — leaves the guest key in place and falls through to the
        // ordinary load below, on purpose: a later prompt needs that key to
        // still exist so it can offer these answers as an edit to the
        // application that already exists.
      }

      const row = await loadApplyDraft(getAuthedClient(session.access_token), conference.id, user.id, role);
      if (cancelled) { draftLoadStartedRef.current = false; return; }
      if (row) {
        // Past step 1, ask first (unless this is the checkout round trip
        // coming straight back). draftReady stays false until they choose.
        if (draftWorthResumePrompt(row.step) && !consumeApplyCheckoutRoundTrip(slug, role)) {
          setResumePrompt({ kind: 'server', row });
          return;
        }
        restoreServerDraft(row);
      }
      setDraftReady(true);
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode, authLoading, loading, conference?.id, user?.id, role, existingApp, totalSteps]);

  /** Keeps only preferences whose committee is still offered; says so on the
   *  preferences step when one was dropped. */
  function offeredPreferences(list: Preference[]): Preference[] {
    const offered = committeesRef.current;
    if (offered.length === 0) return list;
    const kept = list.filter(p => offered.some(c => c.id === p.committeeId));
    if (kept.length !== list.length) setPrefError(PREF_COMMITTEE_GONE);
    return kept;
  }

  /** Puts a server draft back into the form and takes over its bookkeeping:
   *  what the resume always did, now also run by the prompt's Continue. */
  function restoreServerDraft(row: ApplyDraftRow) {
    const a = row.answers;
    setIsIndependent(a.isIndependent);
    setSocietyInput(a.societyInput);
    setSelectedSocietyId(a.selectedSocietyId);
    setNewDelegation(normalizeNewDelegation(a.newDelegation));
    reapplyDelegationParam();
    if (a.invitedSocietyId) setInvitedSocietyId(a.invitedSocietyId);
    if (a.inviteSocietyName) setInviteSocietyName(a.inviteSocietyName);
    if (a.delegationInviteToken) draftInviteTokenRef.current = a.delegationInviteToken;
    reapplyInvite(a);
    setWillPledgeSpots(a.willPledgeSpots);
    setCoverMode(a.coverMode ?? (a.willPledgeSpots === null ? null : a.willPledgeSpots ? 'all' : 'none'));
    setSpotsPledged(a.spotsPledged);
    setWillPledgeAdvisors(a.willPledgeAdvisors ?? (role === 'faculty-advisor' ? false : null));
    setAdvisorsPledged(a.advisorsPledged);
    setPreferences(offeredPreferences(a.preferences));
    setExperienceEntries(a.experienceEntries ?? []);
    setExperienceLevel(a.experienceLevel);
    setCustomAnswers(a.customAnswers);
    setQuestionPage(a.questionPage);
    // The voucher CODE is restored; the resolved discount deliberately is
    // not (it may have expired or been revoked meanwhile) — the applicant
    // re-applies it on Overview and validation runs again.
    setVoucherCode(a.voucherCode);

    // CLAMP THE STEP. The step sequence is derived per role and per
    // conference config, so an organiser turning custom questions off
    // between save and resume SHORTENS it. Restoring the saved number
    // blind would leave `step` past the end of stepSequence, and the
    // wizard would render the wrong stage under a "Step 6 of 5" rail
    // with a back button walking through phantom steps.
    const restoredStep = Math.min(Math.max(1, Math.trunc(row.step) || 1), totalSteps);
    setStep(restoredStep);

    draftRevisionRef.current = row.revision;
    draftTokenRef.current = row.discardToken;
    draftExistsRef.current = true;
    setHasDraft(true);
    // Treat what we just restored as already-saved, so simply resuming
    // does not immediately burn a revision (which would hand a spurious
    // conflict to a second tab that had not been touched).
    draftFingerprintRef.current = fingerprintDraft(a, restoredStep);
    // A credits round trip may have just topped up their balance.
    refreshCredits();
  }

  /** Continue in the "Application in progress" prompt. */
  function handleResumeContinue() {
    const p = resumePrompt;
    if (!p) return;
    if (p.kind === 'server') {
      restoreServerDraft(p.row);
      setDraftReady(true);
    } else {
      applyGuestAnswers(p.answers, p.step);
    }
    setResumePrompt(null);
  }

  /** Start again in the prompt (already confirmed inline). Clears the saved
   *  draft through the same RPC every other discard uses, then leaves the
   *  form on step 1 with only the account basics. Resolves to a sentence
   *  when the draft could not be cleared, so the dialog can say so. */
  async function handleResumeStartAgain(): Promise<string | null> {
    const p = resumePrompt;
    if (!p) return null;
    if (p.kind === 'guest') {
      clearGuestDraft(slug, role);
      setResumePrompt(null);
      return null;
    }
    if (!conference || !user) return 'Something went wrong. Please refresh the page and try again.';
    const failed = 'We could not clear your saved answers. Please try again.';
    let deleted = false;
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return 'Your session has expired. Please refresh and sign in again.';
      deleted = await discardApplyDraft(supabase, {
        conferenceId: conference.id,
        userId: user.id,
        role,
        token: p.row.discardToken,
      });
    } catch (err) {
      return friendlyError(err, failed);
    }
    if (!deleted) return failed;
    clearGuestDraft(slug, role);
    draftRevisionRef.current = 0;
    draftTokenRef.current = null;
    draftExistsRef.current = false;
    setHasDraft(false);
    draftFingerprintRef.current = null;
    notifyDraftsChanged();
    setResumePrompt(null);
    setDraftReady(true);
    return null;
  }

  // One draft per person: once this role's draft exists, the applicant's
  // drafts for the conference's other roles go (once per visit).
  const otherDraftsClearedRef = useRef(false);
  useEffect(() => {
    if (!hasDraft || otherDraftsClearedRef.current || !conference || !user) return;
    otherDraftsClearedRef.current = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const removed = await discardOtherRoleDrafts(supabase, { conferenceId: conference.id, userId: user.id, keepRole: role });
      if (removed > 0) notifyDraftsChanged();
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasDraft, conference?.id, user?.id, role]);

  /** Delete in the prompt: clear the saved draft and leave the form. */
  async function handleResumeDelete(): Promise<string | null> {
    const failure = await handleResumeStartAgain();
    if (failure) return failure;
    router.push(`/conferences/${slug}`);
    return null;
  }

  // ── Debounced save on any tracked answer change.
  useEffect(() => {
    if (!draftEnabled || !draftReady) return;
    if (draftFingerprint === draftFingerprintRef.current) return;
    const t = setTimeout(() => { void saveDraftNow(); }, DRAFT_DEBOUNCE_MS);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftFingerprint, draftEnabled, draftReady]);

  // ── Immediate flush on a step transition. A step change is the moment the
  // applicant is most likely to leave, and it is never a keystroke, so there
  // is nothing to debounce.
  useEffect(() => {
    if (!draftEnabled || !draftReady) return;
    void saveDraftNow();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, draftEnabled, draftReady]);

  // ── Immediate flush when the tab is hidden or torn down.
  //
  // The two events need DIFFERENT saves. On `visibilitychange → hidden` the
  // page is still alive (they switched tabs, or locked the phone), so the
  // ordinary save runs and reads its own revision back. On `pagehide` the
  // document is being destroyed and an ordinary fetch loses the race — closing
  // the tab straight after a keystroke dropped it outright when measured — so
  // that one goes out `keepalive`, blind, and marks the revision unknown.
  useEffect(() => {
    if (!draftEnabled || !draftReady) return;

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void saveDraftNow();
    };

    const onPageHide = () => {
      if (draftOffRef.current || !draftEnabledRef.current) return;
      const snap = draftStateRef.current;
      const ctx = draftCtxRef.current;
      if (!snap || !ctx) return;
      // Same two gates the ordinary save applies: nothing new to write, and
      // never CREATE a row for someone who only opened the page.
      if (fingerprintDraft(snap.answers, snap.step) === draftFingerprintRef.current) return;
      if (!draftExistsRef.current && !draftHasContent(snap.answers, snap.step)) return;
      draftRevisionUnknownRef.current = true;
      saveApplyDraftOnTeardown(ctx.token, {
        conferenceId: ctx.conferenceId,
        role: ctx.role,
        answers: snap.answers,
        step: snap.step,
        revision: draftRevisionRef.current,
        clientId: draftClientIdRef.current,
      });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftEnabled, draftReady]);

  // ══ GUEST DRAFT (signed-out visitors only) ═══════════════════════════════
  // See src/lib/guestApplyDraft.ts's file header for why this exists and what
  // it deliberately does not store. Independent of the server draft above —
  // a plain localStorage write is synchronous, so there is no revision or
  // conflict story to carry, and it is NEVER restored automatically: it is
  // offered, and the visitor chooses (also explained in that file's header).

  const guestDraftAnswers: GuestApplyAnswers = {
    isIndependent,
    societyInput,
    selectedSocietyId,
    invitedSocietyId,
    inviteSocietyName,
    willPledgeSpots,
    coverMode,
    spotsPledged,
    willPledgeAdvisors,
    advisorsPledged,
    preferences,
    experienceEntries,
    experienceLevel,
    customAnswers,
    questionPage,
    voucherCode,
    newDelegation,
  };
  const guestDraftFingerprint = JSON.stringify({ answers: guestDraftAnswers, step });

  /** Guest autosave stays off while the resume prompt is open, or the empty
   *  form behind it would overwrite the draft being offered. */
  const guestAutosaveOn = guestDraftEnabled && resumePrompt === null;
  const guestDraftStateRef = useRef<{ answers: GuestApplyAnswers; step: number } | null>(null);
  const guestDraftEnabledRef = useRef(false);
  useEffect(() => {
    guestDraftStateRef.current = { answers: guestDraftAnswers, step };
    // Belt-and-braces, same reasoning as the server draft above: never write
    // in preview under any circumstance.
    guestDraftEnabledRef.current = guestAutosaveOn && !previewing;
  });

  // ── Debounced save, same cadence as the server draft.
  useEffect(() => {
    if (!guestAutosaveOn) return;
    const t = setTimeout(() => { saveGuestDraft(slug, role, guestDraftAnswers, step); }, DRAFT_DEBOUNCE_MS);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestDraftFingerprint, guestAutosaveOn, slug, role]);

  // ── Flush on teardown. A plain localStorage write is synchronous and
  // survives pagehide on its own — no keepalive fetch trick needed here.
  useEffect(() => {
    if (!guestAutosaveOn) return;
    const onPageHide = () => {
      if (!guestDraftEnabledRef.current) return;
      const snap = guestDraftStateRef.current;
      if (!snap) return;
      saveGuestDraft(slug, role, snap.answers, snap.step);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [guestAutosaveOn, slug, role]);

  /** Applies a saved set of guest (or adopted) answers exactly the way the
   *  server draft's own resume does, including the same step clamp. Shared by
   *  the restore-offer card below and by sign-in adoption further down. */
  const applyGuestAnswers = useCallback((a: GuestApplyAnswers, savedStep: number) => {
    setIsIndependent(a.isIndependent);
    setSocietyInput(a.societyInput);
    setSelectedSocietyId(a.selectedSocietyId);
    setNewDelegation(normalizeNewDelegation(a.newDelegation));
    reapplyDelegationParam();
    if (a.invitedSocietyId) setInvitedSocietyId(a.invitedSocietyId);
    if (a.inviteSocietyName) setInviteSocietyName(a.inviteSocietyName);
    reapplyInvite(a);
    setWillPledgeSpots(a.willPledgeSpots);
    setCoverMode(a.coverMode ?? (a.willPledgeSpots === null ? null : a.willPledgeSpots ? 'all' : 'none'));
    setSpotsPledged(a.spotsPledged);
    setWillPledgeAdvisors(a.willPledgeAdvisors ?? (role === 'faculty-advisor' ? false : null));
    setAdvisorsPledged(a.advisorsPledged);
    setPreferences(offeredPreferences(a.preferences));
    setExperienceEntries(a.experienceEntries ?? []);
    setExperienceLevel(a.experienceLevel);
    setCustomAnswers(a.customAnswers);
    setQuestionPage(a.questionPage);
    // The voucher CODE only — see guestApplyDraft.ts's header.
    setVoucherCode(a.voucherCode);
    setStep(Math.min(Math.max(1, Math.trunc(savedStep) || 1), totalSteps));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalSteps]);

  /** "Keep my existing application" on the post-sign-in offer screen
   *  (case one, below) was pressed: the guest draft for this (slug, role)
   *  is already cleared, and this is what makes the plain "already
   *  applied" wall take over instead of the offer re-appearing. */
  const [guestOfferDismissed, setGuestOfferDismissed] = useState(false);

  /** A guest draft was found on arrival. Offered, never applied automatically
   *  — see the file header on WHY. Checked once per mount. */
  const [guestDraftOffer, setGuestDraftOffer] = useState<{ answers: GuestApplyAnswers; step: number } | null>(null);
  const guestDraftOfferCheckedRef = useRef(false);
  useEffect(() => {
    if (!guestDraftEnabled) return;
    if (guestDraftOfferCheckedRef.current) return;
    guestDraftOfferCheckedRef.current = true;
    const row = loadGuestDraft(slug, role);
    if (!row) return;
    // Past step 1: the "Application in progress" prompt. On step 1: the
    // quieter card below, as before.
    if (draftWorthResumePrompt(row.step)) {
      setResumePrompt({ kind: 'guest', answers: row.answers, step: row.step, savedAt: row.savedAt });
    } else {
      setGuestDraftOffer({ answers: row.answers, step: row.step });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestDraftEnabled, slug, role]);

  function handleContinueGuestDraft() {
    if (!guestDraftOffer) return;
    applyGuestAnswers(guestDraftOffer.answers, guestDraftOffer.step);
    setGuestDraftOffer(null);
  }

  function handleStartFreshGuestDraft() {
    clearGuestDraft(slug, role);
    setGuestDraftOffer(null);
  }

  /** The rare case: an account already has a server draft AND this browser
   *  also has a guest draft from before signing in. Since prompt 11 (1 Dec
   *  2026) nobody is asked up front: keepGuestOverServer keeps what they just
   *  filled in and handleUseOlderDraft brings the saved draft back.
   *  finishGuestCollision does the draft bookkeeping the resume effect would
   *  otherwise have set up. */
  function finishGuestCollision(fingerprint: string, revision: number, discardToken: string | null) {
    draftRevisionRef.current = revision;
    draftTokenRef.current = discardToken;
    draftExistsRef.current = true;
    setHasDraft(true);
    draftFingerprintRef.current = fingerprint;
    refreshCredits();
    setDraftReady(true);
  }

  /** After a quiet keep (prompt 11): the line at the top of the form, "We
   *  kept the answers you just filled in." with "Use my older saved draft".
   *  Shown for 15 seconds or until the applicant moves to another step. */
  const [keptGuestNotice, setKeptGuestNotice] = useState<{ serverRow: ApplyDraftRow; step: number } | null>(null);
  useEffect(() => {
    if (!keptGuestNotice) return;
    const t = window.setTimeout(() => setKeptGuestNotice(null), 15_000);
    return () => window.clearTimeout(t);
  }, [keptGuestNotice]);

  /** "Use my older saved draft": what "Use my saved draft" did. The older
   *  answers are applied and the autosave writes them over the kept copy
   *  (its fingerprint changes, its revision is the one the keep returned). */
  function handleUseOlderDraft() {
    if (!keptGuestNotice) return;
    const { serverRow } = keptGuestNotice;
    applyGuestAnswers(serverRow.answers, serverRow.step);
    if (serverRow.answers.delegationInviteToken) draftInviteTokenRef.current = serverRow.answers.delegationInviteToken;
    setKeptGuestNotice(null);
  }

  function keepGuestOverServer(collision: { guestAnswers: GuestApplyAnswers; guestStep: number; serverRow: ApplyDraftRow }) {
    if (!conference || !session) return;
    const { guestAnswers, guestStep, serverRow } = collision;
    applyGuestAnswers(guestAnswers, guestStep);
    const fullAnswers: ApplyDraftAnswers = {
      ...guestAnswers,
      delegationInviteToken: draftInviteTokenRef.current ?? delegationInviteToken ?? null,
    };
    const clampedStep = Math.min(Math.max(1, Math.trunc(guestStep) || 1), totalSteps);
    const client = getAuthedClient(session.access_token);
    void (async () => {
      // What they just filled in wins, so overwriting the server draft is
      // deliberate: presenting ITS revision (from the collision) so the
      // write actually lands rather than conflicting again.
      const res = await saveApplyDraft(client, {
        conferenceId: conference.id,
        role,
        answers: fullAnswers,
        step: guestStep,
        revision: serverRow.revision,
        clientId: draftClientIdRef.current,
      });
      if (res.ok) {
        finishGuestCollision(fingerprintDraft(fullAnswers, clampedStep), res.revision, serverRow.discardToken);
        setKeptGuestNotice({ serverRow, step: clampedStep });
      } else {
        // Someone else wrote the server draft between the collision and this
        // explicit choice — vanishingly unlikely. Fall back to its current
        // copy rather than leaving the applicant stuck on neither.
        applyGuestAnswers(serverRow.answers, serverRow.step);
        finishGuestCollision(fingerprintDraft(serverRow.answers, clampedStep), serverRow.revision, serverRow.discardToken);
      }
      clearGuestDraft(slug, role);
    })();
  }

  /** "Sign in and submit" on Overview, for a signed-out visitor. Saves
   *  synchronously before the sign-in pop-up opens, so nothing can be lost. */
  function goSignIn() {
    saveGuestDraft(slug, role, guestDraftAnswers, step);
    // The auth pop-up opens over the form (src/lib/authModal.ts); `apply`
    // gives it the "carry on with your application" line. Closing it leaves
    // the form exactly as it was.
    openAuth({ next: buildSignInReturn(), apply: true });
  }

  /** Drop the draft row once the application it drafted actually exists (or
   *  has been withdrawn). Turns autosave off first so an in-flight debounce
   *  can never resurrect what we just deleted. */
  async function discardDraft(client: ReturnType<typeof getAuthedClient>): Promise<boolean> {
    draftOffRef.current = true;
    if (!conference || !user) return false;
    let deleted = false;
    try {
      deleted = await discardApplyDraft(client, {
        conferenceId: conference.id,
        userId: user.id,
        role,
        token: draftTokenRef.current,
      });
    } catch { /* the application is in; a lingering draft must not block the redirect */ }
    if (deleted) {
      draftExistsRef.current = false;
      draftRevisionRef.current = 0;
      setHasDraft(false);
    }
    /* Tell the profile badge the count moved. Every caller redirects straight
       after this, and the route change remounts SiteNav — so the badge already
       corrected itself by accident. Announcing it explicitly makes that a
       guarantee rather than a side effect of how we happen to navigate today. */
    notifyDraftsChanged();
    /* The submit/withdraw callers ignore this: for them the application row
       already exists, so a stranded draft is untidy rather than harmful, and
       autosave must stay off regardless. Only the explicit "discard
       application" control below acts on a false. */
    return deleted;
  }

  /**
   * The explicit escape hatch at the top of the flow. Same delete path as
   * every other caller — never a direct `.delete()` on `application_drafts`,
   * which `discard_application_draft` exists precisely to keep off the client.
   *
   * Uses a FRESH client: an applicant who left this tab open for an hour has
   * an expired access token, and the RPC's ownership check would come back
   * `unauthenticated` and read to them as an unexplained failure.
   */
  async function handleDiscardApplication() {
    if (discarding) return;
    setDiscarding(true);
    setDiscardError('');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setDiscarding(false);
      setDiscardError('Your session has expired. Please refresh and sign in again.');
      return;
    }
    const deleted = await discardDraft(supabase);
    if (deleted) {
      setDiscardArmed(false);
      router.push(`/conferences/${slug}`);
      return;
    }
    // Nothing was deleted. discardDraft has already shut autosave off, so put
    // it back on: whatever they type from here must keep saving.
    draftOffRef.current = false;
    draftFingerprintRef.current = null;
    setDiscarding(false);
    setDiscardError('We could not delete this draft. It may already be gone, or it is not on this account. Refresh the page and try again.');
  }

  // ── Delegation pool coverage for the Overview gate, refetched whenever the
  // anticipated society changes (independent/observer → null). The RPC tells
  // a leader the pool figures and a member only whether it covers them.
  useEffect(() => {
    if (!previewSocietyId || !session) { setPoolCovers(false); return; }
    let cancelled = false;
    const supabase = getAuthedClient(session.access_token);
    supabase.rpc('my_delegation_pool', { p_society: previewSocietyId }).then(({ data, error }) => {
      if (cancelled) return;
      const pool = (data ?? null) as { ok?: boolean; is_leader?: boolean; pool?: number; covers?: boolean } | null;
      if (error || !pool?.ok) { setPoolCovers(false); return; }
      setPoolCovers(pool.is_leader ? (pool.pool ?? 0) > 0 : pool.covers === true);
    });
    return () => { cancelled = true; };
  }, [previewSocietyId, session]);

  // After buying a credit from the Submit gate (handleSubmit, H1), the
  // application submits itself the moment the balance has been re-read, on
  // the same path as pressing Submit. The ref is set only by that gate and by
  // the need_credit backstop, and cleared here before the re-run.
  const autoSubmitRef = useRef(false);
  useEffect(() => {
    if (!autoSubmitRef.current || !canApply || submitting) return;
    autoSubmitRef.current = false;
    void handleSubmit();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creditBalance, canApply]);

  async function fetchAll() {
    // GUARD BEFORE setLoading(true), not after. The other order flipped the
    // page into its loading state and then bailed, and nothing resets it — so
    // a run that arrives before the session leaves the apply page on its
    // spinner permanently. The driving effect below had no session dependency
    // either, so nothing re-ran it once auth landed: the page simply never
    // loaded. Bailing before touching `loading` means the worst case is a
    // no-op, and the effect now re-fires when the token arrives.
    const authed = !!session;
    setLoading(true);
    const supabase = authed ? getAuthedClient(session!.access_token) : anonSupabase;

    const { data: confData } = await supabase
      .from('conferences')
      .select('id, slug, full_name, acronym, fee_amount, fee_currency, start_date, min_age, max_age, logo_url, banner_url, credits_sponsored, external_apply_url, theme, theme_draft')
      .eq('slug', slug)
      .maybeSingle();

    if (!confData?.id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setConference(confData as Conference);

    // Applications are on their own site: nothing below (roles, drafts, credits) is needed.
    if ((confData as Conference).external_apply_url) {
      setLoading(false);
      return;
    }

    // Organizer preview eligibility. Read-only, and deliberately not gated on
    // isPreview — knowing this costs nothing and keeps the check in one place.
    if (isPreview && authed) {
      const { data: isOrganizer } = await supabase.rpc('is_conference_organizer', { conf_id: confData.id });
      setCanPreview(!!isOrganizer);
    }

    const [roleRes, committeesRes, societiesRes, appRes, otherAppRes, profileRes, subRes, cvCountRes] = await Promise.all([
      supabase
        .from('application_role_configs')
        .select('*')
        .eq('conference_id', confData.id)
        .eq('role', role)
        .maybeSingle(),
      supabase
        .from('conference_committees')
        .select('id, name, abbreviation, topics, difficulty, total_slots, logo_url, committee_type')
        .eq('conference_id', confData.id)
        .order('name', { ascending: true }),
      supabase
        .from('societies')
        .select('id, name, name_normalized')
        .eq('conference_id', confData.id)
        .order('name', { ascending: true }),
      // The five reads below are user-scoped and must not be sent at all for
      // a signed-out visitor: a guest resolves to the same null-data shape
      // the real query would return for "nothing found", never an actual
      // request against a table that needs an identity it doesn't have.
      authed ? supabase
        .from('applications')
        .select('id, status, is_independent, society_id, experience_level, custom_answers, pledge_type, spots_pledged, advisors_pledged, rejection_count')
        .eq('conference_id', confData.id)
        .eq('user_id', user!.id)
        .eq('role', role)
        .maybeSingle() : Promise.resolve({ data: null }),
      // One-active-application-per-conference check: any OTHER role this
      // user already holds an active application under, at this same
      // conference. Rejected/withdrawn are excluded on purpose (#1 — they
      // don't count, so a rejected applicant can still apply fresh under a
      // different role). Not .maybeSingle(): nothing here guarantees a
      // single row today, and this must never throw.
      authed ? supabase
        .from('applications')
        .select('id, role, status')
        .eq('conference_id', confData.id)
        .eq('user_id', user!.id)
        .neq('role', role)
        .in('status', ['submitted', 'accepted', 'assigned', 'checked-in']) : Promise.resolve({ data: null }),
      authed ? supabase
        .from('profiles')
        .select('nationality, date_of_birth, is_ambassador, unlimited_conferences_remaining, mun_experience_level')
        .eq('id', user!.id)
        .maybeSingle() : Promise.resolve({ data: null }),
      // Personal Gavelling Unlimited subscription: owner_user_id = the
      // applicant, conference_id NULL (never conference-scoped), active/
      // trialing and not expired. Drives has_active_subscription below,
      // recorded as fee_waiver_source for reporting — the conference fee
      // itself carries no Gavelling surcharge regardless.
      authed ? supabase
        .from('subscriptions')
        .select('plan, status, current_period_end')
        .eq('owner_user_id', user!.id)
        .is('conference_id', null)
        .in('status', ['active', 'trialing'])
        .or(`current_period_end.is.null,current_period_end.gt.${new Date().toISOString()}`)
        .limit(1)
        .maybeSingle() : Promise.resolve({ data: null }),
      // MUN CV entry count — the applicant's rank is derived from this (same
      // source the CV page uses: entries.length → experienceProgress). head+
      // count avoids pulling any rows.
      authed ? supabase
        .from('mun_cv_entries')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id) : Promise.resolve({ data: null, count: null, error: null }),
    ]);

    const committeesData = (committeesRes.data as CommitteeOption[]) ?? [];
    const societiesData = (societiesRes.data as Society[]) ?? [];
    const appData = (appRes.data as ExistingApp) ?? null;
    const otherAppData = (otherAppRes.data as OtherActiveApp[] | null) ?? [];

    setRoleConfig((roleRes.data as RoleConfig) ?? null);
    setCommittees(committeesData);
    committeesRef.current = committeesData;
    setSocieties(societiesData);
    setExistingApp(appData);
    setOtherRoleApps(otherAppData);
    const prof = profileRes.data as { nationality: string | null; date_of_birth: string | null; is_ambassador: boolean; unlimited_conferences_remaining: number; mun_experience_level: string | null } | null;
    const sub = subRes.data as { plan: string; status: string; current_period_end: string | null } | null;
    setMyNationality(prof?.nationality ?? null);
    setMyDob(prof?.date_of_birth ?? null);
    // Prefill the wall with whichever half they already have, so someone who
    // is only missing one field is never asked to retype the other.
    setNatInput(prof?.nationality ?? '');
    setDobInput(prof?.date_of_birth ?? '');
    setFinanceProfile({
      is_ambassador: prof?.is_ambassador ?? false,
      unlimited_conferences_remaining: prof?.unlimited_conferences_remaining ?? 0,
      has_active_subscription: !!sub,
      subscription_plan: sub?.plan ?? null,
      subscription_period_end: sub?.current_period_end ?? null,
    });

    // Auto-derive the MUN rank from the applicant's CV. We derive from the live
    // CV count (experienceProgress) rather than trusting the mirrored
    // profiles.mun_experience_level, which can lag behind CV edits; the mirror
    // is used only as a fallback if the count query somehow failed.
    const cvCount = cvCountRes.count ?? 0;
    setCvEntryCount(cvCount);
    const derivedLevel = cvCountRes.error
      ? (prof?.mun_experience_level ?? experienceProgress(0).level)
      : experienceProgress(cvCount).level;
    // Feed the derived rank into the submit payload (experience_level). This is
    // the single place experienceLevel is set on load, for both fresh and edit
    // applications — the stale saved manual value is never restored anymore.
    setExperienceLevel(derivedLevel);

    // Edit mode: prefill every step from the existing application, only once
    // it's confirmed editable (rejected or submitted) — never for accepted/
    // assigned/withdrawn, those still hit the "already applied" wall below.
    if (isEditMode && appData && (appData.status === 'rejected' || appData.status === 'submitted')) {
      setIsIndependent(appData.is_independent);
      setSelectedSocietyId(appData.society_id);
      setSocietyInput(appData.society_id ? (societiesData.find(s => s.id === appData.society_id)?.name ?? '') : '');
      // pledge_type/spots_pledged only ever get set for invoicing roles
      // (head-delegate/faculty-advisor); a submitted/rejected application
      // for one of those roles always has a definitive answer already, so
      // this is a plain boolean, never the "unanswered" null state.
      if (isInvoicingRole) {
        if (appData.society_id && (appData.pledge_type === 'delegation' || (appData.advisors_pledged ?? 0) > 0)) {
          setOwnPledgedSocietyId(appData.society_id);
        }
        setWillPledgeSpots(appData.pledge_type === 'delegation');
        // The delegation's own choice of who it pays for; 'all' when that cannot be read.
        if (appData.pledge_type === 'delegation' && appData.society_id) {
          setCoverMode('all');
          void readDelegationCover(appData.society_id).then(r => setCoverMode(r.ok ? r.cover.mode : 'all'));
        } else {
          setCoverMode('none');
        }
        setSpotsPledged(appData.spots_pledged ? appData.spots_pledged : '');
        // No separate pledge_type flag for advisors — a positive count is
        // itself the "yes" answer, mirroring how it's written back (0 when
        // declined, see the insert/update payloads above).
        setWillPledgeAdvisors((appData.advisors_pledged ?? 0) > 0);
        setAdvisorsPledged(appData.advisors_pledged ? appData.advisors_pledged : '');
      }
      // NOTE: experience_level is intentionally NOT restored from the saved
      // application here — the rank is always the freshly derived one (set from
      // the CV count above), never a stale manual choice.
      setCustomAnswers(appData.custom_answers ?? {});

      const { data: prefRows } = await supabase
        .from('application_preferences')
        .select('preference_order, conference_committee_id, country_code, country_name')
        .eq('application_id', appData.id)
        .order('preference_order', { ascending: true });
      const existingPrefs = ((prefRows ?? []) as { preference_order: number; conference_committee_id: string; country_code: string | null; country_name: string | null }[])
        .map((p): Preference | null => {
          const committee = committeesData.find(c => c.id === p.conference_committee_id);
          if (!committee) return null;
          return {
            committeeId: p.conference_committee_id,
            committeeName: committee.abbreviation ?? committee.name,
            countryCode: p.country_code ?? '',
            countryName: p.country_name ?? '',
          };
        })
        .filter((p): p is Preference => p !== null);
      if (existingPrefs.length < (prefRows ?? []).length) setPrefError(PREF_COMMITTEE_GONE);
      setPreferences(existingPrefs);
    }

    // Which delegations already have a head-delegate / faculty-advisor
    // application for this conference: a leader picking one JOINS it and skips
    // the ticket step (joiningLedDelegation). A privacy-safe SECURITY DEFINER
    // RPC (returns only non-sensitive society ids; RLS would otherwise hide
    // other applicants' rows).
    supabase
      .rpc('conference_taken_society_ids', { p_conference_id: confData.id })
      .then(({ data, error }) => {
        if (error || !data) return;
        const ids = (data as Array<{ society_id?: string } | string>).map(
          (r) => (typeof r === 'string' ? r : r.society_id ?? ''),
        );
        setLedSocietyIds(new Set(ids.filter(Boolean)));
      });

    // Delegation invite: resolve the token and, when it matches THIS
    // conference, pre-select that delegation (bypassing the grayout for it).
    if (delegationInviteToken && !isEditMode && !appData) {
      const { data: inviteData } = await supabase.rpc('resolve_delegation_invite', {
        p_token: delegationInviteToken,
      });
      const invite = inviteData as
        | { ok?: boolean; society_id?: string; society_name?: string; conference_id?: string }
        | null;
      if (invite?.ok && invite.society_id && invite.conference_id === confData.id) {
        inviteRef.current = {
          id: invite.society_id,
          name: invite.society_name ?? societiesData.find(s => s.id === invite.society_id)?.name ?? '',
        };
        setInvitedSocietyId(invite.society_id);
        setInviteSocietyName(invite.society_name ?? null);
        setIsIndependent(false);
        setSelectedSocietyId(invite.society_id);
        setSocietyInput(
          invite.society_name ?? societiesData.find(s => s.id === invite.society_id)?.name ?? '',
        );
      }
    }

    // ?delegation=<id>: preselect that delegation when it is one of this
    // conference's (a stale or foreign id is ignored). An invite token wins.
    delegationParamRef.current = null;
    if (delegationParam && !delegationInviteToken && !isEditMode && !appData) {
      const hit = societiesData.find(s => s.id === delegationParam);
      if (hit) {
        delegationParamRef.current = { id: hit.id, name: hit.name };
        setIsIndependent(false);
        setSelectedSocietyId(hit.id);
        setSocietyInput(hit.name);
      }
    }

    setLoading(false);
  }

  // head-delegate / faculty-advisor always belong to a society, no independent option
  useEffect(() => {
    if (isInvoicingRole) setIsIndependent(false);
  }, [isInvoicingRole]);

  // Chairs and observers skip the society step entirely — default to
  // "independent" so society_id stays null and nothing downstream (credit
  // pool coverage, submit payload) mistakes them for part of a delegation.
  useEffect(() => {
    if (!showSocietyStep) setIsIndependent(true);
  }, [showSocietyStep]);

  // Society autocomplete
  useEffect(() => {
    if (!societyInput.trim()) {
      setSocietySuggestions([]);
      setSocietyDropdownOpen(false);
      return;
    }
    // Fuzzy, best first (./societyMatch.ts): case, accents, punctuation, word
    // order, "School" / "MUN" / "Society", acronyms and small typos no longer
    // hide a delegation that exists. Everything the old substring filter
    // found is still found.
    setSocietySuggestions(rankSocieties(societyInput, societies, { limit: 8 }).map(m => m.society));
    // Only while the applicant is in the field. Picking a row sets the input
    // too, and a restored draft sets it on load; neither should pop the list
    // open over the page.
    setSocietyDropdownOpen(typeof document !== 'undefined' && document.activeElement === societyFieldRef.current);
  }, [societyInput, societies]);

  // ── What the typed delegation name resolves to (./societyMatch.ts).
  // strictSocietyMatches: the existing delegations the name IS, by the strict
  // key (case, accents, punctuation, "and", a leading "The", a MUN phrase at
  // either end; nothing else). Exactly one = Continue adopts it, and the step
  // says so on screen before they press it. Keys are precomputed per list.
  const societyKeyIndex = useMemo(
    () => societies.map(s => ({ society: s, key: societyDedupeKey(s.name) })),
    [societies],
  );
  const typedSocietyName = societyInput.trim();
  const strictSocietyMatches = useMemo(() => {
    if (!typedSocietyName || selectedSocietyId) return [];
    const key = societyDedupeKey(typedSocietyName);
    return key ? societyKeyIndex.filter(x => x.key === key).map(x => x.society) : [];
  }, [typedSocietyName, selectedSocietyId, societyKeyIndex]);
  const adoptableSociety = strictSocietyMatches.length === 1 ? strictSocietyMatches[0] : null;
  // "Create this delegation" (delegates only, ./CreateDelegationPrompt.tsx):
  // offered whenever the typed name is not a pick of an existing delegation,
  // from 3 characters so it does not flash on a 2-letter prefix. Never when
  // the name IS one that exists (or two): creating it would be a duplicate.
  const canOfferCreate = role === 'delegate' && !isEditMode && !invitedSocietyId && !selectedSocietyId
    && typedSocietyName.length >= 3 && strictSocietyMatches.length === 0;
  // Whether this conference takes Head Delegate applications right now (and
  // this applicant does not already hold one). Only a Head Delegate creates a
  // delegation, so creation is not offered when this is not 'open'.
  const headDelegateAvailability = useHeadDelegateAvailability(
    role === 'delegate' && !isEditMode ? conference?.id ?? null : null,
    session?.access_token ?? null,
    previewing ? null : user?.id ?? null,
  );
  // Submitting will CREATE a delegation: a Head Delegate / Faculty Advisor
  // whose typed name is no delegation here. NewDelegationCard then asks where
  // it is based (required) and for its picture (optional).
  const creatingDelegation = isInvoicingRole && !isObserver && !isIndependent && !isEditMode
    && !invitedSocietyId && !selectedSocietyId && !adoptableSociety && typedSocietyName.length > 0;
  const newDelegationShownProblems = creatingDelegation && newDelegationChecked
    ? newDelegationProblems(newDelegation)
    : {};

  /**
   * Delegate → Head Delegate / Faculty Advisor, from "Create this delegation"
   * (./CreateDelegationPrompt.tsx asks; this does it). Resolves null on
   * success, or a sentence for the dialog to show.
   *
   * WHAT IT DOES NOT TOUCH. It runs on the society step, before Submit, so
   * there is no `applications` row and no credit consumed yet. Both roles are
   * charged exactly like a delegate (CREDIT_CHARGED_ROLES), and
   * consume_credit_for_application is 'already_held' for a second call at the
   * same conference anyway, so the switch can never charge twice. The one
   * thing that could be left half-created is a DELEGATE application that a
   * failed submit already filed (submittedAppIdRef), and that case refuses.
   *
   * THE DRAFT. Drafts are keyed by (conference, user, role), so the delegate
   * draft is discarded (it would otherwise keep sending reminder emails about
   * an application they abandoned) and autosave re-points at the new role.
   * If the discard fails, nothing switches. A draft they already had for the
   * new role is adopted by revision and overwritten with what is on screen
   * now, which is what they just chose to carry over.
   *
   * THE STATE. `role` comes from the URL and the component is not keyed on
   * it, so replacing the URL in place (replaceUrlInPlace: no server round
   * trip, so no deploy-skew reload) keeps every answer in React state; fetchAll then
   * loads the new role's config, and the effect below drops only what no
   * longer applies (questions the new role does not ask, a ranking in a
   * different preference mode). The typed name stays in societyInput with no
   * society selected, which is exactly the Head Delegate path that creates
   * the delegation at submit (handleSubmit, `isInvoicingRole`).
   */
  async function switchToDelegationRole(next: DelegationSwitchRole): Promise<string | null> {
    if (role !== 'delegate' || isEditMode) return 'You cannot switch roles from here.';
    if (submittedAppIdRef.current) {
      return 'You already sent this application as a delegate. Finish it, or withdraw it, before you switch.';
    }
    const name = societyInput.trim();
    if (!name) return 'Type the name of your delegation first.';

    if (!previewing) {
      if (!session || !conference || !user) return 'Your session has expired. Refresh the page and sign in again.';
      // Stop autosave, and let a save already on the wire land first, or it
      // could recreate the delegate draft right after we delete it.
      draftOffRef.current = true;
      for (let i = 0; i < 50 && draftInFlightRef.current; i++) {
        await new Promise(r => setTimeout(r, 100));
      }
      if (draftInFlightRef.current) {
        draftOffRef.current = false;
        return 'Your answers are still saving. Wait a moment and try again.';
      }
      const client = getAuthedClient(session.access_token);
      let discarded = false;
      try {
        discarded = await discardApplyDraft(client, {
          conferenceId: conference.id, userId: user.id, role, token: draftTokenRef.current,
        });
      } catch { discarded = false; }
      if (!discarded) {
        draftOffRef.current = false;
        return 'We could not switch your application. Nothing changed. Please try again.';
      }
      notifyDraftsChanged();
      const target = await loadApplyDraft(client, conference.id, user.id, next);
      draftTokenRef.current = target?.discardToken ?? null;
      draftRevisionRef.current = target?.revision ?? 0;
      draftExistsRef.current = !!target;
      setHasDraft(!!target);
      draftFingerprintRef.current = null;
      draftRevisionUnknownRef.current = false;
    }

    roleSwitchRef.current = { to: next, prefMode };
    setIsIndependent(false);
    setSelectedSocietyId(null);
    setSocietyError('');
    setSocietyDropdownOpen(false);
    setStep(1);
    setRoleSwitchNotice({ role: next, name, focus: true });
    setCreateDelegationOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set('role', next);
    params.delete('delegationInvite');
    params.delete('delegation');
    params.delete('edit');
    replaceUrlInPlace(`/conferences/${slug}/apply?${params.toString()}`);
    return null;
  }

  // The URL's role moved again while a switch was still waiting for its
  // config (browser Back or Forward straight after switching). Without this
  // the pending switch never matched `role`, so it never cleared and autosave
  // stayed off for the rest of the visit. Re-aim it at the role we are on now:
  // the effect below then tidies against THAT role's config and turns
  // autosave back on. The draft refs still describe the role we left, so drop
  // the token (a discard must look up this role's row, never delete that
  // one) and make the next save re-read this role's revision first.
  useEffect(() => {
    const sw = roleSwitchRef.current;
    if (!sw || sw.to === role) return;
    roleSwitchRef.current = { to: role, prefMode: sw.prefMode };
    draftTokenRef.current = null;
    draftFingerprintRef.current = null;
    draftRevisionUnknownRef.current = true;
  }, [role]);

  // After a role switch, once the NEW role's config is in (roleConfig.role is
  // the tell: on the first render after the URL changes it is still the old
  // one), drop what no longer applies and turn autosave back on under the new
  // role.
  useEffect(() => {
    const sw = roleSwitchRef.current;
    if (!sw || sw.to !== role || loading || !roleConfig || roleConfig.role !== role) return;
    roleSwitchRef.current = null;
    const askedNow = new Set(questionsOf(normalizeBlocks(roleConfig.custom_questions ?? [])).map(q => q.id));
    setCustomAnswers(prev => {
      const kept = Object.fromEntries(Object.entries(prev).filter(([id]) => askedNow.has(id))) as CustomAnswers;
      return Object.keys(kept).length === Object.keys(prev).length ? prev : kept;
    });
    setCustomMissingIds([]);
    if ((roleConfig.preference_mode ?? 'none') !== sw.prefMode) setPreferences([]);
    draftOffRef.current = false;
    void saveDraftNow();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, loading, roleConfig]);

  // Re-anchor the viewport after a preference add/remove so the picker doesn't
  // jump. Only fires when a mutating handler set the anchor (edit-mode prefill,
  // resume-restore and reorders leave it null / height-neutral). Runs before
  // paint (useLayoutEffect), so there's no visible flicker.
  useLayoutEffect(() => {
    const a = prefScrollAnchor.current;
    if (!a) return;
    prefScrollAnchor.current = null;
    const delta = document.documentElement.scrollHeight - a.h;
    if (delta !== 0) window.scrollTo(0, a.y + delta);
  }, [preferences]);

  // Load committee slots + availability once, as soon as we know a preference
  // step will be shown (mode-gated). Skipped entirely for mode 'none'.
  useEffect(() => {
    if (!showPreferenceStep || prefDataLoaded || prefDataLoading) return;
    // No session check: since 075527a1 a signed-out visitor walks the whole
    // form, and skipping this load left every committee at 0 open, which the
    // card reads as FULL. Both reads below are anon-safe.
    if (!conference) return;
    loadPreferenceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPreferenceStep, prefDataLoaded, prefDataLoading, conference?.id, committees.length]);

  /**
   * Bulk-loads everything the preference picker needs: every committee's
   * country slots, plus which of those are already TAKEN. Availability comes
   * from get_taken_allocations (a privacy-safe RPC — the delegate can't read
   * conference_allocations directly under RLS).
   *
   * Signed out, it reads with the anon client: committee_country_slots is
   * readable by anyone ("Anyone can read country slots by link") and
   * get_taken_allocations is SECURITY DEFINER, anon-executable, and returns
   * only (committee, country_code) pairs for any conference, private or public
   * (private means unlisted, not restricted). A failed
   * taken read counts nothing as taken (the server decides at submit), and a
   * failed slots read leaves the committees with no availability shown
   * rather than FULL.
   */
  async function loadPreferenceData() {
    if (!conference) return;
    if (committees.length === 0) return;
    setPrefDataLoading(true);
    const supabase = session ? getAuthedClient(session.access_token) : anonSupabase;
    const ids = committees.map(c => c.id);
    const [slotsRes, takenRes] = await Promise.all([
      supabase
        .from('committee_country_slots')
        .select('id, conference_committee_id, country_code, country_name')
        .in('conference_committee_id', ids)
        .order('country_name', { ascending: true }),
      supabase.rpc('get_taken_allocations', { p_conference_id: conference.id }),
    ]);

    const byCommittee: Record<string, CountrySlot[]> = {};
    for (const id of ids) byCommittee[id] = [];
    for (const s of (slotsRes.data as Array<CountrySlot & { conference_committee_id: string }> | null) ?? []) {
      (byCommittee[s.conference_committee_id] ??= []).push({ id: s.id, country_code: s.country_code, country_name: s.country_name });
    }

    const taken: Record<string, Set<string>> = {};
    for (const t of (takenRes.data as Array<{ conference_committee_id: string; country_code: string }> | null) ?? []) {
      (taken[t.conference_committee_id] ??= new Set()).add(t.country_code);
    }

    setCountrySlots(byCommittee);
    setTakenByCommittee(taken);
    setPrefDataLoading(false);
    setPrefDataLoaded(true);
  }

  async function handleSaveBasics() {
    // Unreachable in preview today (the wall it's called from is skipped when
    // previewing), but never writes even if that changes.
    if (previewing) return;
    if (!session || !user) return;
    setBasicsError('');
    // Same validation as the onboarding basics screen, deliberately: a typed
    // country that is not a real country is refused rather than stored.
    // The same rules as sign-up and onboarding (src/lib/pendingBasics.ts).
    const checked = validateBasics(natInput, dobInput);
    if (!checked.ok) { setBasicsError(checked.error); return; }
    const country = { name: checked.value.nationality };
    setBasicsSaving(true);
    const supabase = getAuthedClient(session.access_token);
    // Both fields in one update, and `.select('id')` is load-bearing: an
    // update matching zero rows comes back with error === null, so without
    // the row check a save that changed nothing would let the applicant
    // through with the fields still blank, which is the exact state this
    // wall exists to prevent.
    const { data, error } = await supabase
      .from('profiles')
      .update({ nationality: country.name, date_of_birth: dobInput })
      .eq('id', user.id)
      .select('id');
    setBasicsSaving(false);
    if (error || !data || data.length === 0) {
      setBasicsError('Your details could not be saved. Please refresh and try again.');
      return;
    }
    setMyNationality(country.name);
    setNatInput(country.name);
    setMyDob(dobInput);
  }

  // Re-pull the applicant's live MUN CV count and re-derive their rank — used
  // by the "Import my experience from my MUN CV" button and after adding a CV
  // entry inline, so the derived slider updates immediately.
  async function refreshCvCount() {
    if (!session || !user) return;
    setCvRefreshing(true);
    const supabase = getAuthedClient(session.access_token);
    const { count, error } = await supabase
      .from('mun_cv_entries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);
    setCvRefreshing(false);
    if (error) return;
    const c = count ?? 0;
    setCvEntryCount(c);
    setExperienceLevel(experienceProgress(c).level);
  }

  // Real mun_cv_entries rows for the chair/secretariat MUN-experience step —
  // Import and Save-to-CV both need actual rows, not just a count, so this is
  // separate from refreshCvCount above (which only ever re-derives the rank).
  async function loadMunCvRows() {
    if (!session || !user) return;
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase
      .from('mun_cv_entries')
      .select('id, entry_type, conference_name, committee, allocation, expertise_level, award, awards, photos, description, logo_url, conference_id, event_date, source, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    if (error) return;
    setMunCvRows((data as CVEntry[] | null) ?? []);
  }

  // Import from a template (prompt 70). A preview only fills the step; otherwise ONE insert
  // into mun_cv_entries, and the step carries the new rows' ids so they never import twice.
  const [cvImportOpen, setCvImportOpen] = useState(false);
  async function importCvDrafts(drafts: CvDraft[]): Promise<number> {
    const toEntry = (d: CvDraft, sourceId: string | null): ExperienceEntry => ({
      id: crypto.randomUUID(), source_cv_entry_id: sourceId, entry_type: d.entry_type ?? 'other',
      conference_name: d.conference_name, committee: d.committee, allocation: d.allocation,
      event_date: d.event_date, awards: d.awards, description: d.description, logo_url: null,
    });
    if (previewing) {
      setExperienceEntries(prev => [...prev, ...drafts.map(d => toEntry(d, null))]);
      return drafts.length;
    }
    if (!session || !user) throw new UserFacingError('Your session has expired, please refresh and sign in again.');
    const rows = drafts.map(d => ({ ...draftToInsert(d), user_id: user.id }));
    const { data, error } = await getAuthedClient(session.access_token).from('mun_cv_entries').insert(rows).select('id');
    if (error) throw error;
    if (!data || data.length !== rows.length) throw new UserFacingError('Could not add your conferences. Please try again');
    const ids = (data as { id: string }[]).map(r => r.id);
    setExperienceEntries(prev => [...prev, ...drafts.map((d, i) => toEntry(d, ids[i]))]);
    await loadMunCvRows();
    await refreshCvCount();
    return ids.length;
  }

  useEffect(() => {
    if (!session || !user || !showMunExperienceStep || munCvRows !== null) return;
    loadMunCvRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, user, showMunExperienceStep, munCvRows]);

  // Owner, 31 Oct 2026: "when applying ... automatically import the MUN CV from their
  // profile". A NEW application with nothing on its experience list takes every MUN CV
  // entry once, with its logo; the applicant can still remove any. A saved application or
  // a restored draft keeps its own list (a draft restore replaces the list anyway).
  const cvAutoImported = useRef(false);
  useEffect(() => {
    if (cvAutoImported.current || previewing || existingApp) return;
    if (!munCvRows || munCvRows.length === 0) return;
    cvAutoImported.current = true;
    setExperienceEntries(prev => (prev.length > 0 ? prev : munCvRows.map(row => ({
      id: crypto.randomUUID(),
      source_cv_entry_id: row.id,
      entry_type: row.entry_type,
      conference_name: row.conference_name,
      committee: row.committee,
      allocation: row.allocation,
      event_date: row.event_date,
      awards: row.awards,
      description: row.description,
      logo_url: row.logo_url ?? null,
    }))));
  }, [munCvRows, previewing, existingApp]);

  // Delete handler wired into the shared CVEntryModal (only reachable when
  // editing an existing entry — the inline "add" flow never triggers it).
  async function handleDeleteCvEntry(id: string) {
    // Never delete a real MUN CV row from a preview session.
    if (previewing) return;
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    await supabase.from('mun_cv_entries').delete().eq('id', id);
    await refreshCvCount();
  }

  // Consume a pending jump once the target question's card has rendered.
  //
  // A zero-delay timeout, NOT requestAnimationFrame. The card only has to
  // exist in the DOM (scrollIntoView and focus both force layout themselves),
  // and by the time a macrotask runs React has committed AND the cards' own
  // effects — the autogrow textarea's initial resize — have already flushed.
  // rAF additionally never fires in a background/hidden tab, which would leave
  // `pendingFocusQid` stuck and silently swallow the jump on return.
  useEffect(() => {
    if (!pendingFocusQid) return;
    if (currentStepKind !== 'questions') return;
    const t = setTimeout(() => {
      focusQuestion(pendingFocusQid);
      setPendingFocusQid(null);
    }, 0);
    return () => clearTimeout(t);
    // `currentStepKind` is a plain string, not the freshly-rebuilt
    // `stepSequence` array — depending on the array would re-run (and so
    // cancel) this on every unrelated render, e.g. an autosave tick.
  }, [pendingFocusQid, currentStepKind, questionPage]);

  /**
   * Send the applicant to ONE specific custom question: the Questions step,
   * the section page that actually holds it, scrolled to and focused.
   *
   * This is the single mechanism for every "take me to that question" in the
   * flow — the Overview's tappable answers, the failed-submit redirect and
   * (via `focusQuestion`) the on-page MissingSummary all end up here, rather
   * than each growing its own half-version of it.
   *
   * `returnStep` is the step to come back to when they press Continue on the
   * jumped-to page. Passing the Overview's own step number is what makes an
   * Overview edit a round trip instead of a re-walk of the wizard.
   */
  function goToQuestion(questionId: string, returnStep: number | null = null) {
    const blocks = normalizeBlocks(roleConfig?.custom_questions ?? []);
    const pages = buildQuestionPages(blocks);
    const target = pages.findIndex(p => questionsOf(p.blocks).some(q => q.id === questionId));
    setQuestionPage(target >= 0 ? target : 0);
    const questionsIdx = stepSequence.indexOf('questions');
    if (questionsIdx < 0) return;
    setPendingFocusQid(questionId);
    setReturnStepAfterJump(returnStep);
    setStep(questionsIdx + 1);
  }

  // Advisors skip Experience (F15), so 'invoicing' can now be the final step
  // in their sequence, advance to it normally, but submit instead of
  // stepping past the end when there's nothing left.
  function advanceStep() {
    if (step >= totalSteps) {
      handleSubmit();
      return;
    }
    const nextStep = step + 1;
    // Entering the Questions step fresh (from whichever step precedes it in
    // this role's sequence) always starts on its first section page.
    if (stepSequence[nextStep - 1] === 'questions') setQuestionPage(0);
    setStep(nextStep);
  }

  function handleContinue() {
    if (currentStepKind === 'society') {
      // Editing a saved application: the delegation is not being chosen here,
      // so none of the checks below apply to it. The "already applied" check
      // in particular would refuse the applicant their OWN delegation.
      if (delegationLocked) {
        setSocietyError('');
        advanceStep();
        return;
      }
      // Invited to a delegation: that delegation is the answer, whatever a
      // restored draft left in the field (the field is locked for them).
      if (!isObserver && !isIndependent && invitedSocietyId) {
        const name = inviteSocietyName || societyInput.trim()
          || societies.find(s => s.id === invitedSocietyId)?.name || '';
        if (name) {
          setSelectedSocietyId(invitedSocietyId);
          setSocietyInput(name);
          setSocietyError('');
          advanceStep();
          return;
        }
      }
      if (!isObserver && !isIndependent && !societyInput.trim()) {
        setSocietyError('Please enter your society name.');
        return;
      }
      // A typed name that IS one existing delegation by the strict key
      // ("lse mun" for "LSE MUN": case, accents, punctuation, "and", a leading
      // "The", a MUN phrase at either end) counts as picking it, for every
      // role, and the step has already said so under the field (the "Matched
      // to" line in renderStep2). The key is deliberately narrow: "Government
      // Model High School" never lands on "Government High School". Two such
      // matches is ambiguous: pick from the list.
      const adopted = !isObserver && !isIndependent ? adoptableSociety : null;
      if (!isObserver && !isIndependent && !isInvoicingRole && typedSocietyName && !selectedSocietyId && !adopted) {
        // Only mention creating when the create control is actually on screen.
        const createShown = canOfferCreate && !submittedAppIdRef.current;
        setSocietyError(
          strictSocietyMatches.length > 1
            ? 'More than one delegation has this name. Pick yours from the list.'
            : societySuggestions.length > 0
            ? (createShown ? 'Pick your delegation from the list, or create it below.' : 'Pick your delegation from the list.')
            : (createShown ? 'We could not find this delegation. Check the spelling, or create it below.' : 'We could not find this delegation. Check the spelling.'),
        );
        return;
      }
      if (creatingDelegation && hasNewDelegationProblems(newDelegation)) {
        setNewDelegationChecked(true);
        return;
      }
      if (adopted) {
        setSelectedSocietyId(adopted.id);
        setSocietyInput(adopted.name);
      }
      setSocietyError('');
      advanceStep();
      return;
    }
    if (currentStepKind === 'invoicing') {
      if (coverMode === null || willPledgeSpots === null) {
        setInvoicingError('Please select an option.');
        return;
      }
      if (willPledgeSpots && (spotsPledged === '' || spotsPledged < 1)) {
        setInvoicingError('Please enter how many delegate spots you will pay for.');
        return;
      }
      if (willPledgeAdvisors === null) {
        setInvoicingError('Please select an option for advisor tickets.');
        return;
      }
      if (willPledgeAdvisors && (advisorsPledged === '' || advisorsPledged < 1)) {
        setInvoicingError(role === 'faculty-advisor'
          ? 'Please enter how many other advisors are coming with you.'
          : 'Please enter how many advisor tickets you will pay for.');
        return;
      }
      setInvoicingError('');
      advanceStep();
      return;
    }
    if (currentStepKind === 'preferences') {
      if (minPrefs > 0 && preferences.length < minPrefs) {
        setPrefError(
          minPrefs === 1
            ? 'Please add at least one preference.'
            : `Please add at least ${minPrefs} preferences, ranked in order of priority.`
        );
        return;
      }
      setPrefError('');
      advanceStep();
      return;
    }
    advanceStep();
  }

  async function handleSubmit() {
    // Preview never writes. Nothing below this line may run when previewing —
    // this is the exit, not a step toward submitting.
    if (previewing) {
      router.push(`/manage/${slug}/settings?tab=applications&role=${role}`);
      return;
    }
    const blocks = normalizeBlocks(roleConfig?.custom_questions ?? []);
    const questionCheck = validateAnswers(questionsOf(blocks), customAnswers);
    if (!questionCheck.valid) {
      setCustomMissingIds(questionCheck.missingIds);
      // Submit happens from the Overview step, but the answers live on the
      // dedicated Questions step — send the applicant back there, to the
      // specific section page holding the first missing answer, and put the
      // cursor in it. No return step: with several answers missing they should
      // walk the remaining pages rather than bounce straight back to Submit.
      goToQuestion(questionCheck.missingIds[0]);
      return;
    }
    if (needsBasics) {
      setSubmitError('Please add your nationality and date of birth before you submit.');
      return;
    }
    if (creatingDelegation && hasNewDelegationProblems(newDelegation)) {
      // Normally caught on the delegation step; a restored draft can skip it.
      setNewDelegationChecked(true);
      const at = stepSequence.indexOf('society');
      if (at >= 0) setStep(at + 1);
      return;
    }
    if (underAge || overAge) {
      setSubmitError(
        hasAgeGate
          ? `This conference requires delegates to be ${ageRequirementText}.`
          : 'This conference has an age requirement you do not meet.'
      );
      return;
    }
    if (isEditMode) {
      await handleResubmit();
      return;
    }
    // The database refuses a new application outside the role's window
    // (guard_application_write). Say so here, before anything is written
    // (a head delegate's delegation is created before the application).
    // The draft keeps autosaving, so nothing typed is lost.
    {
      const w = roleWindowState(roleConfig, appNow);
      if (w !== 'open') {
        setSubmitError(windowClosedSentence(w));
        return;
      }
    }
    // A real first and last name, asked before anything is written or bought
    // (Peter, 22 Dec 2026). Every answer stays; they press Submit again.
    if (session && user && !submittedAppIdRef.current) {
      setSubmitting(true);
      if (!(await ensureRealName(getAuthedClient(session.access_token), user.id, 'apply'))) {
        setSubmitting(false);
        return;
      }
    }
    // No credit, no Unlimited, no sponsorship, not exempt, not pool-covered:
    // nothing is written. The credits pop-up opens instead, and once the
    // balance has been re-read the application submits itself (autoSubmitRef).
    // A row this tab already filed is past the credit gate (the credit was
    // taken at insert), so a resume never reopens the pop-up.
    if (!isEditMode && !previewing && !!user && !canApply && !payWithApplication && !submittedAppIdRef.current) {
      // Whether the conference covers the credit is not known yet: never open
      // the credits pop-up on a guess. Nothing is written; the next press decides.
      if (!creditSponsoredLoaded) { setSubmitting(false); return; }
      setSubmitError('');
      setSubmitting(false);
      goBuyCredits({ autoSubmit: true });
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    if (!session) { setSubmitError('Session expired. Please sign in again.'); setSubmitting(false); return; }
    const supabase = getAuthedClient(session.access_token);

    /** The applicant's own live application for this conference and role, if
     *  one exists: the row a lost INSERT response left behind, or one filed
     *  from another tab. Read after a network failure and before any insert,
     *  so a row that exists is always adopted and never duplicated. */
    async function findMyLiveApplication(client: typeof supabase): Promise<{ id: string; status: string } | null> {
      const { data, error } = await client
        .from('applications')
        .select('id, status')
        .eq('user_id', user!.id)
        .eq('conference_id', conference!.id)
        .eq('role', role)
        // A Pay when they apply row waits as payment_pending until paid: adopt it too.
        .in('status', payWithApplication ? ['payment_pending', 'submitted', 'accepted', 'assigned', 'checked-in'] : ['submitted', 'accepted', 'assigned', 'checked-in'])
        .order('submitted_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      // Never blocks the submit, but a broken read is reported so it cannot hide again.
      if (error) { reportBlocked('find my live application', error, { conferenceSlug: slug, role }); return null; }
      return (data as { id: string; status: string } | null) ?? null;
    }
    // Stop autosaving for the duration of the submit, so a debounce that
    // was already in flight can't re-create the draft after we delete it.
    // Re-enabled below if the submit fails and they're still in the flow.
    draftOffRef.current = true;

    try {
      let societyId: string | null = null;
      if (!isIndependent && !isObserver && societyInput.trim()) {
        if (selectedSocietyId) {
          societyId = selectedSocietyId;
        } else if (isInvoicingRole) {
          const normalized = societyInput.trim().toLowerCase();
          // FATAL, both halves. supabase-js RESOLVES on a PostgREST/RLS error,
          // so an unchecked result reads as success: the lookup would fall
          // through to the insert and trip the unique index, and a failed
          // insert would leave societyId null, filing a head delegate as an
          // independent applicant with a delegation that does not exist and
          // changing who gets invoiced. Neither may pass silently.
          const { data: existingSoc, error: socLookupError } = await supabase
            .from('societies')
            .select('id')
            .eq('conference_id', conference!.id)
            .eq('name_normalized', normalized)
            .maybeSingle();
          if (socLookupError) {
            reportBlocked('resolve delegation', socLookupError, { conferenceSlug: slug, role });
            throw new UserFacingError('We could not look up your delegation. Please try again.');
          }

          if (existingSoc) {
            societyId = (existingSoc as { id: string }).id;
          } else {
            const { data: newSoc, error: socInsertError } = await supabase
              .from('societies')
              .insert(societyInsertRow(conference!.id, societyInput, newDelegation))
              .select('id')
              .single();
            if (socInsertError) {
              // The name belongs to a delegation in use: the database's own sentence, not a fault to report.
              if ((socInsertError as { hint?: string }).hint === 'delegation_name_taken') {
                throw new UserFacingError(friendlyError(socInsertError, 'We could not create your delegation. Please try again.'));
              }
              reportBlocked('create delegation', socInsertError, { conferenceSlug: slug, role });
              throw new UserFacingError('We could not create your delegation. Please try again.');
            }
            societyId = (newSoc as { id: string } | null)?.id ?? null;
            if (!societyId) {
              reportBlocked('create delegation', new Error('insert returned no row'), { conferenceSlug: slug, role });
              throw new UserFacingError('We could not create your delegation. Please try again.');
            }
          }
        }
      }

      // Auto-cover: if the society already has a purchased spot free, mark this
      // application paid immediately instead of leaving it unpaid. Only runs
      // when the role auto-accepts (the app lands accepted immediately) —
      // manual-review roles are always inserted unpaid; coverage happens at
      // acceptance time instead (see applications page handleAccept).
      let paymentStatus: 'unpaid' | 'paid' = 'unpaid';
      if (societyId && roleConfig?.auto_accept) {
        if (role === 'delegate' || role === 'head-delegate') {
          const [{ count: occupancy }, { data: socData }] = await Promise.all([
            supabase
              .from('applications')
              .select('id', { count: 'exact', head: true })
              .eq('society_id', societyId)
              .in('role', ['delegate', 'head-delegate'])
              .in('status', ['accepted', 'assigned', 'checked-in'])
              .eq('attending', true)
              .eq('payment_status', 'paid'),
            supabase.from('societies').select('spots_purchased').eq('id', societyId).single(),
          ]);
          const spotsPurchased = (socData as { spots_purchased: number } | null)?.spots_purchased ?? 0;
          if ((occupancy ?? 0) < spotsPurchased) paymentStatus = 'paid';
        } else if (role === 'faculty-advisor') {
          const [{ count: occupancy }, { data: socData }] = await Promise.all([
            supabase
              .from('applications')
              .select('id', { count: 'exact', head: true })
              .eq('society_id', societyId)
              .eq('role', 'faculty-advisor')
              .in('status', ['accepted', 'assigned', 'checked-in'])
              .eq('attending', true)
              .eq('payment_status', 'paid'),
            supabase.from('societies').select('advisor_spots_purchased').eq('id', societyId).single(),
          ]);
          const spotsPurchased = (socData as { advisor_spots_purchased: number } | null)?.advisor_spots_purchased ?? 0;
          if ((occupancy ?? 0) < spotsPurchased) paymentStatus = 'paid';
        }
      }

      // Checkout breakdown, the SAME pure math the order summary rendered.
      // fee_waiver_source is recorded at submit; the unlimited counter itself
      // is only decremented by the DB trigger when payment_status flips to
      // 'paid' (server-side, so it can't be gamed from the client).
      const breakdown = computeCheckout({
        // Phased pricing: charge the fee phase active TODAY (falls back to the
        // flat role fee when no phase window covers today), same resolution
        // the order summary rendered in step 1.
        feeAmount: roleConfig ? activePhaseFee(roleConfig).amount : 0,
        feeCurrency: roleConfig?.fee_currency ?? conference!.fee_currency,
        voucher: appliedVoucher,
        profile: financeProfile,
      });

      const insertPayload: Record<string, unknown> = {
        conference_id: conference!.id,
        user_id: user!.id,
        role,
        status: roleConfig?.auto_accept ? 'accepted' : 'submitted',
        // Derived convenience, kept in sync, society_id IS NULL is the
        // actual source of truth, never read is_independent for logic.
        is_independent: isIndependent,
        society_id: societyId,
        is_head_delegate: role === 'head-delegate',
        experience_level: experienceLevel || null,
        custom_answers: customAnswers,
        payment_status: paymentStatus,
      };
      if (breakdown.baseFee > 0 && breakdown.waiverSource) {
        insertPayload.fee_waiver_source = breakdown.waiverSource;
      }
      if (appliedVoucher && breakdown.voucherDiscount > 0) {
        insertPayload.voucher_id = appliedVoucher.voucherId;
        insertPayload.voucher_discount = breakdown.voucherDiscount;
      }
      if (isInvoicingRole) {
        // Joining a led delegation carries no pledge (and a resumed draft's
        // old answers never reach the row).
        insertPayload.pledge_type = !joiningLedDelegation && willPledgeSpots ? 'delegation' : null;
        // Under Some only the tickets they pay for are bought (prompt 100); Expected size is set after.
        insertPayload.spots_pledged = !joiningLedDelegation && willPledgeSpots ? (coverMode === 'some' ? payFor : (spotsPledged || 0)) : 0;
        insertPayload.advisors_pledged = !joiningLedDelegation && willPledgeAdvisors ? (advisorsPledged || 0) : 0;
      }
      if (showMunExperienceStep) {
        insertPayload.experience_entries = experienceEntries;
      }
      // Where this applicant first found the conference page (a category such as
      // 'social' plus one word such as 'instagram', never a URL). Kept in this
      // browser only until now.
      const firstTouch = readFirstTouch(slug);
      if (firstTouch) {
        insertPayload.traffic_source = firstTouch.source;
        if (firstTouch.detail) insertPayload.traffic_detail = firstTouch.detail;
      }

      // A previous attempt already filed this application and then failed on a
      // later step (out of credits, the preference write below). Resume from
      // that row rather than inserting a second application — the need_credit
      // branch has always promised a retry "doesn't create a duplicate", and
      // until now nothing enforced it. The society lookup and the credit RPC
      // above/below are both safe to re-run; the voucher redemption is not,
      // and is skipped on a resume.
      //
      // The row can also exist WITHOUT this tab knowing: on 25 Sep 2026 an
      // observer's INSERT reached Postgres (row created, credit taken by the
      // insert-time trigger) but the response never came back, supabase-js
      // threw "Failed to fetch" out of the insert, and the applicant was left
      // on an error with an application already filed. So a live row is looked
      // for BEFORE inserting (the retry after a lost response, and the second
      // tab) and AGAIN when the insert fails on the network, and is adopted
      // whenever it is there.
      let resumeAppId = submittedAppIdRef.current;
      let newAppId: string;
      if (!resumeAppId) {
        const live = await findMyLiveApplication(supabase);
        if (live) {
          submittedAppIdRef.current = live.id;
          resumeAppId = live.id;
        }
      }
      if (resumeAppId) {
        newAppId = resumeAppId;
      } else {
        let inserted: { id: string } | null = null;
        try {
          const { data: app, error: appError } = await supabase
            .from('applications')
            .insert(insertPayload)
            .select('id')
            .single();

          // A failed insert stops the applicant dead and never reaches an error
          // boundary — the catch below turns it into a tidy inline message and
          // nobody is ever told. Report it.
          // A refusal because the role's window closed (or has not opened) is
          // a business rule, not a crash: no alert, and a plain sentence below.
          if (appError) {
            // guard_application_write refuses a self-submitted application from
            // a profile with no nationality or date of birth: show the wall.
            if ((appError as { hint?: string }).hint === 'basics_required') {
              setMyNationality(null);
              setMyDob(null);
            } else if (!isApplicationWindowRefusal(appError) && !isNameRefusal(appError, 'apply')) {
              reportBlocked('submit application', appError, { conferenceSlug: slug, role });
            }
            throw appError;
          }
          inserted = app as { id: string };
        } catch (insertErr: unknown) {
          // The response was lost, not necessarily the write: look for the row
          // before giving up. Found = adopt it and carry on; not found = the
          // insert really did not land, and the catch below says so.
          if (!isNetworkError(insertErr)) throw insertErr;
          const live = await findMyLiveApplication(supabase);
          if (!live) throw insertErr;
          reportBlocked('submit application (response lost, row adopted)', insertErr, { conferenceSlug: slug, role, appId: live.id });
          inserted = { id: live.id };
        }
        newAppId = inserted.id;
        submittedAppIdRef.current = newAppId;
      }

      // Who the delegation's tickets cover (prompt 61): 'all' is the default and sends nothing.
      // A failure never blocks the application.
      if (isInvoicingRole && societyId && !joiningLedDelegation && (coverMode === 'some' || coverMode === 'none')) {
        try {
          // Under Some the tickets follow how many they pay for (prompts 99 and 100); the insert bought exactly those.
          const r = await setDelegationCover(societyId, coverMode, null, coverMode === 'some' ? payFor : null);
          if (!r.ok) notifyErr('Your choice of who you pay for was not saved. You can set it on your delegation card.');
        } catch {
          notifyErr('Your choice of who you pay for was not saved. You can set it on your delegation card.');
        }
        // Then the delegation's Expected size, which the insert no longer carries under Some (prompt 100).
        if (coverMode === 'some') {
          try {
            const r = await setDelegationExpectedSize(societyId, Number(spotsPledged) || payFor);
            if (!r.ok) notifyErr('Your expected size was not saved. You can set it on your delegation card.');
          } catch {
            notifyErr('Your expected size was not saved. You can set it on your delegation card.');
          }
        }
      }

      // Consume a Gavelling credit for this application. handleSubmit already
      // stopped on !canApply before writing anything, so need_credit here
      // means the applicant's coverage changed between that check and the
      // insert (e.g. balance spent in another tab) — block the redirect and
      // surface it rather than silently sending an uncharged application
      // through, the application row stays as-is so the automatic retry
      // (after buying a credit) resumes it instead of filing a duplicate.
      //
      // RECOVERABLE. A transport/RLS failure here is Gavelling's ledger, not
      // the delegate's application, and the row is already in — stranding a
      // valid application on an error screen over our own bookkeeping is the
      // worse outcome. Report it and carry on. The business rule (need_credit)
      // still blocks whenever the RPC actually answers. Without destructuring
      // `error` at all, `data` came back null and need_credit could never fire.
      //
      // From here on the row EXISTS, so nothing below may keep the applicant
      // off the confirmation screen: every step after the insert is caught,
      // reported and stepped over, and the redirect at the end still runs.
      // Two exceptions, on purpose: need_credit (the pop-up opens and the
      // application submits itself once a credit is there), and the
      // preference insert (the ranking matters, and the retry resumes).
      try {
        // Pay when they apply: no credit call here, the database takes it once paid.
        const { data: credit, error: creditError } = payWithApplication
          ? { data: null, error: null }
          : await supabase.rpc('consume_credit_for_application', { p_application_id: newAppId });
        if (creditError) reportBlocked('consume application credit', creditError, { conferenceSlug: slug, role });
        const creditResult = credit as { ok?: boolean; consumed?: boolean; need_credit?: boolean } | null;
        if (creditResult?.need_credit) {
          setSubmitError("You're out of credits. Add one and we will finish submitting for you.");
          setSubmitting(false);
          // Open the credits pop-up at once; once the balance has been re-read
          // the application submits itself (autoSubmitRef) and resumes this row.
          goBuyCredits({ autoSubmit: true });
          return;
        }
        refreshCredits();

        // Record the voucher redemption atomically (BEFORE INSERT trigger locks
        // the voucher row, enforces active/expiry/limit, bumps redeemed_count).
        // Non-fatal: the application is already in, a failed redemption just
        // means the organizer sees the voucher columns without a redemption row.
        // RECOVERABLE, as the comment above already says — but it has to be
        // observed to be known about, so report it.
        if (!resumeAppId && appliedVoucher && breakdown.voucherDiscount > 0) {
          const { error: voucherError } = await supabase.rpc('redeem_voucher', {
            p_voucher_id: appliedVoucher.voucherId,
            p_context: 'conference_signup',
            p_application_id: newAppId,
          });
          if (voucherError) reportBlocked('redeem voucher', voucherError, { conferenceSlug: slug, role });
        }
      } catch (afterErr: unknown) {
        reportBlocked('after application insert', afterErr, { conferenceSlug: slug, role, appId: newAppId });
      }

      if (showPreferenceStep && preferences.length > 0) {
        // A committee picked in a draft that has since been deleted (the OMUN
        // error): never insert, send the applicant back to pick again.
        const offered = committeesRef.current;
        const keptPrefs = offered.length === 0 ? preferences : preferences.filter(p => offered.some(c => c.id === p.committeeId));
        if (keptPrefs.length !== preferences.length) {
          setPreferences(keptPrefs);
          setPrefError(PREF_COMMITTEE_GONE);
          setSubmitError(PREF_COMMITTEE_GONE);
          setSubmitting(false);
          draftOffRef.current = false;
          const at = stepSequence.indexOf('preferences');
          if (at >= 0) setStep(at + 1);
          return;
        }
        // country_code/country_name are null for committees_only rows (the
        // delegate ranked committees without a country). conference_committee_id
        // is always present in every mode.
        const prefRows = preferences.map((p, i) => ({
          application_id: newAppId,
          preference_order: i + 1,
          conference_committee_id: p.committeeId,
          country_code: p.countryCode || null,
          country_name: p.countryName || null,
        }));
        // FATAL. This ranking is the input to allocation: an applicant whose
        // preferences were dropped shows up on the assignment board with no
        // preferences at all, and the delegate is never told. The result was
        // completely unchecked, and supabase-js RESOLVES on a PostgREST/RLS
        // error, so a try/catch would not have caught it either — it has to be
        // destructured. Throwing here keeps the draft (discardDraft is below)
        // so nothing the applicant typed is lost, and submittedAppIdRef makes
        // the retry resume rather than file a second application.
        const { error: prefInsertError } = await supabase.from('application_preferences').insert(prefRows);
        if (prefInsertError) {
          reportBlocked('save application preferences', prefInsertError, { conferenceSlug: slug, role });
          throw new UserFacingError('Your application went through, but we could not save your committee ranking. Please press Submit again to save it.');
        }
      }

      try {
        // Fire-and-forget: the confirmation redirect below must never wait on
        // (or fail because of) the email queue.
        // Pay when they apply: queued once paid, from apply/finish (claim_application_received_email).
        if (session && !payWithApplication) void queueParticipantEventEmail(session.access_token, conference!.id, 'application_received', [newAppId]);

        // The application row now supersedes the draft. Leaving it behind would
        // show the organiser a "still deciding" draft for somebody who has
        // already applied, and would keep the reminder job emailing them.
        await discardDraft(supabase);
        refreshCredits();
      } catch (afterErr: unknown) {
        reportBlocked('after application insert', afterErr, { conferenceSlug: slug, role, appId: newAppId });
      }
      // A listing answered signed out joins this new application (never blocks it).
      await listingClaim.claimAfterSubmit();
      if (payWithApplication) {
        router.push(`/conferences/${slug}/apply/finish?role=${role}&app=${newAppId}`);
        return;
      }
      const timingParam = roleConfig?.payment_timing ? `&timing=${roleConfig.payment_timing}` : '';
      router.push(`/conferences/${slug}/apply/confirmation?role=${role}${timingParam}`);
    } catch (err: unknown) {
      if (openNameGateOnRefusal(err, supabase, user!.id, 'apply')) {
        setSubmitting(false);
        draftOffRef.current = false;
        return;
      }
      setSubmitError(isApplicationWindowRefusal(err)
        ? friendlyError(err, 'Applications for this role are closed. Your answers are saved.')
        : friendlyError(err, 'Something went wrong. Please try again.'));
      setSubmitting(false);
      // They're still in the flow with unsaved edits — keep saving them.
      draftOffRef.current = false;
    }
  }

  // Edit mode's submit path: resubmit_application is the ONLY write path for
  // applicant edits — a whitelisted SECURITY DEFINER RPC, never a direct
  // `applications` update. It forces status back to 'submitted' and stamps
  // resubmitted_at itself when coming from 'rejected'; financial fields
  // (payment_status, vouchers, fee waivers) aren't in its whitelist and
  // aren't touched here either, resubmitting only edits the whitelisted
  // fields, it never re-runs checkout.
  async function handleResubmit() {
    const blocks = normalizeBlocks(roleConfig?.custom_questions ?? []);
    const questionCheck = validateAnswers(questionsOf(blocks), customAnswers);
    if (!questionCheck.valid) {
      setCustomMissingIds(questionCheck.missingIds);
      // Route to the Questions step / page holding the first missing answer,
      // so the highlight is visible instead of failing silently on Overview.
      goToQuestion(questionCheck.missingIds[0]);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    setResubmitNeedsCredit(false);
    if (!session || !existingApp) { setSubmitError('Session expired. Please sign in again.'); setSubmitting(false); return; }
    const supabase = getAuthedClient(session.access_token);

    try {
      // NO DELEGATION WORK HERE. An edit never resolves or creates a society:
      // the delegation is part of the saved application, the step shows it
      // read-only, and resubmit_application ignores society_id and
      // is_independent even if they were sent. Sending them anyway would only
      // describe an intent the server refuses, so they are left out entirely.
      const updates: Record<string, unknown> = {
        is_head_delegate: role === 'head-delegate',
        experience_level: experienceLevel || null,
        custom_answers: customAnswers,
      };
      if (isInvoicingRole) {
        updates.pledge_type = !joiningLedDelegation && willPledgeSpots ? 'delegation' : null;
        updates.spots_pledged = !joiningLedDelegation && willPledgeSpots ? (coverMode === 'some' ? payFor : (spotsPledged || 0)) : 0;
        updates.advisors_pledged = !joiningLedDelegation && willPledgeAdvisors ? (advisorsPledged || 0) : 0;
      }
      if (showMunExperienceStep) {
        updates.experience_entries = experienceEntries;
      }
      if (showPreferenceStep) {
        // Same row shape as the fresh-submit insert, minus application_id
        // (the RPC already has p_application_id) — the RPC owns replacing
        // application_preferences server-side.
        updates.preferences = preferences.map((p, i) => ({
          preference_order: i + 1,
          conference_committee_id: p.committeeId,
          country_code: p.countryCode || null,
          country_name: p.countryName || null,
        }));
      }

      const { data, error } = await supabase.rpc('resubmit_application', {
        p_application_id: existingApp.id,
        p_updates: updates,
      });
      // Same reasoning as the fresh-submit insert: this blocks the applicant
      // and is only ever surfaced as an inline message, so nothing else sees it.
      if (error) { reportBlocked('resubmit application', error, { conferenceSlug: slug, role }); throw error; }
      const result = data as { ok: boolean; resubmitted?: boolean; error?: string };
      if (!result.ok) {
        reportBlocked('resubmit application', new Error(result.error ?? 'rpc returned ok:false'), { conferenceSlug: slug, role });
        throw new UserFacingError(result.error ?? 'Could not resubmit your application. Please try again.');
      }

      // Re-consume the credit that was refunded when this application was
      // rejected — resubmission spends it again, same as a fresh submit.
      const { data: credit } = await supabase.rpc('consume_credit_for_application', {
        p_application_id: existingApp.id,
      });
      const creditResult = credit as { ok?: boolean; consumed?: boolean; need_credit?: boolean } | null;
      // Sponsored conferences never need a credit — consume_credit_for_application
      // already returns ok without need_credit, but guard defensively so this
      // prompt can never surface here regardless.
      if (creditResult?.need_credit && !creditsSponsored) {
        setResubmitNeedsCredit(true);
        setSubmitting(false);
        return;
      }
      refreshCredits();

      // Same event key a fresh submission would use ('application_received'),
      // gated by the organizer's normal three-state template rules (drafted/
      // default/off/unconfigured) — no new event key, and this queues
      // nothing if the organizer hasn't configured anything for it.
      // queueParticipantEventEmail never throws, so no try/catch needed here.
      if (session) await queueParticipantEventEmail(session.access_token, conference!.id, 'application_received', [existingApp.id]);

      await discardDraft(supabase);
      router.push(`/conferences/${slug}/apply/confirmation?role=${role}&resubmitted=1`);
    } catch (err: unknown) {
      setSubmitError(friendlyError(err, 'Something went wrong. Please try again.'));
      setSubmitting(false);
    }
  }

  // Withdraw the application entirely. There's no user DELETE policy on
  // `applications`, and the "update own submitted" RLS policy forbids moving
  // status off 'submitted', so this goes through the SECURITY DEFINER
  // withdraw_application RPC: it verifies auth.uid() owns the row, only allows
  // withdrawal while status is 'submitted', flips status to 'withdrawn', and
  // refunds any Gavelling credit that was held. On success we leave the apply
  // flow for the applicant's conferences list.
  async function handleWithdraw() {
    // The UI trigger is already hidden in preview (isEditMode && !previewing
    // guards it), but never withdraw a real application from here regardless.
    if (previewing) return;
    if (!session || !existingApp) { setWithdrawError('Your session expired. Please sign in again.'); return; }
    if (existingApp.status !== 'submitted') {
      setWithdrawError('This application can no longer be withdrawn.');
      return;
    }
    setWithdrawing(true);
    setWithdrawError('');
    const supabase = getAuthedClient(session.access_token);
    try {
      const { data, error } = await supabase.rpc('withdraw_application', { p_application_id: existingApp.id });
      if (error) throw error;
      const result = data as { ok: boolean; error?: string } | null;
      if (!result?.ok) throw new UserFacingError(result?.error ?? 'Could not withdraw your application. Please try again.');
      refreshCredits();
      await discardDraft(supabase);
      router.push('/account/conferences');
    } catch (err: unknown) {
      setWithdrawError(friendlyError(err, 'Could not withdraw your application. Please try again.'));
      setWithdrawing(false);
    }
  }

  /**
   * Save the draft before a purchase pop-up opens. The person never leaves the
   * page any more (the pop-ups take the payment in place), so this is only a
   * safety net: a save that fails must never stop them from buying a credit.
   */
  async function flushDraftBeforeCheckout() {
    try { await saveDraftNow(); } catch { /* best effort, never block a purchase */ }
  }

  /** What every purchase pop-up does once the balance has been re-read. */
  function afterPurchase() {
    refreshCredits();
    setSubmitError('');
    setResubmitNeedsCredit(false);
  }

  // ── Buying credits / going Unlimited: the global pop-ups ─────────────────
  // Both open in place (src/lib/purchasePopup.ts); nothing here calls a
  // checkout function or sends the person to another page.
  /** `autoSubmit`: opened from Submit itself (the credit gate or need_credit),
   *  so once the balance is re-read the application submits on its own. The
   *  draft is still flushed first: the pop-up can hand off to a hosted Stripe
   *  checkout, which leaves the page. */
  function goBuyCredits(opts: { autoSubmit?: boolean } = {}) {
    void flushDraftBeforeCheckout();
    openCreditsPopup({
      context: 'apply',
      conferenceName: conference?.full_name || conference?.acronym || undefined,
      preselect: 1,
      onComplete: () => {
        afterPurchase();
        if (opts.autoSubmit) autoSubmitRef.current = true;
      },
    });
  }

  function goUnlimitedPopup() {
    void flushDraftBeforeCheckout();
    openUnlimitedPopup({ onComplete: afterPurchase });
  }

  // ── Step render helpers ───────────────────────────────────────────────────

  /**
   * Compact registration-fee + voucher summary, surfaced ONLY on the final
   * 'overview' review (the old leading price step is gone). Returns null for
   * free roles / sponsored conferences / edit mode, so it never shows unless
   * there is a real conference fee to preview. All math from finance.ts.
   */
  function renderOrderSummary() {
    const rc = roleConfig;
    if (!rc || isEditMode) return null;
    // The ticket shows its public name only, never the organiser's phase name (prompt 85).
    const { amount: normalFee } = activePhaseFee(rc);
    // A special fee for these answers replaces the normal one (special_fee_quote).
    const special = feeQuote && feeQuote.special !== null ? feeQuote : null;
    const resolvedFee = special ? (special.special as number) : normalFee;
    // The rest of the invoice from application_invoice_quote (prompt 18). Its role_fee
    // line is ignored: the own ticket stays the client's, so special fees keep working.
    const lines = invoiceQuote ?? [];
    const appFees = lines.filter(l => l.kind === 'app_fee');
    const spots = lines.filter(l => l.kind === 'pledge_spot');
    const advisors = lines.filter(l => l.kind === 'advisor_spot');
    const sumOf = (ls: typeof lines) => ls.reduce((t, l) => t + l.amount_cents, 0) / 100;
    // The voucher is useful only when the fee is paid AT application (Pay when they
    // apply); after acceptance it is applied on /pay, so it is hidden here.
    // No voucher field on the Overview (owner, 9 Dec 2026): the finish page has "Have a voucher code?".
    const showVoucher = false as boolean;
    const breakdown = computeCheckout({
      feeAmount: Math.max(0, resolvedFee),
      feeCurrency: rc.fee_currency,
      voucher: appliedVoucher,
      profile: financeProfile,
    });
    // One row per ticket name and price (owner, 8 Dec 2026): the own ticket joins the bought tickets of
    // the same name when every price matches (no special fee, no voucher); otherwise the rows stay apart.
    const ownName = ticketNameFor(role);
    const ownCents = Math.round(breakdown.baseFee * 100);
    const samePrice = (ls: typeof lines) => ls.length > 0 && !special && breakdown.voucherDiscount === 0
      && ls.every(l => l.amount_cents === ownCents);
    const mergeInto = ownName === 'Delegate Ticket' && samePrice(spots) ? spots
      : ownName === 'Advisor Ticket' && samePrice(advisors) ? advisors
      : null;
    const extraRows: { key: string; label: string; amount: number }[] = [
      ...appFees.map((l, i) => ({ key: `app-${i}`, label: l.label || 'Conference Registration Fee', amount: l.amount_cents / 100 })),
      ...(spots.length && mergeInto !== spots ? [{ key: 'spots', label: `Delegate Ticket x ${spots.length}`, amount: sumOf(spots) }] : []),
      ...(advisors.length && mergeInto !== advisors ? [{ key: 'advisors', label: `Advisor Ticket x ${advisors.length}`, amount: sumOf(advisors) }] : []),
    ];
    const mergedAmount = mergeInto ? sumOf(mergeInto) : 0;
    const extraTotal = extraRows.reduce((t, r) => t + r.amount, 0) + mergedAmount;
    if (!(resolvedFee > 0) && !(extraTotal > 0)) return null;
    // A two-part special fee paid with the application (prompt 65): first part now, the rest about 30 days later.
    const feeCentsAll = Math.round(resolvedFee * 100);
    const firstPart = Math.ceil(feeCentsAll / 2) / 100;
    const secondPart = (feeCentsAll - Math.ceil(feeCentsAll / 2)) / 100;
    const twoPart = !!special && special.instalments === 2 && payWithApplication && feeCentsAll > 0;
    const summaryRow: React.CSSProperties = {
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      fontFamily: OUTFIT, fontSize: 13.5, color: NEU.ink,
    };
    const amountStyle: React.CSSProperties = { fontVariantNumeric: 'tabular-nums', fontWeight: 700 };
    return (
      <NeuInset className="p-5 mb-4">
        <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.22em', color: NEU.muted, marginBottom: 14 }}>
          ORDER SUMMARY
        </p>

        {/* Fee line, names the active fee phase when one applies */}
        <div style={{ ...summaryRow, marginBottom: 10 }}>
          <span className="min-w-0 [overflow-wrap:anywhere]" style={{ color: 'color-mix(in srgb, var(--gv-on-bg) 75%, transparent)' }}>
            {mergeInto ? `${ownName}s x ${mergeInto.length + 1}` : special ? (special.label || ticketNameFor(role)) : ticketNameFor(role)}
            {special && (
              <SpecialFeeInfoButton
                text={specialFeeSentence(special, conference?.acronym || conference?.full_name || '', (n, cur) => formatFee(n, cur))}
              />
            )}
          </span>
          <span style={amountStyle}>{formatFee(breakdown.baseFee + mergedAmount, breakdown.currency)}</span>
        </div>

        {/* The rest of the invoice: the registration fee, Delegate and Advisor Tickets. */}
        {extraRows.map(r => (
          <div key={r.key} style={{ ...summaryRow, marginBottom: 10 }}>
            <span className="min-w-0 [overflow-wrap:anywhere]" style={{ color: 'color-mix(in srgb, var(--gv-on-bg) 75%, transparent)' }}>{r.label}</span>
            <span style={amountStyle}>{formatFee(r.amount, breakdown.currency)}</span>
          </div>
        ))}

        {/* Voucher, single field + APPLY chip, or the applied green line.
            Hidden when payment isn't taken at application (pay-after-acceptance). */}
        {showVoucher && (appliedVoucher ? (
          <div style={{ ...summaryRow, marginBottom: 10 }}>
            <span className="inline-flex items-center gap-1.5" style={{ color: NEU.green, fontWeight: 600 }}>
              <Ticket size={14} strokeWidth={2.2} />
              Voucher {appliedVoucher.code}
              <button
                onClick={() => { setAppliedVoucher(null); setVoucherCode(''); }}
                aria-label="Remove voucher"
                className="focus:outline-none"
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: NEU.muted, display: 'inline-flex', padding: 2 }}
              >
                <X size={13} strokeWidth={2.4} />
              </button>
            </span>
            <span style={{ ...amountStyle, color: NEU.green, fontWeight: 600 }}>
              {`−${formatFee(breakdown.voucherDiscount, breakdown.currency)}`}
            </span>
          </div>
        ) : !user ? (
          // Signed-out visitor: the code is worth keeping (it rides into the
          // guest draft with everything else), but validate_voucher is not
          // anon-executable, so there is nothing here to check it against —
          // and nothing to resolve a discount from — until they sign in.
          <div style={{ marginBottom: 10 }}>
            <input
              type="text"
              value={voucherCode}
              onChange={(e) => { setVoucherCode(e.target.value.toUpperCase()); setVoucherError(''); }}
              placeholder="Voucher code"
              aria-label="Voucher code"
              className="w-full rounded-xl px-3.5 py-2 text-base sm:text-sm focus:outline-none"
              style={{
                border: '1.5px solid var(--gv-border)',
                backgroundColor: 'var(--gv-surface)', color: NEU.ink, fontFamily: OUTFIT,
                letterSpacing: '0.08em', textTransform: 'uppercase',
              }}
            />
            <p className="text-xs mt-1.5" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
              Your code will be applied when you sign in.
            </p>
          </div>
        ) : (
          <div className="flex items-stretch gap-2" style={{ marginBottom: voucherError ? 4 : 10 }}>
            <input
              type="text"
              value={voucherCode}
              onChange={(e) => { setVoucherCode(e.target.value.toUpperCase()); setVoucherError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') handleApplyVoucher(); }}
              placeholder="Voucher code"
              aria-label="Voucher code"
              className="flex-1 min-w-0 rounded-xl px-3.5 py-2 text-base sm:text-sm focus:outline-none"
              style={{
                border: voucherError ? '1.5px solid #8B2020' : '1.5px solid var(--gv-border)',
                backgroundColor: 'var(--gv-surface)', color: NEU.ink, fontFamily: OUTFIT,
                letterSpacing: '0.08em', textTransform: 'uppercase',
              }}
            />
            <button
              onClick={handleApplyVoucher}
              disabled={voucherChecking || !voucherCode.trim()}
              className="rounded-full px-4 text-xs font-extrabold focus:outline-none"
              style={{
                border: 'none', fontFamily: OUTFIT,
                background: voucherChecking || !voucherCode.trim() ? 'color-mix(in srgb, var(--gv-main) 14%, transparent)' : NEU.forest,
                color: voucherChecking || !voucherCode.trim() ? NEU.muted : NEU.gold,
                cursor: voucherChecking || !voucherCode.trim() ? 'default' : 'pointer',
                boxShadow: NEU.outSm,
              }}
            >
              {voucherChecking ? 'Checking…' : 'Apply'}
            </button>
          </div>
        ))}
        {showVoucher && voucherError && !appliedVoucher && (
          <p className="text-xs" style={{ color: '#8B2020', fontFamily: OUTFIT, marginBottom: 10 }}>
            {voucherError}
          </p>
        )}

        {/* Conference fee, no service fee shown — payment happens later,
            direct to the conference, once the applicant is accepted. */}
        <div style={{ borderTop: '1.5px solid color-mix(in srgb, var(--gv-main) 14%, transparent)', paddingTop: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 11, letterSpacing: '0.18em', color: NEU.muted }}>TOTAL</span>
            <span style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 28, color: NEU.ink, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
              {formatFee(breakdown.postDiscount + extraTotal, breakdown.currency)}
            </span>
          </div>
          <p className="text-right mt-1" style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.muted }}>
            {twoPart
              ? `Paid by card in two parts: ${formatFee(firstPart, breakdown.currency)} now and ${formatFee(secondPart, breakdown.currency)} about 30 days later.`
              : payWithApplication ? 'Paid now, as the last step of applying.'
              : rc.payment_timing === 'anytime' ? 'You can pay now or after you are accepted.'
              : 'Paid to the conference.'}
          </p>
        </div>
      </NeuInset>
    );
  }

  function renderStep2() {
    // ── Editing a saved application: the delegation is SHOWN, not chosen. ──
    // No Independent/With-a-delegation choice, no search field, no
    // suggestions, no "Matched to" adoption, no create flow. Continue skips
    // every delegation check (handleContinue), and handleResubmit sends no
    // society_id at all. An observer's step already asks nothing, so it keeps
    // the ordinary one below.
    if (delegationLocked && !isObserver) {
      const withDelegation = !existingApp!.is_independent;
      return (
        <WizardShell
          step={step}
          total={totalSteps}
          labels={stepLabels}
          minBodyHeight={STEP_MIN_BODY}
          extraChrome={wizardExtraChrome}
          onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
          title={withDelegation ? 'Your Delegation' : 'How You Are Applying'}
          sub="This is saved with your application."
        >
          {/* Read only, so not a button and no hover state: the lock and the
              line beneath say why, rather than a disabled-looking field. */}
          <NeuInset className="p-4" small>
            <p
              className="flex items-center gap-1.5"
              style={{
                fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em',
                textTransform: 'uppercase', color: NEU.muted, marginBottom: 3,
              }}
            >
              <Lock size={11} strokeWidth={2.6} style={{ color: NEU.muted, flexShrink: 0 }} aria-hidden />
              {withDelegation ? 'Delegation' : 'Applying as'}
            </p>
            <p style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13.5, color: NEU.ink, overflowWrap: 'anywhere' }}>
              {withDelegation ? (lockedSocietyName ?? 'Your saved delegation') : 'Independent'}
            </p>
          </NeuInset>
          <p className="mt-2" style={{ fontFamily: OUTFIT, fontSize: 12.5, lineHeight: 1.45, color: NEU.inkSoft }}>
            To change this, withdraw this application and apply again.
          </p>

          <WizardFooter onNext={handleContinue} nextLabel="Continue" primary />
        </WizardShell>
      );
    }

    const showSociety = !isObserver;
    // "Create this delegation" (canOfferCreate, computed with the hooks):
    // a card under the field when nothing matches, a plain button under the
    // field when the suggestions are not theirs, plus a pinned row at the
    // foot of the open list for the mouse. Refused, with the reason on
    // screen, once a failed submit has already filed a delegate application
    // (switchToDelegationRole refuses that case too).
    const typedName = typedSocietyName;
    const createBlocked = submittedAppIdRef.current
      ? 'You already sent this application as a delegate, so you cannot switch roles now.'
      : headDelegateAvailability === 'closed'
      ? 'Only a Head Delegate can create a delegation, and this conference is not taking Head Delegate applications right now. Ask your school or society to create it, or apply independently.'
      : headDelegateAvailability === 'held'
      ? 'Only a Head Delegate can create a delegation, and you already have a Head Delegate application here.'
      : null;
    const openCreate = () => { setSocietyDropdownOpen(false); setCreateDelegationOpen(true); };
    // The existing delegation Continue will attach this application to, shown
    // under the field so the adoption is never silent, for every role (a
    // leader may join a delegation that already has one).
    const adoptionShown = !invitedSocietyId && adoptableSociety ? adoptableSociety : null;
    // A leader joining a led delegation is told so under the field: the
    // picked delegation, or the one a typed name unmistakably matches.
    const ledTarget = isInvoicingRole && !isIndependent && !invitedSocietyId
      ? (selectedSocietyId
          ? societySuggestions.find(x => x.id === selectedSocietyId) ?? (adoptableSociety?.id === selectedSocietyId ? adoptableSociety : null)
          : adoptableSociety)
      : null;
    const ledJoinShown = ledTarget && ledSocietyIds.has(ledTarget.id) && ledTarget.id !== ownPledgedSocietyId ? ledTarget : null;
    // "Looks independent" (prompt 117): the typed name reads like "no delegation" while
    // With a delegation is chosen. A warning, never a block. Not for a delegation picked
    // from the list or reached through an invite. A typed name that matches a delegation
    // already registered (a fake "Independent Delegate" made earlier) is warned too.
    const independentWarn = !isIndependent && !invitedSocietyId && !selectedSocietyId
      && typedSocietyName.length > 0 && looksIndependentName(typedSocietyName);
    const pickSociety = (s: Society) => {
      setSocietyInput(s.name);
      setSelectedSocietyId(s.id);
      setSocietyError('');
      setSocietyDropdownOpen(false);
    };
    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
        title={!showSociety ? 'A Little Background' : isInvoicingRole ? 'Your Delegation' : 'How Are You Applying?'}
        sub={
          !showSociety
            ? 'As an observer, no delegation information is required. Just continue.'
            : isInvoicingRole
            ? 'Which society or school are you representing?'
            : 'Are you applying independently or as part of a school or society?'
        }
      >
        {showSociety && (
          <>
            {roleSwitchNotice && roleSwitchNotice.role === role && (
              <RoleSwitchedNotice
                role={roleSwitchNotice.role}
                name={
                  (selectedSocietyId ? societies.find(s => s.id === selectedSocietyId)?.name : null)
                  ?? adoptableSociety?.name ?? (typedName || roleSwitchNotice.name)
                }
                existing={!!selectedSocietyId || !!adoptableSociety}
                autoFocus={roleSwitchNotice.focus}
                onFocused={() => setRoleSwitchNotice(n => (n && n.focus ? { ...n, focus: false } : n))}
                onDismiss={() => {
                  setRoleSwitchNotice(null);
                  // The notice held focus; hand it to the field it was about.
                  societyFieldRef.current?.focus({ preventScroll: true });
                }}
              />
            )}

            {/* ── Big two-card choice (onboarding wizard parity): Independent vs
                Delegation. The image cards return here — the same podium /
                handshake photography the onboarding wizard uses. Invoicing roles
                are always with a society: they see the same two pictures with
                Delegation chosen and Independent locked, its explanation (and a
                way to apply as a delegate) shown on hover, focus or a tap
                (owner, 12 Oct 2026: the step without pictures "looks ugly"). ── */}
            {/* Head delegates and faculty advisors always lead a delegation, so
                there is no Independent / With a delegation choice for them
                (owner, 31 Oct 2026): straight to the delegation's name, then its
                picture, city and country in one column. */}
            {!isInvoicingRole && (
              <TwoTabPick
                value={isIndependent ? 'independent' : 'society'}
                onChange={(key) => { setIsIndependent(key === 'independent'); setSocietyError(''); }}
                options={[
                  {
                    key: 'independent',
                    label: 'Independent',
                    image: '/onboarding/podium-01.webp',
                    sub: 'Applying on your own',
                  },
                  {
                    key: 'society',
                    label: 'With a delegation',
                    image: '/onboarding/handshake-01.webp',
                    sub: 'Part of a society or school',
                  },
                ]}
              />
            )}
            {!isInvoicingRole && role === 'delegate' && (
              <p className="text-sm mt-3" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, lineHeight: 1.5 }}>
                If your delegation has not been created yet by your head delegate or faculty advisor, apply as an independent delegate and they can invite you to the delegation later.
              </p>
            )}
            {!isInvoicingRole && <div className="mb-6" />}

            {/* Invite banner — the applicant arrived via a delegation invite. */}
            {!isIndependent && invitedSocietyId && (
              <div
                className="flex items-center gap-3 rounded-2xl p-4 mb-5"
                style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--gv-accent) 28%, transparent), color-mix(in srgb, var(--gv-main) 5%, transparent))', border: '1.5px solid color-mix(in srgb, var(--gv-accent) 55%, transparent)' }}
              >
                <span
                  className="flex items-center justify-center flex-shrink-0"
                  style={{ width: 34, height: 34, borderRadius: 11, background: 'linear-gradient(150deg, #16301F, var(--gv-main-mid))' }}
                >
                  <Users size={17} strokeWidth={2.2} style={{ color: 'var(--gv-on-main)' }} />
                </span>
                <p className="font-semibold text-sm" style={{ color: 'var(--gv-on-surface)', fontFamily: OUTFIT, lineHeight: 1.4 }}>
                  You&apos;ve been invited to join{' '}
                  <span className="font-bold">{inviteSocietyName ?? 'this delegation'}</span>.
                </p>
              </div>
            )}

            {/* Society input */}
            {!isIndependent && (
              <>
                <div className="relative">
                  <label className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                    Society / School Name
                  </label>
                  <input
                    ref={societyFieldRef}
                    type="text"
                    value={societyInput}
                    maxLength={MAX_SOCIETY_NAME_CHARS}
                    disabled={!!invitedSocietyId}
                    onChange={(e) => {
                      setSocietyInput(e.target.value);
                      setSelectedSocietyId(null);
                      setSocietyError('');
                    }}
                    onFocus={() => { if (societySuggestions.length > 0 && !selectedSocietyId) setSocietyDropdownOpen(true); }}
                    onBlur={(e) => {
                      // Tabbing into the list keeps it open; anywhere else closes it.
                      const next = e.relatedTarget as Node | null;
                      if (next && societyListRef.current?.contains(next)) return;
                      setTimeout(() => setSocietyDropdownOpen(false), 150);
                    }}
                    placeholder="e.g. HultMUN, LSE MUN Society..."
                    className="w-full rounded-xl px-4 py-3 text-base sm:text-sm focus:outline-none"
                    style={{
                      border: societyError ? '1.5px solid #8B2020' : '1.5px solid var(--gv-border)',
                      backgroundColor: invitedSocietyId ? 'color-mix(in srgb, var(--gv-main) 5%, transparent)' : 'var(--gv-surface)',
                      color: 'var(--gv-on-surface)',
                      fontFamily: "var(--font-brand), sans-serif",
                      cursor: invitedSocietyId ? 'not-allowed' : 'text',
                      scrollMarginTop: 96,
                    }}
                  />
                  {!invitedSocietyId && societyDropdownOpen && societyInput.trim() && (isInvoicingRole || societySuggestions.length > 0) && (
                    <div
                      ref={societyListRef}
                      className="absolute left-0 right-0 rounded-xl shadow-lg overflow-y-auto"
                      style={{ top: 'calc(100% + 4px)', maxHeight: '200px', backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)', zIndex: 20 }}
                      onBlur={(e) => {
                        const next = e.relatedTarget as Node | null;
                        if (next && (e.currentTarget.contains(next) || next === societyFieldRef.current)) return;
                        setSocietyDropdownOpen(false);
                      }}
                    >
                      {societySuggestions.map(s => {
                        // Every delegation is selectable for every role: a
                        // leader may join one that already has a leader.
                        return (
                          <button
                            key={s.id}
                            type="button"
                            className="w-full flex items-center justify-between gap-2 text-left px-4 py-2.5 text-sm focus:outline-none focus-visible:bg-[color-mix(in_srgb,var(--gv-main)_8%,transparent)]"
                            style={{
                              color: 'var(--gv-on-surface)',
                              fontFamily: "var(--font-brand), sans-serif",
                              cursor: 'pointer',
                            }}
                            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 5%, transparent)'; }}
                            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                            onMouseDown={() => pickSociety(s)}
                            // Keyboard (Enter / Space). A mouse pick already
                            // happened on mousedown and unmounted the list.
                            onClick={(e) => {
                              if (e.detail !== 0) return;
                              pickSociety(s);
                              requestAnimationFrame(() => societyFieldRef.current?.focus({ preventScroll: true }));
                            }}
                          >
                            <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>{s.name}</span>
                          </button>
                        );
                      })}
                      {isInvoicingRole ? (
                        !societySuggestions.some(s => isSameSocietyName(s.name, societyInput)) && (
                          <button
                            className="w-full text-left px-4 py-2.5 text-sm focus:outline-none"
                            style={{ color: 'var(--gv-main)', fontFamily: "var(--font-brand), sans-serif", borderTop: '1px solid #F0EDE6' }}
                            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'color-mix(in srgb, var(--gv-main) 5%, transparent)'; }}
                            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                            onMouseDown={() => {
                              setSelectedSocietyId(null);
                              setSocietyError('');
                              setSocietyDropdownOpen(false);
                            }}
                          >
                            Create &quot;{societyInput}&quot;
                          </button>
                        )
                      ) : (
                        canOfferCreate && !createBlocked && (
                          <CreateDelegationRow name={typedName} onCreate={openCreate} />
                        )
                      )}
                    </div>
                  )}
                </div>
                {societyError && (
                  <p className="mt-1.5 text-xs" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}>
                    {societyError}
                  </p>
                )}
                {independentWarn && (
                  <div
                    role="status"
                    className="mt-2 flex items-start gap-2 rounded-xl"
                    style={{
                      padding: '10px 12px', fontFamily: OUTFIT, fontWeight: 500, fontSize: 12.5, lineHeight: 1.5, color: NEU.ink,
                      background: 'color-mix(in srgb, var(--gv-accent, var(--gv-accent-light)) 26%, transparent)',
                      boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--gv-accent) 32%, transparent)',
                    }}
                  >
                    <CircleAlert size={15} strokeWidth={2.4} style={{ color: '#8A6410', flexShrink: 0, marginTop: 1 }} aria-hidden />
                    <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>
                      {adoptableSociety ? 'This joins' : 'This creates'} a delegation called &quot;{typedSocietyName}&quot;.{' '}
                      {isInvoicingRole ? (
                        <>
                          {role === 'faculty-advisor' ? 'Faculty advisors' : 'Head delegates'} lead a school or society, so type its name here. Applying on your own?{' '}
                          <a href={`/conferences/${slug}/apply?role=delegate`} style={{ fontWeight: 700, textDecoration: 'underline', color: NEU.forest }}>
                            Apply as a delegate instead
                          </a>
                        </>
                      ) : (
                        <>
                          Applying on your own?{' '}
                          <button
                            type="button"
                            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)] rounded"
                            style={{ fontWeight: 700, textDecoration: 'underline', color: NEU.forest, background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
                            onClick={() => { setIsIndependent(true); setSocietyError(''); setSocietyDropdownOpen(false); }}
                          >
                            Choose Independent above
                          </button>
                        </>
                      )}
                    </span>
                  </div>
                )}
                {adoptionShown && (
                  <p
                    role="status"
                    className="mt-2 flex items-start gap-2"
                    // Clears the fixed nav pill when scrolled into view (prompt 85), like the role pages' 96.
                    style={{ fontFamily: OUTFIT, fontWeight: 500, fontSize: 12.5, lineHeight: 1.45, color: NEU.inkSoft, scrollMarginTop: 96 }}
                  >
                    <Check size={14} strokeWidth={2.8} style={{ color: NEU.green, flexShrink: 0, marginTop: 2 }} />
                    <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>
                      Matched to <span style={{ fontWeight: 800, color: NEU.ink }}>&quot;{adoptionShown.name}&quot;</span>,
                      a delegation already registered here. Continue uses it.
                    </span>
                  </p>
                )}
                {ledJoinShown && (
                  <p
                    role="status"
                    className="mt-2 flex items-start gap-2"
                    // Clears the fixed nav pill when scrolled into view (prompt 85), like the role pages' 96.
                    style={{ fontFamily: OUTFIT, fontWeight: 500, fontSize: 12.5, lineHeight: 1.45, color: NEU.inkSoft, scrollMarginTop: 96 }}
                  >
                    <Users size={14} strokeWidth={2.6} style={{ color: NEU.green, flexShrink: 0, marginTop: 2 }} />
                    <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>
                      <span style={{ fontWeight: 800, color: NEU.ink }}>{ledJoinShown.name}</span> already has a leader. You will join as another {role === 'head-delegate' ? 'Head Delegate' : 'Faculty Advisor'}, and you can buy more tickets for the delegation from your payments page once you are accepted.
                    </span>
                  </p>
                )}
                {canOfferCreate && (
                  societySuggestions.length === 0
                    ? <NoDelegationMatch name={typedName} onCreate={openCreate} blockedReason={createBlocked} />
                    : <CreateDelegationButton name={typedName} onCreate={openCreate} blockedReason={createBlocked} />
                )}
                {conference && (creatingDelegation || isInvoicingRole) && (() => {
                  const card = creatingDelegation ? (
                    <NewDelegationCard
                      name={typedName}
                      details={newDelegation}
                      onChange={setNewDelegation}
                      problems={newDelegationShownProblems}
                      conferenceId={conference.id}
                      userId={user?.id ?? null}
                      accessToken={session?.access_token ?? null}
                      previewing={previewing}
                      vertical={isInvoicingRole}
                    />
                  ) : (
                    // Before a delegation is picked or started the left column is
                    // never empty (owner, 31 Oct 2026): the delegation-to-be.
                    <DelegationPlaceholder
                      name={selectedSocietyId ? (societies.find(x => x.id === selectedSocietyId)?.name ?? typedName) : ''}
                    />
                  );
                  if (!isInvoicingRole) return card;
                  // Head delegates and faculty advisors (owner, 31 Oct 2026): two
                  // columns, the delegation where Independent used to be and
                  // the "With a delegation" picture beside it.
                  return (
                    <div className="grid items-stretch mt-4" style={{ gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                      <div className="min-w-0 [&>section]:mt-0 [&>section]:h-full">{card}</div>
                      <div className="min-w-0">
                        <TwoTabPick
                          value="society"
                          onChange={() => {}}
                          options={[{
                            key: 'society',
                            label: 'With a delegation',
                            image: '/onboarding/handshake-01.webp',
                            sub: role === 'faculty-advisor' ? 'The society or school you advise' : 'The society or school you lead',
                          }]}
                        />
                      </div>
                    </div>
                  );
                })()}
              </>
            )}
          </>
        )}

        {conference && user && session && (
          <CreateDelegationDialog
            open={createDelegationOpen}
            name={typedName}
            conferenceId={conference.id}
            conferenceLabel={conferenceAcronymLabel(conference)}
            userId={user.id}
            accessToken={session.access_token}
            previewing={previewing}
            themeStyle={themeCssVars(activeTheme)}
            reducedMotion={reducedMotion}
            onClose={() => setCreateDelegationOpen(false)}
            onSwitch={switchToDelegationRole}
            onApplyIndependently={() => {
              setCreateDelegationOpen(false);
              setIsIndependent(true);
              setSelectedSocietyId(null);
              setSocietyError('');
            }}
          />
        )}

        <WizardFooter onNext={handleContinue} nextLabel="Continue" primary />
      </WizardShell>
    );
  }

  /**
   * The faculty advisor's version of the advisor question (prompt 127). Their
   * own ticket is always their own role fee; advisors_pledged counts only the
   * advisors coming WITH them, each an Advisor Ticket at the advisor fee.
   */
  function renderAdditionalAdvisors() {
    const fee = roleConfig ? activePhaseFee(roleConfig).amount : 0;
    const cur = roleConfig?.fee_currency ?? conference?.fee_currency ?? '';
    const extra = willPledgeAdvisors === true && typeof advisorsPledged === 'number' ? advisorsPledged : 0;
    const font = "var(--font-brand), sans-serif";
    const choice = (on: boolean) => ({
      border: on ? `1.5px solid ${NEU.forest}` : '1.5px solid var(--gv-border)',
      backgroundColor: on ? 'color-mix(in srgb, var(--gv-main) 6%, transparent)' : 'transparent',
      color: on ? NEU.forest : '#6E5F4E',
      fontFamily: font,
    });
    return (
      <div className="pt-6 mb-2" style={{ borderTop: '1px solid #F0EDE6' }}>
        <h3 className="flex items-center gap-2 mb-3" style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3, color: 'var(--gv-on-surface)', fontFamily: font }}>
          <GraduationCap size={18} style={{ color: NEU.forest, flexShrink: 0 }} aria-hidden />
          Are Any Other Faculty Advisors Coming With You?
        </h3>
        <div className="flex gap-3" role="radiogroup" aria-label="Are any other faculty advisors coming with you?">
          <button
            type="button"
            role="radio"
            aria-checked={willPledgeAdvisors === true}
            onClick={() => {
              setWillPledgeAdvisors(true);
              setAdvisorsPledged(prev => (prev === '' || prev < 1 ? 1 : prev));
              setInvoicingError('');
            }}
            className="flex-1 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
            style={choice(willPledgeAdvisors === true)}
          >
            Yes
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={willPledgeAdvisors !== true}
            onClick={() => { setWillPledgeAdvisors(false); setInvoicingError(''); }}
            className="flex-1 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
            style={choice(willPledgeAdvisors !== true)}
          >
            No, just me
          </button>
        </div>

        {willPledgeAdvisors === true && (
          <div className="mt-4">
            <label htmlFor="gv-apply-extra-advisors" className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: font }}>
              How many other advisors?
            </label>
            <input
              id="gv-apply-extra-advisors"
              type="number"
              min={1}
              step={1}
              value={advisorsPledged}
              onChange={(e) => {
                const raw = e.target.value;
                setAdvisorsPledged(raw === '' ? '' : Math.max(1, Math.floor(Number(raw))));
                setInvoicingError('');
              }}
              className="w-full rounded-xl px-4 py-3 text-base sm:text-sm focus:outline-none"
              style={{ border: '1.5px solid var(--gv-border)', backgroundColor: 'var(--gv-surface)', color: 'var(--gv-on-surface)', fontFamily: font }}
              onFocus={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-main)'; }}
              onBlur={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-border)'; }}
            />
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--gv-muted)', fontFamily: font }}>
              Your own ticket is already included. Only count the advisors coming with you
            </p>
          </div>
        )}

        {fee > 0 && (
          <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 rounded-xl px-4 py-3" style={{ backgroundColor: 'color-mix(in srgb, var(--gv-main) 5%, transparent)', color: 'var(--gv-on-surface)', fontFamily: font, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
            <span>Your ticket <b>{formatFee(fee, cur)}</b></span>
            {extra > 0 && (
              <>
                <span aria-hidden style={{ color: 'var(--gv-muted)' }}>+</span>
                <span>{extra} Advisor Ticket{extra === 1 ? '' : 's'} <b>{formatFee(fee * extra, cur)}</b></span>
              </>
            )}
          </p>
        )}
      </div>
    );
  }

  function renderStepInvoicing() {
    const showSpots = coverMode === 'all' || coverMode === 'some';

    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={() => setStep(s => s - 1)}
        title="Paying for Your Delegation?"
        sub="Gavelling allows you to pay for your delegation's delegate fees directly for them."
      >
        <TwoTabPick
          compact
          value={coverMode}
          onChange={(key) => {
            const m = key as CoverMode;
            setCoverMode(m);
            setWillPledgeSpots(m !== 'none');
            setInvoicingError('');
          }}
          options={[
            {
              key: 'all',
              label: 'Yes, all of them',
              icon: <Coins size={46} strokeWidth={1.8} style={{ color: NEU.deepGold }} />,
              sub: 'I pay for every delegate in my delegation',
            },
            {
              key: 'some',
              label: 'Some of them',
              icon: <UserCheck size={46} strokeWidth={1.8} style={{ color: NEU.deepGold }} />,
              sub: 'I pay for the delegates I choose, the rest pay their own',
            },
            {
              key: 'none',
              label: 'No',
              icon: <Users size={46} strokeWidth={1.8} style={{ color: NEU.forest }} />,
              sub: 'My delegates will pay their own way',
            },
          ]}
        />

        <div className="mt-6" />

        {showSpots && (
          <div className="mb-6">
            <label className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              {role === 'head-delegate' ? 'How many delegates will your delegation have, besides you?' : 'How many delegates will your delegation have?'}
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={spotsPledged}
              onChange={(e) => {
                const raw = e.target.value;
                setSpotsPledged(raw === '' ? '' : Math.max(1, Math.floor(Number(raw))));
                setInvoicingError('');
              }}
              className="w-full rounded-xl px-4 py-3 text-base sm:text-sm focus:outline-none"
              style={{ border: '1.5px solid var(--gv-border)', backgroundColor: 'var(--gv-surface)', color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}
              onFocus={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-main)'; }}
              onBlur={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-border)'; }}
            />
            {coverMode === 'some' && expectedTyped > 0 && (
              <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
                <span className="font-semibold text-sm" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                  How many delegates will you pay for?
                </span>
                <span className="inline-flex items-center gap-1" role="group" aria-label="How many delegates will you pay for">
                  <button type="button" aria-label="One fewer" aria-disabled={payFor <= 1}
                    onClick={() => { if (payFor > 1) setPayForCount(payFor - 1); }}
                    className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main)]"
                    style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'none', color: 'var(--gv-main)', cursor: payFor <= 1 ? 'default' : 'pointer', opacity: payFor <= 1 ? 0.4 : 1 }}>
                    <Minus size={16} strokeWidth={2.4} aria-hidden />
                  </button>
                  <output aria-live="polite" style={{ minWidth: 28, textAlign: 'center', fontSize: 16, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>{payFor}</output>
                  <button type="button" aria-label="One more" aria-disabled={payFor >= expectedTyped}
                    onClick={() => { if (payFor < expectedTyped) setPayForCount(payFor + 1); }}
                    className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main)]"
                    style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'none', color: 'var(--gv-main)', cursor: payFor >= expectedTyped ? 'default' : 'pointer', opacity: payFor >= expectedTyped ? 0.4 : 1 }}>
                    <Plus size={16} strokeWidth={2.4} aria-hidden />
                  </button>
                </span>
              </div>
            )}
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
              {coverMode === 'some'
                ? 'You choose who these tickets cover once your delegates join. Everyone else pays their own fee.'
                : 'We will generate an invoice for each delegate in your delegation. You can add or remove delegates at any time. Delegates can also pay for themselves at any point.'}
            </p>
          </div>
        )}

        {/* Parallel question, quieter treatment than the big yes/no above —
            same step, a second decision rather than a second full screen.
            A faculty advisor is asked only about the advisors coming with them. */}
        {role === 'faculty-advisor' ? renderAdditionalAdvisors() : (
          <div className="pt-6 mb-2" style={{ borderTop: '1px solid #F0EDE6' }}>
            <label className="flex items-center gap-2 font-semibold text-sm mb-3" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              <GraduationCap size={16} style={{ color: NEU.forest }} />
              Paying for advisor tickets?
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { setWillPledgeAdvisors(true); setInvoicingError(''); }}
                className="flex-1 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
                style={{
                  border: willPledgeAdvisors === true ? `1.5px solid ${NEU.forest}` : '1.5px solid var(--gv-border)',
                  backgroundColor: willPledgeAdvisors === true ? 'color-mix(in srgb, var(--gv-main) 6%, transparent)' : 'transparent',
                  color: willPledgeAdvisors === true ? NEU.forest : '#6E5F4E',
                  fontFamily: "var(--font-brand), sans-serif",
                }}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => { setWillPledgeAdvisors(false); setInvoicingError(''); }}
                className="flex-1 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
                style={{
                  border: willPledgeAdvisors === false ? `1.5px solid ${NEU.forest}` : '1.5px solid var(--gv-border)',
                  backgroundColor: willPledgeAdvisors === false ? 'color-mix(in srgb, var(--gv-main) 6%, transparent)' : 'transparent',
                  color: willPledgeAdvisors === false ? NEU.forest : '#6E5F4E',
                  fontFamily: "var(--font-brand), sans-serif",
                }}
              >
                No
              </button>
            </div>

            {willPledgeAdvisors === true && (
              <div className="mt-4">
                <label className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                  How many advisor tickets will you pay for?
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={advisorsPledged}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setAdvisorsPledged(raw === '' ? '' : Math.max(1, Math.floor(Number(raw))));
                    setInvoicingError('');
                  }}
                  className="w-full rounded-xl px-4 py-3 text-base sm:text-sm focus:outline-none"
                  style={{ border: '1.5px solid var(--gv-border)', backgroundColor: 'var(--gv-surface)', color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}
                  onFocus={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-main)'; }}
                  onBlur={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--gv-border)'; }}
                />
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                  Tickets stay with your delegation once purchased, pooled the same way as delegate spots.
                </p>
              </div>
            )}
          </div>
        )}

        {invoicingError && (
          <p className="mt-3 text-xs text-center" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}>
            {invoicingError}
          </p>
        )}

        <WizardFooter
          onNext={handleContinue}
          nextLabel={step >= totalSteps ? (previewing ? 'Return to settings' : submitting ? 'Submitting…' : (isEditMode ? 'Resubmit application' : payWithApplication ? 'Continue to payment' : 'Submit application')) : 'Continue'}
          primary
          disabled={submitting}
        />
      </WizardShell>
    );
  }

  function renderStep3Preferences() {
    const subtitle = committeesOnly
      ? 'Rank the committees you would most like to sit in.'
      : countriesOnly
      ? 'Rank the countries you would most like to represent.'
      : 'Rank the committee-and-country pairings you would most like to represent.';
    const atMax = preferences.length >= 8;

    // Every mutator snapshots the scroll anchor first so the layout effect can
    // keep the picker from jumping when the ranking panel above grows/shrinks.
    const addPref = (entry: Preference) => {
      anchorPrefScroll();
      setPreferences(prev => (prev.length >= 8 ? prev : [...prev, entry]));
    };
    const removeAt = (i: number) => {
      anchorPrefScroll();
      setPreferences(prev => prev.filter((_, x) => x !== i));
    };
    const move = (i: number, dir: -1 | 1) => {
      anchorPrefScroll();
      setPreferences(prev => {
        const j = i + dir;
        if (j < 0 || j >= prev.length) return prev;
        const next = [...prev];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      });
    };
    // Native HTML5 drag reorder, same mechanics as QuestionBuilder's block
    // reorder — the index correction accounts for the removed item shifting
    // every later index down by one before the reinsertion.
    const handlePrefDrop = (dropIdx: number) => {
      const from = prefDragIndexRef.current;
      prefDragIndexRef.current = null;
      setPrefDragOverIndex(null);
      if (from === null || from === dropIdx) return;
      anchorPrefScroll();
      setPreferences(prev => {
        const reordered = [...prev];
        const [moved] = reordered.splice(from, 1);
        reordered.splice(from < dropIdx ? dropIdx - 1 : dropIdx, 0, moved);
        return reordered;
      });
    };
    const committeeRank = (id: string) => {
      const i = preferences.findIndex(p => p.committeeId === id);
      return i < 0 ? null : i + 1;
    };
    const isCountrySelected = (id: string, code: string) =>
      preferences.some(p => p.committeeId === id && p.countryCode === code);
    const toggleCommitteeOnly = (c: CommitteeOption) => {
      setPrefError('');
      const i = preferences.findIndex(p => p.committeeId === c.id);
      if (i >= 0) removeAt(i);
      else addPref({ committeeId: c.id, committeeName: c.name, countryCode: '', countryName: '' });
    };
    const toggleCountry = (c: CommitteeOption, slot: CountrySlot) => {
      setPrefError('');
      const i = preferences.findIndex(p => p.committeeId === c.id && p.countryCode === slot.country_code);
      if (i >= 0) removeAt(i);
      else addPref({ committeeId: c.id, committeeName: c.name, countryCode: slot.country_code, countryName: slot.country_name });
    };

    const rankedPanel = preferences.length > 0 && (
      <NeuInset className="mb-5" style={{ padding: 12 }}>
        <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.2em', color: NEU.muted, marginBottom: 10, marginLeft: 2 }}>
          YOUR RANKING · {preferences.length}
        </p>
        {/* Was "Drag to reorder your preferences." — which told a phone user to
            do the one thing their device cannot do. Describe the buttons. */}
        <p style={{ fontFamily: OUTFIT, fontSize: 11, color: NEU.inkSoft, marginBottom: 8, marginLeft: 2 }}>
          Use the arrows to reorder. Rank 1 is your first choice.
        </p>
        <div className="flex flex-col gap-2">
          {preferences.map((p, i) => (
            <div key={`${p.committeeId}-${p.countryCode}`}>
              {prefDragOverIndex === i && prefDragOverIndex !== prefDragIndexRef.current && (
                <div className="h-0.5 rounded-full mx-2 mb-2" style={{ backgroundColor: 'var(--gv-main)' }} />
              )}
              <RankedRow
                index={i}
                total={preferences.length}
                committee={committees.find(c => c.id === p.committeeId)}
                countryCode={p.countryCode}
                countryName={p.countryName}
                onMove={(dir) => move(i, dir)}
                onRemove={() => removeAt(i)}
                reducedMotion={reducedMotion}
                isDragging={prefDragIndexRef.current === i}
                onDragStart={() => { prefDragIndexRef.current = i; }}
                onDragOver={(e) => { e.preventDefault(); setPrefDragOverIndex(i); }}
                onDrop={() => handlePrefDrop(i)}
                onDragEnd={() => { prefDragIndexRef.current = null; setPrefDragOverIndex(null); }}
              />
            </div>
          ))}
        </div>
      </NeuInset>
    );

    // ── Loading skeleton while slots + availability load.
    if (prefDataLoading && !prefDataLoaded) {
      return (
        <WizardShell
          step={step}
          total={totalSteps}
          labels={stepLabels}
          minBodyHeight={STEP_MIN_BODY}
          extraChrome={wizardExtraChrome}
          onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
          title="Your Preferences"
          sub={subtitle}
        >
          <div className="flex items-center justify-center py-16">
            <Loader size={56} />
          </div>
        </WizardShell>
      );
    }

    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
        title="Your Preferences"
        sub={subtitle}
      >
        {minPrefs > 0 && (
          <p className="mb-4" style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.muted }}>
            Pick and order at least <span style={{ fontWeight: 800, color: NEU.ink, fontVariantNumeric: 'tabular-nums' }}>{minPrefs}</span>
            {atMax ? ' · maximum of 8 reached' : ' · rank up to 8'}.{hideTaken ? ' Taken allocations are not shown.' : ''}
          </p>
        )}

        {rankedPanel}

        {/* ── Picker ────────────────────────────────────────────────────────
            Scrollable, fixed-height viewport for the committee list. Expanding
            a committee's country tray now scrolls WITHIN this box instead of
            growing the page, so opening a committee never shifts / re-orders the
            list above it (the jarring reflow the old inline layout caused).

            POINTER ONLY, from 640px up. On a phone the box was 58vh (471px of
            an 812px screen) starting just below the fold, with
            `overscroll-behavior: contain` deliberately blocking scroll
            chaining — so a swipe anywhere in the lower two thirds of the
            screen scrolled the committee list and never the page, and
            Continue (measured at y 863) could not be reached by the natural
            gesture. A phone has nothing to gain from the inner scrollport
            anyway: the tray it protects against reflow is the whole screen
            there. Below 640px the list simply grows and the page scrolls. */}
        <style>{PREF_PICKER_CSS}</style>
        <div
          className="pref-picker-scroll"
          style={{
            paddingRight: 4,
            marginRight: -4,
          }}
        >
        {committees.length === 0 ? (
          <NeuInset style={{ padding: 20 }}>
            <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.muted, textAlign: 'center' }}>
              This conference hasn&apos;t published its committees yet. You can still submit. The organisers will assign you.
            </p>
          </NeuInset>
        ) : committeesOnly ? (
          <div className="flex flex-col gap-3">
            {committees.map(c => {
              const info = committeeSlotInfo(c.id);
              return (
                <ApplyCommitteeCard
                  key={c.id}
                  committee={c}
                  badge={<DifficultyBadge difficulty={c.difficulty} />}
                  openCount={info.openCount}
                  totalCount={info.total}
                  rank={committeeRank(c.id)}
                  active={false}
                  disabled={info.full || (atMax && committeeRank(c.id) == null)}
                  showAvailability={info.total > 0}
                  onClick={() => toggleCommitteeOnly(c)}
                  reducedMotion={reducedMotion}
                />
              );
            })}
          </div>
        ) : countriesOnly ? (
          <div className="flex flex-col gap-5">
            {committees.map(c => {
              const info = committeeSlotInfo(c.id);
              if (info.total === 0) return null;
              const monogram = (c.abbreviation || c.name).slice(0, 3).toUpperCase();
              return (
                <div key={c.id}>
                  <div className="flex flex-wrap items-center gap-2.5 mb-2.5">
                    <LogoDisc src={c.logo_url} alt={c.name} size={30} fallbackText={monogram} />
                    <span className="min-w-0">
                      <span className="block" style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, lineHeight: 1.2, color: NEU.ink, overflowWrap: 'anywhere' }}>
                        {c.abbreviation || c.name}
                      </span>
                      {c.abbreviation && c.abbreviation !== c.name && (
                        <span className="block" style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 10.5, lineHeight: 1.25, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
                          {c.name}
                        </span>
                      )}
                    </span>
                    <DifficultyBadge difficulty={c.difficulty} />
                    {info.full && (
                      <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, color: '#8B2020' }}>Full</span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {info.slots.map(slot => {
                      const isTaken = info.taken.has(slot.country_code);
                      if (isTaken && hideTaken) return null;
                      return (
                        <CountryChip
                          key={slot.id}
                          code={slot.country_code}
                          name={slot.country_name}
                          taken={atMax && !isCountrySelected(c.id, slot.country_code)}
                          selected={isCountrySelected(c.id, slot.country_code)}
                          onClick={() => toggleCountry(c, slot)}
                          reducedMotion={reducedMotion}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          // full mode: committee card → expand → country tray
          <div className="flex flex-col gap-3">
            {committees.map(c => {
              const info = committeeSlotInfo(c.id);
              const expanded = expandedCommitteeId === c.id;
              const chosenHere = preferences.filter(p => p.committeeId === c.id).length;
              return (
                <div key={c.id}>
                  <ApplyCommitteeCard
                    committee={c}
                    badge={<DifficultyBadge difficulty={c.difficulty} />}
                    openCount={info.openCount}
                    totalCount={info.total}
                    rank={null}
                    active={expanded || chosenHere > 0}
                    disabled={hideTaken && info.full && chosenHere === 0}
                    showAvailability={info.total > 0}
                    onClick={() => setExpandedCommitteeId(prev => (prev === c.id ? null : c.id))}
                    reducedMotion={reducedMotion}
                  />
                  {expanded && (
                    <NeuInset className="mt-2" style={{ padding: 12 }}>
                      {info.total === 0 ? (
                        <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.muted, textAlign: 'center', padding: '6px 0' }}>
                          No countries listed for this committee yet.
                        </p>
                      ) : (
                        <>
                        {/* Free-vs-taken summary — mirrors the conference-portal
                            roster: how many allocations are still open to pick. */}
                        <div className="flex items-center justify-between mb-2.5" style={{ paddingLeft: 2 }}>
                          <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.14em', color: NEU.muted }}>
                            PICK AN ALLOCATION
                          </span>
                          <span
                            className="inline-flex items-center gap-1"
                            style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10.5, letterSpacing: '0.02em', color: info.openCount <= 0 ? '#8B2020' : NEU.green, fontVariantNumeric: 'tabular-nums' }}
                          >
                            {info.openCount <= 0 ? 'All taken' : `${info.openCount} of ${info.total} free`}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {info.slots.map(slot => {
                            if (hideTaken && info.taken.has(slot.country_code)) return null;
                            const selected = isCountrySelected(c.id, slot.country_code);
                            return (
                              <CountryChip
                                key={slot.id}
                                code={slot.country_code}
                                name={slot.country_name}
                                taken={atMax && !selected}
                                selected={selected}
                                onClick={() => toggleCountry(c, slot)}
                                reducedMotion={reducedMotion}
                              />
                            );
                          })}
                        </div>
                        </>
                      )}
                    </NeuInset>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </div>

        {prefError && (
          <p className="mt-4 text-xs text-center" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
            {prefError}
          </p>
        )}

        {/* Genuinely optional only when the conference sets no minimum (minPrefs
            === 0) AND nothing has been ranked — then this reads as a skip link,
            exactly like an optional onboarding question. Otherwise it's a real
            required "Continue" (handleContinue blocks below the minimum). */}
        <WizardFooter
          onNext={handleContinue}
          nextLabel={minPrefs === 0 && preferences.length === 0 ? 'Skip this question' : 'Continue'}
          primary={!(minPrefs === 0 && preferences.length === 0)}
        />
      </WizardShell>
    );
  }

  function renderStepExperience() {
    // Experience can be the very first step for roles with no society/
    // preference steps (chair, observer) — there's nowhere to go back to then.
    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
        title="About You"
        sub="Set your MUN level, or import it from your MUN CV."
      >
        {(() => {
          // Choosable experience slider. The applicant DRAGS the thumb between
          // the four band stops (Beginner→Expert) — same thresholds as their
          // profile MUN rank — and whatever the slider shows is what submits as
          // experience_level. It can also be AUTOFILLED from the MUN CV: the
          // "Import" button and adding a conference both set it to the derived
          // level (cvEntryCount → experienceProgress).
          const bands = EXPERIENCE_BANDS;
          const n = bands.length;
          const cvDerived = experienceProgress(cvEntryCount);
          const chosenLevel = experienceLevel || cvDerived.level;
          const chosenIdx = Math.max(0, bands.findIndex(b => b.level === chosenLevel));
          const pct = (chosenIdx / (n - 1)) * 100;
          const accent = EXPERIENCE_ACCENT[chosenLevel] ?? NEU.deepGold;
          const RankIcon = EXPERIENCE_ICON[chosenLevel] ?? GraduationCap;

          const setLevelByIdx = (idx: number) => {
            const clamped = Math.min(n - 1, Math.max(0, idx));
            setExperienceLevel(bands[clamped].level);
          };
          const levelFromClientX = (clientX: number) => {
            const el = expTrackRef.current;
            if (!el) return;
            const r = el.getBoundingClientRect();
            if (r.width <= 0) return;
            const frac = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
            setLevelByIdx(Math.round(frac * (n - 1)));
          };
          const onTrackPointerDown = (e: React.PointerEvent) => {
            e.preventDefault();
            levelFromClientX(e.clientX);
            const move = (ev: PointerEvent) => levelFromClientX(ev.clientX);
            const up = () => {
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
          };
          const onTrackKeyDown = (e: React.KeyboardEvent) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setLevelByIdx(chosenIdx - 1); }
            else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setLevelByIdx(chosenIdx + 1); }
            else if (e.key === 'Home') { e.preventDefault(); setLevelByIdx(0); }
            else if (e.key === 'End') { e.preventDefault(); setLevelByIdx(n - 1); }
          };
          const matchesCv = chosenLevel === cvDerived.level;
          return (
            <div className="mb-2">
              {/* ── Step imagery — the same onboarding photography used across
                  the apply flow, so "About you" no longer reads as a bare form. ── */}
              <div
                aria-hidden
                className="relative w-full overflow-hidden mb-5"
                style={{
                  height: 132,
                  borderRadius: 20,
                  backgroundImage: 'url(/onboarding/graduation-01.webp)',
                  backgroundSize: 'cover',
                  backgroundPosition: 'center 38%',
                  boxShadow: NEU.out,
                }}
              >
                <div
                  className="absolute inset-0"
                  style={{ background: 'linear-gradient(180deg, rgba(22,48,31,0.10) 0%, rgba(22,48,31,0.42) 100%)' }}
                />
              </div>

              {/* ── Level hero — the delegate-rank insignia, sized up so the
                  applicant's tier is the visual anchor of the step. ── */}
              {(() => {
                const heroAccent = LEVEL_ACCENT[chosenLevel] ?? NEU.deepGold;
                const heroLabel = chosenLevel ? chosenLevel.charAt(0).toUpperCase() + chosenLevel.slice(1) : 'Unranked';
                return (
                  <div className="flex items-center gap-3.5 mb-4">
                    <span
                      className="inline-flex items-center justify-center flex-shrink-0"
                      style={{
                        width: 54, height: 54, borderRadius: 9999,
                        background: `linear-gradient(150deg, ${heroAccent}26, ${heroAccent}12)`,
                        border: `1.5px solid ${heroAccent}55`,
                        boxShadow: NEU.outSm,
                      }}
                    >
                      <LevelInsignia level={chosenLevel} size={40} />
                    </span>
                    <div className="min-w-0">
                      <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.16em', color: NEU.muted, marginBottom: 2 }}>
                        YOUR MUN LEVEL
                      </p>
                      <p style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 20, color: NEU.ink, lineHeight: 1.1 }}>
                        {heroLabel}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Choosable level slider — drag the thumb, click a stop/label, or
                  use the arrow keys; snaps to one of the four bands. */}
              <div
                ref={expTrackRef}
                role="slider"
                tabIndex={0}
                aria-label="MUN experience level"
                aria-valuemin={1}
                aria-valuemax={n}
                aria-valuenow={chosenIdx + 1}
                aria-valuetext={bands[chosenIdx]?.label}
                onPointerDown={onTrackPointerDown}
                onKeyDown={onTrackKeyDown}
                className="relative select-none focus:outline-none"
                style={{ height: 34, cursor: 'pointer', touchAction: 'none' }}
              >
                {/* Inset neu track */}
                <div
                  className="absolute left-0 right-0"
                  style={{ top: '50%', transform: 'translateY(-50%)', height: 8, borderRadius: 9999, backgroundColor: NEU.base, boxShadow: NEU.inSm }}
                />
                {/* Filled portion */}
                <div
                  className="absolute"
                  style={{ top: '50%', transform: 'translateY(-50%)', left: 0, width: `${pct}%`, height: 8, borderRadius: 9999, background: `linear-gradient(90deg, ${accent}CC, ${accent})`, transition: 'width 320ms cubic-bezier(0.22,1,0.36,1)' }}
                />
                {/* Band stops — each clickable to jump to that level */}
                {bands.map((b, i) => {
                  const on = i <= chosenIdx;
                  return (
                    <button
                      key={b.level}
                      type="button"
                      tabIndex={-1}
                      aria-label={`Set level to ${b.label}`}
                      onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); setLevelByIdx(i); }}
                      className="absolute focus:outline-none"
                      style={{
                        left: `${(i / (n - 1)) * 100}%`, top: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: 40, height: 40, borderRadius: 9999,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
                      }}
                    >
                      <span
                        aria-hidden
                        className="block"
                        style={{
                          width: 13, height: 13, borderRadius: 9999, margin: '0 auto',
                          background: on ? accent : NEU.surface,
                          border: `2px solid ${on ? 'var(--gv-surface)' : 'var(--gv-border)'}`,
                          boxShadow: NEU.outSm,
                        }}
                      />
                    </button>
                  );
                })}
                {/* Thumb, carries the current rank insignia */}
                <span
                  aria-hidden
                  className="absolute flex items-center justify-center"
                  style={{
                    left: `${pct}%`, top: '50%', transform: 'translate(-50%, -50%)',
                    width: 30, height: 30, borderRadius: 9999,
                    background: `radial-gradient(120% 120% at 30% 25%, ${accent} 0%, ${accent}CC 70%)`,
                    border: '3px solid var(--gv-surface)', boxShadow: `0 3px 9px ${accent}66, ${NEU.outSm}`,
                    transition: 'left 320ms cubic-bezier(0.22,1,0.36,1)',
                    pointerEvents: 'none',
                  }}
                >
                  <RankIcon size={14} strokeWidth={2.4} style={{ color: '#FAF8F3' }} />
                </span>
              </div>
              {/* Stop labels — also clickable */}
              <div className="flex justify-between mt-2">
                {bands.map((b, i) => (
                  <button
                    key={b.level}
                    type="button"
                    onClick={() => setLevelByIdx(i)}
                    className="focus:outline-none"
                    style={{
                      fontFamily: OUTFIT, fontSize: 10.5,
                      fontWeight: i === chosenIdx ? 800 : 600,
                      color: i === chosenIdx ? accent : 'var(--gv-muted)',
                      flex: '1 1 0',
                      textAlign: i === 0 ? 'left' : i === n - 1 ? 'right' : 'center',
                      background: 'transparent', border: 'none', padding: 0, cursor: 'pointer',
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <p className="text-xs mt-3" style={{ color: '#6E5F4E', fontFamily: OUTFIT, lineHeight: 1.5 }}>
                {matchesCv
                  ? (cvDerived.nextLabel
                      ? `This matches your MUN CV (${cvEntryCount} conference${cvEntryCount === 1 ? '' : 's'} → ${cvDerived.label}). Add ${cvDerived.remaining} more to reach ${cvDerived.nextLabel}.`
                      : `This matches your MUN CV, ${cvDerived.label}, the top rank. Nicely done.`)
                  : `Your MUN CV suggests ${cvDerived.label} (${cvEntryCount} conference${cvEntryCount === 1 ? '' : 's'}). Import to match, or keep your choice.`}
              </p>

              {/* ── CV action: import (re-pull the live conference count). The
                  separate "Add a conference" button was removed — importing from
                  the MUN CV is the single, clear affordance now. ── */}
              <div className="mt-5">
                <button
                  type="button"
                  onClick={refreshCvCount}
                  disabled={cvRefreshing}
                  className="w-full flex items-center justify-center gap-2.5 rounded-2xl px-5 py-3.5 focus:outline-none"
                  style={{
                    backgroundColor: NEU.surface,
                    boxShadow: cvRefreshing ? NEU.inSm : NEU.out,
                    border: '1.5px solid color-mix(in srgb, var(--gv-accent) 40%, transparent)',
                    cursor: cvRefreshing ? 'default' : 'pointer',
                    transition: `box-shadow 220ms ${EASE}, transform 220ms ${EASE}`,
                  }}
                  onMouseEnter={(e) => { if (!cvRefreshing) { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outHover; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; } }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = cvRefreshing ? NEU.inSm : NEU.out; (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; }}
                >
                  <Emoji3D name="Counterclockwise arrows button" size={26} fallback={Sparkles} fallbackColor={NEU.deepGold} />
                  <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13.5, color: NEU.ink }}>
                    {cvRefreshing ? 'Importing…' : 'Import from my MUN CV'}
                  </span>
                </button>
                {/* How many conferences the delegate already has on their CV. */}
                <p className="text-center text-xs font-semibold mt-2.5" style={{ color: 'var(--gv-muted)', fontFamily: OUTFIT }}>
                  You have <span style={{ fontWeight: 800, color: NEU.ink, fontVariantNumeric: 'tabular-nums' }}>{cvEntryCount}</span> conference{cvEntryCount === 1 ? '' : 's'} on your MUN CV
                </p>
              </div>
            </div>
          );
        })()}

        <WizardFooter onNext={handleContinue} nextLabel="Continue" primary />
      </WizardShell>
    );
  }

  /**
   * Chair/secretariat MUN-experience step (organiser-toggled via
   * application_role_configs.collect_mun_experience). A real list of
   * conferences OWNED by this application — a snapshot taken now, never a
   * live view of the applicant's MUN CV. No beginner-to-expert rank anywhere
   * here; applications.experience_level still gets written at submit exactly
   * as it does for every role, this step just never shows or edits it.
   *
   * An empty list is a valid, complete answer — a first-time chair is a real
   * applicant, so nothing here blocks Continue.
   */
  function renderStepMunExperience() {
    const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();
    const isAlreadyOnCv = (e: ExperienceEntry): boolean => {
      // An imported entry stays recognized as "from the CV" even after being
      // edited — source_cv_entry_id is never cleared by an edit, so a typo
      // fixed here never rewrites CV history via Save-to-CV.
      if (e.source_cv_entry_id) return true;
      if (!munCvRows) return false;
      return munCvRows.some(row =>
        norm(row.conference_name) === norm(e.conference_name)
        && norm(row.committee) === norm(e.committee)
        && norm(row.event_date) === norm(e.event_date)
      );
    };
    const newEntries = experienceEntries.filter(e => !isAlreadyOnCv(e));

    const importedCvIds = new Set(
      experienceEntries.map(e => e.source_cv_entry_id).filter((id): id is string => !!id),
    );
    const importableRows = (munCvRows ?? []).filter(row => !importedCvIds.has(row.id));

    // Newest first by event date; entries with no date sort last. Stable sort
    // keeps same-date (or both-null) entries in their original append order,
    // which stands in for "created order" without a separate timestamp.
    const sortedEntries = [...experienceEntries].sort((a, b) => {
      const ad = a.event_date ? new Date(a.event_date).getTime() : -Infinity;
      const bd = b.event_date ? new Date(b.event_date).getTime() : -Infinity;
      return bd - ad;
    });

    function openAddEntry() {
      setMunExpEditing(null);
      setMunExpModalOpen(true);
    }
    function openEditEntry(entry: ExperienceEntry) {
      setMunExpEditing(entry);
      setMunExpModalOpen(true);
    }
    function removeEntry(id: string) {
      // Removes from THIS application only — never touches the MUN CV, so no
      // confirmation dialog.
      setExperienceEntries(prev => prev.filter(e => e.id !== id));
    }
    function handleImportFromCv() {
      if (!munCvRows || importableRows.length === 0) return;
      const imported: ExperienceEntry[] = importableRows.map(row => ({
        id: crypto.randomUUID(),
        source_cv_entry_id: row.id,
        entry_type: row.entry_type,
        conference_name: row.conference_name,
        committee: row.committee,
        allocation: row.allocation,
        event_date: row.event_date,
        awards: row.awards,
        description: row.description,
        logo_url: row.logo_url ?? null,
      }));
      setExperienceEntries(prev => [...prev, ...imported]);
    }
    async function handleSaveToMunCv() {
      // Preview never writes, not even to the organizer's own real MUN CV.
      if (previewing) return;
      if (!session || !user || savingToCv || newEntries.length === 0) return;
      setSavingToCv(true);
      setCvSaveError('');
      const supabase = getAuthedClient(session.access_token);
      const rows = newEntries.map(e => ({
        user_id: user.id,
        source: 'manual' as const,
        entry_type: e.entry_type,
        conference_name: e.conference_name,
        committee: e.committee,
        allocation: e.allocation,
        expertise_level: null,
        event_date: e.event_date,
        awards: e.awards,
        award: e.awards[0] ?? 'None',
        photos: [] as string[],
        description: e.description,
        logo_url: null,
        conference_id: null,
      }));
      try {
        const { data, error } = await supabase.from('mun_cv_entries').insert(rows).select('id');
        if (error) throw error;
        if (!data || data.length !== rows.length) {
          throw new UserFacingError('Could not save to your MUN CV. Please try again.');
        }
        setCvSaveResult({ addedCount: rows.length });
        await loadMunCvRows();
        await refreshCvCount();
      } catch (err: unknown) {
        setCvSaveError(friendlyError(err, 'Could not save to your MUN CV. Please try again.'));
      } finally {
        setSavingToCv(false);
      }
    }

    const importLabel =
      munCvRows === null ? 'Loading your MUN CV…'
      : munCvRows.length === 0 ? 'Import from my MUN CV'
      : importableRows.length === 0 ? 'Everything on your MUN CV is already here'
      : `Import ${importableRows.length} from my MUN CV`;
    const importDisabled = munCvRows === null || importableRows.length === 0;

    const saveLabel =
      savingToCv ? 'Saving…'
      : newEntries.length === 0 ? 'Everything here is already on your MUN CV'
      : `Add ${newEntries.length} new conference${newEntries.length === 1 ? '' : 's'} to your MUN CV`;
    const saveDisabled = savingToCv || newEntries.length === 0 || munCvRows === null;

    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={step > 1 ? () => setStep(s => s - 1) : undefined}
        title="MUN Experience"
        sub="The conferences you have chaired or staffed. A conference you add here is saved to your MUN CV too."
      >
        {/* Owner, 31 Oct 2026: Add a conference sits at the very top of the step. */}
        <button
          type="button"
          onClick={openAddEntry}
          className="flex items-center justify-center gap-2.5 w-full focus:outline-none"
          style={{
            fontFamily: OUTFIT,
            fontWeight: 700,
            fontSize: 14,
            color: NEU.forest,
            padding: sortedEntries.length > 0 ? '14px 20px' : '22px 20px',
            borderRadius: 18,
            border: '2px dashed color-mix(in srgb, var(--gv-main) 18%, transparent)',
            backgroundColor: NEU.surface,
            boxShadow: NEU.outSm,
            cursor: 'pointer',
            transition: `all 200ms ${EASE}`,
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'; (e.currentTarget as HTMLElement).style.borderColor = NEU.forest; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSm; (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; (e.currentTarget as HTMLElement).style.borderColor = 'color-mix(in srgb, var(--gv-main) 18%, transparent)'; }}
        >
          <Plus size={17} strokeWidth={2.6} />
          {sortedEntries.length > 0 ? 'Add another conference' : 'Add a conference'}
        </button>
        <div className="flex justify-center mt-2.5">
          <button
            type="button"
            onClick={() => setCvImportOpen(true)}
            className="inline-flex items-center gap-1.5 focus:outline-none"
            style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: 'var(--gv-main)', textDecoration: 'underline', textUnderlineOffset: 3, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 2px' }}
          >
            <Upload size={15} strokeWidth={1.5} aria-hidden />
            Import from a template
          </button>
        </div>
        {cvImportOpen && (
          <CvImportPopup
            theme="conference"
            existing={[...experienceEntries, ...(munCvRows ?? [])]}
            onImport={importCvDrafts}
            onClose={() => setCvImportOpen(false)}
          />
        )}

        {sortedEntries.length > 0 && (
          <div className="flex flex-col gap-3 mt-4 mb-4">
            {sortedEntries.map(entry => (
              <CVSummaryRow
                key={entry.id}
                entry={{ ...entry, logo_url: entry.logo_url ?? null }}
                onEdit={() => openEditEntry(entry)}
                onRemove={() => removeEntry(entry.id)}
              />
            ))}
          </div>
        )}


        {/* Owner, 31 Oct 2026: shown only when the CV has entries this application does not. */}
        {munCvRows !== null && importableRows.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={handleImportFromCv}
            disabled={importDisabled}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl px-5 py-3 focus:outline-none"
            style={{
              backgroundColor: NEU.surface,
              boxShadow: importDisabled ? NEU.inSm : NEU.outSm,
              border: '1.5px solid color-mix(in srgb, var(--gv-accent) 40%, transparent)',
              cursor: importDisabled ? 'default' : 'pointer',
              opacity: munCvRows === null ? 0.7 : 1,
              transition: `box-shadow 220ms ${EASE}`,
            }}
            onMouseEnter={(e) => { if (!importDisabled) (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = importDisabled ? NEU.inSm : NEU.outSm; }}
          >
            <Emoji3D name="Counterclockwise arrows button" size={22} fallback={Sparkles} fallbackColor={NEU.deepGold} />
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, color: NEU.ink }}>{importLabel}</span>
          </button>
          {munCvRows !== null && munCvRows.length === 0 && (
            <p className="text-center text-xs mt-2" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
              Nothing on your MUN CV yet.{' '}
              <Link href="/account/cv" className="font-bold" style={{ color: NEU.forest, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                Add conferences there
              </Link>
              , then come back to import them.
            </p>
          )}
        </div>
        )}

        {/* Shown only when this application holds conferences not yet on the MUN CV
            (new ones save themselves; this catches a save that failed). */}
        {!previewing && newEntries.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            onClick={handleSaveToMunCv}
            disabled={saveDisabled}
            className="w-full flex items-center justify-center gap-2.5 rounded-2xl px-5 py-3 focus:outline-none"
            style={{
              backgroundColor: cvSaveResult ? 'color-mix(in srgb, var(--gv-main) 8%, transparent)' : NEU.surface,
              boxShadow: saveDisabled ? NEU.inSm : NEU.outSm,
              border: cvSaveResult ? '1.5px solid color-mix(in srgb, var(--gv-main) 30%, transparent)' : '1.5px solid var(--gv-border)',
              cursor: saveDisabled ? 'default' : 'pointer',
              transition: `box-shadow 220ms ${EASE}`,
            }}
            onMouseEnter={(e) => { if (!saveDisabled) (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = saveDisabled ? NEU.inSm : NEU.outSm; }}
          >
            {cvSaveResult ? <Check size={17} strokeWidth={2.8} style={{ color: NEU.forest }} /> : null}
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, color: cvSaveResult ? NEU.forest : NEU.ink }}>
              {cvSaveResult ? `Added ${cvSaveResult.addedCount} conference${cvSaveResult.addedCount === 1 ? '' : 's'} to your MUN CV` : saveLabel}
            </span>
          </button>
          <p className="text-center text-xs mt-2" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
            Independent of submitting. This writes to your MUN CV right away, and stays there even if you later remove the entry from this application.
          </p>
          {cvSaveError && (
            <p className="text-center text-xs mt-2" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
              {cvSaveError}
            </p>
          )}
        </div>
        )}

        <WizardFooter onNext={handleContinue} nextLabel="Continue" primary />

        {munExpModalOpen && user && (
          <CVEntryModal
            existing={munExpEditing ? {
              id: munExpEditing.id,
              entry_type: munExpEditing.entry_type,
              conference_name: munExpEditing.conference_name,
              committee: munExpEditing.committee,
              allocation: munExpEditing.allocation,
              expertise_level: null,
              award: munExpEditing.awards[0] ?? 'None',
              awards: munExpEditing.awards,
              photos: [],
              description: munExpEditing.description,
              logo_url: null,
              conference_id: null,
              event_date: munExpEditing.event_date,
              source: 'manual',
              created_at: new Date().toISOString(),
            } : null}
            userId={user.id}
            onClose={() => { setMunExpModalOpen(false); setMunExpEditing(null); }}
            onSaved={() => {}}
            onDelete={async () => {}}
            onPersist={(entry) => {
              const built: ExperienceEntry = {
                id: munExpEditing?.id ?? crypto.randomUUID(),
                // Never cleared on edit — this is what makes an edited
                // imported entry still recognized as "already on the CV".
                source_cv_entry_id: munExpEditing?.source_cv_entry_id ?? null,
                entry_type: entry.entry_type,
                conference_name: entry.conference_name,
                committee: entry.committee,
                allocation: entry.allocation,
                event_date: entry.event_date,
                awards: entry.awards,
                description: entry.description,
                logo_url: entry.logo_url ?? munExpEditing?.logo_url ?? null,
              };
              setExperienceEntries(prev =>
                munExpEditing
                  ? prev.map(e => (e.id === built.id ? built : e))
                  : [...prev, built]
              );
              // Owner, 31 Oct 2026: a conference ADDED here also goes onto the applicant's
              // MUN CV at once (edits stay on this application). Never from a preview.
              if (!munExpEditing && !previewing && session && user) {
                void (async () => {
                  const supabase = getAuthedClient(session.access_token);
                  const { data, error } = await supabase.from('mun_cv_entries').insert({
                    user_id: user.id,
                    source: 'manual',
                    entry_type: entry.entry_type,
                    conference_name: entry.conference_name,
                    committee: entry.committee,
                    allocation: entry.allocation,
                    expertise_level: entry.expertise_level ?? null,
                    event_date: entry.event_date,
                    awards: entry.awards,
                    award: entry.awards[0] ?? 'None',
                    photos: entry.photos ?? [],
                    description: entry.description,
                    logo_url: entry.logo_url ?? null,
                    conference_id: entry.conference_id ?? null,
                  }).select('id').single();
                  if (error || !data) {
                    setCvSaveError('Added to this application, but it could not be saved to your MUN CV. Use the button below to try again.');
                    return;
                  }
                  // Linked to its CV row, so it never counts as "new" or imports twice.
                  setExperienceEntries(prev => prev.map(e => (e.id === built.id ? { ...e, source_cv_entry_id: data.id as string } : e)));
                  await loadMunCvRows();
                  await refreshCvCount();
                })();
              }
            }}
          />
        )}
      </WizardShell>
    );
  }

  /**
   * Dedicated custom-questions step. Shown for ANY role whose role config has
   * questions (hasCustomQuestions), placed right before Overview — so advisors
   * (and any role that skips Experience) still see and answer their questions
   * instead of Submit stalling.
   *
   * Pagination comes from buildQuestionPages: the organiser's Section blocks
   * are law when they used any, and only a section-less form gets its essays
   * split onto their own pages. See src/lib/applyQuestionPages.ts.
   */
  function renderStepQuestions() {
    const allBlocks = normalizeBlocks(roleConfig?.custom_questions ?? []);
    const pages = buildQuestionPages(allBlocks);
    const page = pages[questionPage] ?? { section: null, blocks: [] };
    const isFirstPage = questionPage === 0;
    const isLastPage = questionPage === pages.length - 1;
    const pageQuestions = questionsOf(page.blocks);

    // The organiser's own Title block outranks our placeholder copy: promote
    // it to the H1/subtitle rather than rendering it as 14px body text under a
    // generic "A few questions" heading that overrode their words.
    const lead = isFirstPage ? leadTitleBlock(page.blocks) : null;
    const heading = page.section?.title
      || lead?.title
      || (conference ? `${conferenceAcronymLabel(conference)} would like to know you` : 'A few questions');
    const subheading = page.section?.description
      || lead?.description
      || 'Your answers go straight to the selection committee.';

    // There's always a step before Questions (society/invoicing/preferences/
    // experience), but a later page goes back a page, not a step.
    const canGoBack = !isFirstPage || step > 1;
    function handleBackQuestions() {
      // Walking back by hand abandons the round trip — from here on they are
      // moving through the wizard normally again.
      setReturnStepAfterJump(null);
      if (!isFirstPage) { setQuestionPage(p => p - 1); return; }
      if (step > 1) setStep(s => s - 1);
    }
    function handleContinueQuestions() {
      const questionCheck = validateAnswers(pageQuestions, customAnswers);
      if (!questionCheck.valid) {
        setCustomMissingIds(questionCheck.missingIds);
        return;
      }
      setCustomMissingIds([]);
      // Arrived here from Overview to fix ONE answer: go straight back there
      // rather than re-walking every remaining section page. Nothing is lost —
      // answers live in `customAnswers`, which this never touches.
      if (returnStepAfterJump !== null) {
        const back = returnStepAfterJump;
        setReturnStepAfterJump(null);
        setStep(back);
        return;
      }
      if (!isLastPage) { setQuestionPage(p => p + 1); return; }
      handleContinue();
    }

    // A page with nothing mandatory on it is genuinely skippable — offer the
    // muted skip link WizardFooter already supports instead of a hard
    // "Continue", and promote it back to a filled pill the moment they answer.
    const anyRequired = pageQuestions.some(q => q.required);
    const anyAnswered = pageQuestions.some(q => !answerIsEmpty(customAnswers[q.id]));
    const skippable = !anyRequired && !anyAnswered && pageQuestions.length > 0;

    // Exactly one essay on its own page — give the card the roomier treatment.
    const solo = pageQuestions.length === 1 && pageQuestions[0].type === 'paragraph';
    const missingHere = customMissingIds.filter(id => pageQuestions.some(q => q.id === id));

    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        subStep={pages.length > 1 ? { index: questionPage, total: pages.length } : undefined}
        onBack={canGoBack ? handleBackQuestions : undefined}
        title={heading}
        sub={subheading}
      >
        {isFirstPage && conference && (
          <ConferencePlate
            seed={conference.id}
            bannerUrl={conference.banner_url}
            logoUrl={conference.logo_url}
            acronym={conference.acronym}
            fullName={conference.full_name}
            startDate={conference.start_date}
            questionCount={countQuestions(allBlocks)}
          />
        )}
        {!isFirstPage && conference && (
          <SectionStrip
            seed={conference.id}
            index={questionPage}
            total={pages.length}
            acronym={conference.acronym}
            startDate={conference.start_date}
            bannerUrl={conference.banner_url}
          />
        )}

        <MissingSummary
          count={missingHere.length}
          onJump={() => { if (missingHere[0]) focusQuestion(missingHere[0]); }}
        />

        {page.blocks.length > 0 && (
          <div className="mb-2">
            <ApplicationQuestionsStage
              blocks={page.blocks}
              hideBlockId={lead?.id ?? null}
              solo={solo}
              answers={customAnswers}
              onChange={(next) => {
                setCustomAnswers(next);
                if (customMissingIds.length > 0) {
                  setCustomMissingIds(prev => prev.filter(id => answerIsEmpty(next[id])));
                }
              }}
              missingIds={customMissingIds}
              upload={conference ? { conferenceId: conference.id, userId: user?.id ?? null } : undefined}
              onUploadingChange={(b) => setUploadsBusy(n => Math.max(0, n + (b ? 1 : -1)))}
            />
          </div>
        )}

        {/* WizardFooter draws its own trailing arrow, so the label must not
            carry one — "Skip this section →  →" was the first render. */}
        <WizardFooter
          onNext={handleContinueQuestions}
          disabled={uploadsBusy > 0}
          nextLabel={
            returnStepAfterJump !== null
              ? 'Back to overview'
              : skippable ? 'Skip this section' : 'Continue'
          }
          primary={returnStepAfterJump !== null || !skippable}
        />
      </WizardShell>
    );
  }

  /**
   * Final step — read-only recap + the credit gate. Submit lives here only;
   * every earlier step advances via handleContinue/advanceStep now that
   * 'overview' is always last in stepSequence.
   */
  function renderStepOverview() {
    const questions = questionsOf(normalizeBlocks(roleConfig?.custom_questions ?? []));
    // Locked (editing a saved application): read the delegation back from the
    // application itself, never from the picker state the step no longer
    // shows. The dash fallback below belongs to the fresh flow, where the
    // field can still legitimately be empty; a saved application always has
    // an answer, so the locked path never reaches it.
    const societyLabel = isObserver
      ? null
      : delegationLocked
      ? (existingApp!.is_independent ? 'Independent' : (lockedSocietyName ?? 'Your saved delegation'))
      : isIndependent ? 'Independent' : (societyInput.trim() || 'Not set');
    const isTrialPlan = financeProfile.subscription_plan === 'unlimited_trial';
    const tierLabel = isTrialPlan ? 'Free trial' : hasUnlimited ? 'Unlimited' : 'Free';
    const costLabel = isExemptRole
      ? 'No credit needed for this role.'
      : isTrialPlan
      ? 'Included with your free trial'
      : hasUnlimited
      ? 'Included with Gavelling Unlimited ∞'
      : creditSponsored
      ? creditSponsoredLine(conference?.acronym || conference?.full_name || 'The conference', gavellingSponsors)
      : creditTakenElsewhere
      ? 'No credit needed: your other application here already used one.'
      : poolCovered
      ? 'Your delegation covers your credit'
      : 'This application uses 1 Gavelling credit';
    // Same formula as trialDaysLeft in account/unlimited/page.tsx: whole
    // days, floored at 0, never negative. Quiet nudge only, not an upsell.
    const trialDaysLeft = financeProfile.subscription_period_end
      ? Math.max(0, Math.ceil((new Date(financeProfile.subscription_period_end).getTime() - Date.now()) / 86_400_000))
      : null;
    const trialEndingSoon = isTrialPlan && trialDaysLeft !== null && trialDaysLeft <= 5;
    // Edit mode resubmits the existing application via resubmit_application —
    // it never runs the credit-consuming create path in handleSubmit, so the
    // gate/cost card only applies to fresh submissions.
    // Out of credits is no longer a gate on this screen: Submit stays enabled
    // and handleSubmit opens the credits pop-up itself, then submits on its
    // own once a credit is there.
    const guestGate = !user && !previewing;

    return (
      <WizardShell
        step={step}
        total={totalSteps}
        labels={stepLabels}
        minBodyHeight={STEP_MIN_BODY}
        extraChrome={wizardExtraChrome}
        onBack={() => {
          // Landing back on Experience (skipped entirely for advisors) always
          // re-opens the Questions step's first section page.
          if (stepSequence[step - 2] === 'questions') setQuestionPage(0);
          setStep(s => s - 1);
        }}
        title="Overview"
        sub={payWithApplication ? 'Review your application before paying.' : 'Review your application before submitting.'}
      >
        {/* ── Application recap, collapsed by default (click to toggle) ── */}
        <button
          type="button"
          onClick={() => setRecapOpen(v => !v)}
          className="w-full flex items-center justify-between rounded-xl px-4 py-3 mb-2 focus:outline-none"
          style={{ backgroundColor: 'color-mix(in srgb, var(--gv-main) 5%, transparent)', border: '1.5px solid color-mix(in srgb, var(--gv-main) 14%, transparent)' }}
        >
          <span className="font-bold text-sm" style={{ color: 'var(--gv-on-surface)', fontFamily: OUTFIT }}>
            Your application
          </span>
          {recapOpen
            ? <ChevronUp size={18} strokeWidth={2.3} style={{ color: NEU.muted }} />
            : <ChevronDown size={18} strokeWidth={2.3} style={{ color: NEU.muted }} />}
        </button>

        {recapOpen && (
          <NeuInset className="p-4 mb-4" small>
            <div className="flex flex-col gap-3">
              <div>
                <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: NEU.muted, marginBottom: 3 }}>ROLE</p>
                <p className="capitalize" style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13.5, color: NEU.ink }}>{role.replace(/-/g, ' ')}</p>
              </div>

              {societyLabel && (
                <div>
                  <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: NEU.muted, marginBottom: 3 }}>DELEGATION</p>
                  <p style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13.5, color: NEU.ink }}>{societyLabel}</p>
                </div>
              )}

              {showPreferenceStep && (
                <div>
                  <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: NEU.muted, marginBottom: 3 }}>PREFERENCES</p>
                  {preferences.length === 0 ? (
                    <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.muted, fontStyle: 'italic' }}>None selected.</p>
                  ) : (
                    <ol className="flex flex-col gap-1">
                      {preferences.map((p, i) => (
                        <li key={i} style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink }}>
                          {i + 1}. {p.committeeName}{p.countryName ? `, ${p.countryName}` : ''}
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {!skipExperience && (
                <div>
                  <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: NEU.muted, marginBottom: 3 }}>EXPERIENCE</p>
                  <p className="capitalize" style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13.5, color: NEU.ink }}>{experienceLevel || 'Not set'}</p>
                </div>
              )}

              {questions.length > 0 && (
                <div className="flex flex-col gap-1 pt-1" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)' }}>
                  {/* Every recap answer is a way BACK to the question that
                      produced it: goToQuestion opens the Questions step on the
                      right section page, scrolls the card into view and puts
                      the cursor in the field — then "Back to overview" returns
                      here with everything still in `customAnswers`. */}
                  {questions.map(q => {
                    const ans = displayAnswer(q, customAnswers[q.id]);
                    return (
                      <QuestionRecapRow
                        key={q.id}
                        label={q.label}
                        answer={ans}
                        onEdit={() => goToQuestion(q.id, step)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </NeuInset>
        )}

        {/* ── Registration fee + voucher, surfaced here (final review) instead
            of a leading price step. Null for free/edit-mode. ── */}
        {renderOrderSummary()}

        {/* ── Cost card — sponsored conferences never gate or charge a credit,
            so the balance/plan/buy-more UI is replaced entirely by a single
            celebratory banner. ── */}
        {guestGate ? (
          <div
            className="relative rounded-2xl p-5 mb-4"
            style={{ backgroundColor: 'color-mix(in srgb, var(--gv-main) 5%, transparent)', border: '1.5px solid color-mix(in srgb, var(--gv-main) 14%, transparent)' }}
          >
            <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.15em', color: NEU.muted, marginBottom: 6 }}>
              ALMOST THERE
            </p>
            <p className="font-bold text-base mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: OUTFIT }}>
              {payWithApplication ? 'Create an account to pay and send' : 'Create an account to submit'}
            </p>
            <p className="text-sm" style={{ color: payWithApplication ? NEU.inkSoft : NEU.muted, fontFamily: OUTFIT, lineHeight: 1.6 }}>
              {payWithApplication
                ? 'Your answers are saved on this device. Sign in and they carry straight into your application. Applying here means paying as the last step: your application is sent once it is paid.'
                : 'Your answers are saved on this device. Sign in and they carry straight into your application.'}
            </p>
            {/* The one cost fact a signed-out visitor can actually know,
                decided the same way costLabel above decides it — never a
                balance, plan, pool or Unlimited state, all of which need an
                account and would just be a guess here. */}
            {gavellingSponsored ? (
              <p className="text-xs mt-3" style={{ color: payWithApplication ? NEU.inkSoft : NEU.muted, fontFamily: OUTFIT }}>
                Credits for this conference have been sponsored by Gavelling, so applying is free.
              </p>
            ) : isExemptRole ? null : creditsSponsored ? (
              <p className="text-xs mt-3" style={{ color: payWithApplication ? NEU.inkSoft : NEU.muted, fontFamily: OUTFIT }}>
                {creditSponsoredLine(conference?.acronym || conference?.full_name || 'The conference', gavellingSponsors)}
              </p>
            ) : (
              <p className="text-xs mt-3" style={{ color: payWithApplication ? NEU.inkSoft : NEU.muted, fontFamily: OUTFIT }}>
                {payWithApplication ? 'Sending this application uses 1 Gavelling credit.' : 'Submitting this application uses 1 Gavelling credit.'}
              </p>
            )}
          </div>
        ) : gavellingSponsored ? (
          <div
            className="relative rounded-2xl p-5 mb-4 flex items-center gap-3"
            style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--gv-accent) 28%, transparent), color-mix(in srgb, var(--gv-main) 6%, transparent))', border: '1.5px solid color-mix(in srgb, var(--gv-accent) 55%, transparent)' }}
          >
            <span
              className="flex items-center justify-center flex-shrink-0"
              style={{ width: 34, height: 34, borderRadius: 11, background: 'linear-gradient(150deg, #16301F, var(--gv-main-mid))' }}
            >
              <Sparkles size={17} strokeWidth={2.2} style={{ color: 'var(--gv-on-main)' }} />
            </span>
            <p className="font-bold text-sm" style={{ color: 'var(--gv-on-surface)', fontFamily: OUTFIT }}>
              Credits for this conference have been sponsored by Gavelling, so applying is free.
            </p>
          </div>
        ) : (
          <>
            <div className="relative rounded-2xl p-5 mb-4" style={{ backgroundColor: 'color-mix(in srgb, var(--gv-main) 5%, transparent)', border: '1.5px solid color-mix(in srgb, var(--gv-main) 14%, transparent)' }}>
              <div className="absolute top-3.5 right-3.5">
                <CreditInfoTip />
              </div>

              <div className="flex items-center gap-3 mb-3 pr-8">
                <span
                  className="flex items-center justify-center flex-shrink-0"
                  style={{ width: 34, height: 34, borderRadius: 11, background: 'linear-gradient(150deg, #16301F, var(--gv-main-mid))' }}
                >
                  <Coins size={17} strokeWidth={2.2} style={{ color: 'var(--gv-on-main)' }} />
                </span>
                <div className="min-w-0">
                  {creditSponsored && !isExemptRole && !hasUnlimited && <CreditSponsoredMark size="sm" style={{ marginBottom: 2 }} gavellingHint="Free to apply today, sponsored by Gavelling" />}
                  <p className="font-bold text-sm" style={{ color: 'var(--gv-on-surface)', fontFamily: OUTFIT, margin: 0 }}>
                    {costLabel}
                  </p>
                </div>
              </div>

              {!isExemptRole && !hasUnlimited && !poolCovered && !creditSponsored && !creditTakenElsewhere && (
                <p className="text-xs" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
                  You have {creditBalanceLoading || creditBalance === null ? '…' : creditBalance} credit{creditBalance === 1 ? '' : 's'}.
                </p>
              )}

              {/* Subscription placard */}
              <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)' }}>
                <span style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 11.5, color: NEU.muted }}>Your plan</span>
                <span className="inline-flex items-center gap-1" style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, color: hasUnlimited ? '#8A6614' : NEU.ink }}>
                  {hasUnlimited && <InfinityIcon size={14} strokeWidth={2.4} aria-hidden />}
                  {tierLabel}
                </span>
              </div>
              {trialEndingSoon && (
                <p className="text-xs mt-2" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
                  Your trial ends in {trialDaysLeft} day{trialDaysLeft === 1 ? '' : 's'}.
                </p>
              )}
            </div>

            {resubmitNeedsCredit && (
              <div className="rounded-xl p-4 mb-4" style={{ backgroundColor: 'rgba(139,32,32,0.06)', border: '1.5px solid rgba(139,32,32,0.22)' }}>
                <p className="text-sm font-semibold" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
                  Out of credits?{' '}
                  <button type="button" onClick={() => goBuyCredits()} className="focus:outline-none" style={CREDIT_STRIP_LINK}>
                    Buy credits
                  </button>
                  {' '}or{' '}
                  <button type="button" onClick={goUnlimitedPopup} className="focus:outline-none" style={CREDIT_STRIP_LINK}>
                    go Unlimited
                  </button>
                  {' '}to continue.
                </p>
              </div>
            )}
          </>
        )}

        {/* Need more credits? Two quiet buttons that open the global purchase
            pop-ups (prices live there). Only when this role actually spends
            credits: never for sponsored / exempt / Unlimited / edit resubmits. */}
        {!creditsSponsored && !isExemptRole && !hasUnlimited && !creditTakenElsewhere && !isEditMode && !guestGate && !payWithApplication && (
          <div className="mb-4">
            <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.2em', color: NEU.inkSoft, marginBottom: 10 }}>
              NEED MORE CREDITS?
            </p>
            <div className="flex flex-wrap gap-2.5">
              <CreditPillButton label="Buy credits" onClick={goBuyCredits} primary />
              <CreditPillButton label="Go Unlimited" onClick={goUnlimitedPopup} icon={<InfinityIcon size={15} strokeWidth={2.4} />} />
            </div>
          </div>
        )}

        {submitError && (
          <p className="mb-4 text-sm text-center" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
            {submitError}
          </p>
        )}

        <WizardFooter
          onNext={guestGate ? goSignIn : handleSubmit}
          nextLabel={guestGate ? (payWithApplication ? 'Sign in and continue to payment' : 'Sign in and submit') : previewing ? 'Return to settings' : submitting ? 'Submitting…' : (isEditMode ? 'Resubmit application' : payWithApplication ? 'Continue to payment' : 'Submit application')}
          primary
          disabled={guestGate ? false : submitting}
        />

        {/* ── Withdraw application — secondary, destructive; only while the
            application is still pending ('submitted'). Two-step confirm. ── */}
        {isEditMode && !previewing && existingApp?.status === 'submitted' && (
          <div className="mt-8 pt-6" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-main) 12%, transparent)' }}>
            {!withdrawConfirm ? (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => { setWithdrawConfirm(true); setWithdrawError(''); }}
                  className="text-xs font-semibold focus:outline-none"
                  style={{ color: NEU.muted, fontFamily: OUTFIT, background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = '#8B2020'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.muted; }}
                >
                  Withdraw application
                </button>
              </div>
            ) : (
              <div className="rounded-xl p-4" style={{ backgroundColor: 'rgba(139,32,32,0.05)', border: '1.5px solid rgba(139,32,32,0.22)' }}>
                <p className="font-bold text-sm mb-1" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
                  Withdraw this application?
                </p>
                <p className="text-xs mb-3" style={{ color: 'color-mix(in srgb, var(--gv-on-bg) 72%, transparent)', fontFamily: OUTFIT, lineHeight: 1.6 }}>
                  Your application to {conference ? conferenceAcronymLabel(conference) : 'this conference'}{' '}will be cancelled and removed from your conferences. Any Gavelling credit you spent is refunded. This can&apos;t be undone. You&apos;d need to apply again.
                </p>
                {withdrawError && (
                  <p className="text-xs mb-3" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
                    {withdrawError}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleWithdraw}
                    disabled={withdrawing}
                    className="rounded-xl py-2 px-4 text-xs font-bold focus:outline-none"
                    style={{ backgroundColor: withdrawing ? 'rgba(139,32,32,0.4)' : '#8B2020', color: '#FBEDED', fontFamily: OUTFIT, border: 'none', cursor: withdrawing ? 'not-allowed' : 'pointer' }}
                  >
                    {withdrawing ? 'Withdrawing…' : 'Yes, withdraw'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setWithdrawConfirm(false); setWithdrawError(''); }}
                    disabled={withdrawing}
                    className="rounded-xl py-2 px-4 text-xs font-bold focus:outline-none"
                    style={{ border: '1.5px solid #C8BEA8', color: NEU.ink, fontFamily: OUTFIT, background: 'transparent', cursor: withdrawing ? 'not-allowed' : 'pointer' }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </WizardShell>
    );
  }

  // An unsent Pay when they apply application (payment_pending) goes straight to
  // Pay to Send, the submit's own address (prompt 20). In an effect, never in render.
  const pendingAppId = existingApp?.status === 'payment_pending' && !previewing ? existingApp.id : null;
  useEffect(() => {
    if (!pendingAppId) return;
    router.replace(`/conferences/${slug}/apply/finish?role=${encodeURIComponent(role)}&app=${pendingAppId}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAppId, existingApp?.status]);

  // ── Early returns ─────────────────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <Loader size={72} label="Loading application" />
      </div>
    );
  }

  if (notFound || !conference) {
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20 text-center">
          <div>
            <p className="text-xs tracking-widest mb-3" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>404</p>
            <h1 className="font-black text-2xl mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>Conference Not Found</h1>
            <Link href="/conferences/explore" className="text-sm font-semibold" style={{ color: 'var(--gv-main)', textDecoration: 'none' }}>
              Explore conferences →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Applications on the conference's own website (prompt 124): no form, draft, name check or credit.
  if (conference.external_apply_url) {
    const shortName = conference.acronym || conference.full_name;
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 text-center max-w-sm w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <h1 className="font-semibold text-lg mb-2 [overflow-wrap:anywhere]" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              Apply on the {shortName} Website
            </h1>
            <p className="text-sm mb-6 [overflow-wrap:anywhere]" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6 }}>
              {shortName}{' '}takes applications on its own website. Once they import you, you&apos;ll get an email to join on Gavelling.
            </p>
            <a
              href={conference.external_apply_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--gv-main)]"
              style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", textDecoration: 'none' }}
            >
              Open their website
            </a>
          </div>
        </div>
      </div>
    );
  }

  // A valid edit session (edit=1, resolved against an actually-editable
  // application) bypasses both the "already applied" wall and the
  // applications-closed wall below — they're editing an application that
  // already exists, not creating a new one. Requires roleConfig to still
  // exist (the submit path + order summary read it non-null) — is_enabled
  // doesn't matter here, an existing applicant can still edit while paused.
  const canEdit = isEditMode && !!existingApp && !!roleConfig
    && (existingApp.status === 'rejected' || existingApp.status === 'submitted');

  // A guest draft for THIS (slug, role) still in browser storage, checked
  // fresh on every render rather than cached in state — it can change out
  // from under this component (Part 34's adoption step clears it, or the
  // visitor presses "Keep my existing application" below) and there is
  // nothing to gain by pretending it is stable. Never read in preview.
  const guestDraftRow = !previewing ? loadGuestDraft(slug, role) : null;

  // Offered ONLY when there is a guest draft to apply and the application is
  // one canEdit would actually accept (submitted or rejected) — accepted /
  // assigned / checked-in have no legal edit to route them into, so those
  // fall through to the plain wall below with just an extra line.
  if (
    existingApp && !canEdit && !previewing && guestDraftRow && !guestOfferDismissed
    && (existingApp.status === 'submitted' || existingApp.status === 'rejected')
  ) {
    const updateHref = (() => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('edit', '1');
      return `/conferences/${slug}/apply?${params.toString()}`;
    })();
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 text-center max-w-md w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              You Already Applied to This Conference
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
              You applied as {role.replace(/-/g, ' ')} already. We saved the answers you just filled in on this device. You can use them to update your existing application, or keep the application you already have.
            </p>
            <button
              onClick={() => router.push(updateHref)}
              className="w-full rounded-xl py-3 font-bold text-sm focus:outline-none transition-colors"
              style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: "var(--font-brand), sans-serif", border: 'none', cursor: 'pointer' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main-mid)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main)'; }}
            >
              Update my application
            </button>
            <button
              onClick={() => { clearGuestDraft(slug, role); setGuestOfferDismissed(true); }}
              className="w-full mt-3 text-sm font-semibold focus:outline-none"
              style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", background: 'none', border: 'none', cursor: 'pointer' }}
            >
              Keep my existing application
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (existingApp && !canEdit && !previewing) {
    // Unsent: the effect above is sending it to Pay to Send; the loader meanwhile.
    if (existingApp.status === 'payment_pending') {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
          <Loader size={72} label="Loading application" />
        </div>
      );
    }
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 text-center max-w-sm w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              You&apos;ve Already Applied
            </h2>
            {/* Prompt 85: never a dead end (AlreadyAppliedActions.tsx). */}
            {conference && (
              <AlreadyAppliedActions
                conferenceId={conference.id}
                slug={slug}
                role={role}
                status={existingApp.status}
                rejectionCount={existingApp.rejection_count ?? 0}
                allowResubmission={!!(roleConfig as { allow_resubmission?: boolean } | null)?.allow_resubmission}
                userId={user?.id ?? null}
                extraLine={guestDraftRow ? 'The answers you just filled in are still saved in this browser.' : null}
                note={<ListingClaimNote note={listingClaim.note} center />}
              />
            )}
          </div>
        </div>
      </div>
    );
  }

  // `previewing` now short-circuits the WHOLE gate, not just the is_enabled
  // half. A role with no application_role_configs row at all left `roleConfig`
  // null, and `!roleConfig` was not guarded by preview — so previewing a role
  // that had never been configured showed "Applications are not open", which is
  // precisely the case the preview exists for ("see what an applicant sees
  // BEFORE turning it on"). Four live conferences are missing their
  // secretariat/staff rows today, those roles being the most recently added.
  // Safe with a null roleConfig: every other read of it is optional-chained.
  // The role's window, judged exactly like guard_application_write(): off,
  // not open yet, or closed. Shown BEFORE the form, so nobody fills in a
  // whole application the database will refuse (MUNBU WS, 21 Sep 2026).
  const roleWindow = roleWindowState(roleConfig, appNow);
  if (!previewing && roleWindow !== 'open' && !canEdit) {
    const openAt = roleWindow === 'not_open' ? roleConfig?.applications_open_at ?? null : null;
    const closeAt = roleWindow === 'closed' ? roleConfig?.applications_close_at ?? null : null;
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-20">
          <div className="rounded-2xl p-8 sm:p-10 text-center max-w-sm w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif", textWrap: 'balance' }}>
              {openAt
                ? `Applications for ${roleNouns} open on ${formatWindowInstant(openAt)}`
                : closeAt
                  ? `Applications for ${roleNouns} closed on ${formatWindowInstant(closeAt)}`
                  : 'Applications are not open'}
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.6, textWrap: 'pretty' }}>
              {openAt
                ? 'Come back then to apply. The conference page has everything else in the meantime.'
                : closeAt
                  ? 'New applications for this role are no longer accepted. The conference page shows any other roles that are still open.'
                  : `Applications for ${roleNouns} are not currently open for this conference.`}
              {guestDraftRow && ' The answers you already filled in are still saved in this browser.'}
            </p>
            <Link
              href={`/conferences/${slug}`}
              className="inline-block rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
            >
              View conference
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Age gate screens ──────────────────────────────────────────────────────

  if ((underAge || overAge) && !previewing) {
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 text-center max-w-md w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <span
              className="inline-flex items-center gap-1 mb-4 text-[12.5px] font-bold"
              style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}
            >
              <Cake size={15} strokeWidth={2.2} aria-hidden />
              Age requirement
            </span>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              This conference requires delegates to be {ageRequirementText}
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
              Based on your date of birth, you will be {ageAtStart} when {conferenceAcronymLabel(conference)}{' '}starts, so you can&apos;t apply this time. If your date of birth is wrong, you can update it in your profile.
            </p>
            <div className="flex items-center justify-center gap-4">
              <Link
                href="/account/profile"
                className="text-sm font-semibold"
                style={{ color: 'var(--gv-main)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
              >
                Edit profile
              </Link>
              <Link
                href={`/conferences/${slug}`}
                className="text-sm font-semibold"
                style={{ color: 'var(--gv-muted)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
              >
                ← Back to {conferenceAcronymLabel(conference)}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Guest date-of-birth gate (age-gated conferences only) ────────────────
  // A signed-out visitor has no profile date of birth for underAge/overAge
  // above to run against. Asking once, up front, on the conferences that
  // actually gate on age saves a long form only to be refused at Submit;
  // never asked at all when there is no gate. The date lives only in the
  // two pieces of state it is declared with (see there) and is never
  // written anywhere.
  if (!user && !previewing && hasAgeGate && guestDobStage !== 'passed') {
    if (guestDobStage === 'blocked') {
      const guestAgeAtStart = guestDobInput ? ageAt(guestDobInput, conference.start_date) : null;
      return (
        <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
          <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
          <SiteNav />
          <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
            <div className="rounded-2xl p-10 text-center max-w-md w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
              <span
                className="inline-flex items-center gap-1 mb-4 text-[12.5px] font-bold"
                style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}
              >
                <Cake size={15} strokeWidth={2.2} aria-hidden />
                Age requirement
              </span>
              <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
                This conference requires delegates to be {ageRequirementText}
              </h2>
              <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
                Based on your date of birth, you will be {guestAgeAtStart} when {conferenceAcronymLabel(conference)}{' '}starts, so you can&apos;t apply this time. If you typed it wrong, go back and try again.
              </p>
              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setGuestDobStage('ask')}
                  className="text-sm font-semibold focus:outline-none"
                  style={{ color: 'var(--gv-main)', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: "var(--font-brand), sans-serif" }}
                >
                  Go back
                </button>
                <Link
                  href={`/conferences/${slug}`}
                  className="text-sm font-semibold"
                  style={{ color: 'var(--gv-muted)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
                >
                  ← Back to {conferenceAcronymLabel(conference)}
                </Link>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 max-w-md w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <span
              className="inline-flex items-center gap-1 mb-4 text-[12.5px] font-bold"
              style={{ color: 'var(--gv-accent)', fontFamily: "var(--font-brand), sans-serif" }}
            >
              <Cake size={15} strokeWidth={2.2} aria-hidden />
              Before you start
            </span>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              What Is Your Date of Birth?
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
              {conferenceAcronymLabel(conference)} sets an age requirement, so we ask before you fill anything in. We only use it to check you can apply.
            </p>

            <label className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              Date of birth
            </label>
            <DatePicker
              value={guestDobInput}
              max={new Date().toISOString().slice(0, 10)}
              pickAll
              placeholder="Select your date of birth"
              onChange={(iso) => setGuestDobInput(iso)}
            />
            <button
              onClick={() => {
                const age = guestDobInput ? ageAt(guestDobInput, conference.start_date) : null;
                const under = minAgeLimit != null && age !== null && age < minAgeLimit;
                const over = maxAgeLimit != null && age !== null && age > maxAgeLimit;
                setGuestDobStage(under || over ? 'blocked' : 'passed');
              }}
              disabled={!guestDobInput}
              className="w-full mt-4 rounded-xl py-3 font-bold text-sm focus:outline-none transition-colors"
              style={{
                backgroundColor: !guestDobInput ? 'var(--gv-border)' : 'var(--gv-main)',
                color: !guestDobInput ? 'var(--gv-muted)' : 'var(--gv-on-main)',
                fontFamily: "var(--font-brand), sans-serif",
                cursor: !guestDobInput ? 'default' : 'pointer',
              }}
              onMouseEnter={(e) => { if (guestDobInput) (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main-mid)'; }}
              onMouseLeave={(e) => { if (guestDobInput) (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main)'; }}
            >
              Continue
            </button>
            <div className="text-center mt-4">
              <Link
                href={`/conferences/${slug}`}
                className="text-sm font-semibold"
                style={{ color: 'var(--gv-muted)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
              >
                ← Back to {conferenceAcronymLabel(conference)}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (needsBasics) {
    const basicsIncomplete = basicsSaving || !natInput.trim() || !dobInput;
    return (
      <div className="min-h-screen flex flex-col" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
        <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
        <SiteNav />
        <div className="relative z-10 flex-1 flex items-center justify-center px-6 py-20">
          <div className="rounded-2xl p-10 max-w-md w-full" style={{ backgroundColor: 'var(--gv-surface)', border: '1px solid var(--gv-border)' }}>
            <span
              className="inline-flex items-center gap-1 mb-4 text-[12.5px] font-bold"
              style={{ color: 'var(--gv-accent)', fontFamily: "var(--font-brand), sans-serif" }}
            >
              {hasAgeGate ? <Cake size={15} strokeWidth={2.2} aria-hidden /> : <Info size={15} strokeWidth={2.2} aria-hidden />}
              {hasAgeGate ? `${ageChipText} conference` : 'Before you apply'}
            </span>
            <h2 className="font-semibold text-lg mb-2" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              Two Things Before You Apply
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.7 }}>
              Your profile is missing your nationality or your date of birth. Allocation places delegates by country, and conferences set age limits on who can apply.
              {hasAgeGate ? ` ${conferenceAcronymLabel(conference)} requires delegates to be ${ageRequirementText}.` : ''} Both are saved to your profile, and only your age is ever shown to a conference, never the date.
            </p>

            <label htmlFor="apply-basics-nationality" className="block font-semibold text-sm mb-1.5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              Nationality
            </label>
            <CountryField
              id="apply-basics-nationality"
              value={natInput}
              onChange={(v) => { setNatInput(v); setBasicsError(''); }}
              placeholder="Start typing a country..."
              inputStyle={{
                backgroundColor: 'var(--gv-bg)',
                border: '1px solid var(--gv-border)',
                borderRadius: 12,
                color: 'var(--gv-on-surface)',
                fontFamily: "var(--font-brand), sans-serif",
                // 16px: the iOS no-zoom floor.
                fontSize: 16,
                paddingTop: 12,
                paddingBottom: 12,
              }}
              describedBy="apply-basics-nationality-note"
            />
            {natGuess ? (
              <GeoGuessNote id="apply-basics-nationality-note" countryName={natGuess} />
            ) : (
              <p id="apply-basics-nationality-note" className="mt-1.5 text-xs" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
                Pick from the list. This is your nationality, not where you study.
              </p>
            )}

            <label className="block font-semibold text-sm mb-1.5 mt-5" style={{ color: 'var(--gv-on-surface)', fontFamily: "var(--font-brand), sans-serif" }}>
              Date of birth
            </label>
            <DatePicker
              value={dobInput}
              max={new Date().toISOString().slice(0, 10)}
              pickAll
              placeholder="Select your date of birth"
              onChange={(iso) => { setDobInput(iso); setBasicsError(''); }}
            />
            <p className="mt-1.5 text-xs" style={{ color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif" }}>
              You must be at least 13 to use Gavelling.
            </p>
            {basicsError && (
              <p role="alert" className="mt-2 text-xs" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}>
                {basicsError}
              </p>
            )}
            <button
              onClick={handleSaveBasics}
              disabled={basicsIncomplete}
              className="w-full mt-4 rounded-xl py-3 font-bold text-sm focus:outline-none transition-colors"
              style={{
                backgroundColor: basicsIncomplete ? 'var(--gv-border)' : 'var(--gv-main)',
                color: basicsIncomplete ? 'var(--gv-muted)' : 'var(--gv-on-main)',
                fontFamily: "var(--font-brand), sans-serif",
                cursor: basicsSaving ? 'wait' : basicsIncomplete ? 'default' : 'pointer',
              }}
              onMouseEnter={(e) => { if (!basicsIncomplete) (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main-mid)'; }}
              onMouseLeave={(e) => { if (!basicsIncomplete) (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--gv-main)'; }}
            >
              {basicsSaving ? 'Saving…' : 'Save and continue'}
            </button>
            <div className="text-center mt-4">
              <Link
                href={`/conferences/${slug}`}
                className="text-sm font-semibold"
                style={{ color: 'var(--gv-muted)', textDecoration: 'none', fontFamily: "var(--font-brand), sans-serif" }}
              >
                ← Back to {conferenceAcronymLabel(conference)}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Main form ─────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col relative" style={{ ...themeCssVars(activeTheme), backgroundColor: 'var(--gv-bg)' }}>
      <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
      <SiteNav />

      {/* Unmistakable, and present on every step since this wraps the whole
          wizard dispatch below. Rendered in normal flow (not fixed) so the
          rest of the page simply sits below it, no padding offset needed.
          After SiteNav, not before: SiteNav's floating pill otherwise sits on
          top of the banner text. zIndex clears both the grain layer (1) and
          the nav itself. */}
      {previewing && (
        <div
          className="relative w-full text-center"
          style={{
            backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT,
            fontSize: 12, fontWeight: 800,
            padding: '9px 16px', zIndex: 20,
          }}
        >
          Preview mode. Nothing you type here is saved.
        </div>
      )}

      <div className="relative z-10 flex-1 px-6 py-10" style={{ maxWidth: 760, margin: '0 auto', width: '100%' }}>
        {/* Breadcrumb, and opposite it the escape hatch for a resumed draft.
            This row is the only always-rendered strip above the steps: each
            step supplies its own WizardShell and that has no slot for a
            trailing control. Deliberately quiet — muted, 11.5px, no border,
            no fill. Discarding is an exit, never a call to action. */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link
            href={`/conferences/${slug}`}
            className="text-xs inline-flex items-center"
            style={{ minHeight: 44, color: 'var(--gv-muted)', fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, letterSpacing: '0.06em', textDecoration: 'none' }}
          >
            ← {conferenceAcronymLabel(conference)}
          </Link>

          {/* Only when a draft row actually exists. Never in edit mode (there
              is no draft, and the thing to abandon is an application already
              submitted), never in preview (nothing is saved), and never while
              another tab owns the row — deleting from the losing tab would
              bin what the other tab is still writing. */}
          {hasDraft && !isEditMode && !previewing && !draftConflict && (
            discardArmed ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: NEU.ink }}>
                  Discard this draft for good?
                </span>
                <button
                  type="button"
                  onClick={handleDiscardApplication}
                  disabled={discarding}
                  className="focus:outline-none inline-flex items-center"
                  style={{
                    minHeight: 44,
                    fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700,
                    color: DANGER, background: 'none', border: 'none', padding: 0,
                    cursor: discarding ? 'default' : 'pointer',
                    opacity: discarding ? 0.6 : 1,
                    textDecoration: 'underline', textUnderlineOffset: 3,
                  }}
                >
                  {discarding ? 'Discarding...' : 'Yes, discard'}
                </button>
                <button
                  type="button"
                  onClick={() => { setDiscardArmed(false); setDiscardError(''); }}
                  disabled={discarding}
                  className="focus:outline-none inline-flex items-center"
                  style={{
                    minHeight: 44,
                    fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600,
                    color: NEU.inkSoft, background: 'none', border: 'none', padding: 0,
                    cursor: discarding ? 'default' : 'pointer',
                  }}
                >
                  Keep it
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setDiscardArmed(true); setDiscardError(''); }}
                className="inline-flex items-center gap-1.5 focus:outline-none transition-colors"
                style={{
                  minHeight: 44,
                  fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600,
                  color: NEU.inkSoft, background: 'none', border: 'none', padding: 0,
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = DANGER; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.inkSoft; }}
                onFocus={(e) => { (e.currentTarget as HTMLElement).style.color = DANGER; }}
                onBlur={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.inkSoft; }}
              >
                <Ban size={13} strokeWidth={2.2} />
                Discard application
              </button>
            )
          )}
        </div>

        {discardError && (
          <p className="mb-4 text-xs text-right" style={{ color: DANGER, fontFamily: OUTFIT, lineHeight: 1.5 }}>
            {discardError}
          </p>
        )}

        {isEditMode && (
          <div className="flex justify-center mb-2">
            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.15em', color: '#8A6614', fontFamily: "var(--font-brand), sans-serif" }}>
              EDITING YOUR APPLICATION
            </p>
          </div>
        )}

        <ListingApplyLine listing={applyListing} />
        <ListingClaimNote note={listingClaim.note} />
        {/* Several roles per person (9 Nov 2026): another application under review never blocks this one. */}
        {!isEditMode && !previewing && heldBlocking && (
          <ListingClaimNote note={{
            good: true,
            text: heldRoleSwapLine(heldBlocking.role, role),
          }} />
        )}
        {!isEditMode && !heldBlocking && otherUnderReview && (
          <ListingClaimNote note={{
            good: true,
            text: rolesCombine(otherUnderReview.role, role)
              ? `You already applied as ${roleWithArticle(otherUnderReview.role)}. You can hold both roles.`
              : `You already applied as ${roleWithArticle(otherUnderReview.role)}. You can apply for this role too. If you are accepted for one, your other application closes.`,
          }} />
        )}

        {/* Another tab is writing this same draft. Non-blocking on purpose —
            they can finish and submit from here, they just aren't being
            saved. Silently letting the last writer win would eat whatever
            was typed in the other tab with nothing on screen to notice by. */}
        {draftConflict && (
          <div className="w-full mx-auto mb-4" style={{ maxWidth: 720 }}>
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-4 py-3"
              style={{ backgroundColor: 'color-mix(in srgb, var(--gv-accent) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent) 34%, transparent)' }}
              role="status"
            >
              <span style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: 13, color: '#6E5310', lineHeight: 1.45 }}>
                This application is open in another tab. Changes here are not being saved.
              </span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5,
                  color: NEU.gold, background: NEU.forest, border: 'none',
                  borderRadius: 999, padding: '6px 14px', cursor: 'pointer',
                }}
              >
                Reload
              </button>
            </div>
          </div>
        )}

        {/* A guest draft was found in this browser on arrival. Offered, never
            applied automatically — see guestApplyDraft.ts's file header: a
            key with no owner cannot tell two applicants on a shared machine
            apart, so silently filling the form is a real outcome to avoid. */}
        {guestDraftOffer && !user && (
          <div className="w-full mx-auto mb-4" style={{ maxWidth: 720 }}>
            <div
              className="rounded-xl px-4 py-3"
              style={{ backgroundColor: 'color-mix(in srgb, var(--gv-accent) 12%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent) 34%, transparent)' }}
              role="status"
            >
              <p style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: '#6E5310', margin: 0, lineHeight: 1.45 }}>
                You have an unfinished application here
              </p>
              <p style={{ fontFamily: OUTFIT, fontWeight: 500, fontSize: 12.5, color: '#6E5310', lineHeight: 1.5, margin: '4px 0 0 0' }}>
                We saved your answers in this browser. If this is not your computer, start fresh instead.
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <button
                  type="button"
                  onClick={handleContinueGuestDraft}
                  style={{
                    fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5,
                    color: NEU.gold, background: NEU.forest, border: 'none',
                    borderRadius: 999, padding: '6px 14px', cursor: 'pointer',
                  }}
                >
                  Continue where I left off
                </button>
                <button
                  type="button"
                  onClick={handleStartFreshGuestDraft}
                  style={{
                    fontFamily: OUTFIT, fontWeight: 600, fontSize: 12.5, color: '#6E5310',
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    textDecoration: 'underline', textUnderlineOffset: 3,
                  }}
                >
                  Start fresh
                </button>
              </div>
            </div>
          </div>
        )}

        {resumePrompt && (() => {
          const savedStep = resumePrompt.kind === 'server' ? resumePrompt.row.step : resumePrompt.step;
          const shown = Math.min(Math.max(1, Math.trunc(savedStep) || 1), totalSteps);
          const savedAtRaw = resumePrompt.kind === 'server' ? resumePrompt.row.updatedAt : resumePrompt.savedAt;
          const savedAt = savedAtRaw != null ? new Date(savedAtRaw) : null;
          return (
            <ResumeDraftDialog
              step={shown}
              totalSteps={totalSteps}
              stepLabel={stepLabels[shown - 1]}
              savedAt={savedAt && !Number.isNaN(savedAt.getTime()) ? savedAt : null}
              onContinue={handleResumeContinue}
              onStartAgain={handleResumeStartAgain}
              onDelete={handleResumeDelete}
            />
          );
        })()}

        {/* The rare collision (prompt 11): what they just filled in was kept;
            one plain line offers the older saved draft for 15 seconds or
            until they move to another step. */}
        {keptGuestNotice && keptGuestNotice.step === step && (
          <p
            role="status"
            className="w-full mx-auto mb-4"
            style={{ maxWidth: 720, fontFamily: OUTFIT, fontSize: 13, fontWeight: 500, color: NEU.inkSoft, lineHeight: 1.5, margin: '0 auto 16px' }}
          >
            We kept the answers you just filled in.{' '}
            <button
              type="button"
              onClick={handleUseOlderDraft}
              className="focus:outline-none"
              style={{
                fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: 'var(--gv-on-surface)',
                background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                textDecoration: 'underline', textUnderlineOffset: 3,
              }}
            >
              Use my older saved draft
            </button>
          </p>
        )}

        {/* Each step now supplies its own WizardShell — the golden segmented
            progress bar, big title/subtitle, top-left back arrow and (optional)
            skip link — so the flow reads exactly like the onboarding wizard.
            No separate step indicator or form card wrapper anymore. */}
        {currentStepKind === 'society' && renderStep2()}
        {currentStepKind === 'invoicing' && renderStepInvoicing()}
        {currentStepKind === 'preferences' && renderStep3Preferences()}
        {currentStepKind === 'experience' && renderStepExperience()}
        {currentStepKind === 'munExperience' && renderStepMunExperience()}
        {currentStepKind === 'questions' && renderStepQuestions()}
        {currentStepKind === 'overview' && renderStepOverview()}

        {/* Disclosure. Drafts are visible to the organising team — that is the
            deliberate design, so it is said plainly and once, in the same
            quiet register as the rest of the flow's helper copy. */}
        {draftEnabled && !draftConflict && (
          <p
            className="text-center mx-auto"
            style={{
              maxWidth: 720, marginTop: 4, fontFamily: OUTFIT, fontSize: 12,
              fontWeight: 500, color: NEU.inkSoft, lineHeight: 1.5,
            }}
          >
            Your progress saves automatically. You can close this and pick it up later.
            {payWithApplication
              ? (conference ? ` The ${conferenceAcronymLabel(conference)} team receives your application once it is paid.` : ' The organising team receives your application once it is paid.')
              : (conference ? ` The ${conferenceAcronymLabel(conference)} team can see your answers before you submit.` : ' The organising team can see your answers before you submit.')}
          </p>
        )}
      </div>

      {/* Inline "add a conference to my MUN CV" — the shared modal. Saving
          re-pulls the CV count so the derived experience slider updates live. */}
      {cvModalOpen && user && (
        <CVEntryModal
          existing={null}
          userId={user.id}
          onClose={() => setCvModalOpen(false)}
          onSaved={refreshCvCount}
          onDelete={handleDeleteCvEntry}
        />
      )}
    </div>
  );
}

// ── Default export with Suspense ───────────────────────────────────────────

export default function ConferenceApplyClient() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--gv-bg)' }}>
          <Loader size={72} label="Loading application" />
        </div>
      }
    >
      <ConferenceApplyInner />
    </Suspense>
  );
}
