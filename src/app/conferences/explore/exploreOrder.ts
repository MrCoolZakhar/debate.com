// The Recommended order of Explore, shared by the server (the first cards, page.tsx) and the
// browser (the whole list), so the cards someone sees first are the ones the full list opens with.

import { isGavellingListing, listingMeta } from '@/lib/listings';

/** How many cards the opening view shows beside the roles. */
export const OPENING = 12;

/** Places in the banner of /explore: the Banner Spotlight's five a day. */
export const HERO_PLACES = 5;

type Rated = {
  start_date: string | null;
  is_verified?: boolean;
  banner_url: string | null;
  logo_url: string | null;
  expected_delegates: number;
  listed_by?: string | null;
  listing_meta?: unknown;
};

/** A listing's head count only when the conference publishes one (src/lib/listings.ts). */
export function knownDelegates(c: Rated): number {
  return isGavellingListing(c) && !listingMeta(c)?.delegates_known ? 0 : c.expected_delegates ?? 0;
}

/** Recommended: applications open here first, then the checkmark, a photo, size and a date that is
 *  neither tomorrow nor a year away. Booked Spotlights are placed before all of it by the page. */
export function recommendedScore(c: Rated, open: boolean, now: number): number {
  const days = c.start_date ? (new Date(`${c.start_date}T00:00:00`).getTime() - now) / 864e5 : 400;
  return (open ? 3 : 0) + (c.is_verified ? 1.5 : 0) + (c.banner_url ? 1 : -1.5) + (c.logo_url ? 0.5 : -1)
    + Math.min(knownDelegates(c), 3000) / 1200 + (days < 7 ? -1.5 : days <= 120 ? 1 : days > 240 ? -1 : 0);
}
