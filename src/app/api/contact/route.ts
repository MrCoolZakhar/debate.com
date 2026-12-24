// Server route for the /contact form.
//
// This route ONLY saves the enquiry. The team alert to info@gavelling.com
// is sent by the database: an AFTER INSERT trigger on contact_submissions
// (notify_gavelling_on_contact_submission) calls
// queue_gavelling_enquiry_notification, which inserts an email_outbox row with
// conference_id = NULL and reply_to = the enquirer. The drain-email-outbox cron
// hands it to the send-emails Edge Function, which owns the Resend key.
//
// Do NOT add an application-side send here — that is what caused duplicate
// alerts before.
//
// A second AFTER INSERT trigger (route_contact_submission_to_conference_t,
// 23 Sep 2026) files the message in a conference's Communications inbox when
// it names a conference the sender's account has applied to (exactly one
// match). Nothing to do here for that either.

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Both values are public — safe to hardcode (same as NEXT_PUBLIC_ vars in the bundle)
const supabase = createClient(
  'https://luruhkwrgisytejswlas.supabase.co',
  'sb_publishable_k7NdduzaXK358z8ew18ZKA_vBSieDlV'
);

const COULD_NOT_SEND = 'Could not send your message. Try again in a moment.';
const EMAIL_SHAPE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** One line of plain text. Name, email and subject reach an email's header fields,
 *  so line breaks never pass (22 Dec 2026: someone tried to add a Bcc through them). */
function oneLine(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '';
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const name = oneLine(body?.name, 120);
    const email = oneLine(body?.email, 254);
    const finalSubject = oneLine(body?.subject, 200) || 'General Enquiry';
    const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 10000) : '';
    if (!name || !email || !message) {
      return NextResponse.json({ error: 'Add your name, your email and a message.' }, { status: 400 });
    }
    if (!EMAIL_SHAPE.test(email)) {
      return NextResponse.json({ error: 'Check your email address.' }, { status: 400 });
    }

    const { error } = await supabase
      .from('contact_submissions')
      .insert({ name, email, subject: finalSubject, message });

    if (error) {
      console.error('contact form insert failed', error.message);
      return NextResponse.json({ error: COULD_NOT_SEND }, { status: 500 });
    }

    // The insert above is the whole job — the trigger queues the team alert.
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('contact form failed', err);
    return NextResponse.json({ error: COULD_NOT_SEND }, { status: 500 });
  }
}
