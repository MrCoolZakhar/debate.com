'use client';
// The top of /crisis for people already in a crisis: a compact strip with their crises (a link into each), invites waiting for
// this account (Accept), the shared demo's "Try it as" (part 48: any signed-in account tries the Cuban Missile Crisis as anyone in
// it) and "Use a personal code". Signed out it is one line: Sign in, or use a personal code. Client only, below a Suspense
// boundary, so the landing under it stays server-rendered.
// /crisis?next=<crisis path> (the crisis layout's "Use a personal code") and /crisis?code=<CODE> open the code card at once,
// and a code login lands on `next` when it belongs to that crisis, as before.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Eye, KeyRound, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { getCrisisClient } from '@/lib/crisis/client';
import { codeLogin, crisisError, listMyCrises, listMyPendingInvites, respondStaffInvite, type MyCrisis, type MyPendingInvite } from '@/lib/crisis/api';
import { ROLE_LABEL, type CrisisRole } from '@/lib/crisis/types';
import { CK, Btn, Card, fieldStyle, FieldLabel } from '../crisisKit';
import TryAsPanel from '../components/command/TryAsPanel';
import styles from './landing.module.css';

const EMBLEM = '/committee-emblems/crisis.svg';

const INVITE_ROLE: Record<string, string> = {
  director: 'Crisis Director', assistant_director: 'Assistant Crisis Director', backroomer: 'Backroom', press: 'Press', chair: 'Chair', delegate: 'Delegate',
};

export function CodeEntry({ next, initialCode, onClose }: { next: string | null; initialCode: string; onClose: () => void }) {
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
    <Card style={{ padding: 22, maxWidth: 460, margin: '4px 0 16px' }}>
      <div className="flex items-start" style={{ gap: 10 }}>
        <h2 className="flex items-center gap-2 flex-1" style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800 }}>
          <KeyRound size={18} strokeWidth={1.6} color={CK.red} />Enter With a Personal Code
        </h2>
        <button type="button" onClick={onClose} aria-label="Close" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8E2424]"
          style={{ border: 0, background: 'none', padding: 4, borderRadius: 8, cursor: 'pointer', color: CK.inkSoft, lineHeight: 0 }}>
          <X size={18} strokeWidth={1.6} />
        </button>
      </div>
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

function Strip() {
  const { user, loading } = useAuth();
  const search = useSearchParams();
  const next = search?.get('next') ?? null;
  const codeParam = (search?.get('code') ?? '').toUpperCase();
  const [codeOpen, setCodeOpen] = useState(!!next || !!codeParam);
  const [list, setList] = useState<MyCrisis[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invites, setInvites] = useState<MyPendingInvite[]>([]);
  const [invitesTick, setInvitesTick] = useState(0);
  const [demoIds, setDemoIds] = useState<Set<string>>(new Set());
  const [tryId, setTryId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const router = useRouter();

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
      // Which of them is the shared demo: only its Try it as is offered here (owner, 3 Dec 2026).
      try {
        const client = await getCrisisClient('', '');
        const r = await client.from('crises').select('id, is_demo').in('id', l.map((c) => c.crisis_id));
        if (!cancelled && !r.error) setDemoIds(new Set(((r.data ?? []) as Array<{ id: string; is_demo: boolean | null }>).filter((x) => x.is_demo).map((x) => x.id)));
      } catch { /* the visitor row still marks the demo */ }
    }).catch((e) => { if (!cancelled) setError(crisisError(e, 'Could not load your crises. Try again.')); });
    return () => { cancelled = true; };
  }, [user?.id, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const accept = async (inv: MyPendingInvite) => {
    if (busy) return;
    setBusy(inv.token); setInviteError(null);
    try {
      const r = await respondStaffInvite(inv.token, true);
      if (r.ok && r.accepted) { router.push(`/crisis/${r.conference_slug}/${r.crisis_slug}`); return; }
      setInviteError(!r.ok && r.reason === 'already_member' ? 'You already have another seat in this crisis.' : 'This invite can no longer be accepted. Ask your Crisis Director for a new one.');
      setInvitesTick((n) => n + 1);
    } catch (err) {
      setInviteError(crisisError(err, 'Could not accept this invite. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const mine = (list ?? []).filter((c) => c.role !== 'visitor');
  const demos = (list ?? []).filter((c) => c.role === 'visitor' || demoIds.has(c.crisis_id));
  const tryCrisis = demos.find((c) => c.crisis_id === tryId) ?? null;

  return (
    <div className={styles.strip}>
      <div className={`${styles.wrap} ${styles.stripRow}`}>
        {!loading && !user && (
          <span style={{ color: CK.inkSoft }}>
            Already in a crisis?{' '}
            <button type="button" className={styles.stripLink} onClick={() => openAuth({ next: '/crisis', variant: 'crisis' })}>Sign in</button>
            {' '}or{' '}
            <button type="button" className={styles.stripLink} onClick={() => setCodeOpen(true)}>use a personal code</button>
          </span>
        )}
        {user && mine.length > 0 && <b style={{ fontSize: 14, fontWeight: 800 }}>Your crises</b>}
        {user && mine.map((c) => (
          <Link key={c.crisis_id} href={`/crisis/${c.conference_slug}/${c.crisis_slug}`} className={styles.chip}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.logo_url || EMBLEM} alt="" width={30} height={30} />
            <span className="min-w-0">
              <b style={{ display: 'block', fontSize: 13.5, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{c.crisis_name}</b>
              <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.conference_acronym} · {ROLE_LABEL[c.role as CrisisRole] ?? c.role}</span>
            </span>
            <ArrowRight size={15} strokeWidth={1.6} color={CK.red} style={{ flex: 'none' }} />
          </Link>
        ))}
        {user && invites.map((inv) => (
          <span key={inv.token} className={styles.chip} style={{ paddingRight: 6 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={inv.logo_url || EMBLEM} alt="" width={30} height={30} />
            <span className="min-w-0">
              <b style={{ display: 'block', fontSize: 13.5, lineHeight: 1.2, overflowWrap: 'anywhere' }}>Invite: {inv.crisis_name}</b>
              <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                {[inv.acronym, inv.character_name ? `as ${inv.character_name}` : (INVITE_ROLE[inv.role] ?? inv.role)].filter(Boolean).join(' · ')}
              </span>
            </span>
            <Btn tone="red" size="sm" disabled={!!busy} onClick={() => accept(inv)}>{busy === inv.token ? 'Accepting' : 'Accept'}</Btn>
          </span>
        ))}
        {user && demos.map((c) => (
          <button key={`demo-${c.crisis_id}`} type="button" className={styles.chip} onClick={() => setTryId((v) => (v === c.crisis_id ? null : c.crisis_id))}
            aria-expanded={tryId === c.crisis_id} style={{ border: 0, cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.logo_url || EMBLEM} alt="" width={30} height={30} />
            <span className="min-w-0">
              <b style={{ display: 'block', fontSize: 13.5, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{c.crisis_name}</b>
              <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft }}>Demo · Try it as anyone</span>
            </span>
            <Eye size={15} strokeWidth={1.6} color={CK.red} style={{ flex: 'none' }} />
          </button>
        ))}
        {error && <span role="alert" style={{ color: CK.danger, fontWeight: 600, fontSize: 13 }}>{error}</span>}
        {inviteError && <span role="alert" style={{ color: CK.danger, fontWeight: 600, fontSize: 13 }}>{inviteError}</span>}
        <span style={{ flex: 1 }} />
        {user && !codeOpen && <button type="button" className={styles.stripLink} onClick={() => setCodeOpen(true)}>Use a personal code</button>}
      </div>
      {codeOpen && (
        <div className={styles.wrap}>
          <CodeEntry next={next} initialCode={codeParam} onClose={() => setCodeOpen(false)} />
        </div>
      )}
      {user && tryCrisis && (
        <div className={styles.wrap} style={{ paddingBottom: 16 }}>
          <TryAsPanel cref={{ conf: tryCrisis.conference_slug, crisis: tryCrisis.crisis_slug, id: tryCrisis.crisis_id }} demo={tryCrisis.role === 'visitor'} />
        </div>
      )}
    </div>
  );
}

/** Mounted inside a Suspense boundary by the landing (useSearchParams). */
export default function YourCrises() {
  return <Strip />;
}
