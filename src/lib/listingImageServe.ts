import { supabase } from '@/lib/supabase';
import { fetchListingImagePatiently } from '@/lib/listingImageFetch';
import { isThirdPartyImage, listingImagePath, shortHash } from '@/lib/listingImage';
import sharp from 'sharp';

/**
 * Vercel cost (19 Dec 2026): the CDN served the organiser's original file (about 180 KB a logo,
 * banners far bigger) on every Explore card, about 13 GB of Fast Data Transfer a day. The image is
 * now shrunk ONCE here, when the CDN first asks, and the CDN keeps the small WebP for 30 days:
 * logos 256 px wide (drawn at most about 120 px), banners 1280 px. An animated GIF or anything
 * sharp cannot read is passed through unchanged, as before.
 */
const SHRINK_WIDTH = { logo: 256, banner: 1280 } as const;

async function shrink(bytes: Buffer, contentType: string, kind: 'logo' | 'banner'): Promise<{ bytes: Buffer; contentType: string }> {
  try {
    const img = sharp(bytes, { animated: false, failOn: 'none' });
    const meta = await img.metadata();
    if ((meta.pages ?? 1) > 1) return { bytes, contentType };
    const out = await img
      .rotate()
      .resize({ width: SHRINK_WIDTH[kind], withoutEnlargement: true })
      .webp({ quality: kind === 'logo' ? 82 : 74, alphaQuality: 90 })
      .toBuffer();
    // Keep the original when it was already smaller (a tiny PNG logo, say).
    return out.byteLength < bytes.byteLength ? { bytes: out, contentType: 'image/webp' } : { bytes, contentType };
  } catch {
    return { bytes, contentType };
  }
}

/**
 * The answer of /api/listing-image (both address shapes: the old `?c=&k=&v=` and the path
 * `/api/listing-image/<slug>/<kind>/<v>` that pages draw, see listingImagePath).
 *
 * Not an open proxy: it takes no URL. It reads the conference by slug, requires
 * `listed_by = 'gavelling'`, and fetches only the address in that row's column, through
 * fetchListingImage (https only, public hosts, image/* without SVG, 5 MB). `v` is a hash of the
 * stored address, so a new image gets a new URL; any other `v` is sent on to the current
 * address, so made-up keys cannot go past the CDN to fetch and shrink the original again and again.
 *
 * Cached hard (a week in browsers and in the image cache, 30 days at the edge); a miss answers 404
 * for a day, or a minute when the other site was only busy. The listing's row is read with the anon key: `conferences` is readable by link.
 */

const HIT_CACHE = 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400';
// A miss is cached a day (8 Dec 2026, Vercel cost: 5 minutes left half the requests uncached);
// a new image has a new hash, so a fixed listing is never held back by it.
const MISS_CACHE = 'public, max-age=86400, s-maxage=86400';
// The other site was busy: ask again in a minute, never tomorrow.
const BUSY_CACHE = 'public, max-age=30, s-maxage=60';

function miss(status = 404): Response {
  return new Response(null, { status, headers: { 'Cache-Control': status === 503 ? 'no-store' : MISS_CACHE } });
}

export async function serveListingImage(rawSlug: string | null, kind: string | null, v: string | null): Promise<Response> {
  const slug = (rawSlug ?? '').trim();
  if (!slug || slug.length > 120 || !/^[a-z0-9-]+$/i.test(slug)) return miss(400);
  if (kind !== 'logo' && kind !== 'banner') return miss(400);

  const { data, error } = await supabase
    .from('conferences')
    .select('listed_by, logo_url, banner_url')
    .eq('slug', slug)
    .maybeSingle();
  if (error) return miss(503);
  const row = data as { listed_by: string | null; logo_url: string | null; banner_url: string | null } | null;
  if (!row || row.listed_by !== 'gavelling') return miss();

  const source = kind === 'logo' ? row.logo_url : row.banner_url;
  if (!source || !isThirdPartyImage(source)) return miss();
  // Addresses handed out before 19 Dec 2026 carry the hash without the `-s`.
  // Any other `v` goes to the current address: a cached page keeps an old one for up to a day after
  // the image changed, and a 404 there would be a broken picture.
  if (v?.replace(/-s$/, '') !== shortHash(source)) {
    return new Response(null, { status: 307, headers: { Location: listingImagePath(slug, kind, source), 'Cache-Control': 'public, max-age=300, s-maxage=300' } });
  }

  const fetched = await fetchListingImagePatiently(source, { timeoutMs: 5000 });
  if (fetched === 'busy') return new Response(null, { status: 404, headers: { 'Cache-Control': BUSY_CACHE } });
  if (!fetched) return miss();
  const image = await shrink(fetched.bytes, fetched.contentType, kind);

  return new Response(new Uint8Array(image.bytes), {
    status: 200,
    headers: {
      'Content-Type': image.contentType,
      'Content-Length': String(image.bytes.byteLength),
      'Cache-Control': HIT_CACHE,
      'CDN-Cache-Control': 'public, max-age=2592000',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-site',
      'X-Robots-Tag': 'noindex',
    },
  });
}
