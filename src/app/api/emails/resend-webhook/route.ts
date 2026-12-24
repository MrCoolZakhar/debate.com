// What Resend tells us after an email has left: the mailbox refused it, or the
// person pressed "Report spam". Before this we never heard either, so a wrong
// address was written to again and again and an organiser saw "sent" for an
// email that never arrived (Peter, 23 Dec 2026, mail landing in junk).
//
// OFF until RESEND_WEBHOOK_SECRET is set in Vercel and the webhook is made in
// Resend for three events only: email.bounced, email.complained and
// email.suppressed. Never add email.delivered, opened or clicked: that would
// be one request for every email we send, and we do not track opens.
//
// Resend signs with Svix: HMAC-SHA256 over "id.timestamp.body".

import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://luruhkwrgisytejswlas.supabase.co';
const KINDS: Record<string, string> = {
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.suppressed': 'suppressed',
};
/** Svix refuses anything older than five minutes, so a copied request cannot be replayed. */
const TOLERANCE_SECONDS = 300;

function signedByResend(req: NextRequest, body: string, secret: string): boolean {
  const id = req.headers.get('svix-id');
  const timestamp = req.headers.get('svix-timestamp');
  const signatures = req.headers.get('svix-signature');
  if (!id || !timestamp || !signatures) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > TOLERANCE_SECONDS) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(' ').some(part => {
    const [version, value] = part.split(',');
    if (version !== 'v1' || !value) return false;
    const given = Buffer.from(value, 'base64');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !serviceRoleKey) return NextResponse.json({ error: 'Not switched on.' }, { status: 503 });

  const body = await req.text();
  if (!signedByResend(req, body, secret)) return NextResponse.json({ error: 'Bad signature.' }, { status: 401 });

  let event: { type?: string; data?: { email_id?: string; bounce?: { type?: string; message?: string } } };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'Bad body.' }, { status: 400 });
  }
  const kind = KINDS[event.type ?? ''];
  const resendId = event.data?.email_id;
  // Anything else is answered 200, or Resend would keep sending it again.
  if (!kind || !resendId) return NextResponse.json({ ok: true, ignored: true });
  // A full mailbox is not a wrong address: only a permanent refusal counts.
  if (kind === 'bounced' && event.data?.bounce?.type && event.data.bounce.type !== 'Permanent') {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const admin = createClient(SUPABASE_URL, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await admin.rpc('email_delivery_event', {
    p_resend_id: resendId, p_kind: kind, p_reason: event.data?.bounce?.message ?? null,
  });
  if (error) {
    console.error('[resend-webhook]', error.message);
    return NextResponse.json({ error: 'Could not save.' }, { status: 500 }); // Resend tries again
  }
  return NextResponse.json(data ?? { ok: true });
}
