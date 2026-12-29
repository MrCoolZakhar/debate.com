'use client';

// "You've Already Applied" is never a dead end (prompt 85, Christian's note 36,
// walkthrough screen 79). Mounted by ConferenceApplyClient's already-applied
// wall: the sentence for the application's status and the ways on from it.
//
// - "Apply for another role" always: the conference page's You card is the
//   role picker (OtherRolesBlock); accepting another role goes through the
//   server's role swap.
// - A turned-down application with rejection_count under 3 (and the role's
//   allow_resubmission on, the same test as the role page's RejectedCard)
//   offers "Edit and resubmit": the apply flow's edit mode, whose only write is
//   resubmit_application.
// - "You have your allocation" only once the allocation is SENT
//   (conference_allocations.allocation_sent, read as the caller).
// - "Go to payment" only when my_pay_overview lists something of the caller's
//   own still payable with money due (a covered or waived ticket is not).

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { PayLink } from '../participant/PaymentsLocked';
import { readPayOverview } from '../pay/payApi';

const FONT = 'var(--font-brand), sans-serif';

const MAIN: React.CSSProperties = { backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', textDecoration: 'none', fontFamily: FONT, border: 'none' };
const PLAIN: React.CSSProperties = { backgroundColor: 'transparent', color: 'var(--gv-on-surface)', border: '1.5px solid var(--gv-border)', textDecoration: 'none', fontFamily: FONT };
const BTN = 'inline-flex items-center justify-center rounded-xl py-2.5 px-6 font-bold text-sm focus:outline-none';

function sentenceFor(status: string, roleWords: string, allocationSent: boolean | null): string {
  switch (status) {
    case 'submitted': return `Your ${roleWords} application is under review.`;
    case 'accepted': return `Your ${roleWords} application has been accepted.`;
    case 'assigned': return allocationSent
      ? `Your ${roleWords} application has been accepted and you have your allocation.`
      : `Your ${roleWords} application has been accepted. You'll see your allocation here once the organisers send it.`;
    case 'checked-in': return `You are checked in as ${roleWords}.`;
    case 'rejected': return `Your ${roleWords} application was not accepted.`;
    case 'withdrawn': return `Your ${roleWords} application was withdrawn.`;
    case 'payment_pending': return `Your ${roleWords} application is not sent yet.`;
    default: return `You already have a ${roleWords} application here.`;
  }
}

export default function AlreadyAppliedActions({
  conferenceId, slug, role, status, rejectionCount, allowResubmission, userId, extraLine, note,
}: {
  conferenceId: string;
  slug: string;
  role: string;
  status: string;
  rejectionCount: number;
  allowResubmission: boolean;
  userId: string | null;
  /** Appended to the sentence (the guest draft line). */
  extraLine?: string | null;
  /** Rendered between the sentence and the buttons (the listing claim note). */
  note?: React.ReactNode;
}) {
  const roleWords = role.replace(/-/g, ' ');
  const [allocationSent, setAllocationSent] = useState<boolean | null>(null);
  const [owes, setOwes] = useState(false);

  const live = ['submitted', 'accepted', 'assigned', 'checked-in'].includes(status);

  useEffect(() => {
    if (!userId || status !== 'assigned') return;
    let cancelled = false;
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c) return;
      const { data, error } = await c.from('conference_allocations')
        .select('allocation_sent')
        .eq('conference_id', conferenceId)
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (error) { friendlyError(error, 'Allocation not read'); return; }
      setAllocationSent(!!(data as { allocation_sent?: boolean } | null)?.allocation_sent);
    })();
    return () => { cancelled = true; };
  }, [conferenceId, userId, status]);

  useEffect(() => {
    if (!userId || !live) return;
    let cancelled = false;
    readPayOverview(conferenceId).then(o => {
      if (cancelled) return;
      setOwes(o.items.some(i => i.owner_is_me && i.payable && i.due_cents > 0));
    }, e => { friendlyError(e, 'Payments not read'); });
    return () => { cancelled = true; };
  }, [conferenceId, userId, live]);

  const canResubmit = status === 'rejected' && allowResubmission && rejectionCount < 3;
  const lead: 'pay' | 'resubmit' | 'other' = owes && live ? 'pay' : canResubmit ? 'resubmit' : 'other';

  let followUp = '';
  if (status === 'rejected') {
    followUp = canResubmit
      ? ' You can edit it and send it again, or apply for another role.'
      : ' You can still apply for another role.';
  } else if (status === 'withdrawn') {
    followUp = ' To take this role back, contact the organising team. You can still apply for another role.';
  }

  return (
    <>
      <p className="text-sm mb-6" style={{ color: 'var(--gv-muted)', fontFamily: FONT }}>
        {sentenceFor(status, roleWords, allocationSent)}{followUp}
        {extraLine ? ` ${extraLine}` : null}
      </p>
      {note}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {lead === 'pay' && (
          <PayLink conferenceId={conferenceId} slug={slug} className={BTN} style={MAIN}>
            Go to payment
          </PayLink>
        )}
        {canResubmit && (
          <Link href={`/conferences/${slug}/apply?role=${encodeURIComponent(role)}&edit=1`} className={BTN} style={lead === 'resubmit' ? MAIN : PLAIN}>
            Edit and resubmit
          </Link>
        )}
        <Link href={`/conferences/${slug}`} className={BTN} style={lead === 'other' ? MAIN : PLAIN}>
          Apply for another role
        </Link>
      </div>
    </>
  );
}
