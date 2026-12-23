// What a country hub's board draws (CountryBoard.tsx), worked out on the server from the listed conferences.
import type { ListedConference } from '@/lib/listedConferences';
import { formatConferenceDates, hasNoDates, DATES_TO_BE_DECIDED } from '@/lib/conferenceDates';
import { delegatePriceLabel } from '@/lib/publicFees';
import { isGavellingListing } from '@/lib/listings';
import { conferenceImageSrc } from '@/lib/listingImage';
import { MONTH_NAMES, type Hub } from '@/lib/countryHubs';
import type { BoardConference } from './CountryBoard';

// Organisers type the same city many ways; one spelling each, so the city chips add up.
const CITY_ALIASES: Record<string, string> = {
  bangalore: 'Bengaluru', banglore: 'Bengaluru', bengaluru: 'Bengaluru',
  delhi: 'Delhi NCR', 'new delhi': 'Delhi NCR', 'delhi ncr': 'Delhi NCR', 'delhi (ncr)': 'Delhi NCR',
  noida: 'Delhi NCR', 'greater noida': 'Delhi NCR', gurugram: 'Delhi NCR', gurgaon: 'Delhi NCR', faridabad: 'Delhi NCR',
};

function cityOf(c: ListedConference): string {
  if (c.format === 'online') return 'Online';
  // "Lahore, Pakistan" is Lahore: the country after the comma is dropped.
  const typed = (c.city ?? '').replace(/\s+/g, ' ').trim();
  const [first, ...rest] = typed.split(',').map((s) => s.trim());
  const raw = first && rest.length > 0 && rest.join(', ').toLowerCase() === (c.country ?? '').trim().toLowerCase() ? first : typed;
  const known = CITY_ALIASES[raw.toLowerCase()];
  if (known) return known;
  return raw === raw.toUpperCase() || raw === raw.toLowerCase()
    ? raw.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase())
    : raw;
}

export function countryBoard(hub: Hub, upcoming: ListedConference[]): {
  sub: string;
  orbit: { id: string; short: string; logo: string }[];
  conferences: BoardConference[];
} {
  const conferences: BoardConference[] = upcoming.map((c) => {
    const short = (c.acronym || c.full_name).trim();
    const full = c.full_name.trim();
    const listing = isGavellingListing(c);
    const undated = hasNoDates(c);
    return {
      id: c.id,
      slug: c.slug,
      short,
      full: full.toLowerCase() === short.toLowerCase() ? '' : full,
      city: cityOf(c),
      dates: undated ? DATES_TO_BE_DECIDED : formatConferenceDates(c.start_date, c.end_date, { style: 'dmy-end-year' }),
      month: undated ? 'Dates to Be Decided' : `${MONTH_NAMES[Number(c.start_date.slice(5, 7)) - 1]} ${c.start_date.slice(0, 4)}`,
      logo: conferenceImageSrc(c, 'logo', c.logo_url),
      listing,
      price: listing || c.delegate_price.kind === 'tbd' ? null : delegatePriceLabel(c.delegate_price),
      window: !listing && c.window === 'open' ? 'Applications open' : null,
    };
  });

  // Conferences on Gavelling first round the flag, then listings.
  const orbit = upcoming
    .map((c, i) => ({ c, b: conferences[i] }))
    .filter((x) => x.b.logo)
    .sort((a, b) => Number(a.b.listing) - Number(b.b.listing) || Number(b.c.is_verified) - Number(a.c.is_verified))
    .slice(0, 16)
    .map(({ b }) => ({ id: b.id, short: b.short, logo: b.logo as string }));

  const next = upcoming.find((c) => !hasNoDates(c) && c.start_date >= new Date().toISOString().slice(0, 10));
  const nextBoard = next ? conferences[upcoming.indexOf(next)] : null;
  const sub = upcoming.length === 0
    ? `No upcoming conferences in ${hub.name} are listed right now.`
    : `${upcoming.length} coming up.${next && nextBoard
      ? ` The next one, ${nextBoard.short}, opens on ${Number(next.start_date.slice(8, 10))} ${MONTH_NAMES[Number(next.start_date.slice(5, 7)) - 1]}${next.format === 'online' ? ' online' : ` in ${nextBoard.city}`}.`
      : ''}`;

  return { sub, orbit, conferences };
}
