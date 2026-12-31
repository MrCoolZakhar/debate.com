import type { Metadata } from 'next';
import { cache, Suspense } from 'react';
import Link from '@/app/conferences/IntentLink';
import { absoluteUrl, pageMetadata, SITE_URL } from '@/lib/seo';
import { fetchListedConferences, isUpcoming, type ListedConference } from '@/lib/listedConferences';
import { hasNoDates } from '@/lib/conferenceDates';
import { isGavellingListing } from '@/lib/listings';
import { conferenceImageSrc } from '@/lib/listingImage';
import ConferencesExploreClient, { type FirstCard, type HeroSeed } from './ConferencesExploreClient';
import { supabase } from '@/lib/supabase';
import { fetchFeatured, fetchRunningSpotlights, type FeaturedRow } from '@/lib/spotlight';
import { HERO_PLACES, OPENING, recommendedScore } from './exploreOrder';
import SiteFooter from '@/components/SiteFooter';
import Loader from '@/components/Loader';

// The two Explore pages (Christian, 23 Dec 2026), one shell:
//   /explore               the opening page: the banner, twelve conferences taking applications, the open roles
//   /explore/conferences   All Conferences: the whole list with every filter in its address
// The browse grid (ConferencesExploreClient) renders
// client-side (useSearchParams), so in production its raw HTML is only the
// Suspense fallback. Everything a crawler needs is therefore rendered HERE, on
// the server, and every piece of it is visible and part of the design:
//   - the fallback's h1, its real sentence and its link to /conferences/all;
//   - JSON-LD: CollectionPage + ItemList of Events, and a BreadcrumbList.
// The A to Z crawl path to EVERY conference page and hub stays /conferences/all
// (linked from every footer). No hreflang. The sitemap lists this URL with the
// newest conference update as its lastmod (src/app/sitemap.ts).
const IVORY = '#EDE7D8';
// The paper grain every public page lays over the ivory (pricing, legal).
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

const load = cache(async () => {
  return { upcoming: (await fetchListedConferences()).filter(c => isUpcoming(c)) };
});

function seasonLabel(now = new Date()): string {
  // The academic MUN season: from August it is this year and next.
  const y = now.getUTCFullYear();
  const start = now.getUTCMonth() >= 7 ? y : y - 1;
  return `${start}-${start + 1}`;
}

export type ExploreMode = 'home' | 'all';
export const EXPLORE_PATH: Record<ExploreMode, string> = { home: '/explore', all: '/explore/conferences' };

export async function exploreMetadata(mode: ExploreMode): Promise<Metadata> {
  const { upcoming } = await load();
  const countries = new Set(upcoming.map(c => c.country).filter(Boolean)).size;
  const n = upcoming.length;
  const lead = n > 0
    ? `${n} upcoming Model UN conferences${countries > 1 ? ` in ${countries} countries` : ''} worldwide.`
    : 'Upcoming Model UN conferences worldwide.';
  return pageMetadata({
    title: { absolute: mode === 'home' ? `Model UN Conferences ${seasonLabel()}: Find and Apply | Gavelling` : `All Model UN Conferences ${seasonLabel()} | Gavelling` },
    description: `${lead} Browse MUN conferences by country, date, fee and level, then apply as a delegate, chair or advisor with one Gavelling profile.`,
    path: EXPLORE_PATH[mode],
    ogTitle: mode === 'home' ? 'Find your next Model UN conference' : 'All Model UN conferences',
    ogDescription:
      'Browse Model UN conferences worldwide by country, date and fee. Apply as a delegate, chair or advisor in minutes.',
    // Its own card, not the site-wide one: this page is where delegates find a
    // conference, and the card says so, centred for WhatsApp's square crop.
    // Bump ?v= when the picture changes.
    image: 'https://gavelling.com/og/explore.jpg?v=1',
    imageAlt: 'Find your next MUN conference: the Gavelling search bar over raised country placards',
    imageSize: { width: 1200, height: 630 },
  });
}

/** schema.org Event for one listed conference. Offers only with a known price, never for a
 *  Gavelling listing (src/lib/listings.ts: nobody applies to it on Gavelling); its image is our
 *  proxied address, never the third-party one. */
function eventLd(c: ListedConference) {
  const listing = isGavellingListing(c);
  const image = c.banner_url
    ? conferenceImageSrc(c, 'banner', c.banner_url)
    : conferenceImageSrc(c, 'logo', c.logo_url);
  const url = `${SITE_URL}/conferences/${c.slug}`;
  const mode = c.format === 'online'
    ? 'https://schema.org/OnlineEventAttendanceMode'
    : c.format === 'hybrid'
      ? 'https://schema.org/MixedEventAttendanceMode'
      : 'https://schema.org/OfflineEventAttendanceMode';
  const price = c.delegate_price;
  return {
    '@type': 'Event',
    name: c.full_name || c.acronym,
    ...(c.acronym && c.acronym !== c.full_name ? { alternateName: c.acronym } : {}),
    startDate: c.start_date,
    ...(c.end_date ? { endDate: c.end_date } : {}),
    eventAttendanceMode: mode,
    eventStatus: 'https://schema.org/EventScheduled',
    url,
    ...(image ? { image: [absoluteUrl(image)] } : {}),
    location: c.format === 'online'
      ? { '@type': 'VirtualLocation', url }
      : {
          '@type': 'Place',
          name: [c.city, c.country].filter(Boolean).join(', ') || c.full_name,
          address: {
            '@type': 'PostalAddress',
            ...(c.city ? { addressLocality: c.city } : {}),
            ...(c.country ? { addressCountry: c.country } : {}),
          },
        },
    ...(price.kind !== 'tbd' && !listing
      ? {
          offers: {
            '@type': 'Offer',
            name: 'Delegate',
            url: `${url}/apply`,
            price: price.kind === 'free' ? 0 : price.amount,
            priceCurrency: price.kind === 'paid' ? price.currency : (c.fee_currency || 'USD'),
          },
        }
      : {}),
  };
}

/** JSON for a <script> tag: organiser-typed names can never close the tag. */
function ld(obj: object): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

/** The banner of /explore, ready before the list is read: the conferences with a Spotlight running today
 *  and nobody else (Peter, 28 Dec 2026), Banner Spotlights first. None running: the banner is a still photo. */
function heroSeed(upcoming: ListedConference[], spots: FeaturedRow[], isOpen: (c: ListedConference) => boolean): HeroSeed[] {
  const booked = spots.flatMap(s => upcoming.find(c => c.id === s.conference_id && !isGavellingListing(c)) ?? []);
  return booked.slice(0, HERO_PLACES).map(c => ({
    ...c, format: c.format ?? '', student_level: '', is_public: true, organizer_id: null, open: isOpen(c),
  } as HeroSeed));
}

/** The conferences with a role open right now, or null when that could not be read. */
async function openConferences(dated: ListedConference[]): Promise<Set<string> | null> {
  // 500 ids at a time, as in the browser: an answer stops at 1,000 rows.
  const parts = await Promise.all(Array.from({ length: Math.ceil(dated.length / 500) }, async (_, i) =>
    supabase.rpc('explore_conference_facets', { p_ids: dated.slice(i * 500, i * 500 + 500).map(c => c.id) })));
  if (parts.some(r => r.error)) return null;
  // Read here, not through exploreFilters.ts: that file reaches React hooks, which a server page cannot import.
  const rows = parts.flatMap(r => (Array.isArray(r.data) ? r.data : [])) as { conference_id?: string; open_roles?: unknown }[];
  return new Set(rows.flatMap(r => (r.conference_id && Array.isArray(r.open_roles) && r.open_roles.length > 0 ? [r.conference_id] : [])));
}

/** The first cards of the grid, in the browser's own order: on All Conferences the running Spotlights
 *  and then Recommended; on /explore Recommended, among those taking applications only. Read once per
 *  rebuild of the page (hourly), so visitors see conferences while the list loads. */
function firstCards(mode: ExploreMode, dated: ListedConference[], spots: FeaturedRow[], isOpen: (c: ListedConference) => boolean): FirstCard[] {
  const booked = mode === 'home' ? [] : [...new Set(spots.flatMap(s => dated.find(c => c.id === s.conference_id && !isGavellingListing(c)) ?? []))];
  const now = Date.now();
  const rest = dated
    .filter(c => !booked.includes(c) && (mode === 'all' || isOpen(c)))
    .map(c => ({ c, score: recommendedScore(c, isOpen(c), now) }))
    .sort((a, b) => b.score - a.score || (a.c.start_date ?? '').localeCompare(b.c.start_date ?? ''))
    .map(x => x.c);
  return [...booked, ...rest].slice(0, OPENING).map(c => ({
    conf: { ...c, format: c.format ?? '', student_level: '', is_public: true, organizer_id: null },
    open: isOpen(c),
    spotlight: booked.includes(c),
  }));
}

export default async function ExploreShell({ mode }: { mode: ExploreMode }) {
  const { upcoming } = await load();
  // Events need a start date (Google's minimum for the type): public
  // conferences whose dates are to be decided are never an Event.
  const dated = upcoming.filter(c => !hasNoDates(c));
  const [running, banner, openIds] = await Promise.all([
    // Read twice when it comes back empty: a failed read looks the same, and the page keeps the answer for an hour.
    fetchRunningSpotlights(supabase).then(r => (r.length ? r : fetchRunningSpotlights(supabase))),
    mode === 'home' ? fetchFeatured(supabase, 'banner') : Promise.resolve([]),
    openConferences(dated).catch(() => null),
  ]);
  const inBanner = new Set(banner.map(r => r.conference_id));
  const spots = [...running.filter(r => inBanner.has(r.conference_id)), ...running.filter(r => !inBanner.has(r.conference_id))];
  const isOpen = (c: ListedConference) => !isGavellingListing(c) && !!openIds?.has(c.id);
  const hero = mode === 'home' ? heroSeed(upcoming, spots, isOpen) : [];
  // Without the open roles the order would be wrong: the grey cards stand in.
  const first = openIds ? firstCards(mode, dated, spots, isOpen) : [];
  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: mode === 'home' ? 'Explore Model UN Conferences' : 'All Model UN Conferences',
    url: `${SITE_URL}${EXPLORE_PATH[mode]}`,
    // Gavelling listings are in the list but not on Gavelling yet, so no "apply on Gavelling" then.
    description: upcoming.some(c => isGavellingListing(c))
      ? 'Upcoming Model UN conferences worldwide, with dates, places and committees.'
      : 'Upcoming Model UN conferences worldwide, with dates, places and delegate fees, open to apply on Gavelling.',
    isPartOf: { '@type': 'WebSite', name: 'Gavelling', url: SITE_URL },
    mainEntity: {
      '@type': 'ItemList',
      name: 'Upcoming Model UN conferences',
      numberOfItems: dated.length,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      itemListElement: dated.map((c, i) => ({ '@type': 'ListItem', position: i + 1, item: eventLd(c) })),
    },
  };
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Explore conferences', item: `${SITE_URL}/explore` },
      ...(mode === 'all' ? [{ '@type': 'ListItem', position: 3, name: 'All conferences', item: `${SITE_URL}/explore/conferences` }] : []),
    ],
  };

  return (
    // The ivory ground and its paper grain belong to the page, so the grid and the footer share one surface.
    <div className="relative flex flex-col min-h-screen" style={{ backgroundColor: IVORY, overflowX: 'clip', fontFamily: 'var(--font-brand), sans-serif' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld(collection) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld(breadcrumbs) }} />
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden
        style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }}
      />
      <div className="relative z-10 flex flex-col flex-1">
        <Suspense
          fallback={
            <div
              className="flex flex-col items-center justify-center px-6 text-center"
              style={{ minHeight: '100vh' }}
            >
              {/* The grid bails out to client rendering (useSearchParams), so
                  this fallback IS the server HTML of the top of the page in
                  production. Its heading is the page's h1 for crawlers; the
                  client grid replaces it with its own. The sentence and the
                  link are real text and a plain <a href> into the directory. */}
              <h1 className="sr-only">{mode === 'home' ? 'Explore Model UN Conferences' : 'All Model UN Conferences'}</h1>
              <Loader size={72} label="Loading conferences" />
              <p style={{ maxWidth: 460, margin: '20px 0 0', fontSize: 14, lineHeight: 1.6, color: '#5C5140' }}>
                Browse Model UN conferences around the world by country, date, fee and level. Each conference page
                lists its committees, deadlines and fees, and you apply as a delegate, chair or advisor with one
                Gavelling profile.
              </p>
              <Link
                href="/conferences/all"
                className="focus:outline-none"
                style={{ marginTop: 10, fontSize: 14, fontWeight: 700, color: '#1B3828', textDecoration: 'underline', textUnderlineOffset: 3 }}
              >
                See every conference, A to Z
              </Link>
            </div>
          }
        >
          <ConferencesExploreClient key={mode} mode={mode} hero={hero} first={first} running={spots} />
        </Suspense>
        <SiteFooter />
      </div>
    </div>
  );
}
