import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
import { realtimeFallback } from '@/lib/realtimeTransport';

/**
 * An anon Supabase client for PUBLIC server reads that may be a few minutes old
 * (28 Nov 2026: the database ran short of memory during live conferences and
 * public pages were part of the request load).
 *
 * WHY. supabase-js talks to PostgREST with a plain `fetch`, and Next does not
 * cache a fetch that names no cache option, so a page's `revalidate` only limits
 * how often it RENDERS; every render still re-ran all of its queries. This client
 * adds `next: { revalidate }` to its GET requests, so the same read (same URL,
 * same headers) is answered from Next's data cache, shared by every render and
 * every page of the deployment, until the entry is older than the window.
 *
 * THE WINDOW MATCHES THE ROUTE'S. Next lowers a route's `revalidate` to the
 * shortest fetch revalidate it makes. `/conferences/[slug]` revalidates every
 * 86400 s (a day, since 29 Nov 2026), so a shorter window here would silently
 * shorten its ISR period and make it render, and read, more often. Keep this equal
 * to that route's `revalidate`; never lower it without lowering the route's.
 * (During an ISR regeneration a stale data-cache entry is refetched in the
 * foreground, so staleness does not stack: a page is never older than its window.)
 *
 * ONLY PURE PUBLIC READS. Never for anything that needs the signed-in user, never
 * for a write, and never for a read that must be fresh (money, applications,
 * live rooms). Only GET is cached; an RPC (POST) goes through untouched. An
 * organiser's edit reaches these pages within about a minute through the
 * on-demand refresh (/api/revalidate-conferences: revalidatePath also refreshes
 * every fetch made while rendering that path on its next visit).
 *
 * No cookies(), headers() or `cache: 'no-store'` here or in any caller: any of
 * them would make the conference pages dynamic (CLAUDE.md section 3, link previews).
 */
export const PUBLIC_READ_REVALIDATE = 86400;

const cachedFetch: typeof fetch = (input, init) => {
  const method = (init?.method ?? (typeof Request !== 'undefined' && input instanceof Request ? input.method : 'GET')).toUpperCase();
  if (method !== 'GET') return fetch(input, init);
  return fetch(input, { ...init, next: { revalidate: PUBLIC_READ_REVALIDATE } } as RequestInit);
};

let _client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      ...realtimeFallback(),
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: cachedFetch },
    });
  }
  return _client;
}

// Lazy, like src/lib/supabase.ts: nothing is built at module load.
export const cachedSupabase = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    const client = getClient();
    const value = (client as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
