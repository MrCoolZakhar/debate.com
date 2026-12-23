// nextEdition.ts: the later edition a FINISHED conference page points to (owner, 22 Dec 2026).
//
// Two ways to match, in this order:
//   1. a public conference whose `predecessor_conference_id` is this one, APPROVED (anyone can
//      claim to follow a conference; only the approved claim counts);
//   2. the same conference by its words: same acronym (years dropped), same country, same full
//      name (years and edition numbers dropped) and same city when both have one. Acronym and
//      country alone are not enough: two unrelated "NMUN" and two "VMUN" run in India.
// It must not be over, and must start later or have dates to be decided. A dateless row counts only
// when its name carries a later year, or carries none and was added after the finished one began,
// so an old duplicate is never offered as the next edition.
//
// Pure reads with the client it is given: the server passes the cached one, the browser the anon one.

import type { SupabaseClient } from '@supabase/supabase-js';
import { hasNoDates } from '@/lib/conferenceDates';
import { isListedConference } from '@/lib/publicConferences';

export interface EditionSource {
  id: string;
  full_name: string | null;
  acronym: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
  end_date: string | null;
  dates_tbd?: boolean | null;
}

export interface NextEdition {
  slug: string;
  /** "2027", or null when neither its dates nor its name say. */
  year: string | null;
}

interface Row extends EditionSource {
  slug: string;
  is_demo: boolean | null;
  created_at: string | null;
}

const COLUMNS = 'id, slug, full_name, acronym, city, country, start_date, end_date, dates_tbd, is_demo, created_at';

/** Its last day is before `today` ('YYYY-MM-DD'). Dates to be decided are never over. */
export function editionIsOver(
  c: { start_date?: string | null; end_date?: string | null; dates_tbd?: boolean | null },
  today: string,
): boolean {
  if (hasNoDates(c)) return false;
  return (c.end_date || c.start_date || '').slice(0, 10) < today;
}

export function todayUtcIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function plain(s: string | null | undefined): string {
  return (s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** "CGS MUN 2026", "CGSMUN'26" and "cgs mun" are all "cgsmun". */
function acronymKey(s: string | null | undefined): string {
  return plain(s).replace(/(?:19|20)\d{2}/g, '').replace(/[^a-z0-9]/g, '').replace(/2\d$/, '');
}

function nameKey(s: string | null | undefined): string {
  return plain(s)
    .replace(/(?:19|20)\d{2}/g, ' ')
    .replace(/['’]\d{2}\b/g, ' ')
    .replace(/\b\d+(?:st|nd|rd|th)\b/g, ' ')
    .replace(/model united nations/g, 'mun')
    .replace(/\b(?:the|annual|edition|session|conference)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** "Athens, Greece" and "Athens" are the same city. */
function cityKey(s: string | null | undefined): string {
  return plain(s).split(',')[0].replace(/[^\p{L}\p{N}]/gu, '');
}

function sameConference(a: EditionSource, b: EditionSource): boolean {
  const acronym = acronymKey(a.acronym);
  const name = nameKey(a.full_name);
  if (acronym.length < 3 || !name || !plain(a.country)) return false;
  if (acronym !== acronymKey(b.acronym) || name !== nameKey(b.full_name)) return false;
  if (plain(a.country) !== plain(b.country)) return false;
  const cityA = cityKey(a.city);
  const cityB = cityKey(b.city);
  return !cityA || !cityB || cityA === cityB;
}

function yearOf(c: Row): string | null {
  if (!hasNoDates(c)) return c.start_date!.slice(0, 4);
  return /(?:19|20)\d{2}/.exec(`${c.full_name ?? ''} ${c.acronym ?? ''} ${c.slug}`)?.[0] ?? null;
}

function comesAfter(c: Row, finished: EditionSource, today: string): boolean {
  if (c.id === finished.id || !isListedConference(c) || editionIsOver(c, today)) return false;
  const start = (finished.start_date ?? '').slice(0, 10);
  if (!start) return false;
  if (!hasNoDates(c)) return c.start_date!.slice(0, 10) > start;
  const year = yearOf(c);
  return year ? year > start.slice(0, 4) : (c.created_at ?? '').slice(0, 10) > start;
}

/** The soonest one with dates, else one with dates to be decided. */
function soonest(rows: Row[]): NextEdition | null {
  const key = (c: Row) => (hasNoDates(c) ? '9999' : c.start_date!);
  const first = [...rows].sort((a, b) => key(a).localeCompare(key(b)))[0];
  return first ? { slug: first.slug, year: yearOf(first) } : null;
}

/** The next edition of a finished conference, null when there is none, undefined when a read failed. */
export async function findNextEdition(
  client: SupabaseClient,
  finished: EditionSource,
  today: string = todayUtcIso(),
): Promise<NextEdition | null | undefined> {
  try {
    const linked = await client.from('conferences').select(COLUMNS)
      .eq('is_public', true).eq('predecessor_conference_id', finished.id).eq('predecessor_approved', true);
    if (linked.error) return undefined;
    const byLink = soonest(((linked.data ?? []) as unknown as Row[]).filter((c) => comesAfter(c, finished, today)));
    if (byLink) return byLink;

    const key = acronymKey(finished.acronym);
    if (key.length < 3 || !finished.country?.trim()) return null;
    // The letters in order with anything between them: a cheap net, sameConference decides.
    const named = await client.from('conferences').select(COLUMNS)
      .eq('is_public', true)
      .ilike('acronym', `%${key.split('').join('%')}%`)
      .or(`start_date.gt.${(finished.start_date ?? today).slice(0, 10)},start_date.is.null,dates_tbd.is.true`)
      .limit(500);
    if (named.error) return undefined;
    return soonest(((named.data ?? []) as unknown as Row[])
      .filter((c) => sameConference(finished, c) && comesAfter(c, finished, today)));
  } catch {
    return undefined;
  }
}
