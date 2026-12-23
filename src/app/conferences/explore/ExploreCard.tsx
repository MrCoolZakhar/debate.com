'use client';

// ── Explore's conference card and phone row (Peter's Round 4, 22 Dec 2026) ──
//
// A white card (Peter, 23 Dec 2026: "they don't feel like cards anymore"): the
// photo on top with the logo on its lower right edge, then the name over two
// columns: place and dates on the left, the price (or the delegates expected)
// and Apply on the right ("lots of rows of things that could be columns", 23 Dec
// 2026; no View button, the whole card is the link). On phones the same facts
// sit in a white row beside a small photo. A booked Spotlight wears
// the gold edge; a Gavelling listing never says Apply or a price and carries
// "Added by Gavelling" (.claude/rules/listings.md).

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

export function placeOf(c: { city?: string | null; country?: string | null }): string {
  const country = c.country ? getCountryByName(c.country)?.name ?? c.country : '';
  // Some organisers type a whole address as the city: the town and region are enough on a card.
  let city = c.city?.trim() ?? '';
  if (city.length > 28) {
    const parts = city.replace(/\s*\([^)]*\)/g, '').split(',').map((s) => s.trim()).filter(Boolean);
    city = parts.length > 2 ? parts.slice(-2).join(', ') : parts.join(', ');
  }
  if (city) city = city.charAt(0).toUpperCase() + city.slice(1);
  return [city, country.trim()].filter(Boolean).join(', ');
}

export const EXPLORE_CARD_CSS = `
.gx-card { position: relative; display: flex; flex-direction: column; height: 100%; color: #1C1410; text-decoration: none; font-family: var(--font-brand), sans-serif; border-radius: 20px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 24px -12px rgba(60,44,20,0.26); transition: transform 180ms ease, box-shadow 180ms ease; }
.gx-card:hover { transform: translateY(-3px); box-shadow: 0 2px 4px rgba(60,44,20,0.10), 0 20px 34px -14px rgba(60,44,20,0.36); }
.gx-card:focus-visible { outline: 3px solid #1B3828; outline-offset: 3px; }
.gx-card.is-spot { box-shadow: 0 0 0 3px #EED98A, 0 14px 30px -10px rgba(182,135,31,0.5); }
.gx-photo { position: relative; aspect-ratio: 2 / 1; flex: none; }
.gx-photo-in { position: absolute; inset: 0; border-radius: 20px 20px 0 0; overflow: hidden; }
.gx-photo-in img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.gx-logo { position: absolute; right: 12px; bottom: -12px; }
.gx-body { display: flex; flex-direction: column; gap: 4px; flex: 1 1 auto; min-width: 0; padding: 12px 14px 13px; }
.gx-name { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.15; overflow-wrap: anywhere; }
.gx-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gx-line.is-first { margin-top: auto; }
.gx-place { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 14px; font-weight: 600; line-height: 1.25; }
.gx-dates { font-size: 14px; font-weight: 500; color: #5C5248; line-height: 1.3; font-variant-numeric: tabular-nums; }
.gx-fact { flex: none; font-size: 17px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; font-variant-numeric: tabular-nums; }
.gx-marks { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; }
.gx-go { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 30px; padding: 0 13px; border-radius: 10px; font-size: 14px; font-weight: 700; background: #EED98A; box-shadow: inset 0 1px 0 rgba(255,255,255,0.6), inset 0 -1px 0 rgba(120,88,10,0.22), 0 1px 2px rgba(90,66,10,0.28); transition: background-color 150ms ease; }
.gx-go.is-done { background: none; box-shadow: none; padding: 0; height: 20px; }
.gx-card:hover .gx-go:not(.is-done) { background: #F3E3A1; }
@media (max-width: 639px) {
  .gx-card { flex-direction: row; gap: 12px; padding: 8px; height: auto; }
  .gx-card.is-spot { box-shadow: 0 0 0 2px #EED98A, 0 8px 20px -10px rgba(182,135,31,0.5); }
  .gx-photo { width: 92px; min-height: 76px; aspect-ratio: auto; align-self: stretch; }
  .gx-photo-in { border-radius: 13px; }
  .gx-logo { right: -6px; bottom: 2px; }
  .gx-logo > * { width: 38px !important; height: 38px !important; }
  .gx-body { padding: 1px 4px 1px 0; justify-content: center; } .gx-line.is-first { margin-top: 0; }
}
@media (prefers-reduced-motion: reduce) { .gx-card { transition: none; } .gx-card:hover { transform: none; } }
`;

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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {banner && <img src={banner} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" />}
        </span>
        <span className="gx-logo">
          <LogoDisc
            src={conferenceImageSrc(conf, 'logo', conf.logo_url)} alt="" size={54}
            fallbackText={(conf.acronym || name).slice(0, 3).toUpperCase()}
            style={{ border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(28,20,16,0.24)' }}
          />
        </span>
      </span>
      <span className="gx-body">
        <span className="gx-name" role="heading" aria-level={3}>
          {conf.is_verified ? (
            // The checkmark is tied to the last word: it never drops to a line of its own.
            <>
              {name.slice(0, name.lastIndexOf(' ') + 1)}
              <span style={{ whiteSpace: 'nowrap' }}>
                {name.slice(name.lastIndexOf(' ') + 1)}
                <VerifiedCheck verified size={16} noTooltip style={{ marginLeft: 5, verticalAlign: '-2px' }} />
              </span>
            </>
          ) : name}
          {spotlight && <span className="sr-only">, Spotlight</span>}
        </span>
        {(listing || sponsored || (hiring && conf.id)) && (
          <span className="gx-marks">
            {listing && <NotOnGavellingMark size="xs" />}
            {sponsored && <CreditSponsoredMark size="xs" />}
            {hiring && <HiringMark conferenceId={conf.id} />}
          </span>
        )}
        <span className="gx-line is-first">
          <span className="gx-place">
            <CircleFlag country={conf.country} size={17} decorative />
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{placeOf(conf)}</span>
          </span>
          {priced
            ? <span className="gx-fact">{price.kind === 'free' ? 'Free' : `${currencySymbol(price.currency)}${formatFeeAmountCompact(price.amount)}`}</span>
            : delegates && <span className="gx-fact">{conf.expected_delegates.toLocaleString('en-GB')}</span>}
        </span>
        <span className="gx-line">
          <span className="gx-dates">{dates}</span>
          {applied && !member
            ? <span className="gx-go is-done"><Check size={15} strokeWidth={2.8} aria-hidden /> Applied</span>
            : canApply ? <span className="gx-go">Apply</span>
              : !priced && delegates && <span className="gx-dates">delegates</span>}
        </span>
      </span>
    </IntentLink>
  );
}

export function ExploreCardSkeleton() {
  const bar = (w: string, h: number, mt: number) => <span className="animate-pulse" style={{ display: 'block', width: w, height: h, marginTop: mt, borderRadius: 7, background: '#E9E2D3' }} />;
  return (
    <span aria-hidden className="gx-card">
      <span className="gx-photo" style={{ boxShadow: 'none' }}><span className="gx-photo-in animate-pulse" style={{ background: '#E9E2D3' }} /></span>
      <span className="gx-body"><span>{bar('110px', 18, 0)}{bar('130px', 13, 9)}{bar('90px', 13, 7)}</span></span>
    </span>
  );
}
