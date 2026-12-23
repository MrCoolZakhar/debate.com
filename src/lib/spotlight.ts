// spotlight.ts — Gavelling Spotlight on the public site.
//
// `featured_conferences(p_placement, p_target)` (anon) answers the featured
// row for a placement: booked spotlights first (is_spotlight true), and for
// 'homepage' / 'region' the empty slots filled with the biggest upcoming
// public conferences (is_spotlight false). 'explore' and 'country' return
// booked spotlights only.
//
// `record_spotlight_event(p_booking, 'view'|'click')` counts a view once per
// browser session per booking (sessionStorage) and a click when the card is
// opened. Nothing about the viewer is sent: booking id and the word only.
// Like the conference counter, nothing is counted on localhost, 127.0.0.1 or
// *.vercel.app, which share the production database.

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as anon } from '@/lib/supabase';
import { isPreviewFrame } from '@/lib/previewFrame';

/** 'banner' is the Banner Spotlight: the picture at the top of /explore. */
export type SpotlightPlacement = 'banner' | 'homepage' | 'explore' | 'region' | 'country';

export interface FeaturedRow {
  conference_id: string;
  slug: string;
  acronym: string;
  full_name: string;
  banner_url: string | null;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
  end_date: string | null;
  /** The line the organiser wrote when booking; null on a filled slot. */
  description: string | null;
  booking_id: string | null;
  is_spotlight: boolean;
}

export async function fetchFeatured(
  client: SupabaseClient,
  placement: SpotlightPlacement,
  target = '',
): Promise<FeaturedRow[]> {
  try {
    const { data, error } = await client.rpc('featured_conferences', { p_placement: placement, p_target: target });
    if (error || !Array.isArray(data)) return [];
    return (data as FeaturedRow[]).filter(r => !!r.conference_id && !!r.slug);
  } catch {
    return [];
  }
}

/** Every place a Region Spotlight can be booked for. */
const REGION_TARGETS = ['europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

/** Every Spotlight running today, wherever it was booked: Explore's first, then the banner's, the homepage's,
 *  then the regions' (Peter, 23 Dec 2026: promote booked conferences wherever we can). One row per
 *  conference. For the server only: nine small reads, once per page rebuild. */
export async function fetchRunningSpotlights(client: SupabaseClient): Promise<FeaturedRow[]> {
  const parts = await Promise.all([
    fetchFeatured(client, 'explore'), fetchFeatured(client, 'banner'), fetchFeatured(client, 'homepage'),
    ...REGION_TARGETS.map(t => fetchFeatured(client, 'region', t)),
  ]);
  const seen = new Set<string>();
  return parts.flat().filter(r => r.is_spotlight && !seen.has(r.conference_id) && !!seen.add(r.conference_id));
}

function countingDisabled(): boolean {
  if (typeof window === 'undefined') return true;
  if (isPreviewFrame()) return true; // the launch track's phone counts nothing
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h.endsWith('.vercel.app');
}

/** One view per browser session per booking. */
export function recordSpotlightView(bookingId: string | null | undefined): void {
  if (!bookingId || countingDisabled()) return;
  const flag = `gavelling-spot-view:${bookingId}`;
  try {
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, '1');
  } catch {
    return;
  }
  void anon.rpc('record_spotlight_event', { p_booking: bookingId, p_kind: 'view' }).then(() => {}, () => {});
}

/** A click, every time the card is opened. */
export function recordSpotlightClick(bookingId: string | null | undefined): void {
  if (!bookingId || countingDisabled()) return;
  void anon.rpc('record_spotlight_event', { p_booking: bookingId, p_kind: 'click' }).then(() => {}, () => {});
}
