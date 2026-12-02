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
 * isLiveRoomsExcludedPath paths, the crisis, /games or /admin.
 * `?advent_preview=1` (or `=<prize>` / `=none`) opens it with a made-up draw that
 * grants nothing, signed in or not. The gift button beside the credits in the top
 * bar (AdventNavButton) opens it any time through openAdventCalendar().
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { setAdventGateStatus, useBasicsGateBlocking } from '@/lib/basicsGateState';
import { isLiveRoomsExcludedPath } from '@/components/liveRooms/LiveRoomsGate';
import { isPurchasePopupOpen } from '@/lib/purchasePopup';
import { notifyErr } from '@/lib/appNotify';
import {
  fetchMyAdventDays, markShownToday, onAdventOpenRequest, readAdventPreview, todayDoor, wasShownToday,
  type AdventDraw, type AdventPrize,
} from '@/lib/advent';

const AdventDialog = dynamic(() => import('./AdventDialog'), { ssr: false });

const CHECK_GIVE_UP_MS = 8000;
const POLL_MS = 600;

function excludedPath(pathname: string | null): boolean {
  if (!pathname || isLiveRoomsExcludedPath(pathname)) return true;
  return ['/crisis', '/games', '/admin'].some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function otherModalOnScreen(): boolean {
  if (isPurchasePopupOpen()) return true;
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if (!el.closest('[data-advent]') && (el as HTMLElement).getClientRects().length > 0) return true;
  }
  return false;
}

type Ready = { uid: string | null; today: number; draws: AdventDraw[]; preview: { on: boolean; force?: AdventPrize } };

export default function AdventGate() {
  const pathname = usePathname();
  const { user, profile, loading: authLoading } = useAuth();
  const signupBlocking = useBasicsGateBlocking();
  const uid = authLoading ? null : user?.id ?? null;
  const excluded = excludedPath(pathname);

  // Read once on the client; the gate renders nothing until it opens, so server and client agree.
  const [preview] = useState<{ on: boolean; force?: AdventPrize }>(() => readAdventPreview());

  // ready: the calendar should open (once nothing else is on screen); done: closed or not today.
  const [decided, setDecided] = useState<Ready | null>(null);
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);
  // Opened from the gift button in the top bar: shows on any page, even one the pop-up skips.
  const [manual, setManual] = useState(false);
  const decidedFor = useRef<string | null>(null);

  // Decide once per account per page load.
  useEffect(() => {
    if (authLoading || excluded) return undefined;
    if (preview.on) return undefined;
    const today = todayDoor();
    if (!uid || !today) { setAdventGateStatus('idle'); return undefined; }
    if (decidedFor.current === uid) return undefined;
    decidedFor.current = uid;
    if (wasShownToday(uid, today)) { setAdventGateStatus('idle'); return undefined; }

    setAdventGateStatus('checking');
    let cancelled = false;
    const giveUp = window.setTimeout(() => { if (!cancelled) { cancelled = true; setAdventGateStatus('idle'); } }, CHECK_GIVE_UP_MS);
    void fetchMyAdventDays().then((draws) => {
      if (cancelled) return;
      cancelled = true;
      window.clearTimeout(giveUp);
      if (!draws || draws.some((d) => d.day === today)) { setAdventGateStatus('idle'); return; }
      setDecided({ uid, today, draws, preview: { on: false } });
    });
    // No cleanup: the read and its give-up timer always settle the status, even if this effect re-runs.
    return undefined;
  }, [authLoading, excluded, uid, preview.on]);

  // The preview opens with no read; a decision for another account (a sign-out or a switch) never shows.
  const ready: Ready | null = closed ? null
    : preview.on ? { uid, today: todayDoor() ?? 1, draws: [], preview }
    : decided && decided.uid === uid ? decided : null;
  const readyKey = ready ? `${ready.uid ?? 'anon'}:${ready.today}:${ready.preview.on}` : null;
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
        if (r.uid && !r.preview.on) markShownToday(r.uid, r.today);
        setAdventGateStatus('took');
        setOpen(true);
      }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [readyKey, open, excluded, signupBlocking, isPreview]);

  // The gift button beside the credits opens it any time (a fresh read, so other devices' doors show).
  useEffect(() => onAdventOpenRequest(() => {
    if (preview.on) { setManual(true); setClosed(false); setAdventGateStatus('took'); setOpen(true); return; }
    const today = todayDoor();
    if (!uid || !today) return;
    void fetchMyAdventDays().then((draws) => {
      if (!draws) { notifyErr('Could not open the calendar. Try again.'); return; }
      markShownToday(uid, today);
      setDecided({ uid, today, draws, preview: { on: false } });
      setManual(true);
      setClosed(false);
      setAdventGateStatus('took');
      setOpen(true);
    });
  }), [uid, preview.on]);

  const close = useCallback(() => { setOpen(false); setClosed(true); setManual(false); }, []);

  if (!open || !ready || (excluded && !manual)) return null;
  return (
    <AdventDialog
      uid={ready.uid}
      today={ready.today}
      initialDraws={ready.draws}
      preview={ready.preview}
      displayName={profile?.display_name ?? ''}
      onClose={close}
    />
  );
}
