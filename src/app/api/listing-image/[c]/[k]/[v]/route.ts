import { serveListingImage } from '@/lib/listingImageServe';

/**
 * GET /api/listing-image/<slug>/<logo|banner>/<v>
 *
 * The same image as /api/listing-image?c=&k=&v=, as a path with no query string: the address pages
 * draw (listingImagePath). The CDN keeps the answer, so this function does not stream the original
 * on every edge miss. An out-of-date `v` is sent on to the current one. Rules: src/lib/listingImageServe.ts.
 */

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ c: string; k: string; v: string }> }) {
  const { c, k, v } = await params;
  return serveListingImage(c, k, v);
}
