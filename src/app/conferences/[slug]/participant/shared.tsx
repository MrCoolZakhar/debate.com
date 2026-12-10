'use client';

// Shared primitives for the participant view (person tab). Small and
// self-contained on purpose, duplicated from ConferenceDetailClient's own
// SectionCard rather than imported, since ConferenceDetailClient imports
// ParticipantView and an import back the other way would cycle.

import { useEffect, useState } from 'react';
import { CheckCircle2, CircleDashed, Hourglass, MinusCircle, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';

export const OUTFIT = "var(--font-brand), sans-serif";

/** The participant dashboard's one card shadow: a hairline of forest and a
 *  soft drop, so a white card lifts off the ivory page. */
export const CARD_SHADOW = '0 0 0 1px color-mix(in srgb, var(--gv-main) 6%, transparent), 0 1px 2px color-mix(in srgb, var(--gv-main) 5%, transparent), 0 12px 32px -14px color-mix(in srgb, var(--gv-main) 22%, transparent)';

export function SectionCard({ children, className = '', id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <div
      id={id}
      className={`rounded-[20px] p-5 md:p-6 ${className}`}
      style={{
        // A white card with a soft forest-tinted shadow on the ivory page
        // (CLAUDE.md §8 taste board: "white card with a soft shadow"), never a
        // hairline-bordered ivory slab.
        backgroundColor: '#FFFFFF',
        boxShadow: CARD_SHADOW,
      }}
    >
      {children}
    </div>
  );
}

// ── Pay gate state ───────────────────────────────────────────────────────────
// Single source of truth for "is this application's gated content visible /
// is payment actionable yet", shared by PayGate (content) and the /pay page
// (the "available once accepted" note).

export type GateState = 'full' | 'locked' | 'under_review' | 'pay_to_finish';

const PAID_STATUSES = new Set(['paid', 'waived']);
const ACCEPTED_STATUSES = new Set(['accepted', 'assigned', 'checked-in']);

/**
 * `roleFeeToday` is the fee this role charges today (src/lib/freeRegistration.ts,
 * always through activePhaseFee). A role charging nothing can never reach
 * 'locked': there is no fee to settle, so "Unlocks once your registration is
 * paid" was a door with no key. Free applications are stamped 'paid' on
 * arrival by the database now, so this is belt and braces — it also covers a
 * role whose fee is dropped to zero after people have applied, which no
 * backfill can reach. Left at -1 ("unknown") by any caller that does not know
 * the fee, which keeps that caller's behaviour exactly as it was.
 *
 * 'under_review' is untouched: that one is about acceptance, not money, and a
 * free after-acceptance role still opens up when they are accepted.
 */
export function getGateState(
  paymentTiming: string,
  applicationStatus: string,
  paymentStatus: string,
  roleFeeToday = -1,
  hideDashboardUntilPaid = false,
): GateState {
  // Pay when they apply (prompt 8, 1 Dec 2026): saved but not sent until it is
  // paid, so the dashboard is only the pay-to-finish card.
  if (applicationStatus === 'payment_pending') return 'pay_to_finish';
  // (29 Sep 2026, owner) Payment NEVER locks the role page unless the
  // organiser turned on "Hide dashboard until payment"
  // (application_role_configs.hide_dashboard_until_paid, off by default).
  // payment_timing only decides WHEN people can pay. Before this, every role
  // but 'anytime' hid all sections of an accepted, unpaid participant (97
  // MUNBU delegates could not find their committee).
  if (paymentTiming === 'after_acceptance' && applicationStatus === 'submitted') return 'under_review';
  if (
    hideDashboardUntilPaid
    && ACCEPTED_STATUSES.has(applicationStatus)
    && roleFeeToday > 0
    && !PAID_STATUSES.has(paymentStatus)
  ) return 'locked';
  return 'full';
}

// ── Role labels ──────────────────────────────────────────────────────────────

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

export function capitalize(s: string): string {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? capitalize(role.replace(/-/g, ' '));
}

// ── Application status priority ─────────────────────────────────────────────
// Default pill selection: most-active application first.

const STATUS_PRIORITY: Record<string, number> = {
  assigned: 0, 'checked-in': 0, accepted: 1, submitted: 2, rejected: 3, withdrawn: 3,
};

export function statusPriority(status: string): number {
  return STATUS_PRIORITY[status] ?? 9;
}

// ── Payment chip ─────────────────────────────────────────────────────────────
// PAID/WAIVED/UNPAID/PARTIAL plus the delegation-aware COVERED variant
// (paid, but not self-funded, the delegation's pool covered it). Shared by
// DelegationPlacard (viewer's own status) and DelegationPanel (every member).

/** IN_REVIEW: a proof waits for the organisers (prompt 17); only the role page picks it, derivePaymentChip never does. */
export type PaymentChip = 'PAID' | 'COVERED' | 'WAIVED' | 'PARTIAL' | 'UNPAID' | 'REFUNDED' | 'IN_REVIEW';

// Drawn as an icon plus a plain word (CLAUDE.md §8), never a capitals pill.
export const CHIP_STYLES: Record<PaymentChip, { color: string; icon: LucideIcon; word: string }> = {
  PAID: { color: 'var(--gv-main-mid)', icon: CheckCircle2, word: 'Paid' },
  COVERED: { color: '#2A6858', icon: CheckCircle2, word: 'Covered' },
  WAIVED: { color: '#6B5F52', icon: MinusCircle, word: 'Waived' },
  PARTIAL: { color: '#8A6614', icon: CircleDashed, word: 'Partial' },
  UNPAID: { color: '#8B2020', icon: XCircle, word: 'Unpaid' },
  REFUNDED: { color: '#6B5F52', icon: MinusCircle, word: 'Refunded' },
  IN_REVIEW: { color: '#8A6614', icon: Hourglass, word: 'Being checked' },
};

export function PaymentChipMark({ chip, size = 'md' }: { chip: PaymentChip; size?: 'sm' | 'md' }) {
  const c = CHIP_STYLES[chip];
  const Icon = c.icon;
  return (
    <span
      className="inline-flex items-center gap-1 flex-shrink-0"
      style={{ color: c.color, fontSize: size === 'sm' ? 11.5 : 12.5, fontFamily: OUTFIT, fontWeight: 700 }}
    >
      <Icon size={size === 'sm' ? 14 : 15} strokeWidth={2.2} aria-hidden />
      {c.word}
    </span>
  );
}

export function derivePaymentChip(paymentStatus: string, selfPaid: boolean, amountPaid: number): PaymentChip {
  if (paymentStatus === 'paid') return selfPaid ? 'PAID' : 'COVERED';
  if (paymentStatus === 'waived') return 'WAIVED';
  if (paymentStatus === 'refunded') return 'REFUNDED';
  return amountPaid > 0 ? 'PARTIAL' : 'UNPAID';
}

// ── Allocation partner lookup ─────────────────────────────────────────────
// A double-delegation country seats two users. Given the viewer's own
// allocation row, finds the OTHER seat-holder of the same committee +
// country (RLS lets seatmates read each other's allocation rows). Returns
// null when the country is single-seat (today's default) or the other seat
// isn't filled yet. Shared by AllocationCard ("Representing together with")
// and PositionPaperCard (paper-submitter attribution) so both resolve the
// same partner the same way.

export interface AllocationPartner {
  userId: string | null;
  name: string | null;
}

export function useAllocationPartner(
  myAllocation: { id: string; conference_committee_id: string; country_code: string } | null
): AllocationPartner | null {
  const { session } = useAuth();
  const [partner, setPartner] = useState<AllocationPartner | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!myAllocation || !session) { setPartner(null); return; }
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data } = await supabase
        .from('conference_allocations')
        .select('user_id, profiles:profile_cards (display_name), applications:application_id (invited_name)')
        .eq('conference_committee_id', myAllocation.conference_committee_id)
        .eq('country_code', myAllocation.country_code)
        .eq('allocation_sent', true)
        .neq('id', myAllocation.id);
      if (cancelled) return;
      const row = ((data ?? []) as unknown as {
        user_id: string | null;
        profiles: { display_name: string } | null;
        applications: { invited_name: string | null } | null;
      }[])[0] ?? null;
      setPartner(row ? { userId: row.user_id, name: row.profiles?.display_name ?? row.applications?.invited_name ?? null } : null);
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAllocation?.id, myAllocation?.conference_committee_id, myAllocation?.country_code, session?.access_token]);

  return partner;
}

// ── Session release time ────────────────────────────────────────────────
// There is no organiser release date any more (owner, 23 Oct 2026: "there should
// be no organisers release date anymore anyways, so it just goes out 1 week
// before and 1 day before"). Delegates, advisors and observers see their room
// from the conference's first day (its start date at midnight); chairs see it
// from a week before (`chairRoomOpensAt`), the moment the first chair email goes
// out. The old columns (`released_to_delegates_at`, `released_to_chairs_at`,
// `session_release_advisors_at`) are still passed by some callers and IGNORED
// here, so no stale stamp can hide or reveal a room early.

export function effectiveReleaseTime(_releaseAt: string | null, conferenceStartDate: string | null): number | null {
  if (conferenceStartDate) return new Date(conferenceStartDate.slice(0, 10) + 'T00:00:00').getTime();
  return null;
}

/** A chair's room code shows from 7 days before the conference starts (local midnight),
 *  the day `queue_chair_session_reminders` sends the week-before email. A conference with
 *  no dates yet has nothing to wait for, so its room shows at once (null). */
export const CHAIR_ROOM_LEAD_DAYS = 7;
export function chairRoomOpensAt(conferenceStartDate: string | null): number | null {
  const start = effectiveReleaseTime(null, conferenceStartDate);
  return start === null ? null : start - CHAIR_ROOM_LEAD_DAYS * 86_400_000;
}

const RELEASE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatReleaseDate(ms: number): string {
  const d = new Date(ms);
  return `${RELEASE_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
