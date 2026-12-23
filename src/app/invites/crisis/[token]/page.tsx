'use client';

// Gavelling Crisis: the page behind the emailed invite: staff (backroomer, Assistant Crisis Director, press), or a place the
// Crisis Director already set up (a delegate's character or a chair's cabinet, part 46).
// Drawn by InviteCard, like every other invite. The invite is read signed out through get_crisis_staff_invite (the token is the
// credential and the answer holds no names), so a visitor sees what they are joining before signing in. Signing in is the
// shared pop-up (openAuth) and brings them back here. Accepting adds them to the crisis on their Gavelling account.

import { useCallback, useEffect, useState } from 'react';
import { useRouter, usePathname, useParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { friendlyError } from '@/lib/friendlyError';
import { getStaffInvite, respondStaffInvite, type StaffInvite } from '@/lib/crisis/api';
import { ROLE_LABEL } from '@/lib/crisis/types';
import InviteCard, { InviteLoading, conferenceLine, useInviteConference, useSwitchAccount, type InviteConference } from '@/components/invites/InviteCard';

type Ok = Extract<StaffInvite, { ok: true }>;

const AS_WORDS: Record<Ok['role'], string> = {
  director: 'a Crisis Director',
  backroomer: 'a backroomer',
  assistant_director: 'an Assistant Crisis Director',
  chair: 'a chair',
  delegate: 'a delegate',
};

/** A place names itself: the character a delegate plays, the cabinet a chair runs. */
function asWords(ok: Ok): string {
  if (ok.role === 'delegate' && ok.character_name) return ok.character_name;
  if (ok.role === 'chair' && ok.cabinet_name) return `the chair of ${ok.cabinet_name}`;
  return AS_WORDS[ok.role] ?? 'a member';
}

const STATUS_COPY: Record<'accepted' | 'declined' | 'revoked', string> = {
  accepted: 'You already accepted this invite. Nothing else to do.',
  declined: 'You declined this invite. Ask the Crisis Director to send a new one.',
  revoked: 'The Crisis Director cancelled this invite.',
};

export default function CrisisInvitePage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { user, loading: authLoading } = useAuth();

  const [invite, setInvite] = useState<StaffInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [responding, setResponding] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState('');
  // The account the server refused, so the card clears by itself once another one signs in.
  const [wrongFor, setWrongFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setInvite(await getStaffInvite(token));
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, 'Could not load this invite.'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const t = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function respond(accept: boolean) {
    if (!token || responding) return;
    setResponding(accept ? 'accept' : 'decline');
    setError('');
    setWrongFor(null);
    try {
      const r = await respondStaffInvite(token, accept);
      if (r.ok) {
        if (r.accepted) { router.replace(`/crisis/${r.conference_slug}/${r.crisis_slug}`); return; }
        setInvite((prev) => (prev && prev.ok ? { ...prev, status: 'declined' } : prev));
        return;
      }
      switch (r.reason) {
        case 'signin':
          openAuth({ next: pathname });
          break;
        case 'wrong_account':
          setWrongFor(user?.id ?? null);
          setError(`This invite is for ${r.invited_email ?? 'another email'}. Sign in with that email.`);
          break;
        case 'already_member':
          setError(`You are already in this crisis as ${ROLE_LABEL[(r.role as keyof typeof ROLE_LABEL) ?? 'backroomer'] ?? 'staff'}.`);
          break;
        case 'accepted':
        case 'declined':
        case 'revoked': {
          const status = r.reason;
          setInvite((prev) => (prev && prev.ok ? { ...prev, status } : prev));
          break;
        }
        default:
          setInvite({ ok: false, reason: 'not_found' });
      }
    } catch (e) {
      setError(friendlyError(e, 'Could not answer this invite. Try again.'));
    } finally {
      setResponding(null);
    }
  }

  const ok = invite && invite.ok ? invite : null;
  const { switching, switchAccount } = useSwitchAccount(pathname, ok?.email);
  const read = useInviteConference(ok?.conference_slug);

  if (authLoading || loading || read === undefined) return <InviteLoading />;

  if (!ok) {
    return (
      <InviteCard
        conference={null} title="Invite Not Found"
        line={loadError || "This invite link isn't valid. It may have been mistyped or removed."}
        primary={{ label: 'Go to Gavelling Crisis', href: '/crisis' }}
      />
    );
  }

  // The invite carries its own names, so the card stands even if the conference cannot be read.
  const conference: InviteConference = read ?? {
    slug: ok.conference_slug, acronym: ok.acronym, full_name: ok.conference_name, logo_url: ok.logo_url,
    banner_url: null, city: null, country: null, start_date: null,
  };
  const line = conferenceLine(conference, ok.conference_name);

  if (ok.status !== 'pending') {
    return (
      <InviteCard
        conference={conference} title={ok.crisis_name} line={line}
        primary={ok.status === 'accepted' && user
          ? { label: 'Open the crisis', href: `/crisis/${ok.conference_slug}/${ok.crisis_slug}` }
          : { label: 'Go to Gavelling Crisis', href: '/crisis' }}
      >
        {STATUS_COPY[ok.status]}
      </InviteCard>
    );
  }

  const as = <>You are invited to join as <b>{asWords(ok)}</b>.</>;
  if (!user) {
    return (
      <InviteCard
        conference={conference} title={ok.crisis_name} line={line}
        primary={{ label: 'Log in or sign up to accept', onClick: () => openAuth({ next: pathname, email: ok.email }) }}
      >
        {as}
      </InviteCard>
    );
  }

  // Which account answers, and whether it is the invited one: said before the press, not after a refusal (owner, 22 Dec 2026).
  const mine = (user.email ?? '').trim();
  const otherAccount = wrongFor === user.id || (!!ok.email && !!mine && ok.email.trim().toLowerCase() !== mine.toLowerCase());
  const onSwitch = () => { setError(''); void switchAccount(); };
  if (otherAccount) {
    return (
      <InviteCard
        conference={conference} title={ok.crisis_name} line={line}
        primary={{ label: switching ? 'Signing out…' : 'Switch account', onClick: onSwitch, disabled: switching }}
      >
        {as} This invite is for <b>{ok.email}</b>. You are signed in as <b>{mine}</b>.
      </InviteCard>
    );
  }
  return (
    <InviteCard
      conference={conference} title={ok.crisis_name} line={line} error={error}
      primary={{ label: responding === 'accept' ? 'Accepting…' : 'Accept', onClick: () => { void respond(true); }, disabled: responding !== null }}
      secondary={{ label: responding === 'decline' ? 'Declining…' : 'Decline', onClick: () => { void respond(false); }, disabled: responding !== null }}
      account={{ email: mine, switching, onSwitch }}
    >
      {as}
    </InviteCard>
  );
}
