'use client';

// ── Explore's opening picture (Peter's Round 4, 22 Dec 2026) ────────────────
// One photo from edge to edge behind the site's top bar, moving through the
// Spotlights running today, wherever they were booked (Peter, 23 Dec 2026);
// upcoming conferences only fill it when fewer than two run. The logos at the
// bottom right pick one. It stands still while pointed at or focused, and for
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

const TURN_MS = 6500;

export const EXPLORE_HERO_CSS = `
.gx-hero { position: relative; height: clamp(330px, 25vw, 420px); overflow: hidden; background: #1B3828; color: #FFFFFF; font-family: var(--font-brand), sans-serif; }
.gx-hero-pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 900ms ease; }
.gx-hero-pic.is-on { opacity: 1; }
.gx-hero-shade { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(8,18,13,0.74) 0%, rgba(8,18,13,0.46) 46%, rgba(8,18,13,0.12) 78%), linear-gradient(180deg, rgba(8,18,13,0.62) 0, rgba(8,18,13,0) 110px); }
.gx-hero-in { position: relative; height: 100%; max-width: 1688px; margin: 0 auto; padding: clamp(88px, 7.2vw, 112px) 56px 0; }
.gx-hero-row { display: flex; align-items: center; gap: 24px; }
.gx-hero-name { margin: 0; font-size: clamp(38px, 4.4vw, 68px); font-weight: 800; letter-spacing: -0.035em; line-height: 1; overflow-wrap: anywhere; text-shadow: 0 2px 18px rgba(0,0,0,0.3); }
.gx-hero-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 9px; font-size: clamp(17px, 1.3vw, 21px); font-weight: 700; line-height: 1.2; }
.gx-hero-facts i { width: 2px; height: 1em; background: rgba(255,255,255,0.6); }
.gx-hero-go { margin-top: clamp(14px, 1.4vw, 22px); }
.gx-hero-picks { position: absolute; right: 56px; bottom: 58px; display: flex; gap: 16px; }
.gx-hero-pick { border: 0; padding: 0; border-radius: 9999px; background: none; cursor: pointer; line-height: 0; transition: transform 160ms ease; }
.gx-hero-pick:hover { transform: translateY(-2px); }
.gx-hero-pick.is-on { box-shadow: 0 0 0 3px #EED98A; }
.gx-hero-pick:focus-visible { outline: 3px solid #EED98A; outline-offset: 4px; }
.gx-hero-phone { display: none; }
@media (max-width: 1023px) { .gx-hero-in { padding: 86px 28px 0; } .gx-hero-picks { right: 28px; } }
@media (max-width: 639px) {
  .gx-hero { height: 238px; }
  .gx-hero-in { padding: 74px 16px 0; }
  .gx-hero-row { gap: 13px; }
  .gx-hero-row > span:first-child > * { width: 62px !important; height: 62px !important; }
  .gx-hero-name { font-size: 25px; letter-spacing: -0.02em; line-height: 1.05; }
  .gx-hero-facts { margin-top: 6px; font-size: 14px; gap: 2px 7px; }
  .gx-hero-facts i, .gx-hero-wide { display: none; } .gx-hero-phone { display: inline; }
  .gx-hero-go { display: none; }
  .gx-hero-picks { right: auto; left: 16px; bottom: 60px; gap: 12px; }
  .gx-hero-pick > * { width: 30px !important; height: 30px !important; }
  .gx-hero-tap { position: absolute; inset: 0; }
}
@media (prefers-reduced-motion: reduce) { .gx-hero-pic, .gx-hero-pick { transition: none; } }
`;

export default function ExploreHero({ items, isOpen, onOpen }: {
  items: ExploreConference[];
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
    if (n < 2 || held || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => {
      if (document.hidden) return;
      setAt((v) => (v + 1) % n);
      setSeen((v) => Math.max(v, i + 2));
    }, TURN_MS);
    return () => window.clearTimeout(t);
  }, [n, held, i]);

  const c = items[i];
  if (!c) return <div className="gx-hero" aria-hidden />;
  const name = conferenceAcronymLabel(c) || c.full_name;
  const dates = c.dates_tbd || !c.start_date ? '' : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy' });
  const apply = isOpen(c);
  return (
    <section
      className="gx-hero" aria-label="Featured conferences"
      onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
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
            <LogoDisc
              src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={96} fallbackText={(c.acronym || name).slice(0, 3).toUpperCase()}
              style={{ border: '4px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 8px 22px rgba(0,0,0,0.35)' }}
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
        <div className="gx-hero-go">
          <CrispButton tone={apply ? 'gold' : 'line'} size={50} href={`/conferences/${c.slug}`} onClick={() => onOpen(c)} ariaLabel={`${apply ? 'Apply to' : 'View'} ${name}`}>
            {apply ? 'Apply' : 'View'}
          </CrispButton>
        </div>
      </div>
      {/* On a phone the whole picture opens the conference. */}
      <a href={`/conferences/${c.slug}`} className="gx-hero-tap sm:hidden" aria-label={`View ${name}`} onClick={() => onOpen(c)} />
      {n > 1 && (
        <div className="gx-hero-picks" role="group" aria-label="Show another conference">
          {items.map((x, k) => (
            <button
              key={x.id} type="button" className={`gx-hero-pick${k === i ? ' is-on' : ''}`}
              aria-label={conferenceAcronymLabel(x) || x.full_name} aria-pressed={k === i}
              onClick={() => { setAt(k); setSeen((v) => Math.max(v, k + 1)); }}
            >
              <LogoDisc src={conferenceImageSrc(x, 'logo', x.logo_url)} alt="" size={50} fallbackText={(x.acronym || '').slice(0, 3).toUpperCase()} style={{ border: '2px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
