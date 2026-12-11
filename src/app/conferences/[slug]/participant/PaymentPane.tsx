'use client';

// The dashboard's Payment section. Never gated (you pay to unlock the rest).
// One money story (prompt 84): this application's own money from my_pay_overview
// (useRoleMoney in ParticipantView, the same totals /pay shows), never summed
// with another role of the same person: what is in review, what is still to pay
// (named, "Delegate Ticket x 3, Registration Fee"), what was paid, or who covers
// the ticket. The ways this conference takes money come from the same read.
// "Open payments" always shows (prompt 105), so everyone can reach /pay for
// receipts, the delegation and documents; "Pay for your delegates" lives on /pay.

import { ArrowRight } from 'lucide-react';
import LockedPayButton, { useConferencePaymentsReady } from './PaymentsLocked';
import { OUTFIT } from './shared';
import { DashCard, CardHeading, ForestLink, INK, PaymentMark, type StatusRowInput } from './dashboardKit';
import { PaymentsBlock } from './delegation/overview/SeatCard';
import type { RoleMoney } from './roleMoney';
import type { ParticipantApplication } from './types';

export default function PaymentPane({ application, conferenceId, conferenceSlug, feeToday, paymentTiming, money, statusInput }: {
  application: ParticipantApplication;
  conferenceId: string;
  conferenceSlug: string;
  /** Kept for ParticipantView. */
  userId: string | null;
  feeToday: number;
  paymentTiming: string;
  /** Kept for ParticipantView; the delegation pool moved to /pay (prompt 105). */
  isLeader: boolean;
  /** This application's money (useRoleMoney); null draws a skeleton. */
  money: RoleMoney | null;
  /** The Overview's status input, so the mark here and there always agree. */
  statusInput: StatusRowInput;
}) {
  const free = feeToday === 0;
  const afterAcceptance = paymentTiming === 'after_acceptance' && application.status === 'submitted'
    && !(application.payment_status === 'paid' || application.payment_status === 'waived');
  // Paying waits until the conference sets up how it gets paid (prompt 108); applying never does.
  const paymentsReady = useConferencePaymentsReady(conferenceId);

  // One quiet line when the block has nothing to name: no fee, receipts, or the ways to pay.
  // Owed, in review and covered money speak for themselves in the block.
  let line: string | null = null;
  if (money && money.owedCents === 0 && money.inReviewCents === 0 && !money.covered) {
    if (money.paidCents > 0 || money.waived) line = 'Receipts and anything else you owe are on the payments page.';
    else if (!free && money.ways) line = `This conference takes payment ${money.ways}.`;
  }

  return (
    <DashCard>
      <CardHeading title="Payment" stackedHide />
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <PaymentMark input={statusInput} size="lg" />
          {paymentsReady === false ? (
            <LockedPayButton
              slug={conferenceSlug}
              label={<>Open payments</>}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 focus:outline-none"
              style={{ minHeight: 44, backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, border: 'none' }}
            />
          ) : (
            <ForestLink href={`/conferences/${conferenceSlug}/pay`}>
              Open payments <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
            </ForestLink>
          )}
        </div>
        <PaymentsBlock
          money={money}
          feeFree={free}
          slug={conferenceSlug}
          afterAcceptance={afterAcceptance}
          paymentsLink={false}
          inDelegation={!!application.society_id && application.role === 'delegate'}
        />
        {line && <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK, margin: 0, lineHeight: 1.5 }}>{line}</p>}
      </div>
    </DashCard>
  );
}
