// The conference reads shared by the public page and its sibling routes (../reviews, ../awards). In their own file since
// 29 Dec 2026: the webpack production build refuses a page.tsx that exports anything but the page.
import { cache } from 'react';
import { cachedSupabase } from '@/lib/supabaseCachedServer';

/** One retry on a failed read. Under a build that prebuilds every public
 *  conference, a single hiccup among hundreds of reads must not fail it. */
export async function withOneRetry<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch {
    await new Promise((r) => setTimeout(r, 400));
    return read();
  }
}

export interface ConfMeta {
  id: string;
  fee_currency: string | null;
  full_name: string;
  acronym: string | null;
  description: string | null;
  banner_url: string | null;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
  end_date: string | null;
  is_public: boolean | null;
  format: string | null;
  dates_tbd: boolean | null;
  timezone: string | null;
  website_url: string | null;
  /** A partner that takes applications on its own site (prompt 124). */
  external_apply_url: string | null;
  published_at: string | null;
  show_committees: boolean | null;
  instagram_url: string | null;
  /** 'gavelling' on a listing (src/lib/listings.ts): no roles, no fees, applications on their site. */
  listed_by: string | null;
  listing_meta: unknown;
}


// One DB round-trip shared between generateMetadata and the page render
// (React request-level cache), so adding the Event schema costs nothing extra.
// Exported so sibling routes (e.g. ../reviews/page.tsx) can reuse the same
// cached fetch for their own title instead of adding a duplicate query.
// This page reads through `readConference`, where a failed READ throws and
// never returns null: under ISR a null here is a notFound() that would be
// cached as a 404 for the whole revalidate window, while a thrown render keeps
// the last good copy (or answers 500, never cached). `getConference` keeps
// the old forgiving shape (null on any failure) for ../reviews and ../awards.
export const readConference = cache((slug: string): Promise<ConfMeta | null> => withOneRetry(async () => {
  const { data, error } = await cachedSupabase
    .from('conferences')
    .select('id, fee_currency, full_name, acronym, description, banner_url, logo_url, city, country, start_date, end_date, is_public, format, dates_tbd, timezone, website_url, external_apply_url, published_at, show_committees, instagram_url, listed_by, listing_meta')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(`Conference read failed: ${error.code ?? 'unknown'}`);
  return (data as ConfMeta) ?? null;
}));

export const getConference = cache(async (slug: string): Promise<ConfMeta | null> => {
  try {
    return await readConference(slug);
  } catch {
    return null;
  }
});

/* The full row the detail view renders, fetched on the SERVER so the page's
   real content is in the HTML a crawler receives.
 
   Until now `/conferences/[slug]` shipped 39 bytes of visible text and no
   <h1>: everything came from a client-side Supabase fetch behind a
   full-screen spinner, so Google saw an empty shell. That is why conference
   pages do not rank for their own acronym. Same columns the client's own
   fetchAll selects, so the seeded object is shape-identical and the client's
   later refetch is a no-op rather than a reconciliation.
 
   Public rows only — a private conference must not become server-rendered
   HTML. The client keeps its authed retry for an owner holding the link. */
const CONFERENCE_COLUMNS = `
  id, slug, full_name, acronym, country, city, format, student_level,
  start_date, end_date, dates_tbd, fee_amount, fee_currency, expected_delegates,
  description, logo_url, banner_url, is_public, status,
  instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, external_apply_url,
  contact_email, organizer_id, min_age, max_age, allocation_swap_mode, display_secretariat,
  connect_onboarding_status, payment_method, external_payment_url, external_payment_note,
  financial_aid_enabled, aid_questions, aid_intro, theme, theme_draft, is_verified,
  show_committees, show_committee_counts, show_taken_countries, listed_by, listing_meta
`;

export const getConferenceFull = cache((slug: string) => withOneRetry(async () => {
  // Throws on a failed read for the same reason as readConference: a cached
  // copy without the seed would hide the page's content from crawlers.
  const { data, error } = await cachedSupabase
    .from('conferences')
    .select(CONFERENCE_COLUMNS)
    .eq('slug', slug)
    .eq('is_public', true)
    .maybeSingle();
  if (error) throw new Error(`Conference read failed: ${error.code ?? 'unknown'}`);
  return data ?? null;
}));
