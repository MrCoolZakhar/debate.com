import { supabase } from '@/lib/supabase';
import { fetchListingImage } from '@/lib/listingImageFetch';
import { isThirdPartyImage } from '@/lib/listingImage';

/**
 * The answer of /api/listing-image (both address shapes: the old `?c=&k=&v=` and the path
 * `/api/listing-image/<slug>/<kind>/<v>` that Vercel's image cache reads, see listingImagePath).
 *
 * Not an open proxy: it takes no URL. It reads the conference by slug, requires
 * `listed_by = 'gavelling'`, and fetches only the address in that row's column, through
 * fetchListingImage (https only, public hosts, image/* without SVG, 5 MB). `v` is only a cache key
 * (a hash of the stored address), so a new image gets a new URL.
 *
 * Cached hard (a week in browsers and in the image cache, 30 days at the edge); a miss answers 404
 * for 5 minutes. The listing's row is read with the anon key: `conferences` is readable by link.
 */

const HIT_CACHE = 'public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400';
// A miss is cached a day (8 Dec 2026, Vercel cost: 5 minutes left half the requests uncached);
// a new image has a new hash, so a fixed listing is never held back by it.
const MISS_CACHE = 'public, max-age=86400, s-maxage=86400';

function miss(status = 404): Response {
  return new Response(null, { status, headers: { 'Cache-Control': status === 503 ? 'no-store' : MISS_CACHE } });
}

export async function serveListingImage(rawSlug: string | null, kind: string | null): Promise<Response> {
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

  const image = await fetchListingImage(source, { timeoutMs: 8000 });
  if (!image) return miss();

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
