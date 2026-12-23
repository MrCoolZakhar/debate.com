'use client';

// Chair invite acceptance page. Auth-gated like /account/conferences — signed-out
// visitors bounce to sign-in and land back here with the token intact since
// it lives in the path, not a query param. Loads the invite via the
// SECURITY DEFINER get_chair_invite RPC (token is the sole credential, so
// this must never leak invite details to the wrong account) and resolves it
// with respond_chair_invite.

import { useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname, useParams } from 'next/navigation';
import Link from 'next/link';
import { Check, X, Gavel } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { reportBlocked } from '@/lib/reportCrash';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import SiteNav from '@/components/SiteNav';
import Loader from '@/components/Loader';
import { Eyebrow, OUTFIT } from '@/app/account/accountUi';
import { NEU, NEU_GRADIENTS, NeuButton, NeuIconDisc } from '@/components/neu';
import { MonogramMedallion } from '@/components/MonogramMedallion';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';

interface InviteData {
  ok: boolean;
  error?: string;
  status?: 'pending' | 'accepted' | 'declined' | 'revoked';
  email?: string;
  conference_name?: string;
  acronym?: string;
  /** Edition year source. A chair may be invited to three editions of the same
   *  series, so a bare acronym is ambiguous — see conferenceAcronymLabel. */
  start_date?: string | null;
  slug?: string;
  committee_name?: string;
}

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  accepted: { title: "You're Already Chairing This Committee", body: 'You accepted this invitation earlier. Nothing else to do.' },
  declined: { title: 'Invitation Declined', body: "You've declined this invitation. If that was a mistake, ask the organizer to send a new one." },
  revoked: { title: 'This Invitation Was Revoked', body: 'The organizer withdrew this invite before it was answered.' },
};

// Forest-and-gold pill, the primary link CTA — same recipe as
// NeuButton's own (non-hover) rendered state, just usable as a <Link>.
const primaryPillStyle: React.CSSProperties = {
  background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
  color: NEU.gold, textDecoration: 'none', fontFamily: OUTFIT, fontWeight: 800,
  boxShadow: `0 4px 10px color-mix(in srgb, ${NEU_GRADIENTS.forest[0]} 30%, transparent), ${NEU.outSm}`,
};

export default function ChairInvitePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { user, session, signOut, loading: authLoading } = useAuth();

  const [invite, setInvite] = useState<InviteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState('');
  // Signed in with another account than the invited one (code wrong_account): offer Sign out.
  const [wrongAccount, setWrongAccount] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // ── Auth gate — preserves the token by redirecting back to this exact path.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/auth/signin?next=${encodeURIComponent(pathname)}`);
    }
  }, [authLoading, user, router, pathname]);

  const load = useCallback(async () => {
    if (!session || !token) return;
    setLoading(true);
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const { data, error: rpcErr } = await supabase.rpc('get_chair_invite', { p_token: token });
    setLoading(false);
    if (rpcErr) { setError(friendlyError(rpcErr, 'Could not load this invite.')); return; }
    setInvite(data as InviteData);
  }, [session, token]);

  useEffect(() => {
    if (authLoading || !user) return;
    void Promise.resolve().then(() => load());
  }, [authLoading, user, load]);

  async function respond(accept: boolean) {
    if (!session || !token) return;
    setResponding(accept ? 'accept' : 'decline');
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const { data, error: rpcErr } = await supabase.rpc('respond_chair_invite', { p_token: token, p_accept: accept });
    setResponding(null);
    const result = data as { ok: boolean; error?: string; code?: string } | null;
    // Both failure branches are the SAME event, so they share ONE report — a
    // transport error and an ok:false both mean the invite was not answered.
    // Only ACCEPT is reported: the chair is locked out of a conference they
    // were invited to and has no other way to tell anyone. A failed decline
    // loses nothing, so it stays an inline message.
    if (rpcErr || !result?.ok) {
      // "This invite was already accepted / declined / revoked." is an expected
      // outcome (27 Sep 2026: it filled the error reports), shown as written and
      // never reported.
      const alreadyAnswered = !rpcErr && /^This invite was already /.test(result?.error ?? '');
      // Another account than the invited one: expected, never reported; the person signs out and in.
      const wrong = !rpcErr && result?.code === 'wrong_account';
      setWrongAccount(wrong);
      if (accept && !alreadyAnswered && !wrong) {
        reportBlocked('accept chair invite', rpcErr ?? new Error(result?.error ?? 'rpc returned ok:false'), {
          conferenceSlug: invite?.slug ?? null,
          inviteStatus: invite?.status ?? null,
        });
      }
      setError(rpcErr ? friendlyError(rpcErr, 'Could not respond to this invite. Try again.') : plainOrFallback(result?.error, 'Could not respond to this invite. Try again.'));
      return;
    }

    if (accept) {
      router.push('/account/conferences?tab=chair&chairInvite=accepted');
    } else {
      setInvite(prev => (prev ? { ...prev, status: 'declined' } : prev));
    }
  }

  if (authLoading || !user || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: NEU.base }}>
        <Loader size={72} label="Loading invitation" />
      </div>
    );
  }

  const failed = !invite || !invite.ok;
  const resolvedCopy = invite?.status && invite.status !== 'pending' ? STATUS_COPY[invite.status] : null;
  // The acronym with its edition year. A chair invited to LIMUN needs to know
  // WHICH LIMUN; the bare acronym is the same string every year.
  const acronymLabel = conferenceAcronymLabel({ acronym: invite?.acronym ?? null, start_date: invite?.start_date ?? null });

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: NEU.base }}>
      <SiteNav />
      <div className="relative z-10 flex-1 px-4 sm:px-6 py-10 sm:py-14 flex items-start justify-center">
        <div
          className="w-full rounded-[24px] px-6 sm:px-8 py-8 sm:py-10"
          style={{
            maxWidth: 460,
            backgroundColor: NEU.surface,
            boxShadow: `${NEU.out}, 0 24px 60px rgba(27,56,40,0.28)`,
          }}
        >
          {failed ? (
            <>
              <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Gavel} size={52} style={{ marginBottom: 20 }} />
              <Eyebrow>Chair Invite</Eyebrow>
              <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                {!invite && error ? 'Invite Not Opened' : 'Invite Not Found'}
              </h1>
              <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
                {invite?.error
                  ? plainOrFallback(invite.error, "This invite link isn't valid. It may have been mistyped or removed.")
                  : error || "This invite link isn't valid. It may have been mistyped or removed."}
              </p>
              {!invite && error ? (
                <button type="button" onClick={() => { void load(); }} className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none" style={{ ...primaryPillStyle, border: 'none', cursor: 'pointer' }}>
                  Try again
                </button>
              ) : (
                <Link href="/account/conferences" className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none" style={primaryPillStyle}>
                  Go to my conferences
                </Link>
              )}
            </>
          ) : resolvedCopy ? (
            <>
              <MonogramMedallion text={invite!.acronym || invite!.conference_name || '?'} isCrisis={false} size={52} />
              <div className="mt-5">
                <Eyebrow>{acronymLabel || invite!.acronym}</Eyebrow>
                <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                  {resolvedCopy.title}
                </h1>
                <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
                  {resolvedCopy.body}
                </p>
                <Link href="/account/conferences?tab=chair" className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none" style={primaryPillStyle}>
                  Go to my conferences
                </Link>
              </div>
            </>
          ) : (
            <>
              <MonogramMedallion text={invite!.acronym || invite!.conference_name || '?'} isCrisis={false} size={52} />
              <div className="mt-5">
                <Eyebrow>{acronymLabel || invite!.acronym}</Eyebrow>
                <h1 className="font-black text-xl mt-2 mb-1.5" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
                  Chair {invite!.committee_name}
                </h1>
                <p className="text-sm mb-6" style={{ color: '#6B5F52', fontFamily: OUTFIT, lineHeight: 1.55 }}>
                  You&apos;ve been invited to chair <strong style={{ color: NEU.ink }}>{invite!.committee_name}</strong> at{' '}
                  <strong style={{ color: NEU.ink }}>{invite!.conference_name}</strong>. Accepting adds this conference to your Gavelling account.
                </p>

                {error && (
                  <p className="text-xs mb-4 rounded-lg px-3 py-2" style={{ color: '#8B2020', fontFamily: OUTFIT, backgroundColor: 'rgba(139,32,32,0.07)', border: '1px solid rgba(139,32,32,0.25)' }}>
                    {error}
                  </p>
                )}
                {wrongAccount && (
                  <div className="mb-4">
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={async () => {
                        if (signingOut) return;
                        setSigningOut(true);
                        // The page's own auth gate then asks for sign-in and comes back to this invite.
                        try { await signOut(); } finally { setSigningOut(false); }
                      }}
                      className="rounded-full px-5 py-2.5 font-bold text-sm focus:outline-none"
                      style={{ border: '1.5px solid rgba(27,56,40,0.35)', background: '#FFFFFF', color: NEU.ink, fontFamily: OUTFIT, cursor: signingOut ? 'default' : 'pointer' }}
                    >
                      {signingOut ? 'Signing out' : 'Sign out'}
                    </button>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    onClick={() => respond(false)}
                    disabled={responding !== null}
                    className="flex-1 rounded-full py-3 sm:py-2.5 font-bold text-sm focus:outline-none flex items-center justify-center gap-2"
                    style={{
                      border: 'none', color: NEU.ink, backgroundColor: NEU.surface,
                      boxShadow: responding !== null ? 'none' : NEU.outSm,
                      fontFamily: OUTFIT, cursor: responding !== null ? 'default' : 'pointer',
                    }}
                  >
                    <X size={14} /> {responding === 'decline' ? 'Declining…' : 'Decline'}
                  </button>
                  <NeuButton icon={Check} onClick={() => respond(true)} disabled={responding !== null} style={{ flex: 1 }}>
                    {responding === 'accept' ? 'Accepting…' : 'Accept'}
                  </NeuButton>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
