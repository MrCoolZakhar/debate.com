'use client';

/**
 * AdventGate (owner, 1 Dec 2026): the Gavelling Advent Calendar opens on a signed-in
 * account's first page of the day, 1 to 24 December 2026, and NOTHING else pops up
 * that visit. It waits for the sign-up gates (useBasicsGateBlocking: the sign-in
 * pop-up, nationality and date of birth, the name gate), then publishes 'checking'
 * while it decides and 'took' once it has opened (src/lib/basicsGateState.ts); every
 * pop-up gate after it reads usePopupGatesBlocking() and stays closed.
 *
 * Once a day: per browser and account (localStorage, stamped when it opens), and
 * not at all when today's door was already opened on another device
 * (advent_my_days). A failed read (or the SQL not applied yet) shows nothing and
 * holds nothing. Never on the session runtimes, auth, apply, pay and the other
 * isLiveRoomsExcludedPath paths, the crisis or /admin.
 *
 * Owner, 3 Dec 2026: signed-out visitors get it too (once a day per browser). They see
 * the calendar, and pressing a door opens the sign-up pop-up; after signing up the
 * calendar opens again for the new account and they scratch for real (the draw is tied
 * to the account, so nothing is drawn or promised before it). MUNillion (/munillion) has its
 * own once-a-day stamp, so a player who closed it elsewhere still sees it there while
 * today's door is unopened, and it never opens while a question is in play (mn-playing).
 * `?advent_preview=1` (or `=<prize>` / `=none`) opens it with a made-up draw that
 * grants nothing, signed in or not. The gift button beside the credits in the top
 * bar (AdventNavButton) opens it any time through openAdventCalendar().
 *
 * From 06:00 UTC on 25 December (adventIsOver) it never opens by itself; the gift button still opens it
 * until the calendar closes at 06:00 UTC on 1 January 2027 (owners, 15 Dec 2026).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { loadPopup } from '@/lib/loadPopup';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { setAdventGateStatus, useBasicsGateBlocking } from '@/lib/basicsGateState';
import { isLiveRoomsExcludedPath } from '@/components/liveRooms/liveRoomsExcluded';
import { isPurchasePopupOpen } from '@/lib/purchasePopup';
import { notifyErr } from '@/lib/appNotify';
import { openAuth } from '@/lib/authModal';
import {
  adventIsOver, fetchMyAdventDays, markShownToday, onAdventOpenRequest, readAdventPreview, todayDoor, wasShownToday,
  type AdventDraw, type AdventPreview,
} from '@/lib/advent';

const AdventDialog = dynamic(loadPopup(() => import('./AdventDialog'), 'extra'), { ssr: false });

const CHECK_GIVE_UP_MS = 8000;
const POLL_MS = 600;

function excludedPath(pathname: string | null): boolean {
  if (!pathname || isLiveRoomsExcludedPath(pathname)) return true;
  // Never over someone creating or running a conference (Christian, 22 Dec 2026): the gift button in the top bar still opens it.
  return ['/crisis', '/admin', '/manage', '/conferences/new'].some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function onGamesPath(pathname: string | null): boolean {
  return !!pathname && (pathname === '/munillion' || pathname.startsWith('/munillion/'));
}

function otherModalOnScreen(): boolean {
  if (isPurchasePopupOpen()) return true;
  // MUNillion marks the page while a question is in play: never open over a running game.
  if (document.documentElement.classList.contains('mn-playing')) return true;
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if (!el.closest('[data-advent]') && (el as HTMLElement).getClientRects().length > 0) return true;
  }
  return false;
}

/** stamp: the once-a-day key's owner (the account id or 'anon', with ':games' on MUNillion). */
type Ready = { uid: string | null; stamp: string; today: number; draws: AdventDraw[]; preview: AdventPreview };

export default function AdventGate() {
  const pathname = usePathname();
  const { user, profile, loading: authLoading } = useAuth();
  const signupBlocking = useBasicsGateBlocking();
  const uid = authLoading ? null : user?.id ?? null;
  const excluded = excludedPath(pathname);
  const stamp = `${uid ?? 'anon'}${onGamesPath(pathname) ? ':games' : ''}`;

  // Read once on the client; the gate renders nothing until it opens, so server and client agree.
  const [preview] = useState<AdventPreview>(() => readAdventPreview());

  // ready: the calendar should open (once nothing else is on screen); done: closed or not today.
  const [decided, setDecided] = useState<Ready | null>(null);
  const [open, setOpen] = useState(false);
  // Closed for this stamp: MUNillion (its own stamp) or a new account after sign-up decides again.
  const [closedFor, setClosedFor] = useState<string | null>(null);
  // Opened from the gift button in the top bar: shows on any page, even one the pop-up skips.
  const [manual, setManual] = useState(false);
  const decidedFor = useRef<string | null>(null);

  // Decide once per stamp per page load (an account, or a signed-out browser; MUNillion separately).
  useEffect(() => {
    if (authLoading || excluded) return undefined;
    if (preview.on) return undefined;
    const today = todayDoor();
    // From 06:00 UTC on 25 December every gift is out: the calendar never opens by itself again, for anyone,
    // on any page (it stays open to 31 December through the gift button in the top bar).
    if (!today || adventIsOver()) { setAdventGateStatus('idle'); return undefined; }
    if (decidedFor.current === stamp) return undefined;
    decidedFor.current = stamp;
    if (wasShownToday(stamp, today)) { setAdventGateStatus('idle'); return undefined; }
    // Signed out: nothing to read, the calendar shows with no doors opened.
    if (!uid) {
      // Settled in a microtask, like the signed-in read below, so the effect body itself sets no state.
      void Promise.resolve().then(() => setDecided({ uid: null, stamp, today, draws: [], preview: { on: false } }));
      return undefined;
    }

    setAdventGateStatus('checking');
    let cancelled = false;
    const giveUp = window.setTimeout(() => { if (!cancelled) { cancelled = true; setAdventGateStatus('idle'); } }, CHECK_GIVE_UP_MS);
    void fetchMyAdventDays().then((draws) => {
      if (cancelled) return;
      cancelled = true;
      window.clearTimeout(giveUp);
      if (!draws || draws.some((d) => d.day === today)) { setAdventGateStatus('idle'); return; }
      setDecided({ uid, stamp, today, draws, preview: { on: false } });
    });
    // No cleanup: the read and its give-up timer always settle the status, even if this effect re-runs.
    return undefined;
  }, [authLoading, excluded, uid, stamp, preview.on]);

  // The preview opens with no read; a decision for another account (a sign-out or a switch) never shows.
  const ready: Ready | null = preview.on ? (closedFor === 'preview' ? null : { uid, stamp: 'preview', today: todayDoor() ?? 1, draws: [], preview })
    : decided && decided.uid === uid && decided.stamp === stamp && closedFor !== stamp ? decided : null;
  const readyKey = ready ? `${ready.stamp}:${ready.today}:${ready.preview.on}` : null;
  const readyRef = useRef(ready);
  useEffect(() => { readyRef.current = ready; });

  // Open once the sign-up gates are done and two checks in a row find no other modal.
  const isPreview = preview.on;
  useEffect(() => {
    if (!readyKey || open || excluded || (signupBlocking && !isPreview)) return undefined;
    let streak = 0;
    const id = window.setInterval(() => {
      streak = otherModalOnScreen() ? 0 : streak + 1;
      if (streak >= 2) {
        window.clearInterval(id);
        const r = readyRef.current;
        if (!r) return;
        if (!r.preview.on) markShownToday(r.stamp, r.today);
        setAdventGateStatus('took');
        setOpen(true);
      }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [readyKey, open, excluded, signupBlocking, isPreview]);

  // The gift button beside the credits opens it any time (a fresh read, so other devices' doors show).
  useEffect(() => onAdventOpenRequest(() => {
    if (preview.on) { setManual(true); setClosedFor(null); setAdventGateStatus('took'); setOpen(true); return; }
    const today = todayDoor();
    if (!uid || !today) return;
    void fetchMyAdventDays().then((draws) => {
      if (!draws) { notifyErr('Could not open the calendar. Try again.'); return; }
      markShownToday(stamp, today);
      setDecided({ uid, stamp, today, draws, preview: { on: false } });
      setManual(true);
      setClosedFor(null);
      setAdventGateStatus('took');
      setOpen(true);
    });
  }), [uid, stamp, preview.on]);

  const close = useCallback(() => {
    setOpen(false); setClosedFor(readyRef.current?.stamp ?? stamp); setManual(false);
  }, [stamp]);
  // Signed out and pressed a door: the calendar steps aside for the sign-up pop-up, and opens again for the new account.
  const signUp = useCallback(() => {
    close();
    openAuth({ step: 'signup', title: 'Sign Up to Scratch Your Card' });
  }, [close]);

  if (!open || !ready || (excluded && !manual)) return null;
  return (
    <AdventDialog
      uid={ready.uid}
      today={ready.today}
      initialDraws={ready.draws}
      preview={ready.preview}
      displayName={profile?.display_name ?? ''}
      onClose={close}
      onSignUp={signUp}
    />
  );
}
