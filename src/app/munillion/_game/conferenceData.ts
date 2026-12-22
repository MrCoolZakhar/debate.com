// The reads shared by "Conferences for You" (the end screen) and "Near you" (under the game): the upcoming
// public conferences and the visitor's country, each read once per visit. Also which conferences "for you"
// is showing, so the grid below does not repeat them. Reads only; writes nothing.

import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';

export interface ConfRow {
  id: string;
  slug: string;
  full_name: string;
  acronym: string | null;
  city: string | null;
  country: string;
  start_date: string | null;
  end_date: string | null;
  dates_tbd: boolean | null;
  logo_url: string | null;
  listed_by: string | null;
  is_demo: boolean | null;
  student_level: string | null;
}

const COLUMNS = 'id, slug, full_name, acronym, city, country, start_date, end_date, dates_tbd, logo_url, listed_by, is_demo, student_level';
/** The API answers at most 1000 rows a request, and there are about that many upcoming conferences. */
const PAGE = 1000;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

async function readUpcoming(): Promise<ConfRow[] | null> {
  const today = todayIso();
  const all: ConfRow[] = [];
  for (let page = 0; page < 3; page++) {
    const { data, error } = await supabase
      .from('conferences')
      .select(COLUMNS)
      .eq('is_public', true)
      .or(`end_date.gte.${today},and(end_date.is.null,start_date.gte.${today}),start_date.is.null`)
      .order('start_date', { ascending: true, nullsFirst: false })
      .order('id')
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error || !data) return null;
    all.push(...(data as ConfRow[]));
    if (data.length < PAGE) break;
  }
  return all;
}

let upcoming: Promise<ConfRow[] | null> | null = null;

/** Public conferences that are not over. `null` = the read failed (the next call tries again). */
export function loadUpcoming(): Promise<ConfRow[] | null> {
  upcoming ??= readUpcoming()
    .catch(() => null)
    .then((rows) => { if (!rows) upcoming = null; return rows; });
  return upcoming;
}

let visitor: Promise<string | null> | null = null;

/** The visitor's ISO alpha-2 country from /api/geo (first party), or null. */
export function loadVisitorCountry(): Promise<string | null> {
  visitor ??= fetch('/api/geo')
    .then((r) => (r.ok ? r.json() : null))
    .then((geo) => {
      const code = geo?.countryCode;
      return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : null;
    })
    .catch(() => null);
  return visitor;
}

const NONE: readonly string[] = [];
let shown: readonly string[] = NONE;
const listeners = new Set<() => void>();

export function setShownForYou(ids: readonly string[]): void {
  shown = ids.length ? ids : NONE;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The ids "Conferences for You" is showing right now (empty before the end screen). */
export function useShownForYou(): readonly string[] {
  return useSyncExternalStore(subscribe, () => shown, () => NONE);
}
