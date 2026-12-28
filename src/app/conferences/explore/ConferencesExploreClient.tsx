'use client';

// ── Explore, Peter's Round 4 (22 Dec 2026), in two pages since 23 Dec (Christian) ──
//   /explore (mode "home"): the banner, twelve conferences taking applications and
//   the open roles. Any filter or a search carries on to /explore/conferences.
//   /explore/conferences (mode "all"): All Conferences, the whole list.
//   1. ExploreHero (home only): the conferences with a Spotlight running today
//      and no others, with the search pill over its lower edge.
//   2. The pill holds Where, When, Role and Filters (AllFilters: every filter in
//      one panel). Sort sits beside it. No row of filter buttons; what is chosen
//      shows as removable chips only when something is chosen. ViewToggle (cards or
//      a list by month) is on both pages, in sight.
//   3. Conferences as white cards (ExploreCard) beside the open roles (OpenRoles, the
//      Job Board's own read: it left the top bar).
//   Phones: the photo, the pill, a Conferences / Roles switch with Filters, then
//      one white row per conference.
// Near you is the visitor's IP country (/api/geo), never applied by itself
// (owner, 18 Nov 2026). Every filter is in the URL (exploreFilters.ts).

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Globe, LayoutGrid, MapPin, Plus, Rows3, SlidersHorizontal, Sparkles, X } from 'lucide-react';

/** Country names are matched in English, Spanish, French and Portuguese (localised names
 *  and aliases through countryMatchRank), best rank wins. */
function bestCountryRank(name: string, q: string): number | null {
  let best: number | null = null;
  for (const lang of ['en', 'es', 'fr', 'pt']) {
    const r = countryMatchRank(name, q, lang);
    if (r !== null && (best === null || r < best)) best = r;
  }
  return best;
}
import SiteNav from '@/components/SiteNav';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { supabase } from '@/lib/supabase';
import { getCountryByName, getCountryByCode, UN_COUNTRIES, fold, countryIdentity, countryMatchRank } from '@/lib/countries';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { CircleFlag } from '@/components/CircleFlag';
import { fetchDelegatePrices, withDelegatePrice } from '@/lib/publicFees';
import { compareStartDate, hasConcluded, hasNoDates } from '@/lib/conferenceDates';
import IntentLink from '../IntentLink';
import CrispButton from '@/components/CrispButton';
import { InfoHint } from '@/components/HoverHint';
import ExploreCard, { EXPLORE_CARD_CSS, ExploreCardSkeleton } from './ExploreCard';
import { HERO_PLACES, OPENING, knownDelegates, recommendedScore } from './exploreOrder';
import ExploreHero, { EXPLORE_HERO_CSS } from './ExploreHero';
import OpenRoles, { OPEN_ROLES_CSS } from './OpenRoles';
import AllFilters, { type FilterValues } from './AllFilters';
import { experienceBit, EXPERIENCE_OPTIONS, type CommitteeIndex, type ExperienceKey } from './exploreCommittees';
import { useFxRates } from '@/lib/fxRates';
import { currencySymbol } from '@/lib/currencies';
import {
  SearchPill, SortMenu, ViewToggle, useIsNarrow,
  type DateTab, type ExploreView, type SuggestConference, type SuggestCountry,
} from './ExploreChrome';
import {
  FEED_CSS, FeedRows, FeedSkeleton, MonthHeader, groupByMonth,
  type ExploreConference, type SpotlightItem,
} from './ExploreFeed';
import { isListedConference, readAllRows } from '@/lib/publicConferences';
import { isGavellingListing } from '@/lib/listings';
import { conferenceImageSrc } from '@/lib/listingImage';
import { fetchFeatured, recordSpotlightClick, recordSpotlightView, type FeaturedRow, type SpotlightPlacement } from '@/lib/spotlight';
import { PREVIEW_CLICK_HINT, PreviewHint, SpotlightPreviewBar, previewFeaturedRow, useSpotlightPreview } from '@/lib/spotlightPreview';
import { fetchCreditSponsoredIds } from '@/lib/creditSponsored';
import { fetchHiringConferences, fetchJobBoard, type JobCard } from '@/lib/jobBoard';
import ConferenceSpotlightDialog, { claimSpotlightDialog } from './ConferenceSpotlightDialog';
import SpotlightPlacePopup, { claimPlacePopup, fetchSpotlightPopups, type PlacePopupPlacement, type PlacePopupRow } from './SpotlightPlacePopup';

type PlacePopup = { placement: PlacePopupPlacement; target: string; rows: PlacePopupRow[] };
import {
  ROLE_OPTIONS, SIZE_OPTIONS, monthsLabel, rangeToMonths, matchesDateBucket, matchesDateRange, matchesPriceIn, matchesRoles, priceSteps, sizeOf,
  parseDateOnly, parseFacets, readExploreQuery, writeExploreQuery, toDateOnly,
  type DateFilter, type ExploreSort, type FacetMap, type PriceFilter, type RoleKey, type SizeKey,
} from './exploreFilters';

const FONT = "var(--font-brand), sans-serif";
const INK = '#1C1410';
const FOREST = '#1B3828';

// ── Continent maps ─────────────────────────────────────────────────────────────

const CONTINENT_COUNTRIES: Record<string, string[]> = {
  'north-america': ['United States', 'Canada', 'Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Republic', 'Puerto Rico', 'Trinidad and Tobago', 'Barbados', 'Saint Lucia', 'Grenada', 'Antigua and Barbuda', 'Saint Kitts and Nevis', 'Saint Vincent and the Grenadines', 'Dominica', 'Bahamas'],
  'south-america': ['Brazil', 'Argentina', 'Colombia', 'Chile', 'Peru', 'Venezuela', 'Ecuador', 'Bolivia', 'Paraguay', 'Uruguay', 'Guyana', 'Suriname'],
  'europe': ['United Kingdom', 'Germany', 'France', 'Italy', 'Spain', 'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Sweden', 'Norway', 'Denmark', 'Finland', 'Poland', 'Czech Republic', 'Hungary', 'Romania', 'Bulgaria', 'Greece', 'Portugal', 'Ireland', 'Croatia', 'Slovakia', 'Slovenia', 'Estonia', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Cyprus', 'Serbia', 'Bosnia and Herzegovina', 'North Macedonia', 'Albania', 'Montenegro', 'Kosovo', 'Moldova', 'Ukraine', 'Belarus', 'Russia', 'Iceland', 'Liechtenstein', 'Monaco', 'Andorra', 'San Marino'],
  'africa': ['Nigeria', 'South Africa', 'Kenya', 'Ghana', 'Ethiopia', 'Tanzania', 'Uganda', 'Rwanda', 'Senegal', 'Ivory Coast', 'Cameroon', 'Zimbabwe', 'Zambia', 'Mozambique', 'Angola', 'Sudan', 'Egypt', 'Morocco', 'Tunisia', 'Algeria', 'Libya', 'Mali', 'Niger', 'Chad', 'Somalia', 'Madagascar', 'Malawi', 'Botswana', 'Namibia', 'Lesotho', 'Eswatini', 'Eritrea', 'Djibouti', 'Comoros', 'Cape Verde', 'Sao Tome and Principe', 'Equatorial Guinea', 'Gabon', 'Republic of the Congo', 'Democratic Republic of the Congo', 'Central African Republic', 'Burundi', 'Benin', 'Togo', 'Sierra Leone', 'Liberia', 'Guinea', 'Guinea-Bissau', 'Gambia', 'Mauritania', 'Mauritius', 'Seychelles'],
  'asia': ['China', 'India', 'Japan', 'South Korea', 'Indonesia', 'Pakistan', 'Bangladesh', 'Vietnam', 'Thailand', 'Malaysia', 'Singapore', 'Philippines', 'Myanmar', 'Cambodia', 'Laos', 'Sri Lanka', 'Nepal', 'Bhutan', 'Mongolia', 'Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan', 'Afghanistan', 'Iran', 'Iraq', 'Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman', 'Yemen', 'Jordan', 'Lebanon', 'Syria', 'Israel', 'Palestine', 'Türkiye', 'Azerbaijan', 'Armenia', 'Georgia', 'Taiwan', 'Hong Kong', 'Macao', 'Brunei', 'East Timor', 'Maldives'],
  'oceania': ['Australia', 'New Zealand', 'Papua New Guinea', 'Fiji', 'Solomon Islands', 'Vanuatu', 'Samoa', 'Kiribati', 'Tonga', 'Micronesia', 'Palau', 'Marshall Islands', 'Nauru', 'Tuvalu', 'Cook Islands'],
};

const CONTINENT_LABELS: Record<string, string> = {
  'north-america': 'North America',
  'south-america': 'South America',
  'europe': 'Europe',
  'africa': 'Africa',
  'asia': 'Asia',
  'oceania': 'Oceania',
};

// The rail offers two formats and two levels, because that is how people
// actually choose: can I get there in person, or do I attend from my room?
// A hybrid conference is genuinely both, so it answers to BOTH filters. Same
// for a 'both' student level. Row chips still print the real DB value
// ("Hybrid", "HS & Uni") — only the FILTER collapses the third value.
type FormatFilter = 'in-person' | 'online' | '';
type LevelFilter = 'school' | 'university' | '';

function matchesFormat(format: string, filter: FormatFilter): boolean {
  if (!filter) return true;
  return format === filter || format === 'hybrid';
}

function matchesLevel(level: string, filter: LevelFilter): boolean {
  if (!filter) return true;
  return level === filter || level === 'both';
}

// ── Country facets ─────────────────────────────────────────────────────────
// The rail's country list is derived from the conferences on the page, so it
// can never offer a country with nothing behind it. Countries are keyed by ISO
// identity so "Turkey" and "Türkiye" are one row, not two.

interface CountryFacet {
  /** countryIdentity() — ISO code where we know the country, folded name otherwise. */
  id: string;
  /** Canonical display name (Türkiye, not Turkey). */
  name: string;
  /** ISO alpha-2, when the name resolves. Missing → no flag, still filterable. */
  code?: string;
  count: number;
}


/** A conference is "worth travelling for" at this size. */
const BIG_CONFERENCE_DELEGATES = 500;
/** The most countries the Where field adds as pills (27 Sep 2026). */
const MAX_PLACE_COUNTRIES = 5;
const BIG_CONFERENCE_LIMIT = 4;
/** WorldMUN leads Bigger Conferences Worth Travelling while it takes applications (owner, 22 Nov 2026). */
const WORLDMUN_ID = 'd9cda4bb-5a39-4882-8812-e83ba8fe0be2';



// ── Types ──────────────────────────────────────────────────────────────────

type Conference = ExploreConference;

// Resolve a Vercel ISO-3166 alpha-2 code (e.g. "GB") to a full country name
// so it can be matched against conference.country ("United Kingdom").
function countryNameFromCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const hit = UN_COUNTRIES.find(c => c.code.toUpperCase() === code.toUpperCase());
  return hit?.name ?? null;
}

// ── Helpers ────────────────────────────────────────────────────────────────

// v2 (27 Sep 2026): the grid became the default, so a 'list' saved under the
// old key (often just the old default being clicked) is not carried over.
const VIEW_STORAGE_KEY = 'gavelling-explore-view-v2';

/** How many cards join per scroll (the opening count is in exploreOrder.ts). */
const PAGE = 36;

/** The country from the browser's locale, only when the locale NAMES a region
 *  ("en-GB" → United Kingdom). A bare language ("en") is not a place. */
function localeCountry(): string | null {
  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const l of langs) {
      const region = l ? new Intl.Locale(l).region : undefined;
      const name = region ? countryNameFromCode(region) : null;
      if (name) return name;
    }
  } catch { /* an odd locale string: no near-you */ }
  return null;
}



/** The whole list; /explore is the opening page. */
const ALL_PATH = '/explore/conferences';
const EMPTY_QUERY = readExploreQuery(new URLSearchParams());

const PAGE_CSS = `
.gx-wrap { width: 100%; max-width: 1784px; margin: 0 auto; padding: 0 56px; }
.gx-bar { position: relative; z-index: 2; display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-top: -31px; }
.gx-head-acts { display: flex; align-items: center; gap: 10px; flex: none; }
.gx-sortview { display: flex; align-items: center; gap: 16px; flex: none; }
.gx-phonebar { display: none; }
.gx-two { display: grid; grid-template-columns: minmax(0, 1fr) clamp(310px, 23vw, 360px); gap: 28px; align-items: stretch; }
.gx-results, .gx-side { padding-top: 24px; min-width: 0; display: flex; flex-direction: column; }
.gx-side-in { position: sticky; top: 14px; max-height: calc(100vh - 28px); display: flex; flex-direction: column; }
.gx-side .gx-roles { flex: 0 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #D8CFBB transparent; justify-content: flex-start; padding-bottom: 26px; -webkit-mask-image: linear-gradient(#000 calc(100% - 30px), transparent); mask-image: linear-gradient(#000 calc(100% - 30px), transparent); }
.gx-end { width: 100%; margin-top: 18px; flex: none; }
.gx-head2 { display: flex; align-items: center; min-height: 36px; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
.gx-head2 h2 { margin: 0; font-size: clamp(22px, 1.9vw, 30px); font-weight: 800; letter-spacing: -0.025em; line-height: 1.1; color: #1C1410; font-variant-numeric: tabular-nums; }
.gx-back:focus-visible, .gx-switch button:focus-visible, .gx-filters:focus-visible { outline: 3px solid #B6871F; outline-offset: 2px; }
.gx-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
/* Three a row on Explore, four on All Conferences, on every desktop size (Christian, 27 Dec 2026). */
.gx-grid.is-wide { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 18px; }
.gx-back { display: inline-flex; align-items: center; gap: 8px; border: 0; background: none; padding: 6px 0; cursor: pointer; text-decoration: none; font: 700 15px/1 var(--font-brand), sans-serif; color: #1C1410; border-radius: 6px; }
.gx-allhead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin: 4px 0 18px; }
.gx-acts { display: flex; flex-wrap: wrap; gap: 10px 20px; } .gx-acts > span { display: inline-flex; align-items: center; gap: 8px; }
.gx-allhead h1 { margin: 0; font-size: clamp(32px, 3.2vw, 52px); font-weight: 800; letter-spacing: -0.035em; line-height: 1.05; color: #1C1410; }
.gx-allbar { display: flex; align-items: center; justify-content: space-between; gap: 28px; }
.gx-switch { display: inline-flex; padding: 4px; border-radius: 9999px; background: #EAE4D6; }
.gx-switch button { border: 0; background: none; cursor: pointer; height: 44px; padding: 0 18px; border-radius: 9999px; font: 700 16px/1 var(--font-brand), sans-serif; color: #5C5248; white-space: nowrap; }
.gx-switch button[aria-pressed="true"] { background: #FFFFFF; color: #1C1410; box-shadow: 0 1px 3px rgba(60,44,20,0.22); }
.gx-switch em, .gx-filters em { font-style: normal; font-weight: 700; color: #5C5248; font-variant-numeric: tabular-nums; margin-left: 4px; }
.gv-place-chips { list-style: none; margin-top: 36px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.gv-place-chip { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 6px 0 14px; border-radius: 9999px; background: #FFFFFF; box-shadow: inset 0 0 0 1px rgba(28,20,16,0.14); font-size: 15px; font-weight: 700; color: #1C1410; }
.gv-place-chip-x { width: 28px; height: 28px; border-radius: 9999px; border: 0; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; background: transparent; color: #5C5248; }
.gv-place-chip-x:hover { background: #F1ECE0; color: #1C1410; }
@media (max-width: 1179px) {
  .gx-two { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .gx-grid, .gx-grid.is-wide { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 1023px) { .gx-wrap { padding: 0 28px; }  .gx-allbar { flex-wrap: wrap; gap: 12px; } }
@media (max-width: 859px) { .gx-grid, .gx-grid.is-wide { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 639px) {
  .gx-wrap { padding: 0 16px; }
  .gx-bar { margin-top: -30px; } .gx-acts { display: none; }
  .gx-phonebar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 14px; }
  .gx-switch { flex: 1 1 auto; } .gx-switch button { flex: 1 1 auto; height: 38px; padding: 0 9px; font-size: 14px; } .gx-switch em { display: none; }
  .gx-filters { flex-shrink: 0; display: inline-flex; align-items: center; gap: 8px; height: 46px; padding: 0 13px; border: 0; border-radius: 9999px; background: #FFFFFF; font: 700 14.5px/1 var(--font-brand), sans-serif; color: #1C1410; box-shadow: 0 1px 3px rgba(60,44,20,0.18); cursor: pointer; }
  .gx-filters.is-view { width: 46px; padding: 0; justify-content: center; }
  .gx-results, .gx-side { padding-top: 14px; }
  .gx-head2 { margin-bottom: 12px; } .gx-results > .gx-head2:first-child { display: none; }
  .gx-grid, .gx-grid.is-wide { grid-template-columns: minmax(0, 1fr); gap: 9px; }
  .gv-place-chips { margin-top: 12px; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; } .gv-place-chips li { flex-shrink: 0; }
}
`;

// ── Main page ──────────────────────────────────────────────────────────────

/** What the server already knows for the opening picture (page.tsx). */
export type HeroSeed = ExploreConference & { open: boolean };

/** One of the first cards, read on the server so they show at once. */
export type FirstCard = { conf: ExploreConference; open: boolean; spotlight: boolean };

export default function ConferencesExploreClient({ mode, hero, first, running }: {
  mode: 'home' | 'all';
  hero: HeroSeed[];
  /** The opening cards in the Recommended order (page.tsx): they stand in until the whole list is read. */
  first: FirstCard[];
  /** Every Spotlight running today, wherever it was booked. */
  running: FeaturedRow[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [conferences, setConferences] = useState<Conference[]>([]);
  const [loading, setLoading] = useState(true);
  // Seed the search from a ?search= hand-off (the landing-page hero search
  // navigates here with the visitor's query) so the list filters immediately.
  // The on-page search box then owns the value as usual.
  // Every filter is seeded from the URL and written back to it below, so a
  // filtered view can be shared (src/app/conferences/explore/exploreFilters.ts).
  // Read once, on the first render (a lazy initial state, the same as the old empty-deps memo).
  const [initialQuery] = useState(() => readExploreQuery(searchParams));
  // "Preview Spotlight" (prompt 128): ?spotlight_preview=<id> shows that
  // conference's Banner, Explore, Region or Country Spotlight to the people who manage
  // it. While the flag is being checked or the preview is shown, nothing is
  // recorded and the once-per-visit pop-ups are not claimed; a flag the viewer
  // may not use leaves the page exactly as today.
  const [previewPlacement] = useState<SpotlightPlacement>(() =>
    mode === 'home' ? 'banner' : searchParams.get('continent') ? 'region' : searchParams.get('country') ? 'country' : 'explore');
  const spotPreview = useSpotlightPreview(previewPlacement);
  const previewing = spotPreview.status === 'checking' || spotPreview.status === 'active';
  const previewingRef = useRef(previewing);
  useEffect(() => { previewingRef.current = previewing; }, [previewing]);
  const [previewPopupOpen, setPreviewPopupOpen] = useState(true);
  const previewId = spotPreview.preview?.conference.id ?? null;
  const [searchQuery, setSearchQuery] = useState(initialQuery.search);
  const [formatFilter, setFormatFilter] = useState<FormatFilter>(
    initialQuery.format === 'in-person' || initialQuery.format === 'online' ? initialQuery.format : '',
  );
  const [levelFilter, setLevelFilter] = useState<LevelFilter>(
    initialQuery.level === 'school' || initialQuery.level === 'university' ? initialQuery.level : '',
  );
  const [roleFilter, setRoleFilter] = useState<Set<RoleKey>>(() => new Set(initialQuery.roles));
  const [priceFilter, setPriceFilter] = useState<PriceFilter>(initialQuery.price);
  const [maxPrice, setMaxPrice] = useState<number | null>(initialQuery.max);
  const [currency, setCurrency] = useState(initialQuery.currency);
  const { ready: ratesReady } = useFxRates();
  const [cityFilter, setCityFilter] = useState(initialQuery.city);
  const [sizeFilter, setSizeFilter] = useState<SizeKey[]>(initialQuery.size);
  const [experience, setExperience] = useState<ExperienceKey[]>(initialQuery.experience);
  const [crisisFilter, setCrisisFilter] = useState(initialQuery.crisis);
  const [checkmarkFilter, setCheckmarkFilter] = useState(initialQuery.checkmark);
  const [committeeFilter, setCommitteeFilter] = useState<string[]>(initialQuery.committees);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pillOpen, setPillOpen] = useState(false);
  // Committees of every upcoming conference (/api/explore-committees, cached for everyone):
  // asked for once, when All Filters opens or a shared link filters by one.
  const [committeeIndex, setCommitteeIndex] = useState<CommitteeIndex | null>(null);
  const [committeesFailed, setCommitteesFailed] = useState(false);
  const needsCommittees = filtersOpen || experience.length > 0 || crisisFilter || committeeFilter.length > 0;
  useEffect(() => {
    if (!needsCommittees || committeeIndex) return;
    let cancelled = false;
    fetch('/api/explore-committees')
      .then((x) => (x.ok ? x.json() : Promise.reject(new Error('unavailable'))))
      .then((j: CommitteeIndex) => { if (!cancelled) { setCommitteeIndex(j); setCommitteesFailed(false); } })
      .catch(() => { if (!cancelled) setCommitteesFailed(true); });
    return () => { cancelled = true; };
  }, [needsCommittees, committeeIndex]);
  const home = mode === 'home';
  const [phoneTab, setPhoneTab] = useState<'conferences' | 'roles'>('conferences');
  const [jobs, setJobs] = useState<{ total: number; items: JobCard[] } | null>(null);
  const narrow = useIsNarrow();
  const [sponsoredFilter, setSponsoredFilter] = useState<boolean>(initialQuery.sponsored);
  // Conferences whose Store pays applicants' credit (src/lib/creditSponsored.ts).
  const [sponsoredIds, setSponsoredIds] = useState<Set<string>>(() => new Set());
  // Conferences with a live promoted Job Board listing: the "Hiring" mark (src/lib/jobBoard.ts).
  const [hiringIds, setHiringIds] = useState<Set<string>>(() => new Set());
  // Gavelling Spotlight (src/lib/spotlight.ts): the Explore row, read once; the
  // Region and Country rows, read for the filter in force. Booked rows only.
  const [exploreSpots, setExploreSpots] = useState<FeaturedRow[]>([]);
  const [regionSpots, setRegionSpots] = useState<{ key: string; rows: FeaturedRow[] }>({ key: '', rows: [] });
  const [spotlightDialog, setSpotlightDialog] = useState<FeaturedRow[] | null>(null);
  // The Country / Region Spotlight pop-up (29 Sep 2026): once per target per
  // session. It waits while the Explore Spotlight dialog is open (never two
  // dialogs at once) and opens the moment that one closes.
  const [placePopup, setPlacePopup] = useState<PlacePopup | null>(null);
  const placePendingRef = useRef<PlacePopup | null>(null);
  // Held while a preview flag is being checked; let go as today when it is refused.
  const pendingSpotDialogRef = useRef<FeaturedRow[] | null>(null);
  const previewPlacePendingRef = useRef<PlacePopup | null>(null);
  const spotlightDialogOpenRef = useRef(false);
  useEffect(() => { spotlightDialogOpenRef.current = !!spotlightDialog; }, [spotlightDialog]);
  const [dateFilter, setDateFilter] = useState<DateFilter>(initialQuery.when);
  const [dateFrom, setDateFrom] = useState(initialQuery.from);
  const [dateTo, setDateTo] = useState(initialQuery.to);
  // Open roles and the approximate USD fee per conference, one RPC for the
  // whole page (explore_conference_facets, anon-callable).
  const [facets, setFacets] = useState<FacetMap>(() => new Map());
  // True when the facets read failed: the two groups then say so instead of
  // silently matching nothing (owner, 25 Sep 2026).
  const [facetsFailed, setFacetsFailed] = useState(false);

  function toggleRole(role: RoleKey) {
    setRoleFilter(prev => {
      const next = new Set(prev);
      if (next.has(role)) next.delete(role); else next.add(role);
      return next;
    });
  }

  // Regions (?continent=a&continent=b) and countries (ISO identities, ?country=Name&country=Name),
  // several of each: a conference in ANY of them matches (Christian, 27 Dec 2026). Both AND with every other filter.
  // Only a ?continent= or ?country= URL param (or the visitor) sets them;
  // nothing is applied from the visitor's location (owner, 18 Nov 2026).
  const [continents, setContinents] = useState<string[]>(() => [...new Set(searchParams.getAll('continent').filter(c => CONTINENT_LABELS[c]))]);
  const [countryIds, setCountryIds] = useState<string[]>(() => {
    const out: string[] = [];
    for (const v of searchParams.getAll('country')) {
      const id = v.trim() ? countryIdentity(v.trim()) : '';
      if (id && !out.includes(id)) out.push(id);
    }
    return out;
  });
  function toggleContinent(k: string) {
    setContinents(prev => (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k]));
    setCityFilter('');
  }
  function addCountry(id: string) {
    // At most MAX_PLACE_COUNTRIES countries (27 Sep 2026).
    setCountryIds(prev => (prev.includes(id) || prev.length >= MAX_PLACE_COUNTRIES ? prev : [...prev, id]));
  }
  function removeCountry(id: string) {
    setCountryIds(prev => prev.filter(x => x !== id));
  }

  // Recommended by default; Soonest and Latest are in the Sort menu.
  const [dateSort, setDateSort] = useState<ExploreSort>(initialQuery.sort);

  // Grid (the compact cards) by default (owner, 27 Sep 2026: "by default in
  // explore have card view first"). Only a visitor who chose the list keeps
  // it, restored from localStorage after mount (SSR-safe).
  const [view, setView] = useState<ExploreView>('grid');
  useEffect(() => {
    try {
      if (window.localStorage.getItem(VIEW_STORAGE_KEY) === 'list') void Promise.resolve().then(() => setView('list'));
    } catch { /* private mode etc., keep default */ }
  }, []);
  function changeView(v: ExploreView) {
    setView(v);
    try { window.localStorage.setItem(VIEW_STORAGE_KEY, v); } catch { /* ignore */ }
  }

  useEffect(() => {
    async function fetchConferences() {
      setLoading(true);
      // Beside the list, not after it: the roles do not depend on it.
      void fetchJobBoard({}, 60).then(b => { setJobs('items' in b ? { total: b.total, items: b.items } : { total: 0, items: [] }); });
      // Finished ones are never shown here, so they are not read (a day's slack for time zones).
      const since = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
      const { data } = await readAllRows<Conference & { is_demo?: boolean | null }>((from, to) => supabase
        .from('conferences')
        .select('id, slug, full_name, acronym, country, city, start_date, end_date, dates_tbd, expected_delegates, fee_amount, fee_currency, format, student_level, logo_url, banner_url, is_public, is_verified, organizer_id, is_demo, listed_by, listing_meta')
        .eq('is_public', true)
        .or(`end_date.gte.${since},end_date.is.null`)
        .order('start_date', { ascending: true })
        .order('id')
        .range(from, to));
      // Test and demo conferences are never listed (src/lib/publicConferences.ts).
      const confs = data.filter(isListedConference);

      // Single source of truth for the price shown on cards:
      // displayDelegatePrice (src/lib/publicFees.ts). TBD until delegate
      // applications are launched, then the current stage's delegate price.
      //
      // Read beside it, one call for every listed id: which roles are open right
      // now and the approximate USD fee, for the filters and the Recommended
      // order. The anon client, so a signed-out visitor gets the same answer. The
      // cards wait for it (at most 2.5 s), so they never change places after they
      // appear. A failed read leaves the map empty: those filters then match
      // nothing rather than something invented.
      const facetsRead = confs.length === 0 ? Promise.resolve() : (async () => {
        // 500 ids at a time: an answer stops at 1,000 rows too.
        const parts = await Promise.all(Array.from({ length: Math.ceil(confs.length / 500) }, (_, i) =>
          supabase.rpc('explore_conference_facets', { p_ids: confs.slice(i * 500, i * 500 + 500).map(c => c.id) })));
        const facetError = parts.find(r => r.error)?.error;
        const parsed = parseFacets(parts.flatMap(r => (Array.isArray(r.data) ? r.data : [])));
        setFacets(parsed);
        // An error, or no rows for a non-empty directory, both mean the read
        // did not work (the RPC answers one row per id it was given).
        setFacetsFailed(!!facetError || parsed.size === 0);
      })();
      const [prices] = await Promise.all([
        fetchDelegatePrices(supabase, confs),
        Promise.race([facetsRead, new Promise<void>(done => { window.setTimeout(done, 2500); })]),
      ]);
      setConferences(confs.map(c => withDelegatePrice(c, prices)));
      setLoading(false);

      // Credit sponsored and the Explore Spotlight row, in the background.
      void fetchCreditSponsoredIds().then(setSponsoredIds);
      void fetchHiringConferences().then(setHiringIds);
      void fetchFeatured(supabase, 'explore', '').then(rows => {
        // A Gavelling listing (src/lib/listings.ts) is never a spotlight, whatever a row says.
        const listingIds = new Set(confs.filter(isGavellingListing).map(c => c.id));
        const booked = rows.filter(r => r.is_spotlight && !listingIds.has(r.conference_id));
        setExploreSpots(booked);
        // Its pop-up belongs to All Conferences (Christian, 23 Dec 2026).
        if (home) return;
        // The Conference Spotlight pop-up, once per site visit, only when a
        // booking is live today.
        if (booked.length > 0) {
          if (previewingRef.current) pendingSpotDialogRef.current = booked;
          else if (claimSpotlightDialog()) setSpotlightDialog(booked);
        }
      });
    }
    fetchConferences();
  }, [home]);

  // The address bar follows the filters (replaceState, so Back is not
  // flooded). Region keys keep their existing spelling so an old
  // ?continent= link and ?country= still work in both directions.
  useEffect(() => {
    // The state holds ISO identities; the URL carries country NAMES, which is
    // what the initial `countryIdentity(...)` read expects (an ISO code alone
    // would fold to lower case and never match).
    const country = countryIds.map(id => getCountryByCode(id)?.name ?? id);
    const next = writeExploreQuery({
      search: searchQuery, format: formatFilter, level: levelFilter,
      roles: [...roleFilter], price: priceFilter, when: dateFilter, from: dateFrom, to: dateTo,
      sort: dateSort, continent: continents, country, sponsored: sponsoredFilter,
      max: maxPrice, currency, city: cityFilter, size: sizeFilter, experience, crisis: crisisFilter,
      checkmark: checkmarkFilter, committees: committeeFilter,
    });
    if (home) {
      // The opening page keeps no filters: choosing one carries on to All Conferences. It waits for an
      // open panel (several places, months or roles can be chosen first). A typed search goes with Search or Enter.
      if (!next || next === writeExploreQuery({ ...EMPTY_QUERY, search: searchQuery }) || filtersOpen || pillOpen) return;
      const t = window.setTimeout(() => router.push(`${ALL_PATH}${next}`), 500);
      return () => window.clearTimeout(t);
    }
    const current = window.location.search;
    if (next === current) return;
    window.history.replaceState(window.history.state, '', window.location.pathname + next + window.location.hash);
  }, [searchQuery, formatFilter, levelFilter, roleFilter, priceFilter, dateFilter, dateFrom, dateTo, dateSort, continents, countryIds, sponsoredFilter, maxPrice, currency, cityFilter, sizeFilter, experience, crisisFilter, checkmarkFilter, committeeFilter, home, filtersOpen, pillOpen, router]);

  // Near you (27 Sep 2026, owner: "the country that the IP is geographically"):
  // where the visitor IS, never where they are from (Peter, in Indonesia, was
  // shown Slovakia, his nationality). The country comes from /api/geo
  // (Vercel's IP-country header, read on our own server, no third party),
  // asked ONCE per page load. Only when that says nothing (localhost, a
  // missing header) does it fall back to the browser locale's region; with
  // neither there is no near-you. The profile nationality is never used.
  const [userCountry, setUserCountry] = useState<string | null>(null);
  // undefined = still asking; null = /api/geo gave no country.
  const [geoCountry, setGeoCountry] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/geo', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((j: { countryCode?: string | null; country?: string | null } | null) => {
        if (!cancelled) setGeoCountry(countryNameFromCode(j?.countryCode ?? j?.country ?? null));
      })
      .catch(() => { if (!cancelled) setGeoCountry(null); });
    return () => { cancelled = true; };
  }, []);
  // Explore opens on everything (owner, 18 Nov 2026): the visitor's place is
  // never applied as a filter by itself. On localhost the browser language
  // (en-US) used to open it filtered to the United States, and a US visitor got
  // the same in production. Near you stays a chip the visitor turns on.

  // Conference ids the signed-in viewer already applied to, cards show
  // APPLIED instead of the APPLY pill. Conference ids the viewer is already
  // PART of (organizer, chair, or delegate with an accepted/assigned/checked-in
  // application) show VIEW instead. RLS returns only the viewer's own rows.
  // Two batched queries, never per-row lookups. Anonymous viewer → empty sets.
  const { user, session, loading: authLoading } = useAuth();
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (authLoading) return;
    if (!user || !session) { void Promise.resolve().then(() => { setAppliedIds(new Set()); setMemberIds(new Set()); }); return; }
    let cancelled = false;
    (async () => {
      const authed = getAuthedClient(session.access_token);
      const [appsRes, orgRes] = await Promise.all([
        authed.from('applications').select('conference_id, status').eq('user_id', user.id),
        authed.from('conference_organizers').select('conference_id').eq('user_id', user.id),
      ]);
      if (cancelled) return;
      const apps = (appsRes.data as { conference_id: string; status: string }[]) ?? [];
      setAppliedIds(new Set(apps.map(a => a.conference_id)));
      const MEMBER_STATUSES = new Set(['accepted', 'assigned', 'checked-in']);
      const members = new Set<string>();
      for (const a of apps) if (MEMBER_STATUSES.has(a.status)) members.add(a.conference_id);
      for (const o of ((orgRes.data as { conference_id: string }[]) ?? [])) members.add(o.conference_id);
      setMemberIds(members);
    })();
    return () => { cancelled = true; };
  }, [authLoading, user, session]);

  // Near you: the IP country when /api/geo knows it, else the browser
  // locale's region, else none. Deferred a tick (never set in the effect body).
  useEffect(() => {
    if (geoCountry === undefined) return;
    let cancelled = false;
    void Promise.resolve().then(() => { if (!cancelled) setUserCountry(geoCountry || localeCountry()); });
    return () => { cancelled = true; };
  }, [geoCountry]);

  // Owner check rides on the conference rows themselves (organizer_id).
  const isMember = useCallback(
    (c: Conference) => memberIds.has(c.id) || (!!user && c.organizer_id === user.id),
    [memberIds, user],
  );

  /** The first chosen region leads the Region Spotlight, as the first country does for its own. */
  const continentKey = continents[0] ?? null;
  const nearId = userCountry ? countryIdentity(userCountry) : null;
  const nearActive = !!nearId && countryIds.includes(nearId);
  // Only the near-you country is chosen: the "N conferences in {country}" view.
  const countryMode = !!nearId && countryIds.length === 1 && countryIds[0] === nearId && !continentKey;

  const upcomingCount = useMemo(() => conferences.filter(c => !hasConcluded(c)).length, [conferences]);

  // CONTINENT_COUNTRIES resolved to ISO identities once, not per row per render.
  const continentIdentities = useMemo(() => {
    const out: Record<string, Set<string>> = {};
    for (const [key, names] of Object.entries(CONTINENT_COUNTRIES)) {
      out[key] = new Set(names.map(countryIdentity));
    }
    return out;
  }, []);

  const experienceBits = experience.reduce((n, k) => n | experienceBit(k), 0);
  const committeeSet = useMemo(() => new Set(
    (committeeIndex?.committees ?? []).flatMap((c, i) => (committeeFilter.includes(c.key) ? [i] : [])),
  ), [committeeIndex, committeeFilter]);

  // Everything EXCEPT the country/continent filter. The country list and its
  // counts are built from this, so the rail reflects what picking a country
  // would actually give you under the search and chips already applied, and
  // never offers a country that would land on an empty page.
  const preRegion = useMemo(() => conferences.filter(c => {
    // Finished conferences are dropped from the directory — nobody browsing for
    // one to attend wants last year's. Their pages stay live, linkable and in
    // the sitemap, so a direct link and Google search still reach them; this
    // only trims what the browse listing puts in front of people. Undated
    // ("dates TBD") conferences are never treated as finished.
    if (hasConcluded(c)) return false;
    if (searchQuery) {
      // Accent-FOLDED on both sides — see THE FOLDING RULE in countries.ts.
      // A raw `.includes()` meant a conference in Türkiye never surfaced for
      // "Tu" (the second character is `ü`), and the same for São Paulo,
      // Bogotá or Zürich in the city field.
      const q = fold(searchQuery);
      const countryHit = bestCountryRank(c.country, searchQuery) !== null;
      if (
        !fold(c.full_name).includes(q) &&
        !fold(c.acronym).includes(q) &&
        !fold(c.city).includes(q) &&
        !fold(c.country).includes(q) &&
        // also lets an alias find it: "Turkey" or "UK" surfaces the row even
        // though the country is stored as "Türkiye" / "United Kingdom".
        !countryHit
      ) return false;
    }
    // 'hybrid' answers to both format filters; 'both' to either level filter.
    if (!matchesFormat(c.format, formatFilter)) return false;
    if (!matchesLevel(c.student_level, levelFilter)) return false;
    // Open applications, price and dates, AND across groups like the rest.
    // A Gavelling listing takes no applications on Gavelling and has no price here: it is given
    // no facet, so it never matches a role or price filter (and matches when none is set).
    const facet = isGavellingListing(c) ? undefined : facets.get(c.id);
    if (!matchesRoles(facet, roleFilter)) return false;
    if (!matchesPriceIn(facet, priceFilter, currency, maxPrice)) return false;
    if (!matchesDateBucket(c.start_date, dateFilter)) return false;
    if (!matchesDateRange(c.start_date, dateFrom, dateTo)) return false;
    if (sponsoredFilter && (isGavellingListing(c) || !sponsoredIds.has(c.id))) return false;
    if (checkmarkFilter && !c.is_verified) return false;
    if (sizeFilter.length > 0) { const k = sizeOf(knownDelegates(c)); if (!k || !sizeFilter.includes(k)) return false; }
    // Until the committees have been read these three let everything through.
    if (committeeIndex && (experienceBits || crisisFilter || committeeSet.size > 0)) {
      const e = committeeIndex.conferences[c.id];
      if (!e) return false;
      if (experienceBits && !(e[0] & experienceBits)) return false;
      if (crisisFilter && !e[1]) return false;
      if (committeeSet.size > 0 && !e[2].some(i => committeeSet.has(i))) return false;
    }
    return true;
    // ratesReady: the price limits move with the day's exchange rates once they are read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [conferences, searchQuery, formatFilter, levelFilter, facets, roleFilter, priceFilter, currency, maxPrice, ratesReady, dateFilter, dateFrom, dateTo, sponsoredFilter, sponsoredIds, checkmarkFilter, sizeFilter, committeeIndex, experienceBits, crisisFilter, committeeSet]);

  // Countries actually represented in the results. Keyed by ISO identity so a
  // row saved as "Turkey" and one saved as "Türkiye" are one country, labelled
  // with the canonical name. Sorted by count desc, then alphabetically, so the
  // list stays useful as the directory grows past today's 21 countries.
  const countryFacets = useMemo<CountryFacet[]>(() => {
    const byId = new Map<string, CountryFacet>();
    for (const c of preRegion) {
      if (!c.country) continue;
      const id = countryIdentity(c.country);
      const hit = byId.get(id);
      if (hit) { hit.count += 1; continue; }
      const known = getCountryByName(c.country);
      byId.set(id, { id, name: known?.name ?? c.country, code: known?.code, count: 1 });
    }
    return [...byId.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [preRegion]);


  // Every chosen country resolved to a name and flag, facet or not (a country
  // from a shared link may have nothing under today's other filters).
  const chosenFacets = useMemo<CountryFacet[]>(() => countryIds.map(id => {
    const f = countryFacets.find(c => c.id === id);
    if (f) return f;
    const known = getCountryByCode(id);
    return { id, name: known?.name ?? id, code: known?.code, count: 0 };
  }), [countryIds, countryFacets]);
  // The first chosen country leads the spotlight.
  const firstCountry = chosenFacets[0] ?? null;

  // EVERY country (owner, 27 Sep 2026: "when searching for a country it
  // doesn't appear"), not only those with conferences today, with how many
  // upcoming conferences each has. Non-UN places that conferences use are
  // added from the facets.
  const allCountries = useMemo<CountryFacet[]>(() => {
    const counts = new Map<string, number>();
    for (const c of conferences) {
      if (!c.country || hasConcluded(c)) continue;
      const id = countryIdentity(c.country);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const out = new Map<string, CountryFacet>();
    for (const c of UN_COUNTRIES) {
      if (!/^[A-Z]{2}$/.test(c.code) || c.code === 'EU') continue;
      const id = countryIdentity(c.name);
      if (!out.has(id)) out.set(id, { id, name: c.name, code: c.code, count: counts.get(id) ?? 0 });
    }
    for (const f of countryFacets) if (!out.has(f.id)) out.set(f.id, { ...f, count: counts.get(f.id) ?? f.count });
    return [...out.values()];
  }, [conferences, countryFacets]);
  const countryIdSet = useMemo(() => new Set(countryIds), [countryIds]);

  // What the pill's Where suggests while typing: countries (any, ranked by
  // name, localised name and alias) and conferences by name, acronym or city.
  const countrySuggestions = useMemo<SuggestCountry[]>(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return allCountries
      .filter(c => !countryIdSet.has(c.id))
      .map(c => ({ c, rank: bestCountryRank(c.name, q) }))
      .filter((x): x is { c: CountryFacet; rank: number } => x.rank !== null)
      .sort((a, b) => a.rank - b.rank || b.c.count - a.c.count || a.c.name.localeCompare(b.c.name))
      .slice(0, 5)
      .map(x => x.c);
  }, [allCountries, countryIdSet, searchQuery]);
  const conferenceSuggestions = useMemo<SuggestConference[]>(() => {
    const q = fold(searchQuery);
    if (q.length < 2) return [];
    const out: SuggestConference[] = [];
    for (const c of conferences) {
      if (hasConcluded(c)) continue;
      if (!fold(c.full_name).includes(q) && !fold(c.acronym).includes(q) && !fold(c.city).includes(q)) continue;
      const label = conferenceAcronymLabel(c) || c.full_name;
      const place = [c.city?.trim(), c.country?.trim()].filter(Boolean).join(', ');
      const sub = [label !== c.full_name ? c.full_name : '', place].filter(Boolean).join(' · ');
      out.push({ id: c.id, slug: c.slug, label, sub, logo_url: conferenceImageSrc(c, 'logo', c.logo_url) });
      if (out.length >= 4) break;
    }
    return out;
  }, [conferences, searchQuery]);
  function pickCountry(id: string) {
    addCountry(id);
    setSearchQuery('');
  }

  const filtered = useMemo(() => preRegion.filter(c => {
    // Compared by ISO identity, not by string: a row saved under an older
    // spelling ("Turkey", "Czechia", "Holland") must still count as local.
    // CONTINENT_COUNTRIES is hand-written and uses several non-canonical names ("Ivory Coast",
    // "Cape Verde"), so both sides go through countryIdentity.
    if (countryIdSet.size > 0 || continents.length > 0) {
      const id = countryIdentity(c.country);
      if (!countryIdSet.has(id) && !continents.some(k => continentIdentities[k]?.has(id))) return false;
    }
    if (cityFilter && fold(c.city?.trim() ?? '') !== fold(cityFilter)) return false;
    return true;
  }), [preRegion, countryIdSet, cityFilter, continents, continentIdentities]);

  // The spotlight row in force: the country's Country Spotlight under a
  // country filter, the continent's Region Spotlight under a continent, else
  // the Explore Spotlight row. Booked rows only; read when the filter changes.
  const spotTarget = firstCountry ? `country:${firstCountry.name}` : continentKey ? `region:${continentKey}` : '';
  useEffect(() => {
    if (!spotTarget) return;
    let cancelled = false;
    const colon = spotTarget.indexOf(':');
    const placement = spotTarget.slice(0, colon) as 'region' | 'country';
    const target = spotTarget.slice(colon + 1);
    void fetchFeatured(supabase, placement, target).then(rows => {
      if (!cancelled) setRegionSpots({ key: spotTarget, rows: rows.filter(r => r.is_spotlight) });
    });
    // The pop-up of that place's Spotlights, once per target per session.
    void fetchSpotlightPopups(placement, target).then(rows => {
      if (cancelled || rows.length === 0) return;
      const next = { placement, target, rows };
      if (previewingRef.current) { previewPlacePendingRef.current = next; return; }
      if (spotlightDialogOpenRef.current) { placePendingRef.current = next; return; }
      if (claimPlacePopup(placement, target)) setPlacePopup(next);
    });
    return () => { cancelled = true; placePendingRef.current = null; };
  }, [spotTarget]);
  const spotlightRows = useMemo(() => (spotTarget && regionSpots.key === spotTarget ? regionSpots.rows : []), [spotTarget, regionSpots]);
  // A preview flag this viewer may not use: the pop-ups held while it was
  // checked open exactly as they would have (same once-per-visit claims).
  useEffect(() => {
    if (spotPreview.status !== 'denied') return;
    const dialog = pendingSpotDialogRef.current;
    pendingSpotDialogRef.current = null;
    const place = previewPlacePendingRef.current;
    previewPlacePendingRef.current = null;
    if (dialog && claimSpotlightDialog()) {
      setSpotlightDialog(dialog);
      if (place) placePendingRef.current = place;
    } else if (place && claimPlacePopup(place.placement, place.target)) {
      setPlacePopup(place);
    }
  }, [spotPreview.status]);

  // Applications for any role are open here right now (never a Gavelling listing).
  const isOpen = useCallback(
    (c: Conference) => !isGavellingListing(c) && (facets.get(c.id)?.open_roles.length ?? 0) > 0,
    [facets],
  );

  const sorted = useMemo(() => {
    // Dated conferences only: those whose dates are to be decided have their
    // own section at the very bottom (`undated`), never a month group, the
    // date order or a spotlight slot. A null start_date must never reach
    // .localeCompare — see compareStartDate.
    const copy = filtered.filter(c => !hasNoDates(c));
    if (dateSort !== 'best') {
      copy.sort((a, b) => compareStartDate(a.start_date, b.start_date, dateSort));
      return copy;
    }
    const now = new Date().getTime();
    const score = new Map(copy.map(c => [c.id, recommendedScore(c, isOpen(c), now)]));
    copy.sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0) || compareStartDate(a.start_date, b.start_date, 'asc'));
    return copy;
  }, [filtered, dateSort, isOpen]);
  // "Dates to Be Decided" (owner, 12 Oct 2026): public conferences with no
  // dates yet, after every dated one, by name. Every filter applies to them
  // (place, format, level, roles, price, sponsored); When drops them, because
  // matchesDateBucket / matchesDateRange never match a missing start date.
  const undated = useMemo(
    () => filtered.filter(hasNoDates).sort((a, b) =>
      (a.acronym || a.full_name || '').localeCompare(b.acronym || b.full_name || '', undefined, { sensitivity: 'base' })),
    [filtered],
  );

  // The spotlight conferences (27 Sep 2026): first the Country / Region
  // Spotlight of the place in force, then the Explore Spotlight bookings.
  // Spotlights get NO special treatment from the filters (owner): each is
  // looked up in `filtered`, every filter the place included, so a spotlight
  // a filter excludes is not shown at all. Those that pass go first in the
  // grid and stay in their date place in the list. (The Explore row is never
  // REPLACED by the Country row: both are read and merged here.)
  const spotItems = useMemo<SpotlightItem[]>(() => {
    if (home) return []; // the opening page is in the Recommended order: its paid places are the banner
    // A spotlight needs dates (the database refuses to book one without), so
    // an undated conference is never looked up here.
    const inFilter = new Map(filtered.filter(c => !hasNoDates(c)).map(c => [c.id, c]));
    const out: SpotlightItem[] = [];
    const seen = new Set<string>();
    const push = (r: FeaturedRow, conf: Conference | undefined) => {
      // Never a Gavelling listing: it cannot be booked, and no path may draw it as a spotlight.
      if (!conf || seen.has(conf.id) || isGavellingListing(conf)) return;
      seen.add(conf.id);
      out.push({ conf, spot: r });
    };
    // The previewed conference sits first with the Spotlight tag (its own row,
    // no booking), even when it is not public yet.
    if (spotPreview.preview) {
      const p = spotPreview.preview.conference;
      const listed = conferences.find(c => c.id === p.id);
      const conf: Conference = listed ?? {
        id: p.id, slug: p.slug, full_name: p.full_name ?? '', acronym: p.acronym ?? '', country: p.country ?? '', city: p.city ?? '',
        start_date: p.start_date ?? '', end_date: p.end_date ?? '', expected_delegates: 0, fee_amount: 0, fee_currency: '',
        format: p.format ?? '', student_level: '', logo_url: p.logo_url, banner_url: p.banner_url, is_public: false, organizer_id: null,
      };
      push(previewFeaturedRow(spotPreview.preview), conf);
    }
    for (const r of spotlightRows) if (spotTarget) push(r, inFilter.get(r.conference_id));
    for (const r of exploreSpots) push(r, inFilter.get(r.conference_id));
    // Then the Spotlights booked for the homepage or a region: they lead here too (Peter, 23 Dec 2026).
    for (const r of running) push(r, inFilter.get(r.conference_id));
    return out;
  }, [filtered, spotlightRows, spotTarget, exploreSpots, running, spotPreview.preview, conferences, home]);

  // One 'view' per session per spotlight booking that is on screen.
  useEffect(() => {
    if (previewing) return;
    for (const s of spotItems) recordSpotlightView(s.spot.booking_id);
    if (home) for (const r of running) recordSpotlightView(r.booking_id);
  }, [spotItems, previewing, home, running]);
  const feed = useMemo(() => {
    if (spotItems.length === 0) return sorted;
    const ids = new Set(spotItems.map(s => s.conf.id));
    return sorted.filter(c => !ids.has(c.id));
  }, [sorted, spotItems]);

  // Every result is shown (owner, 27 Sep 2026: "displays too little
  // conferences"); the near-you view used to stop at four.
  const displayed = feed;
  // The list view: every result in the chosen date order, spotlights included
  // in their own date place (the grid alone puts them first).
  const listItems = useMemo(() => {
    const ids = new Set(sorted.map(c => c.id));
    const extra = spotItems.map(s => s.conf).filter(c => !ids.has(c.id));
    if (extra.length === 0 && dateSort !== 'best') return sorted;
    // The list goes by month, so Recommended reads as soonest first there.
    const all = [...sorted, ...extra];
    all.sort((a, b) => compareStartDate(a.start_date, b.start_date, dateSort === 'desc' ? 'desc' : 'asc'));
    return all;
  }, [sorted, spotItems, dateSort]);
  const listMonths = useMemo(() => groupByMonth(listItems), [listItems]);
  const spotById = useMemo(() => new Map(spotItems.map(s => [s.conf.id, s.spot])), [spotItems]);
  const spotInPlace = useMemo(() => ({
    spotFor: (c: { id: string }) => spotById.get(c.id),
    onOpen: (spot: FeaturedRow) => { if (!previewing) recordSpotlightClick(spot.booking_id); },
  }), [spotById, previewing]);

  // When a country filter has narrowed the page down, the end of the list is
  // the honest moment to say: there are much bigger rooms elsewhere. Upcoming
  // only, 500+ expected delegates, and never something already in the list
  // above. Soonest first, capped, and the block simply does not exist when
  // nothing qualifies.
  const countryFilterActive = countryIds.length > 0;
  const bigElsewhere = useMemo(() => {
    if (!countryFilterActive) return [];
    const shown = new Set(sorted.map(c => c.id));
    const big = conferences
      .filter(c => !shown.has(c.id) && !hasConcluded(c) && !hasNoDates(c) && (c.expected_delegates ?? 0) >= BIG_CONFERENCE_DELEGATES)
      .sort((a, b) => compareStartDate(a.start_date, b.start_date, 'asc'));
    // Organiser-run conferences only, while there are enough of them; Gavelling
    // listings only fill places nobody else can (owner, 22 Nov 2026).
    // WorldMUN goes first whenever its applications are open on Gavelling;
    // otherwise it takes its place in date order like any organiser-run one.
    const worldmunOpen = (facets.get(WORLDMUN_ID)?.open_roles?.length ?? 0) > 0;
    const worldmun = worldmunOpen ? big.filter(c => c.id === WORLDMUN_ID) : [];
    const rest = worldmunOpen ? big.filter(c => c.id !== WORLDMUN_ID) : big;
    const own = rest.filter(c => !isGavellingListing(c));
    const listed = rest.filter(c => isGavellingListing(c));
    return [...worldmun, ...own, ...listed].slice(0, BIG_CONFERENCE_LIMIT);
  }, [conferences, sorted, countryFilterActive, facets]);
  // Only when the filter is genuinely narrowing: never under the full directory.
  const showBigElsewhere =
    !loading && countryFilterActive && bigElsewhere.length > 0 && sorted.length + undated.length < upcomingCount;

  function clearFilters() {
    setFormatFilter('');
    setLevelFilter('');
    setRoleFilter(new Set());
    setPriceFilter('');
    setDateFilter('');
    setDateFrom('');
    setDateTo('');
    setSponsoredFilter(false);
    setContinents([]);
    setCountryIds([]);
    setSearchQuery('');
    setMaxPrice(null);
    setCityFilter('');
    setSizeFilter([]);
    setExperience([]);
    setCrisisFilter(false);
    setCheckmarkFilter(false);
    setCommitteeFilter([]);
  }

  const hasActiveFilters =
    !!formatFilter || !!levelFilter || !!searchQuery || !!continentKey || (countryIds.length > 0 && !countryMode)
    || roleFilter.size > 0 || !!priceFilter || !!dateFilter || !!dateFrom || !!dateTo || sponsoredFilter
    || !!cityFilter || sizeFilter.length > 0 || experience.length > 0 || crisisFilter || checkmarkFilter || committeeFilter.length > 0;

  const userCode = userCountry ? getCountryByName(userCountry)?.code : undefined;

  const resultsRef = useRef<HTMLElement>(null);
  function scrollToResults() {
    if (home) { router.push(`${ALL_PATH}${writeExploreQuery({ ...EMPTY_QUERY, search: searchQuery })}`); return; }
    const el = resultsRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 88;
    if (Math.abs(window.scrollY - top) > 24) window.scrollTo({ top, behavior: 'smooth' });
  }

  const toggleNear = () => { if (nearId) { if (nearActive) removeCountry(nearId); else addCountry(nearId); } };

  const cardFor = (conf: Conference, spot?: FeaturedRow, eager = false) => {
    const card = (
      <ExploreCard
        key={conf.id}
        conf={conf}
        open={isOpen(conf)}
        spotlight={!!spot || conf.id === previewId}
        sponsored={sponsoredIds.has(conf.id)}
        hiring={hiringIds.has(conf.id)}
        applied={appliedIds.has(conf.id)}
        member={isMember(conf)}
        eager={eager}
        // A real link navigates; this only records the spotlight click. A previewed card does nothing.
        onOpen={() => {
          if (conf.id === previewId) return false;
          if (spot && !previewing) recordSpotlightClick(spot.booking_id);
        }}
      />
    );
    return conf.id === previewId ? <PreviewHint key={conf.id} text={PREVIEW_CLICK_HINT} style={{ display: 'block' }}>{card}</PreviewHint> : card;
  };


  // ── Derived for the new chrome ────────────────────────────────────────────
  const todayIso = toDateOnly(new Date());
  const weekEndIso = (() => { const d = new Date(); d.setDate(d.getDate() + 6); return toDateOnly(d); })();
  const thisWeek = !dateFilter && dateFrom === todayIso && dateTo === weekEndIso;
  const customRange = (!!dateFrom || !!dateTo) && !thisWeek;
  const pickBucket = (v: DateFilter) => { setDateFilter(v); setDateFrom(''); setDateTo(''); };
  const dateTabs: DateTab[] = [
    { key: 'any', label: 'All dates', active: !dateFilter && !dateFrom && !dateTo, onClick: () => pickBucket('') },
    { key: 'week', label: 'This week', active: thisWeek, onClick: () => { if (thisWeek) pickBucket(''); else { setDateFilter(''); setDateFrom(todayIso); setDateTo(weekEndIso); } } },
    { key: 'month', label: 'This month', active: dateFilter === 'month' && !dateFrom && !dateTo, onClick: () => pickBucket(dateFilter === 'month' ? '' : 'month') },
    { key: 'quarter', label: 'Next 3 months', active: dateFilter === 'quarter' && !dateFrom && !dateTo, onClick: () => pickBucket(dateFilter === 'quarter' ? '' : 'quarter') },
    { key: 'later', label: 'Later', active: dateFilter === 'later' && !dateFrom && !dateTo, onClick: () => pickBucket(dateFilter === 'later' ? '' : 'later') },
  ];
  const pickRange = (from: string, to: string) => { setDateFilter(''); setDateFrom(from); setDateTo(to); };
  const shortDate = (iso: string) => parseDateOnly(iso)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) ?? '';
  const months = rangeToMonths(dateFrom, dateTo);
  const rangeSummary = customRange ? months ? monthsLabel(months) : `${dateFrom ? shortDate(dateFrom) : 'Any'} to ${dateTo ? shortDate(dateTo) : 'Any'}` : null;

  // The banner (/explore only): the running Spotlights the server found, never a filler (Peter, 28 Dec 2026).
  const heroItems = useMemo(() => {
    if (!home) return [];
    // "Preview Spotlight": the banner with only this conference first in it.
    const p = spotPreview.preview?.conference;
    if (p) {
      const conf: Conference = conferences.find(c => c.id === p.id) ?? { ...p, format: p.format ?? '', student_level: '', is_public: true, organizer_id: null } as Conference;
      return [conf, ...hero.filter(h => h.id !== p.id)].slice(0, HERO_PLACES);
    }
    return hero.filter(h => !hasConcluded(h));
  }, [home, conferences, hero, spotPreview.preview]);
  const heroIsOpen = (c: Conference) => (loading ? hero.find(h => h.id === c.id)?.open ?? false : isOpen(c));
  const heroOpen = (c: Conference) => {
    const spot = running.find(r => r.conference_id === c.id);
    if (spot && !previewing) recordSpotlightClick(spot.booking_id);
  };

  // What All Filters offers and counts: every upcoming conference, whatever is chosen.
  const upcoming = useMemo(() => conferences.filter(c => !hasConcluded(c)), [conferences]);
  const filterCounts = useMemo(() => {
    const size: Record<SizeKey, number> = { small: 0, medium: 0, large: 0 };
    let checkmark = 0, sponsored = 0;
    for (const c of upcoming) {
      const k = sizeOf(knownDelegates(c));
      if (k) size[k] += 1;
      if (c.is_verified) checkmark += 1;
      if (sponsoredIds.has(c.id)) sponsored += 1;
    }
    return { size, checkmark, sponsored };
  }, [upcoming, sponsoredIds]);
  const placeCountries = useMemo(
    () => allCountries.filter(c => c.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    [allCountries],
  );
  const cityOptions = useMemo(() => {
    const by = new Map<string, { name: string; count: number }>();
    for (const c of upcoming) {
      const city = c.city?.trim();
      const id = countryIdentity(c.country);
      if (!city || ((countryIdSet.size > 0 || continents.length > 0) && !countryIdSet.has(id) && !continents.some(k => continentIdentities[k]?.has(id)))) continue;
      const hit = by.get(fold(city));
      if (hit) hit.count += 1; else by.set(fold(city), { name: city, count: 1 });
    }
    return [...by.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [upcoming, countryIdSet, continents, continentIdentities]);

  const filterValues: FilterValues = {
    continents, countries: countryIds, city: cityFilter, roles: roleFilter, price: priceFilter, max: maxPrice,
    currency, experience, crisis: crisisFilter, checkmark: checkmarkFilter, sponsored: sponsoredFilter,
    level: levelFilter, format: formatFilter, size: sizeFilter, committees: committeeFilter,
  };
  const setFilters = (p: Partial<FilterValues>) => {
    if (p.continents !== undefined) setContinents(p.continents);
    if (p.countries !== undefined) setCountryIds(p.countries);
    if (p.city !== undefined) setCityFilter(p.city);
    if (p.roles !== undefined) setRoleFilter(new Set(p.roles));
    if (p.price !== undefined) setPriceFilter(p.price);
    if (p.max !== undefined) setMaxPrice(p.max);
    if (p.currency !== undefined) setCurrency(p.currency);
    if (p.experience !== undefined) setExperience(p.experience);
    if (p.crisis !== undefined) setCrisisFilter(p.crisis);
    if (p.checkmark !== undefined) setCheckmarkFilter(p.checkmark);
    if (p.sponsored !== undefined) setSponsoredFilter(p.sponsored);
    if (p.level !== undefined) setLevelFilter(p.level);
    if (p.format !== undefined) setFormatFilter(p.format);
    if (p.size !== undefined) setSizeFilter(p.size);
    if (p.committees !== undefined) setCommitteeFilter(p.committees);
  };

  // Everything chosen, as removable chips under the pill. Nothing chosen = no row at all.
  const chips: { key: string; label: string; icon?: React.ReactNode; off: () => void }[] = [];
  for (const k of continents) chips.push({ key: `g-${k}`, label: CONTINENT_LABELS[k], icon: <Globe size={15} strokeWidth={2.2} aria-hidden />, off: () => toggleContinent(k) });
  for (const c of chosenFacets) chips.push({ key: `c-${c.id}`, label: c.name, icon: c.code ? <CircleFlag code={c.code} size={20} decorative /> : <MapPin size={15} strokeWidth={2.2} aria-hidden />, off: () => { removeCountry(c.id); setCityFilter(''); } });
  if (cityFilter) chips.push({ key: 'city', label: cityFilter, icon: <MapPin size={15} strokeWidth={2.2} aria-hidden />, off: () => setCityFilter('') });
  const when = dateTabs.find(t => t.active && t.key !== 'any')?.label ?? rangeSummary;
  if (when) chips.push({ key: 'when', label: when, off: () => pickBucket('') });
  for (const x of ROLE_OPTIONS) if (roleFilter.has(x.key)) chips.push({ key: `r-${x.key}`, label: `Open for ${x.label.toLowerCase()}`, off: () => toggleRole(x.key) });
  if (priceFilter) {
    const sym = currencySymbol(currency);
    const amount = priceFilter === 'max' ? maxPrice ?? 0 : priceFilter === 'free' ? 0 : priceSteps(currency)[priceFilter];
    chips.push({ key: 'price', label: priceFilter === 'free' ? 'Free' : `${priceFilter === 'max' ? 'Up to' : 'Under'} ${sym}${amount.toLocaleString('en-GB')}`, off: () => { setPriceFilter(''); setMaxPrice(null); } });
  }
  for (const x of EXPERIENCE_OPTIONS) if (experience.includes(x.key)) chips.push({ key: `e-${x.key}`, label: x.label, off: () => setExperience(v => v.filter(k => k !== x.key)) });
  if (crisisFilter) chips.push({ key: 'crisis', label: 'Has a crisis', off: () => setCrisisFilter(false) });
  if (checkmarkFilter) chips.push({ key: 'checkmark', label: 'Gavelling verified', off: () => setCheckmarkFilter(false) });
  if (sponsoredFilter) chips.push({ key: 'sponsored', label: 'Pays your credit', off: () => setSponsoredFilter(false) });
  if (levelFilter) chips.push({ key: 'level', label: levelFilter === 'school' ? 'High school' : 'University', off: () => setLevelFilter('') });
  if (formatFilter) chips.push({ key: 'format', label: formatFilter === 'online' ? 'Online' : 'In person', off: () => setFormatFilter('') });
  for (const x of SIZE_OPTIONS) if (sizeFilter.includes(x.key)) chips.push({ key: `s-${x.key}`, label: `${x.label} delegates`, off: () => setSizeFilter(v => v.filter(k => k !== x.key)) });
  for (const k of committeeFilter) chips.push({ key: `k-${k}`, label: committeeIndex?.committees.find(c => c.key === k)?.label ?? k.toUpperCase(), off: () => setCommitteeFilter(v => v.filter(y => y !== k)) });

  const facetsLoaded = facets.size > 0;

  const sectionGap = 'clamp(28px, 3vw, 44px)';

  // The opening page is twelve conferences beside the roles; All Conferences and phones use the whole
  // width and load more as they scroll.
  const wide = !home || narrow;
  const grid = view === 'grid';
  const total = filtered.length;
  const [limit, setLimit] = useState(PAGE);
  const moreRef = useRef<HTMLDivElement>(null);
  const ordered = useMemo(
    // The opening page shows only conferences taking applications; a typed search looks at all of them.
    () => home && !searchQuery && displayed.some(isOpen) ? displayed.filter(isOpen).map(conf => ({ conf, spot: undefined as FeaturedRow | undefined })) : [...spotItems.map(s => ({ conf: s.conf, spot: s.spot as FeaturedRow | undefined })), ...displayed.map(conf => ({ conf, spot: undefined as FeaturedRow | undefined }))],
    [spotItems, displayed, home, searchQuery, isOpen],
  );
  const cards = wide ? ordered.slice(0, limit) : ordered.slice(0, OPENING);
  // The opening page's list holds the same conferences as its cards, by month.
  const homeMonths = useMemo(() => {
    if (!home || grid) return [];
    const all = (wide ? ordered : ordered.slice(0, OPENING)).map(x => x.conf);
    return groupByMonth(all.sort((a, b) => compareStartDate(a.start_date, b.start_date, 'asc')).slice(0, limit));
  }, [home, grid, wide, ordered, limit]);
  const hasMore = wide && (grid || home) && limit < ordered.length;
  useEffect(() => {
    const el = moreRef.current;
    if (!hasMore || !el) return;
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) setLimit(n => n + PAGE); }, { rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, limit]);

  const allHref = `${ALL_PATH}${writeExploreQuery({ ...EMPTY_QUERY, search: searchQuery })}`;

  const jobTotal = jobs?.total ?? 0;
  const conferenceWord = total === 1 ? 'conference' : 'conferences';
  const undatedShown = !loading && !home && !hasMore && undated.length > 0;

  const pill = (max: number) => (
    <SearchPill
      search={searchQuery} onSearch={setSearchQuery}
      continents={continents} continentLabels={CONTINENT_LABELS} onToggleContinent={toggleContinent}
      onRange={pickRange} resultCount={loading ? null : total} onOpenChange={setPillOpen}
      nearCountry={userCountry} nearCode={userCode} nearActive={nearActive} onToggleNear={toggleNear}
      chosenCountryNames={chosenFacets.map(c => c.name)}
      dateFilter={dateFilter} dateFrom={dateFrom} dateTo={dateTo}
      onDate={pickBucket}
      whenLabel={thisWeek ? 'This week' : null}
      whenOptions={dateTabs}
      roles={roleFilter} onToggleRole={toggleRole} onClearRoles={() => setRoleFilter(new Set())}
      onSubmit={scrollToResults}
      onFilters={() => setFiltersOpen(true)}
      filterCount={chips.length}
      maxWidth={max}
      countrySuggestions={countrySuggestions}
      conferenceSuggestions={conferenceSuggestions}
      onPickCountry={pickCountry}
      countryLimitReached={countryIds.length >= MAX_PLACE_COUNTRIES}
    />
  );
  const placeSwitch = (
    <div className="gx-switch" role="group" aria-label="Show">
      <button type="button" aria-pressed={phoneTab === 'conferences'} onClick={() => setPhoneTab('conferences')}>Conferences <em>{total.toLocaleString('en-GB')}</em></button>
      <button type="button" aria-pressed={phoneTab === 'roles'} onClick={() => setPhoneTab('roles')}>Roles <em>{jobTotal || ''}</em></button>
    </div>
  );
  const phoneBar = (
    <div className="gx-wrap gx-phonebar">
      {placeSwitch}
      {phoneTab === 'conferences' && (
        <button type="button" className="gx-filters is-view" aria-label={grid ? 'Show as a list by month' : 'Show as cards'} onClick={() => changeView(grid ? 'list' : 'grid')}>
          {grid ? <Rows3 size={19} strokeWidth={2.3} aria-hidden /> : <LayoutGrid size={19} strokeWidth={2.3} aria-hidden />}
        </button>
      )}
      <button type="button" className="gx-filters" data-explore-filters onClick={() => setFiltersOpen(true)}>
        <SlidersHorizontal size={18} strokeWidth={2.3} aria-hidden /> Filters{chips.length > 0 && <em>{chips.length}</em>}
      </button>
    </div>
  );

  return (
    // The ground, its paper grain, the server-rendered directory and the
    // footer belong to page.tsx (so they are in the raw HTML); this is the
    // interactive top of the page on that ground.
    <div className="flex flex-col relative" style={{ minHeight: '100vh', fontFamily: FONT }}>
      {spotPreview.preview && <SpotlightPreviewBar placement={previewPlacement} preview={spotPreview.preview} onClose={spotPreview.close} />}
      <style>{`${FEED_CSS}${EXPLORE_CARD_CSS}${EXPLORE_HERO_CSS}${OPEN_ROLES_CSS}${PAGE_CSS}`}</style>

      <div className="flex flex-col flex-1">
        <SiteNav hideLanguage overlay={home} />

        {!home ? (
          <header style={{ paddingTop: narrow ? 0 : 6 }}>
            <div className="gx-wrap">
              <IntentLink href="/explore" className="gx-back"><ArrowLeft size={17} strokeWidth={2.4} aria-hidden /> Explore</IntentLink>
              <div className="gx-allhead">
                <h1>All Conferences</h1>
                <div className="gx-acts">
                  <span><CrispButton tone="forest" size={46} href="/conferences/new"><Plus size={18} strokeWidth={2.6} aria-hidden /> List a conference</CrispButton>
                    <InfoHint label="About listing a conference" text="Put your conference on Gavelling for free. Verified conferences show higher here." side="bottom" /></span>
                  <span><CrispButton tone="gold" size={46} href="/store"><Sparkles size={17} strokeWidth={2.2} aria-hidden /> Promote a conference</CrispButton>
                    <InfoHint label="About promoting a conference" text="Spotlights are paid for by the conference. They show first here, with a gold edge, or in the banner at the top of Explore." side="bottom" /></span>
                </div>
              </div>
              <div className="gx-allbar">
                {pill(1060)}
                <span className="gx-sortview">
                  <SortMenu sort={dateSort} onChange={setDateSort} />
                  {!narrow && <ViewToggle view={view} onChange={changeView} />}
                </span>
              </div>
            </div>
            {phoneBar}
          </header>
        ) : (
          <header>
            <h1 className="sr-only">Explore Model UN Conferences</h1>
            <ExploreHero items={heroItems} isOpen={heroIsOpen} onOpen={heroOpen} still={!!spotPreview.preview} />
            <div className="gx-wrap gx-bar">
              {pill(920)}
            </div>
            {phoneBar}
          </header>
        )}

        {chips.length > 0 && (
          <ul aria-label="Chosen filters" className="gx-wrap gv-place-chips">
            {chips.map(c => <li key={c.key}><PlaceChip label={c.label} icon={c.icon} onRemove={c.off} /></li>)}
            <li><CrispButton tone="line" size={40} onClick={clearFilters}>Clear all</CrispButton></li>
          </ul>
        )}

        <main className="gx-wrap flex-1" style={{ paddingBottom: 'clamp(24px, 3vw, 48px)' }}>
          {loading && <span className="sr-only" role="status">Loading conferences</span>}
          {narrow && phoneTab === 'roles' ? (
            <section aria-label="Open roles" style={{ marginTop: 14 }}>
              <OpenRoles jobs={jobs?.items ?? null} />
            </section>
          ) : (
          <div className={wide ? undefined : 'gx-two'}>
            <section ref={resultsRef} aria-label="Conferences" className="gx-results">
              {(home || hasActiveFilters) && (
                <div className="gx-head2">
                  <h2>{loading ? 'Conferences' : `${total.toLocaleString('en-GB')} ${conferenceWord}`}</h2>
                  {home && (
                    <span className="gx-head-acts">
                      <ViewToggle view={view} onChange={changeView} />
                      <CrispButton tone="forest" size={36} href="/conferences/new" style={{ padding: '0 22px' }}><Plus size={16} strokeWidth={2.8} aria-hidden /> List conference</CrispButton>
                      <CrispButton tone="line" size={36} href={allHref}>See all</CrispButton>
                    </span>
                  )}
                </div>
              )}
              {loading ? (
                // The server's own first cards, never an empty screen; only a filtered address waits for the list.
                !grid ? <FeedSkeleton /> : !hasActiveFilters && dateSort === 'best' && first.length > 0 ? (
                  <div className={wide ? 'gx-grid is-wide' : 'gx-grid'} aria-busy="true">
                    {first.map((x, i) => <ExploreCard key={x.conf.id} conf={x.conf} open={x.open} spotlight={x.spotlight} eager={i < 6} />)}
                  </div>
                ) : (
                  <div className={wide ? 'gx-grid is-wide' : 'gx-grid'} aria-busy="true">
                    {Array.from({ length: OPENING }).map((_, i) => <ExploreCardSkeleton key={i} />)}
                  </div>
                )
              ) : ordered.length === 0 && undated.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center" style={{ padding: 'clamp(40px, 7vw, 88px) 0', gap: 16 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: 18, color: INK }}>
                    {countryMode && chips.length === 1 ? `No conferences in ${userCountry} yet` : hasActiveFilters ? 'No conferences match these filters' : 'No conferences listed yet'}
                  </p>
                  <CrispButton tone="forest" size={48} onClick={() => (hasActiveFilters ? clearFilters() : router.push('/conferences/new'))}>
                    {hasActiveFilters ? 'Clear filters' : 'List your conference'}
                  </CrispButton>
                </div>
              ) : grid ? (
                // Booked Spotlights first, then the chosen order.
                <div className={wide ? 'gx-grid is-wide' : 'gx-grid'}>
                  {cards.map((x, i) => cardFor(x.conf, x.spot, i < 6))}
                </div>
              ) : (
                <div className="flex flex-col" style={{ gap: 'clamp(8px, 1vw, 14px)' }}>
                  {/* The list is plain date order: a Spotlight keeps its own date place. */}
                  {(home ? homeMonths : listMonths).map(g => (
                    <section key={g.key} aria-label={g.label}>
                      <MonthHeader label={g.label} count={g.items.length} />
                      <FeedRows
                        items={g.items}
                        facets={facets}
                        facetsLoaded={facetsLoaded}
                        sponsoredIds={sponsoredIds}
                        hiringIds={hiringIds}
                        appliedIds={appliedIds}
                        isMember={isMember}
                        inPlace={spotInPlace}
                      />
                    </section>
                  ))}
                </div>
              )}
              {hasMore && <div ref={moreRef} aria-hidden style={{ height: 1 }} />}
              {home && !hasMore && (
                <CrispButton tone="line" size={50} href={allHref} className="gx-end">
                  See all {loading || searchQuery ? '' : `${total.toLocaleString('en-GB')} `}conferences
                </CrispButton>
              )}

              {/* Dates to Be Decided: public conferences with no dates yet, after every dated one. */}
              {undatedShown && (
                <section aria-label="Dates to Be Decided" style={{ marginTop: ordered.length > 0 ? sectionGap : 0 }}>
                  <div className="gx-head2"><h2>Dates to Be Decided</h2></div>
                  {grid ? (
                    <div className="gx-grid is-wide">{undated.map(conf => cardFor(conf))}</div>
                  ) : (
                    <FeedRows
                      items={undated}
                      facets={facets}
                      facetsLoaded={facetsLoaded}
                      sponsoredIds={sponsoredIds}
                      hiringIds={hiringIds}
                      appliedIds={appliedIds}
                      isMember={isMember}
                    />
                  )}
                </section>
              )}
            </section>

            {!wide && (
              <section aria-label="Open roles" className="gx-side">
                {/* Every role, scrolled inside a panel that stays in view beside the conferences (Peter, 28 Dec 2026). */}
                <div className="gx-side-in">
                <div className="gx-head2">
                  <h2>{jobTotal ? `${jobTotal} open ${jobTotal === 1 ? 'role' : 'roles'}` : 'Open roles'}</h2>
                  <CrispButton tone="line" size={36} href="/explore/jobs">See all</CrispButton>
                </div>
                <OpenRoles jobs={jobs?.items ?? null} />
                </div>
              </section>
            )}
          </div>
          )}

          {/* A country filter ended the list: name the big rooms elsewhere. */}
          {showBigElsewhere && !(narrow && phoneTab === 'roles') && (
            <section aria-labelledby="gv-explore-big" style={{ marginTop: sectionGap }}>
              <div className="gx-head2"><h2 id="gv-explore-big">Bigger Conferences Worth Travelling</h2></div>
              <div className="gx-grid is-wide">
                {bigElsewhere.map(conf => cardFor(conf))}
              </div>
            </section>
          )}
        </main>
      </div>

      {filtersOpen && (
        <AllFilters
          values={filterValues} set={setFilters} onClear={clearFilters} onClose={() => setFiltersOpen(false)}
          resultCount={total} continentLabels={CONTINENT_LABELS} countries={placeCountries} cities={cityOptions}
          counts={filterCounts} committees={committeeIndex} committeesFailed={committeesFailed} facetsFailed={facetsFailed}
          dateTabs={dateTabs} from={thisWeek ? '' : dateFrom} to={thisWeek ? '' : dateTo} onRange={pickRange} countryLimit={MAX_PLACE_COUNTRIES} sort={dateSort} onSort={setDateSort}
        />
      )}

      {spotlightDialog && (
        <ConferenceSpotlightDialog
          rows={spotlightDialog}
          onClose={() => {
            setSpotlightDialog(null);
            const pending = placePendingRef.current;
            placePendingRef.current = null;
            if (pending && claimPlacePopup(pending.placement, pending.target)) setPlacePopup(pending);
          }}
          // The roles open now, from the same facets as "Open for ..."; null until read.
          openRolesFor={(id) => (facets.size > 0 ? facets.get(id)?.open_roles ?? [] : null)}
        />
      )}

      {placePopup && !spotlightDialog && (
        <SpotlightPlacePopup
          rows={placePopup.rows}
          placement={placePopup.placement}
          onClose={() => setPlacePopup(null)}
        />
      )}

      {/* "Preview Spotlight": the pop-up visitors get, with only this conference. */}
      {spotPreview.preview && previewPopupOpen && previewPlacement === 'explore' && (
        <ConferenceSpotlightDialog
          preview
          rows={[previewFeaturedRow(spotPreview.preview)]}
          onClose={() => setPreviewPopupOpen(false)}
        />
      )}
      {spotPreview.preview && previewPopupOpen && (previewPlacement === 'region' || previewPlacement === 'country') && (
        <SpotlightPlacePopup
          preview
          previewHint={PREVIEW_CLICK_HINT}
          placement={previewPlacement === 'country' ? 'country' : 'region'}
          onClose={() => setPreviewPopupOpen(false)}
          rows={[{
            booking_id: null,
            conference_id: spotPreview.preview.conference.id,
            slug: spotPreview.preview.conference.slug,
            acronym: spotPreview.preview.conference.acronym,
            full_name: spotPreview.preview.conference.full_name,
            banner_url: spotPreview.preview.conference.banner_url,
            logo_url: spotPreview.preview.conference.logo_url,
            city: spotPreview.preview.conference.city,
            country: spotPreview.preview.conference.country,
            start_date: spotPreview.preview.conference.start_date,
            end_date: spotPreview.preview.conference.end_date,
            format: spotPreview.preview.conference.format,
            description: spotPreview.preview.description,
            pitch: spotPreview.preview.pitch,
            highlights: spotPreview.preview.highlights,
          }]}
        />
      )}
    </div>
  );
}


/** One chosen filter, with its remove button. */
function PlaceChip({ label, icon, onRemove }: { label: string; icon?: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="gv-place-chip">
      {icon && <span aria-hidden style={{ display: 'inline-flex', color: FOREST }}>{icon}</span>}
      <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} className="gv-place-chip-x focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]">
        <X size={15} strokeWidth={2.6} aria-hidden />
      </button>
    </span>
  );
}
