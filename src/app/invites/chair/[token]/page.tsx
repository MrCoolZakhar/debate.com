'use client';

// Chair invite: /invites/chair/[token]. The token in the path is the credential:
// get_chair_invite reads it signed out, so the card shows before anyone logs in, and
// respond_chair_invite answers it on the signed-in account. Drawn by InviteCard.

import { useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname, useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, supabaseAuthClient } from '@/lib/supabase-auth';
import { openAuth } from '@/lib/authModal';
import { reportBlocked } from '@/lib/reportCrash';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import InviteCard, { InviteLoading, conferenceLine, useInviteConference, useSwitchAccount } from '@/components/invites/InviteCard';

interface InviteData {
  ok: boolean;
  error?: string;
  status?: 'pending' | 'accepted' | 'declined' | 'revoked';
  email?: string;
  conference_name?: string;
  slug?: string;
  committee_name?: string;
}

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  accepted: { title: 'You Already Chair This Committee', body: 'You accepted this invitation earlier. Nothing else to do.' },
  declined: { title: 'Invitation Declined', body: 'If that was a mistake, ask the organiser to send a new one.' },
  revoked: { title: 'This Invitation Was Withdrawn', body: 'The organiser withdrew it before it was answered.' },
};

const NOT_VALID = "This invite link isn't valid. It may have been mistyped or removed.";

export default function ChairInvitePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { user, session, loading: authLoading } = useAuth();

  const [invite, setInvite] = useState<InviteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState('');
  // The account the server refused (code wrong_account), so the card clears by itself once another one signs in.
  const [wrongFor, setWrongFor] = useState<string | null>(null);
  const { switching, switchAccount } = useSwitchAccount(pathname, invite?.email);
  const conference = useInviteConference(invite?.slug);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    const { data, error: rpcErr } = await supabaseAuthClient.rpc('get_chair_invite', { p_token: token });
    setLoading(false);
    // 22P02: the token was cut off when the link was copied.
    if (rpcErr?.code === '22P02') { setInvite({ ok: false }); return; }
    if (rpcErr) { setError(friendlyError(rpcErr, 'Could not load this invite.')); return; }
    setInvite(data as InviteData);
  }, [token]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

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
      setWrongFor(wrong ? user?.id ?? null : null);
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

  if (authLoading || loading || conference === undefined) return <InviteLoading />;

  if (!invite) {
    return <InviteCard conference={null} title="Invite Not Opened" line={error || 'Could not load this invite.'} primary={{ label: 'Try again', onClick: () => { void load(); } }} />;
  }
  if (!invite.ok) {
    return <InviteCard conference={null} title="Invite Not Found" line={plainOrFallback(invite.error, NOT_VALID)} primary={{ label: 'Go to my conferences', href: '/account/conferences' }} />;
  }

  const closed = invite.status && invite.status !== 'pending' ? STATUS_COPY[invite.status] : null;
  if (closed) {
    return <InviteCard conference={conference} title={closed.title} line={closed.body} primary={{ label: 'Go to my conferences', href: '/account/conferences?tab=chair' }} />;
  }

  const line = conferenceLine(conference, invite.conference_name);
  const title = `Chair ${invite.committee_name}`;
  if (!user) {
    return (
      <InviteCard
        conference={conference} title={title} line={line}
        primary={{ label: 'Log in or sign up to accept', onClick: () => openAuth({ next: pathname, email: invite.email || undefined }) }}
      />
    );
  }
  const wrong = wrongFor === user.id;
  return (
    <InviteCard
      conference={conference} title={title} line={line} error={error}
      primary={wrong
        ? { label: switching ? 'Signing out…' : 'Switch account', onClick: () => { setError(''); void switchAccount(); }, disabled: switching }
        : { label: responding === 'accept' ? 'Accepting…' : 'Accept', onClick: () => { void respond(true); }, disabled: responding !== null }}
      secondary={wrong ? undefined : { label: responding === 'decline' ? 'Declining…' : 'Decline', onClick: () => { void respond(false); }, disabled: responding !== null }}
      account={wrong ? undefined : { email: user.email ?? '', switching, onSwitch: () => { setError(''); void switchAccount(); } }}
    />
  );
}
