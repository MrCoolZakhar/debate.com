'use client';

// "N delegates cannot see their allocation yet": a strip at the top of the dashboard.
//
// A delegate seated while allocation emails were off (or on manual release and
// never released) sits in conference_allocations with allocation_sent = false.
// SISMUN (23 Sep 2026) had 138 of them while the Assignment bar read "Sending
// automatically". This row counts them and its Send action opens the EXISTING
// release flow on Assignment (the custom picker, everyone unsent ticked). It
// never sends anything itself.
//
// Its own head-only count query, so the dashboard's data loaders are untouched
// and nothing but a number crosses the wire. Renders nothing at zero.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import CrispButton from '@/components/CrispButton';
import { getAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import { NEU, OUTFIT } from '@/components/neu';

export default function UntoldSeatsRow({ conferenceId, slug }: { conferenceId: string; slug: string }) {
  const { session } = useAuth();
  const token = session?.access_token ?? null;
  const router = useRouter();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      // EXACTLY the Assignment picker's targets (allocationTargets in
      // assignment/page.tsx): seats of this conference's committees, reached
      // through the committee, that belong to an application, not yet sent.
      // Same rows, so SEND opens with these people ticked and the row clears
      // once their emails are queued.
      const { count: n, error } = await getAuthedClient(token)
        .from('conference_allocations')
        .select('id, conference_committees!inner(conference_id)', { count: 'exact', head: true })
        .eq('conference_committees.conference_id', conferenceId)
        .not('application_id', 'is', null)
        .eq('allocation_sent', false);
      if (!cancelled && !error) setCount(n ?? 0);
    })();
    return () => { cancelled = true; };
  }, [conferenceId, token]);

  if (count === 0) return null;
  // The same strip as on Allocations, above the dashboard: organisers forgot to press Send (WorldMUN, 23 Dec 2026).
  return (
    <section
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5"
      style={{ flex: 'none', marginBottom: 12, background: '#FFFFFF', borderRadius: 20, padding: '10px 12px 10px 20px', fontFamily: OUTFIT, color: NEU.ink, boxShadow: '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)' }}
    >
      <p className="flex flex-wrap items-baseline gap-x-2.5" style={{ margin: 0, fontSize: 16.5, fontWeight: 700, lineHeight: 1.3 }}>
        <span style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, color: '#8B2020', fontVariantNumeric: 'tabular-nums' }}>{count}</span>
        {count === 1 ? 'delegate cannot see their allocation yet' : 'delegates cannot see their allocation yet'}
        <span style={{ fontWeight: 500, fontSize: 14.5 }}>They see it once you press Send</span>
      </p>
      <CrispButton size={42} onClick={() => router.push(`/manage/${slug}/allocations?release=unsent`)}>
        {count === 1 ? 'Send it now' : `Send to ${count}`}
      </CrispButton>
    </section>
  );
}
