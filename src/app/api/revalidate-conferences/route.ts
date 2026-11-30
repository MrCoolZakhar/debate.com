// ── On-demand refresh of public conference pages (29 Nov 2026, Vercel cost) ──
//
// POST { slugs: string[] } with the header x-revalidate-secret. Called once a
// minute by the database (send_public_page_refreshes(), cron
// public-page-refresh) with the slugs its triggers queued in
// public_page_refresh_queue when a conference, a committee or a role config
// changed. Each slug's /conferences/<slug> is revalidated as a LAYOUT, so the
// page, its layout (the conference icon) and every page under it are rebuilt on
// their next visit, and every fetch made while rendering them (cachedSupabase's
// data-cache entries) is read fresh then.
//
// Fails closed: no REVALIDATE_SECRET on the server, or a header that is not
// exactly it, answers 401 and does nothing. Never reads the database, never
// logs the secret, never returns a raw error.

import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SLUG = /^[a-z0-9-]{1,120}$/;
const MAX_SLUGS = 100;

function authorised(given: string | null): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!authorised(request.headers.get('x-revalidate-secret'))) {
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
    for (const slug of slugs) revalidatePath(`/conferences/${slug}`, 'layout');

    return Response.json({ ok: true, refreshed: slugs.length });
  } catch {
    return Response.json({ error: 'failed' }, { status: 500 });
  }
}
