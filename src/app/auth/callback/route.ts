import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import type { EmailOtpType, User } from '@supabase/supabase-js';
import { isNewAccount, withAuthFinish } from '@/lib/authFinish';

// This route reads request cookies and must never be cached or prerendered.
export const dynamic = 'force-dynamic';

/** Only allow relative paths to prevent open-redirect via ?next=. */
function safeNext(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  return '/';
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const otpType = searchParams.get('type') as EmailOtpType | null;
  const next = safeNext(searchParams.get('next'));

  const cookieStore = await cookies();
  const supabase = createServerClient(
    'https://luruhkwrgisytejswlas.supabase.co',
    'sb_publishable_k7NdduzaXK358z8ew18ZKA_vBSieDlV',
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        },
      },
    }
  );

  const userAgent = request.headers.get('user-agent');

  /**
   * Fire-and-forget instrumentation. Never let a logging failure break a
   * sign-in: every call is wrapped and the result discarded. Only
   * error.message is ever passed as error text, never a raw URL, because a
   * callback URL carries a live token.
   */
  async function logFailure(
    stage: string,
    opts: { errorText?: string | null; shownReason?: string | null; hadSession?: boolean } = {},
  ): Promise<void> {
    try {
      await supabase.rpc('log_auth_flow_failure', {
        p_stage: stage,
        p_error_text: opts.errorText ?? null,
        p_shown_reason: opts.shownReason ?? null,
        p_had_session: opts.hadSession ?? false,
        p_next_path: next,
        p_user_agent: userAgent,
      });
    } catch {
      // Instrumentation must never break auth.
    }
  }

  // Supabase can redirect straight to the callback with an error (e.g. an
  // expired or already-consumed link) instead of a usable code. Forward the
  // reason to the explanation screen rather than silently bouncing.
  const providerError = searchParams.get('error');
  const providerErrorCode = searchParams.get('error_code');
  if (providerError) {
    // Google itself turning the sign-in down (Cancel, or a school account that blocks new apps)
    // comes back as access_denied with no error_code: its own message, not "link already used".
    const reason = providerErrorCode === 'otp_expired'
      ? 'expired'
      : providerError === 'access_denied' && !providerErrorCode
        ? 'google_declined'
        : 'invalid';
    await logFailure('provider', {
      errorText: providerErrorCode ? `${providerError}:${providerErrorCode}` : providerError,
      shownReason: reason,
    });
    return NextResponse.redirect(
      `${origin}/auth/error?reason=${reason}&next=${encodeURIComponent(next)}`,
    );
  }

  /**
   * Where a now-authenticated user should land: the page they were going to. A
   * missing nationality or date of birth, or a new account that has not answered
   * the sign-up questions, opens the pop-up there on "Finish signing up"
   * (`?auth=finish`), however they came: Google, the email link or a code.
   */
  async function destinationFor(user: User): Promise<string> {
    // A recovery link exists to reach the reset form. Putting the questions in
    // front of it interrupts a repair with a survey, and the session behind it
    // is a recovery session, so anyone who wanders off inside them can
    // lose the reset entirely. `next` is the load-bearing signal because the
    // recovery template comes back as a PKCE code with next=/auth/reset and
    // carries no type; otpType covers a token_hash recovery link as well.
    if (otpType === 'recovery' || next === '/auth/reset' || next.startsWith('/auth/reset?')) {
      return `${origin}${next}`;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('education_level, nationality, date_of_birth')
      .eq('id', user.id)
      .maybeSingle();
    // No row yet (the signup trigger has not committed) is treated as missing
    // basics too: the pop-up re-reads and closes itself if nothing is missing.
    const needsBasics = !profile || !profile.nationality || !profile.date_of_birth;
    const needsQuestions = isNewAccount(user) && profile?.education_level == null;
    if (needsBasics || needsQuestions) return `${origin}${withAuthFinish(next)}`;
    return `${origin}${next.startsWith('/auth/onboarding') ? '/' : next}`;
  }

  /** Every signed-in exit of this route goes through here. */
  async function land(user: User): Promise<string> {
    return destinationFor(user);
  }

  // ── Email links (signup confirmation, magic link, recovery, email change) ──
  // token_hash links are stateless: unlike PKCE they carry no browser-bound
  // verifier, so they work when the recipient opens the email on their phone
  // after signing up on a laptop. Handled before code because a link never
  // carries both.
  //
  // A recovery link is NOT verified here (prompt 111, 14 Dec 2026). Opening the
  // link must not spend it: school mail scanners and link previews open links
  // before the person does, and 53 reset openings in 21 days failed with
  // "Email link is invalid or has expired". The token goes to /auth/reset in the
  // URL fragment (never sent to a server, so never in a log), and the reset page
  // verifies it only when the person presses Update password.
  if (tokenHash && otpType === 'recovery') {
    return NextResponse.redirect(`${origin}/auth/reset#recovery=${encodeURIComponent(tokenHash)}`);
  }
  if (tokenHash && otpType) {
    const { data, error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (!error && data.user) {
      return NextResponse.redirect(await land(data.user));
    }

    // Same reasoning as the code branch below: this route gets hit twice for a
    // single confirmation more often than you would think (mail scanner
    // prefetch, a duplicated navigation, two Vercel instances racing). The
    // first hit consumes the one-time token and mints the session; the second
    // finds it gone. Ask whether we already have a session before showing an
    // error, because an error screen shown to an authenticated user sends them
    // backwards.
    const { data: existing } = await supabase.auth.getUser();
    if (existing.user) {
      await logFailure('otp', {
        errorText: error?.message ?? null,
        shownReason: 'recovered',
        hadSession: true,
      });
      return NextResponse.redirect(await land(existing.user));
    }

    const msg = (error?.message || '').toLowerCase();
    const reason = msg.includes('expire') ? 'expired' : 'invalid';
    await logFailure('otp', { errorText: error?.message ?? null, shownReason: reason });
    return NextResponse.redirect(
      `${origin}/auth/error?reason=${reason}&next=${encodeURIComponent(next)}`,
    );
  }

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      return NextResponse.redirect(await land(data.user));
    }

    // The exchange failed — but that does NOT mean sign-in failed.
    //
    // This route gets hit twice for a single sign-in more often than you'd
    // think (browser/proxy retry, a duplicated navigation, two Vercel
    // instances racing). The first hit consumes the one-time code and mints
    // the session; the second hit finds the flow state already gone and
    // fails with flow_state_not_found. A second OAuth start overwriting the
    // code_verifier cookie produces the same shape via bad_code_verifier.
    // In both cases the visitor is, or is about to be, properly signed in —
    // showing them "this link isn't valid" is a lie that dead-ends them.
    //
    // So: before blaming the link, ask whether we already have a session.
    const { data: existing } = await supabase.auth.getUser();
    if (existing.user) {
      await logFailure('exchange', {
        errorText: error?.message ?? null,
        shownReason: 'recovered',
        hadSession: true,
      });
      return NextResponse.redirect(await land(existing.user));
    }

    const msg = (error?.message || '').toLowerCase();
    // "code verifier not found" / "no valid flow state": the email link was opened in a
    // different browser from the one that asked for it (often the mail app's own browser).
    // Supabase has already verified the address by then, so the person is one log-in away
    // (auth_flow_failures, 16 to 19 Nov 2026: most sign-in dead ends were this).
    const otherBrowser = msg.includes('code verifier') || msg.includes('flow state');
    const reason = otherBrowser ? 'other_browser' : msg.includes('expire') ? 'expired' : 'invalid';
    await logFailure('exchange', { errorText: error?.message ?? null, shownReason: reason });
    return NextResponse.redirect(
      `${origin}/auth/error?reason=${reason}&next=${encodeURIComponent(next)}`,
    );
  }

  // No code and no error param — nothing to exchange.
  await logFailure('missing', { shownReason: 'missing' });
  return NextResponse.redirect(`${origin}/auth/error?reason=missing&next=${encodeURIComponent(next)}`);
}
