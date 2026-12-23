'use client';

// ── Explore's conference card and phone row (Peter's Round 4, 22 Dec 2026) ──
//
// A white card (Peter, 23 Dec 2026: "they don't feel like cards anymore"): the
// photo on top with the logo on its lower right edge, then the name, flag and
// city, and one last line with the dates, the price (or the delegates expected)
// and Apply or View beside them. On phones the same facts sit in a white row
// beside a small photo. The whole card is one link; a booked Spotlight wears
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
  return [c.city?.trim(), country.trim()].filter(Boolean).join(', ');
}

export const EXPLORE_CARD_CSS = `
.gx-card { position: relative; display: flex; flex-direction: column; height: 100%; color: #1C1410; text-decoration: none; font-family: var(--font-brand), sans-serif; border-radius: 20px; background: #FFFFFF; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 10px 24px -12px rgba(60,44,20,0.26); transition: transform 180ms ease, box-shadow 180ms ease; }
.gx-card:hover { transform: translateY(-3px); box-shadow: 0 2px 4px rgba(60,44,20,0.10), 0 20px 34px -14px rgba(60,44,20,0.36); }
.gx-card:focus-visible { outline: 3px solid #1B3828; outline-offset: 3px; }
.gx-card.is-spot { box-shadow: 0 0 0 3px #EED98A, 0 14px 30px -10px rgba(182,135,31,0.5); }
.gx-photo { position: relative; aspect-ratio: 16 / 9; flex: none; }
.gx-photo-in { position: absolute; inset: 0; border-radius: 20px 20px 0 0; overflow: hidden; }
.gx-photo-in img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.gx-logo { position: absolute; right: 16px; bottom: -28px; }
.gx-name { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.015em; line-height: 1.15; overflow-wrap: anywhere; }
.gx-body { display: flex; flex-direction: column; flex: 1 1 auto; padding: 16px 18px 18px; }
.gx-head { padding-right: 78px; }
.gx-place { display: flex; align-items: center; gap: 7px; margin: 7px 0 0; font-size: 15px; font-weight: 600; line-height: 1.25; }
.gx-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: auto; padding-top: 14px; }
.gx-facts { min-width: 0; }
.gx-dates { display: block; font-size: 15px; font-weight: 500; color: #5C5248; line-height: 1.3; font-variant-numeric: tabular-nums; }
.gx-fact { display: block; margin-top: 3px; font-size: 19px; font-weight: 800; letter-spacing: -0.01em; line-height: 1.15; font-variant-numeric: tabular-nums; }
.gx-fact small { font-size: 14px; font-weight: 600; letter-spacing: 0; color: #5C5248; }
.gx-marks { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; margin-top: 7px; }
.gx-go { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 42px; padding: 0 19px; border-radius: 12px; font-size: 15px; font-weight: 700; background: #FFFFFF;
  box-shadow: inset 0 0 0 1px rgba(28,20,16,0.18), 0 1px 1px rgba(28,20,16,0.06); transition: background-color 150ms ease; }
.gx-go.is-apply { background: #EED98A; box-shadow: inset 0 1px 0 rgba(255,255,255,0.6), inset 0 -1px 0 rgba(120,88,10,0.22), 0 1px 2px rgba(90,66,10,0.28); }
.gx-card:hover .gx-go { background: #FAF8F3; } .gx-card:hover .gx-go.is-apply { background: #F3E3A1; }
@media (max-width: 639px) {
  .gx-card { flex-direction: row; gap: 14px; padding: 9px; min-height: 104px; height: auto; }
  .gx-card.is-spot { box-shadow: 0 0 0 2px #EED98A, 0 8px 20px -10px rgba(182,135,31,0.5); }
  .gx-photo { width: 104px; min-height: 86px; aspect-ratio: auto; align-self: stretch; }
  .gx-photo-in { border-radius: 13px; }
  .gx-logo { right: -6px; bottom: 2px; }
  .gx-logo > * { width: 42px !important; height: 42px !important; }
  .gx-body { padding: 1px 4px 0 0; min-width: 0; }
  .gx-head { padding-right: 0; }
  .gx-name { font-size: 18px; }
  .gx-place { margin-top: 4px; font-size: 14px; }
  .gx-dates { font-size: 14px; }
  .gx-foot { padding-top: 5px; }
  .gx-fact { margin-top: 1px; font-size: 17px; } .gx-fact small { font-size: 13px; }
  .gx-go { height: 34px; padding: 0 13px; border-radius: 10px; font-size: 14px; }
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
            src={conferenceImageSrc(conf, 'logo', conf.logo_url)} alt="" size={68}
            fallbackText={(conf.acronym || name).slice(0, 3).toUpperCase()}
            style={{ border: '3px solid #FFFFFF', boxSizing: 'border-box', boxShadow: '0 4px 12px rgba(28,20,16,0.24)' }}
          />
        </span>
      </span>
      <span className="gx-body">
        <span className="gx-head">
          <span className="gx-name" role="heading" aria-level={3} style={{ display: 'block' }}>
            {conf.is_verified ? (
              // The checkmark is tied to the last word: it never drops to a line of its own.
              <>
                {name.slice(0, name.lastIndexOf(' ') + 1)}
                <span style={{ whiteSpace: 'nowrap' }}>
                  {name.slice(name.lastIndexOf(' ') + 1)}
                  <VerifiedCheck verified size={18} noTooltip style={{ marginLeft: 6, verticalAlign: '-2px' }} />
                </span>
              </>
            ) : name}
            {spotlight && <span className="sr-only">, Spotlight</span>}
          </span>
        </span>
        <span className="gx-place">
          <CircleFlag country={conf.country} size={18} decorative />
          <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{placeOf(conf)}</span>
        </span>
        {(listing || sponsored || (hiring && conf.id)) && (
          <span className="gx-marks">
            {listing && <NotOnGavellingMark size="xs" />}
            {sponsored && <CreditSponsoredMark size="xs" />}
            {hiring && <HiringMark conferenceId={conf.id} />}
          </span>
        )}
        <span className="gx-foot">
          <span className="gx-facts">
          <span className="gx-dates">{dates}</span>
          <span className="gx-fact">
            {priced
              ? (price.kind === 'free' ? 'Free' : `${currencySymbol(price.currency)}${formatFeeAmountCompact(price.amount)}`)
              : showDelegates
                ? <>{conf.expected_delegates.toLocaleString('en-GB')} <small>delegates</small></>
                : null}
          </span>
          </span>
          <span className={`gx-go${canApply ? ' is-apply' : ''}`}>
            {member ? 'View' : applied ? <><Check size={15} strokeWidth={2.8} aria-hidden /> Applied</> : canApply ? 'Apply' : 'View'}
          </span>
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
      <span className="gx-body">{bar('55%', 20, 0)}{bar('70%', 14, 10)}{bar('45%', 14, 8)}</span>
    </span>
  );
}
