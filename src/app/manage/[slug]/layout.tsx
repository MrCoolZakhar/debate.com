'use client';

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useRouter, usePathname, useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import BrandLogo from '@/components/BrandLogo';
import {
  LayoutDashboard, Building2, Users, MapPin, FileText,
  Mail, CreditCard, Settings, Users2, Menu, X, Radio, Upload, Store, Clock,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { LogoDisc } from '@/components/LogoDisc';
import Loader from '@/components/Loader';
import { loadAwardsWaiting } from '@/lib/awardsWaiting';
import { listedProblemCount, SETTINGS_FLAGS_EVENT, fixLabel, fixBadgeText } from '@/lib/roleSetupProblems';
import ProfileAvatarMenu from '@/components/ProfileAvatar';
import type { EmailTheme } from '@/lib/emailHtml';
import type { ConferenceTheme } from '@/lib/theme';
import { financialsAreReadOnly, isConferenceOwner } from '@/lib/organizerPermissions';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { useScrollLock } from '@/hooks/useScrollLock';
import NotificationStack from '@/components/notifications/NotificationStack';
import VerifiedCheck, { minutesToCheckmarkLabel } from '@/components/VerifiedCheck';
import { formatConferenceDates } from '@/lib/conferenceDates';
import CrispButton from '@/components/CrispButton';
import { fetchConferenceMoney, type ConferenceMoney } from '@/lib/conferenceMoney';
import { formatCents } from '@/app/manage/[slug]/financials/shared';
import { waitingSince } from './communications/waitingOnReply';
import PublishControls from './PublishControls';
import ShareModal from './ShareModal';
import { countTeamWaiting } from './team/teamApi';

// ── Conference type ────────────────────────────────────────────────────────

export interface Conference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  is_public: boolean;
  status: string;
  logo_url: string | null;
  banner_url: string | null;
  /** When a never-published draft goes live by itself (20 Oct 2026): created
   *  + 3 days, only once it has a logo (publish_due_conferences, every 15
   *  minutes). Null once it has been published or unpublished by hand. */
  auto_publish_at: string | null;
  start_date: string;
  end_date: string;
  /** Dates "to be decided": start/end are null and the conference cannot be
   *  published (enforced by the conferences_tbd_not_public CHECK) until real
   *  dates are set. Applications can still open. */
  dates_tbd: boolean;
  country: string;
  city: string;
  format: string;
  expected_delegates: number;
  fee_amount: number;
  fee_currency: string;
  contact_email: string;
  student_level: string;
  description: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
  whatsapp_url: string | null;
  website_url: string | null;
  stripe_account_id: string | null;
  connect_onboarding_status: string;
  payout_country: string | null;
  /** The ACTIVE payout method ('stripe' | 'manual' | null) — the two are
   *  mutually exclusive but each keeps its own setup (Stripe account,
   *  payment link/note) dormant while inactive, so switching is one click. */
  payment_method: string | null;
  external_payment_url: string | null;
  external_payment_note: string | null;
  /** Which manual way to pay (prompt 94): a link, a QR code or bank details; in person since prompt 114. */
  manual_kind: 'link' | 'qr' | 'bank' | 'in_person' | 'phone' | null;
  /** A path in the public conference-assets bucket (manual_kind 'qr'). */
  payment_qr_path: string | null;
  /** The number people pay to (manual_kind 'phone'). */
  payment_phone: string | null;
  bank_details: { account_name?: string; account_number?: string; swift?: string; bank_name?: string; reference?: string } | null;
  /** Stripe's own list of what it still needs (account.updated); may be null. */
  connect_requirements: {
    currently_due?: string[]; past_due?: string[]; eventually_due?: string[];
    disabled_reason?: string | null; current_deadline?: number | string | null;
    charges_enabled?: boolean; payouts_enabled?: boolean; details_submitted?: boolean;
  } | null;
  payment_gate_exempt: boolean;
  /** Card payments charged on Gavelling's own Stripe account (no Connect
   *  needed). conference_payments_ready() treats it as ready. */
  platform_collects: boolean;
  predecessor_conference_id: string | null;
  predecessor_approved: boolean;
  min_age: number | null;
  max_age: number | null;
  allocation_swap_mode: string;
  /** Delegation leaders may import their own delegates, one of their credits
   *  each (Settings → Delegations). Off by default. */
  allow_delegation_import: boolean;
  /** TRUE (default) = seating a delegate emails them their allocation right
   *  away. FALSE = the organiser releases allocation emails in waves from the
   *  Assignment page. Per-delegate send state is on conference_allocations. */
  allocation_email_auto: boolean;
  email_theme: EmailTheme;
  financial_aid_enabled: boolean;
  aid_questions: unknown[];
  aid_intro: string | null;
  /** Raw `conferences.awards_config` JSONB. Always read it through
   *  `getAwardsConfig()` in `src/lib/awards.ts`; never trust the shape here. */
  awards_config: unknown;
  /** The ceremony moment: set once by `publish_conference_awards()`. */
  awards_published_at: string | null;
  /** Raw `conferences.intent` JSONB: what the organiser said they came here to
   *  do, asked once at the end of the creation wizard. Always read it through
   *  `getConferenceIntent()` in `src/lib/conferenceIntent.ts`; never trust the
   *  shape here. `{}` means the question was never put to them. */
  intent: unknown;
  /** The PUBLISHED colour theme. Empty object means "use Gavelling's own
   *  palette" — see src/lib/theme.ts. */
  theme: ConferenceTheme;
  /** The unpublished draft, edited freely; publish_conference_theme() copies
   *  this into `theme`. */
  theme_draft: ConferenceTheme;
  /** The blue checkmark. COMPUTED by `refresh_conference_verification()` once
   *  every verification stage is done; a guard trigger rejects direct writes. */
  is_verified: boolean;
  verified_at: string | null;
  /** Stamped once by the communications page on first visit: the server-side
   *  twin of the localStorage "Explore emails" tick (src/lib/emailsExplored.ts). */
  emails_explored_at: string | null;
  /** Stamped when the organiser says they are running this conference on their
   *  own. It satisfies the `secretariat` verification stage in place of a
   *  second organiser — see conference_setup_status(). Plenty of conferences
   *  really are a one-person job, and before this column existed those could
   *  never earn the blue checkmark however ready they were. Never set for
   *  anyone automatically: it is a statement the organiser makes. */
  solo_secretariat_ack_at: string | null;
}

/** What is left before the checkmark, from `conference_setup_status()`. */
export interface VerificationStatus {
  minutesLeft: number;
  pending: string[];
}

// ── Context ────────────────────────────────────────────────────────────────

interface ManageContextType {
  conference: Conference | null;
  /** True when this organizer's bundle marks financials read-only (the ADMIN
   *  bundle). Financial pages render, the numbers are all visible, and every
   *  mutation is refused by can_write_financials() in the database — this flag
   *  is only so the interface can say so instead of letting a click fail. */
  financialsReadOnly: boolean;
  refreshConference: () => Promise<void>;
  /** Re-fetches the conference row and updates context state, without the
   *  full-screen loading flag `refreshConference` flips (which unmounts the
   *  page). Use this after a settings save to confirm DB truth in place. */
  refreshConferenceQuiet: () => Promise<void>;
  /** Minutes left and pending stage keys toward the blue checkmark. Null once
   *  the conference is verified (nothing left to do) and before the first load. */
  verification: VerificationStatus | null;
  /** Asks the database to recompute the mark. Cheap and idempotent. When the
   *  answer differs from the row in context, the row is refetched in place. */
  refreshVerification: () => Promise<void>;
  /** Received and owed (conference_money_summary), read once here for the top bar. Null while
   *  loading, after a failed read, or for someone without the Financials section. */
  money: ConferenceMoney | null;
}

const ManageContext = createContext<ManageContextType>({
  conference: null,
  financialsReadOnly: false,
  refreshConference: async () => {},
  refreshConferenceQuiet: async () => {},
  verification: null,
  refreshVerification: async () => {},
  money: null,
});

export function useManage() {
  return useContext(ManageContext);
}

const CONFERENCE_COLUMNS = [
  'id', 'slug', 'full_name', 'acronym', 'is_public', 'status',
  'logo_url', 'banner_url', 'auto_publish_at', 'start_date', 'end_date', 'dates_tbd', 'country', 'city',
  'format', 'expected_delegates', 'fee_amount', 'fee_currency',
  'contact_email', 'student_level', 'description',
  'instagram_url', 'facebook_url', 'tiktok_url', 'whatsapp_url', 'website_url',
  'stripe_account_id', 'connect_onboarding_status', 'payout_country', 'payment_method',
  'external_payment_url', 'external_payment_note', 'manual_kind', 'payment_qr_path', 'payment_phone', 'bank_details', 'connect_requirements', 'payment_gate_exempt', 'platform_collects', 'organizer_id',
  'predecessor_conference_id', 'predecessor_approved', 'min_age', 'max_age',
  'allocation_swap_mode', 'allow_delegation_import', 'allocation_email_auto', 'email_theme',
  'financial_aid_enabled', 'aid_questions', 'aid_intro',
  'awards_config', 'awards_published_at', 'intent',
  'theme', 'theme_draft',
  'is_verified', 'verified_at', 'emails_explored_at', 'solo_secretariat_ack_at',
].join(', ');

// ── Nav definition ─────────────────────────────────────────────────────────

/** Unhandled work, per rail entry. Every number is a real count of things
 *  waiting on the organiser — applications nobody has decided on, accepted
 *  delegates with no committee yet, participant threads waiting on a reply,
 *  financial aid requests still pending. Never a decoration: a zero renders
 *  nothing at all.
 *
 *  Shown as the existing badge treatment, which is a single gold DOT on the
 *  collapsed rail (the count lives in its aria-label) and the number itself
 *  only once the label beside it is legible. */
export interface NavBadges {
  applications: number;
  assignment: number;
  communications: number;
  financialAid: number;
  /** Proofs waiting plus open money to-dos (money_things_to_do_count). */
  financials: number;
  /** Role set-ups that need fixing (src/lib/roleSetupProblems.ts) plus award
   *  slates waiting for approval (src/lib/awardsWaiting.ts), 13 Oct 2026. */
  settings: number;
  /** Chair, secretariat and staff applications waiting in Team (14 Nov 2026). */
  team: number;
  /** Paid marketing pieces waiting to be set up (store_pending_setup, prompt 53). */
  store: number;
}

const NO_BADGES: NavBadges = { applications: 0, assignment: 0, communications: 0, financialAid: 0, financials: 0, settings: 0, team: 0, store: 0 };

interface NavItem {
  icon: LucideIcon;
  label: string;
  href: string;
  external: boolean;
  badge: number;
  /** Settings' count is things to fix (13 Oct 2026): its own wording and 9+. */
  fixes?: boolean;
  /** A small gold tag at the end of the row (e.g. COMING SOON). Uppercase, no full stop. */
  tag?: string;
}

/** Is this nav item the current page? */
function navItemActive(item: NavItem, pathname: string): boolean {
  return pathname === item.href;
}

interface NavSection {
  items: NavItem[];
}

// The menu Peter approved on 22 Dec 2026 (Round 4): twelve things in four groups,
// no group names, a thin line between groups. Crisis is NOT here (his word): a
// crisis opens from its committee on the Committees page. Team is one item; its
// applications, job board and members open from the Team page. The scoreboard
// opens from a committee on Live Status, awards from Settings.
const NAV_SECTIONS = (slug: string, badges: NavBadges = NO_BADGES): NavSection[] => [
  {
    items: [
      { icon: LayoutDashboard, label: 'Dashboard',   href: `/manage/${slug}`,      external: false, badge: 0 },
      { icon: Radio,           label: 'Live Status', href: `/manage/${slug}/live`, external: false, badge: 0 },
    ],
  },
  {
    items: [
      { icon: Building2, label: 'Committees',   href: `/manage/${slug}/committees`,   external: false, badge: 0 },
      { icon: Users,     label: 'Applications', href: `/manage/${slug}/applications`, external: false, badge: badges.applications },
      { icon: MapPin,    label: 'Allocations',  href: `/manage/${slug}/allocations`,  external: false, badge: badges.assignment },
      { icon: FileText,  label: 'Documents',    href: `/manage/${slug}/documents`,    external: false, badge: 0 },
    ],
  },
  {
    items: [
      { icon: Mail, label: 'Communications', href: `/manage/${slug}/communications`, external: false, badge: badges.communications },
      // Financial aid is a sub-page of Financials (/financials/aid) since 9 Oct
      // 2026, so its pending requests count on the Financials badge.
      { icon: CreditCard, label: 'Financials', href: `/manage/${slug}/financials`, external: false, badge: badges.financials + badges.financialAid },
      { icon: Store,      label: 'Store',      href: `/manage/${slug}/store`,      external: false, badge: badges.store },
    ],
  },
  {
    items: [
      { icon: Users2,   label: 'Team',     href: `/manage/${slug}/team`,     external: false, badge: badges.team },
      { icon: Settings, label: 'Settings', href: `/manage/${slug}/settings`, external: false, badge: badges.settings, fixes: true },
      { icon: Upload,   label: 'Import',   href: `/manage/${slug}/import`,   external: false, badge: 0 },
    ],
  },
];

// ── Desktop floating rail ──────────────────────────────────────────────────
// Icons only, each count a small gold number at the icon's corner; pointing at
// the rail (or tabbing into it) opens it over the page and the labels appear.
// Nothing on the page moves.

function SideRail({
  slug,
  pathname,
  badges = NO_BADGES,
  footer,
}: {
  slug: string;
  pathname: string;
  badges?: NavBadges;
  /** Shown at the bottom while the rail is open (status and Unpublish). */
  footer?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const sections = NAV_SECTIONS(slug, badges);

  return (
    <aside
      className={`gv-rail hidden md:flex flex-col fixed${expanded ? ' is-open' : ''}`}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={(e) => { if ((e.target as HTMLElement).matches(':focus-visible')) setExpanded(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setExpanded(false); }}
    >
      <nav className="gv-rail-nav" aria-label="Conference menu">
        {sections.map((section, si) => (
          <div key={si} className="gv-rail-group">
            {section.items.map(item => {
              const active = navItemActive(item, pathname);
              const Icon = item.icon;
              const count = item.badge > 0 ? (item.fixes ? fixBadgeText(item.badge) : item.badge > 999 ? '999+' : String(item.badge)) : null;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={expanded ? undefined : item.label}
                  aria-label={count ? `${item.label}, ${item.fixes ? fixLabel(item.badge) : `${item.badge} waiting`}` : item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`gv-rail-item${active ? ' is-on' : ''}`}
                >
                  <span className="gv-rail-ic" aria-hidden>
                    <Icon size={20} strokeWidth={1.9} />
                    {count && <i>{count}</i>}
                  </span>
                  <span className="gv-rail-lb" aria-hidden>{item.label}</span>
                  {count && <b className="gv-rail-n" aria-hidden>{count}</b>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      {footer && <div className="gv-rail-foot">{footer}</div>}
    </aside>
  );
}

// ── Sidebar content ────────────────────────────────────────────────────────

function SidebarContent({
  slug,
  conference,
  pathname,
  onNavClick,
  badges = NO_BADGES,
  sealTitle,
}: {
  slug: string;
  conference: Conference | null;
  pathname: string;
  onNavClick?: () => void;
  badges?: NavBadges;
  sealTitle: string;
}) {
  const sections = NAV_SECTIONS(slug, badges);
  const year = conference?.start_date ? Number(conference.start_date.slice(0, 4)) : null;

  return (
    <div className="flex flex-col h-full">
      {/* Conference identity, links to the public conference page */}
      <Link
        href={`/conferences/${slug}`}
        title="View public page"
        onClick={onNavClick}
        className="flex items-center gap-3 px-4 py-3.5 flex-shrink-0 transition-opacity"
        style={{ borderBottom: '1px solid #DDD4C0', textDecoration: 'none' }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.opacity = '0.72'; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.opacity = '1'; }}
      >
        <LogoDisc
          src={conference?.logo_url}
          alt={conference?.acronym}
          size={36}
          fallbackText={(conference?.acronym ?? '?').slice(0, 2)}
        />
        <div className="min-w-0">
          <span className="flex items-center gap-1.5 min-w-0 text-sm font-extrabold" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.2 }}>
            <span className="min-w-0 [overflow-wrap:anywhere]">{conference ? conferenceAcronymLabel({ acronym: conference.acronym, year }) : '…'}</span>
            {conference && <VerifiedCheck verified={conference.is_verified} showUnverified size={16} title={sealTitle} />}
          </span>
          {conference && (
            <span
              className="block"
              style={{
                fontSize: '10.5px', fontWeight: 600, color: '#9A8A78',
                fontFamily: "var(--font-brand), sans-serif",
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.3, marginTop: '1px',
              }}
            >
              {formatConferenceDates(conference.start_date, conference.end_date, { style: 'dmy-end-year-spaced', fallback: 'Dates TBD' })}
            </span>
          )}
        </div>
      </Link>

      <div className="flex-1 overflow-y-auto py-2">
        {sections.map((section, si) => (
          <div key={si} style={si > 0 ? { borderTop: '1px solid rgba(28,20,16,0.10)', margin: '6px 16px 0', padding: '6px 0 0' } : { margin: '0 16px' }}>
            {section.items.map(item => {
              const active = navItemActive(item, pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  target={item.external ? '_blank' : undefined}
                  rel={item.external ? 'noopener noreferrer' : undefined}
                  onClick={onNavClick}
                  className={`gv-drawer-item flex items-center gap-3 px-3 py-3 text-[15.5px] font-semibold${active ? ' is-on' : ''}`}
                >
                  <Icon size={19} style={{ flexShrink: 0 }} />
                  <span className="flex-1">{item.label}</span>
                  {item.badge > 0 && (
                    <span
                      className="gv-drawer-n"
                      aria-label={item.fixes ? fixLabel(item.badge) : undefined}
                    >
                      {item.fixes ? fixBadgeText(item.badge) : item.badge}
                    </span>
                  )}
                  {item.tag && (
                    <span
                      className="flex-shrink-0 inline-flex items-center gap-1"
                      style={{
                        fontSize: 12, fontWeight: 700,
                        lineHeight: 1.2, whiteSpace: 'nowrap',
                        fontFamily: "var(--font-brand), sans-serif",
                        color: '#8A6614',
                      }}
                    >
                      <Clock size={13} strokeWidth={2.2} aria-hidden />
                      {item.tag}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

    </div>
  );
}

// ── The console's frame, in the look Peter approved on 22 Dec 2026 ─────────
// A white pill across the top, the white rail under it, both floating on the
// ground. --gv-mtop is where a page starts: every page that fills the window or
// sticks something under the bar reads it, never a typed 56px.
// Hover looks are CSS, never element.style (prompt 73).
const CHROME_CSS = `
:root{--gv-mtop:60px}
.gv-top{position:fixed;inset:0 0 auto 0;z-index:30;background:#E9E1D1}
.gv-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;height:60px;padding:0 10px 0 14px;background:#FFFFFF;box-shadow:0 1px 2px rgba(60,44,20,.10);font-family:var(--font-brand),sans-serif;color:#1C1410}
.gv-bar-name{display:inline-flex;align-items:center;gap:7px;min-width:0;font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.15;color:#1C1410;text-decoration:none;overflow-wrap:anywhere}
.gv-bar-link{font-size:14.5px;font-weight:700;color:#1C1410;text-decoration:none;white-space:nowrap;border-bottom:2px solid #1C1410;padding-bottom:1px;transition:opacity .15s}
.gv-bar-link:hover{opacity:.65}
.gv-bar-money{gap:20px;font-size:14.5px;color:#5C5248;text-decoration:none;white-space:nowrap}
.gv-bar-money b{color:#1C1410;font-weight:800;font-variant-numeric:tabular-nums}
.gv-bar-money:hover b{color:#1B3828}
.gv-bar a:focus,.gv-rail a:focus,.gv-drawer-item:focus{outline:none}
.gv-bar a:focus-visible,.gv-rail a:focus-visible,.gv-drawer-item:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-rail{left:14px;top:84px;bottom:14px;width:60px;z-index:25;background:#FFFFFF;border-radius:26px;overflow:hidden;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);transition:width .26s cubic-bezier(.22,1,.36,1),box-shadow .26s;font-family:var(--font-brand),sans-serif}
.gv-rail.is-open{width:236px;box-shadow:0 2px 4px rgba(60,44,20,.12),0 24px 50px -16px rgba(60,44,20,.42)}
.gv-rail-nav{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:none;padding:10px 8px}
.gv-rail-nav::-webkit-scrollbar{display:none}
.gv-rail-group+.gv-rail-group{border-top:1px solid rgba(28,20,16,.10);margin-top:7px;padding-top:7px}
.gv-rail-item{position:relative;display:flex;align-items:center;height:44px;margin:3px 0;border-radius:14px;color:#1C1410;text-decoration:none;transition:background-color .15s}
.gv-rail-item:hover{background:#F3EEE2}
.gv-rail-item.is-on{background:#1B3828;color:#EED98A}
.gv-rail-ic{position:relative;flex:none;width:44px;display:grid;place-items:center}
.gv-rail-ic i{position:absolute;left:25px;top:-9px;font:800 11px/1 var(--font-brand),sans-serif;color:#8A6614;font-variant-numeric:tabular-nums;transition:opacity .15s}
.gv-rail-item.is-on .gv-rail-ic i{color:#EED98A}
.gv-rail.is-open .gv-rail-ic i{opacity:0}
.gv-rail-lb{flex:1;font-size:15px;font-weight:600;white-space:nowrap;opacity:0;transition:opacity .18s}
.gv-rail-n{flex:none;padding:0 14px 0 8px;font-size:14.5px;font-weight:800;color:#8A6614;font-variant-numeric:tabular-nums;opacity:0;transition:opacity .18s}
.gv-rail-item.is-on .gv-rail-n{color:#EED98A}
.gv-rail.is-open .gv-rail-lb,.gv-rail.is-open .gv-rail-n{opacity:1;transition-delay:.05s}
.gv-rail-foot{flex:none;width:236px;padding:0 14px;height:0;overflow:hidden;opacity:0;transition:opacity .18s}
.gv-rail.is-open .gv-rail-foot{height:62px;display:flex;align-items:center;opacity:1;border-top:1px solid rgba(28,20,16,.10)}
@media (max-height:720px){.gv-rail-item{height:38px;margin:2px 0}.gv-rail-group+.gv-rail-group{margin-top:4px;padding-top:4px}}
.gv-drawer-item{color:#1C1410;text-decoration:none;border-radius:14px}
.gv-drawer-item:hover{background:#F3EEE2}
.gv-drawer-item.is-on{background:#1B3828;color:#EED98A}
.gv-drawer-n{flex:none;font:800 14.5px var(--font-brand),sans-serif;color:#8A6614;font-variant-numeric:tabular-nums}
.gv-drawer-item.is-on .gv-drawer-n{color:#EED98A}
@media (min-width:768px){
:root{--gv-mtop:84px}
.gv-top{padding:12px 14px 6px}
.gv-bar{height:58px;border-radius:29px;padding:0 10px 0 22px;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.gv-bar-name{font-size:19px}
}
@media (prefers-reduced-motion:reduce){.gv-rail,.gv-rail *{transition:none!important}}
`;

// ── Layout ─────────────────────────────────────────────────────────────────

export default function ManageLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const { user, session, signOut, loading: authLoading } = useAuth();
  /** The two stable primitives the inbox badge keys on. AuthProvider replaces
   *  the session OBJECT on every auth event (token refresh, tab focus), so
   *  depending on it would refetch the badge on each of those; the token is a
   *  string and only changes when it really changes — including the first time
   *  it arrives, which is the transition an auth-guarded loader has to catch.
   *  `conference` is likewise an object a background refresh can swap for an
   *  equal-but-new one, so the id is what belongs in the dep array. */
  const accessToken = session?.access_token;
  /** The session and user as of the latest render, read by the loaders below
   *  at CALL time so their identities (and the context value built from them)
   *  never change because a token was refreshed (11 Oct 2026). getAuthedClient
   *  always sends the SDK's current token anyway (supabase-auth.ts). */
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const userRef = useRef(user);
  userRef.current = user;
  /** The account and slug (`user|slug`) whose conference is on screen. Only the FIRST load of a slug
   *  shows the full-screen loader; every later re-read (a token refresh, a
   *  consumer's refreshConference after a save) swaps the data in place.
   *  It used to unmount the whole console behind the loader and draw it
   *  again, which is the "weird reload" the owner kept seeing. */
  const shownSlugRef = useRef<string | null>(null);
  const [conference, setConference] = useState<Conference | null>(null);
  const conferenceId = conference?.id;
  const [loadingConf, setLoadingConf] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  /** The conference read failed (as opposed to came back empty). Keeps the
   *  organiser on their own URL with a Try again button instead of silently
   *  evicting them to the homepage over a dropped request. */
  const [loadFailed, setLoadFailed] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // The mobile nav drawer is a modal surface — the page behind it must not
  // scroll while it is open (this is the phone case, so iOS matters).
  useScrollLock(mobileMenuOpen);
  const [inboxBadge, setInboxBadge] = useState(0);
  /** The other three rail badges: applications nobody has decided on, accepted
   *  delegates with no committee yet, pending financial aid requests. Their own
   *  state, refreshed on navigation, so a stale count never outlives the page
   *  the organiser just cleared. */
  const [workBadges, setWorkBadges] = useState({ applications: 0, assignment: 0, financialAid: 0, financials: 0, settings: 0, team: 0, store: 0 });

  // Nav badge: threads WAITING ON A REPLY (waitingOnReply.ts, the same
  // definition the Communications inbox rows use). Open, not a swap notice,
  // and the newest message is from the participant side. Opening a thread
  // does not clear it; answering (or closing) it does.
  const loadInboxBadge = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const { data: reqData } = await supabase
      .from('conference_requests')
      .select('id, status, kind')
      .eq('conference_id', conferenceId)
      .neq('status', 'closed');
    const requests = (reqData ?? []) as { id: string; status: string; kind: string }[];
    if (requests.length === 0) { setInboxBadge(0); return; }

    const { data: msgData } = await supabase
      .from('conference_request_messages')
      .select('request_id, is_organizer, created_at')
      .in('request_id', requests.map(r => r.id));
    const byRequest = new Map<string, { is_organizer: boolean; created_at: string }[]>();
    for (const m of (msgData ?? []) as { request_id: string; is_organizer: boolean; created_at: string }[]) {
      const list = byRequest.get(m.request_id) ?? [];
      list.push(m);
      byRequest.set(m.request_id, list);
    }
    setInboxBadge(requests.filter(r => waitingSince(r, byRequest.get(r.id) ?? []) !== null).length);
  }, [conferenceId, accessToken]);

  useEffect(() => { loadInboxBadge(); }, [loadInboxBadge, pathname]);

  // ── The other unhandled-work counts ───────────────────────────────────────
  // Three head-only counts, so nothing but a number crosses the wire and no
  // applicant detail is loaded to render a dot.
  //
  //  • Applications: `status = 'submitted'` is exactly "waiting on a decision".
  //  • Assignment: `status = 'accepted'` and nothing further. Allocating an
  //    application moves it to 'assigned' (and check-in to 'checked-in'), so
  //    'accepted' alone IS the unallocated set — the same definition the
  //    dashboard's Unallocated tile draws, kept deliberately in step with it.
  //    Only the roles that take a committee seat, and never someone marked
  //    not attending.
  //  • Financial aid: requests still 'pending' review.
  //
  // `pathname` is a dependency on purpose: the counts are what the organiser
  // just went and cleared, so they refresh as they move between sections.
  const loadWorkBadges = useCallback(async () => {
    if (!conferenceId || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const [pendingApps, unallocated, pendingAid, moneyTodo, roleRows, awardsWaiting, teamWaiting, storePending] = await Promise.all([
      // Applications: participants only; team roles are decided in Team (14 Nov 2026).
      supabase.from('applications').select('id', { count: 'exact', head: true })
        .eq('conference_id', conferenceId).eq('status', 'submitted').not('role', 'in', '(chair,secretariat,staff)'),
      supabase.from('applications').select('id', { count: 'exact', head: true })
        .eq('conference_id', conferenceId).eq('status', 'accepted')
        .in('role', ['delegate', 'head-delegate']).eq('attending', true),
      supabase.from('financial_aid_requests').select('id', { count: 'exact', head: true })
        .eq('conference_id', conferenceId).eq('status', 'pending'),
      // Financials: proofs waiting plus open money to-dos (1 Oct 2026).
      supabase.rpc('money_things_to_do_count', { p_conference_id: conferenceId }),
      // Settings: role set-ups that need fixing (roleSetupProblems, 13 Oct 2026).
      supabase.from('application_role_configs')
        .select('role, is_enabled, applications_open_at, applications_close_at, fee_phases')
        .eq('conference_id', conferenceId),
      // Settings: award slates the chairs sent for approval (13 Oct 2026).
      loadAwardsWaiting(supabase, conferenceId).catch(() => 0),
      // Team: chair, secretariat and staff applications waiting for a decision.
      countTeamWaiting(conferenceId).catch(() => 0),
      // Store: paid marketing pieces waiting to be set up (prompt 53).
      supabase.rpc('store_pending_setup', { p_conf: conferenceId }),
    ]);
    // Roles taken off with "Remove this role" on this browser are not listed.
    let removedRoles: string[] = [];
    try {
      const raw = window.localStorage.getItem(`gavelling-settings-removed-roles:${conferenceId}`);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) removedRoles = parsed.filter((r): r is string => typeof r === 'string');
    } catch { /* storage blocked: count every role */ }
    // A failed read leaves that badge at zero rather than inventing a number.
    setWorkBadges({
      applications: pendingApps.count ?? 0,
      assignment: unallocated.count ?? 0,
      financialAid: pendingAid.count ?? 0,
      financials: !moneyTodo.error && typeof moneyTodo.data === 'number' ? moneyTodo.data : 0,
      settings: (!roleRows.error && roleRows.data ? listedProblemCount(roleRows.data, removedRoles) : 0) + awardsWaiting,
      team: teamWaiting,
      store: !storePending.error && typeof storePending.data === 'number' ? storePending.data : 0,
    });
  }, [conferenceId, accessToken]);

  // Re-read on every page and on every Team tab (?tab=), so a count never
  // outlives the screen it was read on.
  const teamTabParam = useSearchParams()?.get('tab') ?? null;
  useEffect(() => { loadWorkBadges(); }, [loadWorkBadges, pathname, teamTabParam]);

  // Every team decision that lands (useTeamDecisions) nudges the rail.
  useEffect(() => {
    function onTeamWaitingChanged() { void loadWorkBadges(); }
    window.addEventListener('gv-team-waiting-changed', onTeamWaitingChanged);
    // The Store's set-up count (prompt 53): every purchase, order, set-up or send nudges it.
    window.addEventListener('gv-store-pending-changed', onTeamWaitingChanged);
    return () => {
      window.removeEventListener('gv-team-waiting-changed', onTeamWaitingChanged);
      window.removeEventListener('gv-store-pending-changed', onTeamWaitingChanged);
    };
  }, [loadWorkBadges]);

  const navBadges = useMemo(
    () => ({ ...workBadges, communications: inboxBadge }),
    [workBadges, inboxBadge],
  );

  // The communications page marks threads read locally (optimistic state,
  // its own component tree) — this sidebar badge lives in the layout above
  // it and only ever loaded once on mount, so it needs an explicit nudge to
  // refetch whenever a mark (single open or MARK ALL READ) actually lands.
  useEffect(() => {
    function onInboxReadChanged() { loadInboxBadge(); }
    window.addEventListener('gv-inbox-read-changed', onInboxReadChanged);
    return () => window.removeEventListener('gv-inbox-read-changed', onInboxReadChanged);
  }, [loadInboxBadge]);

  // Every role save on Settings nudges the rail (the Settings count).
  useEffect(() => {
    function onFlagsChanged() { void loadWorkBadges(); }
    window.addEventListener(SETTINGS_FLAGS_EVENT, onFlagsChanged);
    return () => window.removeEventListener(SETTINGS_FLAGS_EVENT, onFlagsChanged);
  }, [loadWorkBadges]);

  // The Financials Things to do pop-up nudges the rail after each action.
  useEffect(() => {
    function onMoneyTodoChanged() { void loadWorkBadges(); }
    window.addEventListener('gv-financials-todo-changed', onMoneyTodoChanged);
    return () => window.removeEventListener('gv-financials-todo-changed', onMoneyTodoChanged);
  }, [loadWorkBadges]);

  // Auth gate
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/auth/signin?next=/manage/${slug}`);
    }
  }, [authLoading, user, router, slug]);

  // Stable identity across renders (useCallback), so the memoised context
  // value below only changes when it genuinely should, never on every
  // layout render, that's what let a background refresh cascade into
  // re-running every consumer's effects.
  const loadConference = useCallback(async () => {
    const session = sessionRef.current;
    const user = userRef.current;
    if (!session || !user) return;
    // A conference already on screen for this slug stays there while it is
    // read again; only a first load (or another slug) shows the loader.
    const quiet = shownSlugRef.current === `${user.id}|${slug}`;
    if (!quiet) setLoadingConf(true);
    const supabase = getAuthedClient(session.access_token);

    const { data: confData, error: confError } = await supabase
      .from('conferences')
      .select(CONFERENCE_COLUMNS)
      .eq('slug', slug)
      .maybeSingle();

    // `data` is null for BOTH "no such conference" and "the request failed",
    // and this used to redirect to the homepage on either. That threw an
    // organiser out of the console mid-work over a dropped request, an
    // expired token (getAuthedClient pins the token from React state and
    // never refreshes it) or a transient 5xx, with nothing on screen to say
    // why. Only a real zero-row answer means the conference is not there.
    // PGRST116 is PostgREST's "0 rows for .single()"; anything else is a
    // failure we must show, not navigate away from.
    if (confError && confError.code !== 'PGRST116') {
      // A re-read that failed is not a verdict: keep the console on screen.
      if (!quiet) setLoadFailed(true);
      setLoadingConf(false);
      return;
    }
    if (!confData) {
      router.replace('/');
      return;
    }
    setLoadFailed(false);

    // Ownership check: organizer_id on the conference OR an owner row in
    // conference_organizers (isConferenceOwner, the client twin of
    // is_conference_owner()). The row is read below when the creator check fails.
    const confRow = confData as unknown as { id: string; organizer_id: string | null } & Record<string, unknown>;
    const owner = isConferenceOwner(user!.id, confRow.organizer_id, null);
    setIsOwner(owner);
    if (!owner) {
      const { data: orgRow } = await supabase
        .from('conference_organizers')
        .select('user_id, role, permissions')
        .eq('user_id', user!.id)
        .eq('conference_id', confRow.id)
        .maybeSingle();
      if (!orgRow) {
        // Gavelling staff can open any conference's dashboard. The real gate is
        // is_conference_organizer() in the database, which already returns true
        // for platform admins — this only stops the UI denying them first.
        const { data: staff } = await supabase.rpc('is_platform_admin');
        if (staff !== true) {
          setAccessDenied(true);
          setLoadingConf(false);
          return;
        }
        // Staff are treated as owners: sectionBlocked keys off !isOwner, so this
        // opens every section. There is no organizer row to read permissions
        // from — reading one here is what previously threw and blanked the page.
        setIsOwner(true);
      } else {
        // A co-owner row (role 'owner') is an owner, exactly as
        // is_conference_owner() says in the database. Its permissions are
        // usually '{}', so reading them as a section list locked a co-owner
        // out of every section but the dashboard.
        if (isConferenceOwner(user!.id, confRow.organizer_id, (orgRow as { role?: string | null }).role ?? null)) setIsOwner(true);
        setPermissions((orgRow.permissions ?? {}) as Record<string, boolean>);
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { organizer_id: _oid, ...conf } = confData as unknown as { organizer_id?: unknown } & Record<string, unknown>;
    setConference(conf as unknown as Conference);
    shownSlugRef.current = `${user!.id}|${slug}`;
    setLoadingConf(false);
  }, [slug, router]);

  const refreshConference = useCallback(async () => {
    if (!userRef.current) return;
    await loadConference();
  }, [loadConference]);

  // Quiet variant: re-fetches the conference row and swaps it in directly,
  // without touching loadingConf, so settings saves can confirm DB truth
  // post-write without unmounting the page behind the full-screen spinner.
  const refreshConferenceQuiet = useCallback(async () => {
    const session = sessionRef.current;
    if (!userRef.current || !session) return;
    const supabase = getAuthedClient(session.access_token);
    const { data: confData } = await supabase
      .from('conferences')
      .select(CONFERENCE_COLUMNS)
      .eq('slug', slug)
      .maybeSingle();
    if (!confData) return;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { organizer_id: _oid, ...conf } = confData as unknown as { organizer_id?: unknown } & Record<string, unknown>;
    setConference(conf as unknown as Conference);
  }, [slug]);

  // ── Verification (the blue checkmark) ──────────────────────────────────
  // What is left is read once per conference from conference_setup_status().
  // The stored mark itself is only ever recomputed by the database
  // (refresh_conference_verification), which the dashboard asks for whenever
  // its checklist moves. `conferenceId` is the one declared beside `conference`.
  const conferenceVerified = conference?.is_verified ?? false;
  const [verificationState, setVerificationState] = useState<VerificationStatus | null>(null);

  const loadVerification = useCallback(async (id: string) => {
    const session = sessionRef.current;
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const { data } = await supabase.rpc('conference_setup_status', { p_conference_id: id });
    const status = data as { verification_minutes_left?: number | null; verification_pending?: string[] | null } | null;
    if (!status || typeof status !== 'object') return;
    setVerificationState({
      minutesLeft: Math.max(0, Math.round(Number(status.verification_minutes_left ?? 0))),
      pending: Array.isArray(status.verification_pending) ? status.verification_pending : [],
    });
  }, []);

  useEffect(() => {
    if (!conferenceId || conferenceVerified) return;
    loadVerification(conferenceId);
  }, [conferenceId, conferenceVerified, loadVerification]);

  const refreshVerification = useCallback(async () => {
    const session = sessionRef.current;
    if (!session || !conferenceId) return;
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase.rpc('refresh_conference_verification', { p_conference: conferenceId });
    if (error || typeof data !== 'boolean') return;
    if (data !== conferenceVerified) await refreshConferenceQuiet();
    if (!data) await loadVerification(conferenceId);
  }, [conferenceId, conferenceVerified, refreshConferenceQuiet, loadVerification]);

  // Verified means nothing is pending: consumers never see stale minutes.
  const verification = conferenceVerified ? null : verificationState;
  const sealTitle = conferenceVerified
    ? 'Verified conference'
    : verification ? minutesToCheckmarkLabel(verification.minutesLeft) : 'Not verified yet';

  // Fetch conference + ownership gate
  useEffect(() => {
    if (authLoading) return;
    if (!user || !session) return;
    loadConference();
  // Keyed on the user id, never the token: a token refresh is not a reason
  // to read the conference again (see shownSlugRef).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, slug]);

  // Memoised so consumers (useManage()) only see a new context value when
  // the conference data or the (now-stable, useCallback'd) refresh functions
  // actually change, not on every layout render. Declared before the early
  // returns below, hooks can't run conditionally.
  // Owners and platform admins (isOwner is set true for staff above) are never
  // read-only; everyone else takes it from their stored bundle.
  const financialsReadOnly = !isOwner && financialsAreReadOnly(permissions);

  // The money in the top bar: the ledger's own two figures, read when the console
  // opens, on leaving Financials and after a money to-do is dealt with. Never on a timer.
  const canSeeMoney = isOwner || permissions.financials === true;
  const inFinancials = pathname.startsWith(`/manage/${slug}/financials`);
  const [money, setMoney] = useState<ConferenceMoney | null>(null);
  const [moneyTick, setMoneyTick] = useState(0);
  useEffect(() => {
    const again = () => setMoneyTick(t => t + 1);
    window.addEventListener('gv-financials-todo-changed', again);
    return () => window.removeEventListener('gv-financials-todo-changed', again);
  }, []);
  useEffect(() => {
    if (!conferenceId || !canSeeMoney) return;
    let cancelled = false;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || cancelled) return;
      const next = await fetchConferenceMoney(client, conferenceId);
      if (!cancelled && next) setMoney(next); // a failed read keeps the last figures
    })();
    return () => { cancelled = true; };
  }, [conferenceId, canSeeMoney, moneyTick, inFinancials]);
  const [sharing, setSharing] = useState(false);

  const manageContextValue = useMemo(
    () => ({ conference, financialsReadOnly, refreshConference, refreshConferenceQuiet, verification, refreshVerification, money }),
    [conference, financialsReadOnly, refreshConference, refreshConferenceQuiet, verification, refreshVerification, money]
  );

  // Loading state
  if (authLoading || (user && loadingConf)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#EDE7D8' }}>
        <Loader size={72} label="Loading conference console" />
      </div>
    );
  }

  if (!user) return null;

  const receivedCents = (money?.received_cents ?? 0) + (money?.offline_cents ?? 0);
  const owedCents = money?.outstanding_cents ?? 0;

  // The read failed rather than came back empty. Stay on this URL and offer a
  // retry: this is the difference between "your conference is gone" and "that
  // one request did not land", and only one of those is worth throwing an
  // organiser out of the console for.
  if (loadFailed) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ backgroundColor: '#EDE7D8' }}>
        <div className="max-w-md w-full text-center rounded-2xl p-8" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0' }}>
          <p style={{ fontSize: 10, color: '#B8844A', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.14em', fontWeight: 700, marginBottom: 12 }}>
            COULD NOT LOAD
          </p>
          <h1 className="text-xl font-bold mb-2" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
            We Could Not Load This Conference
          </h1>
          <p className="text-sm mb-6" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif" }}>
            The connection dropped or your session went stale. Your conference is safe. Try again, and if it keeps happening, sign out and back in.
          </p>
          <button
            onClick={() => { setLoadFailed(false); void loadConference(); }}
            className="rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none transition-colors"
            style={{ backgroundColor: '#1B3828', color: '#EED98A', border: 'none', fontFamily: "var(--font-brand), sans-serif" }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ backgroundColor: '#EDE7D8' }}>
        <div className="max-w-md w-full text-center rounded-2xl p-8" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0' }}>
          <p style={{ fontSize: 10, color: '#B8844A', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.14em', fontWeight: 700, marginBottom: 12 }}>
            ACCESS DENIED
          </p>
          <h1 className="text-xl font-bold mb-2" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
            You Don&apos;t Have Access to Manage This Conference
          </h1>
          <p className="text-sm mb-6" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif" }}>
            You&apos;re not listed as an organizer of this conference. If you think this is a mistake, contact the conference&apos;s owner.
          </p>
          <button
            onClick={() => router.push('/')}
            className="rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none transition-colors"
            style={{ backgroundColor: '#1B3828', color: '#EED98A', border: 'none', fontFamily: "var(--font-brand), sans-serif" }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
          >
            ← Back to home
          </button>
        </div>
      </div>
    );
  }

  const SECTION_PERMS: Record<string, string> = {
    committees: 'committees', applications: 'applications', import: 'import', allocations: 'assignment',
    documents: 'documents',
    // The scoreboard is no longer a nav section, but the route is still
    // reachable by URL — so its permission mapping MUST stay. Deleting it would
    // turn a URL that used to be gated into one any organiser could open,
    // which is the opposite of removing a tab. It reuses the Committees key
    // because it is that section's live-session performance data.
    scoreboard: 'committees',
    // Awards are the closing act of the committees' work (chair slates,
    // scoreboard evidence), so they sit under the same permission key.
    awards: 'committees',
    communications: 'email_builder', financials: 'financials',
    'financial-aid': 'financials',
    settings: 'settings', jobs: 'job_board',
    store: 'store',
    // The Crisis page and its set-up are part of the committees' work (14 Dec 2026).
    crisis: 'committees',
  };
  const currentSegment = pathname.split('/')[3] ?? '';
  const sectionKey = SECTION_PERMS[currentSegment];
  // The Store is also open to `team` holders, as can_use_store() is in the
  // database, so a super admin saved before the Store existed keeps it.
  const sectionBlocked = !!conference && !isOwner && !!sectionKey && permissions[sectionKey] !== true
    && !(sectionKey === 'store' && permissions.team === true);

  if (sectionBlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ backgroundColor: '#EDE7D8' }}>
        <div className="max-w-md w-full text-center rounded-2xl p-8" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0' }}>
          <p style={{ fontSize: 10, color: '#B8844A', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.14em', fontWeight: 700, marginBottom: 12 }}>
            SECTION RESTRICTED
          </p>
          <h1 className="text-xl font-bold mb-2" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
            You Don&apos;t Have Access to This Section
          </h1>
          <p className="text-sm mb-6" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif" }}>
            Your organizer role for this conference doesn&apos;t include this section. Ask the conference owner to grant it.
          </p>
          <button
            onClick={() => router.push(`/manage/${slug}`)}
            className="rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none transition-colors"
            style={{ backgroundColor: '#1B3828', color: '#EED98A', border: 'none', fontFamily: "var(--font-brand), sans-serif" }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
          >
            ← Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <ManageContext.Provider value={manageContextValue}>
      {/* Base surface, one continuous ivory behind rail + content (body is white;
          without this the strip behind the rail reads as a different background) */}
      <style>{CHROME_CSS}</style>
      <div className="pointer-events-none fixed inset-0 z-0" style={{ backgroundColor: '#E9E1D1' }} />

      {/* The organiser-side notification host — the SAME stack and the same store
          the live committee session uses (`@/lib/sessionNotifications`), which is
          headless and has never been coupled to a committee. Exactly ONE host may
          be mounted per surface: it owns the single interval that advances every
          TTL, so a second one would run every countdown at double speed. This is
          that one for all of /manage.

          `topPx` clears this layout's floating top bar (the chair cockpit's is
          44px, which is the component default). Portaled to `document.body` — there is
          no `#fit-root` here — so no ancestor `overflow` can clip it. */}
      <NotificationStack topPx={88} />

      {/* Top bar: a white pill with the conference in it (Round 4, 22 Dec 2026) */}
      <header className="gv-top">
        <div className="gv-bar">
          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            {/* The ONE wordmark (src/components/BrandLogo.tsx). Below lg the full
                lockup would squeeze the conference's name, so the gavel mark
                stands alone there (public/README.md). */}
            <span className="hidden lg:inline-flex"><BrandLogo height={34} priority /></span>
            <Link href="/" aria-label="Gavelling home" className="inline-flex shrink-0 items-center rounded-md lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/gavel-mark.png" alt="Gavelling" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
            </Link>
            <span aria-hidden className="hidden h-[34px] w-px shrink-0 md:block" style={{ background: 'rgba(28,20,16,0.14)' }} />
            <span className="hidden shrink-0 sm:inline-flex">
              <LogoDisc src={conference?.logo_url} alt={conference?.acronym} size={36} fallbackText={(conference?.acronym ?? '?').slice(0, 2)} />
            </span>
            <Link href={`/manage/${slug}`} className="gv-bar-name">
              <span className="min-w-0">{conference ? conferenceAcronymLabel(conference) : '...'}</span>
              {conference && <span className="inline-flex shrink-0"><VerifiedCheck verified={conference.is_verified} showUnverified size={18} title={sealTitle} /></span>}
            </Link>
            {/* On phones View page lives in the menu, so it never squeezes the name. */}
            <Link href={`/conferences/${slug}`} className="gv-bar-link hidden sm:inline-block">View page</Link>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            {/* The money, once there is any: received (card plus recorded by hand) and still owed. */}
            {money && (receivedCents > 0 || owedCents > 0) && (
              <Link href={`/manage/${slug}/financials`} className="gv-bar-money hidden xl:inline-flex" aria-label={`Received ${formatCents(receivedCents, money.currency)}, still owed ${formatCents(owedCents, money.currency)}. Open Financials`}>
                <span>Received <b>{formatCents(receivedCents, money.currency)}</b></span>
                <span>Still owed <b>{formatCents(owedCents, money.currency)}</b></span>
              </Link>
            )}
            {/* A draft publishes from here; a public conference shares from here and
                unpublishes from the bottom of the menu. */}
            {conference && (
              <span className="hidden sm:inline-flex">
                {conference.is_public
                  ? <CrispButton size={40} onClick={() => setSharing(true)}>Share</CrispButton>
                  : <PublishControls conference={conference} onChanged={refreshConferenceQuiet} light />}
              </span>
            )}
            {/* Shared account menu (same hover-open dropdown as SiteNav) */}
            <ProfileAvatarMenu size={42} panelStyle={{ zIndex: 60 }} />
            <button
              type="button"
              className="md:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
              onClick={() => setMobileMenuOpen(v => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              style={{ color: '#1C1410' }}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      {sharing && conference && <ShareModal conference={conference} onClose={() => setSharing(false)} />}

      {/* Desktop floating rail, icons only, opens on hover */}
      <SideRail
        slug={slug}
        pathname={pathname}
        badges={navBadges}
        footer={conference?.is_public ? <PublishControls conference={conference} onChanged={refreshConferenceQuiet} light /> : undefined}
      />

      {/* Mobile drawer overlay */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40"
          data-gv-drawer
          style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="absolute left-0 top-0 bottom-0 flex flex-col"
            style={{ width: '290px', backgroundColor: '#FFFFFF', boxShadow: '8px 0 28px rgba(27,56,40,0.22)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-1 overflow-y-auto">
              {/* Phones: the status, Publish / Unpublish and View page live here (prompt 106). */}
              {conference && (
                <div className="sm:hidden flex flex-col gap-3 px-5 pt-5 pb-1">
                  <PublishControls conference={conference} onChanged={refreshConferenceQuiet} light />
                  <Link
                    href={`/conferences/${slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-sm font-bold focus:outline-none focus-visible:underline"
                    style={{ color: '#1B3828', textDecoration: 'underline', textUnderlineOffset: 3 }}
                  >
                    View page →
                  </Link>
                </div>
              )}
              <SidebarContent
                slug={slug}
                conference={conference}
                pathname={pathname}
                onNavClick={() => setMobileMenuOpen(false)}
                badges={navBadges}
                sealTitle={sealTitle}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main content beside the 60px rail. The top bar's height is PADDING, not
          margin: a top margin here collapsed through <body> and every manage page
          scrolled by the bar's height. */}
      <div
        className="relative z-10 md:ml-[88px]"
        style={{ paddingTop: 'var(--gv-mtop)', minHeight: '100vh', backgroundColor: '#E9E1D1' }}
      >
        {/* Read-only money banner. The ADMIN bundle opens every financial page
            in full and can change none of it; saying that up front beats a
            button that silently fails. */}
        {financialsReadOnly && (currentSegment === 'financials' || currentSegment === 'financial-aid') && (
          <div className="px-4 sm:px-6 md:px-10 pt-6">
            <p
              role="status"
              className="rounded-xl px-4 py-3 text-sm"
              style={{
                color: '#7A5A10', backgroundColor: 'rgba(182,135,31,0.12)',
                border: '1px solid rgba(182,135,31,0.32)', fontFamily: "var(--font-brand), sans-serif",
                lineHeight: 1.5, textWrap: 'pretty', maxWidth: 1080,
              }}
            >
              <strong style={{ fontWeight: 800 }}>View only.</strong>{' '}
              Your organizer role can see every financial detail here but cannot change any of
              them: fees, add-ons, vouchers, payout settings and invoice status are all locked.
            </p>
          </div>
        )}
        {children}
      </div>
    </ManageContext.Provider>
  );
}
