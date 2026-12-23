'use client';

// "MUN Conferences Near You" at the bottom of /munillion (owner, 7 Dec 2026): most visitors since
// 27 Nov come only for the game, and almost none go on to a conference. Up to six upcoming public
// conferences, nearest first (the visitor's country from /api/geo only, then neighbours, region,
// continent, anywhere: src/lib/nearbyConferences.ts), conferences on Gavelling before listings.
// Loaded only when the section comes near the screen, so a player who never scrolls costs nothing.
// Not on phones (styles.ts hides it, so it never loads): there the row under the game is the only list
// (Peter, 23 Dec 2026).
// Reads only; writes nothing.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { getCountryByCode } from '@/lib/countries';
import { rankNearbyMixed } from '@/lib/nearbyConferences';
import { isGavellingListing } from '@/lib/listings';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { isListedConference } from '@/lib/publicConferences';
import { conferenceImageSrc } from '@/lib/listingImage';
import { formatConferenceDates, DATES_TO_BE_DECIDED } from '@/lib/conferenceDates';
import { LogoDisc } from '@/components/LogoDisc';
import CountryFlag from './Flag';
import { loadUpcoming, loadVisitorCountry, useShownForYou, type ConfRow } from './conferenceData';

const SHOW = 6;

/** The nearest this many are looked at, so a booked Spotlight among them can lead. */
const NEAR_POOL = 24;

export default function NearbyConferences({ spotlightIds = [] }: { spotlightIds?: string[] }) {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [found, setFound] = useState<{ upcoming: ConfRow[]; code: string | null } | null>(null);
  // Never the ones "Conferences for You" is already showing on the end screen.
  const shownForYou = useShownForYou();

  // Start loading once the section is within a screen of the viewport.
  useEffect(() => {
    const el = ref.current;
    if (!el || near || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    void Promise.all([loadUpcoming(), loadVisitorCountry()]).then(([data, code]) => {
      if (cancelled || !data) return;
      setFound({ upcoming: data.filter((c) => !!c.slug && !!c.country && isListedConference(c)), code });
    });
    return () => { cancelled = true; };
  }, [near]);

  const ranked = useMemo(
    () => (found ? rankNearbyMixed(found.upcoming.filter((c) => !shownForYou.includes(c.id)), found.code, isGavellingListing, NEAR_POOL) : null),
    [found, shownForYou],
  );
  // Booked Spotlights near the visitor come first (Peter, 23 Dec 2026), then the nearest.
  const spot = (c: ConfRow) => spotlightIds.includes(c.id);
  const rows = ranked ? [...ranked.picks.filter(spot), ...ranked.picks.filter((c) => !spot(c))].slice(0, SHOW) : null;
  const tier = ranked?.tier ?? 4;
  const countryName = found?.code ? getCountryByCode(found.code)?.name ?? null : null;

  const title = countryName && tier === 0 && rows?.[0]?.country === countryName ? `MUN Conferences in ${countryName}` : countryName ? 'MUN Conferences Near You' : 'Upcoming MUN Conferences';

  return (
    <section ref={ref} className="mn-about mn-near" aria-labelledby="mn-near-title">
      <div className="mn-about-inner">
        <h2 id="mn-near-title" className="mn-px">{title}</h2>
        <p className="mn-tx">Know your MUN? Put it to use at a real conference.</p>
        {rows === null ? (
          <div className="mn-near-grid" aria-hidden>
            {Array.from({ length: SHOW }).map((_, i) => <div key={i} className="mn-near-card is-skeleton" />)}
          </div>
        ) : rows.length > 0 ? (
          <div className="mn-near-grid">
            {rows.map((c) => {
              const logo = conferenceImageSrc(c, 'logo', c.logo_url);
              const short = (c.acronym ?? '').trim() || c.full_name;
              const dates = c.dates_tbd || !c.start_date ? DATES_TO_BE_DECIDED : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy-end-year' });
              return (
                <Link key={c.id} href={`/conferences/${c.slug}`} className="mn-near-card" style={spot(c) ? { boxShadow: '0 0 0 2px #EED98A' } : undefined}>
                  <LogoDisc src={logo} size={48} fallbackText={short.slice(0, 3).toUpperCase()} />
                  <span className="mn-near-text">
                    <span className="mn-near-name">{short}</span>
                    {short !== c.full_name && <span className="mn-near-full">{c.full_name}</span>}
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
        ) : null}
        <p className="mn-about-links mn-tx">
          <Link href="/conferences/explore">See every MUN conference</Link>
        </p>
      </div>
    </section>
  );
}
