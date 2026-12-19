// conferencePicks.ts — the conferences a person picked when they signed up
// (owner: Peter, 19 Dec 2026; database record: scratch-conference-picks.sql).
//
// A pick is a conference someone has been to or would like to go to. The
// database decides which: a conference that is over is 'attended' (and starts a
// MUN CV entry), every other one is 'want'. When a 'want' conference opens
// applications the database sends one email (cron conference-pick-open-emails)
// and the person gets a row in Needs Your Attention (src/lib/myActivity.ts).
// A pick never creates an application.
//
// `conference_picks` is written ONLY by set_my_conference_picks (the whole set
// at once); what to offer comes from conference_pick_suggestions, which puts
// the pinned conferences first (conference_pick_pins, rows added by the chat),
// then today's spotlights, then the person's countries, then their continents.

import type { SupabaseClient } from '@supabase/supabase-js';
import { UN_COUNTRIES } from '@/lib/countries';

/** At least this many picks finish the sign-up step. */
export const MIN_CONFERENCE_PICKS = 3;

export interface PickConference {
  id: string;
  slug: string;
  acronym: string | null;
  full_name: string;
  logo_url: string | null;
  listed_by: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
  end_date: string | null;
  dates_tbd: boolean;
  /** The conference is over: picking it means "I have been". */
  past: boolean;
  /** It is taking applications on Gavelling right now. */
  open: boolean;
  /** 0 pinned, 1 spotlight, 2 the person's countries, 3 their continents, 4 the rest. */
  tier?: number;
}

export interface MyPick extends PickConference {
  kind: 'attended' | 'want';
  applied: boolean;
  seen: boolean;
  picked_at: string;
}

function rows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

/** ISO codes (profiles.mun_countries) as the country names conferences store. */
export function countryNamesFromCodes(codes: string[]): string[] {
  return codes
    .map((code) => UN_COUNTRIES.find((c) => c.code === code)?.name)
    .filter((n): n is string => !!n);
}

/** What to offer. `null` = the read failed (never an empty list by mistake). */
export async function fetchPickSuggestions(
  client: SupabaseClient,
  countryNames: string[],
  search?: string,
): Promise<PickConference[] | null> {
  try {
    const { data, error } = await client.rpc('conference_pick_suggestions', {
      p_countries: countryNames,
      p_search: search?.trim() || null,
    });
    if (error) return null;
    return rows<PickConference>(data);
  } catch {
    return null;
  }
}

export async function fetchMyPicks(client: SupabaseClient): Promise<MyPick[] | null> {
  try {
    const { data, error } = await client.rpc('my_conference_picks');
    if (error) return null;
    return rows<MyPick>(data);
  } catch {
    return null;
  }
}

/** Saves the whole set. True only when the database answered ok. */
export async function saveMyPicks(
  client: SupabaseClient,
  ids: string[],
  source: 'signup' | 'profile' = 'signup',
): Promise<boolean> {
  try {
    const { data, error } = await client.rpc('set_my_conference_picks', { p_ids: ids, p_source: source });
    if (error) return false;
    return !!(data as { ok?: boolean } | null)?.ok;
  } catch {
    return false;
  }
}

/** "Riga, Latvia", or just the one we know. A city that already names its country shows alone. */
export function pickPlace(c: { city: string | null; country: string | null }): string {
  const city = (c.city ?? '').trim();
  const country = (c.country ?? '').trim();
  if (city && country && city.toLowerCase().includes(country.toLowerCase())) return city;
  return [city, country].filter(Boolean).join(', ');
}
