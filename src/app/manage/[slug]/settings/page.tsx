'use client';

import { useState, useEffect, useCallback, useRef, useContext } from 'react';
import { findCurrency } from '@/lib/currencies';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Building2, X, Lock, Copy, Check, Pencil,
  Plus, Crown, Mail as MailIcon, ChevronDown, Info, ArrowLeft,
  Settings2, Globe, Eye, EyeOff, ArrowUp, ArrowDown, Trash2, Briefcase,
  CreditCard, Star, CheckCircle2, Clock, Users2,
  ChevronRight as ChevronRightIcon, CalendarDays, Palette, Handshake, History,
  School, ReceiptText, Gift, Ticket, HandHeart, Coins, type LucideIcon,
} from 'lucide-react';
import { useManage, type Conference } from '@/app/manage/[slug]/layout';

import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import { Pill } from '@/app/account/accountUi';
import { useConfirmModal, ConfirmModal } from '@/components/ConfirmModal';
import Portal from '@/components/Portal';
import { NEU, OUTFIT, EASE, Emoji3D } from '@/components/neu';
import { useScrollLock } from '@/hooks/useScrollLock';
import { LogoDisc } from '@/components/LogoDisc';
import { LogoCropModal } from '@/components/LogoCropModal';
import { MAX_SIDE, ONE_YEAR_CACHE, shrinkImage } from '@/lib/shrinkImage';
import { uploadSmallLogoCopy } from '@/lib/conferenceAssets';
import { safeStorageKey } from '@/lib/storageKey';
import { notify } from '@/lib/sessionNotifications';
import { notifyErr, notifyOk, clearErr, clearOk } from '@/lib/appNotify';
import { DatePicker } from '@/components/DatePicker';
import { sendOrganizerInvite, listPendingOrganizerInvites, revokeOrganizerInvite, type OrganizerInviteRow } from '@/lib/organizerInvites';
import {
  ORGANIZER_SECTIONS, BUNDLES, bundlePermissions, detectBundle, bundleLabel,
  grantedSectionCount, canManageTeam as bundleGrantsTeam, financialsAreReadOnly,
  FINANCIALS_READONLY_KEY, TEAM_KEY, type BundleId, type PermissionMap,
} from '@/lib/organizerPermissions';
import { type FeePhase } from '@/lib/finance';
import { normalizeSocialUrl } from '@/lib/socialLinks';
import { acronymProblem, conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { ROLE_ORDER, InfoHint } from './applicationsUi';
// Awards (11 Oct 2026): blank slate, one question, then presets in categories
// and custom awards. Everything lives in ./awardsUi.
import { AwardsSettings } from './awardsUi';
import { DelegationsSettings } from './delegationsUi';
import CustomizationCard from './CustomizationCard';
import { type FormBlock, normalizeBlocks, unpublishableQuestions } from '@/lib/customQuestions';
import QuestionBuilder, { type FeeDeleteAsk } from '@/components/QuestionBuilder';
import { conferencePaymentsReady } from '@/lib/payments';
import { friendlyError, constraintMessage } from '@/lib/friendlyError';
import { checkPublishReady } from '@/lib/publishReadiness';
import { normaliseRoleTimeline, linkNeighbourPhase } from '@/lib/roleTimeline';
import { useConferenceTimezone, timelineNotice } from './timelineUi';
import ProfileLink from '@/components/ProfileLink';
import { useNow } from '@/lib/useNow';
import { ConferencePreview, type SettingsSnapshot } from './settingsHome';
import { ApplicationsSection } from './controlPanel';
import { RoleSheet } from './roleSetup';
import { roleSetupProblems, notifySettingsFlagsChanged, SETTINGS_FLAGS_EVENT } from '@/lib/roleSetupProblems';
import { loadAwardsWaiting } from '@/lib/awardsWaiting';
import { rolePossessive, type CopySource } from './roleCopy';
import { PartnerEditPanel, type PartnerEditPatch } from './partnerEdit';
import { GENERAL_CSS, IdentityBanner, IdentityLogo, IdField, PlainField, NameField, IconInput } from './generalUi';
import { PlatformLogo } from '@/components/conferences/ApplicationSourceMark';
import RichDescriptionEditor from '@/components/RichDescriptionEditor';
import { descriptionVisibleLength } from '@/lib/richDescription';
import { SettingsShell, type ShellSection } from './settingsShell';
import { CountryPicker } from './countryPicker';
import { SettingsMembersOnlyContext } from './settingsMode';
import {
  SectionHead, Group, Row, SwitchRow, SwitchGrid, BigCount, Switch as KitSwitch, TINT_GOLD_BG, TINT_GREEN_BG, EmojiDisc, TYPE,
  listedRoles, generalAnswer, inGeneralScope, GENERAL_FIELDS, type RoleSetupConfig, TYPE_PX,
  rolePlural, roleHasPrice, roleIsFree, rolePriceText, shortDate, closedByDate,
} from './panelKit';

// ── Types ──────────────────────────────────────────────────────────────────

/** The settings sub-tabs; also the accepted values of the ?tab= deep link. */
type SettingsTab = 'applications' | 'delegations' | 'conference' | 'partners' | 'organizers' | 'awards' | 'payments';

/** The section each internal tab is drawn as in the bookmarks rail
 *  (settingsShell.tsx), and so the ?tab= value written for it. */
const SHELL_OF: Record<SettingsTab, ShellSection> = {
  conference: 'general', partners: 'partners', applications: 'applications', delegations: 'delegations',
  // The Team section lives in Team > Team Members now (owner, 14 Nov 2026); it
  // is only drawn there, through SettingsMembersOnlyContext.
  organizers: 'general', payments: 'payments', awards: 'awards',
};
const TAB_OF: Record<ShellSection, SettingsTab> = {
  general: 'conference', partners: 'partners', applications: 'applications', delegations: 'delegations',
  payments: 'payments', awards: 'awards',
};

interface RoleConfig {
  id: string;
  conference_id: string;
  role: string;
  is_enabled: boolean;
  applications_open_at: string | null;
  applications_close_at: string | null;
  max_accepted: number | null;
  fee_amount: number;
  fee_currency: string;
  auto_accept: boolean;
  /** 'after_application' was merged into 'anytime' on 29 Sep 2026; a
   *  database trigger turns any stray one into 'anytime'. */
  payment_timing: 'after_acceptance' | 'anytime' | 'with_application';
  custom_questions: unknown[];
  submission_message: string | null;
  submission_link_label: string | null;
  submission_link_url: string | null;
  fee_phases: FeePhase[] | null;
  allow_resubmission: boolean;
  /** Locks the role page of accepted, unpaid participants (off by default). */
  hide_dashboard_until_paid?: boolean;
  preference_mode: string;
  collect_mun_experience: boolean;
  /** Applicants cannot see or pick allocations already given out (default on). */
  remove_taken_allocations: boolean;
}

interface Organizer {
  id: string;
  role: string;
  user_id: string;
  permissions?: Record<string, boolean>;
  public_title: string | null;
  show_on_public: boolean;
  sort_order: number;
  profiles: { display_name: string; email: string; avatar_url: string | null } | null;
}

interface IncomingClaim {
  id: string;
  full_name: string;
  acronym: string;
  slug: string;
  start_date: string;
  end_date: string;
  predecessor_approved: boolean;
}

interface PredecessorSummary {
  id: string;
  full_name: string;
  acronym: string;
}

interface PartnerConf {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
}

/** A partner row is one of exactly two shapes, enforced by the
 *  `conference_partners_one_shape` check constraint:
 *
 *    • a linked Gavelling conference — `partner_conference_id` set, every
 *      `company_*` column null, `approved` owned by the other team;
 *    • a free-form company the organiser typed in themselves —
 *      `partner_conference_id` null, `company_name` non-blank. There is no
 *      counterparty to ask, so the DB trigger marks these approved on insert.
 *
 *  `partner_conference_id === null` is therefore the discriminator; there is
 *  deliberately no separate `kind` column to fall out of sync with it. */
interface PartnerLink {
  id: string;
  sort_order: number;
  approved: boolean;
  partner_conference_id: string | null;
  company_name: string | null;
  company_logo_url: string | null;
  company_description: string | null;
  /** Company rows only (partner_conference_id null): renders larger, first,
   *  and with a star on the public page. A linked conference gets neither
   *  control, its logo and page belong to the other team. */
  featured: boolean;
  company_url: string | null;
  conf: PartnerConf | null;
}

/** Name shown for either shape, so callers never branch on the discriminator
 *  just to render a label. */
function partnerLabel(link: PartnerLink): string {
  return link.partner_conference_id === null
    ? (link.company_name ?? 'Partner')
    : (link.conf ? conferenceAcronymLabel(link.conf) || 'Unknown conference' : 'Unknown conference');
}

interface IncomingPartnerClaim {
  link_id: string;
  requester_conference_id: string;
  requester_slug: string;
  requester_acronym: string;
  requester_full_name: string;
  requester_logo_url: string | null;
  requester_city: string | null;
  requester_country: string | null;
  requester_start_date: string | null;
  my_conference_id: string;
  my_acronym: string;
  created_at: string;
}


// ── Constants & helpers ────────────────────────────────────────────────────

const ROLES = ROLE_ORDER;

// License-safe banner presets shipped in /public/banners (see its README.md).
const BANNER_PRESETS = [
  '/banners/preset-1.jpg',
  '/banners/preset-2.jpg',
  '/banners/preset-3.jpg',
  '/banners/preset-4.jpg',
  '/banners/preset-5.jpg',
];


/** Fixed-viewport placement for a portaled floating layer. Clamps horizontally
 *  so it never runs off the right edge, and flips above the trigger when there
 *  is not enough room below. Never relies on an ancestor's overflow. */
function placeLayer(el: HTMLElement, width: number, height: number): { left: number; top: number } {
  const pad = 8;
  const r = el.getBoundingClientRect();
  const left = Math.min(Math.max(pad, r.left), Math.max(pad, window.innerWidth - pad - width));
  let top = r.bottom + 6;
  if (top + height > window.innerHeight - pad) top = Math.max(pad, r.top - 6 - height);
  return { left, top };
}

function saveFailMessage(error?: { message: string } | null): string {
  return error ? friendlyError(error, "Couldn't save, please refresh and try again.") : "Couldn't save, please refresh and try again.";
}

// Exactly one plausible address, no spaces or pipes — catches the "a@x.com |
// b@y.com" case that silently broke reply-to on every email this conference sent.
const CONTACT_EMAIL_PATTERN = /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/;

const inputStyle: React.CSSProperties = {
  backgroundColor: '#FAF8F3',
  border: '1.5px solid #DDD4C0',
  borderRadius: '10px',
  padding: '10px 14px',
  fontSize: TYPE_PX.hint,
  color: '#1C1410',
  fontFamily: "var(--font-brand), sans-serif",
  outline: 'none',
  transition: 'border-color 150ms ease',
  width: '100%',
};

function fgInput(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) {
  e.currentTarget.style.borderColor = '#1B3828';
}
function bgInput(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) {
  e.currentTarget.style.borderColor = '#DDD4C0';
}

// ── PillToggle ─────────────────────────────────────────────────────────────

function PillToggle({ value, onChange, size = 'md', disabled = false }: {
  value: boolean;
  onChange: (v: boolean) => void;
  size?: 'md' | 'sm';
  disabled?: boolean;
}) {
  const w = size === 'md' ? 40 : 32;
  const h = size === 'md' ? 22 : 18;
  const thumb = size === 'md' ? 18 : 14;
  const onLeft = size === 'md' ? 20 : 16;

  return (
    <button
      type="button"
      onClick={() => { if (!disabled) onChange(!value); }}
      disabled={disabled}
      className="relative flex-shrink-0 focus:outline-none"
      style={{
        width: `${w}px`, height: `${h}px`,
        borderRadius: '9999px',
        backgroundColor: value ? '#1B3828' : '#DDD4C0',
        opacity: disabled ? 0.5 : 1,
        transition: 'background-color 200ms ease, opacity 200ms ease',
        border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      <span
        className="absolute rounded-full transition-all duration-200"
        style={{
          width: `${thumb}px`, height: `${thumb}px`,
          backgroundColor: 'white',
          top: '2px',
          left: value ? `${onLeft}px` : '2px',
          boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
        }}
      />
    </button>
  );
}

// ── PartnerDisc ────────────────────────────────────────────────────────────
// The universal LogoDisc treatment: logo inside a near-white circular
// backdrop when the partner has one; otherwise a forest disc with a gold
// initial (same monogram language as the public-page medallions).

function PartnerDisc({ logoUrl, acronym, size = 40 }: {
  logoUrl: string | null;
  acronym: string;
  size?: number;
}) {
  return <LogoDisc src={logoUrl} alt={acronym} size={size} fallbackText={acronym?.[0] ?? '?'} />;
}

/** Subtle status line for an autosaving section, replaces a manual save button. */
function AutoSaveStatus({ saving, saved }: { saving: boolean; saved: boolean }) {
  const text = saving ? 'Saving…' : saved ? 'Saved ✓' : 'Changes save automatically';
  return (
    <p className="text-xs mt-2 flex items-center gap-1.5" style={{ color: saved ? '#3D7A52' : '#9A8A78', fontFamily: "var(--font-brand), sans-serif" }}>
      {saving && <span className="w-3 h-3 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: '#9A8A78', borderTopColor: 'transparent' }} />}
      {text}
    </p>
  );
}

// ── Settings page ──────────────────────────────────────────────────────────

export default function SettingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { conference, refreshConferenceQuiet, refreshVerification } = useManage();
  const { user, session, profile } = useAuth();
  /** The stable half of `session`. AuthProvider replaces the session OBJECT on
   *  every auth event (token refresh, tab focus), so a loader that depends on
   *  `session` refetches on each of those — and here that means the seven
   *  loaders the mount effect below fires together. The token is a string and
   *  only changes when it really changes, including the first time it arrives:
   *  the transition an auth-guarded loader must catch or it never runs at all.
   *  The action handlers below keep using `session`; they run on a click, not
   *  off a dependency array. */
  const accessToken = session?.access_token;
  // Deep-links from the dashboard checklist pass ?tab= to land on the right
  // sub-tab (e.g. "Set up your conference page" → conference). Falls back to
  // applications for any missing/unknown value. 'team' is the alias the
  // secretariat accept redirect uses (?tab=team&highlight=<organizer id>) —
  // same tab as 'organizers', named the way a person reading the URL would
  // expect rather than the internal section key.
  // The section shown is read from the URL every render, so the back button,
  // the bookmarks rail and every deep link agree (settingsShell.tsx).
  const tabParam = searchParams.get('tab') ?? searchParams.get('section');
  // Team > Team Members draws only the Team section, without the shell.
  const membersOnly = useContext(SettingsMembersOnlyContext);
  const activeTab: SettingsTab = (() => {
    if (membersOnly) return 'organizers';
    // New names (general, visibility, team, payments) and every old one
    // (conference, privacy, organizers, applications, delegations, awards).
    if (tabParam === 'team' || tabParam === 'organizers') return 'organizers';
    if (tabParam === 'general' || tabParam === 'conference') return 'conference';
    // Visibility is a card on General since 12 Oct 2026: the old values open
    // General and scroll to it (the effect below).
    if (tabParam === 'visibility' || tabParam === 'privacy') return 'conference';
    // Partners and sponsors left General for a section of their own (11 Oct 2026).
    if (tabParam === 'partners' || tabParam === 'sponsors') return 'partners';
    if (tabParam === 'delegations' || tabParam === 'awards' || tabParam === 'applications' || tabParam === 'payments') return tabParam;
    if ((ROLES as readonly string[]).includes(searchParams.get('role') ?? '') || searchParams.get('step')) return 'applications';
    if (searchParams.get('focus')) return 'conference';
    if (searchParams.get('highlight')) return 'organizers';
    // No ?tab=: General, the first bookmark (Oct 2026: "too much focused on
    // applications"; Applications is one section among equals now).
    return 'conference';
  })();
  /** A render-time clock for the sentences ("open now", "until 3 Apr"). */
  const nowMs = useNow();
  const showHome = activeTab === 'applications';
  function openSection(next: SettingsTab | null) {
    const params = new URLSearchParams(searchParams.toString());
    for (const k of ['tab', 'section', 'focus', 'highlight', 'step']) params.delete(k);
    if (next !== 'applications') params.delete('role');
    if (next) params.set('tab', SHELL_OF[next]);
    const qs = params.toString();
    router.push(`${window.location.pathname}${qs ? `?${qs}` : ''}`);
  }
  // Which role's configuration the Applications section is showing. Derived
  // from ?role= rather than held in state, so a deep link lands on the right
  // role and the back button walks back through them.
  //
  // The role's pop-up (roleSetup.tsx) is open when ?role= names a role, or
  // when an old link carries ?tab=applications&step= with no role (it opens
  // Delegates, the role most links meant). ?tab=applications alone shows the
  // Applications section.
  const roleParam = searchParams.get('role');
  const sheetRole: string | null = showHome
    ? ((ROLES as readonly string[]).includes(roleParam ?? '') ? (roleParam as string)
      : searchParams.get('step') ? 'delegate' : null)
    : null;
  const activeRole: string = sheetRole ?? 'delegate';
  /** Set when this page itself pushed the pop-up's URL, so closing it can
   *  step back instead of stacking another history entry. */
  const sheetPushedRef = useRef(false);
  // Closed some other way (the browser's Back): the next close must not step
  // back again, which would leave Settings.
  useEffect(() => { if (!sheetRole) sheetPushedRef.current = false; }, [sheetRole]);
  /** The control panel's Edit: one role's pop-up, optionally scrolled to a
   *  section (?step=, see roleSetup.tsx). */
  function openRoleSetup(role: string, step?: string) {
    const params = new URLSearchParams();
    params.set('tab', 'applications');
    params.set('role', role);
    if (step) params.set('step', step);
    sheetPushedRef.current = true;
    router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
  }
  function closeRoleSheet() {
    // Write any questions still waiting on their debounce before the form goes.
    flushRef.current();
    setFeeDeleteAsk(null);
    // Opened from the dashboard's applications step (?from=launch): closing goes back to the dashboard.
    if (searchParams.get('from') === 'launch' && conference?.slug) {
      sheetPushedRef.current = false;
      router.push(`/manage/${conference.slug}`);
      return;
    }
    if (sheetPushedRef.current) {
      sheetPushedRef.current = false;
      router.back();
      return;
    }
    router.replace(`${window.location.pathname}?tab=applications`, { scroll: false });
  }
  // Roles the organiser added with "Add a role" are listed even before they
  // are set up. Per browser (a convenience, never state other people need):
  // once a role is switched on, edited or applied to, panelKit.roleIsSetUp
  // lists it for everyone anyway.
  const [addedRoles, setAddedRoles] = useState<string[]>([]);
  // Roles taken off the list with "Remove this role", per browser like
  // addedRoles (there is no column for it; see removeRole below).
  const [removedRoles, setRemovedRoles] = useState<string[]>([]);
  // Award slates the chairs sent for approval (the Awards tab's badge, 13 Oct
  // 2026). Re-read on the flags event Review and Publish fires after Approve,
  // Return and Publish.
  const [awardsWaiting, setAwardsWaiting] = useState(0);
  const awardsConfId = conference?.id ?? null;
  useEffect(() => {
    if (!awardsConfId) return;
    let cancelled = false;
    const read = async () => {
      const s = await getFreshAuthedClient();
      if (!s) return;
      const n = await loadAwardsWaiting(s, awardsConfId).catch(() => 0);
      if (!cancelled) setAwardsWaiting(n);
    };
    void read();
    window.addEventListener(SETTINGS_FLAGS_EVENT, read);
    return () => { cancelled = true; window.removeEventListener(SETTINGS_FLAGS_EVENT, read); };
  }, [awardsConfId]);
  /** Bumps when the questions are replaced from outside the builder (Copy
   *  from another role), so QuestionBuilder remounts on the stored form. */
  const [formVersion, setFormVersion] = useState(0);
  const [linkCopied, setLinkCopied] = useState(false);
  /** The role whose switch was pressed ON after its closing date passed (13 Oct 2026). */
  const [closedAsk, setClosedAsk] = useState<string | null>(null);
  /** Which role's "Copy application link" on the Applications list was pressed last. */
  const [linkCopiedRole, setLinkCopiedRole] = useState<string | null>(null);
  const [confLinkCopied, setConfLinkCopied] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Visual tab state
  const [bannerUploading, setBannerUploading] = useState(false);
  const [description, setDescription] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [visualSaved, setVisualSaved] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  // Logo picked but not yet uploaded, the drag-to-fit crop modal is open.
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);

  // Public-page visibility switches (conferences.show_committee_counts,
  // show_taken_countries, show_committees). Not on the Conference type from
  // useManage() — CONFERENCE_COLUMNS in the manage layout doesn't select
  // them, so they're fetched directly by this page. All three default true.
  const [showCommitteeCounts, setShowCommitteeCounts] = useState(true);
  const [showTakenCountries, setShowTakenCountries] = useState(true);
  const [showCommittees, setShowCommittees] = useState(true);
  const [visibilityStatus, setVisibilityStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [visibilitySavingKey, setVisibilitySavingKey] = useState<string | null>(null);
  const visibilitySavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Conference details (identity + logistics, mirrors the creation form)
  const [fullName, setFullName] = useState('');
  const [acronym, setAcronym] = useState('');
  const [acronymError, setAcronymError] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactEmailError, setContactEmailError] = useState('');
  const [studentLevel, setStudentLevel] = useState<'school' | 'university' | 'both' | ''>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [datesTbd, setDatesTbd] = useState(false);
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [format, setFormat] = useState<'in-person' | 'online' | 'hybrid' | ''>('');
  const [expectedDelegates, setExpectedDelegates] = useState('');
  const [detailsSaved, setDetailsSaved] = useState(false);


  // Age range (Applications → General). min_age has existed since launch;
  // max_age is its other half, and both are measured on the start date.
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [minAgeSaved, setMinAgeSaved] = useState(false);
  const [minAgeError, setMinAgeError] = useState('');
  // "Copy from another role" for prices (roleCopy.tsx). Copying only ever
  // runs INTO the role being edited, after a confirmation; the old
  // "copy to other roles" offer could put an empty price over a set-up role.
  const [copyPhasesBusy, setCopyPhasesBusy] = useState(false);

  // Delegation allocation swaps (Applications tab)
  const [swapMode, setSwapMode] = useState('request');

  const [roleConfigs, setRoleConfigs] = useState<RoleConfig[]>([]);
  const [configVersion, setConfigVersion] = useState(0);
  // The one line under the window or the fee phases saying what the timeline
  // rule moved, or why an edit was not saved (src/lib/roleTimeline.ts).
  const [timelineMsg, setTimelineMsg] = useState<{ role: string; where: 'window' | 'phases'; kind: 'info' | 'error'; text: string } | null>(null);
  /** Why the form builder is refusing to save. Sits beside the builder, not up
   *  in the corner card, because the question that caused it is down here. */
  const [blocksBlocked, setBlocksBlocked] = useState('');
  type SaveState = 'idle' | 'saving' | 'saved';
  const [stepSaveState, setStepSaveState] = useState<Record<number, SaveState>>({ 1: 'idle', 2: 'idle', 3: 'idle' });
  const savedTimersRef = useRef<Record<number, ReturnType<typeof setTimeout> | null>>({ 1: null, 2: null, 3: null });
  // Roles with at least one application already in the pipeline (submitted or
  // further along) — used only to show a quiet caution in the question
  // builder when rewording a question those applicants may have already
  // answered. Never blocks an edit; see QuestionBuilder's hasApplications prop.
  const [rolesWithApplications, setRolesWithApplications] = useState<Set<string>>(new Set());
  /** The same count per role, for "214 applied" on the control panel and the
   *  role set-up. null until the first read lands. */
  const [roleAppCounts, setRoleAppCounts] = useState<Record<string, number> | null>(null);
  const { confirm, modal: confirmModal } = useConfirmModal();
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  // ── Team highlight, from the secretariat-accept redirect ─────────────────
  // ?highlight=<organizer id> scrolls that member's card into view and gives
  // its existing accent ring a brief, brighter pulse, so the person who was
  // just accepted is obviously the one who landed on this page.
  const highlightOrgId = searchParams.get('highlight');
  const [highlightPulse, setHighlightPulse] = useState(false);
  const highlightedRef = useRef(false);
  useEffect(() => {
    if (!highlightOrgId || activeTab !== 'organizers' || highlightedRef.current) return;
    const el = document.getElementById(`organizer-${highlightOrgId}`);
    if (!el) return;
    highlightedRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightPulse(true);
    const t = setTimeout(() => setHighlightPulse(false), 2600);
    return () => clearTimeout(t);
  }, [highlightOrgId, activeTab, organizers]);
  // ?focus= opens General; ?focus=dates rings the dates (below). An old
  // ?focus=intent link (the card it pointed at left Settings on 12 Oct 2026)
  // simply lands on General.
  const focusParam = searchParams.get('focus');
  // ── Dates deep link, from the dashboard's publish gate and setup checklist ─
  // ?tab=conference&focus=dates scrolls the date fields into view and rings
  // them once. Reuses focusParam, declared above: never a second copy of the
  // same query read.
  const [datesPulse, setDatesPulse] = useState(false);
  const datesFocusedRef = useRef(false);
  useEffect(() => {
    if (focusParam !== 'dates' || activeTab !== 'conference' || datesFocusedRef.current) return;
    const el = document.getElementById('dates-card');
    if (!el) return;
    datesFocusedRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDatesPulse(true);
    const t = setTimeout(() => setDatesPulse(false), 2600);
    return () => clearTimeout(t);
  }, [focusParam, activeTab, conference]);
  // ── Visibility deep link: ?tab=visibility and the old ?tab=privacy open
  // General (Visibility became a card there on 12 Oct 2026) and scroll to it.
  const visibilityLink = tabParam === 'visibility' || tabParam === 'privacy';
  const [visibilityPulse, setVisibilityPulse] = useState(false);
  const visibilityFocusedRef = useRef(false);
  useEffect(() => {
    if (!visibilityLink || activeTab !== 'conference' || visibilityFocusedRef.current) return;
    const el = document.getElementById('visibility-card');
    if (!el) return;
    visibilityFocusedRef.current = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setVisibilityPulse(true);
    const t = setTimeout(() => setVisibilityPulse(false), 2600);
    return () => clearTimeout(t);
  }, [visibilityLink, activeTab, conference]);
  // The form builder edits whichever role the tab is on.
  const selectedRole = activeRole;
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviting, setInviting] = useState(false);
  // Consent-based invite flow, mirrors chair invites: a pending row + email,
  // accepted/declined by the invitee via /invites/organizer/[token].
  const [pendingInvites, setPendingInvites] = useState<OrganizerInviteRow[]>([]);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);
  // "+" invite flow: email → role → privileges → send.
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteStep, setInviteStep] = useState<1 | 2 | 3>(1);
  const [inviteBundle, setInviteBundle] = useState<BundleId>('admin');
  const [inviteCustomPerms, setInviteCustomPerms] = useState<PermissionMap>({});
  // The public-facing role, asked for at the moment of adding rather than left
  // to be filled in later. Rides along on the invite row and lands on the team
  // row when they accept (respond_organizer_invite).
  const [invitePublicTitle, setInvitePublicTitle] = useState('');
  // Floating layers keep a handle on their TRIGGER, not a frozen rect, so they
  // can be re-placed on scroll/resize instead of drifting (AGENTS.md: popovers
  // are portaled at fixed coords and flip near an edge).
  const [bundleMenuFor, setBundleMenuFor] = useState<{ orgId: string; el: HTMLElement } | null>(null);
  const [bundleMenuPos, setBundleMenuPos] = useState<{ left: number; top: number } | null>(null);
  const [tierHint, setTierHint] = useState<{ id: string; text: string; el: HTMLElement } | null>(null);
  const [tierHintPos, setTierHintPos] = useState<{ left: number; top: number } | null>(null);
  // Per-member sheet. Holds everything that would otherwise crowd a tree node:
  // public listing, the public-facing role, page access, and removal.
  const [memberSheetId, setMemberSheetId] = useState<string | null>(null);

  // `organizers` mirrored into a ref that is updated SYNCHRONOUSLY on every
  // write. Permission toggles used to read the previous permissions out of the
  // render closure, so two clicks in the same frame both built their `next`
  // from the same stale snapshot and the second write silently reverted the
  // first. Everything that mutates the list now goes through applyOrganizers.
  const organizersRef = useRef<Organizer[]>([]);
  const applyOrganizers = useCallback((updater: (prev: Organizer[]) => Organizer[]) => {
    const next = updater(organizersRef.current);
    organizersRef.current = next;
    setOrganizers(next);
  }, []);
  // One serial write chain per organizer row, so rapid clicks land in click
  // order instead of racing each other to be last-writer.
  const permWriteChain = useRef<Map<string, Promise<void>>>(new Map());
  // Same treatment for the public-page columns. "Show on public page" had the
  // identical stale-closure defect the permission chips used to have — see
  // toggleOrganizerPublic below.
  const publicWriteChain = useRef<Map<string, Promise<void>>>(new Map());

  // House rule: the page behind a modal must not scroll. The bundle menu and
  // the tier hint are non-modal floating layers and deliberately do NOT lock.
  useScrollLock(inviteOpen || memberSheetId !== null);

  // Gavelling staff have no conference_organizers row, so nothing in the team
  // list identifies them. Ask the database directly — is_conference_owner()
  // now honours platform admins, so the controls this unlocks really do write.
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void (async () => {
      const { data } = await getAuthedClient(session.access_token).rpc('is_platform_admin');
      if (!cancelled) setIsPlatformAdmin(data === true);
    })();
    return () => { cancelled = true; };
  }, [session]);

  // Bundle menu: re-place on scroll/resize, close on an outside mousedown that
  // accounts for the portaled node (it is not a DOM descendant of the trigger).
  useEffect(() => {
    if (!bundleMenuFor) { setBundleMenuPos(null); return; }
    const el = bundleMenuFor.el;
    const place = () => setBundleMenuPos(placeLayer(el, 276, 244));
    place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t) return;
      if (t.closest('[data-bundle-menu]') || el.contains(t)) return;
      setBundleMenuFor(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBundleMenuFor(null); };
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [bundleMenuFor]);

  // Tier "i" affordance — hover/focus only, never click (AGENTS.md UI rule).
  useEffect(() => {
    if (!tierHint) { setTierHintPos(null); return; }
    const el = tierHint.el;
    const place = () => setTierHintPos(placeLayer(el, 272, 164));
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [tierHint]);

  // Lineage (previous editions)
  const [incomingClaims, setIncomingClaims] = useState<IncomingClaim[]>([]);
  const [predecessorInfo, setPredecessorInfo] = useState<PredecessorSummary | null>(null);
  const [lineageBusy, setLineageBusy] = useState<string | null>(null);

  // Partners: linked Gavelling conferences and free-form companies
  const [partners, setPartners] = useState<PartnerLink[]>([]);
  const [incomingPartnerClaims, setIncomingPartnerClaims] = useState<IncomingPartnerClaim[]>([]);
  const [partnerQuery, setPartnerQuery] = useState('');
  const [partnerResults, setPartnerResults] = useState<PartnerConf[]>([]);
  const [partnerBusy, setPartnerBusy] = useState<string | null>(null);
  // The partner row open in its edit panel (partnerEdit.tsx), if any.
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  // Which kind of partner is being added. null = neither picked yet, so the
  // card shows the two-way chooser instead of either form. The conference
  // flow is unchanged behind 'conference'.
  const [partnerKind, setPartnerKind] = useState<null | 'conference' | 'company'>(null);
  const [companyName, setCompanyName] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');
  // Uploaded ahead of the row: the logo lands in storage first and the row is
  // inserted with its public URL, so a half-filled form never writes a row.
  const [companyLogoUrl, setCompanyLogoUrl] = useState<string | null>(null);
  const [companyLogoUploading, setCompanyLogoUploading] = useState(false);
  const [companySaving, setCompanySaving] = useState(false);

  // Organizers + privacy inline error surfaces

  // Per-save "saving" flags, every conference-row save below is: click →
  // disabled/spinner → awaited + verified write → refreshConferenceQuiet()
  // (so the UI reflects DB truth) → THEN flip to saved. No optimistic
  // pre-confirmation state; see AGENTS.md-adjacent postmortem on silent
  // zero-row writes reporting false success.
  const [visualSaving, setVisualSaving] = useState(false);
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [minAgeSaving, setMinAgeSaving] = useState(false);
  const [swapModeSaving, setSwapModeSaving] = useState(false);
  const [publicToggleSaving, setPublicToggleSaving] = useState(false);
  const [withdrawingClaim, setWithdrawingClaim] = useState(false);
  const [soloSaving, setSoloSaving] = useState(false);

  /**
   * "I'm running this conference on my own", and the way back out of it.
   *
   * The `secretariat` verification stage wants a second organiser. A great many
   * conferences are genuinely one person, and for them that stage was
   * unpassable, so the blue checkmark was out of reach no matter how ready the
   * rest of the conference was. Stamping this column satisfies the stage
   * instead. Inviting someone later still works and still ticks it: in
   * conference_setup_status() the three routes are a UNION.
   *
   * Reversible on purpose. This is a statement about how the conference is run,
   * not a one-way door, and it is the only place it can be un-said.
   */
  async function setSoloSecretariat(on: boolean) {
    if (!conference || !accessToken || soloSaving) return;
    setSoloSaving(true);
    clearErr('settings-team');
    const supabase = getAuthedClient(accessToken);
    // .select() so a zero-row write is caught: supabase-js resolves with a null
    // error when an update matches nothing.
    const { data, error } = await supabase
      .from('conferences')
      .update({ solo_secretariat_ack_at: on ? new Date().toISOString() : null })
      .eq('id', conference.id)
      .select('id');
    if (error || !data || data.length === 0) {
      setSoloSaving(false);
      notifyErr('Could not save that. Try again in a moment.', 'settings-team');
      return;
    }
    await refreshConferenceQuiet();
    // The manage rail prints "About N minutes to your checkmark" off this, and
    // the stage it names just changed.
    void refreshVerification();
    setSoloSaving(false);
  }

  // Autosave baselines for the three manual-input sections below (details,
  // visual, min age). Each baseline is the last-persisted raw input
  // snapshot, null until hydrated from `conference` — a debounced effect
  // compares the live snapshot against it and saves only on a real diff, so
  // a freshly-loaded form (or a save's own re-render) never re-triggers.
  const snap = (o: Record<string, unknown>) => JSON.stringify(o);
  const detailsBaseline = useRef<string | null>(null);
  const visualBaseline = useRef<string | null>(null);
  // The contact email the database holds (it is NOT NULL, 26 Nov 2026): a save
  // with the field empty leaves it out, and the baseline keeps this one.
  const savedContactEmail = useRef('');
  const minAgeBaseline = useRef<string | null>(null);
  const detailsSnap = () => snap({ fullName, acronym, description, studentLevel, startDate, endDate, datesTbd, country, city, format, expectedDelegates });

  // ── The name and the acronym MINT THE URL ─────────────────────────────────
  // Renaming a conference re-slugs it (`conferences_reslug_on_rename`) and
  // files the slug it had as a permanent redirect. On the 800ms timer below
  // that would fire once per pause in the middle of typing "KU MUN": three
  // throwaway slugs, three permanent aliases, and the manage URL yanked out
  // from under the organiser mid-word. So these two fields — and only these
  // two — wait for the field to be LEFT before the section saves. Everything
  // else in the section keeps saving on the timer as before.
  const identityFocused = useRef(false);
  const [identityBlurs, setIdentityBlurs] = useState(0);
  const identityDirty = () => !!conference
    && (fullName !== (conference.full_name ?? '') || acronym.trim() !== (conference.acronym ?? ''));
  const onIdentityFocus = () => { identityFocused.current = true; };
  const onIdentityBlur = () => { identityFocused.current = false; setIdentityBlurs(n => n + 1); };
  // A rename that is never blurred (tab closed, the organiser clicks straight
  // into another tab of the page) would otherwise be dropped, because its save
  // is waiting for a blur that never comes.
  const identityFlushRef = useRef<() => void>(() => {});
  useEffect(() => {
    identityFlushRef.current = () => {
      if (!identityFocused.current || detailsSaving || !identityDirty()) return;
      identityFocused.current = false;
      void handleSaveDetails();
    };
  });
  useEffect(() => {
    const flush = () => identityFlushRef.current();
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, []);
  const visualSnap = () => snap({ contactEmail, instagramUrl, facebookUrl, tiktokUrl, whatsappUrl, websiteUrl });
  const minAgeSnap = () => snap({ minAge, maxAge });

  // Stale-response guards: each loader bumps its counter at call start and
  // bails after every await if a newer call has started since.
  const roleSeq = useRef(0);
  // Inline question editing fires on every keystroke. These hold the pending
  // blocks per role, the debounce timer, and a promise chain that keeps two
  // writes for the same role from ever overlapping (same reasoning as the
  // per-organizer serial chains in the team tab).
  const blocksPendingRef = useRef<Map<string, FormBlock[]>>(new Map());
  const blocksTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blocksChainRef = useRef<Promise<void>>(Promise.resolve());
  const flushRef = useRef<(role?: string) => void>(() => {});
  const rolesWithApplicationsSeq = useRef(0);
  const orgSeq = useRef(0);
  const invitesSeq = useRef(0);
  const lineageSeq = useRef(0);
  const partnersSeq = useRef(0);
  const incomingSeq = useRef(0);

  // ── Data loaders ────────────────────────────────────────────────────────

  const loadRoleConfigs = useCallback(async () => {
    if (!conference) return;
    if (!accessToken) return;
    const seq = ++roleSeq.current;
    const supabase = getAuthedClient(accessToken);
    const { data } = await supabase
      .from('application_role_configs')
      .select('*')
      .eq('conference_id', conference.id);
    if (seq !== roleSeq.current) return;
    if (data) {
      setRoleConfigs(data as RoleConfig[]);
      setConfigVersion(v => v + 1);
    }
    // Keyed on the TOKEN, not the session object: with `[conference]` alone
    // this callback was built once against whatever session existed when the
    // conference resolved, and if auth had not landed the guard above returned
    // early with nothing left to re-trigger the effect.
  }, [conference, accessToken]);

  // Count query on applications for (conference_id, role): any role with a
  // submitted-or-further application surfaces a quiet caution in the question
  // builder when its existing questions get reworded.
  const loadRolesWithApplications = useCallback(async () => {
    if (!conference) return;
    if (!accessToken) return;
    const seq = ++rolesWithApplicationsSeq.current;
    const supabase = getAuthedClient(accessToken);
    const results = await Promise.all(ROLES.map(async (role) => {
      const { count } = await supabase
        .from('applications')
        .select('id', { count: 'exact', head: true })
        .eq('conference_id', conference.id)
        .eq('role', role)
        .in('status', ['submitted', 'accepted', 'assigned', 'checked-in']);
      return { role, count: count ?? 0, hasApplications: (count ?? 0) > 0 };
    }));
    if (seq !== rolesWithApplicationsSeq.current) return;
    setRolesWithApplications(new Set(results.filter(r => r.hasApplications).map(r => r.role)));
    setRoleAppCounts(Object.fromEntries(results.map(r => [r.role, r.count])));
  }, [conference, accessToken]);

  const loadOrganizers = useCallback(async () => {
    if (!conference) return;
    if (!accessToken) return;
    const seq = ++orgSeq.current;
    const supabase = getAuthedClient(accessToken);
    const { data } = await supabase
      .from('conference_organizers')
      .select('id, role, user_id, permissions, public_title, show_on_public, sort_order, profiles(display_name, email, avatar_url)')
      .eq('conference_id', conference.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (seq !== orgSeq.current) return;
    if (data) applyOrganizers(() => data as unknown as Organizer[]);
  }, [conference, accessToken, applyOrganizers]);

  const loadPendingInvites = useCallback(async () => {
    if (!conference || !accessToken) return;
    const seq = ++invitesSeq.current;
    const supabase = getAuthedClient(accessToken);
    const rows = await listPendingOrganizerInvites(supabase, conference.id);
    if (seq !== invitesSeq.current) return;
    setPendingInvites(rows);
  }, [conference, accessToken]);

  const loadLineage = useCallback(async () => {
    if (!conference || !accessToken) return;
    const seq = ++lineageSeq.current;
    const supabase = getAuthedClient(accessToken);

    // Incoming claims: other conferences claiming this one as their previous edition.
    // Goes through a SECURITY DEFINER RPC because the successor may be private.
    const { data: claims } = await supabase.rpc('list_incoming_predecessor_claims', {
      p_conference_id: conference.id,
    });
    if (seq !== lineageSeq.current) return;
    setIncomingClaims((claims as IncomingClaim[] | null) ?? []);

    // Outgoing claim: this conference's own predecessor, if any.
    if (conference.predecessor_conference_id) {
      const { data: pred } = await supabase
        .from('conferences')
        .select('id, full_name, acronym')
        .eq('id', conference.predecessor_conference_id)
        .maybeSingle();
      if (seq !== lineageSeq.current) return;
      setPredecessorInfo((pred as PredecessorSummary | null) ?? null);
    } else {
      setPredecessorInfo(null);
    }
  }, [conference, accessToken]);

  const loadPartners = useCallback(async () => {
    if (!conference || !accessToken) return;
    const seq = ++partnersSeq.current;
    const supabase = getAuthedClient(accessToken);
    const { data: links } = await supabase
      .from('conference_partners')
      .select('id, sort_order, approved, partner_conference_id, company_name, company_logo_url, company_description, featured, company_url')
      .eq('conference_id', conference.id)
      .order('sort_order', { ascending: true });
    if (seq !== partnersSeq.current) return;
    const rows = (links as Omit<PartnerLink, 'conf'>[] | null) ?? [];

    // Company rows have no conference to hydrate — passing their null id into
    // the `.in()` would query for "id is null" and return nothing useful.
    const confIds = rows.map(r => r.partner_conference_id).filter((id): id is string => id !== null);
    const details: Record<string, PartnerConf> = {};
    if (confIds.length > 0) {
      const { data: confs } = await supabase
        .from('conferences')
        .select('id, slug, full_name, acronym, logo_url, city, country, start_date')
        .in('id', confIds);
      if (seq !== partnersSeq.current) return;
      for (const c of (confs as PartnerConf[] | null) ?? []) details[c.id] = c;
    }
    setPartners(rows.map(r => ({ ...r, conf: r.partner_conference_id ? details[r.partner_conference_id] ?? null : null })));
  }, [conference, accessToken]);

  const loadIncomingPartnerClaims = useCallback(async () => {
    if (!conference || !accessToken) return;
    const seq = ++incomingSeq.current;
    const supabase = getAuthedClient(accessToken);
    const { data } = await supabase.rpc('list_incoming_partner_claims');
    if (seq !== incomingSeq.current) return;
    setIncomingPartnerClaims(
      ((data as IncomingPartnerClaim[] | null) ?? []).filter(c => c.my_conference_id === conference.id)
    );
  }, [conference, accessToken]);

  const ensureRoleConfigs = useCallback(async () => {
    if (!conference) return;
    if (!accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const { data: existing } = await supabase
      .from('application_role_configs')
      .select('id')
      .eq('conference_id', conference.id);
    if (existing && existing.length > 0) return;

    const defaults = ROLES.map(role => ({
      conference_id: conference.id,
      role,
      // Applications never wait for payments (owner, 12 Oct 2026): the
      // trigger lets every role open, with or without payments set up.
      is_enabled: role === 'delegate' || role === 'chair',
      fee_amount: 0,
      fee_currency: conference.fee_currency,
      auto_accept: false,
      payment_timing: 'anytime' as const,
      hide_dashboard_until_paid: false,
      custom_questions: [],
    }));
    await supabase.from('application_role_configs').insert(defaults);
    await loadRoleConfigs();
    // accessToken belongs here even though this WRITES: without it a page that
    // mounts before auth lands seeds nothing and never retries. Re-running it
    // is harmless — the calling effect only fires while roleConfigs is still
    // empty, and the select above bails the moment any row already exists.
  }, [conference, accessToken, loadRoleConfigs]);

  useEffect(() => {
    if (!conference) return;
    loadRoleConfigs();
    loadRolesWithApplications();
    loadOrganizers();
    loadPendingInvites();
    loadLineage();
    loadPartners();
    loadIncomingPartnerClaims();
    setDescription(conference.description ?? '');
    setInstagramUrl(conference.instagram_url ?? '');
    setFacebookUrl(conference.facebook_url ?? '');
    setTiktokUrl(conference.tiktok_url ?? '');
    setWhatsappUrl(conference.whatsapp_url ?? '');
    setWebsiteUrl(conference.website_url ?? '');
    setMinAge(conference.min_age != null ? String(conference.min_age) : '');
    setMaxAge(conference.max_age != null ? String(conference.max_age) : '');
    setSwapMode(conference.allocation_swap_mode ?? 'request');
    setFullName(conference.full_name ?? '');
    setAcronym(conference.acronym ?? '');
    setAcronymError('');
    setContactEmail(conference.contact_email ?? '');
    setContactEmailError('');
    setStudentLevel((conference.student_level as 'school' | 'university' | 'both' | '') ?? '');
    setStartDate(conference.start_date ?? '');
    setEndDate(conference.end_date ?? '');
    setDatesTbd(conference.dates_tbd ?? false);
    setCountry(conference.country ?? '');
    setCity(conference.city ?? '');
    setFormat((conference.format as 'in-person' | 'online' | 'hybrid' | '') ?? '');
    setExpectedDelegates(conference.expected_delegates != null ? String(conference.expected_delegates) : '');
    // Baselines mirror the values just hydrated above, so the autosave
    // effects see no diff (and thus don't fire) right after a fresh load.
    detailsBaseline.current = snap({
      fullName: conference.full_name ?? '', acronym: conference.acronym ?? '',
      description: conference.description ?? '',
      studentLevel: (conference.student_level as 'school' | 'university' | 'both' | '') ?? '',
      startDate: conference.start_date ?? '', endDate: conference.end_date ?? '',
      datesTbd: conference.dates_tbd ?? false,
      country: conference.country ?? '', city: conference.city ?? '',
      format: (conference.format as 'in-person' | 'online' | 'hybrid' | '') ?? '',
      expectedDelegates: conference.expected_delegates != null ? String(conference.expected_delegates) : '',
    });
    savedContactEmail.current = conference.contact_email ?? '';
    visualBaseline.current = snap({
      contactEmail: conference.contact_email ?? '', instagramUrl: conference.instagram_url ?? '',
      facebookUrl: conference.facebook_url ?? '', tiktokUrl: conference.tiktok_url ?? '',
      whatsappUrl: conference.whatsapp_url ?? '', websiteUrl: conference.website_url ?? '',
    });
    minAgeBaseline.current = snap({
      minAge: conference.min_age != null ? String(conference.min_age) : '',
      maxAge: conference.max_age != null ? String(conference.max_age) : '',
    });
    // Read defensively through the shared contract, which drops any key that
    // is not one of the six — a stored value can never put an unknown option
    // on screen or into the next write.
  }, [conference?.id, loadRoleConfigs, loadRolesWithApplications, loadOrganizers, loadPendingInvites, loadLineage, loadPartners, loadIncomingPartnerClaims]);

  // The conference's currency moved (Payments, prompt 126): the database moved
  // every role's price with it, so read the roles again. The first value is
  // the load above, so only a later change re-reads.
  const seenCurrency = useRef<string | null>(null);
  useEffect(() => {
    const code = conference?.fee_currency ?? null;
    if (!code) return;
    if (seenCurrency.current && seenCurrency.current !== code) void loadRoleConfigs();
    seenCurrency.current = code;
  }, [conference?.fee_currency, loadRoleConfigs]);

  // The three public-page visibility switches aren't part of the Conference
  // type (see the state declarations above), so they get their own fetch
  // rather than riding the hydration effect above.
  useEffect(() => {
    if (!conference?.id) return;
    let cancelled = false;
    (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const { data, error } = await supabase
        .from('conferences')
        .select('show_committee_counts, show_taken_countries, show_committees')
        .eq('id', conference.id)
        .maybeSingle();
      if (cancelled || error || !data) return;
      const row = data as { show_committee_counts: boolean | null; show_taken_countries: boolean | null; show_committees: boolean | null };
      setShowCommitteeCounts(row.show_committee_counts ?? true);
      setShowTakenCountries(row.show_taken_countries ?? true);
      setShowCommittees(row.show_committees ?? true);
    })();
    return () => { cancelled = true; };
  }, [conference?.id]);

  // Partner typeahead: debounced authed search over public conferences,
  // excluding this conference and anything already linked.
  useEffect(() => {
    if (!conference || !accessToken) return;
    const q = partnerQuery.trim();
    if (q.length < 2) { setPartnerResults([]); return; }
    const timer = setTimeout(async () => {
      const supabase = getAuthedClient(accessToken);
      const { data } = await supabase
        .from('conferences')
        .select('id, slug, full_name, acronym, logo_url, city, country, start_date')
        .eq('is_public', true)
        .neq('id', conference.id)
        .or(`acronym.ilike.%${q}%,full_name.ilike.%${q}%`)
        .limit(8);
      const linkedIds = new Set(partners.map(p => p.partner_conference_id).filter(Boolean));
      setPartnerResults(((data as PartnerConf[] | null) ?? []).filter(c => !linkedIds.has(c.id)));
    }, 300);
    return () => clearTimeout(timer);
    // accessToken, not session: a token refresh would otherwise restart this
    // debounced search mid-typing for no reason.
  }, [partnerQuery, conference?.id, accessToken, partners]);

  useEffect(() => {
    if (!conference || roleConfigs.length > 0) return;
    ensureRoleConfigs();
  }, [conference, roleConfigs.length, ensureRoleConfigs]);

  // ── Role config save ────────────────────────────────────────────────────

  /** Which step a write belongs to, derived from the columns being written.
   *  Keeps saveRoleConfig's signature untouched at every call site. is_enabled
   *  is deliberately absent: the role toggle lives in the header bar, not in a
   *  step, so it lights nothing. */
  const STEP_OF_FIELD: Record<string, number> = {
    applications_open_at: 1, applications_close_at: 1, max_accepted: 1,
    auto_accept: 1, payment_timing: 1, allow_resubmission: 1, hide_dashboard_until_paid: 1,
    fee_amount: 2, fee_currency: 2, fee_phases: 2,
    custom_questions: 3,
    submission_message: 4, submission_link_label: 4, submission_link_url: 4,
  };

  function stepForUpdates(updates: Record<string, unknown>): number | null {
    for (const key of Object.keys(updates)) {
      const step = STEP_OF_FIELD[key];
      if (step) return step;
    }
    return null;
  }

  function markStep(step: number | null, state: SaveState) {
    if (!step) return;
    if (savedTimersRef.current[step]) {
      clearTimeout(savedTimersRef.current[step] as ReturnType<typeof setTimeout>);
      savedTimersRef.current[step] = null;
    }
    setStepSaveState(prev => ({ ...prev, [step]: state }));
    if (state === 'saved') {
      savedTimersRef.current[step] = setTimeout(() => {
        setStepSaveState(prev => ({ ...prev, [step]: 'idle' }));
        savedTimersRef.current[step] = null;
      }, 2000);
    }
  }

  /** Resolves true only when the row was really written (rows counted). */
  async function saveRoleConfig(role: string, updates: Partial<RoleConfig>, localOnly: Partial<RoleConfig> = {}): Promise<boolean> {
    const step = stepForUpdates(updates as Record<string, unknown>);
    if (!conference) return false;
    if (!session) return false;

    // Optimistic: patch local state immediately so the control reflects the
    // click at once, independent of any other save's in-flight DB round trip.
    const previous = roleConfigs;
    setRoleConfigs(prev => prev.map(rc => (rc.role === role ? { ...rc, ...updates, ...localOnly } : rc)));
    clearErr('settings-applications');
    markStep(step, 'saving');

    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setRoleConfigs(previous);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
      markStep(step, 'idle');
      return false;
    }

    const { data, error } = await supabase
      .from('application_role_configs')
      .update(updates)
      .eq('conference_id', conference.id)
      .eq('role', role)
      .select('id, applications_open_at, applications_close_at, fee_phases, is_enabled');

    if (error || !data || data.length === 0) {
      // Revert the optimistic patch and surface the failure, a silent
      // no-op update (0 rows matched, no error) is treated as a failure too.
      setRoleConfigs(previous);
      notifyErr(error ? friendlyError(error, "Couldn't save this role. Please try again.") : "Couldn't save, that role config wasn't found.", 'settings-applications');
      markStep(step, 'idle');
      return false;
    } else {
      // The timeline trigger may have moved a date (enforce_role_config_timeline),
      // and a closing date already past switches the role off in the same
      // write (trg_role_config_switch_off_when_closed, prompt 135): show what
      // the database stored, never our own guess, so the switch on the role
      // row and in the pop-up turns off at once.
      const row = data[0] as Pick<RoleConfig, 'applications_open_at' | 'applications_close_at' | 'fee_phases' | 'is_enabled'>;
      setRoleConfigs(prev => prev.map(rc => (rc.role === role
        ? {
            ...rc,
            applications_open_at: row.applications_open_at,
            applications_close_at: row.applications_close_at,
            fee_phases: row.fee_phases,
            ...(typeof row.is_enabled === 'boolean' ? { is_enabled: row.is_enabled } : {}),
          }
        : rc)));
      markStep(step, 'saved');
      notifySettingsFlagsChanged();
      return true;
    }
  }

  const conferenceTz = useConferenceTimezone(conference?.id);
  const timelineCtx = {
    timeZone: conferenceTz,
    conferenceEnd: conference?.dates_tbd ? null : (conference?.end_date ?? null),
  };

  /**
   * Every write to a role's window or fee phases goes through here. It applies
   * the same rules as the database trigger (src/lib/roleTimeline.ts): the side
   * the organiser edited wins, the other follows, and a contradiction is not
   * sent at all. Returns false when it refused. Only the edited columns and
   * the derived window go to the database; derived prices are shown locally
   * and derived again by the trigger, so an organiser who may not change
   * prices can still move a closing date.
   */
  function saveTimeline(
    role: string,
    change: Partial<Pick<RoleConfig, 'applications_open_at' | 'applications_close_at' | 'fee_phases'>>,
    where: 'window' | 'phases',
  ): boolean {
    const current = roleConfigs.find(rc => rc.role === role);
    if (!current) return false;
    const input = {
      applications_open_at: 'applications_open_at' in change ? change.applications_open_at ?? null : current.applications_open_at,
      applications_close_at: 'applications_close_at' in change ? change.applications_close_at ?? null : current.applications_close_at,
      fee_phases: 'fee_phases' in change ? change.fee_phases ?? null : current.fee_phases,
    };
    const changed = {
      phases: 'fee_phases' in change,
      open: 'applications_open_at' in change,
      close: 'applications_close_at' in change,
    };
    const res = normaliseRoleTimeline(input, changed, timelineCtx);
    if (!res.ok) {
      setTimelineMsg({ role, where, kind: 'error', text: constraintMessage(res.rule) ?? "These dates don't fit together, so they were not saved." });
      // The label and amount fields are uncontrolled: remount them so they
      // show what is stored, not the refused value.
      setConfigVersion(v => v + 1);
      return false;
    }
    // fee_phases first when prices were edited: the first key names the step
    // whose "saved" tick lights up (stepForUpdates).
    const updates: Partial<RoleConfig> = changed.phases
      ? { fee_phases: res.fee_phases, applications_open_at: res.applications_open_at, applications_close_at: res.applications_close_at }
      : { applications_open_at: res.applications_open_at, applications_close_at: res.applications_close_at };
    const localOnly: Partial<RoleConfig> = {};
    if (!changed.phases && JSON.stringify(res.fee_phases) !== JSON.stringify(current.fee_phases)) localOnly.fee_phases = res.fee_phases;
    const note = timelineNotice(res, timelineCtx);
    setTimelineMsg(note ? { role, where, kind: 'info', text: note } : null);
    void saveRoleConfig(role, updates, localOnly);
    return true;
  }

  // Patch one field of one fee phase and persist the whole jsonb array —
  // rides saveRoleConfig's optimistic-update-with-rollback.
  function updateFeePhase(role: string, phases: FeePhase[], idx: number, patch: Partial<FeePhase>) {
    let next = phases.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    // A new end date pulls the next price's start along (and a new start the
    // previous price's end), so prices stay back to back.
    if (patch.end_date !== undefined) next = linkNeighbourPhase(next, idx, 'end_date');
    if (patch.start_date !== undefined) next = linkNeighbourPhase(next, idx, 'start_date');
    saveTimeline(role, { fee_phases: next }, 'phases');
  }

  /** Copy a role's whole fee-phase ladder (and its flat fee, which the
   *  phases fall back to) onto the given roles: "Copy from another role"
   *  (always into the role being edited) and Add a role's "Copy from". */
  async function copyPhasesToRoles(targets: string[], sourceRole: string = activeRole) {
    const source = roleConfigs.find(rc => rc.role === sourceRole);
    if (!conference || !source || copyPhasesBusy) return;
    setCopyPhasesBusy(true);
    clearErr('settings-applications');
    const patch = {
      fee_phases: source.fee_phases ?? [],
      fee_amount: source.fee_amount,
      fee_currency: source.fee_currency,
    };
    const previous = roleConfigs;
    setRoleConfigs(prev => prev.map(rc => (targets.includes(rc.role) ? { ...rc, ...patch } : rc)));
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setRoleConfigs(previous);
      setCopyPhasesBusy(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
      return;
    }
    const { data, error } = await supabase
      .from('application_role_configs')
      .update(patch)
      .eq('conference_id', conference.id)
      .in('role', targets)
      .select('role, applications_open_at, applications_close_at, fee_phases');
    setCopyPhasesBusy(false);
    if (error || !data || data.length === 0) {
      setRoleConfigs(previous);
      notifyErr(error ? friendlyError(error, "Couldn't copy those phases across.") : "Couldn't copy those phases across.", 'settings-applications');
      return;
    }
    // Each target's window now follows the copied prices (the timeline
    // trigger): show the dates the database stored.
    const stored = new Map((data as Pick<RoleConfig, 'role' | 'applications_open_at' | 'applications_close_at' | 'fee_phases'>[]).map(r => [r.role, r]));
    setRoleConfigs(prev => prev.map(rc => {
      const r = stored.get(rc.role);
      return r ? { ...rc, applications_open_at: r.applications_open_at, applications_close_at: r.applications_close_at, fee_phases: r.fee_phases } : rc;
    }));
    setConfigVersion(v => v + 1);
    notifySettingsFlagsChanged();
    notifyOk(`Copied ${rolePossessive(sourceRole)} prices`, 'settings-copy');
  }

  /** The rules for every role (Settings → Applications, panelKit
   *  GENERAL_FIELDS): one value written to several roles in ONE update, the
   *  same verified pattern as saveRoleConfig (optimistic, every row counted,
   *  rolled back and explained when it did not land). */
  async function saveRolesTogether(roles: string[], updates: Partial<RoleConfig>): Promise<boolean> {
    if (!conference || roles.length === 0) return false;
    const previous = roleConfigs;
    setRoleConfigs(prev => prev.map(rc => (roles.includes(rc.role) ? { ...rc, ...updates } : rc)));
    clearErr('settings-applications');
    markStep(1, 'saving');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setRoleConfigs(previous);
      markStep(1, 'idle');
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
      return false;
    }
    const { data, error } = await supabase
      .from('application_role_configs')
      .update(updates)
      .eq('conference_id', conference.id)
      .in('role', roles)
      .select('role');
    if (error || !data || data.length !== roles.length) {
      setRoleConfigs(previous);
      markStep(1, 'idle');
      notifyErr(error ? friendlyError(error, "Couldn't save that for every role. Please try again.") : "Couldn't save that for every role. Please refresh and try again.", 'settings-applications');
      if (data && data.length > 0) void loadRoleConfigs();
      return false;
    }
    markStep(1, 'saved');
    notifySettingsFlagsChanged();
    return true;
  }

  /** The roles the Applications page lists (panelKit.listedRoles). */
  function listedRoleConfigs(extra: readonly string[] = addedRoles): RoleConfig[] {
    const ordered = ROLES.map(r => roleConfigs.find(rc => rc.role === r)).filter((x): x is RoleConfig => !!x);
    return listedRoles(ordered, roleAppCounts, extra, removedRoles) as RoleConfig[];
  }

  // Toggle that writes immediately (no dedicated save button): shows an
  // inline spinner on the control while writing, verifies the write actually
  // matched a row, and only reflects the new mode once DB truth confirms it.
  async function saveSwapMode(mode: string) {
    if (!conference || swapModeSaving) return;
    setSwapModeSaving(true);
    clearErr('settings-delegations');

    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setSwapModeSaving(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-delegations');
      return;
    }

    const { data, error } = await supabase
      .from('conferences')
      .update({ allocation_swap_mode: mode })
      .eq('id', conference.id)
      .select('id');

    if (error || !data || data.length !== 1) {
      setSwapModeSaving(false);
      notifyErr(saveFailMessage(error), 'settings-delegations');
      return;
    }
    await refreshConferenceQuiet();
    setSwapMode(mode);
    setSwapModeSaving(false);
  }

  // ── Organizer actions ───────────────────────────────────────────────────

  // Consent-based, mirrors sendChairInvite: always goes through
  // create_organizer_invite, no direct conference_organizers insert. Works
  // whether or not the invitee already has a Gavelling account, and the RPC
  // itself rejects an email already on the team.
  function openInviteFlow() {
    setInviteEmail('');
    setInviteError('');
    clearOk('settings-team-invite');
    setInviteBundle('admin');
    setInviteCustomPerms({});
    setInvitePublicTitle('');
    setInviteStep(1);
    setInviteOpen(true);
  }

  // The chosen bundle rides along on the invite row, so respond_organizer_invite
  // creates the conference_organizers row with these privileges already set
  // rather than an empty blob somebody has to remember to fill in later.
  async function handleInvite() {
    if (!conference || !session || !inviteEmail.trim()) return;
    setInviting(true);
    setInviteError('');
    clearOk('settings-team-invite');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setInviting(false);
      setInviteError('Your session has expired, please refresh and sign in again.');
      return;
    }
    const res = await sendOrganizerInvite(supabase, {
      conferenceId: conference.id,
      email: inviteEmail.trim(),
      inviterName: profile?.display_name || 'A Gavelling organizer',
      bundle: inviteBundle,
      permissions: bundlePermissions(inviteBundle, inviteCustomPerms),
      publicTitle: invitePublicTitle,
    });
    setInviting(false);
    if (!res.ok) {
      setInviteError(res.error ?? "Couldn't send that invite. Please try again.");
      return;
    }
    const sentTo = res.invitedEmail;
    setInviteOpen(false);
    setInviteEmail('');
    setInvitePublicTitle('');
    notifyOk(res.existing
      ? `An invite for ${sentTo} was already pending, the original link still works. Its privileges now match what you just picked.`
      : `Invite sent to ${sentTo} as ${bundleLabel(inviteBundle).toLowerCase()}. They'll appear on the team once they accept.`, 'settings-team-invite');
    void loadPendingInvites();
  }

  async function handleRevokeInvite(invite: OrganizerInviteRow) {
    if (!session || revokingInviteId) return;
    const { confirmed } = await confirm({
      title: 'Revoke This Invite?',
      body: `Revoke the invite sent to ${invite.email}? The link they were sent will stop working.`,
      confirmLabel: 'Revoke',
      danger: true,
    });
    if (!confirmed) return;

    setRevokingInviteId(invite.id);
    // Optimistic remove with rollback, matches the organizer row pattern.
    const previous = pendingInvites;
    setPendingInvites(prev => prev.filter(i => i.id !== invite.id));
    clearErr('settings-team');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setPendingInvites(previous);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-team');
      setRevokingInviteId(null);
      return;
    }
    const res = await revokeOrganizerInvite(supabase, invite.id);
    if (!res.ok) {
      setPendingInvites(previous);
      notifyErr(res.error ?? "Couldn't revoke that invite. Please try again.", 'settings-team');
    }
    setRevokingInviteId(null);
  }

  // A failed permission write can't roll back to a snapshot — by the time it
  // fails the member may have been toggled again. Re-read the row instead, so
  // the screen ends up showing what the database actually holds.
  const resyncOrganizerPermissions = useCallback(async (orgId: string, message: string) => {
    notifyErr(message, 'settings-team');
    const supabase = await getFreshAuthedClient();
    if (!supabase) return;
    const { data } = await supabase
      .from('conference_organizers')
      .select('permissions')
      .eq('id', orgId)
      .maybeSingle();
    const truth = (data?.permissions ?? {}) as PermissionMap;
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, permissions: truth } : o));
  }, [applyOrganizers]);

  // Writes for one member are chained, never run in parallel: click A then
  // click B and B's UPDATE is issued only after A's has returned, so the last
  // request to reach the database is always the last click on screen.
  const queuePermissionWrite = useCallback((orgId: string, next: PermissionMap) => {
    const previous = permWriteChain.current.get(orgId) ?? Promise.resolve();
    const run = previous.then(async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        await resyncOrganizerPermissions(orgId, 'Your session has expired, please refresh and sign in again.');
        return;
      }
      const { data, error } = await supabase
        .from('conference_organizers')
        .update({ permissions: next })
        .eq('id', orgId)
        .select('id');
      // A silent zero-row update counts as a failure: that is exactly what an
      // RLS refusal looks like from the client.
      if (error || !data || data.length !== 1) {
        await resyncOrganizerPermissions(orgId, saveFailMessage(error));
      }
    });
    permWriteChain.current.set(orgId, run);
  }, [resyncOrganizerPermissions]);

  /** Flip one section permission. Reads the CURRENT value from the ref, never
   *  from the render closure — see the organizersRef comment above. */
  function toggleOrgPermission(orgId: string, key: string) {
    if (!session) return;
    const target = organizersRef.current.find(o => o.id === orgId);
    if (!target) return;
    const current = target.permissions ?? {};
    const next: PermissionMap = { ...current, [key]: !current[key] };
    // Turning the financials section off makes a read-only marker meaningless.
    if (key === 'financials' && !next.financials) delete next[FINANCIALS_READONLY_KEY];
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, permissions: next } : o));
    clearErr('settings-team');
    queuePermissionWrite(orgId, next);
  }

  /** Apply a whole bundle to a member in one write. */
  function setOrgBundle(orgId: string, bundle: BundleId) {
    if (!session) return;
    const target = organizersRef.current.find(o => o.id === orgId);
    if (!target) return;
    // Only an owner (or platform admin) may mint another team manager — the
    // create_organizer_invite RPC applies the same rule server-side.
    const wanted = bundlePermissions(bundle, target.permissions ?? {});
    if (wanted[TEAM_KEY] && !canGrantSuperAdmin) delete wanted[TEAM_KEY];
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, permissions: wanted } : o));
    clearErr('settings-team');
    setBundleMenuFor(null);
    queuePermissionWrite(orgId, wanted);
  }

  /** ADMIN's one honest promise: sees the money, cannot move it. */
  function toggleFinancialsReadOnly(orgId: string) {
    if (!session) return;
    const target = organizersRef.current.find(o => o.id === orgId);
    if (!target) return;
    const current = target.permissions ?? {};
    const next: PermissionMap = { ...current, [FINANCIALS_READONLY_KEY]: !current[FINANCIALS_READONLY_KEY] };
    if (next[FINANCIALS_READONLY_KEY]) next.financials = true;
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, permissions: next } : o));
    clearErr('settings-team');
    queuePermissionWrite(orgId, next);
  }

  function handleRemoveOrganizer(organizerId: string) {
    if (!session) return;
    // Matches can_manage_team() in the database, which is what actually
    // decides whether the DELETE lands.
    if (!canManageTeam) return;
    const idx = organizersRef.current.findIndex(o => o.id === organizerId);
    if (idx === -1) return;
    const removed = organizersRef.current[idx];
    // Optimistic: drop the row instantly; re-insert it at its old position
    // (with an inline error) if the delete fails, including a silent
    // zero-row delete, which is treated as a failure too.
    applyOrganizers(prev => prev.filter(o => o.id !== organizerId));
    clearErr('settings-team');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        applyOrganizers(prev => {
          const arr = [...prev];
          arr.splice(Math.min(idx, arr.length), 0, removed);
          return arr;
        });
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-team');
        return;
      }
      const { data, error } = await supabase.from('conference_organizers').delete().eq('id', organizerId).select('id');
      if (error || !data || data.length !== 1) {
        applyOrganizers(prev => {
          const arr = [...prev];
          arr.splice(Math.min(idx, arr.length), 0, removed);
          return arr;
        });
        notifyErr(saveFailMessage(error), 'settings-team');
      }
    })();
  }

  // ── Public-page curation ────────────────────────────────────────────────
  // Team managers only, enforced by RLS as well as by the UI gate — the policy
  // is can_manage_team(), not just role='owner'. A DB trigger recomputes
  // conferences.display_secretariat on every write, so a confirmed write is
  // followed by a quiet conference re-fetch (no full-screen reload).
  //
  // A failed write cannot roll back to a snapshot taken before it started: by
  // the time it fails the row may have been toggled again. Re-read it instead,
  // exactly like resyncOrganizerPermissions.
  const resyncOrganizerPublic = useCallback(async (orgId: string, message: string) => {
    notifyErr(message, 'settings-team');
    const supabase = await getFreshAuthedClient();
    if (!supabase) return;
    const { data } = await supabase
      .from('conference_organizers')
      .select('public_title, show_on_public')
      .eq('id', orgId)
      .maybeSingle();
    if (!data) return;
    const truth = data as { public_title: string | null; show_on_public: boolean };
    applyOrganizers(prev => prev.map(o => o.id === orgId
      ? { ...o, public_title: truth.public_title, show_on_public: truth.show_on_public }
      : o));
  }, [applyOrganizers]);

  // One serial chain per row: click PUBLIC then HIDDEN and the second UPDATE is
  // issued only after the first has returned, so the last request to reach the
  // database is always the last click on screen.
  const queuePublicWrite = useCallback((orgId: string, updates: { public_title?: string | null; show_on_public?: boolean }) => {
    const previous = publicWriteChain.current.get(orgId) ?? Promise.resolve();
    const run = previous.then(async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        await resyncOrganizerPublic(orgId, 'Your session has expired, please refresh and sign in again.');
        return;
      }
      const { data, error } = await supabase
        .from('conference_organizers')
        .update(updates)
        .eq('id', orgId)
        .select('id');
      // A silent zero-row update is an RLS refusal, not a success.
      if (error || !data || data.length !== 1) {
        await resyncOrganizerPublic(orgId, saveFailMessage(error));
        return;
      }
      void refreshConferenceQuiet();
    });
    publicWriteChain.current.set(orgId, run);
  }, [resyncOrganizerPublic, refreshConferenceQuiet]);

  /** Flip public listing for one member.
   *
   *  THE BUG THIS FIXES: the call site used to be
   *    onClick={() => updateOrganizerPublic(org.id, { show_on_public: !org.show_on_public })}
   *  where `org` came from the render closure. Two clicks inside one React
   *  batch both read the same `org.show_on_public`, both computed the same
   *  `next`, and both wrote it — so the second click undid nothing on screen
   *  and wrote a value identical to the first, leaving screen and database
   *  disagreeing as soon as a re-render landed between them. Same class as the
   *  permission-chip defect: the CURRENT value must come from organizersRef,
   *  never from the closure. */
  function toggleOrganizerPublic(orgId: string) {
    if (!session) return;
    const target = organizersRef.current.find(o => o.id === orgId);
    if (!target) return;
    const next = !target.show_on_public;
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, show_on_public: next } : o));
    clearErr('settings-team');
    queuePublicWrite(orgId, { show_on_public: next });
  }

  /** Set the public-facing role. Same ref-first rule. */
  function setOrganizerTitle(orgId: string, raw: string) {
    if (!session) return;
    const target = organizersRef.current.find(o => o.id === orgId);
    if (!target) return;
    const next = raw.trim() || null;
    if (next === (target.public_title ?? null)) return;
    applyOrganizers(prev => prev.map(o => o.id === orgId ? { ...o, public_title: next } : o));
    clearErr('settings-team');
    queuePublicWrite(orgId, { public_title: next });
  }

  function handleMoveOrganizer(idx: number, dir: -1 | 1) {
    if (!session) return;
    const j = idx + dir;
    if (j < 0 || j >= organizersRef.current.length) return;
    const previous = organizersRef.current;
    const order = [...organizersRef.current];
    [order[idx], order[j]] = [order[j], order[idx]];
    // Optimistic: render the new order (with normalized sort_order values so
    // consecutive moves diff correctly) and persist in the background.
    applyOrganizers(() => order.map((o, i) => ({ ...o, sort_order: i })));
    clearErr('settings-team');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        applyOrganizers(() => previous);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-team');
        return;
      }
      // Persist the displayed index as sort_order for every row that drifted —
      // a plain neighbour swap is a no-op while rows still share the default 0.
      const toWrite = order.filter((o, i) => o.sort_order !== i);
      const results = await Promise.all(
        order
          .map((o, i) => (o.sort_order === i ? null : supabase.from('conference_organizers').update({ sort_order: i }).eq('id', o.id).select('id')))
          .filter((p): p is NonNullable<typeof p> => p !== null)
      );
      const failed = results.find(r => r.error || !r.data || r.data.length !== 1);
      if (failed) {
        applyOrganizers(() => previous);
        notifyErr(saveFailMessage(failed.error), 'settings-team');
        return;
      }
      if (toWrite.length > 0) void refreshConferenceQuiet();
    })();
  }

  // ── Privacy actions ─────────────────────────────────────────────────────

  function handlePublicToggle(next: boolean) {
    if (!conference || publicToggleSaving) return;
    // Dates to be decided no longer block publishing (owner, 12 Oct 2026):
    // Explore lists such a conference under "Dates to Be Decided". Until the
    // owner drops the CHECK conferences_tbd_not_public (scratch-tbd-public.sql)
    // the write is refused and CONSTRAINT_MESSAGES says why.
    setPublicToggleSaving(true);
    clearErr('settings-privacy');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setPublicToggleSaving(false);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-privacy');
        return;
      }
      // Going public needs a banner (src/lib/publishReadiness.ts; logo and committees optional since 4 Dec 2026).
      if (next) {
        const ready = await checkPublishReady(supabase, conference.id, conference);
        if (ready.error || ready.sentence) {
          setPublicToggleSaving(false);
          notifyErr(ready.sentence ?? friendlyError(ready.error, 'Could not check your conference. Try again in a moment.'), 'settings-privacy');
          return;
        }
      }
      const { data, error } = await supabase.from('conferences').update({
        is_public: next,
        status: next ? 'public' : 'private',
      }).eq('id', conference.id).select('id');
      if (error || !data || data.length !== 1) {
        setPublicToggleSaving(false);
        notifyErr(saveFailMessage(error), 'settings-privacy');
        return;
      }
      if (next) {
        // Fire-and-forget: ping search engines (IndexNow) so the newly public
        // conference page gets crawled right away.
        void fetch('/api/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: conference.slug }),
        }).catch(() => {});
      }
      await refreshConferenceQuiet();
      setPublicToggleSaving(false);
    })();
  }

  // ── Lineage actions ─────────────────────────────────────────────────────

  const isOwner = organizers.some(o => o.user_id === user?.id && o.role === 'owner');
  // Who may edit this team. Mirrors can_manage_team() in the database: the
  // owner, anyone holding the SUPER ADMIN bundle, or a Gavelling platform
  // admin — who has no organizer row at all, which is exactly the case the
  // old owners-only UI got wrong. This is a UI gate; RLS is the real one.
  const myOrgRow = organizers.find(o => o.user_id === user?.id);
  const canManageTeam = isOwner || bundleGrantsTeam(myOrgRow?.permissions) || (isPlatformAdmin && !!conference);
  // Only an owner may mint another team manager. is_conference_owner() now
  // returns true for platform admins, so they count here too — otherwise the
  // UI would hide an option the database would happily accept.
  const canGrantSuperAdmin = isOwner || isPlatformAdmin;

  function handleClaimDecision(successorId: string, approve: boolean) {
    if (lineageBusy === successorId) return;
    const previousClaims = incomingClaims;
    setLineageBusy(successorId);
    clearErr('settings-lineage');
    // Optimistic: approvals flip the badge instantly, rejections drop the
    // row instantly. A silent (stale-guarded) loadLineage afterwards picks
    // up whatever canonical shape the RPC left behind.
    setIncomingClaims(prev => approve
      ? prev.map(c => c.id === successorId ? { ...c, predecessor_approved: true } : c)
      : prev.filter(c => c.id !== successorId));
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setIncomingClaims(previousClaims);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-lineage');
        setLineageBusy(null);
        return;
      }
      const { error } = await supabase.rpc('approve_predecessor_link', {
        p_successor_id: successorId,
        p_approve: approve,
      });
      if (error) {
        setIncomingClaims(previousClaims);
        notifyErr(friendlyError(error, "Couldn't save the previous edition. Please try again."), 'settings-lineage');
        setLineageBusy(null);
        return;
      }
      await loadLineage();
      setLineageBusy(null);
    })();
  }

  async function handleWithdrawClaim() {
    if (!conference || withdrawingClaim) return;
    const { confirmed } = await confirm({
      title: 'Withdraw the Previous Edition Claim?',
      body: 'The link (and any approval) will be removed.',
      confirmLabel: 'Withdraw',
      danger: true,
    });
    if (!confirmed) return;
    clearErr('settings-lineage');
    setWithdrawingClaim(true);
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setWithdrawingClaim(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-lineage');
      return;
    }
    // Only clear the id, predecessor_approved is reset by the DB trigger.
    const { data, error } = await supabase
      .from('conferences')
      .update({ predecessor_conference_id: null })
      .eq('id', conference.id)
      .select('id');
    if (error || !data || data.length !== 1) {
      setWithdrawingClaim(false);
      notifyErr(saveFailMessage(error), 'settings-lineage');
      return;
    }
    await refreshConferenceQuiet();
    setPredecessorInfo(null);
    setWithdrawingClaim(false);
  }

  // ── Partner actions ─────────────────────────────────────────────────────

  function handleAddPartner(conf: PartnerConf) {
    if (!conference || !session) return;
    // Optimistic with a temp id (house pattern, see motions in AGENTS.md):
    // the row appears instantly; move/remove are guarded until the real UUID
    // arrives, then the id is swapped in place.
    const tempId = `temp-${Date.now()}`;
    const sortOrder = partners.length;
    setPartners(prev => [...prev, {
      id: tempId,
      sort_order: sortOrder,
      approved: false,
      partner_conference_id: conf.id,
      company_name: null,
      company_logo_url: null,
      company_description: null,
      featured: false,
      company_url: null,
      conf,
    }]);
    setPartnerQuery('');
    setPartnerResults([]);
    clearErr('settings-partners');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setPartners(prev => prev.filter(p => p.id !== tempId));
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
        return;
      }
      const { data, error } = await supabase.from('conference_partners').insert({
        conference_id: conference.id,
        partner_conference_id: conf.id,
        sort_order: sortOrder,
      }).select('id').single();
      if (error || !data) {
        setPartners(prev => prev.filter(p => p.id !== tempId));
        notifyErr(friendlyError(error, "Couldn't add this partner. Please try again."), 'settings-partners');
      } else {
        setPartners(prev => prev.map(p => p.id === tempId ? { ...p, id: (data as { id: string }).id } : p));
      }
    })();
  }

  /** Company logo, uploaded before the partner row exists so the insert can
   *  carry a final URL. The object key goes through safeStorageKey because a
   *  raw filename is not a legal Storage key: macOS screenshots carry a
   *  U+202F narrow no-break space and any non-ASCII name (Ödeme, reçu) is
   *  refused outright — see src/lib/storageKey.ts. */
  async function uploadPartnerLogo(file: File): Promise<string | null> {
    if (!session || !conference) return null;
    if (file.size > 5 * 1024 * 1024) { notifyErr('Logo must be under 5MB.', 'settings-partners'); return null; }
    clearErr('settings-partners');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
      return null;
    }
    const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.logo });
    const path = safeStorageKey(`partner-logos/${conference.id}`, crypto.randomUUID(), `${file.name.replace(/\.[^.]+$/, '') || 'logo'}.${shrunk.ext}`);
    const { error } = await supabase.storage
      .from('conference-assets')
      .upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
    if (error) {
      notifyErr(friendlyError(error, "Couldn't upload the logo. Please try a different image."), 'settings-partners');
      return null;
    }
    return supabase.storage.from('conference-assets').getPublicUrl(path).data.publicUrl;
  }

  async function handleCompanyLogoUpload(file: File) {
    if (companyLogoUploading) return;
    setCompanyLogoUploading(true);
    const url = await uploadPartnerLogo(file);
    if (url) setCompanyLogoUrl(url);
    setCompanyLogoUploading(false);
  }

  /** Public conferences for the edit panel's search (the add flow's query),
   *  without this conference and anything already linked. */
  const searchPartnerConferences = useCallback(async (q: string): Promise<PartnerConf[]> => {
    if (!conference) return [];
    const supabase = await getFreshAuthedClient();
    if (!supabase) return [];
    const safe = q.replace(/[%,()]/g, ' ').trim();
    if (safe.length < 2) return [];
    const { data } = await supabase
      .from('conferences')
      .select('id, slug, full_name, acronym, logo_url, city, country, start_date')
      .eq('is_public', true)
      .neq('id', conference.id)
      .or(`acronym.ilike.%${safe}%,full_name.ilike.%${safe}%`)
      .limit(8);
    const linkedIds = new Set(partners.map(p => p.partner_conference_id).filter(Boolean));
    return ((data as PartnerConf[] | null) ?? []).filter(c => !linkedIds.has(c.id));
  }, [conference, partners]);

  /** Edit a partner (partnerEdit.tsx): the whole shape in ONE update, so
   *  `conference_partners_one_shape` never sees half of each kind; rows
   *  counted; `approved` read back, because guard_partner_approval re-arms it
   *  when the linked conference changes. */
  async function handleEditPartner(link: PartnerLink, patch: PartnerEditPatch): Promise<boolean> {
    if (link.id.startsWith('temp-')) return false;
    clearErr('settings-partners');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
      return false;
    }
    const update = patch.kind === 'conference'
      ? { partner_conference_id: patch.conf.id, company_name: null, company_logo_url: null, company_description: null, company_url: null, featured: false }
      : { partner_conference_id: null, company_name: patch.name, company_logo_url: patch.logoUrl, company_description: patch.description, company_url: patch.url };
    const { data, error } = await supabase
      .from('conference_partners')
      .update(update)
      .eq('id', link.id)
      .select('id, approved');
    if (error || !data || data.length !== 1) {
      notifyErr(error ? friendlyError(error, "Couldn't save this partner. Please try again.") : saveFailMessage(error), 'settings-partners');
      return false;
    }
    const approved = (data[0] as { approved: boolean }).approved;
    setPartners(prev => prev.map(p => (p.id !== link.id ? p : {
      ...p,
      ...update,
      approved,
      featured: patch.kind === 'conference' ? false : p.featured,
      conf: patch.kind === 'conference' ? patch.conf : null,
    })));
    notifyOk('Partner saved', 'settings-partners-ok');
    return true;
  }

  function resetCompanyDraft() {
    setCompanyName('');
    setCompanyDescription('');
    setCompanyLogoUrl(null);
  }

  /** Adds a free-form company partner. Unlike the conference flow this awaits
   *  and verifies the insert rather than painting optimistically: the row is
   *  built from text the organiser just typed, and silently losing it to a
   *  rolled-back optimistic row is worse than a half-second of "Adding…". */
  async function handleAddCompanyPartner() {
    if (!conference || !session || companySaving) return;
    const name = companyName.trim();
    if (!name) { notifyErr('Give the company a name.', 'settings-partners'); return; }
    setCompanySaving(true);
    clearErr('settings-partners');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setCompanySaving(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
      return;
    }
    const sortOrder = partners.length;
    const { data, error } = await supabase.from('conference_partners').insert({
      conference_id: conference.id,
      // Null partner_conference_id is what makes this a company row; the DB
      // check constraint refuses a row that carries both shapes.
      partner_conference_id: null,
      company_name: name,
      company_logo_url: companyLogoUrl,
      company_description: companyDescription.trim() || null,
      sort_order: sortOrder,
    }).select('id, approved').single();
    if (error || !data) {
      setCompanySaving(false);
      notifyErr(friendlyError(error, "Couldn't add this partner. Please try again."), 'settings-partners');
      return;
    }
    const row = data as { id: string; approved: boolean };
    setPartners(prev => [...prev, {
      id: row.id,
      sort_order: sortOrder,
      // The guard trigger approves company rows on insert (nobody to ask);
      // trust what came back rather than assuming.
      approved: row.approved,
      partner_conference_id: null,
      company_name: name,
      company_logo_url: companyLogoUrl,
      company_description: companyDescription.trim() || null,
      featured: false,
      company_url: null,
      conf: null,
    }]);
    resetCompanyDraft();
    setPartnerKind(null);
    setCompanySaving(false);
  }

  function handleMovePartner(idx: number, dir: -1 | 1) {
    if (!session) return;
    const j = idx + dir;
    if (j < 0 || j >= partners.length) return;
    // A just-added row is still waiting for its real UUID, skip reorders
    // until it lands (moments later) so we never write against a temp id.
    if (partners.some(p => p.id.startsWith('temp-'))) return;
    const previous = partners;
    const order = [...partners];
    [order[idx], order[j]] = [order[j], order[idx]];
    setPartners(order.map((p, i) => ({ ...p, sort_order: i })));
    clearErr('settings-partners');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setPartners(previous);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
        return;
      }
      const results = await Promise.all(
        order
          .map((p, i) => (p.sort_order === i ? null : supabase.from('conference_partners').update({ sort_order: i }).eq('id', p.id).select('id')))
          .filter((p): p is NonNullable<typeof p> => p !== null)
      );
      const failed = results.find(r => r.error || !r.data || r.data.length !== 1);
      if (failed) {
        setPartners(previous);
        notifyErr(saveFailMessage(failed.error), 'settings-partners');
      }
    })();
  }

  async function handleRemovePartner(link: PartnerLink) {
    if (!session) return;
    if (link.id.startsWith('temp-')) return; // still being created
    const label = link.partner_conference_id === null
      ? (link.company_name ?? 'this partner')
      : (link.conf ? conferenceAcronymLabel(link.conf) || 'this conference' : 'this conference');
    const { confirmed } = await confirm({
      title: `Remove the Partner Link with ${label}?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!confirmed) return;
    const idx = partners.findIndex(p => p.id === link.id);
    if (idx === -1) return;
    // Optimistic: drop the row instantly; re-insert at its old position if
    // the delete fails, including a silent zero-row delete.
    setPartners(prev => prev.filter(p => p.id !== link.id));
    clearErr('settings-partners');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setPartners(prev => {
          const arr = [...prev];
          arr.splice(Math.min(idx, arr.length), 0, link);
          return arr;
        });
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
        return;
      }
      const { data, error } = await supabase.from('conference_partners').delete().eq('id', link.id).select('id');
      if (error || !data || data.length !== 1) {
        setPartners(prev => {
          const arr = [...prev];
          arr.splice(Math.min(idx, arr.length), 0, link);
          return arr;
        });
        notifyErr(saveFailMessage(error), 'settings-partners');
      }
    })();
  }

  // Company rows only. Peter's guard_partner_approval trigger only inspects
  // approved and partner_conference_id, so featured never trips it.
  function handleToggleFeatured(link: PartnerLink) {
    if (partnerBusy === link.id) return;
    const next = !link.featured;
    const previous = partners;
    setPartners(prev => prev.map(p => (p.id === link.id ? { ...p, featured: next } : p)));
    setPartnerBusy(link.id);
    clearErr('settings-partners');
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setPartners(previous);
        setPartnerBusy(null);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
        return;
      }
      const { data, error } = await supabase
        .from('conference_partners')
        .update({ featured: next })
        .eq('id', link.id)
        .select('id');
      if (error || !data || data.length !== 1) {
        setPartners(previous);
        notifyErr(saveFailMessage(error), 'settings-partners');
      }
      setPartnerBusy(null);
    })();
  }

  function handlePartnerClaimDecision(linkId: string, approve: boolean) {
    if (partnerBusy === linkId) return;
    const previousIncoming = incomingPartnerClaims;
    setPartnerBusy(linkId);
    clearErr('settings-partners');
    // Optimistic: the request row disappears instantly; silent (stale-guarded)
    // refetches afterwards pick up any server-side effects of the RPC.
    setIncomingPartnerClaims(prev => prev.filter(c => c.link_id !== linkId));
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setIncomingPartnerClaims(previousIncoming);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-partners');
        setPartnerBusy(null);
        return;
      }
      const { error } = await supabase.rpc('approve_partner_link', {
        p_link_id: linkId,
        p_approve: approve,
      });
      if (error) {
        setIncomingPartnerClaims(previousIncoming);
        notifyErr(friendlyError(error, "Couldn't save this partner. Please try again."), 'settings-partners');
        setPartnerBusy(null);
        return;
      }
      await Promise.all([loadPartners(), loadIncomingPartnerClaims()]);
      setPartnerBusy(null);
    })();
  }

  // ── Custom questions ────────────────────────────────────────────────────

  const selectedConfig = roleConfigs.find(rc => rc.role === selectedRole);
  const currentBlocks: FormBlock[] = normalizeBlocks(selectedConfig?.custom_questions ?? []);
  const selectedRoleHasApplications = rolesWithApplications.has(selectedRole);

  // Special fees built on this role's questions (prompt 5): question id -> fee names, so the
  // builder warns before a Delete removes the fee. A failed read (or no Financials access) is {}.
  const [feeQuestions, setFeeQuestions] = useState<Record<string, string[]>>({});
  // Deleting a question a special fee uses: the role pop-up's "Delete This Question?" step (prompt 12).
  const [feeDeleteAsk, setFeeDeleteAsk] = useState<FeeDeleteAsk | null>(null);
  const [feeReadTick, setFeeReadTick] = useState(0);
  useEffect(() => {
    if (!conference?.id || !selectedRole) return;
    let cancelled = false;
    void (async () => {
      const map: Record<string, string[]> = {};
      try {
        const c = await getFreshAuthedClient();
        const { data, error } = c ? await c.rpc('special_fees_list', { p_conference_id: conference.id }) : { data: null, error: true };
        type Fee = { name: string; role?: string; roles?: string[]; targets?: { kind: string; question_id?: string }[] };
        const d = (data ?? {}) as { ok?: boolean; fees?: Fee[] };
        if (!error && d.ok === true) {
          for (const f of d.fees ?? []) {
            if (f.role !== selectedRole && !(Array.isArray(f.roles) && f.roles.includes(selectedRole))) continue;
            for (const t of f.targets ?? []) {
              if (t.kind !== 'answer' || !t.question_id) continue;
              const names = (map[t.question_id] ??= []);
              if (!names.includes(f.name)) names.push(f.name);
            }
          }
        }
      } catch { /* {}: no warning; the database still removes the fee */ }
      if (!cancelled) setFeeQuestions(map);
    })();
    return () => { cancelled = true; };
  }, [conference?.id, selectedRole, feeReadTick]);

  const activeRoleConfig = roleConfigs.find(rc => rc.role === activeRole);

  // ── After-submitting message (step 4) ───────────────────────────────────
  // Local, debounced input state — the same reason QuestionBuilder is
  // remounted with key={selectedRole} rather than reading roleConfigs
  // directly on every keystroke: an optimistic save elsewhere in this role's
  // row must not reset what is mid-typing here.
  const [submissionMessageInput, setSubmissionMessageInput] = useState('');
  const [submissionLinkLabelInput, setSubmissionLinkLabelInput] = useState('');
  const [submissionLinkUrlInput, setSubmissionLinkUrlInput] = useState('');
  const [submissionLinkError, setSubmissionLinkError] = useState('');
  const submissionSyncedRoleRef = useRef<string | null>(null);
  const submissionMessageRef = useRef('');
  const submissionLinkLabelRef = useRef('');
  const submissionLinkUrlRef = useRef('');
  const submissionDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The pending debounced save, so a role change (closing the role's pop-up
   *  puts the page back on Delegates) writes it BEFORE the fields are resynced
   *  to the next role. Without this the timer fired after the resync and wrote
   *  the next role's message onto the role that was being edited. */
  const submissionFlushRef = useRef<(() => void) | null>(null);

  // Resync from the saved row only when the active role actually changes —
  // never on every unrelated re-render, which would otherwise fight typing.
  useEffect(() => {
    if (submissionSyncedRoleRef.current === selectedRole) return;
    if (submissionDebounceRef.current) {
      clearTimeout(submissionDebounceRef.current);
      submissionDebounceRef.current = null;
      submissionFlushRef.current?.();
    }
    // Wait for the row: marking the role synced before roleConfigs lands
    // would leave the fields blank for good (and the next keystroke would
    // save over the stored message).
    if (!activeRoleConfig) return;
    submissionSyncedRoleRef.current = selectedRole;
    const message = activeRoleConfig?.submission_message ?? '';
    const label = activeRoleConfig?.submission_link_label ?? '';
    const url = activeRoleConfig?.submission_link_url ?? '';
    setSubmissionMessageInput(message);
    setSubmissionLinkLabelInput(label);
    setSubmissionLinkUrlInput(url);
    submissionMessageRef.current = message;
    submissionLinkLabelRef.current = label;
    submissionLinkUrlRef.current = url;
    setSubmissionLinkError('');
  }, [selectedRole, activeRoleConfig]);

  /** Debounced save for all three fields together, so typing in one never
   *  fires a write per keystroke and a save always carries the current
   *  value of the other two. Clamps the same way the database CHECK
   *  constraints do, so none of them can ever fire at an organizer:
   *  trims; blank becomes null; a blank link field nulls BOTH link fields
   *  (the shape rule is both-or-neither); a blank message nulls both link
   *  fields too, because a button needs words around it. */
  function scheduleSubmissionSave() {
    if (submissionDebounceRef.current) clearTimeout(submissionDebounceRef.current);
    const run = () => {
      submissionDebounceRef.current = null;
      submissionFlushRef.current = null;
      const message = submissionMessageRef.current.trim();
      let label = submissionLinkLabelRef.current.trim();
      let url = submissionLinkUrlRef.current.trim();
      if (!label || !url) { label = ''; url = ''; }
      if (!message) { label = ''; url = ''; }
      if (url && !url.startsWith('https://')) {
        setSubmissionLinkError('The link must start with https://');
        return;
      }
      setSubmissionLinkError('');
      saveRoleConfig(activeRole, {
        submission_message: message || null,
        submission_link_label: label || null,
        submission_link_url: url || null,
      });
    };
    submissionFlushRef.current = run;
    submissionDebounceRef.current = setTimeout(run, 800);
  }

  /** Switching a role ON after its closing date passed does not flip the switch (the hourly
   *  job switch-off-closed-roles would turn it off again): the role's pop-up opens on When,
   *  asking for a new closing date first (13 Oct 2026). Anything else saves as before. */
  function handleRoleToggle(role: string, next: boolean) {
    const cfg = roleConfigs.find(rc => rc.role === role);
    if (next && closedByDate(cfg, Date.now())) {
      setClosedAsk(role);
      if (sheetRole !== role) openRoleSetup(role, 'when');
      return;
    }
    void saveRoleConfig(role, { is_enabled: next });
  }

  function handleCopyApplicationLink(forRole?: string) {
    if (!conference) return;
    const url = `${window.location.origin}/conferences/${conference.slug}/apply?role=${forRole ?? activeRole}`;
    navigator.clipboard.writeText(url).then(
      () => {
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 2000);
      },
      () => notifyErr('Could not copy the link. Your browser blocked clipboard access.', 'settings-applications'),
    );
  }

  function handleCopyConferenceLink() {
    if (!conference) return;
    const url = `${window.location.origin}/conferences/${conference.slug}`;
    navigator.clipboard.writeText(url).then(
      () => {
        setConfLinkCopied(true);
        window.setTimeout(() => setConfLinkCopied(false), 2000);
      },
      () => {},
    );
  }

  // Same verified-write pattern as saveSwapMode: an error OR zero rows
  // updated is a failure, never a silent false success. These three take
  // effect immediately and are not part of the theme draft/publish flow.
  async function saveVisibility(
    column: 'show_committee_counts' | 'show_taken_countries' | 'show_committees',
    value: boolean,
    setter: (v: boolean) => void,
  ) {
    if (!conference) return;
    if (visibilitySavedTimerRef.current) {
      clearTimeout(visibilitySavedTimerRef.current);
      visibilitySavedTimerRef.current = null;
    }
    setVisibilitySavingKey(column);
    setVisibilityStatus('saving');
    clearErr('settings-visibility');

    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setVisibilitySavingKey(null);
      setVisibilityStatus('idle');
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-visibility');
      return;
    }

    const { data, error } = await supabase
      .from('conferences')
      .update({ [column]: value })
      .eq('id', conference.id)
      .select('id');

    if (error || !data || data.length !== 1) {
      setVisibilitySavingKey(null);
      setVisibilityStatus('idle');
      notifyErr(saveFailMessage(error), 'settings-visibility');
      return;
    }

    setter(value);
    setVisibilitySavingKey(null);
    setVisibilityStatus('saved');
    visibilitySavedTimerRef.current = setTimeout(() => {
      setVisibilityStatus('idle');
      visibilitySavedTimerRef.current = null;
    }, 2000);
  }

  /** Patch local state at once so typing stays responsive, then debounce the
   *  write. Do NOT route this through saveRoleConfig: that would delay its
   *  optimistic patch too, and typing would appear to do nothing. */
  function handleBlocksChange(next: FormBlock[]) {
    const role = selectedRole;
    setRoleConfigs(prev => prev.map(rc => (rc.role === role ? { ...rc, custom_questions: next } : rc)));
    clearErr('settings-applications');

    // A required choice question whose options are blank can never be
    // answered, so it makes the whole application unsubmittable. Refuse to
    // write the form while one is on it: local state still shows the edit, but
    // the last good version is what stays in the database. The pending write
    // is deliberately left untouched, so a valid change made a moment ago
    // still lands.
    const broken = unpublishableQuestions(next);
    if (broken.length > 0) {
      const name = broken[0].label.trim();
      setBlocksBlocked(
        broken.length === 1
          ? `${name ? `"${name}"` : 'One question'} needs at least 2 options. Your form is not saved until you add them.`
          : `${broken.length} questions need at least 2 options. Your form is not saved until you add them.`
      );
      markStep(3, 'idle');
      return;
    }
    setBlocksBlocked('');
    blocksPendingRef.current.set(role, next);
    markStep(3, 'saving');
    if (blocksTimerRef.current) clearTimeout(blocksTimerRef.current);
    blocksTimerRef.current = setTimeout(() => {
      blocksTimerRef.current = null;
      persistBlocks(role);
    }, 400);
  }

  /** Writes the pending blocks for one role, appended to the serial chain so
   *  two writes for that role can never be in flight at once. On failure we
   *  reload rather than roll back: local state has moved on by several
   *  keystrokes, so any snapshot we could restore is already stale. */
  function persistBlocks(role: string) {
    const pending = blocksPendingRef.current.get(role);
    if (!pending) return;
    blocksPendingRef.current.delete(role);
    blocksChainRef.current = blocksChainRef.current.then(async () => {
      if (!conference || !session) return;
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        markStep(3, 'idle');
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-applications');
        return;
      }
      const { data, error } = await supabase
        .from('application_role_configs')
        .update({ custom_questions: pending })
        .eq('conference_id', conference.id)
        .eq('role', role)
        .select('id');
      if (error || !data || data.length === 0) {
        markStep(3, 'idle');
        notifyErr('Could not save your questions. Reloading the latest saved version.', 'settings-applications');
        void loadRoleConfigs();
        return;
      }
      markStep(3, 'saved');
      setFeeReadTick(n => n + 1);
    });
  }

  /** Cancel the debounce and write now. Called before anything can read stale
   *  data: switching role, switching tab, leaving the Form step, unmounting. */
  function flushBlocks(role: string = selectedRole) {
    if (blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    persistBlocks(role);
  }

  flushRef.current = flushBlocks;

  // Role or tab changed, or the page is unmounting. The role is captured on
  // the way in so the cleanup flushes the role that was actually being edited.
  useEffect(() => {
    const role = selectedRole;
    return () => { flushRef.current(role); };
  }, [selectedRole, activeTab]);

  // The refusal names a question on the role being edited, so it must not
  // follow the organiser to another role's form.
  useEffect(() => { setBlocksBlocked(''); }, [selectedRole]);

  // Never leave a "Saved" timer running past unmount.
  useEffect(() => {
    const timers = savedTimersRef.current;
    return () => {
      for (const t of Object.values(timers)) if (t) clearTimeout(t);
    };
  }, []);

  // Deep-copies a block with a fresh id, so the copy is fully independent of
  // the source (including its options array, the only nested mutable field).
  function cloneBlockWithNewId(block: FormBlock): FormBlock {
    if (block.kind === 'question') {
      return { ...block, id: crypto.randomUUID(), options: block.options ? [...block.options] : block.options };
    }
    return { ...block, id: crypto.randomUUID() };
  }

  /** Put a copy of another role's questions on a role. The target's own
   *  questions are not destroyed: they are kept ARCHIVED after the copies (the
   *  builder never shows them), so any answer already given still has its
   *  question. Written through the questions' own serial chain
   *  (persistBlocks), so a debounced edit still waiting for this role can
   *  never land after the copy and undo it. */
  function copyQuestionsInto(targetRole: string, sourceRole: string) {
    const source = normalizeBlocks(roleConfigs.find(rc => rc.role === sourceRole)?.custom_questions ?? [])
      .filter(b => !(b.kind === 'question' && b.archived));
    const kept = normalizeBlocks(roleConfigs.find(rc => rc.role === targetRole)?.custom_questions ?? [])
      .filter((b): b is Extract<FormBlock, { kind: 'question' }> => b.kind === 'question')
      .map(b => ({ ...b, archived: true }));
    const next: FormBlock[] = [...source.map(cloneBlockWithNewId), ...kept];
    if (targetRole === selectedRole && blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    setBlocksBlocked('');
    setRoleConfigs(prev => prev.map(rc => (rc.role === targetRole ? { ...rc, custom_questions: next } : rc)));
    blocksPendingRef.current.set(targetRole, next);
    markStep(3, 'saving');
    persistBlocks(targetRole);
    setFormVersion(v => v + 1);
  }

  /** "Copy from another role" on the role pop-up: always INTO the role being
   *  edited, only from a role that has that thing set up (copySources), and
   *  only after the organiser confirms what will be replaced. */
  async function handleCopyFrom(what: 'price' | 'questions' | 'window', sourceRole: string) {
    const target = sheetRole;
    if (!target || target === sourceRole) return;
    const targetCfg = roleConfigs.find(rc => rc.role === target);
    const sourceCfg = roleConfigs.find(rc => rc.role === sourceRole);
    if (!targetCfg || !sourceCfg) return;
    const noun = what === 'price' ? 'prices' : what === 'questions' ? 'questions' : 'dates';
    const body = what === 'price'
      ? `${rolePlural(target)} get the same price${(sourceCfg.fee_phases ?? []).length > 0 ? ', prices by date' : ''} and currency. Their dates follow the copied prices.`
      : what === 'questions'
        ? `Your ${rolePlural(target).toLowerCase()} form gets a copy of every question. Answers already given to this role's questions are kept.`
        : `${rolePlural(target)} open and close at the same times.`;
    const { confirmed } = await confirm({
      title: `Replace This Role's ${noun.charAt(0).toUpperCase()}${noun.slice(1)} with ${rolePossessive(sourceRole)} ${noun.charAt(0).toUpperCase()}${noun.slice(1)}?`,
      body,
      confirmLabel: 'Replace',
    });
    if (!confirmed) return;
    if (what === 'price') {
      await copyPhasesToRoles([target], sourceRole);
    } else if (what === 'questions') {
      copyQuestionsInto(target, sourceRole);
      notifyOk(`Copied ${rolePossessive(sourceRole)} questions`, 'settings-copy');
    } else {
      saveTimeline(target, {
        applications_open_at: sourceCfg.applications_open_at,
        applications_close_at: sourceCfg.applications_close_at,
      }, 'window');
      setConfigVersion(v => v + 1);
    }
  }

  /** The roles "Copy from another role" offers on the role being edited: only
   *  roles that actually have that thing set up. */
  function copySourcesFor(target: string): { price: CopySource[]; questions: CopySource[]; window: CopySource[] } {
    const others = ROLES.map(r => roleConfigs.find(rc => rc.role === r)).filter((x): x is RoleConfig => !!x && x.role !== target);
    const currency = conference?.fee_currency ?? '';
    const price = !roleHasPrice(target) ? [] : others
      .filter(o => roleHasPrice(o.role) && (!roleIsFree(o) || (o.fee_phases ?? []).length > 0))
      .map(o => {
        const n = (o.fee_phases ?? []).length;
        return { role: o.role, detail: `${rolePriceText(o as RoleSetupConfig, currency, nowMs)}${n > 0 ? ` · ${n} ${n === 1 ? 'price' : 'prices'} by date` : ''}` };
      });
    const questions = others
      .map(o => ({ o, n: normalizeBlocks(o.custom_questions ?? []).filter(b => b.kind === 'question' && !b.archived).length }))
      .filter(x => x.n > 0)
      .map(({ o, n }) => ({ role: o.role, detail: `${n} ${n === 1 ? 'question' : 'questions'}` }));
    const windowSources = others
      .filter(o => o.applications_open_at || o.applications_close_at)
      .map(o => ({
        role: o.role,
        detail: [o.applications_open_at ? `Opens ${shortDate(o.applications_open_at, nowMs)}` : 'Opens when switched on', o.applications_close_at ? `closes ${shortDate(o.applications_close_at, nowMs)}` : 'no closing date'].join(', '),
      }));
    return { price, questions, window: windowSources };
  }

  // ── Add a role (control panel) ──────────────────────────────────────────
  const addedRolesKey = conference ? `gavelling-settings-added-roles:${conference.id}` : null;
  useEffect(() => {
    if (!addedRolesKey) return;
    let stored: string[] = [];
    try {
      const raw = window.localStorage.getItem(addedRolesKey);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) stored = parsed.filter((r): r is string => typeof r === 'string' && (ROLES as readonly string[]).includes(r));
    } catch { /* storage blocked: the rule in roleIsSetUp still lists every set-up role */ }
    setAddedRoles(stored);
  }, [addedRolesKey]);

  const removedRolesKey = conference ? `gavelling-settings-removed-roles:${conference.id}` : null;
  useEffect(() => {
    if (!removedRolesKey) return;
    let stored: string[] = [];
    try {
      const raw = window.localStorage.getItem(removedRolesKey);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) stored = parsed.filter((r): r is string => typeof r === 'string' && (ROLES as readonly string[]).includes(r));
    } catch { /* storage blocked: a removed role with no applications is still unlisted by its reset row */ }
    setRemovedRoles(stored);
  }, [removedRolesKey]);

  function storeRoleList(key: string | null, next: string[]) {
    try { if (key) window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* per-browser convenience only */ }
    notifySettingsFlagsChanged();
  }

  /**
   * "Remove this role" (12 Oct 2026). There is no "listed" column on
   * application_role_configs (and no schema change from a Claude Code run),
   * and the row itself must stay (handle_new_conference made it; other code
   * reads it). So removing a role is:
   *   1. switch it off (is_enabled = false), row-counted; nothing else happens
   *      if this does not land;
   *   2. when nobody has applied for it: reset it through saveRoleConfig to a
   *      fresh row's values (no window, no cap, no price, rules at their
   *      defaults, no after-applying message, its questions ARCHIVED rather
   *      than deleted), so panelKit.roleIsSetUp stops listing it for every
   *      organiser. A role people applied for keeps its set-up (their
   *      invoices and answers point at it);
   *   3. remember it per browser (removedRoles), which unlists it here even
   *      when it is a default role or has applications, while it stays off.
   * Applications are never touched. Add a role lists it again.
   */
  async function removeRole(role: string) {
    const cfg = roleConfigs.find(rc => rc.role === role);
    if (!cfg) return;
    const applied = roleAppCounts?.[role] ?? 0;
    const plural = rolePlural(role);
    const { confirmed } = await confirm({
      title: `Remove ${plural}?`,
      body: applied > 0
        ? `${applied} ${applied === 1 ? 'person' : 'people'} applied as ${plural.toLowerCase()}. They keep their applications. Nobody new can apply, and the role leaves Who Can Apply. You can add it again from Add a role.`
        : `Nobody can apply as ${plural.toLowerCase()} any more, and its dates, price and questions are cleared. You can add it again from Add a role.`,
      confirmLabel: 'Remove role',
      danger: true,
    });
    if (!confirmed) return;
    // A question edit still waiting on its debounce must not land after this.
    if (role === selectedRole && blocksTimerRef.current) {
      clearTimeout(blocksTimerRef.current);
      blocksTimerRef.current = null;
    }
    blocksPendingRef.current.delete(role);
    await blocksChainRef.current;
    if (cfg.is_enabled && !(await saveRoleConfig(role, { is_enabled: false }))) return;
    if (applied === 0) {
      const reset: Partial<RoleConfig> = {
        applications_open_at: null,
        applications_close_at: null,
        max_accepted: null,
        auto_accept: false,
        payment_timing: 'anytime',
        preference_mode: 'none',
        collect_mun_experience: false,
        remove_taken_allocations: true,
        submission_message: null,
        submission_link_label: null,
        submission_link_url: null,
        custom_questions: normalizeBlocks(cfg.custom_questions ?? [])
          .filter((b): b is Extract<FormBlock, { kind: 'question' }> => b.kind === 'question')
          .map(b => ({ ...b, archived: true })),
      };
      // Prices only when there is one: an organiser who may not change fees
      // can still remove a free role (guard_role_config_fee_columns).
      if ((Number(cfg.fee_amount) || 0) !== 0) reset.fee_amount = 0;
      if ((cfg.fee_phases ?? []).length > 0) reset.fee_phases = [];
      await saveRoleConfig(role, reset);
      setConfigVersion(v => v + 1);
    }
    setRemovedRoles(prev => {
      const next = prev.includes(role) ? prev : [...prev, role];
      storeRoleList(removedRolesKey, next);
      return next;
    });
    setAddedRoles(prev => {
      if (!prev.includes(role)) return prev;
      const next = prev.filter(r => r !== role);
      storeRoleList(addedRolesKey, next);
      return next;
    });
    if (sheetRole === role) closeRoleSheet();
    notifyOk(`${plural} removed`, 'settings-copy');
  }

  /** "Add a role": list it, copy another role's questions and prices when
   *  asked (the same two writes as "Copy from another role"), then open its
   *  pop-up. Nothing is written for "Start
   *  from scratch": every role already has its row (handle_new_conference). */
  async function handleAddRole(role: string, copyFrom: string | null) {
    // The rules for every role the others already share (who gets in,
    // paying, what they rank) come with the new role, so it does not start
    // out "different per role" by accident.
    const peers = listedRoleConfigs().filter(rc => rc.role !== role);
    const target = roleConfigs.find(rc => rc.role === role);
    const inherit: Partial<RoleConfig> = {};
    if (target) {
      for (const f of GENERAL_FIELDS) {
        if (!inGeneralScope(f, role)) continue;
        const a = generalAnswer(peers, f);
        if (a.mixed || a.value === null) continue;
        const current = f === 'preference_mode' ? (target.preference_mode || 'none') : f === 'payment_timing' ? target.payment_timing : target[f] === true;
        if (current !== a.value) (inherit as Record<string, unknown>)[f] = a.value;
      }
    }
    setAddedRoles(prev => {
      const next = prev.includes(role) ? prev : [...prev, role];
      storeRoleList(addedRolesKey, next);
      return next;
    });
    setRemovedRoles(prev => {
      if (!prev.includes(role)) return prev;
      const next = prev.filter(r => r !== role);
      storeRoleList(removedRolesKey, next);
      return next;
    });
    if (Object.keys(inherit).length > 0) await saveRoleConfig(role, inherit);
    if (copyFrom) {
      const source = roleConfigs.find(rc => rc.role === copyFrom);
      if (source) {
        if (normalizeBlocks(source.custom_questions ?? []).some(b => !(b.kind === 'question' && b.archived))) copyQuestionsInto(role, copyFrom);
        const priced = role !== 'secretariat' && role !== 'staff' && copyFrom !== 'secretariat' && copyFrom !== 'staff';
        const charges = (Number(source.fee_amount) || 0) > 0 || (source.fee_phases ?? []).some(p => (Number(p.amount) || 0) > 0);
        if (priced && charges) await copyPhasesToRoles([role], copyFrom);
      }
    }
    openRoleSetup(role);
  }

  async function handleBannerUpload(file: File) {
    if (!session || !conference || bannerUploading) return;
    if (file.size > 5 * 1024 * 1024) { alert('Banner must be under 5MB.'); return; }
    setBannerUploading(true);
    clearErr('settings-banner');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setBannerUploading(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-banner');
      return;
    }
    const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.banner });
    const path = 'banners/' + conference.id + '-' + Date.now() + '.' + shrunk.ext;
    const { error } = await supabase.storage.from('conference-assets').upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
    if (error) {
      setBannerUploading(false);
      notifyErr(friendlyError(error, "Couldn't upload the banner. Please try a different image."), 'settings-banner');
      return;
    }
    const { data: urlData } = supabase.storage.from('conference-assets').getPublicUrl(path);
    // The banner preview only updates once the row write is verified, no
    // premature preview before the DB confirms the change stuck.
    const { data, error: writeError } = await supabase
      .from('conferences')
      .update({ banner_url: urlData.publicUrl })
      .eq('id', conference.id)
      .select('id');
    if (writeError || !data || data.length !== 1) {
      setBannerUploading(false);
      notifyErr(saveFailMessage(writeError), 'settings-banner');
      return;
    }
    await refreshConferenceQuiet();
    setBannerUploading(false);
  }

  // Preset banner selection, same authed-client update path as the upload,
  // just pointing banner_url at a bundled /banners/preset-N.jpg instead.
  function handleBannerPreset(path: string) {
    if (!session || !conference || bannerUploading) return;
    if (conference.banner_url === path) return;
    clearErr('settings-banner');
    setBannerUploading(true);
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) {
        setBannerUploading(false);
        notifyErr('Your session has expired, please refresh and sign in again.', 'settings-banner');
        return;
      }
      const { data, error } = await supabase.from('conferences').update({ banner_url: path }).eq('id', conference.id).select('id');
      if (error || !data || data.length !== 1) {
        setBannerUploading(false);
        notifyErr(saveFailMessage(error), 'settings-banner');
        return;
      }
      await refreshConferenceQuiet();
      setBannerUploading(false);
    })();
  }

  async function handleLogoUpload(file: File) {
    if (!session || !conference || logoUploading) return;
    if (file.size > 5 * 1024 * 1024) { alert('Logo must be under 5MB.'); return; }
    setLogoUploading(true);
    clearErr('settings-logo');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setLogoUploading(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-logo');
      return;
    }
    const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.logo });
    const path = 'logos/' + conference.id + '-' + Date.now() + '.' + shrunk.ext;
    const { error } = await supabase.storage.from('conference-assets').upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
    if (error) {
      setLogoUploading(false);
      notifyErr(friendlyError(error, "Couldn't upload the logo. Please try a different image."), 'settings-logo');
      return;
    }
    await uploadSmallLogoCopy(supabase, file, path, shrunk.contentType);
    const { data: urlData } = supabase.storage.from('conference-assets').getPublicUrl(path);
    // The logo preview only updates once the row write is verified.
    const { data, error: writeError } = await supabase
      .from('conferences')
      .update({ logo_url: urlData.publicUrl })
      .eq('id', conference.id)
      .select('id');
    if (writeError || !data || data.length !== 1) {
      setLogoUploading(false);
      notifyErr(saveFailMessage(writeError), 'settings-logo');
      return;
    }
    await refreshConferenceQuiet();
    setLogoUploading(false);
  }

  async function handleSaveMinAge() {
    if (!conference || minAgeSaving) return;
    setMinAgeError('');
    // Either bound may be left empty, meaning "no limit at that end", but a
    // value that is present has to be plausible AND has to leave a range that
    // somebody could actually fall inside.
    const parseBound = (raw: string, which: string): number | null | 'bad' => {
      const trimmed = raw.trim();
      if (trimmed === '') return null;
      const parsed = parseInt(trimmed, 10);
      if (isNaN(parsed) || parsed < 10 || parsed > 99) {
        setMinAgeError(`${which} age must be between 10 and 99, or left empty for no limit.`);
        return 'bad';
      }
      return parsed;
    };
    const value = parseBound(minAge, 'Minimum');
    if (value === 'bad') return;
    const maxValue = parseBound(maxAge, 'Maximum');
    if (maxValue === 'bad') return;
    if (value !== null && maxValue !== null && value > maxValue) {
      setMinAgeError('The minimum age cannot be above the maximum age, so nobody would be eligible.');
      return;
    }
    setMinAgeSaving(true);
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setMinAgeSaving(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-age');
      return;
    }
    const { data, error } = await supabase.from('conferences').update({ min_age: value, max_age: maxValue }).eq('id', conference.id).select('id');
    if (error || !data || data.length !== 1) {
      // Failure: the input keeps the user's typed value untouched, the
      // button returns to its normal label, and an inline error explains it.
      setMinAgeSaving(false);
      notifyErr(saveFailMessage(error), 'settings-age');
      return;
    }
    // Success is only declared once the DB write is verified AND the UI has
    // re-synced to DB truth, never before.
    await refreshConferenceQuiet();
    minAgeBaseline.current = minAgeSnap();
    setMinAgeSaving(false);
    setMinAgeSaved(true);
    setTimeout(() => setMinAgeSaved(false), 2500);
  }

  async function handleSaveVisual() {
    if (!conference || visualSaving) return;
    const trimmedEmail = contactEmail.trim();
    if (trimmedEmail && !CONTACT_EMAIL_PATTERN.test(trimmedEmail)) {
      setContactEmailError('Enter a single email address, e.g. contact@yourmun.org.');
      return;
    }
    // contact_email is NOT NULL: an empty field is never sent (26 Nov 2026). The
    // links still save; the email keeps the one already saved and the field
    // keeps saying it is missing until a valid one is typed.
    const emailMissing = !trimmedEmail;
    const links = { instagramUrl, facebookUrl, tiktokUrl, whatsappUrl, websiteUrl };
    // The snapshot keeps the field's own text (as visualSnap does), so a trailing space never re-arms the autosave.
    const writtenSnap = snap({ contactEmail: emailMissing ? savedContactEmail.current : contactEmail, ...links });
    if (emailMissing) {
      setContactEmailError('Add an email so applicants can reach you');
      // Nothing but the empty email changed: nothing to write (and no autosave loop).
      if (writtenSnap === visualBaseline.current) return;
    } else {
      setContactEmailError('');
    }
    setVisualSaving(true);
    // Normalize bare handles/domains ("@mymun", "instagram.com/mymun", "mymun")
    // into valid absolute URLs so the public page's links always work.
    const updates = {
      ...(emailMissing ? {} : { contact_email: trimmedEmail }),
      instagram_url: normalizeSocialUrl(instagramUrl, 'instagram'),
      facebook_url: normalizeSocialUrl(facebookUrl, 'facebook'),
      tiktok_url: normalizeSocialUrl(tiktokUrl, 'tiktok'),
      whatsapp_url: normalizeSocialUrl(whatsappUrl, 'whatsapp'),
      website_url: normalizeSocialUrl(websiteUrl),
    };
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setVisualSaving(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-contact');
      return;
    }
    const { data, error } = await supabase.from('conferences').update(updates).eq('id', conference.id).select('id');
    if (error || !data || data.length !== 1) {
      // Failure: inputs keep the user's edits untouched for a retry.
      setVisualSaving(false);
      notifyErr(saveFailMessage(error), 'settings-contact');
      return;
    }
    await refreshConferenceQuiet();
    // The baseline is what was written, never the empty email left out.
    if (!emailMissing) savedContactEmail.current = contactEmail;
    visualBaseline.current = writtenSnap;
    setVisualSaving(false);
    setVisualSaved(true);
    setTimeout(() => setVisualSaved(false), 2500);
  }

  async function handleSaveDetails() {
    if (!conference || detailsSaving) return;
    const trimmedAcr = acronym.trim();
    const acrProblem = acronymProblem(trimmedAcr);
    if (acrProblem) {
      setAcronymError(acrProblem);
      return;
    }
    setAcronymError('');
    setDetailsSaving(true);
    const parsedDelegates = parseInt(expectedDelegates, 10);
    const expected = Number.isFinite(parsedDelegates) ? parsedDelegates : conference.expected_delegates;
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setDetailsSaving(false);
      notifyErr('Your session has expired, please refresh and sign in again.', 'settings-details');
      return;
    }
    const { data, error } = await supabase.from('conferences').update({
      full_name: fullName,
      acronym: trimmedAcr,
      description: description || null,
      student_level: studentLevel || null,
      start_date: datesTbd ? null : (startDate || null),
      end_date: datesTbd ? null : (endDate || null),
      dates_tbd: datesTbd,
      country: country || null,
      city: city || null,
      format: format || null,
      expected_delegates: expected,
    }).eq('id', conference.id).select('id, slug');
    if (error || !data || data.length !== 1) {
      // Failure: inputs keep the user's edits untouched for a retry.
      setDetailsSaving(false);
      notifyErr(saveFailMessage(error), 'settings-details');
      return;
    }

    // A rename re-mints the slug IN THE DATABASE, so the row that came back
    // may live at a different URL than the one in the address bar. Follow it:
    // `refreshConferenceQuiet` and every other read on this page resolve the
    // conference by the slug in the route, and would silently stop finding it
    // (`if (!confData) return;`). The old URL still works — it 308s to the new
    // one — but leaving the organiser sitting on it means a redirect on every
    // click from here on.
    const previousSlug = conference.slug;
    const newSlug = (data[0] as { slug?: string | null }).slug ?? previousSlug;
    if (newSlug !== previousSlug) {
      detailsBaseline.current = detailsSnap();
      setDetailsSaving(false);
      setDetailsSaved(true);
      setTimeout(() => setDetailsSaved(false), 2500);
      // Say what happened: the address bar is about to change under them.
      notify({
        key: 'conference-slug-moved',
        kind: 'info',
        level: 'ok',
        title: 'Your Conference Link Changed',
        body: `It is now gavelling.com/conferences/${newSlug}. The old link still works and sends people here.`,
        ttlMs: 12_000,
      });
      // Tell IndexNow the page moved, naming both ends so the old URL is
      // recrawled and the 308 is seen. Best effort, exactly like publish.
      if (conference.is_public) {
        void fetch('/api/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: newSlug, previous: previousSlug }),
        }).catch(() => {});
      }
      router.replace(`/manage/${newSlug}/settings${window.location.search}`);
      return;
    }

    await refreshConferenceQuiet();
    detailsBaseline.current = detailsSnap();
    setDetailsSaving(false);
    setDetailsSaved(true);
    setTimeout(() => setDetailsSaved(false), 2500);
  }

  // Debounced autosave for the three manual-input sections above: bail while
  // unhydrated (baseline still null) or a save is already in flight, bail if
  // nothing actually changed since the baseline, else save after 800ms of
  // quiet. The cleanup clears any pending timer, which is what cancels the
  // transient empty-form save on first mount/every re-render before it fires.
  useEffect(() => {
    if (!conference || minAgeBaseline.current === null || minAgeSaving) return;
    if (minAgeSnap() === minAgeBaseline.current) return;
    const t = setTimeout(() => { void handleSaveMinAge(); }, 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minAge, maxAge, minAgeSaving, conference]);

  useEffect(() => {
    if (!conference || visualBaseline.current === null || visualSaving) return;
    if (visualSnap() === visualBaseline.current) return;
    const t = setTimeout(() => { void handleSaveVisual(); }, 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactEmail, instagramUrl, facebookUrl, tiktokUrl, whatsappUrl, websiteUrl, visualSaving, conference]);

  useEffect(() => {
    if (!conference || detailsBaseline.current === null || detailsSaving) return;
    if (detailsSnap() === detailsBaseline.current) return;
    // A rename in progress: hold the whole section until the field is left,
    // so the URL is re-minted once, from the finished name. See identityDirty.
    if (identityFocused.current && identityDirty()) return;
    const t = setTimeout(() => { void handleSaveDetails(); }, 800);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullName, acronym, description, studentLevel, startDate, endDate, datesTbd, country, city, format, expectedDelegates, detailsSaving, conference, identityBlurs]);

  if (!conference) return null;

  // Alias kept for the render code below, which reads every conference field
  // through `view`. It's a direct pass-through now: no optimistic overlay —
  // `conference` only changes once refreshConferenceQuiet() confirms a write.
  const view: Conference = conference;




  // ── Applications → General ──────────────────────────────────────────────
  // The decisions that are the same for everybody, gathered in one place. Two
  // kinds live here:
  //
  //   • Conference-level columns (preferences, swaps, age range) — one row,
  //     one write, exactly as they behaved when they were stranded on the
  //     Conference tab.
  //   • Per-role columns that organisers almost always want identical across
  //     roles (acceptance, payment timing, resubmission). These stay per-role
  //     in the database — the roles page can still diverge them — but this page
  //     reads them as one answer and writes to every role at once. When the
  //     roles disagree, it says so instead of picking a winner.

  // ── The redesigned shell (Oct 2026) ─────────────────────────────────────
  // Settings opens on the organiser's questions (SettingsHome); a question
  // opens its section, which is the old tab's content, unchanged. Everything
  // the cards say is derived from state this page already loads.
  const settingsSnap: SettingsSnapshot = {
    conference: view,
    roles: roleConfigs,
    organizerCount: organizers.length,
    pendingInviteCount: pendingInvites.length,
    now: nowMs,
  };
  // The live preview sits beside "What is your conference?" on wide screens,
  // so an edit to the page shows on the card the moment it saves.
  const sidePreview = activeTab === 'conference';

  // Settings opens on the control panel (controlPanel.tsx, Oct 2026): the
  // three status tiles, who can apply, and everything else.
  // The pop-up for one role (roleSetup.tsx). Every field, validation,
  // autosave and write below is this page's own, passed in unchanged.
  const sheetConfig = sheetRole ? roleConfigs.find(rc => rc.role === sheetRole) : undefined;
  const sheetSaveStates = Object.values(stepSaveState);
  const sheetCopy = sheetRole ? copySourcesFor(sheetRole) : null;
  const roleSheet = sheetRole && sheetCopy ? (
    <RoleSheet
      feeDeleteAsk={feeDeleteAsk}
      key={sheetRole}
      conference={view}
      role={sheetRole}
      config={sheetConfig}
      now={nowMs}
      appliedCount={roleAppCounts ? (roleAppCounts[sheetRole] ?? 0) : null}
      configVersion={configVersion}
      saveState={sheetSaveStates.includes('saving') ? 'saving' : sheetSaveStates.includes('saved') ? 'saved' : 'idle'}
      timelineCtx={timelineCtx}
      timelineMsg={timelineMsg?.role === sheetRole ? timelineMsg : null}
      // ?focus=prices (prompt 12, from Special Fees' "Set up the fee"): the Prices section.
      initialStep={searchParams.get('step') ?? (focusParam === 'prices' ? 'price' : null)}
      onClose={closeRoleSheet}
      onSave={(updates) => {
        if ((updates as Partial<RoleConfig>).is_enabled === true && Object.keys(updates).length === 1) { handleRoleToggle(sheetRole, true); return; }
        void saveRoleConfig(sheetRole, updates as Partial<RoleConfig>);
      }}
      closedNotice={closedAsk === sheetRole && sheetConfig && closedByDate(sheetConfig, nowMs)
        ? `This role closed on ${shortDate(sheetConfig.applications_close_at, nowMs)}. Move the closing date, then switch it on`
        : null}
      onSaveTimeline={(change, where) => { saveTimeline(sheetRole, change, where); }}
      onUpdatePhase={(phases, idx, patch) => updateFeePhase(sheetRole, phases, idx, patch)}
      copySources={{ price: sheetCopy.price, window: sheetCopy.window, questions: sheetCopy.questions }}
      onCopyFrom={(what, from) => { void handleCopyFrom(what, from); }}
      onRemove={() => { void removeRole(sheetRole); }}
      formSlot={
        <>
          {blocksBlocked && (
            <p
              role="alert"
              className="text-sm mb-3 rounded-lg px-3 py-2"
              style={{ color: '#8B2020', backgroundColor: 'rgba(139,32,32,0.06)', border: '1px solid rgba(139,32,32,0.2)', fontFamily: "var(--font-brand), sans-serif" }}
            >
              {blocksBlocked}
            </p>
          )}
          <QuestionBuilder key={`${selectedRole}-${formVersion}`} alwaysOpen value={currentBlocks} onChange={handleBlocksChange} hasApplications={selectedRoleHasApplications} conferenceId={conference?.id} feeQuestions={feeQuestions} onFeeDeleteAsk={setFeeDeleteAsk} />
        </>
      }
      afterSlot={
        <>
          <div className="mb-4">
            <label htmlFor="role-after-message" className="mb-1.5 flex items-center gap-1.5" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.body, fontWeight: 600 }}>
              Message
            </label>
            <textarea
              id="role-after-message"
              rows={4}
              maxLength={280}
              value={submissionMessageInput}
              placeholder="Join our WhatsApp group so you do not miss any announcements."
              onChange={(e) => {
                submissionMessageRef.current = e.target.value;
                setSubmissionMessageInput(e.target.value);
                scheduleSubmissionSave();
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = '#1B3828'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = '#DDD4C0'; }}
              style={{ ...inputStyle, fontSize: TYPE_PX.body, resize: 'vertical', lineHeight: '1.6' }}
            />
            <p
              className="mt-1"
              style={{ textAlign: 'right', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint, fontWeight: 600, color: '#6E6152', fontVariantNumeric: 'tabular-nums' }}
            >
              {submissionMessageInput.length} / 280
            </p>
          </div>
          <div className="flex gap-3 mb-2 flex-wrap">
            <div className="flex-1" style={{ minWidth: 'min(100%, 200px)' }}>
              <label htmlFor="role-after-label" className="mb-1.5 flex items-center gap-1.5" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.body, fontWeight: 600 }}>
                Button words (optional)
              </label>
              <input
                id="role-after-label"
                type="text"
                maxLength={40}
                value={submissionLinkLabelInput}
                placeholder="Join the group"
                onChange={(e) => {
                  submissionLinkLabelRef.current = e.target.value;
                  setSubmissionLinkLabelInput(e.target.value);
                  scheduleSubmissionSave();
                }}
                onFocus={fgInput}
                onBlur={bgInput}
                style={{ ...inputStyle, fontSize: TYPE_PX.body }}
              />
            </div>
            <div className="flex-1" style={{ minWidth: 'min(100%, 200px)' }}>
              <label htmlFor="role-after-url" className="mb-1.5 flex items-center gap-1.5" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.body, fontWeight: 600 }}>
                Button link (optional)
              </label>
              <input
                id="role-after-url"
                type="text"
                value={submissionLinkUrlInput}
                placeholder="https://chat.whatsapp.com/..."
                onChange={(e) => {
                  submissionLinkUrlRef.current = e.target.value;
                  setSubmissionLinkUrlInput(e.target.value);
                  scheduleSubmissionSave();
                }}
                onFocus={fgInput}
                onBlur={bgInput}
                style={{ ...inputStyle, fontSize: TYPE_PX.body }}
              />
            </div>
          </div>
          <p style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint }}>
            Fill in both to show a button, or leave both empty for a message with no button. The link must start with https://
          </p>
          {submissionLinkError && (
            <p role="alert" className="mt-1.5" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint }}>
              {submissionLinkError}
            </p>
          )}
        </>
      }
    />
  ) : null;

  // ── Visibility: a card on General since 12 Oct 2026 (it was its own tab).
  // Every write is unchanged: handlePublicToggle and saveVisibility.
  // Dates to be decided do not block publishing (owner, 12 Oct 2026).
  const visNoDates = view.dates_tbd || !view.start_date;
  // Publishing never waits for dates or payments (owners, 12 Oct 2026).
  const visBlockPublic = false;
  const visibilityCard = (
    <Group
      id="visibility-card"
      pulse={visibilityPulse}
      title="Visibility"
      emoji={view.is_public ? 'Globe showing europe-africa' : 'Locked'}
      icon={view.is_public ? Globe : Lock}
      tint={view.is_public ? TINT_GREEN_BG : TINT_GOLD_BG}
      aside={
        <span className="inline-flex items-center gap-3">
          {visibilityStatus !== 'idle' && <AutoSaveStatus saving={visibilityStatus === 'saving'} saved={visibilityStatus === 'saved'} />}
          <span style={{ ...TYPE.card, color: view.is_public ? '#1B3828' : '#8A6614' }}>{view.is_public ? 'Public' : 'Private'}</span>
        </span>
      }
    >
      <SwitchGrid>
        {/* Only the private->public direction is gated (mirrors the DB
            trigger), an organizer must always be able to unpublish. */}
        <SwitchRow
          label="Public on Explore"
          need={visBlockPublic}
          checked={view.is_public}
          busy={publicToggleSaving}
          disabled={visBlockPublic}
          onChange={handlePublicToggle}
          desc={view.is_public
            ? (visNoDates ? 'Anyone can find your page on Gavelling. Explore lists it under Dates to be decided.' : 'Anyone can find your page on Gavelling.')
              : 'Private. Only people with the link can open it.'}
        />
        <Row label="Your page link" desc={`gavelling.com/conferences/${view.slug}`} align="end">
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button type="button" onClick={handleCopyConferenceLink} className="gv-st-btn gv-st-outline">
              {confLinkCopied ? <Check size={15} strokeWidth={3} aria-hidden /> : <Copy size={15} strokeWidth={2.4} aria-hidden />}
              {confLinkCopied ? 'Copied' : 'Copy link'}
            </button>
            <a href={`/conferences/${view.slug}?preview=1`} target="_blank" rel="noopener noreferrer" className="gv-st-btn gv-st-forest">
              <Eye size={15} strokeWidth={2.4} aria-hidden />
              Open
            </a>
          </div>
        </Row>
      </SwitchGrid>
      <p className="mt-2" style={{ ...TYPE.label, fontWeight: 800 }}>What your page shows</p>
      <SwitchGrid>
        <SwitchRow
          label="The committee list"
          desc="Turn it off if your committees are not announced yet."
          hint={<InfoHint label="About the committee list" text="This only changes your public conference page. Off hides the committee section there, for example while your committees are not announced yet." />}
          checked={showCommittees}
          busy={visibilitySavingKey === 'show_committees'}
          disabled={visibilitySavingKey !== null}
          onChange={(v) => saveVisibility('show_committees', v, setShowCommittees)}
        />
        <SwitchRow
          label="Member counts"
          desc="How many delegates are in each committee."
          hint={<InfoHint label="About member counts" text="This only changes your public conference page. On: each committee shows how many delegates it has. Off: the numbers are hidden." />}
          checked={showCommitteeCounts}
          busy={visibilitySavingKey === 'show_committee_counts'}
          disabled={visibilitySavingKey !== null}
          onChange={(v) => saveVisibility('show_committee_counts', v, setShowCommitteeCounts)}
        />
        <SwitchRow
          label="Taken allocations"
          desc="Which allocations are already taken."
          hint={<InfoHint label="About taken allocations" text="This only changes your public conference page: visitors see which allocations in each committee are already given out. What applicants can pick is set per role, under Applications, then Delegate or Head Delegate, then Preferences." />}
          checked={showTakenCountries}
          busy={visibilitySavingKey === 'show_taken_countries'}
          disabled={visibilitySavingKey !== null}
          onChange={(v) => saveVisibility('show_taken_countries', v, setShowTakenCountries)}
        />
      </SwitchGrid>
      {/* ── Delete Conference (owner, 12 Oct 2026): at the foot of Visibility, set apart
          from the public-page switches. Same confirm and owner check as before. ── */}
      <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid rgba(139,32,32,0.18)' }}>
        <p className="mb-2" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          Delete Conference
        </p>
        <Row label="Delete this conference" desc="Everything about it is removed for good. Only the owner can do this." align="end">
          <button
            type="button"
            onClick={() => { if (!isOwner) { notifyErr('Only the conference owner can delete this conference.', 'settings-delete'); return; } clearErr('settings-delete'); setConfirmingDelete(true); }}
            className="gv-st-btn"
            style={{ background: '#FFFFFF', color: '#8B2020', boxShadow: 'inset 0 0 0 1.5px rgba(139,32,32,0.45)' }}
          >
            <Trash2 size={15} strokeWidth={2.4} aria-hidden />
            Delete
          </button>
        </Row>
      </div>
    </Group>
  );

  const extraListed = sheetRole && !addedRoles.includes(sheetRole) ? [...addedRoles, sheetRole] : addedRoles;
  // Things to fix on the roles the Applications tab lists (roleSetupProblems).
  const settingsFixCount = listedRoleConfigs().reduce((n, rc) => n + roleSetupProblems(rc).length, 0);
  const shellName = <>{conferenceAcronymLabel(view) || view.full_name}{view.acronym && view.full_name ? <> · {view.full_name}</> : null}</>;
  // Every section uses the whole width (13 Oct 2026: the 1040px reading cap on
  // Payments, Delegations and Partners left an empty band on the right).

  return (
    <div className={membersOnly ? undefined : 'px-4 sm:px-6 md:px-10 pt-6 pb-10'} style={membersOnly ? undefined : { maxWidth: activeTab === 'organizers' ? '1500px' : '1380px' }}>
      <SettingsShell bare={membersOnly} active={SHELL_OF[activeTab]} onOpen={(k) => openSection(TAB_OF[k])} conferenceName={shellName} fixes={{ applications: settingsFixCount, awards: awardsWaiting }}>
      <div>

      {activeTab === 'applications' && (
        <>
          <ApplicationsSection
            conference={view}
            roles={roleConfigs}
            counts={roleAppCounts}
            now={nowMs}
            extraRoles={extraListed}
            removedRoles={removedRoles}
            onRoleToggle={handleRoleToggle}
            linkCopied={linkCopied}
            copiedRole={linkCopiedRole}
            onCopyLink={(r) => { setLinkCopiedRole(r); handleCopyApplicationLink(r); }}
            onEditRole={openRoleSetup}
            onAddRole={(r, from) => { void handleAddRole(r, from); }}
            onSaveAll={(updates, roles) => saveRolesTogether(roles, updates as Partial<RoleConfig>)}
          />
          {roleSheet}

        </>
      )}

      {activeTab === 'delegations' && (
        <div className="flex flex-col gap-5">
          <SectionHead emoji="School" icon={School} tint={TINT_GREEN_BG}
            title="Delegations"
            line={`${conference.allow_delegation_import ? 'Leaders bring in their own delegates.' : 'Each delegate applies on their own.'} ${swapMode === 'off' ? 'Only your team moves seats.' : swapMode === 'self_serve' ? 'Leaders move seats themselves.' : 'Leaders ask for seat changes.'}`}
          />
          <DelegationsSettings
            conferenceId={conference.id}
            allowImport={!!conference.allow_delegation_import}
            onConferenceSaved={refreshConferenceQuiet}
            swapMode={swapMode}
            swapModeSaving={swapModeSaving}
            onSwapModeChange={(v) => { void saveSwapMode(v); }}
          />
        </div>
      )}

      {activeTab === 'conference' && (
        <div className="flex items-start" style={{ gap: 28 }}>
        <div className="flex-1 min-w-0 flex flex-col gap-5">
          <SectionHead emoji="Classical building" icon={Building2} tint={TINT_GOLD_BG} compact
            title="General"
            line={<>What your conference is and how people reach you. Changes save by themselves.{' '}
              <a href={`/conferences/${conference.slug}?preview=1`} target="_blank" rel="noopener noreferrer" style={{ color: '#1B3828', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>Open your page</a></>}
          />
          <style>{GENERAL_CSS}</style>

          {/* ── Identity: banner, logo over its edge, name, and the facts in a
              dense grid with labels above (owner, 11 Oct 2026: "a big card
              with information like the logo, banner as well as stuff like
              dates"). Every value and write is unchanged. ── */}
          <section id="details-card" className="gv-st-card gvg-id" aria-label="Your conference">
            <IdentityBanner
              src={view.banner_url}
              uploading={bannerUploading}
              onChange={() => document.getElementById('settings-banner-upload')?.click()}
              presets={BANNER_PRESETS}
              onPick={(pth) => handleBannerPreset(pth)}
            />
            <input
              id="settings-banner-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleBannerUpload(f); e.target.value = ''; }}
            />
            <input
              id="settings-logo-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                if (f.size > 5 * 1024 * 1024) { alert('Logo must be under 5MB.'); return; }
                setLogoCropFile(f);
              }}
            />
            <div className="gvg-body">
              <div className="gvg-top">
                <IdentityLogo
                  src={view.logo_url}
                  alt={view.acronym ? `${view.acronym} logo` : 'Logo'}
                  fallbackText={(view.acronym || '?').slice(0, 3)}
                  uploading={logoUploading}
                  onChange={() => document.getElementById('settings-logo-upload')?.click()}
                />
                <div className="gvg-head">
                  <div className="gvg-head-line">
                    <label htmlFor="set-full-name" className="gvg-label" style={{ marginBottom: 0 }}>Full name</label>
                    <AutoSaveStatus saving={detailsSaving} saved={detailsSaved} />
                  </div>
                  <NameField
                    id="set-full-name"
                    value={fullName}
                    onChange={setFullName}
                    placeholder="London International Model United Nations 2027"
                    onFocus={onIdentityFocus}
                    onBlur={onIdentityBlur}
                  />
                  <div className="gvg-acro">
                    <div className="min-w-0">
                      <label htmlFor="set-acronym" className="gvg-label">Acronym</label>
                      <input
                        id="set-acronym"
                        type="text"
                        className="gvg-input"
                        value={acronym}
                        onChange={(e) => { setAcronym(e.target.value); if (acronymError) setAcronymError(''); }}
                        onFocus={() => { onIdentityFocus(); }}
                        onBlur={(e) => {
                          setAcronymError(acronymProblem(e.target.value));
                          onIdentityBlur();
                        }}
                        placeholder="e.g. EXMUN"
                      />
                    </div>
                    <p className="gvg-note gvg-acro-note" suppressHydrationWarning>
                      {acronymError
                        ? <span style={{ color: '#8B2020' }}>{acronymError}</span>
                        : <span>Shown as <strong style={{ color: '#1C1410' }}>{conferenceAcronymLabel({ acronym, start_date: startDate || conference.start_date })}</strong></span>}
                    </p>
                  </div>
                </div>
              </div>

              <div className="gvg-grid">
                <IdField
                  id="dates-card" label="Dates" emoji="Spiral calendar" span={4} ring={datesPulse}
                  note={datesTbd ? 'Explore lists your conference under Dates to be decided until you add them.' : undefined}
                  aside={
                    // Dates TBD: the conference can still be public (owner,
                    // 12 Oct 2026); Explore lists it in its own section at the
                    // bottom. Applications can still open while dates are undecided.
                    <label className="inline-flex items-center gap-2 cursor-pointer" style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: TYPE_PX.hint, fontWeight: 600, color: '#3A2E24' }}>
                      To be decided
                      <KitSwitch
                        label="Dates are to be decided"
                        checked={datesTbd}
                        onChange={(nextTbd) => {
                          setDatesTbd(nextTbd);
                          // Turning TBD on clears any set dates so the row goes null.
                          if (nextTbd) { setStartDate(''); setEndDate(''); }
                        }}
                      />
                    </label>
                  }
                >
                  <div className="gvg-dates" style={datesTbd ? { opacity: 0.45, pointerEvents: 'none' } : undefined}>
                    <div className="gvg-date min-w-0">
                      <DatePicker
                        value={startDate}
                        placeholder="Starts"
                        onChange={(iso) => {
                          setStartDate(iso);
                          // Keep end ≥ start: clear a now-invalid end date.
                          if (endDate && iso && endDate < iso) setEndDate('');
                        }}
                      />
                    </div>
                    <div className="gvg-date min-w-0">
                      <DatePicker
                        value={endDate}
                        placeholder="Ends"
                        min={startDate || undefined}
                        initialView={startDate || undefined}
                        onChange={(iso) => setEndDate(iso)}
                      />
                    </div>
                  </div>
                </IdField>
                <IdField label="Expected delegates" emoji="Busts in silhouette" htmlFor="set-expected" span={2}>
                  <input
                    id="set-expected"
                    type="number"
                    min={0}
                    className="gvg-input"
                    value={expectedDelegates}
                    onChange={(e) => setExpectedDelegates(e.target.value)}
                    placeholder="1250"
                  />
                </IdField>
                <IdField label="City" emoji="Round pushpin" htmlFor="set-city" span={2}>
                  <input
                    id="set-city"
                    type="text"
                    className="gvg-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="London"
                  />
                </IdField>
                <IdField label="Country" emoji="Globe showing europe-africa" htmlFor="set-country" span={2}>
                  <CountryPicker id="set-country" value={country} onChange={setCountry} />
                </IdField>
                <IdField
                  label="Age of participants" emoji="Birthday cake" span={2}
                  hint={<InfoHint label="About the age range" text="Both ends are inclusive and both are measured on your conference's start date, so a delegate who turns sixteen the week before still counts as sixteen. Applicants outside the range are told before they fill anything in." />}
                  aside={(minAgeSaving || minAgeSaved) ? <AutoSaveStatus saving={minAgeSaving} saved={minAgeSaved} /> : undefined}
                  note={minAgeError
                    ? <span style={{ color: '#8B2020' }}>{minAgeError}</span>
                    : (view.min_age != null || view.max_age != null)
                      ? (view.min_age != null && view.max_age != null
                        ? `Between ${view.min_age} and ${view.max_age} on the first day.`
                        : view.min_age != null ? `At least ${view.min_age} on the first day.` : `No older than ${view.max_age} on the first day.`)
                      : undefined}
                >
                  <div className="gvg-ages">
                    <input
                      type="number" min={10} max={99} step={1}
                      aria-label="Minimum age"
                      className="gvg-input"
                      value={minAge}
                      onChange={(e) => { setMinAge(e.target.value); setMinAgeError(''); }}
                      placeholder="No min"
                    />
                    <span className="gvg-ages-to">to</span>
                    <input
                      type="number" min={10} max={99} step={1}
                      aria-label="Maximum age"
                      className="gvg-input"
                      value={maxAge}
                      onChange={(e) => { setMaxAge(e.target.value); setMinAgeError(''); }}
                      placeholder="No max"
                    />
                  </div>
                </IdField>
                <IdField label="Format" emoji="Desktop computer" span={3}>
                  <div role="radiogroup" aria-label="Format" className="gv-fd-seg gvg-seg">
                    {([
                      { value: 'in-person', label: 'In person' },
                      { value: 'online', label: 'Online' },
                      { value: 'hybrid', label: 'Hybrid' },
                    ] as { value: 'in-person' | 'online' | 'hybrid'; label: string }[]).map(opt => (
                      <button key={opt.value} type="button" role="radio" aria-checked={format === opt.value} onClick={() => setFormat(opt.value)}>{opt.label}</button>
                    ))}
                  </div>
                </IdField>
                <IdField label="Student level" emoji="Graduation cap" span={3}>
                  <div role="radiogroup" aria-label="Student level" className="gv-fd-seg gvg-seg">
                    {([
                      { value: 'school', label: 'High school' },
                      { value: 'university', label: 'University' },
                      { value: 'both', label: 'Both' },
                    ] as { value: 'school' | 'university' | 'both'; label: string }[]).map(opt => (
                      <button key={opt.value} type="button" role="radio" aria-checked={studentLevel === opt.value} onClick={() => setStudentLevel(opt.value)}>{opt.label}</button>
                    ))}
                  </div>
                </IdField>
                {/* About: moved into the identity card on 12 Oct 2026 (owner:
                    "the description about the conference could also be in
                    that section"). Same state, same autosave. */}
                <IdField
                  label="About your conference" emoji="Memo" htmlFor="set-description" span={6}
                  aside={<span className="gvg-note" style={{ margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{descriptionVisibleLength(description)} / 1500</span>}
                  note="Shown on your public page."
                >
                  <RichDescriptionEditor
                    id="set-description"
                    className="gvg-input"
                    style={{ padding: 0, height: 'auto' }}
                    accent="#1B3828"
                    onAccent="#FFFFFF"
                    minHeight={96}
                    value={description}
                    onChange={setDescription}
                    placeholder="Tell delegates about your conference, theme, highlights, what to expect"
                    maxLength={1500}
                  />
                </IdField>
              </div>
            </div>
          </section>

          {visibilityCard}

          {/* ── Colours ── */}
          <Group title="Your Colours" emoji="Artist palette" icon={Palette} tint={TINT_GREEN_BG}>
            <div className="gvk-row" style={{ display: 'block' }}>
              <CustomizationCard
                conferenceId={conference.id}
                conferenceSlug={conference.slug}
                initialDraft={conference.theme_draft ?? {}}
                initialPublished={conference.theme ?? {}}
                cardStyle={{ padding: 0, margin: 0, border: 'none', boxShadow: 'none', backgroundColor: 'transparent', borderRadius: 0 }}
              />
            </div>
          </Group>

          {/* ── Contact and links ── */}
          <Group
            id="contact-card" title="Contact and Links" emoji="Envelope" icon={MailIcon} tint={TINT_GREEN_BG}
            aside={<AutoSaveStatus saving={visualSaving} saved={visualSaved} />}
          >
            <div className="gvg-fields">
              <PlainField
                label="Contact email (required)" htmlFor="set-contact-email"
                note={contactEmailError ? <span id="set-contact-email-note" style={{ color: '#8B2020' }}>{contactEmailError}</span> : 'Where applicants write to you.'}
              >
                <IconInput icon={<Emoji3D name="Envelope" size={22} />}>
                  <input
                    id="set-contact-email"
                    type="email"
                    className="gvg-input"
                    value={contactEmail}
                    onChange={(e) => { setContactEmail(e.target.value); if (contactEmailError) setContactEmailError(''); }}
                    placeholder="hello@yourmun.org"
                    style={contactEmailError ? { borderColor: '#8B2020' } : undefined}
                    aria-invalid={contactEmailError ? true : undefined}
                    aria-describedby={contactEmailError ? 'set-contact-email-note' : undefined}
                    onBlur={(e) => {
                      const trimmed = e.target.value.trim();
                      if (!trimmed) setContactEmailError('Add an email so applicants can reach you');
                      else if (!CONTACT_EMAIL_PATTERN.test(trimmed)) setContactEmailError('Enter a single email address, e.g. contact@yourmun.org.');
                      else setContactEmailError('');
                    }}
                  />
                </IconInput>
              </PlainField>
              {([
                { label: 'Website', platform: null, value: websiteUrl, setter: setWebsiteUrl },
                { label: 'Instagram', platform: 'instagram', value: instagramUrl, setter: setInstagramUrl },
                { label: 'WhatsApp', platform: 'whatsapp', value: whatsappUrl, setter: setWhatsappUrl },
                { label: 'TikTok', platform: 'tiktok', value: tiktokUrl, setter: setTiktokUrl },
                { label: 'Facebook', platform: 'facebook', value: facebookUrl, setter: setFacebookUrl },
              ] as { label: string; platform: string | null; value: string; setter: (v: string) => void }[]).map(({ label, platform, value, setter }) => (
                <PlainField key={label} label={label} htmlFor={`set-link-${label}`}>
                  <IconInput icon={platform ? <PlatformLogo platform={platform} size={20} /> : <Emoji3D name="Globe with meridians" size={22} />}>
                    <input
                      id={`set-link-${label}`}
                      type="url"
                      className="gvg-input"
                      value={value}
                      onChange={(e) => setter(e.target.value)}
                      placeholder="https://"
                    />
                  </IconInput>
                </PlainField>
              ))}
            </div>
          </Group>

          {/* ── Editions (lineage) ── */}
          <Group
            title="Past Editions" emoji="Books" icon={History} tint={TINT_GOLD_BG}
            hint={<InfoHint label="About editions" text="Link editions of the same conference across years. A link only counts once the previous edition's owner approves it." />}
          >
            <div className="gvk-row" style={{ display: 'block' }}>
        {/* Outgoing claim: this conference's predecessor */}
        <p
          className="mb-2"
          style={{ ...TYPE.label, fontWeight: 700 }}
        >
          Previous edition
        </p>
        {view.predecessor_conference_id ? (
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-xl mb-6"
            style={{ backgroundColor: 'rgba(27,56,40,0.03)', border: '1px solid rgba(27,56,40,0.08)' }}
          >
            <div className="flex-1 min-w-0">
              <p className="[overflow-wrap:anywhere]" style={TYPE.label}>
                {predecessorInfo?.full_name ?? 'A private conference'}
              </p>
              <p style={TYPE.hint}>
                {view.predecessor_approved
                  ? 'Confirmed as the previous edition of this conference.'
                  : 'Waiting for its Main Organiser to confirm the link.'}
              </p>
            </div>
            <span className="flex-shrink-0">
              <Pill tone={view.predecessor_approved ? 'forest' : 'gold'} size="sm" dot>
                {view.predecessor_approved ? 'Approved' : 'Pending approval'}
              </Pill>
            </span>
            <button
              onClick={handleWithdrawClaim}
              disabled={withdrawingClaim}
              className="text-xs font-semibold focus:outline-none hover:underline flex-shrink-0"
              style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}
            >
              {withdrawingClaim ? 'Withdrawing…' : 'Withdraw'}
            </button>
          </div>
        ) : (
          <p className="mb-6" style={TYPE.hint}>
            No previous edition linked. You can link one when creating your next edition on Gavelling.
          </p>
        )}

        {/* Incoming claims: conferences claiming this one as their predecessor */}
        <p
          className="mb-2"
          style={{ ...TYPE.label, fontWeight: 700 }}
        >
          Incoming claims
        </p>
        {incomingClaims.length === 0 ? (
          <p style={TYPE.hint}>
            No conferences currently claim {view.acronym} as their previous edition.
          </p>
        ) : (
          <div className="flex flex-col">
            {incomingClaims.map((claim, idx) => {
              const isLast = idx === incomingClaims.length - 1;
              const year = claim.start_date ? new Date(claim.start_date + 'T00:00:00').getFullYear() : null;
              return (
                <div
                  key={claim.id}
                  className="flex items-center gap-3 py-3"
                  style={{ borderBottom: isLast ? 'none' : '1px solid #F0EDE6' }}
                >
                  <div className="flex-1 min-w-0">
                    <p style={{ ...TYPE.hint, color: '#8A6614', fontWeight: 700 }}>
                      {claim.acronym}{year ? ' · ' + year : ''}
                    </p>
                    <p className="[overflow-wrap:anywhere]" style={TYPE.label}>
                      {claim.full_name}
                    </p>
                    <p style={TYPE.hint}>
                      claims to be the next edition of {view.acronym}
                    </p>
                  </div>

                  {claim.predecessor_approved ? (
                    <span className="flex-shrink-0">
                      <Pill tone="forest" size="sm" dot>Approved</Pill>
                    </span>
                  ) : isOwner ? (
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleClaimDecision(claim.id, true)}
                        disabled={lineageBusy === claim.id}
                        className="rounded-lg py-1.5 px-3 font-bold text-[11px] focus:outline-none transition-colors gv-lift"
                        style={{
                          backgroundColor: lineageBusy === claim.id ? '#DDD4C0' : '#1B3828',
                          color: lineageBusy === claim.id ? '#9A8A78' : '#EED98A',
                          fontFamily: "var(--font-brand), sans-serif",
                          letterSpacing: 0,
                        }}
                        onMouseEnter={(e) => { if (lineageBusy !== claim.id) (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
                        onMouseLeave={(e) => { if (lineageBusy !== claim.id) (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handleClaimDecision(claim.id, false)}
                        disabled={lineageBusy === claim.id}
                        className="rounded-lg py-1.5 px-3 font-bold text-[11px] focus:outline-none transition-colors gv-lift"
                        style={{
                          backgroundColor: 'transparent',
                          color: '#8B2020',
                          border: '1px solid rgba(139,32,32,0.3)',
                          fontFamily: "var(--font-brand), sans-serif",
                          letterSpacing: 0,
                        }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(139,32,32,0.05)'; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="flex-shrink-0" title="Only the conference owner can approve or reject lineage claims.">
                      <Pill tone="neutral" size="sm">Owner decides</Pill>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
            </div>
          </Group>

          {/* Delete Conference moved to the bottom of the Visibility card (owner, 12 Oct 2026). */}
          {confirmingDelete && (
            <ConfirmModal
              title="Delete This Conference?"
              body="Are you sure you want to delete this conference? This action is irreversible, all data relating to this conference will be lost."
              confirmLabel="Delete conference"
              danger
              loading={deleting}
              onConfirm={async () => {
                if (!session || deleting) return;
                setDeleting(true);
                const supabase = getAuthedClient(session.access_token);
                const { error } = await supabase.rpc('delete_conference', { p_conference_id: view.id });
                if (error) { notifyErr(friendlyError(error, 'Could not delete view.'), 'settings-delete'); setConfirmingDelete(false); setDeleting(false); return; }
                window.location.href = '/';
              }}
              onCancel={() => { if (!deleting) setConfirmingDelete(false); }}
            />
          )}
        </div>

        {sidePreview && (
          <aside className="hidden min-[1500px]:block flex-shrink-0 sticky" style={{ width: '290px', top: '140px' }} aria-label="Preview of your conference card">
            <ConferencePreview snap={settingsSnap} onCopyLink={handleCopyConferenceLink} copied={confLinkCopied} />
          </aside>
        )}
        </div>
      )}

      {activeTab === 'partners' && (
        <div className="flex flex-col gap-5">
          <SectionHead emoji="Handshake" icon={Handshake} tint={TINT_GREEN_BG}
            title="Partners"
            line="Other conferences you work with, and the companies that sponsor you. They show on your public page."
            focal={<BigCount n={partners.length} word={partners.length === 1 ? 'partner' : 'partners'} />}
          />
          {/* ── Partners and sponsors ── */}
          <Group
            title="Partners and Sponsors" emoji="Briefcase" icon={Briefcase} tint={TINT_GOLD_BG}
            hint={<InfoHint label="About partners" text="A conference link only appears once that conference's team approves it. A company you add yourself appears straight away." />}
          >
            <div className="gvk-row" style={{ display: 'block' }}>
        {/* Kind chooser. Asked first because the two flows share nothing: one
            searches Gavelling for a conference to link, the other takes a name,
            a logo and a description typed here. */}
        <div className="flex flex-wrap gap-2 mb-5">
          {([
            { key: 'conference' as const, label: 'Conference', icon: Building2, hint: 'Link another Gavelling conference' },
            { key: 'company' as const, label: 'Company', icon: Briefcase, hint: 'Add a sponsor or partner organisation' },
          ]).map(({ key, label, icon: KindIcon, hint }) => {
            const active = partnerKind === key;
            return (
              <button
                key={key}
                type="button"
                title={hint}
                onClick={() => {
                  // Re-clicking the open kind closes it, so the card can go
                  // back to being just the list of partners.
                  setPartnerKind(active ? null : key);
                  clearErr('settings-partners');
                  setPartnerQuery('');
                  setPartnerResults([]);
                }}
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-bold focus:outline-none transition-colors gv-lift"
                style={{
                  fontFamily: "var(--font-brand), sans-serif",
                  letterSpacing: 0,
                  backgroundColor: active ? '#1B3828' : 'transparent',
                  color: active ? '#EED98A' : '#6E5F4E',
                  border: active ? '1.5px solid #1B3828' : '1.5px solid #DDD4C0',
                  cursor: 'pointer',
                }}
              >
                <KindIcon size={13} strokeWidth={2.4} style={{ color: active ? '#EED98A' : '#B6871F' }} />
                {label}
              </button>
            );
          })}
        </div>

        {/* Company form */}
        {partnerKind === 'company' && (
          <div
            className="mb-6 rounded-xl p-4"
            style={{ backgroundColor: '#FAF8F3', border: '1.5px solid #DDD4C0' }}
          >
            <div className="flex items-center gap-3 mb-3">
              <PartnerDisc logoUrl={companyLogoUrl} acronym={companyName || '?'} size={44} />
              <div className="flex-1 min-w-0">
                <label
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold"
                  style={{
                    fontFamily: "var(--font-brand), sans-serif",
                    letterSpacing: '0.06em',
                    color: '#1B3828',
                    border: '1.5px solid #DDD4C0',
                    backgroundColor: '#FFFDF9',
                    cursor: companyLogoUploading ? 'default' : 'pointer',
                    opacity: companyLogoUploading ? 0.6 : 1,
                  }}
                >
                  {companyLogoUploading ? 'Uploading…' : companyLogoUrl ? 'Replace logo' : 'Upload logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={companyLogoUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      // Clear the input so picking the same file twice still
                      // fires a change event (a retry after a failed upload).
                      e.target.value = '';
                      if (file) void handleCompanyLogoUpload(file);
                    }}
                  />
                </label>
                <p className="text-xs mt-1.5" style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif" }}>
                  PNG or JPG, under 5MB. Optional.
                </p>
              </div>
            </div>

            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Company name"
              style={{ ...inputStyle, marginBottom: '10px' }}
              onFocus={fgInput}
              onBlur={bgInput}
            />
            <textarea
              value={companyDescription}
              onChange={(e) => setCompanyDescription(e.target.value)}
              placeholder="What do they do, and how are they involved? Shown when a visitor opens this partner."
              rows={3}
              maxLength={600}
              style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.6 }}
              onFocus={(e) => { e.currentTarget.style.borderColor = '#1B3828'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = '#DDD4C0'; }}
            />

            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => void handleAddCompanyPartner()}
                disabled={companySaving || companyLogoUploading || !companyName.trim()}
                className="rounded-lg py-2 px-4 font-bold text-[11px] focus:outline-none transition-colors gv-lift"
                style={{
                  backgroundColor: companySaving || !companyName.trim() ? '#DDD4C0' : '#1B3828',
                  color: companySaving || !companyName.trim() ? '#9A8A78' : '#EED98A',
                  fontFamily: "var(--font-brand), sans-serif",
                  letterSpacing: 0,
                  border: 'none',
                  cursor: companySaving || !companyName.trim() ? 'default' : 'pointer',
                }}
              >
                {companySaving ? 'Adding…' : 'Add partner'}
              </button>
              <button
                type="button"
                onClick={() => { resetCompanyDraft(); setPartnerKind(null); clearErr('settings-partners'); }}
                disabled={companySaving}
                className="rounded-lg py-2 px-3 font-bold text-[11px] focus:outline-none transition-colors"
                style={{
                  backgroundColor: 'transparent',
                  color: '#9A8A78',
                  border: 'none',
                  fontFamily: "var(--font-brand), sans-serif",
                  letterSpacing: 0,
                  cursor: companySaving ? 'default' : 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Typeahead add */}
        {partnerKind === 'conference' && (
        <div className="relative mb-6">
          <input
            type="text"
            value={partnerQuery}
            onChange={(e) => setPartnerQuery(e.target.value)}
            placeholder="Search public conferences by acronym or name"
            style={inputStyle}
            onFocus={fgInput}
            onBlur={bgInput}
          />
          {partnerResults.length > 0 && (
            <div
              className="absolute left-0 right-0 z-20 mt-1 rounded-xl overflow-hidden"
              style={{ backgroundColor: '#FFFDF9', border: '1.5px solid #DDD4C0', boxShadow: '0 12px 32px rgba(27,56,40,0.14)' }}
            >
              {partnerResults.map((c, idx) => (
                <button
                  key={c.id}
                  onClick={() => handleAddPartner(c)}
                  disabled={partnerBusy === c.id}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-left focus:outline-none transition-colors"
                  style={{
                    backgroundColor: 'transparent',
                    border: 'none',
                    borderTop: idx === 0 ? 'none' : '1px solid #F0EDE6',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.05)'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                >
                  <PartnerDisc logoUrl={c.logo_url} acronym={c.acronym} size={32} />
                  <span className="min-w-0">
                    <span className="block font-bold text-sm [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
                      {conferenceAcronymLabel(c)}
                    </span>
                    <span className="block text-xs [overflow-wrap:anywhere]" style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif" }}>
                      {[c.city, c.country].filter(Boolean).join(', ') || c.full_name}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Linked partners */}
        <p
          className="text-xs font-bold mb-2"
          style={{ color: '#6E5F4E', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.02em' }}
        >
          Linked partners
        </p>
        {partners.length === 0 ? (
          <p className="text-sm" style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif" }}>
            No partners added yet.
          </p>
        ) : (
          <div className="flex flex-col">
            {partners.map((link, idx) => {
              const isLast = idx === partners.length - 1;
              const conf = link.conf;
              const isCompany = link.partner_conference_id === null;
              const year = conf?.start_date ? new Date(conf.start_date + 'T00:00:00').getFullYear() : null;
              // Second line: where the conference is, or what the company
              // does. Companies have no city and conferences no description,
              // so the two never compete for the row.
              const subLine = isCompany
                ? (link.company_description ?? '')
                : (conf ? [conf.city, conf.country].filter(Boolean).join(', ') : '');
              return (
                <div
                  key={link.id}
                  className="py-3"
                  style={{ borderBottom: isLast ? 'none' : '1px solid #F0EDE6' }}
                >
                <div className="flex items-center gap-3">
                  <PartnerDisc
                    logoUrl={isCompany ? link.company_logo_url : (conf?.logo_url ?? null)}
                    acronym={partnerLabel(link)}
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className="[overflow-wrap:anywhere]"
                      style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", fontWeight: 800, fontSize: TYPE_PX.body, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {partnerLabel(link)}{!isCompany && year ? ` ${year}` : ''}
                    </p>
                    {subLine && (
                      <p className="text-xs [overflow-wrap:anywhere]" style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif" }}>
                        {subLine}
                      </p>
                    )}
                    {isCompany && link.company_url && (
                      <a href={link.company_url} target="_blank" rel="noopener noreferrer" className="text-xs [overflow-wrap:anywhere]" style={{ color: '#1B3828', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3, fontFamily: "var(--font-brand), sans-serif" }}>
                        {link.company_url.replace(/^https:\/\//, '')}
                      </a>
                    )}
                  </div>

                  {/* Featured only makes sense for a company: a linked
                      conference's logo and page belong to the other team. */}
                  {isCompany && (
                    <button
                      type="button"
                      onClick={() => handleToggleFeatured(link)}
                      disabled={partnerBusy === link.id}
                      title="Feature this partner"
                      aria-label="Feature this partner"
                      aria-pressed={link.featured}
                      className="flex-shrink-0 focus:outline-none"
                      style={{ background: 'transparent', border: 'none', padding: 2, lineHeight: 0, color: '#B6871F', cursor: partnerBusy === link.id ? 'default' : 'pointer', opacity: partnerBusy === link.id ? 0.4 : 1 }}
                    >
                      <Star size={16} strokeWidth={2.2} fill={link.featured ? '#B6871F' : 'none'} />
                    </button>
                  )}

                  {/* A company has no counterparty team, so "pending approval"
                      would be a lie — it is live the moment it is added. */}
                  <span
                    className="flex-shrink-0 inline-flex items-center gap-1 font-bold"
                    style={{
                      fontSize: TYPE_PX.hint,
                      fontFamily: "var(--font-brand), sans-serif",
                      color: isCompany ? '#8A6614' : link.approved ? '#2A5A3C' : '#8A6614',
                    }}
                  >
                    {isCompany
                      ? <Building2 size={14} strokeWidth={2.2} aria-hidden />
                      : link.approved
                        ? <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden />
                        : <Clock size={14} strokeWidth={2.2} aria-hidden />}
                    {isCompany ? 'Company' : link.approved ? 'Approved' : 'Pending approval'}
                  </span>

                  <div className="flex items-center flex-shrink-0">
                    <button
                      onClick={() => handleMovePartner(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move partner up"
                      className="text-xs focus:outline-none px-1 transition-colors"
                      style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif", background: 'transparent', border: 'none', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }}
                      onMouseEnter={(e) => { if (idx !== 0) (e.currentTarget as HTMLElement).style.color = '#1B3828'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = '#9A8A78'; }}
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => handleMovePartner(idx, 1)}
                      disabled={idx === partners.length - 1}
                      aria-label="Move partner down"
                      className="text-xs focus:outline-none px-1 transition-colors"
                      style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif", background: 'transparent', border: 'none', cursor: idx === partners.length - 1 ? 'default' : 'pointer', opacity: idx === partners.length - 1 ? 0.3 : 1 }}
                      onMouseEnter={(e) => { if (idx !== partners.length - 1) (e.currentTarget as HTMLElement).style.color = '#1B3828'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = '#9A8A78'; }}
                    >
                      ▼
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingPartnerId(editingPartnerId === link.id ? null : link.id)}
                    disabled={link.id.startsWith('temp-')}
                    aria-expanded={editingPartnerId === link.id}
                    aria-label={`Edit ${partnerLabel(link)}`}
                    title="Edit"
                    className="flex items-center justify-center flex-shrink-0 rounded-full focus:outline-none focus-visible:ring-2"
                    style={{ width: 34, height: 34, border: 'none', cursor: 'pointer', background: editingPartnerId === link.id ? 'rgba(27,56,40,0.10)' : 'transparent', color: '#1B3828' }}
                  >
                    <Pencil size={15} strokeWidth={2.3} aria-hidden />
                  </button>

                  <button
                    onClick={() => handleRemovePartner(link)}
                    disabled={partnerBusy === link.id}
                    aria-label={`Remove ${partnerLabel(link)}`}
                    className="text-sm font-semibold focus:outline-none flex-shrink-0 px-1 transition-colors"
                    style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", background: 'transparent', border: 'none', cursor: 'pointer', opacity: partnerBusy === link.id ? 0.4 : 1 }}
                  >
                    ✕
                  </button>
                </div>

                {editingPartnerId === link.id && (
                  <PartnerEditPanel
                    link={link}
                    searchConferences={searchPartnerConferences}
                    uploadLogo={uploadPartnerLogo}
                    onSave={(patch) => handleEditPartner(link, patch)}
                    onCancel={() => setEditingPartnerId(null)}
                  />
                )}
                </div>
              );
            })}
          </div>
        )}

        {/* Incoming partner requests */}
        {incomingPartnerClaims.length > 0 && (
          <div className="mt-6 pt-6" style={{ borderTop: '1px solid #F0EDE6' }}>
            <p
              className="text-xs font-bold mb-2"
              style={{ color: '#6E5F4E', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.02em' }}
            >
              Incoming partner requests
            </p>
            <div className="flex flex-col">
              {incomingPartnerClaims.map((claim, idx) => {
                const isLast = idx === incomingPartnerClaims.length - 1;
                const year = claim.requester_start_date ? new Date(claim.requester_start_date + 'T00:00:00').getFullYear() : null;
                const cityLine = [claim.requester_city, claim.requester_country].filter(Boolean).join(', ');
                const busy = partnerBusy === claim.link_id;
                return (
                  <div
                    key={claim.link_id}
                    className="flex items-center gap-3 py-3"
                    style={{ borderBottom: isLast ? 'none' : '1px solid #F0EDE6' }}
                  >
                    <PartnerDisc logoUrl={claim.requester_logo_url} acronym={claim.requester_acronym} />
                    <div className="flex-1 min-w-0">
                      <p style={{ fontSize: TYPE_PX.hint, color: '#B6871F', fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', fontVariantNumeric: 'tabular-nums' }}>
                        {claim.requester_acronym}{year ? ' · ' + year : ''}
                      </p>
                      <p className="font-semibold text-sm [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
                        {claim.requester_full_name}
                      </p>
                      <p className="text-xs [overflow-wrap:anywhere]" style={{ color: '#6E6152', fontFamily: "var(--font-brand), sans-serif" }}>
                        {cityLine ? cityLine + ', ' : ''}wants to list {view.acronym} as a partner conference
                      </p>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <button
                        onClick={() => handlePartnerClaimDecision(claim.link_id, true)}
                        disabled={busy}
                        className="rounded-lg py-1.5 px-3 font-bold text-[11px] focus:outline-none transition-colors gv-lift"
                        style={{
                          backgroundColor: busy ? '#DDD4C0' : '#1B3828',
                          color: busy ? '#9A8A78' : '#EED98A',
                          fontFamily: "var(--font-brand), sans-serif",
                          letterSpacing: 0,
                        }}
                        onMouseEnter={(e) => { if (!busy) (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
                        onMouseLeave={(e) => { if (!busy) (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => handlePartnerClaimDecision(claim.link_id, false)}
                        disabled={busy}
                        className="rounded-lg py-1.5 px-3 font-bold text-[11px] focus:outline-none transition-colors gv-lift"
                        style={{
                          backgroundColor: 'transparent',
                          color: '#8B2020',
                          border: '1px solid rgba(139,32,32,0.3)',
                          fontFamily: "var(--font-brand), sans-serif",
                          letterSpacing: 0,
                        }}
                        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(139,32,32,0.05)'; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
            </div>
          </Group>
        </div>
      )}

      {activeTab === 'organizers' && (
        <div className="mb-5">
          <SectionHead emoji="Busts in silhouette" icon={Users2} tint={TINT_GREEN_BG}
            title="Your Team"
            line={pendingInvites.length > 0 ? `${pendingInvites.length} ${pendingInvites.length === 1 ? 'invite is' : 'invites are'} waiting.` : 'Who runs it with you, and what each person can open.'}
            focal={<BigCount n={organizers.length} word={organizers.length === 1 ? 'person' : 'people'} />}
          />
        </div>
      )}
      {activeTab === 'organizers' && (() => {
        // ── The team, drawn as a hierarchy ──────────────────────────────────
        // Not a stack of rows: a tree. Rank 1 holds the owner AND the super
        // admins, because a super admin can do everything the owner can except
        // remove them — the crown is the only difference, so they share a
        // level. Admins hang below that, hand-picked access below that, and
        // people who have not accepted yet below that. Each rank is drawn
        // slightly smaller than the one above, and the trunk between them is
        // real drawn connective tissue, not implied by indentation.
        const ranked = [...organizers].sort((a, b) => a.sort_order - b.sort_order);
        const owners = ranked.filter(o => o.role === 'owner');
        const others = ranked.filter(o => o.role !== 'owner');

        // "Slightly smaller" as a real ramp: avatar, card width and type all
        // step down together, so rank is legible before a name is read. The
        // faces are roughly three times what they were — with the email, the
        // bundle chip and the nine permission dots gone, the photograph is what
        // the card is for.
        const TIERS = [
          { avatar: 148, card: 208, name: 16.5, meta: 12.5, pad: 14, radius: 22, gap: 22, icon: 15 },
          { avatar: 126, card: 186, name: 15.5, meta: 12,   pad: 13, radius: 20, gap: 20, icon: 14 },
          { avatar: 110, card: 172, name: 14.5, meta: 11.5, pad: 12, radius: 18, gap: 18, icon: 13 },
          { avatar: 94,  card: 158, name: 14,   meta: 11,   pad: 12, radius: 18, gap: 16, icon: 13 },
        ];

        interface Rank {
          id: string;
          label: string;
          note: string;
          hint: string;
          accent: string;
          rows: Organizer[];
        }

        const ranks: Rank[] = [
          {
            id: 'lead',
            label: 'Owner & super admins',
            note: 'Everything, money and team included',
            hint: 'The owner holds the conference outright and is the only person who can hand ownership on. A super admin opens every page, moves money and manages this team; the one thing they cannot do is remove the owner. Both are enforced in the database, by is_conference_owner() and can_manage_team().',
            accent: '#B6871F',
            rows: [...owners, ...others.filter(o => detectBundle(o.permissions) === 'super_admin')],
          },
          {
            id: 'admin',
            label: 'Admins',
            note: 'Every page, financials read-only',
            hint: 'Opens every section and sees financials in full, but cannot change fees, add-ons, vouchers, payout details, or mark an invoice paid. That restriction is enforced by can_write_financials() in the database, not just hidden in this interface.',
            accent: '#1B3828',
            rows: others.filter(o => detectBundle(o.permissions) === 'admin'),
          },
          {
            id: 'custom',
            label: 'Custom access',
            note: 'Only the pages picked for them',
            hint: 'Opens exactly the sections lit up on their card. Section access is a navigation gate in this app, not a database rule. Treat it as "what they are meant to use", not as a security boundary.',
            accent: '#B8844A',
            rows: others.filter(o => detectBundle(o.permissions) === 'custom'),
          },
        ];

        const visibleRanks = ranks.filter(r => r.rows.length > 0);
        const showInvited = pendingInvites.length > 0;
        // The invited rung is always drawn one step smaller than the last real
        // rank, so it reads as the foot of the tree however many ranks exist.
        const invitedTier = TIERS[Math.min(visibleRanks.length, TIERS.length - 1)];

        // ── Trunk: the vertical line between two ranks, with a node on it ───
        const trunk = (accent: string, key: string) => (
          <div key={key} aria-hidden className="flex flex-col items-center" style={{ paddingTop: 4, paddingBottom: 4 }}>
            <span style={{ width: 2, height: 18, backgroundColor: `${accent}55`, borderRadius: 1 }} />
            <span style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: accent, margin: '5px 0' }} />
            <span style={{ width: 2, height: 18, backgroundColor: `${accent}55`, borderRadius: 1 }} />
          </div>
        );

        // ── Rank header + the beam its members hang from ───────────────────
        const rankHeader = (r: { id: string; label: string; note: string; hint: string; accent: string }, count: number) => (
          <>
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 mb-2">
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: r.accent, display: 'inline-block' }} />
              <p className="font-bold text-[12px]" style={{ color: r.accent, fontFamily: OUTFIT, letterSpacing: '0.14em' }}>
                {r.label.toUpperCase()}
              </p>
              <span
                style={{
                  fontSize: TYPE_PX.body, fontWeight: 800, lineHeight: 1,
                  fontFamily: OUTFIT, fontVariantNumeric: 'tabular-nums',
                  color: r.accent,
                }}
              >
                {count}
              </span>
              <span className="text-[11px]" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>· {r.note}</span>
              {/* Informational affordance: HOVER and FOCUS, never click. */}
              <span
                role="note"
                tabIndex={0}
                aria-label={`What ${r.label} means`}
                onMouseEnter={(e) => setTierHint({ id: r.id, text: r.hint, el: e.currentTarget })}
                onMouseLeave={() => window.setTimeout(() => setTierHint(prev => (prev && prev.id === r.id ? null : prev)), 140)}
                onFocus={(e) => setTierHint({ id: r.id, text: r.hint, el: e.currentTarget })}
                onBlur={() => setTierHint(null)}
                className="flex items-center justify-center rounded-full"
                style={{ width: 16, height: 16, border: `1.2px solid ${r.accent}66`, color: r.accent, cursor: 'help', flexShrink: 0 }}
              >
                <Info size={10} strokeWidth={2.6} />
              </span>
            </div>
            {/* The beam. The trunk lands on it and the rank's cards hang below,
                which is what makes this read as a tree rather than a list. */}
            <div
              aria-hidden
              style={{
                height: 2, borderRadius: 1, marginBottom: 18,
                background: `linear-gradient(90deg, transparent, ${r.accent}88 18%, ${r.accent}88 82%, transparent)`,
              }}
            />
          </>
        );

        // Centred wrap, not a grid: the trunk runs down the middle, so a rank's
        // members have to hang symmetrically off it. A grid would left-pack two
        // super admins into the corner of a 1400px row and leave the trunk
        // pointing at nothing. Cards keep their tier width and wrap into as
        // many centred rows as the team needs — one member or thirty.
        const rowStyle = (t: typeof TIERS[number]): React.CSSProperties => ({
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'stretch',
          gap: t.gap,
        });
        // maxWidth 100% is what keeps a 250px card inside a 375px phone: the
        // tree collapses to one card per row instead of scrolling sideways.
        const cardWidth = (t: typeof TIERS[number]): React.CSSProperties => ({
          flex: `0 0 ${t.card}px`,
          maxWidth: '100%',
        });

        // ── One person ─────────────────────────────────────────────────────
        // A face, a name, a crown if they own the place, the role the outside
        // world sees, and a gear. Nothing else. Privileges, the email address,
        // page access and the public-listing switch all live one click away in
        // the member sheet — they were making a portrait gallery read like a
        // permissions audit.
        const renderMember = (org: Organizer, t: typeof TIERS[number], accent: string) => {
          const name = org.profiles?.display_name ?? 'Unknown';
          const initials = name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
          const orgIsOwner = org.role === 'owner';
          // Hidden from the public page: the portrait goes quiet — desaturated
          // and dimmed — and wears a struck-through eye. No pill needed; the
          // picture itself says it, and the switch is in the sheet.
          const hidden = !org.show_on_public;
          // The just-accepted secretariat member (?highlight=<organizer id>).
          // A brief, brighter widening of the SAME accent ring every card
          // already wears — not a new highlight style, the existing one
          // turned up for a moment.
          const isHighlighted = highlightPulse && org.id === highlightOrgId;

          return (
            <div
              key={org.id}
              id={`organizer-${org.id}`}
              className="relative flex flex-col items-center text-center"
              style={{ ...cardWidth(t), padding: t.pad, borderRadius: t.radius }}
            >
              {/* Portrait. The accent ring is the rank, worn rather than
                  labelled — gold for the people who hold the conference,
                  forest for admins, amber for hand-picked access. */}
              {/* The ring lives on the frame, not on the picture: CSS `filter`
                  desaturates an element's own box-shadow too, and a hidden
                  member's rank should still be legible. */}
              <div
                style={{
                  position: 'relative', width: t.avatar, height: t.avatar, borderRadius: 999,
                  boxShadow: isHighlighted
                    ? `0 0 0 5px ${NEU.base}, 0 0 0 11px ${NEU.gold}, 0 0 0 15px ${NEU.gold}55, 0 14px 34px rgba(182,135,31,0.5)`
                    : `0 0 0 5px ${NEU.base}, 0 0 0 8px ${accent}, 0 0 0 9px ${accent}33, 0 12px 30px rgba(27,56,40,0.18)`,
                  transition: 'box-shadow 900ms ease',
                }}
              >
                <ProfileLink userId={org.user_id} name={name} className="flex-shrink-0">
                  {org.profiles?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={org.profiles.avatar_url}
                      alt={name}
                      className="rounded-full object-cover"
                      style={{
                        width: t.avatar, height: t.avatar, display: 'block',
                        outline: '1px solid rgba(0, 0, 0, 0.1)', outlineOffset: -1,
                        filter: hidden ? 'grayscale(1)' : 'none',
                        opacity: hidden ? 0.5 : 1,
                        transitionProperty: 'filter, opacity',
                        transitionDuration: '200ms', transitionTimingFunction: EASE,
                      }}
                    />
                  ) : (
                    <div
                      className="flex items-center justify-center rounded-full font-bold"
                      style={{
                        width: t.avatar, height: t.avatar, fontFamily: OUTFIT,
                        fontSize: Math.round(t.avatar * 0.32),
                        background: orgIsOwner
                          ? 'linear-gradient(150deg, rgba(238,217,138,0.5), rgba(182,135,31,0.28))'
                          : `linear-gradient(150deg, ${accent}26, ${accent}12)`,
                        color: orgIsOwner ? '#7A5A10' : '#1B3828',
                        filter: hidden ? 'grayscale(1)' : 'none',
                        opacity: hidden ? 0.5 : 1,
                      }}
                    >
                      {initials}
                    </div>
                  )}
                </ProfileLink>

                {/* Struck-through eye, bottom-left of the portrait. */}
                {hidden && (
                  <span
                    title={`${name} is hidden from your public conference page`}
                    aria-label="Hidden from the public page"
                    className="absolute flex items-center justify-center rounded-full"
                    style={{
                      left: '4%', bottom: '4%',
                      width: Math.round(t.avatar * 0.30), height: Math.round(t.avatar * 0.30),
                      backgroundColor: '#3C332B', color: '#F4EEDD',
                      boxShadow: `0 0 0 3px ${NEU.base}, 0 3px 10px rgba(27,56,40,0.28)`,
                    }}
                  >
                    <EyeOff size={Math.round(t.avatar * 0.16)} strokeWidth={2.3} />
                  </span>
                )}

                {/* Crown, worn on the portrait rather than beside the name. */}
                {orgIsOwner && (
                  <span
                    aria-label="Owner"
                    title="Owns this conference"
                    className="absolute flex items-center justify-center rounded-full"
                    style={{
                      right: '2%', top: '2%',
                      width: Math.round(t.avatar * 0.30), height: Math.round(t.avatar * 0.30),
                      background: 'linear-gradient(150deg, #F3E2A8, #B6871F)',
                      color: '#3A2A05',
                      boxShadow: `0 0 0 3px ${NEU.base}, 0 4px 12px rgba(182,135,31,0.4)`,
                    }}
                  >
                    <Crown size={Math.round(t.avatar * 0.16)} strokeWidth={2.4} />
                  </span>
                )}

                {/* Gear. Everything that used to crowd this card is behind it. */}
                {canManageTeam && (
                  <button
                    onClick={() => setMemberSheetId(org.id)}
                    aria-label={`Manage ${name}`}
                    title={`Manage ${name}`}
                    className="absolute flex items-center justify-center rounded-full focus:outline-none"
                    style={{
                      right: '2%', bottom: '2%',
                      width: Math.round(t.avatar * 0.30), height: Math.round(t.avatar * 0.30),
                      backgroundColor: '#FFFDF9', color: NEU.inkSoft, border: 'none',
                      boxShadow: `0 0 0 3px ${NEU.base}, 0 3px 10px rgba(27,56,40,0.2)`,
                      cursor: 'pointer',
                      transitionProperty: 'color, background-color, scale',
                      transitionDuration: '140ms', transitionTimingFunction: EASE,
                    }}
                    onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = '#1B3828'; el.style.backgroundColor = '#FFFFFF'; el.style.scale = '1.06'; }}
                    onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = NEU.inkSoft; el.style.backgroundColor = '#FFFDF9'; el.style.scale = '1'; }}
                    onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; }}
                    onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1.06'; }}
                  >
                    <Settings2 size={Math.round(t.avatar * 0.15)} strokeWidth={2.2} />
                  </button>
                )}
              </div>

              <p
                className="font-bold mt-3.5 w-full"
                style={{ color: '#1C1410', fontFamily: OUTFIT, fontSize: t.name, lineHeight: 1.2, textWrap: 'balance' }}
              >
                <ProfileLink userId={org.user_id} name={name}>{name}</ProfileLink>
              </p>

              {/* The role, in the rank's own colour. This is the one thing the
                  outside world sees, so it is the one thing printed here. */}
              <p
                className="w-full mt-1"
                style={{
                  color: org.public_title ? accent : NEU.muted,
                  fontFamily: OUTFIT, fontSize: t.meta,
                  fontWeight: org.public_title ? 700 : 500,
                  letterSpacing: '0.02em', lineHeight: 1.35, textWrap: 'pretty',
                }}
                title={org.public_title ?? undefined}
              >
                {org.public_title ?? (canManageTeam ? 'No role set' : '')}
              </p>
            </div>
          );
        };

        return (
        <div>
          {/* Header: title, one-line purpose, and the "+" that starts the flow */}
          <div className="flex items-start gap-3 mb-1">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-base" style={{ color: '#1C1410', fontFamily: OUTFIT, textWrap: 'balance' }}>
                Organizing Team
              </p>
              <p className="text-sm mt-1" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                {canManageTeam
                  ? 'Your team as a hierarchy: who holds the conference, who can do everything, and who has been given a hand-picked set of pages. Hide anyone from your public page from their card.'
                  : 'Your team as a hierarchy: who holds the conference, who can do everything, and who has been given a hand-picked set of pages.'}
              </p>
            </div>
            {canManageTeam && (
              <button
                onClick={openInviteFlow}
                aria-label="Invite someone to the organizing team"
                className="flex items-center justify-center rounded-2xl flex-shrink-0 focus:outline-none"
                style={{
                  width: 44, height: 44, backgroundColor: '#1B3828', color: '#EED98A', border: 'none',
                  boxShadow: '0 2px 6px rgba(27,56,40,0.22)', cursor: 'pointer',
                  transitionProperty: 'background-color, scale, box-shadow',
                  transitionDuration: '160ms', transitionTimingFunction: EASE,
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
                onMouseLeave={(e) => { const t = e.currentTarget as HTMLElement; t.style.backgroundColor = '#1B3828'; t.style.scale = '1'; }}
                onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; }}
                onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
              >
                <Plus size={20} strokeWidth={2.6} />
              </button>
            )}
          </div>

          {/* Team shape at a glance — tabular so it does not jitter as members
              move between ranks. */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-4 mb-6">
            {visibleRanks.map(r => (
              <span key={r.id} className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: r.accent }}>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: r.accent, display: 'inline-block' }} />
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{r.rows.length}</span>
                {r.label.toUpperCase()}
              </span>
            ))}
            {showInvited && (
              <span className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: NEU.inkSoft }}>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, border: '1.5px dashed #B6871F', display: 'inline-block' }} />
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>{pendingInvites.length}</span>
                INVITED
              </span>
            )}
          </div>

          {organizers.length === 0 && !showInvited && (
            <p className="text-sm py-2" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>No team members yet.</p>
          )}

          {/* ── The tree ───────────────────────────────────────────────────── */}
          {visibleRanks.map((r, i) => (
            <div key={r.id}>
              {i > 0 && trunk(r.accent, `trunk-${r.id}`)}
              {rankHeader(r, r.rows.length)}
              <div style={rowStyle(TIERS[Math.min(i, TIERS.length - 1)])}>
                {r.rows.map(o => renderMember(o, TIERS[Math.min(i, TIERS.length - 1)], r.accent))}
              </div>
            </div>
          ))}

          {/* ── Invited: the bottom rung. Not on the team yet, so dashed. ──── */}
          {showInvited && (
            <div>
              {visibleRanks.length > 0 && trunk('#B6871F', 'trunk-invited')}
              {rankHeader(
                {
                  id: 'invited',
                  label: 'Invited',
                  note: 'Privileges and role already chosen, applied the moment they accept',
                  hint: 'These people have been sent an invitation. It reaches them by email and, if the address already has a Gavelling account, it also appears on their profile at My Conferences for them to accept or decline. Nothing is created on the team until they do.',
                  accent: '#B6871F',
                },
                pendingInvites.length,
              )}
              <div style={rowStyle(invitedTier)}>
                {pendingInvites.map(inv => {
                  const invBundle = (inv.bundle ?? 'custom') as BundleId;
                  const invSections = grantedSectionCount(inv.permissions);
                  return (
                    <div
                      key={inv.id}
                      className="relative flex flex-col items-center text-center"
                      style={{
                        ...cardWidth(invitedTier),
                        backgroundColor: 'rgba(255,253,249,0.6)',
                        borderRadius: invitedTier.radius,
                        border: '1.5px dashed rgba(182,135,31,0.45)',
                        padding: invitedTier.pad,
                      }}
                    >
                      {canManageTeam && (
                        <button
                          onClick={() => handleRevokeInvite(inv)}
                          disabled={revokingInviteId === inv.id}
                          aria-label={`Revoke invite to ${inv.email}`}
                          title={`Revoke invite to ${inv.email}`}
                          className="absolute flex items-center justify-center rounded-full focus:outline-none"
                          style={{
                            top: 4, right: 4, width: 40, height: 40,
                            color: NEU.inkSoft, background: 'transparent', border: 'none',
                            opacity: revokingInviteId === inv.id ? 0.5 : 1,
                            cursor: revokingInviteId === inv.id ? 'default' : 'pointer',
                            transitionProperty: 'color, background-color', transitionDuration: '140ms',
                          }}
                          onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = '#8B2020'; el.style.backgroundColor = 'rgba(139,32,32,0.08)'; }}
                          onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.color = NEU.inkSoft; el.style.backgroundColor = 'transparent'; }}
                        >
                          <X size={15} />
                        </button>
                      )}

                      <div
                        className="flex items-center justify-center rounded-full"
                        style={{
                          width: invitedTier.avatar, height: invitedTier.avatar,
                          backgroundColor: 'rgba(182,135,31,0.10)',
                          boxShadow: '0 0 0 3px #FFFDF9, 0 0 0 4.5px rgba(182,135,31,0.24)',
                        }}
                      >
                        <MailIcon size={Math.round(invitedTier.avatar * 0.36)} style={{ color: '#8A6614' }} />
                      </div>

                      <p
                        className="font-semibold mt-2.5 w-full [overflow-wrap:anywhere]"
                        style={{ color: '#1C1410', fontFamily: OUTFIT, fontSize: invitedTier.name }}
                        title={inv.email}
                      >
                        {inv.email}
                      </p>
                      <p
                        className="w-full [overflow-wrap:anywhere] mt-0.5"
                        style={{ color: inv.public_title ? '#8A6614' : NEU.inkSoft, fontFamily: OUTFIT, fontSize: invitedTier.meta, fontWeight: inv.public_title ? 700 : 400 }}
                      >
                        {inv.public_title ?? 'No role set'}
                      </p>
                      <p
                        className="w-full [overflow-wrap:anywhere]"
                        style={{ color: NEU.inkSoft, fontFamily: OUTFIT, fontSize: invitedTier.meta - 0.5, fontVariantNumeric: 'tabular-nums' }}
                      >
                        {bundleLabel(invBundle)}
                        {invBundle === 'custom' && ` · ${invSections} section${invSections === 1 ? '' : 's'}`}
                      </p>

                      <span
                        className="mt-2.5 inline-flex items-center gap-1"
                        style={{
                          fontSize: TYPE_PX.hint, fontWeight: 700, fontFamily: OUTFIT, color: '#7A5A10',
                        }}
                      >
                        <Clock size={14} strokeWidth={2.2} aria-hidden />
                        Awaiting reply
                      </span>
                      <p
                        className="mt-1.5"
                        style={{ color: NEU.inkSoft, fontFamily: OUTFIT, fontSize: invitedTier.meta - 1, fontVariantNumeric: 'tabular-nums' }}
                      >
                        invited {new Date(inv.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Running it alone. Offered only to a team that IS one person, and
              only to someone who could invite if they wanted to: it is the
              alternative to the invite button above, never a shortcut past it.
              Once ticked it stays visible so it can be un-ticked, which is the
              only place that is possible. */}
          {canManageTeam && ((organizers.length <= 1 && pendingInvites.length === 0) || !!conference?.solo_secretariat_ack_at) && (
            <div className="mt-6 rounded-2xl px-4 py-3.5" style={{ backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!conference?.solo_secretariat_ack_at}
                  disabled={soloSaving}
                  onChange={(e) => { void setSoloSecretariat(e.target.checked); }}
                  style={{ marginTop: 2, width: 16, height: 16, accentColor: '#1B3828', cursor: soloSaving ? 'default' : 'pointer', flexShrink: 0 }}
                />
                <span>
                  <span className="block font-semibold text-sm" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                    I&apos;m running this conference on my own
                  </span>
                  <span className="block text-xs mt-1" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, lineHeight: 1.55, textWrap: 'pretty' }}>
                    Plenty of conferences are a one person job. Ticking this counts the
                    secretariat step as done toward your blue checkmark. You can still
                    invite people later, and untick it any time.
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* Honest footnote. Section access is a navigation gate; the two
              capabilities below it are real database rules. Saying so here is
              cheaper than someone assuming otherwise. */}
          <p className="text-xs mt-5" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty', lineHeight: 1.55 }}>
            Section access decides which pages a member can open. The team and money
            capabilities go further: managing this team and changing financial details
            are both refused by the database, not merely hidden here.
          </p>
        </div>
        );
      })()}

      {activeTab === 'payments' && (() => {
        const ready = conferencePaymentsReady(view);
        const note = (view.external_payment_note ?? '').trim().toLowerCase();
        const method = !ready ? 'Not set up yet'
          : view.platform_collects || view.payment_method === 'stripe' ? 'Card payments'
          : !view.external_payment_url && note.startsWith('this conference is free') ? 'It is free'
          : view.manual_kind === 'qr' ? 'Payment QR code'
          : view.manual_kind === 'phone' ? 'Phone number'
          : view.manual_kind === 'bank' ? 'Bank transfer'
          : view.manual_kind === 'in_person' ? 'In-person payment'
          : 'Payment link';
        const fin = `/manage/${view.slug}/financials`;
        const doors: { emoji: string; icon: LucideIcon; label: string; desc: string; href: string }[] = [
          { emoji: 'Receipt', icon: ReceiptText, label: 'Registration fee', desc: 'A fee on top of the ticket, if you charge one.', href: `${fin}?open=fee` },
          { emoji: 'Wrapped gift', icon: Gift, label: 'Add-ons', desc: 'Extras people buy with their ticket.', href: `${fin}?open=addons` },
          { emoji: 'Ticket', icon: Ticket, label: 'Vouchers', desc: 'Discount codes.', href: `${fin}?open=vouchers` },
          { emoji: 'Heart with ribbon', icon: HandHeart, label: 'Financial aid', desc: 'The aid form and the requests waiting.', href: `${fin}/aid` },
        ];
        return (
          <div className="flex flex-col gap-5">
            <SectionHead emoji="Credit card" icon={CreditCard} tint={TINT_GOLD_BG}
              title="Payments"
              line="Money lives in Financials. Prices live with each role, under Applications."
              focal={
                <span style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: 'clamp(24px, 2.8vw, 34px)', fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.05, color: ready ? '#1B3828' : '#8A6614', overflowWrap: 'anywhere' }}>
                  {method}
                </span>
              }
            />
            <Group title="How People Pay" emoji="Money bag" icon={CreditCard} tint={TINT_GOLD_BG}>
              <Row
                label={<span className="inline-flex items-center gap-2.5"><EmojiDisc emoji="Credit card" icon={CreditCard} size={32} tint={TINT_GOLD_BG} />Payment method</span>}
                align="end"
                on={ready}
                need={!ready}
                desc={ready ? method : 'Set this up when you want to take payments.'}
              >
                {/* "How it works" (prompt 136): only the How Payments Work step, in its own pop-up. */}
                <span className="inline-flex items-center gap-2 flex-wrap justify-end">
                  <a href={`${fin}?open=how-payments`} className="gv-st-btn gv-st-outline">How it works</a>
                  <a href={`${fin}?open=payment`} className="gv-st-btn gv-st-forest">
                    {ready ? 'Change' : 'Set up payments'}<ChevronRightIcon size={16} strokeWidth={2.4} aria-hidden />
                  </a>
                </span>
              </Row>
              <Row
                label={<span className="inline-flex items-center gap-2.5"><EmojiDisc emoji="Coin" icon={Coins} size={32} tint={TINT_GOLD_BG} />Currency</span>}
                align="end"
                desc={`${view.fee_currency} · ${findCurrency(view.fee_currency)?.name ?? view.fee_currency}`}
              >
                <a href={`${fin}?open=currency`} className="gv-st-btn gv-st-outline">
                  Change<ChevronRightIcon size={16} strokeWidth={2.4} aria-hidden />
                </a>
              </Row>
              {doors.map(d => (
                <Row
                  key={d.label}
                  align="end"
                  label={<span className="inline-flex items-center gap-2.5"><EmojiDisc emoji={d.emoji} icon={d.icon} size={32} tint={TINT_GOLD_BG} />{d.label}</span>}
                  desc={d.desc}
                >
                  <a href={d.href} className="gv-st-btn gv-st-outline">
                    Open<ChevronRightIcon size={16} strokeWidth={2.4} aria-hidden />
                  </a>
                </Row>
              ))}
              <Row
                align="end"
                label={<span className="inline-flex items-center gap-2.5"><EmojiDisc emoji="Spiral calendar" icon={CalendarDays} size={32} tint={TINT_GREEN_BG} />Prices for each role</span>}
                desc="Set in each role under Applications, with prices by date."
              >
                <button type="button" onClick={() => openSection('applications')} className="gv-st-btn gv-st-outline">
                  Applications<ChevronRightIcon size={16} strokeWidth={2.4} aria-hidden />
                </button>
              </Row>
            </Group>
          </div>
        );
      })()}

      {activeTab === 'awards' && <AwardsSettings conference={conference} />}
      </div>
      </SettingsShell>

      {/* Drag-to-fit crop step, flattens the chosen framing into a square
          transparent PNG, then hands off to the existing upload path. */}
      {logoCropFile && (
        <LogoCropModal
          file={logoCropFile}
          onCancel={() => setLogoCropFile(null)}
          onSave={(blob) => {
            setLogoCropFile(null);
            handleLogoUpload(new File([blob], 'logo.png', { type: blob.type || 'image/png' }));
          }}
        />
      )}

      {/* ── Bundle menu ──────────────────────────────────────────────────────
          Portaled at fixed viewport coordinates and edge-flipping, so a member
          near the bottom of a long team list is never clipped by the settings
          card's rounded overflow (AGENTS.md: never un-clip by loosening a
          shared card's overflow). */}
      {bundleMenuFor && bundleMenuPos && (
        <Portal>
          <div
            data-bundle-menu
            role="menu"
            aria-label="Choose a privilege bundle"
            style={{
              position: 'fixed', left: bundleMenuPos.left, top: bundleMenuPos.top,
              // Above the member sheet (130), because the trigger now lives
              // INSIDE that sheet. At 120 the menu painted behind the sheet's
              // scrim and every click meant to pick a bundle landed on the
              // overlay instead — which closed the sheet.
              width: 276, zIndex: 140,
              backgroundColor: '#FFFDF9', border: '1.5px solid #D8CDB6', borderRadius: 18,
              boxShadow: '0 12px 34px rgba(27,56,40,0.18), 0 2px 6px rgba(27,56,40,0.08)',
              padding: 8,
            }}
          >
            {BUNDLES.map(b => {
              const target = organizers.find(o => o.id === bundleMenuFor.orgId);
              const active = detectBundle(target?.permissions) === b.id;
              const blocked = b.id === 'super_admin' && !canGrantSuperAdmin;
              return (
                <button
                  key={b.id}
                  role="menuitemradio"
                  aria-checked={active}
                  disabled={blocked}
                  onClick={() => { if (!blocked) setOrgBundle(bundleMenuFor.orgId, b.id); }}
                  title={blocked ? 'Only the conference owner can grant super admin.' : undefined}
                  className="w-full text-left rounded-xl focus:outline-none"
                  style={{
                    display: 'block', padding: '10px 12px', marginBottom: 2,
                    fontFamily: OUTFIT, border: 'none',
                    backgroundColor: active ? 'rgba(27,56,40,0.09)' : 'transparent',
                    cursor: blocked ? 'not-allowed' : 'pointer',
                    opacity: blocked ? 0.45 : 1,
                    transitionProperty: 'background-color', transitionDuration: '120ms',
                  }}
                  onMouseEnter={(e) => { if (!blocked && !active) (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.05)'; }}
                  onMouseLeave={(e) => { if (!active) (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                >
                  <span className="flex items-center gap-1.5" style={{ fontSize: TYPE_PX.hint, fontWeight: 800, color: '#1C1410' }}>
                    {b.label}
                    {active && <Check size={13} strokeWidth={3} style={{ color: '#1B3828' }} />}
                  </span>
                  <span className="block mt-0.5" style={{ fontSize: 11, color: NEU.inkSoft, lineHeight: 1.45, textWrap: 'pretty' }}>
                    {b.summary}
                  </span>
                </button>
              );
            })}
          </div>
        </Portal>
      )}

      {/* ── Tier explainer, revealed on HOVER/FOCUS, never on click ───────── */}
      {tierHint && tierHintPos && (
        <Portal>
          <div
            role="tooltip"
            onMouseEnter={() => setTierHint(tierHint)}
            onMouseLeave={() => setTierHint(null)}
            style={{
              position: 'fixed', left: tierHintPos.left, top: tierHintPos.top,
              width: 272, zIndex: 120,
              backgroundColor: '#1B3828', color: '#F4EEDD', borderRadius: 14,
              boxShadow: '0 12px 30px rgba(27,56,40,0.28)',
              padding: '11px 13px', fontFamily: OUTFIT, fontSize: 11.5,
              lineHeight: 1.55, textWrap: 'pretty',
            }}
          >
            {tierHint.text}
          </div>
        </Portal>
      )}

      {/* ── Invite flow: email → role → privileges ────────────────────────── */}
      {inviteOpen && (
        <Portal>
          <div
            className="fixed inset-0 flex items-center justify-center px-4"
            style={{ zIndex: 130, backgroundColor: 'rgba(28,20,16,0.42)', backdropFilter: 'blur(3px)' }}
            onMouseDown={(e) => { if (e.target === e.currentTarget && !inviting) setInviteOpen(false); }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Invite a team member"
              className="w-full"
              style={{
                maxWidth: 520, maxHeight: '86vh', overflowY: 'auto',
                backgroundColor: '#FAF8F3', border: '1.5px solid #D8CDB6', borderRadius: 24,
                boxShadow: '0 26px 70px rgba(27,56,40,0.30)', padding: 24,
              }}
            >
              {/* Step rail */}
              <div className="flex items-center gap-2 mb-5">
                {([1, 2, 3] as const).map(n => (
                  <span
                    key={n}
                    aria-hidden
                    style={{
                      height: 4, flex: 1, borderRadius: 2,
                      backgroundColor: n <= inviteStep ? '#1B3828' : '#DDD4C0',
                      transitionProperty: 'background-color', transitionDuration: '220ms',
                      transitionTimingFunction: EASE,
                    }}
                  />
                ))}
              </div>

              <p className="font-bold text-[12px] mb-1" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, letterSpacing: '0.14em' }}>
                STEP {inviteStep} OF 3
              </p>

              {inviteStep === 1 && (
                <>
                  <h3 className="font-black text-xl mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT, textWrap: 'balance' }}>
                    Who are you adding?
                  </h3>
                  <p className="text-sm mb-4" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                    They get an emailed link, and it also lands on their Gavelling profile if they
                    already have an account. Either way they join the team the moment they accept.
                  </p>
                  <label htmlFor="org-invite-email" className="block font-semibold text-sm mb-2" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                    Email address
                  </label>
                  <input
                    id="org-invite-email"
                    type="email"
                    autoFocus
                    value={inviteEmail}
                    onChange={(e) => { setInviteEmail(e.target.value); setInviteError(''); }}
                    onKeyDown={(e) => { if (e.key === 'Enter' && inviteEmail.trim()) setInviteStep(2); }}
                    placeholder="colleague@example.com"
                    style={{ ...inputStyle, width: '100%' }}
                    onFocus={fgInput}
                    onBlur={bgInput}
                  />

                  {/* Asked for here, at the moment of adding, rather than left
                      as a blank on the team page for somebody to remember. It
                      is the public-facing title, not a privilege — privileges
                      are the next two steps. */}
                  <label htmlFor="org-invite-title" className="block font-semibold text-sm mt-4 mb-2" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                    Role they will be representing
                  </label>
                  <input
                    id="org-invite-title"
                    type="text"
                    value={invitePublicTitle}
                    onChange={(e) => setInvitePublicTitle(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && inviteEmail.trim()) setInviteStep(2); }}
                    placeholder="e.g. Secretary-General"
                    maxLength={80}
                    style={{ ...inputStyle, width: '100%' }}
                    onFocus={fgInput}
                    onBlur={bgInput}
                  />
                  <p className="text-xs mt-2" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty', lineHeight: 1.5 }}>
                    This is the title shown beside their photo on your public conference page. They
                    are listed publicly by default, and you can hide anyone from their card on the team
                    page. It has nothing to do with what they can open in this dashboard.
                  </p>
                </>
              )}

              {inviteStep === 2 && (
                <>
                  <h3 className="font-black text-xl mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT, textWrap: 'balance' }}>
                    What is their role?
                  </h3>
                  <p className="text-sm mb-4" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                    Inviting {inviteEmail.trim() || 'them'}
                    {invitePublicTitle.trim() ? ` as ${invitePublicTitle.trim()}` : ''}. This is what
                    they can do in the dashboard, which is a separate question from their title.
                  </p>
                  <div className="flex flex-col gap-2">
                    {BUNDLES.map(b => {
                      const active = inviteBundle === b.id;
                      const blocked = b.id === 'super_admin' && !canGrantSuperAdmin;
                      return (
                        <button
                          key={b.id}
                          onClick={() => { if (!blocked) setInviteBundle(b.id); }}
                          disabled={blocked}
                          aria-pressed={active}
                          title={blocked ? 'Only the conference owner can grant super admin.' : undefined}
                          className="text-left rounded-2xl focus:outline-none gv-lift"
                          style={{
                            padding: 14, fontFamily: OUTFIT,
                            backgroundColor: active ? 'rgba(27,56,40,0.08)' : '#FFFDF9',
                            border: active ? '1.5px solid rgba(27,56,40,0.42)' : '1.5px solid #E4DAC4',
                            cursor: blocked ? 'not-allowed' : 'pointer',
                            opacity: blocked ? 0.5 : 1,
                            transitionProperty: 'background-color, border-color, scale, box-shadow, transform',
                            transitionDuration: '150ms', transitionTimingFunction: EASE,
                          }}
                          onMouseDown={(e) => { if (!blocked) (e.currentTarget as HTMLElement).style.scale = '0.99'; }}
                          onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                        >
                          <span className="flex items-center gap-2" style={{ fontSize: TYPE_PX.hint, fontWeight: 800, color: '#1C1410' }}>
                            {b.label}
                            {active && <Check size={14} strokeWidth={3} style={{ color: '#1B3828' }} />}
                          </span>
                          <span className="block mt-1" style={{ fontSize: TYPE_PX.hint, color: NEU.inkSoft, lineHeight: 1.5, textWrap: 'pretty' }}>
                            {b.summary}
                          </span>
                          {b.caveat && (
                            <span className="block mt-1" style={{ fontSize: 11.5, color: '#8A6614', lineHeight: 1.45 }}>
                              {b.caveat}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {inviteStep === 3 && (
                <>
                  <h3 className="font-black text-xl mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT, textWrap: 'balance' }}>
                    {inviteBundle === 'custom' ? 'Which pages can they open?' : 'This is what they get'}
                  </h3>
                  <p className="text-sm mb-4" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                    {inviteBundle === 'custom'
                      ? 'Pick the sections. Each icon is the page it unlocks in the sidebar.'
                      : 'The privileges below are stored on the invite and applied the moment they accept.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ORGANIZER_SECTIONS.map(s => {
                      const previewPerms = bundlePermissions(inviteBundle, inviteCustomPerms);
                      const on = previewPerms[s.key] === true;
                      const interactive = inviteBundle === 'custom';
                      const Icon = s.icon;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          disabled={!interactive}
                          aria-pressed={on}
                          title={`${s.label}: ${s.blurb}`}
                          onClick={interactive ? () => setInviteCustomPerms(prev => {
                            const next = { ...prev, [s.key]: !prev[s.key] };
                            if (!next[s.key]) delete next[s.key];
                            return next;
                          }) : undefined}
                          className="flex items-center gap-1.5 rounded-xl focus:outline-none"
                          style={{
                            minHeight: 40, padding: '9px 12px', fontFamily: OUTFIT,
                            fontSize: TYPE_PX.hint, fontWeight: 700,
                            color: on ? '#1B3828' : NEU.inkSoft,
                            backgroundColor: on ? 'rgba(27,56,40,0.10)' : 'transparent',
                            border: on ? '1.5px solid rgba(27,56,40,0.30)' : '1.5px dashed #D8CDB6',
                            opacity: on ? 1 : 0.72,
                            cursor: interactive ? 'pointer' : 'default',
                            transitionProperty: 'background-color, border-color, color, opacity, scale',
                            transitionDuration: '140ms', transitionTimingFunction: EASE,
                          }}
                          onMouseDown={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; } : undefined}
                          onMouseUp={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                          onMouseLeave={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                        >
                          <Icon size={14} strokeWidth={2.2} />
                          {s.label}
                        </button>
                      );
                    })}
                  </div>

                  {inviteBundle === 'admin' && (
                    <p className="text-xs mt-3 rounded-xl px-3 py-2.5" style={{ color: '#7A5A10', backgroundColor: 'rgba(182,135,31,0.12)', border: '1px solid rgba(182,135,31,0.32)', fontFamily: OUTFIT, lineHeight: 1.5, textWrap: 'pretty' }}>
                      Financials open in full but are read-only: no fee, add-on, voucher, payout or
                      invoice change. The database refuses those writes, so it holds even outside
                      this interface.
                    </p>
                  )}
                  {inviteBundle === 'super_admin' && (
                    <p className="text-xs mt-3 rounded-xl px-3 py-2.5" style={{ color: '#1B3828', backgroundColor: 'rgba(27,56,40,0.08)', border: '1px solid rgba(27,56,40,0.24)', fontFamily: OUTFIT, lineHeight: 1.5, textWrap: 'pretty' }}>
                      Full control, including money and this team page. They will not be able to
                      remove you as owner.
                    </p>
                  )}
                  {inviteBundle === 'custom' && Object.values(bundlePermissions('custom', inviteCustomPerms)).every(v => v !== true) && (
                    <p className="text-xs mt-3" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>
                      Nothing picked yet. They would join able to see the dashboard and nothing else.
                    </p>
                  )}
                </>
              )}

              {inviteError && (
                <p className="text-xs mt-3 rounded-lg px-3 py-2" style={{ color: '#8B2020', backgroundColor: 'rgba(139,32,32,0.08)', border: '1px solid rgba(139,32,32,0.22)', fontFamily: OUTFIT }}>
                  {inviteError}
                </p>
              )}

              {/* Footer */}
              <div className="flex items-center gap-2 mt-6">
                <button
                  onClick={() => { if (inviteStep === 1) setInviteOpen(false); else setInviteStep((inviteStep - 1) as 1 | 2); }}
                  disabled={inviting}
                  className="flex items-center gap-1.5 rounded-xl focus:outline-none gv-lift"
                  style={{
                    minHeight: 40, padding: '0 14px', fontFamily: OUTFIT, fontSize: TYPE_PX.hint, fontWeight: 700,
                    color: NEU.inkSoft, background: 'transparent', border: '1.5px solid #DDD4C0',
                    opacity: inviting ? 0.5 : 1,
                    transitionProperty: 'color, border-color, box-shadow, transform', transitionDuration: '140ms',
                  }}
                >
                  {inviteStep === 1 ? <X size={14} /> : <ArrowLeft size={14} />}
                  {inviteStep === 1 ? 'Cancel' : 'Back'}
                </button>
                <div className="flex-1" />
                {inviteStep < 3 ? (
                  <button
                    onClick={() => setInviteStep((inviteStep + 1) as 2 | 3)}
                    disabled={inviteStep === 1 && !inviteEmail.trim()}
                    className="rounded-xl focus:outline-none gv-lift"
                    style={{
                      minHeight: 40, padding: '0 18px', fontFamily: OUTFIT, fontSize: TYPE_PX.hint, fontWeight: 800,
                      letterSpacing: 0, border: 'none',
                      backgroundColor: (inviteStep === 1 && !inviteEmail.trim()) ? '#DDD4C0' : '#1B3828',
                      color: (inviteStep === 1 && !inviteEmail.trim()) ? NEU.inkSoft : '#EED98A',
                      cursor: (inviteStep === 1 && !inviteEmail.trim()) ? 'default' : 'pointer',
                      transitionProperty: 'background-color, scale, box-shadow, transform', transitionDuration: '150ms',
                      transitionTimingFunction: EASE,
                    }}
                    onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; }}
                    onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                  >
                    Next
                  </button>
                ) : (
                  <button
                    onClick={handleInvite}
                    disabled={inviting || !inviteEmail.trim()}
                    className="rounded-xl focus:outline-none gv-lift"
                    style={{
                      minHeight: 40, padding: '0 18px', fontFamily: OUTFIT, fontSize: TYPE_PX.hint, fontWeight: 800,
                      letterSpacing: 0, border: 'none',
                      backgroundColor: (inviting || !inviteEmail.trim()) ? '#DDD4C0' : '#1B3828',
                      color: (inviting || !inviteEmail.trim()) ? NEU.inkSoft : '#EED98A',
                      cursor: (inviting || !inviteEmail.trim()) ? 'default' : 'pointer',
                      transitionProperty: 'background-color, scale, box-shadow, transform', transitionDuration: '150ms',
                      transitionTimingFunction: EASE,
                    }}
                    onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; }}
                    onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                  >
                    {inviting ? 'Sending…' : 'Send invite'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </Portal>
      )}
      {/* ── Member sheet ─────────────────────────────────────────────────────
          Everything that would otherwise crowd a node of the tree: the public
          listing switch, the public-facing role, page access, public-page order
          and removal. One member at a time, so the tree stays a tree. */}
      {memberSheetId && (() => {
        const org = organizers.find(o => o.id === memberSheetId);
        // The row can vanish underneath this sheet (a co-chair removed them, a
        // failed write re-read the truth). Close rather than render a ghost.
        if (!org) return null;
        // `organizers` is kept in sort_order order by loadOrganizers and by
        // handleMoveOrganizer's normalisation, so this index is the one
        // handleMoveOrganizer expects.
        const idx = organizers.findIndex(o => o.id === org.id);
        const name = org.profiles?.display_name ?? 'Unknown';
        const initials = name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
        const orgIsOwner = org.role === 'owner';
        const perms = org.permissions ?? {};
        const bundle = detectBundle(perms);
        const readOnlyMoney = financialsAreReadOnly(perms);
        const editable = canManageTeam && !orgIsOwner;
        const close = () => setMemberSheetId(null);

        const groupHeading = (text: string) => (
          <p className="font-bold text-[12px] mb-2" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, letterSpacing: '0.14em' }}>
            {text}
          </p>
        );

        return (
          <Portal>
            <div
              className="fixed inset-0 flex items-center justify-center px-4"
              style={{ zIndex: 130, backgroundColor: 'rgba(28,20,16,0.42)', backdropFilter: 'blur(3px)' }}
              onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Manage ${name}`}
                className="w-full"
                style={{
                  maxWidth: 520, maxHeight: '86vh', overflowY: 'auto',
                  backgroundColor: '#FAF8F3', border: '1.5px solid #D8CDB6', borderRadius: 24,
                  boxShadow: '0 26px 70px rgba(27,56,40,0.30)', padding: 24,
                }}
              >
                {/* Identity */}
                <div className="flex items-center gap-3.5">
                  {org.profiles?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={org.profiles.avatar_url}
                      alt={name}
                      className="rounded-full object-cover flex-shrink-0"
                      style={{ width: 52, height: 52, outline: '1px solid rgba(0, 0, 0, 0.1)', outlineOffset: -1 }}
                    />
                  ) : (
                    <div
                      className="flex items-center justify-center rounded-full font-bold flex-shrink-0"
                      style={{
                        width: 52, height: 52, fontFamily: OUTFIT, fontSize: TYPE_PX.card,
                        backgroundColor: orgIsOwner ? 'rgba(182,135,31,0.16)' : 'rgba(27,56,40,0.10)',
                        color: orgIsOwner ? '#7A5A10' : '#1B3828',
                      }}
                    >
                      {initials}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-lg [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: OUTFIT, textWrap: 'balance' }}>
                      {name}
                      {orgIsOwner && <Crown size={15} className="inline-block ml-1.5 -mt-1" style={{ color: '#B6871F' }} aria-label="Owner" />}
                    </p>
                    <p className="text-xs [overflow-wrap:anywhere]" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>
                      {org.profiles?.email ?? ''}
                    </p>
                  </div>
                  <button
                    onClick={close}
                    aria-label="Close"
                    className="flex items-center justify-center rounded-full focus:outline-none flex-shrink-0"
                    style={{
                      width: 40, height: 40, color: NEU.inkSoft, background: 'transparent',
                      border: 'none', cursor: 'pointer',
                      transitionProperty: 'color, background-color', transitionDuration: '140ms',
                    }}
                    onMouseEnter={(e) => { const t = e.currentTarget as HTMLElement; t.style.color = '#1C1410'; t.style.backgroundColor = 'rgba(27,56,40,0.07)'; }}
                    onMouseLeave={(e) => { const t = e.currentTarget as HTMLElement; t.style.color = NEU.inkSoft; t.style.backgroundColor = 'transparent'; }}
                  >
                    <X size={17} />
                  </button>
                </div>

                {/* ── Public page ─────────────────────────────────────────── */}
                <div className="mt-6 pt-5" style={{ borderTop: '1px solid #E4DAC4' }}>
                  {groupHeading('PUBLIC CONFERENCE PAGE')}
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                        Show {name.split(' ')[0]} on the public page
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty', lineHeight: 1.5 }}>
                        Team members are listed publicly by default, with photo, name and role.
                      </p>
                    </div>
                    <span className="flex-shrink-0">
                      <PillToggle
                        value={org.show_on_public}
                        onChange={() => toggleOrganizerPublic(org.id)}
                        size="md"
                        disabled={!canManageTeam}
                      />
                    </span>
                  </div>

                  <label
                    htmlFor="member-public-title"
                    className="block font-semibold text-sm mt-4 mb-2"
                    style={{ color: '#1C1410', fontFamily: OUTFIT }}
                  >
                    Role they represent
                  </label>
                  <input
                    id="member-public-title"
                    type="text"
                    // Keyed on the member so switching rows re-seeds the field.
                    key={`title-${org.id}`}
                    defaultValue={org.public_title ?? ''}
                    placeholder="e.g. Secretary-General"
                    maxLength={80}
                    disabled={!canManageTeam}
                    aria-label={`Public role for ${name}`}
                    onFocus={fgInput}
                    onBlur={(e) => { bgInput(e); setOrganizerTitle(org.id, e.target.value); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }}
                    style={{ ...inputStyle, width: '100%', opacity: canManageTeam ? 1 : 0.6 }}
                  />

                  {canManageTeam && organizers.length > 1 && (
                    <div className="flex items-center gap-2 mt-4">
                      <p className="text-xs flex-1" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                        Position {idx + 1} of {organizers.length} in the public listing order.
                      </p>
                      <button
                        onClick={() => handleMoveOrganizer(idx, -1)}
                        disabled={idx <= 0}
                        aria-label={`Move ${name} earlier on the public page`}
                        className="flex items-center justify-center rounded-xl focus:outline-none flex-shrink-0 gv-lift"
                        style={{
                          width: 40, height: 40, color: NEU.inkSoft, background: 'transparent',
                          border: '1.5px solid #DDD4C0',
                          cursor: idx <= 0 ? 'default' : 'pointer', opacity: idx <= 0 ? 0.35 : 1,
                          transitionProperty: 'color, border-color, box-shadow, transform', transitionDuration: '140ms',
                        }}
                        onMouseEnter={(e) => { if (idx > 0) (e.currentTarget as HTMLElement).style.color = '#1B3828'; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.inkSoft; }}
                      >
                        <ArrowUp size={15} strokeWidth={2.4} />
                      </button>
                      <button
                        onClick={() => handleMoveOrganizer(idx, 1)}
                        disabled={idx >= organizers.length - 1}
                        aria-label={`Move ${name} later on the public page`}
                        className="flex items-center justify-center rounded-xl focus:outline-none flex-shrink-0 gv-lift"
                        style={{
                          width: 40, height: 40, color: NEU.inkSoft, background: 'transparent',
                          border: '1.5px solid #DDD4C0',
                          cursor: idx >= organizers.length - 1 ? 'default' : 'pointer',
                          opacity: idx >= organizers.length - 1 ? 0.35 : 1,
                          transitionProperty: 'color, border-color, box-shadow, transform', transitionDuration: '140ms',
                        }}
                        onMouseEnter={(e) => { if (idx < organizers.length - 1) (e.currentTarget as HTMLElement).style.color = '#1B3828'; }}
                        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = NEU.inkSoft; }}
                      >
                        <ArrowDown size={15} strokeWidth={2.4} />
                      </button>
                    </div>
                  )}
                </div>

                {/* ── Privileges ──────────────────────────────────────────── */}
                <div className="mt-6 pt-5" style={{ borderTop: '1px solid #E4DAC4' }}>
                  {groupHeading('WHAT THEY CAN OPEN')}
                  {orgIsOwner ? (
                    <p className="text-sm" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty', lineHeight: 1.55 }}>
                      The owner opens every page and can do everything, including handing ownership
                      on. That is enforced by is_conference_owner() in the database and is not a
                      bundle anyone can pick from a menu.
                    </p>
                  ) : (
                    <>
                      {/* The bundle picker lives here now. It used to be a chip
                          on the card, back when the card was a permissions
                          summary; the card is a portrait now, and this is where
                          privileges are. */}
                      <div className="flex items-center flex-wrap gap-2 mb-3">
                        {editable ? (
                          <button
                            onClick={(e) => {
                              const el = e.currentTarget;
                              setBundleMenuFor(prev => (prev?.orgId === org.id ? null : { orgId: org.id, el }));
                            }}
                            aria-haspopup="menu"
                            aria-expanded={bundleMenuFor?.orgId === org.id}
                            className="flex items-center gap-1.5 focus:outline-none gv-lift"
                            style={{
                              minHeight: 38, padding: '9px 14px', borderRadius: 999, fontFamily: OUTFIT,
                              fontSize: TYPE_PX.hint, fontWeight: 800, letterSpacing: 0,
                              color: '#1B3828', backgroundColor: 'rgba(27,56,40,0.09)',
                              border: '1.5px solid rgba(27,56,40,0.28)', cursor: 'pointer',
                              transitionProperty: 'background-color, scale, box-shadow, transform',
                              transitionDuration: '140ms', transitionTimingFunction: EASE,
                            }}
                            onMouseEnter={(ev) => { (ev.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.15)'; }}
                            onMouseLeave={(ev) => { const el = ev.currentTarget as HTMLElement; el.style.backgroundColor = 'rgba(27,56,40,0.09)'; el.style.scale = '1'; }}
                            onMouseDown={(ev) => { (ev.currentTarget as HTMLElement).style.scale = '0.96'; }}
                            onMouseUp={(ev) => { (ev.currentTarget as HTMLElement).style.scale = '1'; }}
                          >
                            {bundleLabel(bundle)}
                            <ChevronDown size={13} strokeWidth={2.6} />
                          </button>
                        ) : (
                          <Pill tone="forest" size="sm">{bundleLabel(bundle)}</Pill>
                        )}
                        {readOnlyMoney && (
                          <Pill tone="gold" size="sm">Money read-only</Pill>
                        )}
                      </div>
                      <p className="text-sm mb-3" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty', lineHeight: 1.55 }}>
                        {BUNDLES.find(b => b.id === bundle)?.summary}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {ORGANIZER_SECTIONS.map(s => {
                          const on = perms[s.key] === true;
                          const interactive = editable && bundle === 'custom';
                          const Icon = s.icon;
                          return (
                            <button
                              key={s.key}
                              type="button"
                              onClick={interactive ? () => toggleOrgPermission(org.id, s.key) : undefined}
                              disabled={!interactive}
                              title={`${s.label}: ${on ? 'can open' : 'cannot open'}. ${s.blurb}`}
                              aria-pressed={on}
                              aria-label={`${s.label}: ${on ? 'granted' : 'not granted'}`}
                              className="flex items-center gap-1.5 focus:outline-none"
                              style={{
                                minHeight: 40, padding: '9px 12px', borderRadius: 999, fontFamily: OUTFIT,
                                fontSize: TYPE_PX.hint, fontWeight: 700,
                                color: on ? '#1B3828' : NEU.inkSoft,
                                backgroundColor: on ? 'rgba(27,56,40,0.10)' : 'transparent',
                                border: on ? '1.5px solid rgba(27,56,40,0.30)' : '1.5px dashed #D8CDB6',
                                opacity: on ? 1 : 0.75,
                                cursor: interactive ? 'pointer' : 'default',
                                transitionProperty: 'background-color, border-color, color, opacity, scale',
                                transitionDuration: '140ms', transitionTimingFunction: EASE,
                              }}
                              onMouseDown={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; } : undefined}
                              onMouseUp={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                              onMouseLeave={interactive ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                            >
                              <Icon size={14} strokeWidth={2.2} />
                              {s.label}
                            </button>
                          );
                        })}
                      </div>
                      {!editable && (
                        <p className="text-xs mt-3" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                          Only a team manager can change these.
                        </p>
                      )}
                      {editable && bundle !== 'custom' && (
                        <p className="text-xs mt-3" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, textWrap: 'pretty' }}>
                          A bundle grants every page. Move them to Custom to pick pages individually.
                        </p>
                      )}

                      {/* The one capability with a read/write distinction. */}
                      {perms.financials === true && (
                        <button
                          type="button"
                          onClick={editable ? () => toggleFinancialsReadOnly(org.id) : undefined}
                          disabled={!editable}
                          title={readOnlyMoney
                            ? 'Financials are read-only for this member: they see fees, invoices and payouts but cannot change them. Enforced in the database.'
                            : 'This member can change financial details. Click to make financials read-only for them.'}
                          aria-pressed={readOnlyMoney}
                          className="flex items-center gap-1.5 mt-3 focus:outline-none"
                          style={{
                            minHeight: 40, padding: '9px 12px', borderRadius: 999, fontFamily: OUTFIT,
                            fontSize: TYPE_PX.hint, fontWeight: 700,
                            color: readOnlyMoney ? '#7A5A10' : NEU.inkSoft,
                            backgroundColor: readOnlyMoney ? 'rgba(182,135,31,0.14)' : 'transparent',
                            border: readOnlyMoney ? '1.5px solid rgba(182,135,31,0.42)' : '1.5px dashed #D8CDB6',
                            cursor: editable ? 'pointer' : 'default',
                            transitionProperty: 'background-color, border-color, color, scale',
                            transitionDuration: '140ms', transitionTimingFunction: EASE,
                          }}
                          onMouseDown={editable ? (e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; } : undefined}
                          onMouseUp={editable ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                          onMouseLeave={editable ? (e) => { (e.currentTarget as HTMLElement).style.scale = '1'; } : undefined}
                        >
                          <Lock size={13} strokeWidth={2.2} />
                          {readOnlyMoney ? 'Money read-only' : 'Can change money'}
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* ── Remove ──────────────────────────────────────────────── */}
                {canManageTeam && !orgIsOwner && (
                  <div className="mt-6 pt-5" style={{ borderTop: '1px solid #E4DAC4' }}>
                    <button
                      onClick={() => { close(); handleRemoveOrganizer(org.id); }}
                      className="flex items-center justify-center gap-2 w-full focus:outline-none gv-lift"
                      style={{
                        minHeight: 40, borderRadius: 12, fontFamily: OUTFIT, fontSize: TYPE_PX.hint, fontWeight: 800,
                        letterSpacing: 0, color: '#8B2020', background: 'transparent',
                        border: '1.5px solid rgba(139,32,32,0.30)', cursor: 'pointer',
                        transitionProperty: 'background-color, scale, box-shadow, transform', transitionDuration: '140ms',
                        transitionTimingFunction: EASE,
                      }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(139,32,32,0.06)'; }}
                      onMouseLeave={(e) => { const t = e.currentTarget as HTMLElement; t.style.backgroundColor = 'transparent'; t.style.scale = '1'; }}
                      onMouseDown={(e) => { (e.currentTarget as HTMLElement).style.scale = '0.96'; }}
                      onMouseUp={(e) => { (e.currentTarget as HTMLElement).style.scale = '1'; }}
                    >
                      <Trash2 size={14} strokeWidth={2.3} />
                      Remove from team
                    </button>
                  </div>
                )}

              </div>
            </div>
          </Portal>
        );
      })()}

      {confirmModal}
    </div>
  );
}
