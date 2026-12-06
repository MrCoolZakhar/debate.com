// creditSponsored.ts — which conferences pay their applicants' Gavelling credit.
//
// A conference with sponsorship credits in its Store (store_add_sponsorship)
// is "Credit sponsored": applying costs the delegate nothing. The set comes
// from `credit_sponsored_conference_ids()` (anon) for lists, and
// `conference_credit_sponsored(p_conf)` answers for one conference.

import { useEffect, useState } from 'react';
import { supabase as anon } from '@/lib/supabase';

export async function fetchCreditSponsoredIds(): Promise<Set<string>> {
  try {
    const { data, error } = await anon.rpc('credit_sponsored_conference_ids');
    if (error || !Array.isArray(data)) return new Set();
    // SETOF uuid arrives as a list of strings, or of {…} rows depending on the client.
    const ids = (data as unknown[]).map(v => (typeof v === 'string' ? v : (v as Record<string, unknown>)?.credit_sponsored_conference_ids ?? (v as Record<string, unknown>)?.id));
    return new Set(ids.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

export async function fetchConferenceCreditSponsored(conferenceId: string): Promise<boolean> {
  try {
    const { data, error } = await anon.rpc('conference_credit_sponsored', { p_conf: conferenceId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/** The one sentence shown on the conference page and the apply overview. On Gavelling's sponsored day
 *  (advent gift 10) it is Gavelling that pays. */
export function creditSponsoredLine(acronym: string, byGavelling = false): string {
  return byGavelling ? 'Gavelling pays your credit today.' : `${acronym} pays your Gavelling credit.`;
}

// Advent gift 10 (6 Dec 2026): from 06:00 UTC 10 Dec to 06:00 UTC 11 Dec Gavelling sponsors every
// application. gavelling_sponsored_now() (anon) says whether it is that day. Read once per page load.
let sponsoredNow: Promise<boolean> | null = null;

export function fetchGavellingSponsoredNow(): Promise<boolean> {
  if (!sponsoredNow) {
    sponsoredNow = (async () => {
      try {
        const { data, error } = await anon.rpc('gavelling_sponsored_now');
        return !error && data === true;
      } catch {
        return false;
      }
    })();
  }
  return sponsoredNow;
}

/** True while Gavelling's sponsored day runs (one shared read per page). */
export function useGavellingSponsoredNow(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void fetchGavellingSponsoredNow().then((v) => { if (!cancelled) setOn(v); });
    return () => { cancelled = true; };
  }, []);
  return on;
}
