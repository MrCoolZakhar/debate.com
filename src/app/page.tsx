import type { Metadata } from 'next';
import { pageMetadata, JSONLD_LOGO } from '@/lib/seo';
import StagefrontClient from './conferences/StagefrontClient';
import { fetchFeaturedHomepage, fetchHomepageConferenceTotal, fetchListedConferences, fetchPlatformStats, isUpcoming } from '@/lib/listedConferences';
import { articles, latestMonthlyUpdate } from './blog/posts';
import type { HomeGuide } from './conferences/landing-lab/HomeSections';
import { listGuides } from '@/lib/premiumGuides';
import { guideCover } from '@/lib/premiumGuides/covers';
import { fetchJobHomepage } from '@/lib/jobBoard';
import { loadSpotlights } from '@/lib/runningSpotlights';
import { isGavellingListing, listingMeta } from '@/lib/listings';

// The cards and the trust counts are read here, on the
// server, so they are real in the HTML (they used to render "—" until a
// client fetch landed). Ten minutes is fresh enough for a front page and keeps
// it a cached page rather than a query per visit.
export const revalidate = 600;

// RULE (owner, 23 Sep 2026, after this regressed repeatedly): the site footer
// lists INFORMATION links only. Never a list of conferences, and never a
// per-conference link. Conference pages and country hubs are crawled from
// /conferences/all, which server-renders a real <a> for every public
// conference and every hub and is itself linked from every footer (as one
// "All conferences" link) and the sitemap, so the crawl path in CLAUDE.md §4
// holds without putting a directory under every page. If a crawl gap ever
// appears again, fix it on /conferences/all, not here.
export const metadata: Metadata = pageMetadata({
  // The root page shares the root layout's segment, so the `%s | Gavelling`
  // title template does NOT apply here — the brand must be inline.
  title: 'Find Model UN Conferences | Gavelling',
  description:
    'Find your next Model UN conference on Gavelling: real conferences, real committee rooms, from London to San Salvador. Apply as a delegate, chair, or advisor. Organisers list free.',
  path: '/',
  // NO hreflang. The site has one URL per page; es/fr/ar are a client-side
  // preference, not separate server-rendered pages. The old alternates pointed
  // at `?lang=xx`, which nothing reads and which canonicalise back to `/`, so
  // Search Console filed them as "Alternative page with proper canonical tag".
  // Only add `languages` if real, indexable, self-canonical locale URLs exist.
});

// No extra link row under the page (removed 24 Sep 2026: it read as a second
// footer). Every hub it carried is reached by a plain server-rendered <a> on
// this page already: the site nav (/sessions, /about, /contact), the page's own
// sections (/conferences/explore, /jobs,
// /organisers) and FooterLegal (/conferences/all, /blog, /create, /join).

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Gavelling',
  // People often search the name with one L ("gaveling": 2,112 impressions in
  // 3 months, Search Console, Oct 2026). Tells Google it is the same brand.
  alternateName: ['Gaveling', 'Gavelling MUN', 'gavelling.com'],
  url: 'https://gavelling.com',
  logo: JSONLD_LOGO,
  sameAs: [
    'https://www.instagram.com/wearegavelling/',
    'https://twitter.com/wearegavelling',
    'https://www.linkedin.com/company/gavelling/',
  ],
  contactPoint: {
    '@type': 'ContactPoint',
    email: 'info@gavelling.com',
    contactType: 'customer support',
  },
  description:
    'Gavelling builds modern software for the global Model UN community: a conference discovery and management platform plus live session tools for chairs.',
};

// WebSite schema lives on the site root (one per site). The SearchAction
// mirrors the landing search bar, which hands the query to /conferences/explore
// via its ?search= param.
const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Gavelling',
  alternateName: ['Gaveling', 'Gavelling MUN'],
  url: 'https://gavelling.com',
  potentialAction: {
    '@type': 'SearchAction',
    target: {
      '@type': 'EntryPoint',
      urlTemplate: 'https://gavelling.com/conferences/explore?search={search_term_string}',
    },
    'query-input': 'required name=search_term_string',
  },
};

// "News and guides" on the homepage (owner, 16 Dec 2026): one row of three.
//   1. This month's Gavelling Monthly update, marked New.
//   2. One guide, rotating daily through the evergreen picks below (the page
//      is rebuilt every 10 minutes, so the pick changes each UTC day). Slugs
//      from src/app/blog/posts.ts; a renamed or removed one is skipped.
//   3. The premium sponsorship guide with the 300+ sponsors list.
const HOME_GUIDE_SLUGS = [
  'munillion-daily-mun-game',
  'mun-for-beginners',
  'mun-position-paper-guide',
  'mun-rules-of-procedure',
  'mun-opening-speech',
  'mun-resolution-writing',
  'mun-delegate-tips',
  'how-to-run-mun-committee',
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function homeGuides(): HomeGuide[] {
  const out: HomeGuide[] = [];
  const update = latestMonthlyUpdate();
  if (update) {
    const d = new Date(`${update.date}T00:00:00Z`);
    const month = `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    out.push({
      slug: update.slug, title: update.title, description: update.description, readingMinutes: update.readingMinutes,
      update: { label: `${month} update`, image: `/blog/updates/${update.slug.replace(/-update$/, '')}-og.jpg` },
    });
  }
  const picks = HOME_GUIDE_SLUGS.flatMap(slug => {
    const a = articles.find(p => p.slug === slug);
    return a ? [a] : [];
  });
  if (picks.length) {
    const a = picks[Math.floor(Date.now() / 86_400_000) % picks.length];
    out.push({ slug: a.slug, title: a.title, description: a.description, readingMinutes: a.readingMinutes, photo: a.photo });
  }
  // The sponsorship guide is the landing page's premium guide (owner, 25 Sep 2026).
  const premium = listGuides().find(g => g.slug === 'sponsorship-playbook') ?? listGuides()[0];
  if (premium) {
    out.push({
      slug: premium.slug, title: premium.title, description: premium.description, readingMinutes: premium.readingMinutes,
      premium: true, cover: guideCover(premium.slug),
      homeTitle: premium.slug === 'sponsorship-playbook' ? '300+ MUN Sponsors and the Playbook to Win Them' : undefined,
    });
  }
  return out;
}

export default async function HomePage() {
  const [all, stats, featured, jobs, spots] = await Promise.all([
    fetchListedConferences(),
    fetchPlatformStats(),
    fetchFeaturedHomepage(),
    // The Job Board section: up to 6 cards in the owner's order ([] on failure).
    fetchJobHomepage(),
    loadSpotlights(),
  ]);
  // The numbers are worked out here, and only conferences the page can draw (upcoming, or in the
  // hero) are sent to the browser: the whole list, past ones too, used to ride along on every visit.
  const inHero = new Set(featured.map(f => f.conference_id));
  const delegates = all.reduce((s, c) => s + (isGavellingListing(c) ? 0 : Math.min(20000, c.expected_delegates || 0)), 0) + 20000;
  const counts = { conferences: all.length, countries: new Set(all.map(c => c.country)).size, delegates };
  const conferences = all.filter(c => inHero.has(c.id) || isUpcoming(c)).map(({ listing_meta, ...c }) => ({
    ...c, updated_at: null, is_demo: null, listing_meta: listing_meta ? { checked_at: '', delegates_known: !!listingMeta({ listing_meta })?.delegates_known } : null,
  }));
  // The homepage counts Gavelling listings too (owner, 29 Oct 2026).
  const homeTotal = await fetchHomepageConferenceTotal(stats);
  const homeStats = stats && homeTotal != null ? { ...stats, total_conferences: homeTotal } : stats;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />
      <StagefrontClient conferences={conferences} counts={counts} spotlights={spots.map(s => ({ id: s.id, booking: s.booking_id }))} stats={homeStats} guides={homeGuides()} featured={featured} jobs={jobs} />
    </>
  );
}
