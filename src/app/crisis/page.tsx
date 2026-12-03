'use client';
// /crisis: the crises you work on (signed in), and the personal code entry for everyone else.
// Part 48: signed out, the sign-in pop-up opens on arrival (not when a ?code= link brings a code user here). Signed in,
// everyone also gets the shared demo crisis with "Try it as" (role 'visitor': not a member, so no link into it).

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, ArrowRight } from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import ProfileAvatarMenu from '@/components/ProfileAvatar';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { getCrisisClient } from '@/lib/crisis/client';
import { codeLogin, crisisError, listMyCrises, listMyPendingInvites, respondStaffInvite, type MyCrisis, type MyPendingInvite } from '@/lib/crisis/api';
import { ROLE_LABEL, type CrisisRole } from '@/lib/crisis/types';
import { CK, Btn, Card, Eyebrow, fieldStyle, FieldLabel, Skeleton } from './crisisKit';
import { Suspense } from 'react';
import TryAsPanel from './components/command/TryAsPanel';

function CodeEntry({ next, initialCode }: { next: string | null; initialCode: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const r = await codeLogin(code, password);
      if (!r.ok) {
        setError(r.reason === 'locked' ? `Too many wrong tries. Try again in ${Math.ceil((r.wait_seconds ?? 600) / 60)} minutes.` : 'That code and password do not match.');
        return;
      }
      const target = `/crisis/${r.conference_slug}/${r.crisis_slug}`;
      router.push(next && next.startsWith(target) ? next : target);
    } catch (err) {
      setError(crisisError(err, 'Could not enter the crisis. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card style={{ padding: 22 }}>
      <h2 className="flex items-center gap-2" style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800 }}>
        <KeyRound size={18} strokeWidth={1.6} color={CK.red} />Enter With a Personal Code
      </h2>
      <p style={{ margin: '0 0 14px', fontSize: 13.5, color: CK.inkSoft }}>Use your committee&apos;s room code, or the personal code from your Crisis Director, with your own password.</p>
      <form onSubmit={submit} className="grid" style={{ gap: 12 }}>
        <div>
          <FieldLabel htmlFor="crisis-code">Code</FieldLabel>
          <input id="crisis-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="username" autoCapitalize="characters"
            placeholder="For example 03FAAB" style={{ ...fieldStyle, letterSpacing: '0.12em', fontWeight: 700 }} required />
        </div>
        <div>
          <FieldLabel htmlFor="crisis-password">Password</FieldLabel>
          <input id="crisis-password" type="password" inputMode="numeric" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" style={fieldStyle} required />
        </div>
        {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: CK.danger, fontWeight: 600 }}>{error}</p>}
        <Btn type="submit" tone="red" disabled={busy || !code || !password} style={{ justifyContent: 'center' }}>{busy ? 'Entering' : 'Enter the crisis'}</Btn>
      </form>
    </Card>
  );
}

const INVITE_ROLE: Record<string, string> = {
  director: 'Crisis Director', assistant_director: 'Assistant Crisis Director', backroomer: 'Backroom', press: 'Press', chair: 'Chair', delegate: 'Delegate',
};

/** Invites waiting for this account: someone who signed up on /crisis instead of through the email link finds them here. */
function PendingInvites({ invites, onAccepted }: { invites: MyPendingInvite[]; onAccepted: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const accept = async (inv: MyPendingInvite) => {
    if (busy) return;
    setBusy(inv.token); setError(null);
    try {
      const r = await respondStaffInvite(inv.token, true);
      if (r.ok && r.accepted) { router.push(`/crisis/${r.conference_slug}/${r.crisis_slug}`); return; }
      setError(!r.ok && r.reason === 'already_member' ? 'You already have another seat in this crisis.' : 'This invite can no longer be accepted. Ask your Crisis Director for a new one.');
      onAccepted();
    } catch (err) {
      setError(crisisError(err, 'Could not accept this invite. Try again.'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div style={{ marginBottom: 16 }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800 }}>Your Invites</h2>
      <div className="grid" style={{ gap: 8 }}>
        {invites.map((inv) => (
          <div key={inv.token} className="flex items-center" style={{ gap: 12, padding: '10px 12px', borderRadius: 14, background: CK.well }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={inv.logo_url || '/committee-emblems/crisis.svg'} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
            <span className="min-w-0 flex-1">
              <b style={{ display: 'block', fontSize: 14.5, overflowWrap: 'anywhere' }}>{inv.crisis_name}</b>
              <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                {[inv.acronym, inv.character_name ? `as ${inv.character_name}` : (INVITE_ROLE[inv.role] ?? inv.role)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <Btn tone="red" size="sm" disabled={!!busy} onClick={() => accept(inv)}>{busy === inv.token ? 'Accepting' : 'Accept'}</Btn>
          </div>
        ))}
      </div>
      {error && <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: CK.danger, fontWeight: 600 }}>{error}</p>}
    </div>
  );
}

function CrisisHome() {
  const { user, loading } = useAuth();
  const search = useSearchParams();
  const next = search?.get('next') ?? null;
  const [list, setList] = useState<MyCrisis[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invites, setInvites] = useState<MyPendingInvite[]>([]);
  const [invitesTick, setInvitesTick] = useState(0);
  const [demoIds, setDemoIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    listMyPendingInvites().then((l) => { if (!cancelled) setInvites(l); }).catch(() => { /* the email link still works */ });
    return () => { cancelled = true; };
  }, [user?.id, loading, invitesTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    listMyCrises().then(async (l) => {
      if (cancelled) return;
      setList(l);
      // Which of them is the shared demo: only its Try it as is shown here (owner, 3 Dec 2026).
      try {
        const client = await getCrisisClient('', '');
        const r = await client.from('crises').select('id, is_demo').in('id', l.map((c) => c.crisis_id));
        if (!cancelled && !r.error) setDemoIds(new Set(((r.data ?? []) as Array<{ id: string; is_demo: boolean | null }>).filter((x) => x.is_demo).map((x) => x.id)));
      } catch { /* the visitor row still marks the demo */ }
    }).catch((e) => { if (!cancelled) setError(crisisError(e, 'Could not load your crises. Try again.')); });
    return () => { cancelled = true; };
  }, [user?.id, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signed out: ask them to sign in straight away, once per visit. Someone arriving with a personal code link is left to type it.
  const askedSignIn = useRef(false);
  const arrivedWithCode = !!search?.get('code');
  useEffect(() => {
    if (loading || user || askedSignIn.current || arrivedWithCode) return;
    askedSignIn.current = true;
    openAuth({ next: '/crisis', variant: 'crisis' });
  }, [loading, user, arrivedWithCode]);

  return (
    <div className="min-h-screen" style={{ background: CK.pageBg, fontFamily: CK.font, color: CK.ink }}>
      <header className="flex items-center" style={{ height: 60, padding: '0 18px', gap: 12 }}>
        <BrandLogo height={22} priority />
        <div className="flex-1" />
        {user ? <ProfileAvatarMenu size={36} /> : <Btn tone="ghost" size="sm" onClick={() => openAuth({ next: '/crisis', variant: 'crisis' })}>Sign in</Btn>}
      </header>
      <main style={{ padding: '18px 18px 60px', maxWidth: 1100, margin: '0 auto' }}>
        <Eyebrow>GAVELLING CRISIS</Eyebrow>
        <h1 style={{ margin: '4px 0 18px', fontSize: 'clamp(26px, 3vw, 36px)', fontWeight: 800 }}>Your Crises</h1>
        <div className="grid" style={{ gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
          <Card warm style={{ padding: 22 }}>
            {user && invites.length > 0 && <PendingInvites invites={invites} onAccepted={() => setInvitesTick((n) => n + 1)} />}
            {!user && !loading && (
              <>
                <h2 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 800 }}>Sign In to Gavelling Crisis</h2>
                <p style={{ margin: '0 0 14px', fontSize: 13.5, color: CK.inkSoft }}>Sign in with your Gavelling account to try the demo crisis as anyone in it, or to open your own crisis.</p>
                <Btn onClick={() => openAuth({ next: '/crisis', variant: 'crisis' })}>Sign in</Btn>
              </>
            )}
            {(loading || (user && list === null && !error)) && <div className="grid" style={{ gap: 10 }}><Skeleton h={22} w="60%" /><Skeleton h={54} /><Skeleton h={54} /></div>}
            {error && <p role="alert" style={{ color: CK.danger, fontWeight: 600, margin: 0 }}>{error}</p>}
            {user && list && list.length === 0 && invites.length === 0 && (
              <>
                <h2 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 800 }}>No Crises Yet</h2>
                <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>When you are added to a crisis, it shows up here.</p>
              </>
            )}
            {user && list && list.length > 0 && (
              <div className="grid" style={{ gap: 8 }}>
                {list.map((c) => c.role === 'visitor' ? (
                  <div key={c.crisis_id} className="flex items-center"
                    style={{ gap: 12, padding: '10px 12px', borderRadius: 14, background: CK.well, color: CK.ink }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.logo_url || '/committee-emblems/crisis.svg'} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                    <span className="min-w-0 flex-1">
                      <b style={{ display: 'block', fontSize: 14.5, overflowWrap: 'anywhere' }}>{c.crisis_name}</b>
                      <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>Demo · Try it as anyone below</span>
                    </span>
                  </div>
                ) : (
                  <Link key={c.crisis_id} href={`/crisis/${c.conference_slug}/${c.crisis_slug}`}
                    className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                    style={{ gap: 12, padding: '10px 12px', borderRadius: 14, background: CK.well, textDecoration: 'none', color: CK.ink }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.logo_url || '/committee-emblems/crisis.svg'} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                    <span className="min-w-0 flex-1">
                      <b style={{ display: 'block', fontSize: 14.5, overflowWrap: 'anywhere' }}>{c.crisis_name}</b>
                      <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.conference_acronym} · {ROLE_LABEL[c.role as CrisisRole] ?? c.role}</span>
                    </span>
                    <ArrowRight size={17} strokeWidth={1.6} color={CK.red} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
          <CodeEntry next={next} initialCode={(search?.get('code') ?? '').toUpperCase()} />
        </div>
        {/* Try it as here only for the shared demo (the Cuban Missile Crisis); every other crisis has it on its own Command page. */}
        {user && list && list.filter((c) => c.role === 'visitor' || demoIds.has(c.crisis_id)).map((c) => (
          <div key={c.crisis_id} style={{ marginTop: 16 }}>
            <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.crisis_name} · {c.role === 'visitor' ? 'Demo' : c.conference_acronym}</p>
            <TryAsPanel cref={{ conf: c.conference_slug, crisis: c.crisis_slug, id: c.crisis_id }} demo={c.role === 'visitor'} />
          </div>
        ))}
      </main>
    </div>
  );
}

export default function CrisisIndexPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ background: CK.pageBg }} />}>
      <CrisisHome />
    </Suspense>
  );
}
