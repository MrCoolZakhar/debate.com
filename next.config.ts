import type { NextConfig } from "next";

// ── Indexability: noindex by HEADER, never by robots.txt ─────────────────────
// Private and per-person routes answer `X-Robots-Tag: noindex, nofollow`. A
// header (not a <meta>) because it covers 'use client' pages that cannot carry
// metadata, API/route handlers, and query-string variants of public pages
// (/join?code=ABC123 must never be indexed; bare /join must be). These routes
// stay CRAWLABLE in robots.ts so Google can actually read the header. See
// CLAUDE.md §4 and `npm run check:indexability`.
const NOINDEX = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
const NOINDEX_ROUTES = [
  '/auth/:path*',
  '/account', '/account/:path*',
  '/my-conferences', '/my-conferences/:path*',
  '/manage/:path*',
  '/admin', '/admin/:path*',
  '/invites/:path*',
  '/i/:path*',
  '/drafts/:path*',
  '/files/:path*',
  '/delegation/:path*',
  '/unsubscribe',
  '/api/:path*',
  '/grain-dev', '/grain-dev/:path*',
  '/chair/:path*', '/delegate/:path*', '/advisor/:path*', '/voting/:path*',
  '/conferences/new', '/conferences/organise', '/conferences/landing-lab/:path*',
  '/conferences/:slug/apply', '/conferences/:slug/apply/:path*',
  '/conferences/:slug/pay', '/conferences/:slug/pay/:path*',
  '/conferences/:slug/participant', '/conferences/:slug/participant/:path*',
  '/conferences/:slug/role/:path*',
  '/conferences/:slug/papers', '/conferences/:slug/papers/:path*',
  '/conferences/:slug/press',
  // Gavelling Crisis: the private workspaces (docs/crisis). /crisis itself is the public landing page (14 Dec 2026), so this is
  // `:path+` (one or more segments): `:path*` would also match /crisis.
  '/crisis/:path+',
];

// ── Memory caps for local machines only (21 Oct 2026) ────────────────────────
// On Peter's 8 GB MacBook one `next dev` (turbopack) grew to 8.1 GB, build
// workers added more, and the Mac kernel-panicked with swap exhausted. Locally,
// turbopack gets a 2 GB memory target (a soft target: it evicts cached work
// past it, so it gets slower, never stops; it was 3 GB until 30 Oct 2026, when
// dev servers still reached 3.2 to 3.9 GB) and `next build` uses 2 workers
// instead of one per core. Vercel and CI set VERCEL / CI, so production builds
// are unchanged. Measured 30 Oct 2026: the Turbopack target barely holds in
// dev (1 GB and 2 GB ended at the same 2.6 GB); the cap that does hold is the
// dev worker's self-restart in src/lib/devMemoryRestart.ts.
const LOCAL_MACHINE = !process.env.VERCEL && !process.env.CI;

const nextConfig: NextConfig = {
  experimental: {
    ...(LOCAL_MACHINE && {
      turbopackMemoryLimit: 2 * 1024 ** 3,
      cpus: 2,
    }),
    // A gentler prebuild on Vercel (28 Nov 2026): the database API went down
    // twice that day (12:40, and 15:00 to 15:08 UTC) minutes after a deploy,
    // whose prebuild of every public conference page read the production
    // database at about 140 requests a second on top of live committee traffic.
    // At most 4 pages render at once, and a failed page is retried once.
    ...(!!process.env.VERCEL && {
      staticGenerationMaxConcurrency: 4,
      staticGenerationRetryCount: 1,
    }),
  },

  // ── Link previews: metadata in <head> for EVERY visitor (6 Oct 2026) ────────
  // Next streams `generateMetadata` output for dynamic pages. Unless the user
  // agent matches its built-in bot list, the og:/twitter: tags are not in
  // <head>. They arrive tens of kilobytes later inside <body>, after a Suspense
  // boundary (measured: byte ~41,600 on /conferences/<slug>, after </head> at
  // ~3,800). Most link-preview fetchers read only <head>, so any WhatsApp
  // client, desktop app or other app whose user agent is not on Next's list got
  // no tags and showed a bare URL. Matching every user agent turns streaming off
  // and puts the tags in <head> for all of them. Cost: a human waits for
  // generateMetadata (one cached DB read) before the first byte. Static pages
  // were never affected. Guarded by scripts/check-og-config.mjs (prebuild):
  // removing or narrowing this regex fails the build.
  htmlLimitedBots: /.*/,

  // ── Moved and index-less addresses, answered by the server ──────────────────
  // These used to be redirect-only page files. Under the CLIENT account layout
  // a server `redirect()` page threw in dev ("'PointsPage' cannot have a
  // negative time stamp", 25 Sep 2026), so they live here: a 308 before any
  // React runs. Next keeps the query string (Stripe's ?unlimited=success&
  // session_id=…, the apply flow's ?returnTo=…) and the browser keeps the hash
  // (/my-conferences?tab=all#drafts from old emails).
  async redirects() {
    return [
      { source: '/account', destination: '/account/profile', permanent: true },
      { source: '/account/points', destination: '/account/manage/credits', permanent: true },
      // Manage account is TWO pages (owner, Christian, 2 Dec 2026): Plan and
      // Credits, and Gifts and Codes. /account/manage opens Plan and Credits, the
      // same 308 browsers already cached, so nothing loops.
      { source: '/account/manage', destination: '/account/manage/credits', permanent: true },
      { source: '/account/manage/subscription', destination: '/account/manage/credits#plan', permanent: true },
      { source: '/account/manage/promo', destination: '/account/manage/gifts', permanent: true },
      // The conference calendar became My conferences (26 Sep 2026).
      { source: '/account/calendar', destination: '/account/conferences', permanent: false },
      { source: '/account/unlimited', destination: '/store/credits?plan=unlimited', permanent: true },
      { source: '/my-conferences', destination: '/account/conferences', permanent: true },
      // MUNillion lives at /munillion since 4 Dec 2026 (the name in the address, for search); /games and the old game path follow it.
      // Room addresses with no code (Search Console listed them as dead pages, 22 Dec 2026).
      { source: '/chair', destination: '/join?mode=chair', permanent: false },
      { source: '/delegate', destination: '/join', permanent: false },
      { source: '/voting', destination: '/join', permanent: false },
      { source: '/games', destination: '/munillion', permanent: true },
      { source: '/games/munillion', destination: '/munillion', permanent: true },
      // Pricing became the Store (prompt 85, 27 Nov 2026). A redirect cannot carry a hash, so
      // Unlimited is ?plan=unlimited (prompt 86 scrolls to it); ?renew=once rides along.
      { source: '/pricing', destination: '/store/credits', permanent: true },
      { source: '/pricing/credits', destination: '/store/credits', permanent: true },
      { source: '/pricing/subscription', destination: '/store/credits?plan=unlimited', permanent: true },
      // The conference map is archived (src/app/_archive/conferences-map, 25 Sep 2026).
      { source: '/conferences/map', destination: '/conferences/explore', permanent: false },
      // Financial aid moved inside Financials (9 Oct 2026). The query is kept;
      // the old page file still redirects too, as a fallback.
      { source: '/manage/:slug/financial-aid', destination: '/manage/:slug/financials/aid', permanent: true },
      // Invoices and Receipts became Receipts (prompt 89, 10 Dec 2026); the query (?doc=) carries over.
      { source: '/manage/:slug/financials/documents', destination: '/manage/:slug/financials/receipts', permanent: true },
      // Team (owner, 14 Nov 2026): the Job Board and the organizing team moved
      // into /manage/<slug>/team. The query string is carried over (?promote=,
      // ?highlight=<organizer id>); the Team page reads its tab from any tab value.
      { source: '/manage/:slug/jobs', destination: '/manage/:slug/team?tab=jobs', permanent: false },
      // Assignment became Allocations (owner, 26 Nov 2026); the query string carries over (?pay=unpaid and the like).
      { source: '/manage/:slug/assignment', destination: '/manage/:slug/allocations', permanent: true },
      { source: '/manage/:slug/assignment/:path*', destination: '/manage/:slug/allocations/:path*', permanent: true },
      { source: '/manage/:slug/settings', has: [{ type: 'query', key: 'tab', value: '(team|organizers)' }], destination: '/manage/:slug/team?tab=members', permanent: false },
      { source: '/manage/:slug/settings', has: [{ type: 'query', key: 'highlight' }], destination: '/manage/:slug/team?tab=members', permanent: false },
      // The software comparison moved to its 2027 edition (14 Nov 2026); the
      // permanent redirect carries the old page's links and ranking over.
      { source: '/blog/best-mun-software-2026', destination: '/blog/best-mun-software-2027', permanent: true },
    ];
  },
  async headers() {
    return [
      // MUNillion may not be shown inside another site's iframe (owner, 4 Dec 2026: slithergame.io framed the game in its own ad page
      // and ranked above it). Only gavelling.com itself may frame it; the blog preview is a static picture, not a frame.
      ...['/munillion', '/munillion/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      })),
      ...NOINDEX_ROUTES.map((source) => ({ source, headers: NOINDEX })),
      // The parameterised join links carry live session codes. The bare
      // pages stay indexable (they canonicalise every variant to themselves).
      ...['code', 'mode', 'idle'].map((key) => ({
        source: '/join',
        has: [{ type: 'query' as const, key }],
        headers: NOINDEX,
      })),
      // A saved conference-listing draft (reminder emails link here with its
      // token). The bare wizard stays indexable.
      {
        source: '/conferences/new',
        has: [{ type: 'query' as const, key: 'draft' }],
        headers: NOINDEX,
      },
      // Build assets and public files are fetched by Google to RENDER pages
      // (so never disallow them) but must not be reported as pages: Search
      // Console listed every /_next/static chunk as "Crawled, not indexed".
      { source: '/_next/static/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/:file(.+\\.pdf)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/:file(.+\\.txt)', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      { source: '/sitemap.xml', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      // Public images, icons and the web manifest stay in the browser for a week (Vercel cost,
      // 3 Dec 2026). Vercel's default for public files is max-age=0, so every page view asked again
      // for the favicon, the manifest, the logos and the hero pictures: about 250,000 CDN requests a
      // day. Change a picture by giving it a new name or a ?v= (as the share cards already do), or
      // returning visitors keep the old one for up to a week. Never /_next (already immutable) or
      // /api (the share-card and listing-image routes set their own, shorter rules).
      {
        source: '/:file((?!_next/|api/).+\\.(?:png|jpg|jpeg|webp|avif|gif|svg|ico|webmanifest))',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      },
      // The crisis map's data files and the map engine's worker, the same week, but only at a ?v= address (mapDataUrl and
      // preload.ts in src/app/crisis/components/map), so a changed file is never held back by an old copy.
      ...['/crisis/:file(.+\\.json)', '/maplibre/:path*'].map((source) => ({
        source,
        has: [{ type: 'query' as const, key: 'v' }],
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' }],
      })),
    ];
  },
  /* The share-card routes read four Outfit TTFs and the brand mark off disk at
     module scope. Nothing IMPORTS those files, so without this declaration the
     tracer only copies them by inferring an include from a `join(process.cwd(),
     '<literal>')` call — which works, but leaves the bundle contents dependent
     on the tracer recognising one particular code shape. Declaring them makes
     it explicit: change the filenames and you change this glob.

     Not to be confused with the "Encountered unexpected file in NFT list"
     warning these two routes emit. That one is NOT ours: it survives deleting
     every filesystem call in _shared/ (verified — stub them all out and the
     warning is unchanged), and `turbopackIgnore` comments do not silence it.
     It comes from next/og's own dynamic requires for its wasm renderer, so it
     is fixed upstream or not at all. */
  images: {
    // Vercel cost (owner, 8 Dec 2026): still about 26K transformations and 300K cache writes a
    // day after the TTL fix. Uploads are already shrunk to WebP (shrinkImage) and public/ files
    // are sized by hand, so serve every image as is: no Image Optimization billing at all.
    unoptimized: true,
    // Vercel cost (owner, 4 Dec 2026): image optimisation was 60% of the bill,
    // 748K cache writes against 38K reads, because an optimised copy was kept
    // only 60 s (the default) and re-made on the next busy view. Every source
    // we optimise has a unique, versioned path (listing images carry a hash of
    // the address, uploads a fresh name, public/ files a ?v=), so a month is
    // safe. WebP only and a short list of widths: each width x format is its
    // own transformation. listingImagePath asks for 256 and 1920: keep both.
    minimumCacheTTL: 2678400,
    formats: ['image/webp'],
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 128, 256],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'luruhkwrgisytejswlas.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default nextConfig;
