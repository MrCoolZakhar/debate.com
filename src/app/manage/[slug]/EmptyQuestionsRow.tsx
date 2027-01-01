'use client';

// "1 question on your Delegate form is empty": a strip at the top of the dashboard (Christian, 1 Jan 2027).
//
// A question added and never typed is left out of the applicant's form
// (applicantBlocks in lib/customQuestions.ts). This strip tells the organiser,
// one role at a time, and opens that role's form. Only forms that are switched on
// count. It reads nothing: the dashboard already has the roles.

import { useRouter } from 'next/navigation';
import CrispButton from '@/components/CrispButton';
import { NEU, OUTFIT } from '@/components/neu';
import { emptyQuestions, normalizeBlocks } from '@/lib/customQuestions';

const ROLE_WORD: Record<string, string> = {
  delegate: 'delegate', 'head-delegate': 'head delegate', 'faculty-advisor': 'faculty advisor', observer: 'observer',
  chair: 'chair', secretariat: 'secretariat', staff: 'staff',
};

export default function EmptyQuestionsRow({ roles, slug }: { roles: { role: string; is_enabled: boolean; custom_questions: unknown }[]; slug: string }) {
  const router = useRouter();
  const first = roles
    .filter(r => r.is_enabled)
    .map(r => ({ role: r.role, n: emptyQuestions(normalizeBlocks(r.custom_questions)).length }))
    .find(r => r.n > 0);
  if (!first) return null;
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5"
      style={{ flex: 'none', marginBottom: 12, background: '#FFFFFF', borderRadius: 20, padding: '10px 12px 10px 20px', fontFamily: OUTFIT, color: NEU.ink, boxShadow: '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)' }}
    >
      <p className="flex flex-wrap items-baseline gap-x-2.5" style={{ margin: 0, fontSize: 16.5, fontWeight: 700, lineHeight: 1.3 }}>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, color: '#8B2020', fontVariantNumeric: 'tabular-nums' }}>{first.n}</span>
        {`${first.n === 1 ? 'empty question' : 'empty questions'} on your ${ROLE_WORD[first.role] ?? first.role} form`}
        <span style={{ fontWeight: 500, fontSize: 14.5 }}>{first.n === 1 ? 'Applicants cannot see it until you type it' : 'Applicants cannot see them until you type them'}</span>
      </p>
      <CrispButton size={42} onClick={() => router.push(`/manage/${slug}/settings?tab=applications&role=${encodeURIComponent(first.role)}&step=form`)}>
        {first.n === 1 ? 'Type the question' : 'Type the questions'}
      </CrispButton>
    </section>
  );
}
