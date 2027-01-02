'use client';

// Participant view, the person tab. Orchestrates: role pill switcher (when
// the viewer has more than one application here), the pay-gated content for
// the selected application, and Q&R, the latter never gated. Payment itself
// lives on its own /pay page now, reached from the "YOUR APPLICATION" card.
// Deliberately has no conference summary card: the page around this tab
// already is one.

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from '@/app/conferences/IntentLink';
import { ClipboardList, CreditCard, FileText, FolderOpen, Gavel, Landmark, LayoutDashboard, LifeBuoy, LogOut, Pencil, Radio, Trophy, Users, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { roleFeeToday } from '@/lib/freeRegistration';
import { type FormBlock } from '@/lib/customQuestions';
import { SectionCardSkeleton } from '@/components/Skeleton';
import { SectionCard, OUTFIT, CARD_SHADOW, getGateState, roleLabel, statusPriority } from './shared';
import { AccessRow, CommitteesRow, DashboardLink, NextCard, OverviewPair, TeamSections, YouCard, useTeamSeat } from './RoleOverview';
import SeatCard from './delegation/overview/SeatCard';
import PositionPaperCard from './PositionPaperCard';
import { BTN_CLASS, secondaryBtn } from './delegation/leaderKit';
import { mainBtn } from './delegation/overview/SeatCard';
import { RejectedCard, WithdrawnCard } from './PayGate';
import PayToFinishCard from './PayToFinishCard';
import { useConferencePaymentsReady } from './PaymentsLocked';
import PressDeskEntry from './PressDeskEntry';
import CrisisEntry from './CrisisEntry';
import { DashboardShell, DashCard, OutlineLink, Pane, StatusRow, NextStepCard, NextStepReportProvider, useNextStepSlot, appStatusMark, nextStepSentence, type DashSection, type NextStep, type StatusRowInput } from './dashboardKit';
import PaymentPane from './PaymentPane';
import EmailReachNote from '@/components/EmailReachNote';
import DelegateParticipant from './DelegateParticipant';
import AdvisorParticipant from './AdvisorParticipant';
import ChairParticipant from './ChairParticipant';
import ObserverParticipant from './ObserverParticipant';
import RequestsPanel from './RequestsPanel';
import ApplyPointer from './ApplyPointer';
import ConferenceDocsSection, { useConferenceDocs, docForRole, DOC_READER_STATUSES } from './ConferenceDocsSection';
import ConferenceDocsExtra, { useMyConferenceDocs, requiredOutstanding, DocsRequiredNotice } from './ConferenceDocsExtra';
import DelegationOverview from './delegation/overview/DelegationOverview';
import LeaderUnderReviewCard from './LeaderUnderReviewCard';
import type { ParticipantApplication, ParticipantRoleConfig, ParticipantAllocation, ParticipantCommittee } from './types';
import { friendlyError, UserFacingError } from '@/lib/friendlyError';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { money } from '../pay/payApi';
import { useRoleMoney, type RoleMoney } from './roleMoney';
import { canSendAgain } from '@/lib/applicationWindow';
import { serverNow } from '@/lib/serverClock';

const DELEGATE_ROLES = new Set(['delegate', 'head-delegate']);

/** The secretariat and the conference staff: their Overview is their team seat. */
const TEAM_ROLES = new Set(['secretariat', 'staff']);

// The dashboard's sections per role (26 Sep 2026, MyMUN's sub-nav). While the
// pay gate is closed (under review, or a fee to settle first) only Overview,
// Payment and Support are offered: everything else would be the same lock card.
const OVERVIEW: DashSection = { key: 'overview', label: 'Overview', icon: LayoutDashboard };
const PAYMENT: DashSection = { key: 'payment', label: 'Payment', icon: CreditCard };
const SUPPORT: DashSection = { key: 'support', label: 'Support', icon: LifeBuoy };
const DOCUMENTS: DashSection = { key: 'documents', label: 'Documents', icon: FileText };
const DELEGATION: DashSection = { key: 'delegation', label: 'Delegation', icon: Users };
const COMMITTEES: DashSection = { key: 'committees', label: 'Committees', icon: Landmark };

/** In a delegation: a head delegate, a faculty advisor or a delegate with a
 *  society. Owner, 20 Oct 2026: Overview is back for them and is their OWN
 *  page (next step, Join session, documents needed back, their seat), drawn
 *  by DelegationOverview; Delegation is the second section, the leader or member
 *  card only. */
function inDelegation(app: ParticipantApplication): boolean {
  return !!app.society_id && (DELEGATE_ROLES.has(app.role) || app.role === 'faculty-advisor');
}

function sectionsFor(app: ParticipantApplication, gateOpen: boolean, hasConferenceDocs = false, chairAwards = false): DashSection[] {
  // While the pay gate is closed the role content is not drawn: Overview,
  // Payment and Support only, for every role.
  if (!gateOpen) return [OVERVIEW, PAYMENT, SUPPORT];
  const list = roleSections(app);
  // A chair's Awards tab (prompt 134), after Committee, only while it is open.
  if (app.role === 'chair' && chairAwards) {
    const at = list.findIndex(x => x.key === 'committee');
    list.splice(at + 1, 0, { key: 'awards', label: 'Awards', icon: Trophy });
  }
  // Conference Documents (11 Oct 2026) live in the Documents section; a role
  // without one (advisor, observer, staff) gets it, before Payment, only while
  // there is something to read.
  if (hasConferenceDocs && !list.some(x => x.key === 'documents')) {
    const at = list.findIndex(x => x.key === 'payment');
    list.splice(at < 0 ? list.length : at, 0, DOCUMENTS);
  }
  return list;
}

function roleSections(app: ParticipantApplication): DashSection[] {
  switch (app.role) {
    case 'delegate':
    case 'head-delegate':
      return app.society_id
        ? [OVERVIEW, DELEGATION, { key: 'committee', label: 'Committee', icon: Landmark }, DOCUMENTS, PAYMENT, SUPPORT]
        : [OVERVIEW, { key: 'committee', label: 'Committee', icon: Landmark }, DOCUMENTS, PAYMENT, SUPPORT];
    case 'chair':
      return [
        OVERVIEW,
        { key: 'committee', label: 'Committee', icon: Landmark },
        { key: 'session', label: 'Session', icon: Radio },
        DOCUMENTS, PAYMENT, SUPPORT,
      ];
    case 'faculty-advisor':
      return [OVERVIEW, DELEGATION, COMMITTEES, PAYMENT, SUPPORT];
    case 'observer':
      return [OVERVIEW, COMMITTEES, PAYMENT, SUPPORT];
    default:
      return [OVERVIEW, PAYMENT, SUPPORT];
  }
}

// Roles that can hold the Press Desk: a press seat (delegate), a press chair, an observer.
const PRESS_DESK_ROLES = new Set(['delegate', 'head-delegate', 'chair', 'observer']);

// Roles whose own dashboard reports its next step (useReportNextStep): the
// delegate (seat, room, paper) and the chair (the room, loaded inside).
const ROLES_WITH_OWN_STEP = new Set(['delegate', 'head-delegate', 'chair']);

/** The phone page's first card: what this person should do now. Money and
 *  review come first for every role; then the role's own step, else a plain
 *  "You're all set" with what happens next. */
function pageNextStep(o: {
  app: ParticipantApplication;
  conferenceSlug: string;
  conferenceName: string;
  locked: boolean;
  payNow: boolean;
  roleStep: NextStep | null;
  /** False while the conference has not set up payments: Pay now is drawn locked. */
  paymentsReady?: boolean | null;
  /** A delegation leader whose Delegation section is not open yet (it opens on acceptance). */
  leaderWaiting?: boolean;
  /** Nothing payable now and a proof of payment waits for the organisers (prompt 17). */
  proofInReview?: boolean;
  /** This application's money (my_pay_overview), to name what is owed; null before the read. */
  money?: RoleMoney | null;
}): NextStep | null {
  const pay = { label: 'Pay now', href: `/conferences/${o.conferenceSlug}/pay`, lockedSlug: o.paymentsReady === false ? o.conferenceSlug : undefined };
  // What is owed, named (prompt 84): "$45 for Delegate Ticket x 3, Registration Fee".
  const what = o.money && o.money.owedCents > 0
    ? `${money(o.money.owedCents, o.money.currency)}${o.money.owedNames ? ` for ${o.money.owedNames}` : ''}`
    : 'what you owe';
  if (o.proofInReview && !o.payNow) {
    return { kind: 'done', line: 'Your proof of payment is with the organisers. They will check it and let you know.' };
  }
  if (o.locked) {
    return { kind: 'action', line: `Pay ${what} to open your ${o.conferenceName} dashboard.`, action: pay };
  }
  if (o.app.status === 'submitted') {
    return o.payNow
      ? { kind: 'action', line: `Pay ${what} while the organisers review your application.`, action: pay }
      : {
          kind: 'done',
          line: o.leaderWaiting
            ? 'The organisers are reviewing your application. Once it is accepted you can invite your delegates from the Delegation section. You will get an email when they decide.'
            : 'The organisers are reviewing your application. You will get an email when they decide.',
        };
  }
  if (o.payNow) return { kind: 'action', line: `Pay ${what} to confirm your place.`, action: pay };
  if (o.app.status === 'checked-in') return { kind: 'done', line: 'You are checked in. Enjoy the conference.' };
  if (ROLES_WITH_OWN_STEP.has(o.app.role)) return o.roleStep;
  switch (o.app.role) {
    case 'faculty-advisor':
      return {
        kind: 'done',
        line: o.app.society_id
          ? 'Your delegation is in the Delegation section. The organisers email you when allocations go out.'
          : 'The organisers will link your delegation to your application.',
      };
    case 'observer':
      return { kind: 'done', line: 'The organisers will share the event details before the conference.' };
    default:
      return { kind: 'done', line: 'The organisers will share the next steps by email.' };
  }
}

function pickDefault(apps: ParticipantApplication[]): ParticipantApplication {
  return [...apps].sort((a, b) => statusPriority(a.status) - statusPriority(b.status))[0];
}

export interface ParticipantViewProps {
  /** The other roles still open to this person (the conference page's
   *  OtherRolesBlock, light tone), shown under a turn-down (prompt 83). */
  otherRoles?: (primaryRole: string) => React.ReactNode;
  conferenceId: string;
  conferenceSlug: string;
  conferenceStartDate: string | null;
  /** The conference's short name, for the locked Overview's sentence. */
  conferenceName?: string;
  myApplications: ParticipantApplication[];
  roleConfigs: ParticipantRoleConfig[];
  myAllocation: ParticipantAllocation | null;
  committees: ParticipantCommittee[];
  allocationSwapMode: string;
  /** The partner's own application site, when they take applications there (prompt 124). */
  externalApplyUrl?: string | null;
  /** True when the viewer runs this conference — they never "apply", so the
   *  empty state should say they're the organizer, not "you haven't applied". */
  isOrganizer?: boolean;
  /** Conference-level financial aid config (separate application, financial_aid_requests table). */
  financialAidEnabled: boolean;
  aidBlocks: FormBlock[];
  aidIntro: string | null;
  /** The role segment from /conferences/[slug]/role/[role], or null on the
   *  bare /role resolver route. Whenever this doesn't match a role the
   *  viewer actually holds (missing, wrong, or stale), the effect below
   *  resolves it to their default role. */
  initialRole: string | null;
  /** Correct a missing/unheld role in the URL. Owned by the parent, which
   *  swaps the role in place (history.replaceState) — this used to be a
   *  router.replace here, which reloaded the whole conference page just to
   *  put the right slug in the URL. */
  onResolveRole: (role: string) => void;
  /** The viewer picked one of their other applications. Same deal: a pushState
   *  so Back returns to the previous role, no navigation. */
  onSelectRole: (role: string) => void;
  /** True until this viewer's own applications and allocation for this
   *  conference are actually known (auth still resolving counts as loading
   *  too). While true, every branch below, signed-out prompt, "no
   *  applications" empty state, or real content, is unreachable, so an
   *  empty state can never render as a placeholder for data that just
   *  hasn't arrived yet. */
  participantDataLoading: boolean;
  /** > 0 when claim_my_imported_applications just attached previously
   *  unclaimed imported applications/allocations to this signed-in user on
   *  this load (an existing account whose organizer imported them, the
   *  counterpart to the signup claim flow). Drives a one-time quiet notice
   *  below; 0 means nothing changed. */
  justClaimedCount: number;
  /** The viewer withdrew one of their own pending applications. The parent
   *  owns `myApplications`, so it patches that row to 'withdrawn' in place
   *  rather than this view refetching the whole conference. */
  onApplicationWithdrawn?: (applicationId: string) => void;
  /** > 0 asks this view to open "Ask the Organisers" (the Apply card's
   *  Contact the organisers, for a conference with no contact email). */
  openSupportRequest?: number;
  /** Called once the request above was taken, so it fires once. */
  onSupportRequestHandled?: () => void;
}

export default function ParticipantView({
  conferenceId, conferenceSlug, conferenceStartDate, conferenceName, myApplications, roleConfigs, myAllocation, committees, allocationSwapMode, externalApplyUrl, isOrganizer = false,
  initialRole, onResolveRole, onSelectRole, participantDataLoading, justClaimedCount,
  onApplicationWithdrawn, openSupportRequest = 0, onSupportRequestHandled, otherRoles,
}: ParticipantViewProps) {
  const { user, session } = useAuth();
  const holdsInitialRole = !!initialRole && myApplications.some(a => a.role === initialRole);
  // Dismissible, not persisted anywhere, "dismissed on navigation" falls out
  // naturally: this component unmounts whenever the viewer leaves the You tab,
  // so leaving and coming back never resurrects a stale notice.
  const [claimNoticeDismissed, setClaimNoticeDismissed] = useState(false);

  // Withdraw your own pending application. Two-step, because it cannot be
  // undone from here: the applicant re-applies instead.
  const [withdrawConfirm, setWithdrawConfirm] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');

  // The dashboard section, remembered for the application it was picked on,
  // so switching role opens the other one on Overview.
  const [section, setSection] = useState<{ appId: string; key: string }>({ appId: '', key: 'overview' });
  // The chair's Awards tab is open (ChairParticipant reports it, prompt 134).
  const [chairAwardsTab, setChairAwardsTab] = useState(false);
  // The session's awards links end in #awards: open the chair's Awards tab once it exists.
  const awardsHashUsed = useRef(false);
  const onChairAwardsTab = useCallback((open: boolean) => {
    setChairAwardsTab(open);
    if (!open || awardsHashUsed.current || typeof window === 'undefined' || window.location.hash !== '#awards') return;
    awardsHashUsed.current = true;
    const chairApp = myApplications.find(a => a.role === 'chair');
    if (chairApp) setSection({ appId: chairApp.id, key: 'awards' });
  }, [myApplications]);

  // "Contact the organisers" on a conference with no contact email: open the
  // Ask the Organisers section of the application on screen and bring it
  // into view. The scroll waits a beat so the parent's own tab-switch scroll
  // correction (which runs after this effect) does not undo it.
  useEffect(() => {
    if (!openSupportRequest || myApplications.length === 0) return;
    const app = (holdsInitialRole ? myApplications.find(a => a.role === initialRole) : null) ?? pickDefault(myApplications);
    setSection({ appId: app.id, key: 'support' });
    onSupportRequestHandled?.();
    window.setTimeout(() => {
      document.getElementById('ask-organisers')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 120);
  }, [openSupportRequest, myApplications, holdsInitialRole, initialRole, onSupportRequestHandled]);

  // The role dashboard's own next step (delegate, chair), reported upward.
  const [roleStep, reportRoleStep] = useNextStepSlot();
  // Paying waits until the conference sets up how it gets paid (prompt 108); applying never does.
  const paymentsReady = useConferencePaymentsReady(conferenceId);

  // Conference-wide documents (Documents → For everyone). Read only when one
  // of this person's applications here is accepted, assigned or checked in.
  const conferenceDocs = useConferenceDocs(
    conferenceId,
    !!user && myApplications.some(a => DOC_READER_STATUSES.has(a.status)),
  );

  // Document Uploads (prompt 112): the documents of the application on screen,
  // as the server decides them. 'off' (switch off, or a failed read) keeps the
  // classic card above exactly as it was. Read here, above every early return.
  const docsApp = myApplications.length > 0
    ? ((holdsInitialRole ? myApplications.find(a => a.role === initialRole) : null) ?? pickDefault(myApplications))
    : null;
  const myDocs = useMyConferenceDocs(conferenceId, docsApp?.id ?? null, !!user);
  // A secretariat or staff member on the team: their own team row (title and
  // what they can open), read here above every early return.
  const teamSeat = useTeamSeat(conferenceId, !!docsApp && TEAM_ROLES.has(docsApp.role) && isOrganizer);

  // Resolver (/role) and "not holding that role" fallback (/role/[role] for
  // a role the viewer doesn't actually have) both land here: once
  // applications are known, settle on the default role's real URL.
  useEffect(() => {
    if (!user || myApplications.length === 0 || holdsInitialRole) return;
    onResolveRole(pickDefault(myApplications).role);
  }, [user, myApplications, holdsInitialRole, onResolveRole]);

  function selectApplication(app: ParticipantApplication) {
    setWithdrawConfirm(false);
    setWithdrawError('');
    onSelectRole(app.role);
  }

  // `applications` has no participant DELETE policy, and the "update own
  // submitted" RLS policy cannot move status OFF 'submitted' (its USING
  // clause doubles as the WITH CHECK). So this goes through the same
  // SECURITY DEFINER RPC the apply flow's edit mode already uses: it
  // re-verifies auth.uid() owns the row, refuses anything that is not still
  // 'submitted', flips the status and refunds any Gavelling credit that was
  // held — the identical refund path a rejection takes
  // (refund_credit_for_application), never a new one.
  async function handleWithdraw(applicationId: string) {
    if (!session) { setWithdrawError('Your session expired. Please sign in again.'); return; }
    setWithdrawing(true);
    setWithdrawError('');
    try {
      const supabase = getAuthedClient(session.access_token);
      const { data, error } = await supabase.rpc('withdraw_application', { p_application_id: applicationId });
      if (error) throw error;
      const result = data as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new UserFacingError(result?.error ?? 'Could not withdraw your application. Please try again.');
      setWithdrawConfirm(false);
      refreshCreditsEverywhere();
      onApplicationWithdrawn?.(applicationId);
    } catch (err: unknown) {
      setWithdrawError(friendlyError(err, 'Could not withdraw your application. Please try again.'));
    } finally {
      setWithdrawing(false);
    }
  }

  // A special fee is never hidden (owner, 12 Nov 2026): a person at a special
  // price owes that, so it is today's fee for the gate and the status row
  // (special_fee_reason, read once per selected application, keyed on its id).
  const specialAppId = myApplications.length > 0
    ? ((holdsInitialRole ? myApplications.find(a => a.role === initialRole) : null) ?? pickDefault(myApplications)).id
    : null;
  const [specialFee, setSpecialFee] = useState<{ appId: string; special: number | null } | null>(null);
  useEffect(() => {
    if (!specialAppId) return;
    let alive = true;
    void (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const { data, error } = await client.rpc('special_fee_reason', { p_application_id: specialAppId });
        const d = (data ?? null) as { ok?: boolean; special?: number | null } | null;
        if (!alive || error || !d?.ok) return;
        setSpecialFee({ appId: specialAppId, special: d.special === null || d.special === undefined ? null : Number(d.special) });
      } catch { /* keep the normal fee */ }
    })();
    return () => { alive = false; };
  }, [specialAppId]);

  // This application's money only (prompt 84): my_pay_overview cut down to its own
  // invoices, the same totals /pay shows. What is in review, still to pay and paid,
  // and whether a delegation covers the ticket. A failed read leaves the page as before.
  const roleMoney = useRoleMoney(conferenceId, { applicationId: specialAppId }, user?.id ?? null);

  if (participantDataLoading) {
    return (
      <div className="flex flex-col gap-6">
        <SectionCardSkeleton />
        <SectionCardSkeleton />
      </div>
    );
  }

  if (!user) {
    const next = `/conferences/${conferenceSlug}/role${initialRole ? `/${initialRole}` : ''}`;
    return <ApplyPointer conferenceSlug={conferenceSlug} signedOut next={next} />;
  }
  // The organizer never "applies" to their own conference — don't nudge them
  // to apply; tell them they run it and point to the manage dashboard.
  if (isOrganizer && myApplications.length === 0) {
    return (
      <SectionCard>
        <div className="flex flex-col items-center text-center py-8">
          <Gavel size={34} strokeWidth={1.5} aria-hidden className="mb-3" style={{ color: '#1C1410' }} />
          <p className="text-[19px] font-semibold mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
            You&apos;re the organizer
          </p>
          <p className="text-[13.5px] mb-5 max-w-sm" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.6 }}>
            You run this conference. There&apos;s nothing to apply for here. Manage applications,
            committees and your public page from the organizer dashboard.
          </p>
          <Link
            href={`/manage/${conferenceSlug}`}
            className={BTN_CLASS}
            style={mainBtn}
          >
            <LayoutDashboard size={16} strokeWidth={1.5} aria-hidden />
            Manage conference
          </Link>
        </div>
      </SectionCard>
    );
  }
  if (myApplications.length === 0) {
    return <ApplyPointer conferenceSlug={conferenceSlug} signedOut={false} externalApplyUrl={externalApplyUrl} />;
  }

  // While the redirect effect above corrects a missing or unheld role in the
  // URL, render the eventual default selection rather than flashing the
  // wrong role's content in the meantime.
  const selected = (holdsInitialRole ? myApplications.find(a => a.role === initialRole) : null) ?? pickDefault(myApplications);
  // The role chooser lists live roles only (prompt 97); withdrawn ones are a line of links beneath it.
  const liveApplications = myApplications.filter(a => a.status !== 'withdrawn');
  const pastApplications = myApplications.filter(a => a.status === 'withdrawn');
  const roleConfig = roleConfigs.find(rc => rc.role === selected.role) ?? null;
  const paymentTiming = roleConfig?.payment_timing ?? 'anytime';
  // Locked only when the organiser turned on "Hide dashboard until payment"
  // and this role charges a fee today (see getGateState).
  const specialToday = specialFee && specialFee.appId === selected.id && specialFee.special !== null && Number.isFinite(specialFee.special) ? specialFee.special : null;
  const feeToday = specialToday ?? roleFeeToday(roleConfig);
  const gateState = getGateState(paymentTiming, selected.status, selected.payment_status, feeToday, roleConfig?.hide_dashboard_until_paid === true);

  const isDelegateRole = DELEGATE_ROLES.has(selected.role);
  // A delegate is "Allocated" only once their seat is SENT (prompt 84, note 33): until then
  // the chip and every status mark say Accepted. myAllocation holds sent seats only.
  const shownStatus = (app: ParticipantApplication) =>
    app.status === 'assigned' && DELEGATE_ROLES.has(app.role) && !myAllocation ? 'accepted' : app.status;
  const selectedStatus = shownStatus(selected);
  const isLeader = (selected.role === 'faculty-advisor' || selected.role === 'head-delegate') && !!selected.society_id;
  const gateOpen = gateState === 'full';
  const docsExtraOn = myDocs.state.status === 'on';
  const extraDocs = myDocs.state.status === 'on' ? myDocs.state.data : null;
  const roleDocs = gateOpen && myDocs.state.status === 'off' && DOC_READER_STATUSES.has(selected.status)
    ? conferenceDocs.filter(d => docForRole(d, selected.role, {
        isHeadDelegate: selected.is_head_delegate === true,
        isChair: !!user && committees.some(c => (c.chair_user_ids ?? []).includes(user.id)),
      }))
    : [];
  const hasDocs = docsExtraOn ? gateOpen && (extraDocs?.documents.length ?? 0) > 0 : roleDocs.length > 0;
  const docsDue = gateOpen && extraDocs && extraDocs.warnings > 0 ? requiredOutstanding(extraDocs.documents) : [];
  // A delegate's Documents section draws the conference documents to READ as
  // its third part, beside the paper and the study guide (owner, 22 Oct 2026);
  // the card below then keeps only the ones the organisers want sent back.
  const docsInRole = isDelegateRole && gateOpen;
  const additionalDocs = !docsInRole ? [] : extraDocs ? extraDocs.documents.filter(d => !d.can_send_back) : roleDocs;
  const paneExtraDocs = extraDocs && docsInRole ? { ...extraDocs, documents: extraDocs.documents.filter(d => d.can_send_back) } : extraDocs;
  const showDocsPane = hasDocs && (!docsInRole || (paneExtraDocs?.documents.length ?? 0) > 0);
  const sections = sectionsFor(selected, gateOpen, hasDocs, chairAwardsTab);
  // In a delegation with the gate open, Overview is drawn by DelegationOverview.
  const delegationOverview = gateOpen && inDelegation(selected);
  // A section that no longer exists for this application (a role switch, the
  // gate closing) falls back to the first one, Overview.
  const wantedSection = section.appId === selected.id ? section.key : 'overview';
  const homeSection = sections[0]?.key ?? 'overview';
  const activeSection = sections.some(x => x.key === wantedSection) ? wantedSection : homeSection;
  const overviewKey = 'overview';
  const selectSection = (key: string) => setSection({ appId: selected.id, key });

  const docsNotice = docsDue.length > 0 ? (
    <DocsRequiredNotice
      conferenceName={conferenceName || 'This conference'}
      docs={docsDue}
      onGo={() => {
        selectSection('documents');
        window.setTimeout(() => {
          document.getElementById('conference-documents')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }, 60);
      }}
    />
  ) : null;

  const proofInReview = !!roleMoney && roleMoney.inReviewCents > 0 && roleMoney.owedCents === 0;
  // Pay now only while something of THIS role is still to pay (a covered ticket never is);
  // before the read lands, the application's own state decides as before.
  const payNow = !(paymentTiming === 'after_acceptance' && selected.status === 'submitted')
    && (roleMoney
      ? roleMoney.owedCents > 0
      : feeToday !== 0 && !(selected.payment_status === 'paid' || selected.payment_status === 'waived'));
  const nextStep = pageNextStep({
    app: selected,
    conferenceSlug,
    conferenceName: conferenceName || 'conference',
    locked: gateState === 'locked',
    payNow,
    // A role step only counts while that role's dashboard is on the page.
    roleStep: gateOpen ? roleStep : null,
    paymentsReady,
    leaderWaiting: isLeader && !gateOpen,
    proofInReview,
    money: roleMoney,
  });

  // Opens another section from Overview (the delegation Overview): the desktop
  // switches section, the phone page scrolls to it.
  const openSection = (key: string) => {
    selectSection(key);
    window.setTimeout(() => {
      document.getElementById(`you-${key}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  };

  // Overview for anyone in a delegation (owner, 21 Oct 2026: head delegates,
  // faculty advisors and plain delegates see the same layout): the next step
  // (Join session while the room is live, documents needed back), then Your
  // Seat (an advisor: their committees) beside Your Delegation, a leader's
  // position papers, and the Deadlines. Its own read keeps the seat fresh
  // after a leader allocates themselves (DelegationOverview).
  const delegationLead = delegationOverview && selected.society_id ? (
    <DelegationOverview
      conferenceId={conferenceId}
      conferenceSlug={conferenceSlug}
      conferenceStartDate={conferenceStartDate}
      societyId={selected.society_id}
      application={selected}
      committees={committees}
      myAllocation={myAllocation}
      feeToday={feeToday}
      step={nextStep}
      notice={docsNotice}
      showDone={selected.role === 'faculty-advisor'}
      active={activeSection === 'overview'}
      onOpenSection={openSection}
    />
  ) : null;

  const roleContent = isDelegateRole ? (
    <DelegateParticipant
      conferenceId={conferenceId}
      conferenceSlug={conferenceSlug}
      conferenceStartDate={conferenceStartDate}
      application={selected}
      myAllocation={myAllocation}
      committees={committees}
      allocationSwapMode={allocationSwapMode}
      section={activeSection}
      onSelectSection={selectSection}
      additionalDocs={additionalDocs}
    />
  ) : selected.role === 'faculty-advisor' ? (
    <AdvisorParticipant
      conferenceId={conferenceId}
      conferenceSlug={conferenceSlug}
      conferenceStartDate={conferenceStartDate}
      application={selected}
      allocationSwapMode={allocationSwapMode}
      section={activeSection}
      onSelectSection={selectSection}
    />
  ) : selected.role === 'chair' ? (
    <ChairParticipant conferenceId={conferenceId} conferenceSlug={conferenceSlug} section={activeSection} onAwardsTab={onChairAwardsTab} onSelectSection={selectSection} />
  ) : selected.role === 'observer' ? (
    <ObserverParticipant conferenceId={conferenceId} conferenceStartDate={conferenceStartDate} section={activeSection} />
  ) : null;

  // Every role outside a delegation (but the chair, whose dashboard draws its
  // own) gets the two-card Overview (RoleOverview): what you are and where you
  // sit on the left, What's Next on the right.
  const statusInput: StatusRowInput = {
    role: selected.role,
    status: selectedStatus,
    paymentStatus: selected.payment_status,
    selfPaid: selected.self_paid,
    amountPaid: selected.amount_paid,
    feeToday,
    paymentTiming,
    hasAllocation: !!myAllocation,
    paperDeadline: myAllocation?.conference_committees?.position_paper_deadline ?? null,
    hasSociety: !!selected.society_id,
    locked: gateState === 'locked',
    inReview: proofInReview,
    money: roleMoney,
  };
  const seatCommittee = myAllocation ? committees.find(c => c.id === myAllocation.conference_committee_id) ?? null : null;
  const openCommittees = gateOpen && sections.some(x => x.key === 'committees') ? () => openSection('committees') : undefined;
  const overviewLeft = isDelegateRole && gateOpen ? (
    <SeatCard
      seat={myAllocation}
      committee={seatCommittee}
      paperTile={myAllocation ? (
        <PositionPaperCard variant="tile" conferenceId={conferenceId} conferenceSlug={conferenceSlug} myAllocation={myAllocation} />
      ) : undefined}
    />
  ) : selected.role === 'observer' ? (
    <YouCard role={selected.role} status={selectedStatus}>
      <CommitteesRow committees={committees} line="Follow every committee's session once sessions open." onOpen={openCommittees} />
    </YouCard>
  ) : selected.role === 'faculty-advisor' ? (
    <YouCard role={selected.role} status={selectedStatus}>
      <AccessRow
        icon={Users}
        title="Your delegation"
        line={selected.society_id ? 'Your delegation shows here once your dashboard opens.' : 'No delegation on file for this application yet. The organisers link it to your application.'}
      />
      <CommitteesRow committees={committees} line="Follow the rooms your delegates sit in once sessions open." onOpen={openCommittees} />
    </YouCard>
  ) : TEAM_ROLES.has(selected.role) ? (
    <YouCard role={selected.role} status={selectedStatus} title={teamSeat?.publicTitle ?? null}>
      <AccessRow
        icon={LayoutDashboard}
        title="Organiser dashboard"
        line={isOrganizer
          ? (teamSeat ? 'You are on the organising team. You can open:' : 'You are on the organising team.')
          : selected.status === 'submitted'
            ? 'The organisers add you to the team once they accept your application.'
            : 'The organisers have not added you to the organising team yet.'}
        action={isOrganizer ? <DashboardLink slug={conferenceSlug} primary={!(nextStep?.kind === 'action' && nextStep.action)} /> : undefined}
      >
        {isOrganizer && teamSeat && <TeamSections seat={teamSeat} />}
      </AccessRow>
    </YouCard>
  ) : (
    <YouCard role={selected.role} status={selectedStatus} />
  );
  const roleOverview = (
    <OverviewPair
      left={overviewLeft}
      right={(
        <NextCard
          step={nextStep}
          fallbackLine={nextStepSentence(statusInput)}
          status={selectedStatus}
          payment={statusInput}
          onAsk={() => openSection('support')}
        />
      )}
    />
  );

  const closed = selected.status === 'withdrawn' || selected.status === 'rejected';

  // Every role's dashboard is ONE page below lg (10 Oct 2026, delegates
  // first; every role the same day, owner: "there is still multiple tabs in
  // you ... not yet clear enough"). No pill row: the page opens on ONE card
  // that says what to do now (pay, join the room, hand in the paper, or
  // "You're all set"), then the role's own sections in the order that
  // matters (each under a heading), then Payment, the application and the
  // questions. From lg (xl until 20 Oct 2026, owner: "wider, with the tabs on
  // the side") the sub-nav and one section at a time: the DOM order below
  // changes nothing there.
  const stacked = true;
  const paymentPane = (
    <Pane show={activeSection === 'payment'} title="Payment" icon={CreditCard}>
      <PaymentPane
        application={selected}
        conferenceId={conferenceId}
        conferenceSlug={conferenceSlug}
        userId={user?.id ?? null}
        feeToday={feeToday}
        paymentTiming={paymentTiming}
        isLeader={isLeader}
        money={roleMoney}
        statusInput={statusInput}
      />
    </Pane>
  );

  return (
    <div className="flex flex-col gap-5">
      <EmailReachNote conferenceName={conferenceName || 'This conference'} />
      {justClaimedCount > 0 && !claimNoticeDismissed && (
        <SectionCard className="!py-3 !px-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13.5px]" style={{ color: 'var(--gv-main-mid)', fontFamily: OUTFIT, margin: 0 }}>
              We found your registration and attached it to your account.
            </p>
            <button
              onClick={() => setClaimNoticeDismissed(true)}
              className="flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)] rounded-full"
              style={{ color: '#6B5F52', background: 'none', border: 'none', cursor: 'pointer', padding: 14, margin: -10 }}
              aria-label="Dismiss"
            >
              <X size={15} />
            </button>
          </div>
        </SectionCard>
      )}

      {/* More than one application here: pick which one the dashboard shows.
          Below lg (10 Oct 2026) ONE clear chooser at the top: a big card per
          role, the role large and its status as icon + word beneath, the
          one on screen ringed. One role at a time rather than every role's
          page stacked: each role has its own payment, papers and questions,
          and stacking them would repeat all three. From lg the pill row. */}
      {liveApplications.length > 1 && (
        <>
        <div className="lg:hidden" role="group" aria-label="Your roles at this conference">
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: '#6B5F52', margin: '0 0 8px 0' }}>
            You have {liveApplications.length} roles here. Pick one to see its page.
          </p>
          <div className="grid grid-cols-2 gap-3">
            {liveApplications.map(app => {
              const active = app.id === selected.id;
              const st = appStatusMark(shownStatus(app));
              const StIcon = st.icon;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => selectApplication(app)}
                  aria-pressed={active}
                  className="text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--gv-accent)]"
                  style={{
                    minHeight: 72, padding: '12px 16px', borderRadius: 16, cursor: 'pointer',
                    border: 'none', backgroundColor: '#FFFFFF',
                    boxShadow: active ? `inset 0 0 0 2px var(--gv-main), ${CARD_SHADOW}` : CARD_SHADOW,
                  }}
                >
                  <span className="block [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, color: active ? 'var(--gv-main)' : '#1C1410', lineHeight: 1.25 }}>
                    {roleLabel(app.role)}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: st.color }}>
                    <StIcon size={14} strokeWidth={2.2} aria-hidden />
                    {st.word}
                  </span>
                  {active && <span className="sr-only">, showing now</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div role="group" aria-label="Your roles at this conference" className="hidden lg:flex flex-wrap gap-2">
          {liveApplications.map(app => {
            const active = app.id === selected.id;
            const st = appStatusMark(shownStatus(app));
            const StIcon = st.icon;
            return (
              <button
                key={app.id}
                onClick={() => selectApplication(app)}
                aria-pressed={active}
                className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)]"
                style={{
                  minHeight: 44, padding: '0 16px', borderRadius: 999, cursor: 'pointer',
                  border: 'none',
                  backgroundColor: active ? '#FFFFFF' : 'transparent',
                  boxShadow: active ? CARD_SHADOW : 'inset 0 0 0 1.5px rgba(28,20,16,0.18)',
                  color: active ? 'var(--gv-main)' : '#6B5F52',
                  fontFamily: OUTFIT, fontSize: 14, fontWeight: active ? 800 : 600,
                }}
              >
                <StIcon size={15} strokeWidth={2.2} aria-hidden style={{ color: st.color }} />
                {/* The role and its state, both read (prompt 83): "Chair · Not accepted". */}
                {roleLabel(app.role)}
                <span aria-hidden style={{ color: 'rgba(28,20,16,0.3)' }}>·</span>
                <span style={{ fontWeight: 600, color: st.color }}>{st.word}</span>
              </button>
            );
          })}
        </div>
        </>
      )}
      {/* Withdrawn applications leave the chooser (prompt 97): one small line, each role a link to its page as before. */}
      {pastApplications.length > 0 && (
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: '#6B5F52', margin: 0, lineHeight: 1.5 }}>
          Past applications:{' '}
          {pastApplications.map((app, i) => (
            <span key={app.id}>
              {i > 0 && ', '}
              <button
                type="button"
                onClick={() => selectApplication(app)}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)] rounded"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: '#1C1410', textDecoration: 'underline', textUnderlineOffset: 3 }}
              >
                {roleLabel(app.role)}
              </button>
              {' '}(withdrawn)
            </span>
          ))}
        </p>
      )}

      {closed ? (
        <>
          {selected.status === 'withdrawn' ? (
            // Same reasoning as rejected: a withdrawn application has no fee to
            // settle and no committee to prepare for, so this replaces the
            // dashboard rather than sitting above it.
            <WithdrawnCard conferenceSlug={conferenceSlug} role={selected.role} />
          ) : (
            // Payment and role content are meaningless once rejected, replaces
            // both rather than gating them (a rejection isn't a pay-gate state).
            <RejectedCard
              conferenceSlug={conferenceSlug}
              role={selected.role}
              organizerNote={selected.organizer_note}
              allowResubmission={canSendAgain(selected.role, roleConfig, selected.rejection_count, serverNow())}
            />
          )}
          {/* After a turn-down: the roles still open to them that they have
              not applied for (never the one they were turned down for), the
              same OtherRolesBlock as Overview (prompt 83). */}
          {selected.status === 'rejected' && otherRoles?.(selected.role)}
          <RequestsPanel conferenceId={conferenceId} applicationId={selected.id} myApplications={myApplications} activeRole={selected.role} />
        </>
      ) : gateState === 'pay_to_finish' ? (
        // Pay when they apply, not paid yet: the application is not sent, so nothing else shows.
        <PayToFinishCard conferenceId={conferenceId} conferenceSlug={conferenceSlug} applicationId={selected.id} role={selected.role} />
      ) : (
        <DashboardShell
          key={selected.id}
          sections={sections}
          active={activeSection}
          onSelect={selectSection}
          ariaLabel={`${roleLabel(selected.role)} dashboard`}
          stackBelowLg={stacked}
        >
          <div className="flex flex-col gap-6">
            {/* Overview: MyMUN's three facts first, never gated. Below xl the
                next-step card takes their place (status at its top right,
                "what happens next" as its one line), so nothing repeats.
                Anyone in a delegation gets DelegationOverview instead, on every
                width (no status chip; owner, 20 Oct 2026): next step, seat,
                delegation and deadlines (owner, 21 Oct 2026). */}
            {delegationOverview ? (
            <Pane show={activeSection === 'overview'}>{delegationLead}</Pane>
            ) : (
            selected.role === 'chair' ? (
            <Pane show={activeSection === 'overview'}>
              {nextStep && <NextStepCard step={nextStep} status={selectedStatus} />}
              {docsNotice}
              <div className="hidden xl:block">
              <StatusRow input={statusInput} />
              </div>
              {gateState === 'locked' && (
                <p className="hidden xl:block" style={{ fontFamily: OUTFIT, fontSize: 14, color: '#5A5046', lineHeight: 1.55, marginTop: 14 }}>
                  {conferenceName || 'This conference'} shows your full dashboard once your payment is in. Pay in the Payment section to see your committee, documents and more.
                </p>
              )}
            </Pane>
            ) : (
            <Pane show={activeSection === 'overview'}>
              {/* A leader under review: why there is no Delegation section yet (owner, 4 Nov 2026). */}
              {isLeader && selected.status === 'submitted' && !gateOpen && <LeaderUnderReviewCard />}
              {docsNotice}
              {roleOverview}
            </Pane>
            )
            )}

            {/* The role's own sections. Mounted once; each hides the panes
                that are not showing. Behind the pay gate exactly as before:
                while it is closed the nav offers only Overview, Payment and
                Support, and Overview's status row says what to do. The role
                reports its next step to the card above. */}
            <NextStepReportProvider value={reportRoleStep}>
              {gateOpen ? roleContent : null}
            </NextStepReportProvider>

            {/* Press Desk (12 Oct 2026): only for the press of this conference (a press
                committee's seat holders and chairs) and accepted observers; the card asks
                the database and draws nothing for anyone else, or while the SQL is pending. */}
            {gateOpen && PRESS_DESK_ROLES.has(selected.role) && (
              <PressDeskEntry conferenceId={conferenceId} conferenceSlug={conferenceSlug} show={activeSection === overviewKey} />
            )}

            {gateOpen && <CrisisEntry conferenceSlug={conferenceSlug} show={activeSection === overviewKey} />}

            {/* Conference Documents: the Rules of Procedure, logistics and the
                rest the organisers shared with everyone accepted. In the
                Documents section; its own heading on the phone page. */}
            {showDocsPane && (
              <Pane show={activeSection === 'documents'} title={docsInRole ? 'Documents to Send Back' : 'Conference Documents'} icon={FolderOpen} anchor="conference-documents">
                {paneExtraDocs
                  ? <ConferenceDocsExtra conferenceId={conferenceId} data={paneExtraDocs} onChanged={() => { void myDocs.reload(); }} />
                  : <ConferenceDocsSection docs={roleDocs} />}
              </Pane>
            )}

            {paymentPane}

            {/* MyMUN keeps "withdraw" at the bottom of My application; so do
                we (on the phone page it is its own section, before the
                questions; on desktop it closes Overview as before). */}
            {selected.status === 'submitted' && (
              <Pane show={activeSection === overviewKey} title="Your Application" icon={ClipboardList}>
                <DashCard>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-[14px]" style={{ color: '#1C1410', fontFamily: OUTFIT, fontWeight: 600, margin: 0 }}>
                      Need to change something before it&apos;s reviewed?
                    </p>
                    <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                      <OutlineLink href={`/conferences/${conferenceSlug}/apply?role=${selected.role}&edit=1`}>
                        <Pencil size={15} aria-hidden />
                        Edit application
                      </OutlineLink>
                      {/* Quieter than Edit on purpose: withdrawing is the rarer
                          choice and cannot be undone from here. */}
                      <button
                        onClick={() => { setWithdrawConfirm(true); setWithdrawError(''); }}
                        className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)]"
                        style={{ minHeight: 44, padding: '0 12px', borderRadius: 10, border: 'none', background: 'transparent', color: '#8B2020', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}
                      >
                        <LogOut size={15} aria-hidden />
                        Withdraw
                      </button>
                    </div>
                  </div>

                  {withdrawConfirm && (
                    <div className="mt-4 rounded-xl px-4 py-3.5" style={{ backgroundColor: 'rgba(139,32,32,0.05)' }}>
                      <p className="text-[14px] font-bold mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                        Withdraw this application?
                      </p>
                      <p className="text-[13px] mb-3" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.6 }}>
                        It stops being reviewed by the organizing team. Any Gavelling credit
                        you spent is refunded. This cannot be undone from your account.
                      </p>
                      {withdrawError && (
                        <p className="text-[13px] mb-3" role="alert" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
                          {withdrawError}
                        </p>
                      )}
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => handleWithdraw(selected.id)}
                          disabled={withdrawing}
                          className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8B2020]"
                          style={{ minHeight: 44, padding: '0 18px', borderRadius: 10, backgroundColor: withdrawing ? 'rgba(139,32,32,0.4)' : '#8B2020', color: '#FFFFFF', border: 'none', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, cursor: withdrawing ? 'not-allowed' : 'pointer' }}
                        >
                          {withdrawing ? 'Withdrawing…' : 'Yes, withdraw'}
                        </button>
                        <button
                          onClick={() => { setWithdrawConfirm(false); setWithdrawError(''); }}
                          disabled={withdrawing}
                          className={BTN_CLASS}
                          style={{ ...secondaryBtn, cursor: withdrawing ? 'not-allowed' : 'pointer' }}
                        >
                          Keep it
                        </button>
                      </div>
                    </div>
                  )}
                </DashCard>
              </Pane>
            )}

            {/* Questions & requests, never gated. */}
            <Pane show={activeSection === 'support'} anchor="ask-organisers">
              <RequestsPanel conferenceId={conferenceId} applicationId={selected.id} myApplications={myApplications} activeRole={selected.role} />
            </Pane>
          </div>
        </DashboardShell>
      )}
    </div>
  );
}
