import { NextResponse } from 'next/server';
import { fetchSiteCounts } from '@/lib/siteCounts';

// The site's one count (src/lib/siteCounts.ts) for a pop-up that opens anywhere: the sign-up
// pop-up's organiser scene. Built once an hour and served from the CDN, so an opening costs nothing.
export const revalidate = 3600;

export async function GET() {
  const c = await fetchSiteCounts();
  return NextResponse.json(c ? { conferences: c.conferences, countries: c.countries } : null);
}
