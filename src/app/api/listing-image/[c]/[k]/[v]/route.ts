import { serveListingImage } from '@/lib/listingImageServe';

/**
 * GET /api/listing-image/<slug>/<logo|banner>/<v>
 *
 * The same image as /api/listing-image?c=&k=&v=, as a path with no query string, so Vercel's image
 * cache (/_next/image) can read it: Next 16 refuses local images with a query string. Visitors get
 * the resized copy from the image cache (built once a week per image) instead of this function
 * streaming the full-size original on every edge miss (Vercel cost, 3 Dec 2026). `v` is only a cache
 * key. Rules: src/lib/listingImageServe.ts.
 */

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ c: string; k: string; v: string }> }) {
  const { c, k } = await params;
  return serveListingImage(c, k);
}
