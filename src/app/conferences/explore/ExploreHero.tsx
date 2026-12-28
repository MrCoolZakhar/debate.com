'use client';

// ── Explore's opening picture (Peter's Round 4, 22 Dec 2026) ────────────────
// One photo from edge to edge behind the site's top bar, low enough that the
// conferences show on a laptop. The name with Apply under it on the left, and on Apply's level, on the
// right, the logos that pick another one: gold round the one showing (Christian, 27 Dec 2026). Its places are the
// conferences with a Spotlight running today, never a filler (Peter, 28 Dec 2026; ExploreShell.tsx); none running, one still photo with the page's name. It stands still while pointed at or focused, and for
// people who asked for less motion. The search pill sits over its lower edge
// (the page draws it).

import { useEffect, useState } from 'react';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import VerifiedCheck from '@/components/VerifiedCheck';
import CrispButton from '@/components/CrispButton';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { conferenceImageSrc } from '@/lib/listingImage';
import { cityAndCode } from '../landing-lab/HomeTop';
import { placeOf } from './ExploreCard';
import type { ExploreConference } from './ExploreFeed';

const TURN_MS = 10_000;

export const EXPLORE_HERO_CSS = `
.gx-hero { position: relative; height: clamp(284px, 20vw, 350px); overflow: hidden; background: #1B3828; color: #FFFFFF; font-family: var(--font-brand), sans-serif; }
.gx-hero-pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 900ms ease; }
.gx-hero-pic.is-on { opacity: 1; }
.gx-hero-shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(8,18,13,0.74) 0%, rgba(8,18,13,0.46) 46%, rgba(8,18,13,0.12) 78%), linear-gradient(180deg, rgba(8,18,13,0.62) 0, rgba(8,18,13,0) 110px); }
.gx-hero-in { position: relative; height: 100%; max-width: 1688px; margin: 0 auto; padding: 78px 56px 48px; display: flex; flex-direction: column; justify-content: space-between; gap: 14px; }
.gx-hero-low { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.gx-hero-row { display: flex; align-items: center; gap: 20px; min-width: 0; }
.gx-hero-name { margin: 0; font-size: clamp(32px, 3.1vw, 56px); font-weight: 800; letter-spacing: -0.035em; line-height: 1; overflow-wrap: anywhere; text-shadow: 0 2px 18px rgba(0,0,0,0.3); }
.gx-hero-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 6px; font-size: clamp(16px, 1.15vw, 20px); font-weight: 700; line-height: 1.2; }
.gx-hero-facts i { width: 2px; height: 1em; background: rgba(255,255,255,0.6); }
.gx-hero-go { flex: none; }
.gx-hero-picks { flex: none; display: flex; gap: 11px; }
.gx-hero-pick { border: 0; padding: 0; border-radius: 9999px; background: none; cursor: pointer; line-height: 0; transition: transform 160ms ease; }
.gx-hero-pick:hover { transform: translateY(-2px); }
.gx-hero-pick.is-on { box-shadow: 0 0 0 3px #EED98A; }
.gx-hero-pick:focus-visible { outline: 3px solid #EED98A; outline-offset: 4px; }
.gx-hero-phone { display: none; }
@media (max-width: 1023px) { .gx-hero-in { padding: 74px 28px 46px; } .gx-hero-picks { gap: 8px; } .gx-hero-pick > * { width: 34px !important; height: 34px !important; } }
@media (max-width: 639px) {
  .gx-hero { height: 250px; }
  .gx-hero-in { padding: 62px 16px 44px; gap: 10px; }
  .gx-hero-row { gap: 12px; }
  .gx-hero-row > span:first-child > * { width: 54px !important; height: 54px !important; }
  .gx-hero-name { font-size: 23px; letter-spacing: -0.02em; line-height: 1.05; }
  .gx-hero-facts { margin-top: 4px; font-size: 14px; gap: 2px 7px; }
  .gx-hero-facts i, .gx-hero-wide { display: none; } .gx-hero-phone { display: inline; }
  .gx-hero-go { position: relative; z-index: 1; }
  .gx-hero-picks { position: relative; gap: 9px; z-index: 1; }
  .gx-hero-pick > * { width: 32px !important; height: 32px !important; }
  .gx-hero-tap { position: absolute; inset: 0; }
}
@media (prefers-reduced-motion: reduce) { .gx-hero-pic, .gx-hero-pick { transition: none; } }
`;

export default function ExploreHero({ items, isOpen, onOpen, still = false }: {
  items: ExploreConference[];
  /** A preview stays on its own conference. */
  still?: boolean;
  isOpen: (c: ExploreConference) => boolean;
  onOpen: (c: ExploreConference) => void;
}) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  // Photos join the page one turn ahead, so the first view loads two, not five.
  const [seen, setSeen] = useState(1);
  const n = items.length;
  const i = n ? at % n : 0;
  useEffect(() => {
    if (n < 2 || held || still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // An interval, not a timeout: one turn skipped while the tab was hidden must not stop it for good.
    const t = window.setInterval(() => {
      if (document.hidden) return;
      setAt((v) => (v + 1) % n);
      setSeen((v) => Math.max(v, i + 2));
    }, TURN_MS);
    return () => window.clearInterval(t);
  }, [n, held, still, i]);

  const c = items[i];
  if (!c) return (
    // The page's h1 says the same words to a screen reader.
    <div className="gx-hero" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/landing/podium-speaker.webp" alt="" className="gx-hero-pic is-on" />
      <span className="gx-hero-shade" />
      <div className="gx-hero-in" style={{ justifyContent: 'center' }}><p className="gx-hero-name">Explore Conferences</p></div>
    </div>
  );
  const name = conferenceAcronymLabel(c) || c.full_name;
  const dates = c.dates_tbd || !c.start_date ? '' : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy' });
  const apply = isOpen(c);
  return (
    <section
      className="gx-hero" aria-label="Featured conferences"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setHeld(true); }} onBlur={() => setHeld(false)}
    >
      {items.map((x, k) => {
        const src = k <= seen || k === i ? conferenceImageSrc(x, 'banner', x.banner_url) : null;
        // eslint-disable-next-line @next/next/no-img-element
        return src ? <img key={x.id} src={src} alt="" className={`gx-hero-pic${k === i ? ' is-on' : ''}`} fetchPriority={k === 0 ? 'high' : 'low'} decoding="async" /> : null;
      })}
      <span aria-hidden className="gx-hero-shade" />
      <div className="gx-hero-in">
        <div className="gx-hero-row">
          <span style={{ flexShrink: 0, lineHeight: 0 }}>
            {/* Keyed: without it the last conference's logo stays under the next one's name while its own loads. */}
            <LogoDisc
              key={c.id} src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={76} fallbackText={(c.acronym || name).slice(0, 3).toUpperCase()}
              style={{ border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 8px 22px rgba(0,0,0,0.35)' }}
            />
          </span>
          <div style={{ minWidth: 0 }}>
            <p className="gx-hero-name">
              {name}
              {c.is_verified && <VerifiedCheck verified size={30} noTooltip style={{ marginLeft: '0.2em', width: '0.42em', height: '0.42em', verticalAlign: '0.08em' }} />}
            </p>
            <p className="gx-hero-facts" style={{ marginBottom: 0 }}>
              <CircleFlag country={c.country} size={22} decorative ring={false} loading="eager" />
              <span className="gx-hero-wide">{placeOf(c)}</span>
              <span className="gx-hero-phone">{cityAndCode(c.city, c.country)}</span>
              {dates && <i aria-hidden />}
              {dates && <span className="gx-hero-wide">{dates}</span>}
              {dates && <span className="gx-hero-phone">{dates.replace(/ \d{4}/g, '')}</span>}
            </p>
          </div>
        </div>
        <div className="gx-hero-low">
        <div className="gx-hero-go">
          <CrispButton tone={apply ? 'gold' : 'line'} size={48} href={`/conferences/${c.slug}`} onClick={() => onOpen(c)} ariaLabel={`${apply ? 'Apply to' : 'View'} ${name}`} style={{ padding: '0 26px' }}>
            {apply ? 'Apply' : 'View'}
          </CrispButton>
        </div>
        {n > 1 && (
          <div className="gx-hero-picks" role="group" aria-label="Show another conference">
            {items.map((x, k) => (
              <button
                key={x.id} type="button" className={`gx-hero-pick${k === i ? ' is-on' : ''}`}
                aria-label={conferenceAcronymLabel(x) || x.full_name} aria-pressed={k === i}
                onClick={() => { setAt(k); setSeen((v) => Math.max(v, k + 1)); }}
              >
                <LogoDisc src={conferenceImageSrc(x, 'logo', x.logo_url)} alt="" size={46} fallbackText={(x.acronym || '').slice(0, 3).toUpperCase()} style={{ border: '2px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }} />
              </button>
            ))}
          </div>
        )}
        </div>
      </div>
      {/* On a phone the whole picture opens the conference. */}
      <a href={`/conferences/${c.slug}`} className="gx-hero-tap sm:hidden" aria-label={`View ${name}`} onClick={() => onOpen(c)} />
    </section>
  );
}
