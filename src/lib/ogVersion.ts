/**
 * The cache-busting token in a conference's Open Graph image URL.
 *
 * WHY THIS EXISTS
 *
 * Today `og:image` points straight at the organiser's raw upload
 * (`…/conference-assets/banners/<uuid>-<ts>.webp`). That URL is stable for the
 * life of the row, and WhatsApp / iMessage / Facebook cache a preview image
 * against the URL essentially forever. So when an organiser replaces their
 * banner, fixes their acronym or moves the conference to a new city, every link
 * already shared in a group chat keeps showing the OLD picture. That is the
 * "shared conference links never update" complaint, and no amount of
 * `Cache-Control` on our side fixes it: the scrapers are not revalidating,
 * they already have the bytes.
 *
 * The only lever that actually works is CHANGING THE URL. `ogVersion()`
 * produces the segment that changes:
 *
 *     /api/og/conference/<slug>/<design>-<hash>.jpg
 *
 * The route IGNORES this segment when it renders. It is pure cache identity.
 *
 * TWO TRIGGERS, AND NO DATE (6 Oct 2026)
 *
 *  1. **The hash** covers every field the card draws — name, acronym, banner,
 *     logo, city, country, dates. An organiser edit changes the token on the
 *     next scrape, so a re-share picks up the new card immediately. This is the
 *     one that matters. (Uploads get a new storage file name, so a replaced
 *     banner is a new `banner_url` and changes the hash too.)
 *  2. **`OG_CARD_DESIGN`** is bumped by hand when we ship a change to how the
 *     card is DRAWN (layout, fonts, colours). Every card URL then changes once.
 *
 * Until 6 Oct 2026 the token also carried today's date, as a "self-heals in
 * 24h" safety net. That net was the bug: it moved every conference's image to
 * a brand-new, uncached URL every midnight, so the first share of each day hit
 * a cold render (a serverless cold start, the DB, the organiser's banner and
 * logo fetched and re-encoded) while the sender's WhatsApp waited for the
 * picture, and WhatsApp sends the link with no picture when it waits too long.
 * The failure the date guarded against (a bad render pinned in the cache) is
 * now handled where it happens: a card drawn without an asset it should have
 * had, or without the DB, is served with a 5-minute cache instead of a year
 * (`renderCard(…, { degraded })`), so the next request draws it properly.
 *
 * DO NOT REPLACE THIS WITH `conferences.updated_at`. It looks like the obvious
 * answer and it is measurably useless: across 169 rows the column holds only
 * FOUR distinct values, because it was bulk-updated by migrations rather than
 * maintained per-edit. Versioning on it would leave almost every conference
 * sharing one token — i.e. exactly the bug we are fixing, with extra steps.
 *
 * Deliberately dependency-free (no `node:crypto`): this is imported from
 * `generateMetadata` today, but it is a pure function of a row and there is no
 * reason a client surface should not be able to build the same URL.
 */

/**
 * Bump when the card's DRAWING changes (src/app/api/og/_shared/card.tsx or a
 * route's layout). It is the only thing that moves every card URL at once.
 */
export const OG_CARD_DESIGN = 'd5'; // d5 (29 Dec 2026): round flags. d4 (23 Dec 2026): the photo on top, the logo on its edge, the words on white. d3 (25 Oct 2026): preset banners are drawn (they were left off). d2 (7 Oct 2026): Inter, no longer Outfit.

/** The fields that appear on the card. Structural, so DB rows and hand-built
 *  objects both satisfy it without a cast. */
export interface OgVersionInput {
  full_name?: string | null;
  acronym?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
  city?: string | null;
  country?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}

/**
 * FNV-1a, 32-bit, rendered base36.
 *
 * Not cryptographic and does not need to be — the only thing riding on it is
 * "did any visible field change", and a collision costs one stale preview for
 * at most a day (the date half of the token rotates it out anyway). A real
 * digest would drag `node:crypto` into anything that imports this.
 */
function shortHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    // 32-bit FNV prime multiply, kept in range via Math.imul.
    h = Math.imul(h, 0x01000193);
  }
  // >>> 0 first: h is a signed int32 here and a negative value would render
  // with a leading '-', which is legal in a path but ugly and surprising.
  return (h >>> 0).toString(36).padStart(7, '0');
}

/** Today as 'YYYY-MM-DD' in UTC.
 *
 *  UTC rather than local time on purpose: this token is generated on whichever
 *  serverless region takes the request, and a local-time date would flip back
 *  and forth between regions either side of midnight, producing two live URLs
 *  for the same card and doubling the render cost for no benefit. */
function utcToday(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * The version token for a conference's share card: `<design>-<hash>`. Stable
 * for as long as nothing on the card changes, so the CDN keeps it warm.
 */
export function ogVersion(conf: OgVersionInput): string {
  // Newline-joined with an explicit field order. A separator that cannot occur
  // inside the values keeps "AB" + "C" from hashing the same as "A" + "BC".
  const payload = [
    conf.full_name ?? '',
    conf.acronym ?? '',
    conf.banner_url ?? '',
    conf.logo_url ?? '',
    conf.city ?? '',
    conf.country ?? '',
    conf.start_date ?? '',
    conf.end_date ?? '',
  ].join('\n');

  return `${OG_CARD_DESIGN}-${shortHash(payload)}`;
}

/**
 * The full, absolute `og:image` URL for a conference.
 *
 * The `.jpg` suffix is not decoration. `ogImage()` in `src/lib/seo.ts` derives
 * `og:image:type` from the URL's extension, and an extensionless URL silently
 * drops the MIME hint that some scrapers use to decide whether to bother
 * fetching. The route strips the extension before using the segment (which it
 * ignores regardless), so the two stay in sync automatically.
 *
 * `origin` defaults to the production site; pass one to build a card URL
 * against a preview deployment or localhost.
 */
export function conferenceOgImageUrl(
  slug: string,
  conf: OgVersionInput,
  origin = 'https://gavelling.com',
): string {
  return `${origin}/api/og/conference/${encodeURIComponent(slug)}/${ogVersion(conf)}.jpg`;
}

/**
 * The `og:image` of one Job Board listing: `/api/og/job/<id>/<design>-<hash>.jpg`, the hash over
 * everything `/api/og/job` draws (src/lib/jobShare.ts).
 */
export function jobOgImageUrl(id: string, drawn: object, origin = 'https://gavelling.com'): string {
  return `${origin}/api/og/job/${encodeURIComponent(id)}/${OG_CARD_DESIGN}-${shortHash(JSON.stringify(drawn))}.jpg`;
}

/**
 * The bare token from a `[v]` path segment, with any image extension removed.
 *
 * The routes ignore the version entirely when rendering, so this exists only so
 * that what they echo back in `X-Og-Version` is the token itself rather than
 * `2026-09-03-1a2b3c4.jpg`. Keeping the two representations distinct in one
 * place is what stops the `.jpg` in `conferenceOgImageUrl` from quietly
 * becoming part of the token's meaning.
 */
export function versionToken(segment: string): string {
  return segment.replace(/\.(jpe?g|png|webp)$/i, '');
}

/**
 * The homepage card's URL. There is no row to hash, so the date alone drives
 * it: the homepage card shows live counts, and refreshing those once a day is
 * exactly the cadence they change at.
 */
export function homeOgImageUrl(origin = 'https://gavelling.com', now: Date = new Date()): string {
  return `${origin}/api/og/home/${utcToday(now)}.jpg`;
}

/**
 * The /conferences/new card's URL.
 *
 * Nothing on this card is live, so it is versioned by the card design alone:
 * one URL that stays warm in the CDN, moved only when `OG_CARD_DESIGN` is.
 */
export function listConferenceOgImageUrl(origin = 'https://gavelling.com'): string {
  return `${origin}/api/og/list/${OG_CARD_DESIGN}.jpg`;
}

/**
 * The /explore card's URL.
 *
 * Dated like the homepage card, and for the same reason: it prints live
 * catalogue counts, and a daily URL is the cadence at which a scraper can be
 * made to see new ones.
 */
export function exploreOgImageUrl(origin = 'https://gavelling.com', now: Date = new Date()): string {
  return `${origin}/api/og/explore/${utcToday(now)}.jpg`;
}
