// The Spotlights running today as whole conferences, for every server page that promotes them
// (Peter, 23 Dec 2026: "always promote spotlighted conferences more wherever possible"): the country
// and date pages, A to Z, the Job Board and MUNillion. Kept for an hour for the whole site, so a
// page that shows them costs no read of its own.

import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import { fetchRunningSpotlights } from '@/lib/spotlight';
import { fetchConferencesByIds, type ListedConference } from '@/lib/listedConferences';
import { countryToContinent, getCountryByName } from '@/lib/countries';

export type SpotlitConference = ListedConference & { booking_id: string | null };

export const loadSpotlights = unstable_cache(async (): Promise<SpotlitConference[]> => {
  const rows = await fetchRunningSpotlights(supabase);
  const byId = new Map((await fetchConferencesByIds(rows.map((r) => r.conference_id))).map((c) => [c.id, c]));
  return rows.flatMap((r) => { const c = byId.get(r.conference_id); return c ? [{ ...c, booking_id: r.booking_id }] : []; });
}, ['running-spotlights'], { revalidate: 3600 });

/** Nearest first: the page's own country, then its continent, then the rest in booking order. */
export function spotlightsFor(all: SpotlitConference[], place: { country?: string | null; continent?: string | null } = {}, limit = 4): SpotlitConference[] {
  const rank = (c: SpotlitConference) => (place.country && getCountryByName(c.country)?.name === getCountryByName(place.country)?.name ? 0
    : place.continent && countryToContinent(c.country) === place.continent ? 1 : 2);
  return all.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).slice(0, limit).map((x) => x.c);
}
