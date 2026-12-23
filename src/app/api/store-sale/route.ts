import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// The Store sale running right now, for src/lib/storeSale.ts (28 Nov 2026).
//
// store_sale_now() used to be called from every visitor's browser on every full
// page load (SaleBar sits in the root layout; SalePopupGate is parked, not
// mounted, until the next sale), one database
// request per page view. It is the same answer for everyone, so it is read here
// once and shared: browsers keep it 10 minutes, the CDN 5 minutes and serves it
// stale for 10 minutes more while it refreshes. The answer is the RPC's own JSON (a sale object, or null
// when none runs). A failed read answers 503 with no-store, so a blip is never
// cached; the client treats it as "no sale", exactly as a failed RPC did.
// Nothing here is personal: no cookies, no headers read, anon client.
// Rendered per request (never frozen into the build); the CDN shares the answer via s-maxage.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await supabase.rpc('store_sale_now');
    if (error) return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    return NextResponse.json(data ?? null, {
      headers: { 'Cache-Control': 'public, max-age=600, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
