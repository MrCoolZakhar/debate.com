'use client';

// "Conferences for You" on the end screen (owner, 22 Dec 2026): exactly three conferences once today's
// game is finished, a column on the left of the hall on wide screens and inside the end screen on
// narrower ones. The first is always Harvard WorldMUN while it is public and not over. The other two are
// picked for the player: conferences they said they want to go to, then the ones nearest where they do
// MUN (else their nationality, else the /api/geo country), at their level, taking applications on
// Gavelling before listings (rankNearbyMixed). Reads only; writes nothing.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { LogoDisc } from '@/components/LogoDisc';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { supabase } from '@/lib/supabase';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { roleWindowState, type RoleWindowConfig } from '@/lib/applicationWindow';
import { countryCodeOf, rankNearbyMixed } from '@/lib/nearbyConferences';
import { fetchMyPicks } from '@/lib/conferencePicks';
import { isGavellingListing } from '@/lib/listings';
import { isListedConference } from '@/lib/publicConferences';
import { conferenceImageSrc } from '@/lib/listingImage';
import { formatConferenceDates, DATES_TO_BE_DECIDED } from '@/lib/conferenceDates';
import CountryFlag from './Flag';
import { loadUpcoming, loadVisitorCountry, setShownForYou, todayIso, type ConfRow } from './conferenceData';

const SHOW = 3;
const ALWAYS_SLUG = 'worldmun';
/** Ids per request: one filter with every conference makes an address the API refuses. */
const BATCH = 150;

type Candidate = ConfRow & { window?: string | null };

/** What the signed-in person has told us about themselves. A failed read just tells us nothing. */
async function readPlayer(userId: string) {
  const [profile, picks, applied] = await Promise.all([
    supabaseAuthClient.from('profiles').select('nationality, mun_countries, education_level').eq('id', userId).maybeSingle(),
    fetchMyPicks(supabaseAuthClient),
    supabaseAuthClient.from('applications').select('conference_id').eq('user_id', userId),
  ]);
  const row = profile.data as { nationality: string | null; mun_countries: unknown; education_level: string | null } | null;
  const competes = Array.isArray(row?.mun_countries)
    ? row.mun_countries.filter((c): c is string => typeof c === 'string' && c.length === 2).map((c) => c.toUpperCase())
    : [];
  const nationality = countryCodeOf(row?.nationality);
  return {
    homes: competes.length ? competes : nationality ? [nationality] : [],
    level: row?.education_level ?? null,
    picks: picks ?? [],
    applied: new Set(((applied.data ?? []) as { conference_id: string }[]).map((a) => a.conference_id)),
  };
}

/** Each organiser conference with whether its delegate applications are open, opening later or closed. */
async function withWindows(rows: ConfRow[]): Promise<Candidate[]> {
  const ids = rows.filter((c) => !isGavellingListing(c)).map((c) => c.id);
  const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => supabase
    .from('conference_public_fees')
    .select('conference_id, is_enabled, applications_open_at, applications_close_at')
    .eq('role', 'delegate')
    .in('conference_id', ids.slice(i * BATCH, i * BATCH + BATCH))));
  // A failed read says nothing about who is closed, so nobody is put behind for it.
  if (parts.some((p) => p.error)) return rows;
  const configs = new Map(parts.flatMap((p) => (p.data ?? []) as (RoleWindowConfig & { conference_id: string })[]).map((c) => [c.conference_id, c]));
  const now = Date.now();
  return rows.map((c) => (isGavellingListing(c) ? c : { ...c, window: roleWindowState(configs.get(c.id), now) }));
}

/** A university player is not offered a school conference, or the other way round, while there is anything else. */
function fitsLevel(conference: string | null, player: string | null): boolean {
  if (!conference || conference === 'both' || (player !== 'high_school' && player !== 'university')) return true;
  return conference === (player === 'high_school' ? 'school' : 'university');
}

async function chooseForYou(userId: string | null): Promise<ConfRow[]> {
  const [all, player, ip] = await Promise.all([
    loadUpcoming(),
    userId ? readPlayer(userId).catch(() => null) : null,
    loadVisitorCountry(),
  ]);
  if (!all) return [];
  const today = todayIso();
  const listed = all.filter((c) => !!c.country && isListedConference(c));
  const always = listed.find((c) => c.slug === ALWAYS_SLUG && !isGavellingListing(c)) ?? null;
  const need = SHOW - (always ? 1 : 0);
  // The others have not started yet.
  const ahead = await withWindows(listed.filter((c) => c.id !== always?.id && (!c.start_date || c.start_date >= today)));
  const byId = new Map(ahead.map((c) => [c.id, c]));

  const wanted = (player?.picks ?? [])
    .filter((p) => p.kind === 'want' && !p.past && !p.applied)
    .sort((a, b) => Number(b.open) - Number(a.open) || (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999'))
    .map((p) => byId.get(p.id))
    .filter((c): c is Candidate => !!c);
  const chosen: Candidate[] = wanted.slice(0, need);

  const homes = player?.homes.length ? player.homes : ip;
  const closed = (c: Candidate) => c.window === 'closed' || c.window === 'disabled';
  const level = player?.level ?? null;
  const free = ahead.filter((c) => !player?.applied.has(c.id));
  const pools = [
    free.filter((c) => fitsLevel(c.student_level, level) && !closed(c)),
    free.filter((c) => fitsLevel(c.student_level, level) && closed(c)),
    free.filter((c) => !fitsLevel(c.student_level, level)),
  ];
  for (const pool of pools) {
    if (chosen.length >= need) break;
    const rest = pool.filter((c) => !chosen.includes(c));
    chosen.push(...rankNearbyMixed(rest, homes, isGavellingListing, need - chosen.length).picks);
  }
  return always ? [always, ...chosen] : chosen;
}

/** The three to show once `active` (the end screen). `null` while reading, empty when there is nothing to show. */
export function useForYou(active: boolean, userId: string | null): ConfRow[] | null {
  const key = userId ?? '';
  const [found, setFound] = useState<{ key: string; rows: ConfRow[] } | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    chooseForYou(userId)
      .catch(() => [] as ConfRow[])
      .then((rows) => { if (!cancelled) setFound({ key: userId ?? '', rows }); });
    return () => { cancelled = true; };
  }, [active, userId]);
  const rows = active && found?.key === key ? found.rows : null;
  useEffect(() => {
    setShownForYou(rows ? rows.map((c) => c.id) : []);
    return () => setShownForYou([]);
  }, [rows]);
  return rows;
}

export default function ForYouConferences({ rows, side }: { rows: ConfRow[] | null; side: boolean }) {
  if (rows && rows.length === 0) return null;
  return (
    <aside className={`mn-fy ${side ? 'mn-panel is-side' : 'is-inline'}`} aria-labelledby="mn-fy-title">
      <h2 id="mn-fy-title" className="mn-px">Conferences for You</h2>
      <div className="mn-fy-list">
        {rows === null
          ? Array.from({ length: SHOW }, (_, i) => <div key={i} className="mn-near-card is-skeleton" aria-hidden />)
          : rows.map((c) => {
            const short = (c.acronym ?? '').trim() || c.full_name;
            const dates = c.dates_tbd || !c.start_date ? DATES_TO_BE_DECIDED : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy-end-year' });
            return (
              <Link key={c.id} href={`/conferences/${c.slug}`} className="mn-near-card">
                <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} size={48} fallbackText={short.slice(0, 3).toUpperCase()} />
                <span className="mn-near-text mn-tx">
                  <span className="mn-near-name">{short}</span>
                  {short !== c.full_name ? <span className="mn-near-full">{c.full_name}</span> : null}
                  <span className="mn-near-meta">
                    <CountryFlag country={c.country} size={16} />
                    {[c.city, c.country].filter(Boolean).join(', ')}
                  </span>
                  <span className="mn-near-meta">{dates}</span>
                  {isGavellingListing(c) ? <NotOnGavellingMark tone="dark" size="xs" /> : null}
                </span>
              </Link>
            );
          })}
      </div>
    </aside>
  );
}
