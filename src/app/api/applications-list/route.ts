import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { APPLICATIONS_LIST_SELECT } from '@/lib/applicationsListSelect';

// POST /api/applications-list { conferenceId, scope } with the organiser's Bearer token.
// The Applications page's fallback when its direct read of the list never reaches the
// database (OAKMUN, 9 Dec 2026: an organiser's network dropped that one request). Same
// select, the caller's own token, so RLS decides exactly what the direct read would.
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: NextRequest) {
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  let body: { conferenceId?: unknown; scope?: unknown } = {};
  try { body = await request.json(); } catch { /* empty */ }
  const conferenceId = typeof body.conferenceId === 'string' ? body.conferenceId : '';
  if (!token || !UUID.test(conferenceId)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
  const team = body.scope === 'team';

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const res = await fetchAllRows((from, to) => supabase
    .from('applications')
    .select(APPLICATIONS_LIST_SELECT)
    .eq('conference_id', conferenceId)
    .filter('role', team ? 'in' : 'not.in', '(chair,secretariat,staff)')
    .order('submitted_at', { ascending: false, nullsFirst: true })
    .order('id', { ascending: true })
    .range(from, to));
  if (res.error) return NextResponse.json({ error: 'unavailable' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ data: res.data }, { headers: { 'Cache-Control': 'no-store' } });
}
