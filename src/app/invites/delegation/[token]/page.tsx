'use client';

// Delegation invite landing: /invites/delegation/[token]
//
// A head delegate or faculty advisor shares this link with "Copy invite link"
// on the delegation card of the conference page.
//
//  1. Signed out: the token is resolved anonymously (`resolve_delegation_invite`)
//     so the page can say which delegation and conference it is for, and the
//     sign-in pop-up opens (openAuth) with this page as `next`. After signing in
//     or up the visitor comes straight back here and step 2 runs.
//  2. Signed in: `delegation_join_via_invite(p_token, p_confirm_move)` decides.
//       apply          no application at that conference yet: go to the delegate
//                      application, delegation filled in
//                      (/conferences/<slug>/apply?role=delegate&delegation=<id>
//                      &delegationInvite=<token>; the slug is the conference's
//                      CURRENT slug, from the database)
//       joined         their existing application was added to the delegation
//       already        they are already in it
//       confirm_move   they are a delegate of ANOTHER delegation: say so, name any
//                      block place they would give up, and move only on a press
//       leader / role  a head delegate, faculty advisor, chair or observer is never
//                      moved by a link; they are told who can do it

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient, supabaseAuthClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { isAuthModalOpen, openAuth } from '@/lib/authModal';
import InviteCard, { InviteLoading, conferenceLine, useInviteConference, useSwitchAccount } from '@/components/invites/InviteCard';

interface JoinResult {
  ok: boolean;
  reason?: 'invalid' | 'signin' | 'confirm_move' | 'leader' | 'role';
  action?: 'apply' | 'joined' | 'already';
  error?: string;
  society_id?: string;
  society_name?: string;
  conference_name?: string;
  slug?: string;
  role?: string;
  other_name?: string | null;
  seat?: string | null;
  moved_from?: string | null;
  released_seat?: string | null;
}

type View =
  | { kind: 'loading' }
  | { kind: 'signin'; r: JoinResult }
  | { kind: 'invalid'; message: string }
  | { kind: 'joined'; r: JoinResult }
  | { kind: 'already'; r: JoinResult }
  | { kind: 'confirm_move'; r: JoinResult }
  | { kind: 'blocked'; r: JoinResult }
  | { kind: 'error'; message: string };

// Any failure that is not a known outcome: one plain sentence, never a database
// message (27 Sep 2026). friendlyError still reports the fault behind it.
const COULD_NOT_OPEN = 'We could not open this invite. Try again, or ask the person who sent it for a new link.';

const ROLE_WORD: Record<string, string> = {
  'head-delegate': 'head delegate', 'faculty-advisor': 'faculty advisor', chair: 'chair', observer: 'observer',
};

function applyUrl(r: JoinResult, token: string): string {
  const p = new URLSearchParams({ role: 'delegate' });
  if (r.society_id) p.set('delegation', r.society_id);
  p.set('delegationInvite', token);
  return `/conferences/${r.slug}/apply?${p.toString()}`;
}

export default function DelegationInvitePage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = (Array.isArray(params.token) ? params.token[0] : params.token) ?? '';
  const { user, session, loading: authLoading } = useAuth();
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  // Keyed on whether someone is signed in, never on the token: the client is
  // fetched fresh at call time.
  const accessToken = session ? 'signed-in' : null;
  const userId = user?.id ?? null;

  const run = useCallback(async (confirmMove: boolean) => {
    if (!token) { setView({ kind: 'invalid', message: 'This invite link is missing its code.' }); return; }

    if (!userId || !accessToken) {
      const { data, error } = await supabaseAuthClient.rpc('resolve_delegation_invite', { p_token: token });
      const r = data as JoinResult | null;
      if (error) { friendlyError(error, COULD_NOT_OPEN); setView({ kind: 'error', message: COULD_NOT_OPEN }); return; }
      if (!r?.ok) { setView({ kind: 'invalid', message: plainOrFallback(r?.error, 'This invite link is not valid.') }); return; }
      setView({ kind: 'signin', r: { ...r, conference_name: r.conference_name } });
      // Not on top of itself: "Switch account" has already opened it.
      if (!isAuthModalOpen()) openAuth({ next: `/invites/delegation/${encodeURIComponent(token)}`, apply: true });
      return;
    }

    const client = await getFreshAuthedClient();
    if (!client) { setView({ kind: 'error', message: 'Your session has expired. Please sign in again.' }); return; }
    const { data, error } = await client.rpc('delegation_join_via_invite', { p_token: token, p_confirm_move: confirmMove });
    if (error) { friendlyError(error, COULD_NOT_OPEN); setView({ kind: 'error', message: COULD_NOT_OPEN }); return; }
    const r = data as JoinResult | null;
    if (!r) { setView({ kind: 'error', message: COULD_NOT_OPEN }); return; }
    if (r.ok && r.action === 'apply') { router.replace(applyUrl(r, token)); return; }
    if (r.ok && r.action === 'joined') { setView({ kind: 'joined', r }); return; }
    if (r.ok && r.action === 'already') { setView({ kind: 'already', r }); return; }
    if (r.reason === 'invalid') { setView({ kind: 'invalid', message: plainOrFallback(r.error, 'This invite link is not valid.') }); return; }
    if (r.reason === 'confirm_move') { setView({ kind: 'confirm_move', r }); return; }
    if (r.reason === 'leader' || r.reason === 'role') { setView({ kind: 'blocked', r }); return; }
    setView({ kind: 'error', message: COULD_NOT_OPEN });
  }, [token, userId, accessToken, router]);

  useEffect(() => {
    if (authLoading) return;
    void Promise.resolve().then(() => run(false));
  }, [authLoading, run]);

  const slug = 'r' in view ? view.r.slug : null;
  const conference = useInviteConference(slug);
  const { switching, switchAccount } = useSwitchAccount(`/invites/delegation/${encodeURIComponent(token)}`);

  if (view.kind === 'loading' || conference === undefined) return <InviteLoading />;

  const account = user ? { email: user.email ?? '', switching, onSwitch: () => { void switchAccount(); } } : undefined;

  if (view.kind === 'invalid') {
    return (
      <InviteCard
        conference={null}
        title={/expired/i.test(view.message) ? 'This Invite Has Expired' : 'This Invite Is Not Valid'}
        line="Ask your head delegate for a new link"
        primary={{ label: 'Browse conferences', href: '/conferences/explore' }}
      />
    );
  }
  if (view.kind === 'error') {
    return (
      <InviteCard
        conference={null} title="Something Went Wrong" line={view.message}
        primary={{ label: 'Try again', onClick: () => { setView({ kind: 'loading' }); void run(false); } }}
      />
    );
  }

  const { r } = view;
  const society = r.society_name ?? 'this delegation';
  const confName = conference?.acronym?.trim() || r.conference_name || 'the conference';
  const line = conferenceLine(conference, r.conference_name);
  const toConference = { label: 'Go to the conference', href: `/conferences/${r.slug}` };

  switch (view.kind) {
    case 'signin':
      return (
        <InviteCard
          conference={conference} title={`Join ${r.society_name ?? 'This Delegation'}`} line={line}
          primary={{ label: 'Log in or sign up to join', onClick: () => openAuth({ next: `/invites/delegation/${encodeURIComponent(token)}`, apply: true }) }}
        >
          You apply as a delegate of {society}. If you already applied, you are added to it.
        </InviteCard>
      );
    case 'joined':
      return (
        <InviteCard conference={conference} title={`You Joined ${society}`} line={line} primary={toConference}>
          Your application is now part of {society}.
          {r.moved_from ? <> You left {r.moved_from}.</> : null}
          {r.released_seat ? <> Your allocation in {r.released_seat} went back to {r.moved_from}.</> : null}
        </InviteCard>
      );
    case 'already':
      return (
        <InviteCard conference={conference} title={`You Are Already in ${society}`} line={line} primary={toConference} account={account}>
          Nothing to do. Your application is already part of this delegation.
        </InviteCard>
      );
    case 'confirm_move':
      return (
        <InviteCard
          conference={conference} title={`Move to ${society}?`} line={line} account={account}
          primary={{ label: busy ? 'Moving…' : `Move to ${society}`, disabled: busy, onClick: () => { setBusy(true); void run(true).finally(() => setBusy(false)); } }}
          secondary={{ label: 'Stay where I am', href: `/conferences/${r.slug}` }}
        >
          You applied with {r.other_name}. Moving takes your application out of {r.other_name} and puts it in {society}.
          {r.seat ? <> Your allocation in {r.seat} belongs to {r.other_name} and goes back to them.</> : null}
        </InviteCard>
      );
    case 'blocked': {
      const role = ROLE_WORD[r.role ?? ''] ?? r.role ?? 'participant';
      const leader = r.reason === 'leader';
      return (
        <InviteCard
          conference={conference} line={line} primary={toConference} account={account}
          title={leader ? "You're a Leader in Another Delegation" : 'This Link Cannot Move You'}
        >
          {leader
            ? <>You applied to {confName} as {role} of {r.other_name ?? 'another delegation'}. Delegation leaders cannot switch delegations with a link. Ask the organiser if you need to change delegations.</>
            : <>You applied to {confName} as a {role}, and delegations are for delegates. Ask the organiser if you need to change.</>}
        </InviteCard>
      );
    }
  }
}
