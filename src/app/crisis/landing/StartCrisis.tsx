'use client';
// "Start a crisis" on /crisis and from /sessions (/crisis?start=1) (Christian, 24 Dec 2026). A crisis is always one committee of a
// conference, so the pop-up asks which conference it is for and opens its Crisis Set-Up page. Signed out, sign-in comes first and
// comes back with ?start=1. Every button opens the ONE pop-up mounted by <StartCrisisHost />.

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { useAuth } from '@/components/AuthProvider';
import { LogoDisc, discLetters } from '@/components/LogoDisc';
import { openAuth } from '@/lib/authModal';
import { friendlyError } from '@/lib/friendlyError';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import styles from './landing.module.css';

const OPEN_EVENT = 'gv-crisis-start';
const COLS = 'id, slug, acronym, full_name, logo_url, start_date, end_date, status';

interface Conf { id: string; slug: string; acronym: string | null; full_name: string | null; logo_url: string | null; start_date: string | null; end_date: string | null; status: string | null }

export function StartCrisisButton({ children, className }: { children: ReactNode; className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>{children}</button>;
}

/** The conferences this account runs that have not ended, soonest first; the ones without dates last. */
async function myConferences(userId: string): Promise<Conf[]> {
  const db = await getFreshAuthedClient();
  if (!db) throw new Error('no session');
  const [team, owned] = await Promise.all([
    db.from('conference_organizers').select(`conferences (${COLS})`).eq('user_id', userId),
    db.from('conferences').select(COLS).eq('organizer_id', userId),
  ]);
  if (team.error) throw team.error;
  if (owned.error) throw owned.error;
  const all = new Map<string, Conf>();
  for (const r of (team.data ?? []) as unknown as Array<{ conferences: Conf | null }>) if (r.conferences) all.set(r.conferences.id, r.conferences);
  for (const c of (owned.data ?? []) as unknown as Conf[]) all.set(c.id, c);
  const today = new Date().toISOString().slice(0, 10);
  return [...all.values()]
    .filter(c => c.status !== 'archived' && (!(c.end_date ?? c.start_date) || (c.end_date ?? c.start_date)! >= today))
    .sort((a, b) => (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999'));
}

export function StartCrisisHost() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Conf[] | null>(null);
  const [error, setError] = useState('');

  const start = useCallback(() => {
    if (loading) return;
    if (!userId) { openAuth({ next: '/crisis?start=1', title: 'Sign In to Start a Crisis' }); return; }
    setOpen(true); setError(''); setList(null);
    myConferences(userId).then(setList, e => setError(friendlyError(e, 'Could not load your conferences. Try again.')));
  }, [loading, userId]);

  useEffect(() => {
    window.addEventListener(OPEN_EVENT, start);
    return () => window.removeEventListener(OPEN_EVENT, start);
  }, [start]);

  // From /sessions, or back from sign-in: open once and clean the address.
  useEffect(() => {
    if (loading) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('start') !== '1') return;
    url.searchParams.delete('start');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    void Promise.resolve().then(start);
  }, [loading, start]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open || !user) return null;
  const none = list !== null && list.length === 0;
  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-labelledby="crisis-start-title" className={styles.contactBack}
        onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className={styles.contactCard}>
          <button type="button" className={styles.contactClose} onClick={() => setOpen(false)} aria-label="Close"><X size={20} strokeWidth={1.6} /></button>
          <h2 id="crisis-start-title">{none ? 'List Your Conference First' : 'Which Conference Is It For?'}</h2>
          {error && <p role="alert" className={styles.contactError}>{error}</p>}
          {error && <button type="button" className={styles.contactSend} style={{ marginTop: 14 }} onClick={start}>Try again</button>}
          {!error && list === null && <div aria-hidden className="grid animate-pulse gap-2.5">{[0, 1].map(i => <div key={i} className="h-[66px] rounded-[14px] bg-[#F3E6DF]" />)}</div>}
          {none && <p>A crisis is a committee of a conference. Listing one is free, then add a Crisis committee to it.</p>}
          {!!list?.length && (
            <ul className="m-0 grid list-none gap-2.5 overflow-y-auto p-0" style={{ maxHeight: 'min(46svh, 380px)' }}>
              {list.map(c => (
                <li key={c.id}>
                  <Link href={`/manage/${c.slug}/crisis`} className="flex min-h-[66px] items-center gap-3 rounded-[14px] bg-white px-3 py-2 text-[#1C1410] no-underline shadow-[inset_0_0_0_1px_rgba(110,30,30,0.2)] hover:bg-[#FBEDE7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8E2424]">
                    <LogoDisc src={c.logo_url} size={44} fallbackText={discLetters(c.acronym || c.full_name || 'G')} />
                    <span className="min-w-0 flex-1 text-left">
                      <b className="block text-[16px] font-extrabold leading-tight [overflow-wrap:anywhere]">{c.acronym || c.full_name}</b>
                      {c.acronym && c.full_name && <span className="block text-[13.5px] leading-snug text-[#4E463C] [overflow-wrap:anywhere]">{c.full_name}</span>}
                    </span>
                    <ArrowRight size={18} strokeWidth={1.7} color="#8E2424" className="flex-none" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {none
            ? <Link href="/conferences/new" className={styles.contactSend} style={{ display: 'grid', placeItems: 'center', textDecoration: 'none' }}>List your conference</Link>
            : !!list?.length && <p style={{ margin: '16px 0 0' }}>Not here? <Link href="/conferences/new" className={styles.contactLink}>List a conference</Link></p>}
        </div>
      </div>
    </Portal>
  );
}
