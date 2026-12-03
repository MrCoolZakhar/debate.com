import { NextRequest } from 'next/server';
import { serveListingImage } from '@/lib/listingImageServe';

/**
 * GET /api/listing-image?c=<slug>&k=<logo|banner>&v=<hash>
 *
 * The first address shape of a Gavelling listing's logo or banner, kept for pages and caches that
 * still hold it. New pages draw `/_next/image?url=/api/listing-image/<slug>/<kind>/<v>` instead
 * (src/lib/listingImage.ts, Vercel cost, 3 Dec 2026). The rules live in src/lib/listingImageServe.ts.
 */

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return serveListingImage(request.nextUrl.searchParams.get('c'), request.nextUrl.searchParams.get('k'));
}
