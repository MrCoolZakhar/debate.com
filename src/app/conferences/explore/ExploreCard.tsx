'use client';

// ── Explore's conference card and phone row (Peter's Round 4, 22 Dec 2026) ──
//
// The white card from before 22 December, brought back smaller (Peter, 28 Dec 2026):
// a photo strip, the round logo over its lower left edge with the name and the
// place beside it, then ONE line that holds the dates, the price and Apply, so
// no empty space opens up around the button. Marks sit on the photo for the same
// reason: a row of their own would push the other cards' buttons down. No View button: the whole card is
// the link. On phones the same facts sit beside a small photo. A booked
// Spotlight wears the gold edge; a Gavelling listing never says Apply or a price
// and carries "Added by Gavelling" (.claude/rules/listings.md).

import { useState } from 'react';
import { Check } from 'lucide-react';
import IntentLink from '../IntentLink';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import VerifiedCheck from '@/components/VerifiedCheck';
import { CreditSponsoredMark } from '@/components/conferences/SpotlightTag';
import { HiringMark } from '@/components/conferences/HiringMark';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { formatConferenceDates, DATES_TO_BE_DECIDED } from '@/lib/conferenceDates';
import { getCountryByName } from '@/lib/countries';
import { countryShortName } from '@/app/manage/[slug]/allocations/displayNames';
import { currencySymbol, formatFeeAmountCompact } from '@/lib/utils';
import { isGavellingListing, listingMeta } from '@/lib/listings';
import { conferenceImageSrc } from '@/lib/listingImage';
import type { ExploreConference } from './ExploreFeed';

export const PALE_COVERS: [string, string][] = [
  ['#DCE8DC', '#C6DACB'], ['#EFE3C4', '#E4D2A2'], ['#D9E3EC', '#C2D3E1'], ['#EBDCD3', '#DDC5B7'], ['#E3DFEC', '#CFC9DF'],
];
export function coverFor(seed: string): [string, string] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALE_COVERS[h % PALE_COVERS.length];
}

/** One short line: "Al Ain, UAE", "Plainsboro, USA". The country in the form people use (countryShortName), no region
 *  after the city, no "Singapore, Singapore", and the country's two letters when the line would still be long
 *  (Peter, 28 Dec 2026: UK, UAE, "all of these can be shortened"). */
export function placeOf(c: { city?: string | null; country?: string | null }): string {
  const country = countryShortName(c.country);
  const parts = (c.city ?? '').replace(/\s*\([^)]*\)/g, '').split(',').map((s) => s.trim()).filter(Boolean);
  // Three parts in a long line are an address ("The Columbus School, Envigado, Antioquia"); in a short one, three cities.
  let city = parts.length === 2 ? parts[0] : parts.length > 2 && parts.join(', ').length > 28 ? parts[parts.length - 2] : parts.join(', ');
  if (city) city = city.charAt(0).toUpperCase() + city.slice(1);
  if (city.toLowerCase() === country.toLowerCase() || city.toLowerCase() === c.country?.trim().toLowerCase()) city = '';
  const line = [city, country].filter(Boolean).join(', ');
  const code = c.country ? getCountryByName(c.country)?.code.toUpperCase() : null;
  return line.length > 27 && city && code ? `${city}, ${code}` : line;
}

/** "WORLDMUN 2027" as the name and its year, which the card draws smaller. */
function splitYear(name: string): [string, string] {
  const m = /^(.*\S)\s+(20\d\d)$/.exec(name);
  return m ? [m[1], m[2]] : [name, ''];
}

export const EXPLORE_CARD_CSS = `
.gx-card { position: relative; display: flex; flex-direction: column; height: 100%; color: #1C1410; text-decoration: none; font-family: var(--font-brand), sans-serif; border-radius: 18px; background: #FFFFFF; box-shadow: 0 0 0 1px rgba(27,56,40,0.06), 0 1px 2px rgba(27,56,40,0.06), 4px 7px 20px rgba(27,56,40,0.11); transition: transform 200ms ease, box-shadow 200ms ease; }
.gx-card:hover { transform: translateY(-3px); box-shadow: 0 0 0 1px rgba(27,56,40,0.07), 0 2px 4px rgba(27,56,40,0.07), 8px 14px 32px rgba(27,56,40,0.17); }
.gx-card:focus-visible { outline: 3px solid #1B3828; outline-offset: 3px; }
.gx-card.is-spot { box-shadow: 0 0 0 3px #E0B94A, 0 0 22px 2px rgba(224,185,74,0.45); }
.gx-photo { position: relative; height: 104px; flex: none; }
.gx-photo-in { position: absolute; inset: 0; border-radius: 18px 18px 0 0; overflow: hidden; }
.gx-photo-in img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.gx-logo { position: absolute; left: 9px; bottom: -31px; line-height: 0; }
.gx-body { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; padding: 0 12px 11px; container-type: inline-size; }
.gx-head { display: flex; flex-direction: column; gap: 2px; min-height: 40px; padding: 7px 0 0 64px; }
.gx-name { margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.15; overflow-wrap: anywhere; }
.gx-year { font-size: 0.8em; font-weight: 700; color: #5C5248; letter-spacing: 0; }
.gx-place { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 13.5px; font-weight: 600; line-height: 1.25; }
.gx-marks { position: absolute; top: 9px; right: 9px; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; padding: 4px 9px; border-radius: 9999px; background: #FFFFFF; box-shadow: 0 1px 4px rgba(28,20,16,0.24); }
.gx-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 32px; margin-top: auto; padding-top: 7px; }
.gx-dates { min-width: 0; font-size: 14px; font-weight: 500; color: #5C5248; line-height: 1.25; font-variant-numeric: tabular-nums; }
.gx-short { display: none; }
.gx-deal { flex: none; display: flex; align-items: center; gap: 10px; }
.gx-fact { font-size: 16px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; font-variant-numeric: tabular-nums; }
.gx-go { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 32px; padding: 0 14px; border-radius: 10px; font-size: 14px; font-weight: 700; background: #EED98A; box-shadow: inset 0 1px 0 rgba(255,255,255,0.6), inset 0 -1px 0 rgba(120,88,10,0.22), 0 1px 2px rgba(90,66,10,0.28); transition: background-color 150ms ease; }
.gx-go.is-done { background: none; box-shadow: none; padding: 0; height: 20px; }
.gx-card:hover .gx-go:not(.is-done) { background: #F3E3A1; }
@container (max-width: 225px) { .gx-name { font-size: 15.5px; } }
@container (max-width: 262px) { .gx-long { display: none; } .gx-short { display: inline; } .gx-foot, .gx-deal { gap: 7px; } .gx-go { padding: 0 11px; } }
@media (max-width: 639px) {
  .gx-card { flex-direction: row; gap: 12px; padding: 8px; height: auto; }
  .gx-card.is-spot { box-shadow: 0 0 0 2.5px #E0B94A, 0 0 14px 1px rgba(224,185,74,0.4); }
  .gx-photo { width: 88px; height: auto; min-height: 78px; align-self: stretch; }
  .gx-photo-in { border-radius: 12px; }
  .gx-logo { left: auto; right: -6px; bottom: 2px; }
  .gx-logo > * { width: 38px !important; height: 38px !important; }
  .gx-body { padding: 1px 2px 0 0; justify-content: center; }
  .gx-head { min-height: 0; padding: 0; gap: 2px; } .gx-name { font-size: 18px; }
  .gx-marks { position: static; margin-top: 4px; padding: 0; background: none; box-shadow: none; }
  .gx-foot { margin-top: 0; padding-top: 5px; gap: 8px; } .gx-deal { gap: 8px; }
  .gx-go { height: 30px; padding: 0 12px; }
}
@media (prefers-reduced-motion: reduce) { .gx-card { transition: none; } .gx-card:hover { transform: none; } }
`;

/** A narrow card leaves out the year when the day and month say enough. */
function withinAYear(start: string | null): boolean {
  return !!start && new Date(`${start}T00:00:00`).getTime() - Date.now() < 330 * 864e5;
}

export default function ExploreCard({ conf, open, spotlight = false, sponsored = false, hiring = false, applied = false, member = false, onOpen, eager = false }: {
  conf: ExploreConference;
  /** Delegate, chair or other applications are open right now. */
  open: boolean;
  spotlight?: boolean;
  sponsored?: boolean;
  hiring?: boolean;
  applied?: boolean;
  member?: boolean;
  /** Runs before the link opens (records a spotlight click). Return false to stay. */
  onOpen?: () => boolean | void;
  eager?: boolean;
}) {
  const listing = isGavellingListing(conf);
  const name = conferenceAcronymLabel(conf) || conf.full_name;
  const [bare, year] = splitYear(name);
  const banner = conferenceImageSrc(conf, 'banner', conf.banner_url);
  const [p0, p1] = coverFor(conf.acronym || conf.id);
  const dates = !conf.dates_tbd && conf.start_date ? formatConferenceDates(conf.start_date, conf.end_date, { style: 'dmy-end-year' }) : DATES_TO_BE_DECIDED;
  const price = conf.delegate_price;
  const priced = !listing && price && price.kind !== 'tbd';
  const showDelegates = conf.expected_delegates > 0 && (!listing || !!listingMeta(conf)?.delegates_known);
  const canApply = open && !listing && !applied && !member;
  const delegates = showDelegates && !canApply && !(applied && !member);
  return (
    <IntentLink
      href={`/conferences/${conf.slug}`}
      className={`gx-card${spotlight ? ' is-spot' : ''}`}
      onClick={(e: React.MouseEvent) => { if (onOpen?.() === false) e.preventDefault(); }}
    >
      <span className="gx-photo">
        <span className="gx-photo-in" style={{ background: `linear-gradient(135deg, ${p0}, ${p1})` }}>
          {banner && <CardPhoto src={banner} eager={eager} />}
        </span>
        <span className="gx-logo">
          <LogoDisc
            src={conferenceImageSrc(conf, 'logo', conf.logo_url)} alt="" size={60}
            fallbackText={(conf.acronym || name).slice(0, 3).toUpperCase()}
            style={{ border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(28,20,16,0.24)' }}
          />
        </span>
      </span>
      <span className="gx-body">
        <span className="gx-head">
          <span className="gx-name" role="heading" aria-level={3}>
            {/* The checkmark is tied to the year, or the last word: it never drops to a line of its own. */}
            {year ? `${bare} ` : bare.slice(0, bare.lastIndexOf(' ') + 1)}
            <span style={{ whiteSpace: year || conf.is_verified ? 'nowrap' : undefined }}>
              {year ? <span className="gx-year">{year}</span> : bare.slice(bare.lastIndexOf(' ') + 1)}
              {conf.is_verified && <VerifiedCheck verified size={16} noTooltip style={{ marginLeft: 4, verticalAlign: '-2px' }} />}
            </span>
            {spotlight && <span className="sr-only">, Spotlight</span>}
          </span>
          <span className="gx-place">
            <CircleFlag country={conf.country} size={17} decorative />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{placeOf(conf)}</span>
          </span>
        </span>
        {(listing || sponsored || (hiring && conf.id)) && (
          <span className="gx-marks">
            {listing && <NotOnGavellingMark size="xs" />}
            {sponsored && <CreditSponsoredMark size="xs" />}
            {hiring && <HiringMark conferenceId={conf.id} />}
          </span>
        )}
        <span className="gx-foot">
          <span className="gx-dates"><span className="gx-long">{dates}</span><span className="gx-short">{withinAYear(conf.start_date) ? dates.replace(/ \d{4}/g, '') : dates}</span></span>
          <span className="gx-deal">
            {priced
              ? <span className="gx-fact">{price.kind === 'free' ? 'Free' : `${currencySymbol(price.currency)}${formatFeeAmountCompact(price.amount)}`}</span>
              : delegates && <span className="gx-dates">{conf.expected_delegates.toLocaleString('en-GB')} delegates</span>}
            {applied && !member
              ? <span className="gx-go is-done"><Check size={15} strokeWidth={2.8} aria-hidden /> Applied</span>
              : canApply && <span className="gx-go">Apply</span>}
          </span>
        </span>
      </span>
    </IntentLink>
  );
}

/** The strip's photo. One that cannot load leaves the card's plain colour, never the browser's broken picture. */
function CardPhoto({ src, eager }: { src: string; eager?: boolean }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // It may have failed before React was listening.
      ref={(el) => { if (el?.complete && el.src && !el.naturalWidth) setGone(true); }}
      onError={() => setGone(true)}
      src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async"
    />
  );
}

export function ExploreCardSkeleton() {
  const bar = (w: string, h: number, mt: number) => <span className="animate-pulse" style={{ display: 'block', width: w, height: h, marginTop: mt, borderRadius: 7, background: '#E9E2D3' }} />;
  return (
    <span aria-hidden className="gx-card">
      <span className="gx-photo" style={{ boxShadow: 'none' }}><span className="gx-photo-in animate-pulse" style={{ background: '#E9E2D3' }} /></span>
      <span className="gx-body"><span className="gx-head">{bar('110px', 18, 0)}{bar('130px', 13, 6)}</span><span className="gx-foot">{bar('90px', 13, 0)}{bar('64px', 30, 0)}</span></span>
    </span>
  );
}
