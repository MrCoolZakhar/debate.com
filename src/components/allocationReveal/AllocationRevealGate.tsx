'use client';

/**
 * AllocationRevealGate: mounted once in the root layout, LAST in line after
 * every other gate. When a signed-in delegate's allocation has been SENT and
 * they have not seen it yet, it reveals the seat once ("You Are Spain",
 * AllocationRevealDialog; data and the seen mark in src/lib/allocationReveal.ts).
 *
 * When: the first full page load after the allocation is sent, read once per
 * page load per account (client navigation keeps the answer). Never on the
 * paths "Your room is live" stays off (session routes, /join, auth, apply,
 * pay, drafts, invites, unsubscribe; `isLiveRoomsExcludedPath`). On that
 * conference's own role page it does not open: the page shows the seat, so the
 * visit marks it seen instead.
 *
 * Once: every way of closing it (X, Later, Escape, the backdrop) and "Open
 * your role page" mark it seen in the database (`mark_items_seen`, synced
 * across devices). Leaving the page without touching it leaves it unseen, so
 * it comes back on the next visit.
 *
 * Never stacks: it waits while `useBasicsGateBlocking()` is true (the sign-in
 * pop-up, nationality and date of birth, the name gate) and while any other
 * modal is on screen (polled like LiveRoomsGate, and it only opens after two
 * clear checks in a row, so the gates above always get their turn first).
 * "Your room is live" wins outright: if the person has a live room this visit,
 * the reveal waits for a later visit and is not marked seen.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { loadPopup } from '@/lib/loadPopup';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { usePopupGatesBlocking } from '@/lib/basicsGateState';
import { useLiveRooms } from '@/lib/liveRooms';
import { isLiveRoomsExcludedPath } from '@/components/liveRooms/liveRoomsExcluded';
import { fetchAllocationReveal, markRevealSeen, type AllocationReveal } from '@/lib/allocationReveal';

const AllocationRevealDialog = dynamic(loadPopup(() => import('./AllocationRevealDialog'), 'extra'), { ssr: false });

const REVEAL_ATTR = 'data-allocation-reveal';
const POLL_MS = 700;

function otherModalOnScreen(): boolean {
  if (typeof document === 'undefined') return false;
  const mine = (el: Element) => !!el.closest(`[${REVEAL_ATTR}]`);
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if (!mine(el) && (el as HTMLElement).getClientRects().length > 0) return true;
  }
  const layers = document.querySelectorAll('.fixed.inset-0');
  for (const el of Array.from(layers)) {
    if (mine(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.pointerEvents !== 'none' && cs.display !== 'none' && cs.visibility !== 'hidden') return true;
  }
  return false;
}

export default function AllocationRevealGate() {
  const pathname = usePathname();
  const { user, session, loading: authLoading } = useAuth();
  const blocking = usePopupGatesBlocking();
  const excluded = isLiveRoomsExcludedPath(pathname);
  const uid = authLoading ? null : user?.id ?? null;

  // The answer is kept per account, so a sign-out or a different account never sees another's.
  // `reveal`: undefined = not read yet in this page load, null = nothing to reveal.
  const [answer, setAnswer] = useState<{ uid: string; value: AllocationReveal | null } | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const readFor = useRef<string | null>(null);
  const answered = !!uid && answer?.uid === uid;
  useEffect(() => {
    if (!uid || excluded || answered || readFor.current === uid) return;
    readFor.current = uid;
    let cancelled = false;
    fetchAllocationReveal(uid)
      .then((r) => { if (!cancelled) setAnswer({ uid, value: r }); })
      .catch(() => { if (!cancelled) setAnswer({ uid, value: null }); });
    return () => { cancelled = true; readFor.current = null; };
  }, [uid, excluded, answered]);
  const raw = uid && answer?.uid === uid ? answer.value : undefined;
  const reveal = raw && raw.allocationId !== dismissedId ? raw : raw === undefined ? undefined : null;

  // "Your room is live" wins: read the same cached answer it uses (no extra request
  // while that gate has a fresh one), only once there is something to reveal.
  const { entries: liveEntries } = useLiveRooms(uid, session?.access_token ?? null, {
    enabled: !!reveal && !excluded, maxAgeMs: 3 * 60 * 1000,
  });
  const liveRoomFirst = !!liveEntries && liveEntries.length > 0;

  // On that conference's own role page: the page shows the seat, so the visit counts as seen.
  const onItsRolePage = !!reveal && !!pathname && pathname.startsWith(`/conferences/${reveal.conference.slug}/role`);
  const revealId = reveal ? reveal.allocationId : null;
  useEffect(() => {
    if (!onItsRolePage || !uid || !revealId) return;
    let cancelled = false;
    void markRevealSeen(uid, revealId).then(() => { if (!cancelled) setDismissedId(revealId); });
    return () => { cancelled = true; };
  }, [onItsRolePage, uid, revealId]);

  const wanted = !!reveal && !!uid && !excluded && !onItsRolePage && liveEntries !== null && !liveRoomFirst;

  // Open only after two clear checks in a row; step aside if another modal opens later.
  const [clear, setClear] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let streak = 0;
    const id = window.setInterval(() => {
      streak = otherModalOnScreen() ? 0 : streak + 1;
      setClear(streak >= 2);
    }, POLL_MS);
    return () => { window.clearInterval(id); setClear(false); };
  }, [wanted]);

  const close = useCallback(() => {
    if (!uid || !revealId) return;
    setDismissedId(revealId);
    void markRevealSeen(uid, revealId);
  }, [uid, revealId]);

  if (!wanted || blocking || !clear || !reveal) return null;
  return <AllocationRevealDialog reveal={reveal} onOpen={close} onClose={close} />;
}
