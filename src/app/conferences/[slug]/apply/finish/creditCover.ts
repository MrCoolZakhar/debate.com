'use client';

// creditCover.ts — does this applicant have a usable Gavelling credit for this
// application? The same test the apply page uses for canApply
// (ConferenceApplyClient.tsx): the conference covers it (credits_sponsored or
// conference_credit_sponsored), the role is exempt, the applicant holds
// Unlimited, their delegation's pool covers them, another charged role here
// already took the credit, or their balance is at least 1. Read only; the
// database takes the credit itself once the application is paid.

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useCredits } from '@/hooks/useCredits';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { fetchConferenceCreditSponsored } from '@/lib/creditSponsored';

/** The roles that spend a credit (CREDIT_CHARGED_ROLES in the apply page). */
const CREDIT_CHARGED_ROLES = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'];

type Cover = { sponsored: boolean; unlimited: boolean; pool: boolean; elsewhere: boolean };

/** `covered`: null while it is read (never open the credits pop-up on a guess). */
export function useApplyCreditCover(conferenceId: string, creditsSponsoredColumn: boolean, role: string, applicationId: string | null, societyId: string | null) {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const { balance, refresh: refreshBalance } = useCredits();
  const [cover, setCover] = useState<{ key: string; v: Cover } | null>(null);
  const [tick, setTick] = useState(0);
  const key = `${conferenceId}:${uid}:${role}:${applicationId}:${societyId}:${tick}`;

  useEffect(() => {
    if (!uid || !applicationId) return;
    let alive = true;
    void (async () => {
      const v: Cover = { sponsored: false, unlimited: false, pool: false, elsewhere: false };
      try {
        const c = await getFreshAuthedClient();
        const [sponsored, sub, other, pool] = await Promise.all([
          fetchConferenceCreditSponsored(conferenceId),
          c ? c.from('subscriptions')
            .select('plan')
            .eq('owner_user_id', uid)
            .is('conference_id', null)
            .in('status', ['active', 'trialing'])
            .or(`current_period_end.is.null,current_period_end.gt.${new Date().toISOString()}`)
            .limit(1)
            .maybeSingle() : Promise.resolve({ data: null }),
          c ? c.from('applications')
            .select('id, role')
            .eq('conference_id', conferenceId)
            .eq('user_id', uid)
            .neq('id', applicationId)
            .in('status', ['submitted', 'accepted', 'assigned', 'checked-in']) : Promise.resolve({ data: null }),
          c && societyId ? c.rpc('my_delegation_pool', { p_society: societyId }) : Promise.resolve({ data: null }),
        ]);
        v.sponsored = sponsored;
        v.unlimited = !!(sub as { data: unknown }).data;
        v.elsewhere = (((other as { data: unknown }).data ?? []) as { role: string }[]).some(o => CREDIT_CHARGED_ROLES.includes(o.role));
        const p = ((pool as { data: unknown }).data ?? null) as { ok?: boolean; is_leader?: boolean; pool?: number; covers?: boolean } | null;
        v.pool = !!p?.ok && (p.is_leader ? (p.pool ?? 0) > 0 : p.covers === true);
      } catch { /* nothing covers it as far as the page knows; the balance still decides */ }
      if (alive) setCover({ key, v });
    })();
    return () => { alive = false; };
  }, [key, uid, applicationId, conferenceId, societyId]);

  const exempt = !CREDIT_CHARGED_ROLES.includes(role);
  const read = cover && cover.key === key ? cover.v : null;
  let covered: boolean | null;
  if (exempt || creditsSponsoredColumn) covered = true;
  else if (!read) covered = null;
  else if (read.sponsored || read.unlimited || read.pool || read.elsewhere) covered = true;
  else if (balance === null) covered = null;
  else covered = balance >= 1;

  const refresh = useCallback(async () => {
    await refreshBalance();
    setTick(t => t + 1);
  }, [refreshBalance]);

  return { covered, refresh };
}
