'use client';

import { useEffect, useMemo, useState } from 'react';
import { createAuthClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import Loader from '@/components/Loader';
import {
  AuthLayout,
  CardHeading,
  CheckMark,
  ErrorBanner,
  NoticeScreen,
  OUTFIT,
  PasswordField,
  PrimaryButton,
  PrimaryLinkButton,
} from '../authUi';

/**
 * /auth/reset: landing page for the password-recovery email link.
 * A token_hash recovery link (prompt 111) arrives here UNSPENT: /auth/callback
 * passes the token in the URL fragment (#recovery=<token>) instead of verifying
 * it, because mail scanners and link previews open links before the person does.
 * The token is verified only when the person presses Update password, then the
 * new password is saved with updateUser. Older links (a code exchange or the
 * implicit hash flow) still arrive with the session already established.
 */
export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  // The unspent recovery token from the fragment; while it is set the form shows
  // and the submit verifies it first, whatever onAuthStateChange reports.
  const [linkToken, setLinkToken] = useState<string | null>(null);

  const supabase = useMemo(() => createAuthClient(), []);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const m = /(?:^#|&)recovery=([^&]+)/.exec(window.location.hash);
      if (m) {
        try { setLinkToken(decodeURIComponent(m[1])); } catch { /* a broken token reads as no token */ }
      }
      setHasSession(!!data.session);
    });
    // Recovery links using the implicit (hash-fragment) flow establish the
    // session slightly after load, so listen to avoid a false negative. A
    // SIGNED_IN here never hides the form or skips the verify step: the form
    // shows while linkToken is set, and handleSubmit verifies it whenever it is.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setHasSession(true);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords don’t match.');
      return;
    }
    setLoading(true);
    if (linkToken) {
      const { error: otpError } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: linkToken });
      setLinkToken(null);
      replaceUrlInPlace(window.location.pathname + window.location.search);
      if (otpError) {
        // Never go on to updateUser: a session this browser already holds may
        // belong to a different account.
        setHasSession(false);
        setLoading(false);
        void (async () => {
          try {
            await supabase.rpc('log_auth_flow_failure', {
              p_stage: 'otp',
              p_error_text: otpError.message,
              p_shown_reason: 'expired',
              p_had_session: false,
              p_next_path: '/auth/reset',
              p_user_agent: navigator.userAgent,
            });
          } catch { /* instrumentation never breaks the reset */ }
        })();
        return;
      }
      setHasSession(true);
    }
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      setError(friendlyError(error, "Couldn't update your password. Please try again."));
      return;
    }
    setDone(true);
  }

  return (
    <AuthLayout
      eyebrow="Model UN, run properly"
      headline="Set a new password."
      sub="Pick something strong, then you're straight back into your conferences."
    >
      {done ? (
        <NoticeScreen
          icon={<CheckMark size={26} />}
          title="Password updated"
          action={
            <div style={{ marginTop: 24 }}>
              <PrimaryLinkButton href="/">CONTINUE TO GAVELLING</PrimaryLinkButton>
            </div>
          }
        >
          You&apos;re signed in and ready to go.
        </NoticeScreen>
      ) : hasSession === null && !linkToken ? (
        // Still establishing (or failing to establish) the recovery session.
        // Show a neutral checking state rather than flashing the form for a
        // link that may have already expired.
        <div className="py-10 flex flex-col items-center justify-center gap-3">
          <Loader size={40} label="Checking your reset link" />
          <p className="text-sm" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>Checking your reset link…</p>
        </div>
      ) : hasSession === false && !linkToken ? (
        <NoticeScreen
          icon={
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1B3828" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <line x1="12" y1="7" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12" y2="17" />
            </svg>
          }
          title="This reset link has expired"
          action={<PrimaryLinkButton href="/auth/forgot">REQUEST A NEW LINK</PrimaryLinkButton>}
        >
          Password reset links only work once and expire quickly. Request a fresh one and we&apos;ll email it straight over.
        </NoticeScreen>
      ) : (
        <>
          <CardHeading title="Choose a new password" sub="Minimum 8 characters." />

          {error && <ErrorBanner>{error}</ErrorBanner>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <PasswordField
              label="New password"
              value={password}
              onChange={setPassword}
              placeholder="Min. 8 characters"
              minLength={8}
              autoComplete="new-password"
            />
            <PasswordField
              label="Confirm new password"
              value={confirm}
              onChange={setConfirm}
              placeholder="Repeat your new password"
              minLength={8}
              autoComplete="new-password"
            />
            <PrimaryButton loading={loading} loadingText="UPDATING...">
              UPDATE PASSWORD
            </PrimaryButton>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
