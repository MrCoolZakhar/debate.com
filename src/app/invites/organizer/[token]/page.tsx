'use client';

// Organiser (secretariat) invite: /invites/organizer/[token]. get_organizer_invite
// answers signed-in people only, so a cold visitor is asked to log in first and comes
// back here. respond_organizer_invite adds them to the team and returns the slug, so
// accepting lands on /manage/[slug]. Drawn by InviteCard.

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
}

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  accepted: { title: "You're Already on This Team", body: 'You accepted this invitation earlier. Nothing else to do.' },
  declined: { title: 'Invitation Declined', body: 'If that was a mistake, ask the organiser to send a new one.' },
  revoked: { title: 'This Invitation Was Withdrawn', body: 'The organiser withdrew it before it was answered.' },
};

const NOT_VALID = 'The organiser may have removed this invite, or the link was cut off when it was copied. Open the full link from your email again, or ask them for a new one.';

export default function OrganizerInvitePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { user, session, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [invite, setInvite] = useState<InviteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState('');

  // The invite is keyed to an email address and the server refuses any other account.
  // Both addresses are known here, so the mismatch is said before the press, never after.
  const inviteEmail = invite?.email?.trim() ?? '';
  const accountEmail = user?.email?.trim() ?? '';
  const emailMismatch =
    inviteEmail !== '' && accountEmail !== '' &&
    inviteEmail.toLowerCase() !== accountEmail.toLowerCase();
  const { switching, switchAccount } = useSwitchAccount(pathname, inviteEmail);
  const conference = useInviteConference(invite?.slug);

  const load = useCallback(async () => {
    if (!userId || !token) return;
    setLoading(true);
    setError('');
    const { data, error: rpcErr } = await supabaseAuthClient.rpc('get_organizer_invite', { p_token: token });
    setLoading(false);
    // 22P02: the token was cut off when the link was copied.
    if (rpcErr?.code === '22P02') { setInvite({ ok: false }); return; }
    if (rpcErr) { setError(friendlyError(rpcErr, 'Could not load this invite.')); return; }
    setInvite(data as InviteData);
  }, [userId, token]);

  useEffect(() => {
    if (authLoading) return;
    void Promise.resolve().then(() => load());
  }, [authLoading, load]);

  async function respond(accept: boolean) {
    if (!session || !token) return;
    setResponding(accept ? 'accept' : 'decline');
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const { data, error: rpcErr } = await supabase.rpc('respond_organizer_invite', { p_token: token, p_accept: accept });
    setResponding(null);
    const result = data as { ok: boolean; error?: string; slug?: string } | null;
    // One report for both failure branches — see the chair invite page for the
    // reasoning. Accept only: a failed decline costs nobody their access.
    if (rpcErr || !result?.ok) {
      // The wrong-account case is handled before the button is ever offered,
      // so if it still comes back it is a race (the invite was re-issued to
      // another address while this page was open), not a platform fault.
      // Alerting on it would page us about a user typing the wrong login.
      const wrongAccount = !rpcErr && !!result?.error && /Sign in with that email|different account/i.test(result.error);
      if (accept && !wrongAccount) {
        reportBlocked('accept organizer invite', rpcErr ?? new Error(result?.error ?? 'rpc returned ok:false'), {
          conferenceSlug: invite?.slug ?? null,
          inviteStatus: invite?.status ?? null,
        });
      }
      setError(rpcErr ? friendlyError(rpcErr, 'Could not respond to this invite. Try again.') : plainOrFallback(result?.error, 'Could not respond to this invite. Try again.'));
      return;
    }

    if (accept) {
      router.push(`/manage/${result.slug ?? invite?.slug ?? ''}?organizerInvite=accepted`);
    } else {
      setInvite(prev => (prev ? { ...prev, status: 'declined' } : prev));
    }
  }

  if (authLoading || (user && loading) || conference === undefined) return <InviteLoading />;

  if (!user) {
    // After "Switch account" the invite is still in hand, so the address it was sent to can be named.
    return (
      <InviteCard
        conference={conference}
        title="Join an Organising Team"
        line={inviteEmail ? <>Log in or sign up as <b>{inviteEmail}</b> to accept this invite</> : 'Log in or sign up with the email address this invite was sent to'}
        primary={{ label: 'Log in or sign up', onClick: () => openAuth({ next: pathname, email: inviteEmail || undefined }) }}
      />
    );
  }

  if (!invite) {
    return <InviteCard conference={null} title="Invite Not Opened" line={error || 'Could not load this invite.'} primary={{ label: 'Try again', onClick: () => { void load(); } }} />;
  }
  if (!invite.ok) {
    return <InviteCard conference={null} title="This Link Doesn't Work" line={NOT_VALID} primary={{ label: 'My conferences', href: '/account/conferences' }} />;
  }

  // Accepted by another account: never tell this one the place is theirs.
  if (invite.status === 'accepted' && emailMismatch) {
    return (
      <InviteCard
        conference={conference} title="This Invitation Has Been Used"
        line="Someone already accepted it with another account. If that was you, switch to that account."
        primary={{ label: switching ? 'Signing out…' : 'Switch account', onClick: () => { void switchAccount(); }, disabled: switching }}
        secondary={{ label: 'My conferences', href: '/account/conferences' }}
      />
    );
  }

  const closed = invite.status && invite.status !== 'pending' ? STATUS_COPY[invite.status] : null;
  if (closed) {
    return <InviteCard conference={conference} title={closed.title} line={closed.body} primary={{ label: 'Go to my conferences', href: '/account/conferences' }} />;
  }

  const title = 'Join the Organising Team';
  const line = conferenceLine(conference, invite.conference_name);
  // No Accept and no Decline on the wrong account: the server refuses both, and it is not theirs to answer.
  if (emailMismatch) {
    return (
      <InviteCard
        conference={conference} title={title} line={line}
        primary={{ label: switching ? 'Signing out…' : 'Switch account', onClick: () => { void switchAccount(); }, disabled: switching }}
      >
        This invite is for <b>{inviteEmail}</b>. You are signed in as <b>{accountEmail}</b>.
      </InviteCard>
    );
  }
  return (
    <InviteCard
      conference={conference} title={title} line={line} error={error}
      primary={{ label: responding === 'accept' ? 'Accepting…' : 'Accept', onClick: () => { void respond(true); }, disabled: responding !== null }}
      secondary={{ label: responding === 'decline' ? 'Declining…' : 'Decline', onClick: () => { void respond(false); }, disabled: responding !== null }}
      account={{ email: accountEmail, switching, onSwitch: () => { void switchAccount(); } }}
    />
  );
}
