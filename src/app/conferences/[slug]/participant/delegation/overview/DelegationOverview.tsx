'use client';

// The Overview of anyone in a delegation: head delegates, faculty advisors and
// plain delegates (owner, 21 Oct 2026: "the dashboard for head delegates and
// for plain delegates should look VERY similar"). In this order:
//   Join session     only while the committee room is open, then the page's
//                    `notice` (documents the organisers need back). There is
//                    no "Your next step" line any more (owner, 21 Oct 2026):
//                    the payment sits in Your Seat, papers in its tile.
//   Two columns on laptops, EXACTLY the same size and both inside one screen
//   at 1280x800; stacked compact cards on phones (owner, 21 Oct 2026):
//     left           "Your Seat" (SeatCard: the ROUND flag, the country, the
//                    committee, its topics numbered, the study guide and the
//                    position paper as one-row tiles with one big button each
//                    (PositionPaperCard variant="tile": Upload or Submitted),
//                    then the payment). An advisor holds no seat: their
//                    delegation's committees (CommitteesBrief) and their
//                    payment instead.
//     right          "Your Delegation" (DelegationCard: crest and the name
//                    big, the leaders floating in one line under it, counts;
//                    for a leader the papers submitted N of M and their own
//                    payments; for everyone the next three dates, one line
//                    each).
// Reads: useDelegationOverview (re-read in place on every landed change on the
// leader card, so "Your Seat" appears the moment a leader allocates
// themselves), my_pay_overview scoped to this application (useRoleMoney), and
// for a leader the same read scoped to the delegation (useOverviewPay). Grey skeletons on the first read only.

import { useCallback, useEffect, useMemo, useRef } from 'react';
import Link from '@/app/conferences/IntentLink';
import { DoorOpen } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { SkeletonBlock } from '@/components/Skeleton';
import { liveRoomCode } from '../DelegationLead';
import type { NextStep } from '../../dashboardKit';
import PositionPaperCard from '../../PositionPaperCard';
import { useRoleMoney } from '../../roleMoney';
import type { ParticipantAllocation, ParticipantApplication, ParticipantCommittee } from '../../types';
import { BTN_CLASS, cardStyle, FONT, INK, primaryBtn, secondaryBtn, STROKE } from '../leaderKit';
import { useDelegationOverview } from './useDelegationOverview';
import { useOverviewPay } from './useOverviewPay';
import { buildRecap } from './overviewRecap';
import { todayStart } from './overviewDates';
import SeatCard, { CardTitle, PaymentsBlock } from './SeatCard';
import { CommitteesBrief, DelegationCard } from './OverviewCards';

export default function DelegationOverview({
  conferenceId, conferenceSlug, conferenceStartDate, societyId, application, committees, myAllocation, feeToday,
  notice, active, onOpenSection,
}: {
  conferenceId: string;
  conferenceSlug: string;
  conferenceStartDate: string | null;
  societyId: string;
  application: ParticipantApplication;
  /** Every committee of the conference (the page's read). */
  committees: ParticipantCommittee[];
  /** The page's copy of the viewer's allocation, until the Overview's own read lands. */
  myAllocation: ParticipantAllocation | null;
  feeToday: number;
  /** The page's next step (pageNextStep). No longer drawn here (owner, 21 Oct 2026). */
  step?: NextStep | null;
  notice?: React.ReactNode;
  /** Kept for the caller; there is no next-step card to draw it in. */
  showDone?: boolean;
  /** Overview is the section on screen: shown again, it re-reads in place. */
  active: boolean;
  onOpenSection: (key: string) => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const role = application.role;
  const isAdvisor = role === 'faculty-advisor';
  const leads = isAdvisor || role === 'head-delegate';
  const conferenceCommitteeIds = useMemo(() => committees.map(c => c.id), [committees]);
  const { state, reload } = useDelegationOverview({ conferenceId, societyId, userId, leader: leads, conferenceCommitteeIds });
  // This role's own money only (prompt 84): the application on screen, from my_pay_overview.
  const roleMoney = useRoleMoney(conferenceId, { applicationId: application.id }, userId);
  const pay = useOverviewPay(conferenceId, leads, societyId);
  const today = todayStart();
  const data = state.kind === 'ready' ? state.data : null;
  const dueRows = useMemo(
    () => (roleMoney ? (roleMoney.dueDate ? [{ due_date: roleMoney.dueDate, currency: roleMoney.currency }] : []) : null),
    [roleMoney],
  );
  const recap = useMemo(() => (data ? buildRecap(data, today, dueRows) : null), [data, today, dueRows]);

  // Coming back to Overview (after moving people in Delegation) re-reads in place.
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) void reload();
    wasActive.current = active;
  }, [active, reload]);

  // The viewer's own paper went in (or back): a leader's papers count moves.
  const lastSubmitted = useRef<boolean | null>(null);
  const onPaperState = useCallback((s: { enabled: boolean; submitted: boolean } | null) => {
    if (!s) return;
    const before = lastSubmitted.current;
    lastSubmitted.current = s.submitted;
    if (before !== null && before !== s.submitted && leads) void reload();
  }, [leads, reload]);

  // The seat: the Overview's own read once it landed, else the page's copy.
  const seat = data && data.own !== undefined ? data.own : myAllocation;
  const seatCommittee = seat ? committees.find(c => c.id === seat.conference_committee_id) ?? null : null;
  const roomCode = isAdvisor ? null : liveRoomCode(seat, conferenceStartDate);

  const openDelegation = () => onOpenSection('delegation');

  const payments = (
    <PaymentsBlock money={roleMoney} feeFree={feeToday === 0} slug={conferenceSlug} inDelegation={!leads} />
  );

  // Join session while the committee room is open, then what the organisers
  // need back. No next-step line (owner, 21 Oct 2026).
  const lead = (
    <>
      {roomCode && (
        <section aria-label="Your committee room" className="flex items-center justify-between gap-3 flex-wrap" style={{ ...cardStyle, padding: '16px 22px' }}>
          <span style={{ fontFamily: FONT, fontSize: 16, fontWeight: 600, color: INK }}>Your committee room is open</span>
          <Link href={`/join?code=${roomCode}`} className={BTN_CLASS} style={primaryBtn}>
            <DoorOpen size={17} strokeWidth={STROKE} aria-hidden />
            Join session
          </Link>
        </section>
      )}
      {notice}
    </>
  );

  if (state.kind === 'loading') {
    return (
      <>
        {lead}
        <div className="@container min-w-0" aria-hidden>
          <div className="grid gap-6 @[760px]:grid-cols-2 items-start">
            <div className="flex flex-col items-center gap-4" style={{ ...cardStyle, padding: '22px 24px 28px' }}>
              <SkeletonBlock width="35%" height={18} radius={6} />
              <SkeletonBlock width={100} height={100} radius={50} />
              <SkeletonBlock width="50%" height={24} radius={8} />
              <SkeletonBlock width="60%" height={16} radius={6} />
              <SkeletonBlock height={44} radius={10} />
              <SkeletonBlock height={44} radius={10} />
            </div>
            <div className="flex flex-col gap-4" style={{ ...cardStyle, padding: '22px 24px' }}>
              <SkeletonBlock width="45%" height={18} radius={6} />
              <SkeletonBlock width="70%" height={28} radius={8} />
              <SkeletonBlock width="55%" height={16} radius={6} />
              <SkeletonBlock height={40} radius={10} />
            </div>
          </div>
        </div>
      </>
    );
  }

  if (state.kind === 'error' || !data || !recap) {
    return (
      <>
        {lead}
        <div style={{ ...cardStyle, padding: '20px 24px' }}>
          <p role="alert" style={{ fontFamily: FONT, fontSize: 14, color: '#8B2020', margin: 0 }}>
            {state.kind === 'error' ? state.message : 'Your delegation could not be read. Refresh the page to try again.'}
          </p>
        </div>
      </>
    );
  }

  const left = isAdvisor ? (
    <>
      <CommitteesBrief briefs={recap.committeesBrief} onOpen={() => onOpenSection('committees')} />
      <section aria-label="Your payment" className="flex flex-col gap-4 p-[18px] sm:px-6 sm:py-[22px]" style={cardStyle}>
        <CardTitle>Your Payment</CardTitle>
        {payments}
      </section>
    </>
  ) : (
    <>
      <SeatCard
        seat={seat}
        committee={seatCommittee}
        payments={payments}
        paperTile={seat ? (
          <PositionPaperCard variant="tile" conferenceId={conferenceId} conferenceSlug={conferenceSlug} myAllocation={seat} onPaperState={onPaperState} />
        ) : undefined}
        emptyAction={data.isLeader && recap.openCount > 0 ? (
          <button type="button" onClick={openDelegation} className={BTN_CLASS} style={secondaryBtn}>
            Allocate yourself in Delegation
          </button>
        ) : undefined}
      />
    </>
  );

  return (
    <>
      {lead}
      <div className="@container flex flex-col gap-4 sm:gap-6 min-w-0">
        {/* Your Seat and Your Delegation side by side, EXACTLY the same size
            (owner, 21 Oct 2026): the grid stretches both rows to one height
            and each card fills its cell. Stacked on a phone. */}
        <div className="grid gap-4 sm:gap-6 @[760px]:grid-cols-2 items-stretch">
          <div className="flex flex-col gap-4 sm:gap-6 min-w-0">{left}</div>
          <div className="flex flex-col gap-4 sm:gap-6 min-w-0">
            <DelegationCard
              societyId={societyId}
              data={data}
              leaders={recap.leaders}
              delegateCount={recap.delegateCount}
              committeeCount={data.isLeader ? recap.committeesBrief.length : null}
              papers={data.isLeader ? { in: recap.papersIn, of: recap.papersOf, known: recap.papersKnown } : null}
              pay={data.isLeader ? pay : null}
              deadlines={recap.deadlines}
              datesTbd={recap.datesTbd}
              today={today}
              onOpen={openDelegation}
            />
          </div>
        </div>
      </div>
    </>
  );
}
