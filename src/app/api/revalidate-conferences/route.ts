// ── On-demand refresh of public conference pages (29 Nov 2026, Vercel cost) ──
//
// POST { slugs: string[] } with the header x-revalidate-secret. Called every
// ten seconds by the database (send_public_page_refreshes(), cron
// public-page-refresh) with the slugs its triggers queued in
// public_page_refresh_queue when a conference, a committee or a role config
// changed. Each slug's /conferences/<slug> is rebuilt on its next visit, and
// every fetch made while rendering it (cachedSupabase's data-cache entries) is
// read fresh then. The pages under it need nothing of their own: they render per
// request (awards keeps a copy for a minute) and share those same reads.
//
// NEVER pass a second argument to revalidatePath here. 'layout' and 'page' only
// match a route PATTERN ('/conferences/[slug]'); with a real slug they make a tag
// no page carries, so the call answers ok and rebuilds nothing. That was the case
// until 28 Dec 2026: an organiser's save took up to a day to show.
//
// Fails closed: the header must be the database's own key, checked by the
// function page_refresh_key_ok (23 Dec 2026: REVALIDATE_SECRET was never set on
// Vercel, so every refresh was refused and an organiser's save took up to a day
// to show). REVALIDATE_SECRET still works when it is set. Never logs the key,
// never returns a raw error.

import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SLUG = /^[a-z0-9-]{1,120}$/;
const MAX_SLUGS = 100;

function matchesEnv(given: string): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function authorised(given: string | null): Promise<boolean> {
  if (!given || given.length < 32 || given.length > 200) return false;
  if (matchesEnv(given)) return true;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/page_refresh_key_ok`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
    body: JSON.stringify({ p_key: given }),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  return res.ok && (await res.json()) === true;
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!(await authorised(request.headers.get('x-revalidate-secret')))) {
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'bad request' }, { status: 400 });
    }
    const raw = (body as { slugs?: unknown } | null)?.slugs;
    if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_SLUGS || !raw.every((s) => typeof s === 'string')) {
      return Response.json({ error: 'bad request' }, { status: 400 });
    }

    const slugs = [...new Set((raw as string[]).filter((s) => SLUG.test(s)))];
    for (const slug of slugs) revalidatePath(`/conferences/${slug}`);

    return Response.json({ ok: true, refreshed: slugs.length });
  } catch {
    return Response.json({ error: 'failed' }, { status: 500 });
  }
}
