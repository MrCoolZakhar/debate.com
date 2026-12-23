'use client';

// Imported delegate claim landing — /invites/import/[token]
//
// An imported applicant (roster uploaded by an organizer, no account yet)
// receives a personal link to this page in their invitation email. Unlike the
// delegation invite (which redirects immediately), this page shows a real
// landing first: it names the conference, their seat, and offers a claim CTA.
//
// Flow:
//  1. Resolve the token via the anon-callable `get_import_invite` RPC. The
//     token is the sole credential and lives in the path.
//  2. Signed out: CREATE MY ACCOUNT / I ALREADY HAVE AN ACCOUNT, both carrying
//     ?next back here so they return to claim after auth.
//  3. Signed in: CLAIM MY REGISTRATION calls `claim_import_invite`, which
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

import AuthLink from '@/components/auth/AuthLink';
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { Landmark } from 'lucide-react';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { useAuth } from '@/components/AuthProvider';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { reportBlocked } from '@/lib/reportCrash';
import SiteNav from '@/components/SiteNav';
import { Eyebrow, OUTFIT } from '@/app/account/accountUi';
import { NEU, NEU_GRADIENTS, NeuIconDisc } from '@/components/neu';
import { GoldButton, GoldButtonStyles } from '@/components/GoldButton';
import { formatConferenceDates } from '@/lib/conferenceDates';

const MONO_STACK = "var(--font-brand), sans-serif";
const DANGER = '#8B2020';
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

// Forest-and-gold pill, the primary link CTA — the same recipe as
// NeuButton's rendered (non-hover) state, usable as a <Link>.
const primaryPillStyle: React.CSSProperties = {
  background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
  color: NEU.gold, textDecoration: 'none', fontFamily: OUTFIT, fontWeight: 800,
  boxShadow: `0 4px 10px color-mix(in srgb, ${NEU_GRADIENTS.forest[0]} 30%, transparent), ${NEU.outSm}`,
};

// Quieter secondary pill: surface fill, forest ink, soft extrusion.
const secondaryPillStyle: React.CSSProperties = {
  backgroundColor: NEU.surface, color: NEU.forest, textDecoration: 'none',
  fontFamily: OUTFIT, fontWeight: 800, boxShadow: NEU.outSm,
};

function formatDateRange(start: string | null, end: string | null): string | null {
  return formatConferenceDates(start, end, { style: 'dmy', fallback: '' }) || null;
}

function roleLabel(role: string): string {
  return role.replace(/-/g, ' ').toUpperCase();
}

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: NEU.base }}>
      <div className="w-7 h-7 rounded-full border-2 animate-spin" style={{ borderColor: NEU.forest, borderTopColor: 'transparent' }} />
    </div>
  );
}

// Shared card shell — the same recipe as the delegation-invite failure card.
function CardShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: NEU.base }}>
      <SiteNav />
      <div className="relative z-10 flex-1 px-6 py-14 flex items-start justify-center">
        <div
          className="w-full rounded-[24px] px-8 py-10"
          style={{
            maxWidth: 460,
            backgroundColor: NEU.surface,
            boxShadow: `${NEU.out}, 0 24px 60px rgba(27,56,40,0.28)`,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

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

  if (state === 'loading') return <Spinner />;

  if (state === 'invalid') {
    return (
      <CardShell>
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Landmark} size={52} style={{ marginBottom: 20 }} />
        <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          This Link Doesn&apos;t Work
        </h1>
        <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
          We couldn&apos;t find a registration for this link. The organisers may have removed it, or the link was cut off when it was copied. Open the full link from your email again, or ask the organisers to send you a new one.
        </p>
        <Link href={user ? '/account/conferences' : '/conferences/explore'} className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none" style={primaryPillStyle}>
          {user ? 'My conferences' : 'Browse conferences'}
        </Link>
      </CardShell>
    );
  }

  if (state === 'error') {
    return (
      <CardShell>
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Landmark} size={52} style={{ marginBottom: 20 }} />
        <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          Invitation Not Opened
        </h1>
        <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
          {COULD_NOT_OPEN}
        </p>
        <button
          type="button"
          onClick={() => { setState('loading'); void resolve(); }}
          className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none"
          style={{ ...primaryPillStyle, border: 'none', cursor: 'pointer' }}
        >
          Try again
        </button>
      </CardShell>
    );
  }

  if (state === 'duplicate' && duplicate) {
    return (
      <CardShell>
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Landmark} size={52} style={{ marginBottom: 20 }} />
        <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          You Already Have a Place
        </h1>
        <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55 }}>
          {duplicate.message}
        </p>
        <Link href={duplicate.href} className="inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none" style={primaryPillStyle}>
          Open my dashboard
        </Link>
      </CardShell>
    );
  }

  if (state === 'claimed') {
    const usedConf = invite?.conference;
    const acr = usedConf?.acronym || usedConf?.full_name || 'this conference';
    const yours = !!user && invite?.yours === true;
    const by = invite?.claimed_email_masked ? `, using the account ${invite.claimed_email_masked}` : '';
    const joined = `Someone already joined ${acr} with this link${by}.`;
    const pill = 'inline-flex items-center gap-2 rounded-full py-2.5 px-5 font-bold text-sm focus:outline-none';
    return (
      <CardShell>
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Landmark} size={52} style={{ marginBottom: 20 }} />
        <h1 className="font-black text-xl mt-2 mb-2" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          {yours ? <>You&apos;re Already In</> : 'This Invitation Has Been Used'}
        </h1>
        <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
          {yours
            ? `Your place at ${acr} is on this account. This link has already done its job.`
            : user
              ? `${joined} You're logged in with a different account. If the place is yours, log out and log in with that account. If not, ask the organisers of ${acr} to send you a new link.`
              : `${joined} If that's you, log in to open your dashboard.`}
        </p>
        {yours ? (
          <div className="flex flex-wrap gap-3">
            {usedConf && (
              <Link href={`/conferences/${usedConf.slug}/role/${invite?.role || 'delegate'}`} className={pill} style={primaryPillStyle}>
                Open my dashboard
              </Link>
            )}
            <Link href="/account/conferences" className={pill} style={secondaryPillStyle}>
              My conferences
            </Link>
          </div>
        ) : user ? (
          <Link href="/account/conferences" className={pill} style={primaryPillStyle}>
            My conferences
          </Link>
        ) : (
          <AuthLink next={nextPath} className={pill} style={primaryPillStyle}>
            Log in
          </AuthLink>
        )}
      </CardShell>
    );
  }

  // Open invitation
  const conf = invite!.conference!;
  const alloc = invite!.allocation ?? null;
  const dateLine = conf.dates_tbd ? null : formatDateRange(conf.start_date, conf.end_date);
  const placeLine = [conf.city, conf.country].filter(Boolean).join(', ');
  const whenWhere = [dateLine, placeLine].filter(Boolean).join(' · ');

  return (
    <CardShell>
      {conf.logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={conf.logo_url}
          alt={`${conf.acronym} logo`}
          width={56}
          height={56}
          style={{ width: 56, height: 56, borderRadius: 16, objectFit: 'cover', marginBottom: 20, boxShadow: NEU.outSm }}
        />
      ) : (
        <NeuIconDisc gradient={NEU_GRADIENTS.forest} icon={Landmark} size={56} style={{ marginBottom: 20 }} />
      )}

      <Eyebrow>You are invited</Eyebrow>
      <h1 className="font-black text-2xl mt-2 mb-1.5" style={{ color: NEU.ink, fontFamily: OUTFIT, lineHeight: 1.15 }}>
        {conf.full_name}
      </h1>
      {whenWhere && (
        <p className="text-sm mb-6" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
          {whenWhere}
        </p>
      )}

      {/* Pressed-in details panel */}
      <div className="rounded-2xl px-5 py-4 mb-7" style={{ backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
        <p className="font-black text-base" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
          {invite!.invited_name || 'Your registration'}
        </p>
        <p className="text-xs mt-0.5" style={{ color: NEU.deepGold, fontFamily: OUTFIT, fontWeight: 800, letterSpacing: '0.1em' }}>
          {roleLabel(invite!.role ?? 'delegate')}
        </p>
        {alloc && (
          <p className="text-sm mt-2.5 flex flex-wrap items-center gap-1.5" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
            Representing {alloc.country_name} in {alloc.committee}
            {alloc.abbreviation && (
              <span style={{ fontFamily: MONO_STACK, fontSize: 11, fontWeight: 700, color: NEU.deepGold, letterSpacing: '0.04em' }}>
                {alloc.abbreviation}
              </span>
            )}
          </p>
        )}
        {invite!.invited_email_masked && (
          <p className="text-xs mt-3" style={{ color: NEU.muted, fontFamily: OUTFIT, overflowWrap: 'anywhere' }}>
            Invitation for {invite!.invited_email_masked}
          </p>
        )}
      </div>

      {/* CTAs */}
      {user ? (
        <>
          {/* The site's one gold button (GoldButton), sentence case like
              every new button (owner, 25 Sep 2026). */}
          <GoldButtonStyles />
          <GoldButton
            block
            disabled={claiming}
            busy={claiming}
            busyText="Claiming…"
            onClick={handleClaim}
            style={{ textTransform: 'none', letterSpacing: '0.01em' }}
          >
            Claim my registration
          </GoldButton>
          {claimError && (
            <p className="text-xs mt-3" style={{ color: DANGER, fontFamily: OUTFIT, lineHeight: 1.55 }}>
              {claimError}
            </p>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <AuthLink
            mode="signup" next={nextPath}
            className="inline-flex items-center justify-center rounded-full py-3 px-5 text-sm focus:outline-none"
            style={primaryPillStyle}
          >
            Create my account
          </AuthLink>
          <AuthLink
            next={nextPath}
            className="inline-flex items-center justify-center rounded-full py-3 px-5 text-sm focus:outline-none"
            style={secondaryPillStyle}
          >
            I already have an account
          </AuthLink>
        </div>
      )}
    </CardShell>
  );
}
