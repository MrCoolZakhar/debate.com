'use client';

// The cards that replace a rejected or withdrawn application's content.

import Link from '@/app/conferences/IntentLink';
import { XCircle, RotateCcw, LogOut } from 'lucide-react';
import { SectionCard, OUTFIT } from './shared';
import { BTN_CLASS } from './delegation/leaderKit';
import { mainBtn } from './delegation/overview/SeatCard';

/** Shown in place of the payment panel + role content for a rejected
 *  application (payment and role
 *  content is meaningless once rejected). Links into the apply flow's edit
 *  mode, resubmit_application is the only write path for the edit — but
 *  only when the role's allow_resubmission is on; otherwise the rejection
 *  is final and no resubmit button renders. */
export function RejectedCard({
  conferenceSlug, role, organizerNote, allowResubmission,
}: {
  conferenceSlug: string;
  role: string;
  organizerNote?: string | null;
  allowResubmission?: boolean;
}) {
  return (
    <SectionCard>
      <div className="flex flex-col items-center text-center py-10">
        <XCircle size={36} strokeWidth={1.5} aria-hidden className="mb-4" style={{ color: '#8B2020' }} />
        <p className="text-[19px] font-semibold mb-1.5" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
          Your application wasn&apos;t accepted this time
        </p>

        {organizerNote && (
          <div
            className="text-left rounded-xl px-4 py-3 mb-4"
            style={{ maxWidth: 380, backgroundColor: 'rgba(184,132,74,0.08)', border: '1px solid rgba(184,132,74,0.22)' }}
          >
            <p className="font-bold mb-1" style={{ fontSize: 12, color: '#8A5A2E', fontFamily: OUTFIT }}>
              Feedback from the organizers
            </p>
            <p className="text-[13px] whitespace-pre-wrap" style={{ color: '#1C1410', fontFamily: OUTFIT, lineHeight: 1.6, overflowWrap: 'anywhere' }}>
              {organizerNote}
            </p>
          </div>
        )}

        {allowResubmission ? (
          <>
            <p className="text-[14px] max-w-[380px] mb-6" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.7 }}>
              You can edit your application and resubmit it for another look from the organizing team.
            </p>
            <Link
              href={`/conferences/${conferenceSlug}/apply?role=${role}&edit=1`}
              className={BTN_CLASS}
              style={mainBtn}
            >
              <RotateCcw size={16} strokeWidth={1.5} aria-hidden />
              Edit and resubmit
            </Link>
          </>
        ) : (
          <p className="text-[14px] max-w-[380px]" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.7 }}>
            This decision is final for this role.
          </p>
        )}
      </div>
    </SectionCard>
  );
}

/** Final state after the applicant withdraws their own pending application
 *  (withdraw_application). Rendered by ParticipantView in place of the
 *  payment panel and role content, exactly as RejectedCard is: a withdrawn
 *  application has no fee to settle and no committee to prepare for.
 *
 *  No "apply again" here: `applications` is unique on (conference, user, role)
 *  and resubmit_application only reopens 'submitted' / 'rejected' rows, so the
 *  apply page answers a withdrawn row with "You've already applied". Offering
 *  the route back would be a dead end until the database allows it.
 *  Since 18 Nov 2026 the conference page offers the other roles after a withdrawal. */
export function WithdrawnCard({ conferenceSlug }: { conferenceSlug: string; role?: string }) {
  return (
    <SectionCard>
      <div className="flex flex-col items-center text-center py-10">
        <LogOut size={36} strokeWidth={1.5} aria-hidden className="mb-4" style={{ color: '#6B5F52' }} />
        <p className="text-[19px] font-semibold mb-1.5" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
          You withdrew this application
        </p>
        <p className="text-[14px] max-w-[380px] mb-6" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.7 }}>
          The organizing team no longer has it under review. Any Gavelling credit you spent is refunded. To take this role back, contact the organizing team. You can still apply for another role from the conference page.
        </p>
        <Link
          href={`/conferences/${conferenceSlug}`}
          className={BTN_CLASS}
          style={mainBtn}
        >
          View conference
        </Link>
      </div>
    </SectionCard>
  );
}
