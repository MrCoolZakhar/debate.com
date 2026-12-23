// listedConferences.ts — the server-side read of the public conference list
// for discovery pages (the homepage, /organisers, /conferences/in/[country]).
//
// One select of public conferences, the test/demo rows dropped
// (publicConferences.ts), each row given its public delegate price
// (publicFees.ts) and its delegate application window state. Safe to call from
// a server component: no React hooks in the import graph (applicationWindow.ts
// imports useEffect, so its three checks are mirrored in `windowState` below;
// keep them in step with roleWindowState()).
//
// Every failure degrades to an empty list: a discovery page must render even
// when the database does not answer.

import { supabase } from '@/lib/supabase';
import { fetchDelegatePrices, withDelegatePrice, type DelegatePrice } from '@/lib/publicFees';
import { isListedConference, readAllRows } from '@/lib/publicConferences';
import { fetchFeatured, fetchRunningSpotlights, type FeaturedRow } from '@/lib/spotlight';
import { isGavellingListing } from '@/lib/listings';

export interface ListedConference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  city: string;
  country: string;
  start_date: string;
  end_date: string;
  dates_tbd: boolean;
  fee_amount: number;
  fee_currency: string;
  expected_delegates: number;
  logo_url: string | null;
  banner_url: string | null;
  format?: string;
  is_verified: boolean;
  is_demo: boolean | null;
  updated_at: string | null;
  /** 'gavelling' = a Gavelling listing (src/lib/listings.ts): not on Gavelling, no applications here. */
  listed_by: string | null;
  /** `conferences.listing_meta` (null on organiser rows); read it with `listingMeta()`. */
  listing_meta: unknown;
  delegate_price: DelegatePrice;
  /** Delegate applications: 'open' now, 'not_open' yet (set up, opening later),
   *  'closed', or 'disabled' (not set up). Always 'disabled' for a Gavelling listing. */
  window: 'open' | 'not_open' | 'closed' | 'disabled';
}

const COLUMNS =
  'id, slug, full_name, acronym, city, country, start_date, end_date, dates_tbd, fee_amount, fee_currency, expected_delegates, logo_url, banner_url, format, is_verified, is_demo, updated_at, listed_by, listing_meta';

export interface WindowRow {
  conference_id: string;
  is_enabled: boolean | null;
  applications_open_at: string | null;
  applications_close_at: string | null;
}

/** Mirror of roleWindowState() in applicationWindow.ts (the trigger's order).
 *  Exported for server components (the conference page's metadata), which
 *  cannot import applicationWindow.ts because it imports useEffect. */
export function windowState(cfg: Pick<WindowRow, 'is_enabled' | 'applications_open_at' | 'applications_close_at'> | null | undefined, now: number): ListedConference['window'] {
  if (!cfg || !cfg.is_enabled) return 'disabled';
  const openAt = cfg.applications_open_at ? new Date(cfg.applications_open_at).getTime() : null;
  if (openAt !== null && Number.isFinite(openAt) && now < openAt) return 'not_open';
  const closeAt = cfg.applications_close_at ? new Date(cfg.applications_close_at).getTime() : null;
  if (closeAt !== null && Number.isFinite(closeAt) && now > closeAt) return 'closed';
  return 'open';
}

/** Tidy an organiser-typed place ("Mumbai " → "Mumbai"). */
function tidy(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

/** Every listed public conference, soonest first. */
export async function fetchListedConferences(): Promise<ListedConference[]> {
  try {
    const { data, error } = await readAllRows((from, to) => supabase
      .from('conferences')
      .select(COLUMNS)
      .eq('is_public', true)
      .order('start_date', { ascending: true, nullsFirst: false })
      .order('id')
      .range(from, to));
    if (error) return [];
    return await withPublicFacts(data);
  } catch {
    return [];
  }
}

/** The public conferences with these ids that are not over, in the order asked for. [] when the read fails. */
export async function fetchConferencesByIds(ids: string[]): Promise<ListedConference[]> {
  if (ids.length === 0) return [];
  try {
    const { data, error } = await supabase.from('conferences').select(COLUMNS).eq('is_public', true).in('id', ids);
    if (error || !data) return [];
    const byId = new Map((await withPublicFacts(data)).map(c => [c.id, c]));
    return ids.flatMap(id => byId.get(id) ?? []).filter(c => isUpcoming(c));
  } catch {
    return [];
  }
}

/** Conferences that take delegate applications right now, for under the game on a phone (/munillion):
 *  every running Spotlight first, then the homepage's "up next" row. */
export async function fetchReadyConferences(limit: number): Promise<ListedConference[]> {
  const [spots, home] = await Promise.all([fetchRunningSpotlights(supabase), fetchFeaturedHomepage()]);
  const ids = [...new Set([...spots, ...home].map(f => f.conference_id))].slice(0, 20);
  return (await fetchConferencesByIds(ids)).filter(c => c.window === 'open' && !c.dates_tbd).slice(0, limit);
}

/** Drops test rows and gives each conference its public price and its application window. */
async function withPublicFacts(data: unknown): Promise<ListedConference[]> {
  const rows = (data as Omit<ListedConference, 'delegate_price' | 'window'>[])
    .filter(isListedConference)
    .map(r => ({ ...r, full_name: tidy(r.full_name), acronym: tidy(r.acronym), city: tidy(r.city), country: tidy(r.country), dates_tbd: !!r.dates_tbd, is_verified: !!r.is_verified }));
  if (rows.length === 0) return [];

  const [prices, windows] = await Promise.all([
    fetchDelegatePrices(supabase, rows),
    // In batches of 150 ids: one `in` filter with every public conference was a 30 KB URL that PostgREST refused (400).
    Promise.all(Array.from({ length: Math.ceil(rows.length / 150) }, (_, i) => supabase
      .from('conference_public_fees')
      .select('conference_id, is_enabled, applications_open_at, applications_close_at')
      .eq('role', 'delegate')
      .in('conference_id', rows.slice(i * 150, i * 150 + 150).map(r => r.id))
      .then(({ data: w, error }) => {
        // These conferences then read as taking no applications until the next rebuild: say so.
        if (error) console.error('[listedConferences] application windows could not be read:', error.message);
        return (w as WindowRow[]) ?? [];
      }, () => [] as WindowRow[])))
      .then((parts) => new Map(parts.flat().map(x => [x.conference_id, x]))),
  ]);
  const now = Date.now();
  return rows.map(r => ({
    ...withDelegatePrice(r, prices),
    // A listing never takes applications on Gavelling, whatever its role rows say.
    window: isGavellingListing(r) ? 'disabled' as const : windowState(windows.get(r.id), now),
  }));
}

/** The homepage's "up next" rail: featured_conferences('homepage'), today's
 *  booked Spotlights first, then the empty slots filled with the upcoming
 *  conferences with the most accepted delegates. Read on the server so the
 *  first paint does not jump. */
export async function fetchFeaturedHomepage(): Promise<FeaturedRow[]> {
  return fetchFeatured(supabase, 'homepage', '');
}

/** Today as YYYY-MM-DD (UTC). A conference is upcoming until its last day has passed. */
export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Not yet over. A conference with no dates yet counts as upcoming. */
export function isUpcoming(c: { start_date: string | null; end_date: string | null }, today = todayIso()): boolean {
  const last = c.end_date || c.start_date;
  return !last || last >= today;
}

export interface PlatformStats { total_conferences: number; published_conferences: number; countries: number }

/** The homepage's conference figure: every organiser conference (the
 *  platform total) plus every Gavelling listing a visitor can see. The
 *  /organisers page keeps the organiser-only total. */
export async function fetchHomepageConferenceTotal(stats: PlatformStats | null): Promise<number | null> {
  if (!stats) return null;
  try {
    const { count, error } = await supabase
      .from('conferences')
      .select('id', { count: 'exact', head: true })
      .eq('listed_by', 'gavelling')
      .eq('is_public', true);
    if (error || count == null) return stats.total_conferences;
    return stats.total_conferences + count;
  } catch {
    return stats.total_conferences;
  }
}

/** Platform totals (every conference, not only public ones), counts only. */
export async function fetchPlatformStats(): Promise<PlatformStats | null> {
  try {
    const { data, error } = await supabase.rpc('public_conference_stats');
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    return (row as PlatformStats) ?? null;
  } catch {
    return null;
  }
}
