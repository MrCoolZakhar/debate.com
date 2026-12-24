import { redirect } from 'next/navigation';
import { withAuthFinish } from '@/lib/authFinish';

// The sign-up questions live in one place, the pop-up (AuthQuestionnaire).
// This address stays for old links and sends them there. The page that asked the
// same questions a second way is in git history before 23 Dec 2026.

export const dynamic = 'force-dynamic';

export default async function OnboardingRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).next;
  const next = Array.isArray(raw) ? raw[0] : raw;
  // Same-origin relative paths only (open-redirect guard).
  redirect(withAuthFinish(next && next.startsWith('/') && !next.startsWith('//') ? next : '/'));
}
