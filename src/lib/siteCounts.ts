// siteCounts.ts: the ONE place a page takes "how many conferences, countries and delegates" from
// (Peter, 23 Dec 2026: "the same number of conferences everywhere"). Never count them on a page.
// One read an hour for the whole site, so two pages cannot disagree and neither reads the table again.
//
//   conferences  every organiser's conference, published or not, plus every Gavelling listing people can see
//   countries    where those are: the larger of the database's own total and the public list's countries
//   delegates    what the public organiser conferences expect, plus the launch offset

import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import { getCountryByName } from '@/lib/countries';
import { fetchPlatformStats } from '@/lib/listedConferences';
import { isGavellingListing } from '@/lib/listings';
import { isListedConference, readAllRows } from '@/lib/publicConferences';

export interface SiteCounts { conferences: number; countries: number; delegates: number }

interface CountRow {
  slug: string; full_name: string | null; is_demo: boolean | null;
  country: string | null; expected_delegates: number | null; listed_by: string | null;
}

const DELEGATES_OFFSET = 20000;

const read = unstable_cache(async (): Promise<SiteCounts> => {
  const [stats, list] = await Promise.all([
    fetchPlatformStats(),
    readAllRows<CountRow>((from, to) => supabase
      .from('conferences')
      .select('slug, full_name, is_demo, country, expected_delegates, listed_by')
      .eq('is_public', true)
      .order('id')
      .range(from, to)),
  ]);
  // Thrown, not returned: a failed read must not be kept for an hour.
  if (!stats || list.error || list.data.length === 0) throw new Error('Site counts could not be read');
  const rows = list.data.filter(isListedConference);
  // Real countries only: an organiser can type anything.
  const places = new Set(rows.map((r) => getCountryByName(r.country ?? '')?.code).filter(Boolean));
  return {
    conferences: stats.total_conferences + list.data.filter(isGavellingListing).length,
    countries: Math.max(stats.countries, places.size),
    delegates: rows.reduce((s, r) => s + (isGavellingListing(r) ? 0 : Math.min(20000, r.expected_delegates || 0)), 0) + DELEGATES_OFFSET,
  };
}, ['site-counts'], { revalidate: 3600 });

/** Null when the numbers cannot be read: the page then leaves them out. */
export async function fetchSiteCounts(): Promise<SiteCounts | null> {
  try { return await read(); } catch { return null; }
}
