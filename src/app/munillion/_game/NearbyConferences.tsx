'use client';

// "MUN Conferences Near You" at the bottom of /munillion (owner, 7 Dec 2026): most visitors since
// 27 Nov come only for the game, and almost none go on to a conference. Up to six upcoming public
// conferences, nearest first (the visitor's country from /api/geo only, then neighbours, region,
// continent, anywhere: src/lib/nearbyConferences.ts), conferences on Gavelling before listings.
// Loaded only when the section comes near the screen, so a player who never scrolls costs nothing.
// Reads only; writes nothing.

import { useEffect, useRef, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { supabase } from '@/lib/supabase';
import { getCountryByCode } from '@/lib/countries';
import { rankNearbyMixed } from '@/lib/nearbyConferences';
import { isGavellingListing } from '@/lib/listings';
import { isListedConference } from '@/lib/publicConferences';
import { conferenceImageSrc } from '@/lib/listingImage';
import { formatConferenceDates, DATES_TO_BE_DECIDED } from '@/lib/conferenceDates';
import CountryFlag from './Flag';

const SHOW = 6;

interface Row {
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
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function NearbyConferences() {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [countryName, setCountryName] = useState<string | null>(null);
  const [tier, setTier] = useState(4);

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
    (async () => {
      const geoP = fetch('/api/geo').then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const today = todayIso();
      const { data, error } = await supabase
        .from('conferences')
        .select('id, slug, full_name, acronym, city, country, start_date, end_date, dates_tbd, logo_url, listed_by, is_demo')
        .eq('is_public', true)
        .or(`end_date.gte.${today},and(end_date.is.null,start_date.gte.${today}),start_date.is.null`)
        .limit(1000);
      const geo = await geoP;
      if (cancelled || error || !data) return;
      const code = typeof geo?.countryCode === 'string' && /^[A-Za-z]{2}$/.test(geo.countryCode) ? geo.countryCode.toUpperCase() : null;
      const upcoming = (data as Row[]).filter((c) => !!c.slug && !!c.country && isListedConference(c));
      const ranked = rankNearbyMixed(upcoming, code, isGavellingListing, SHOW);
      setRows(ranked.picks);
      setTier(ranked.tier);
      setCountryName(code ? getCountryByCode(code)?.name ?? null : null);
    })();
    return () => { cancelled = true; };
  }, [near]);

  const title = countryName && tier === 0 ? `MUN Conferences in ${countryName}` : countryName ? 'MUN Conferences Near You' : 'Upcoming MUN Conferences';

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
                <Link key={c.id} href={`/conferences/${c.slug}`} className="mn-near-card">
                  <span className="mn-near-logo">
                    {logo
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={logo} alt="" width={48} height={48} />
                      : <span className="mn-px">{short.slice(0, 2).toUpperCase()}</span>}
                  </span>
                  <span className="mn-near-text">
                    <span className="mn-near-name">{short}</span>
                    {short !== c.full_name && <span className="mn-near-full">{c.full_name}</span>}
                    <span className="mn-near-meta">
                      <CountryFlag country={c.country} size={16} />
                      {[c.city, c.country].filter(Boolean).join(', ')}
                    </span>
                    <span className="mn-near-meta">{dates}</span>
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
