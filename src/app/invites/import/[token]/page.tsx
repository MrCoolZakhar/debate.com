'use client';

// Imported delegate claim landing — /invites/import/[token]
//
// An imported applicant (roster uploaded by an organizer, no account yet)
// receives a personal link to this page in their invitation email. Unlike the
// delegation invite (which redirects immediately), this page shows a real
// landing first: it names the conference and their allocation, and offers one button.
//
// Flow:
//  1. Resolve the token via the anon-callable `get_import_invite` RPC. The
//     token is the sole credential and lives in the path.
//  2. Signed out: one button opens the log in or sign up pop-up, which comes back
//     here to claim.
//  3. Signed in: "Claim my place" calls `claim_import_invite`, which
//     attaches the application + allocations to the caller, then we land them
//     on the conference role view.
//  4. (21 Dec 2026) A used link still resolves: its card says the place is
//     already theirs (`yours`), or which account joined (masked) and what to
//     do about it. A broken link, one no registration has any more, says it
//     was removed or cut off when copied. Neither is ever "not found".
//  5. (27 Sep 2026) A claimant who already holds a place of the same role at
//     this conference on this account (the organiser imported them under
//     another email) gets the server's own sentence (reason 'duplicate') and
//     "Open my dashboard", as a normal outcome: never an error style, never
//     reported. Any other failure is ONE plain sentence, never a database
//     message, and is still reported.

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { useAuth } from '@/components/AuthProvider';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { reportBlocked } from '@/lib/reportCrash';
import { openAuth } from '@/lib/authModal';
import InviteCard, { InviteLoading, useSwitchAccount } from '@/components/invites/InviteCard';
import { formatConferenceDates } from '@/lib/conferenceDates';

const COULD_NOT_OPEN = 'We could not open this invite. Try again, or ask the person who sent it for a new link.';

interface InviteConference {
  slug: string;
  acronym: string;
  full_name: string;
  logo_url: string | null;
  banner_url: string | null;
  start_date: string | null;
  end_date: string | null;
  dates_tbd: boolean;
  city: string;
  country: string;
  is_public: boolean;
  status: string;
}

interface InviteAllocation {
  committee: string;
  abbreviation: string | null;
  country_name: string;
  country_code: string;
}

interface ImportInvite {
  ok: boolean;
  reason?: string;
  claimed?: boolean;
  /** The signed-in caller is the account that joined with this link. */
  yours?: boolean;
  /** The account that joined, masked (m***@gmail.com), or null. */
  claimed_email_masked?: string | null;
  invited_name?: string | null;
  invited_email_masked?: string | null;
  role?: string;
  application_status?: string;
  conference?: InviteConference;
  allocation?: InviteAllocation | null;
}

const ROLE_WORD: Record<string, string> = {
  delegate: 'Delegate', 'head-delegate': 'Head delegate', 'faculty-advisor': 'Faculty advisor', chair: 'Chair', observer: 'Observer',
};

export default function ImportInvitePage() {
  const router = useRouter();
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const { user, loading: authLoading } = useAuth();

  const [state, setState] = useState<'loading' | 'invalid' | 'claimed' | 'open' | 'error' | 'duplicate'>('loading');
  // reason 'duplicate': the server's sentence and where their own place lives.
  const [duplicate, setDuplicate] = useState<{ message: string; href: string } | null>(null);
  const [invite, setInvite] = useState<ImportInvite | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');

  const nextPath = `/invites/import/${token}`;

  const resolve = useCallback(async () => {
    if (!token) { setState('invalid'); return; }
    const { data, error } = await supabaseAuthClient.rpc('get_import_invite', { p_token: token });
    const result = (data ?? null) as ImportInvite | null;
    // A link cut off when it was copied is not an id at all: the same card as a link nobody has any more, not "try again".
    if (error?.code === '22P02') { setState('invalid'); return; }
    if (error) {
      // The lookup itself failed (not "no such invite"): a real fault.
      reportBlocked('open imported registration', error);
      setState('error');
      return;
    }
    if (!result || !result.ok) { setState('invalid'); return; }
    setInvite(result);
    setState(result.claimed ? 'claimed' : 'open');
  }, [token]);

  useEffect(() => {
    // Wait for auth to settle so the CTA renders the right variant, but the
    // resolve RPC is anon-safe either way.
    if (authLoading) return;
    // Again when the signed-in person changes, so `yours` is right after they log in here.
    void Promise.resolve().then(() => resolve());
  }, [authLoading, resolve, user?.id]);

  async function handleClaim() {
    if (claiming) return;
    setClaiming(true);
    setClaimError('');
    const { data, error } = await supabaseAuthClient.rpc('claim_import_invite', { p_token: token });
    const result = (data ?? null) as { ok: boolean; reason?: string; slug?: string; role?: string; message?: string } | null;
    if (error || !result) {
      setClaiming(false);
      // An imported delegate cannot get into the conference they were
      // registered for, and this page is the only door they have.
      reportBlocked('claim imported registration', error ?? new Error('claim rpc returned no result'));
      setClaimError(COULD_NOT_OPEN);
      return;
    }
    if (result.ok && result.slug) {
      refreshCreditsEverywhere();
      router.replace(`/conferences/${result.slug}/role`);
      return;
    }
    if (result.reason === 'duplicate' && result.slug) {
      // They already hold this role at this conference on this account. A
      // normal outcome: the server's sentence, and the way to their own place.
      setClaiming(false);
      const role = result.role || invite?.role || 'delegate';
      const message = typeof result.message === 'string' && result.message.length > 0 && result.message.length <= 240
        ? result.message
        : 'You already have a place at this conference on this account, so there is nothing to claim. Open your dashboard to see it.';
      setDuplicate({ message, href: `/conferences/${result.slug}/role/${role}` });
      setState('duplicate');
      return;
    }
    if (result.reason === 'claimed') {
      // Claimed by ANOTHER account (the server answers ok for the caller's own
      // claim). Expected, not reported. Read again, so the card can say which.
      await resolve();
      setClaiming(false);
      return;
    }
    if (result.reason === 'auth_required') {
      router.replace(`/auth/signin?next=${encodeURIComponent(nextPath)}`);
      return;
    }
    // Everything above this line is a NORMAL outcome — claimed already, or a
    // bounce through sign-in — and is deliberately not reported. Reaching here
    // means get_import_invite said the invite was open and the claim still
    // refused, which is a real fault.
    setClaiming(false);
    reportBlocked('claim imported registration', new Error(`claim refused: ${result.reason ?? 'no reason'}`), {
      reason: result.reason ?? null,
    });
    setClaimError(COULD_NOT_OPEN);
  }

  const { switching, switchAccount } = useSwitchAccount(nextPath);

  if (state === 'loading' || authLoading) return <InviteLoading />;

  const conf = invite?.conference ?? null;

  if (state === 'error') {
    return (
      <InviteCard
        conference={null} title="Invitation Not Opened" line={COULD_NOT_OPEN}
        primary={{ label: 'Try again', onClick: () => { setState('loading'); void resolve(); } }}
      />
    );
  }

  if (state === 'invalid' || !invite || !conf) {
    return (
      <InviteCard
        conference={null} title="This Link Doesn't Work"
        line="The organisers may have removed your registration, or the link was cut off when it was copied. Open the full link from your email again, or ask them for a new one."
        primary={user ? { label: 'My conferences', href: '/account/conferences' } : { label: 'Browse conferences', href: '/conferences/explore' }}
      />
    );
  }

  const account = user ? { email: user.email ?? '', switching, onSwitch: () => { setClaimError(''); void switchAccount(); } } : undefined;

  if (state === 'duplicate' && duplicate) {
    return (
      <InviteCard
        conference={conf} title="You Already Have a Place" line={duplicate.message} account={account}
        primary={{ label: 'Open my dashboard', href: duplicate.href }}
      />
    );
  }

  const acr = conf.acronym || conf.full_name || 'this conference';

  if (state === 'claimed') {
    if (user && invite.yours === true) {
      return (
        <InviteCard
          conference={conf} title="You're Already In"
          line={`Your place at ${acr} is on this account. This link has already done its job.`}
          primary={{ label: 'Open my dashboard', href: `/conferences/${conf.slug}/role/${invite.role || 'delegate'}` }}
          secondary={{ label: 'My conferences', href: '/account/conferences' }}
        />
      );
    }
    const by = invite.claimed_email_masked ? `, using the account ${invite.claimed_email_masked}` : '';
    const joined = `Someone already joined ${acr} with this link${by}.`;
    return (
      <InviteCard
        conference={conf} title="This Invitation Has Been Used"
        line={user
          ? `${joined} If the place is yours, switch to that account. If not, ask the organisers of ${acr} to send you a new link.`
          : `${joined} If that's you, log in to open your dashboard.`}
        primary={user
          ? { label: switching ? 'Signing out…' : 'Switch account', onClick: () => { void switchAccount(); }, disabled: switching }
          : { label: 'Log in', onClick: () => openAuth({ next: nextPath }) }}
        secondary={user ? { label: 'My conferences', href: '/account/conferences' } : undefined}
      />
    );
  }

  // Open invitation
  const alloc = invite.allocation ?? null;
  const dates = conf.dates_tbd ? '' : formatConferenceDates(conf.start_date, conf.end_date, { style: 'dmy', fallback: '' });
  const place = [conf.city, conf.country].filter(Boolean).join(', ');
  const role = invite.role ?? 'delegate';
  const roleWord = ROLE_WORD[role] ?? role.replace(/-/g, ' ');

  return (
    <InviteCard
      conference={conf}
      title={conf.full_name || acr}
      line={<>{place}{place && dates ? <br /> : null}{dates}</>}
      error={claimError}
      primary={user
        ? { label: claiming ? 'Claiming…' : 'Claim my place', onClick: () => { void handleClaim(); }, disabled: claiming }
        : { label: 'Log in or sign up to claim', onClick: () => openAuth({ next: nextPath }) }}
      account={account}
    >
      <b>{invite.invited_name || 'Your registration'}</b>, {roleWord.toLowerCase()}
      {alloc && <><br />{alloc.country_name}, {alloc.committee}{alloc.abbreviation && alloc.abbreviation !== alloc.committee ? ` (${alloc.abbreviation})` : ''}</>}
      {invite.invited_email_masked && <><br /><span style={{ color: '#55483C' }}>Invitation for {invite.invited_email_masked}</span></>}
    </InviteCard>
  );
}
