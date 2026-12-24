// jobShare.ts: what the share card of one Job Board listing draws, read the same way by the page
// (which puts it in the card's address) and by /api/og/job (which draws it). Server only.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { JobListingResult } from '@/lib/jobBoard';

export interface JobShare {
  title: string;
  conference: string | null;
  city: string | null;
  country: string | null;
  format: string | null;
  start_date: string | null;
  end_date: string | null;
  logo_url: string | null;
  banner_url: string | null;
  listed_by: string | null;
}

/** `detail` when the caller already has the listing. Null: no such listing, or it is not public. */
export async function readJobShare(client: SupabaseClient, id: string, detail?: JobListingResult | null): Promise<JobShare | null> {
  try {
    let found = detail ?? null;
    if (!found) {
      const { data, error } = await client.rpc('job_listing_get', { p_id: id });
      if (error || !(data as { ok?: boolean } | null)?.ok) return null;
      found = data as JobListingResult;
    }
    if (found.listing.hidden) return null;
    const { title, conference: c } = found.listing;
    // The listing carries the logo but not the banner. A listing of its own has no conference page.
    let conf: { banner_url: string | null; listed_by: string | null } | null = null;
    if (c.slug) {
      const { data, error } = await client.from('conferences').select('banner_url, listed_by').eq('slug', c.slug).maybeSingle();
      if (error) return null;
      conf = data;
    }
    return {
      title, conference: c.short || c.name, city: c.city, country: c.country, format: c.format,
      start_date: c.start_date, end_date: c.end_date, logo_url: c.logo_url,
      banner_url: conf?.banner_url ?? null, listed_by: conf?.listed_by ?? null,
    };
  } catch {
    return null;
  }
}
