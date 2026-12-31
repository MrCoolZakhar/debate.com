'use client';

// Site-wide pop-ups, loaded only when they can open (Vercel cost, owner 4 Dec
// 2026: every page downloaded all 16 of them up front, about a quarter of the
// JavaScript on /munillion). Nothing about WHEN or IN WHAT ORDER they open changes:
//
//   - SignedInGatesLazy: the account-only gates (SignedInGates.tsx), one chunk,
//     fetched once someone is signed in. Every one of them returns nothing for
//     a signed-out visitor, so a signed-out visitor loses nothing.
//   - SignedOutAdventLazy: the advent calendar also shows signed out (no doors
//     opened), so a signed-out visitor gets just that one, on its own.
//   - The three pop-ups any button can open (log in, buy credits, send a gift)
//     are fetched the first time they are asked for: by their store, or by the
//     query string that opens them (?auth=, ?credits= / ?unlimited=, ?gift=).
//     Each host reads the store's current state when it mounts, so a request
//     made before its chunk arrived still opens it, a moment later.
//   - SiteNotifications: the success and error messages. Its stack is fetched with
//     the first message, or shortly after the page loads once someone is signed in.

import dynamic from 'next/dynamic';
import { Suspense, useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { useAuthModal } from '@/lib/authModal';
import { usePurchasePopup } from '@/lib/purchasePopup';
import { useGiftPopup } from '@/lib/giftVouchers';
import { useOutsidePreviewFrame } from '@/lib/usePreviewFrame';
import { loadPopup } from '@/lib/loadPopup';
import { isQuickVisitPage } from '@/lib/quickVisit';
import SiteNotifications from '@/components/notifications/SiteNotifications';

const SignedInGates = dynamic(loadPopup(() => import('./SignedInGates'), 'extra'), { ssr: false });
const AdventGate = dynamic(loadPopup(() => import('@/components/advent/AdventGate'), 'extra'), { ssr: false });
const AuthModalHost = dynamic(loadPopup(() => import('@/components/auth/AuthModal'), 'asked'), { ssr: false });
const PurchasePopupHost = dynamic(loadPopup(() => import('@/components/purchase/PurchasePopupHost'), 'asked'), { ssr: false });
const GiftHost = dynamic(loadPopup(() => import('@/components/gifts/GiftHost'), 'asked'), { ssr: false });

// From then on the calendar never opens by itself (adventIsOver in src/lib/advent.ts; not imported, it is a big file).
const ADVENT_DOORS_OVER = Date.now() >= Date.UTC(2026, 11, 25, 6);
const adventPreview = () => typeof window !== 'undefined' && window.location.search.includes('advent_preview');

/** True from the first moment `now` is true, for the rest of the visit (a host stays mounted once loaded). */
function useLatch(now: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { if (now && !on) setOn(true); }, [now, on]); // eslint-disable-line react-hooks/set-state-in-effect
  return on || now;
}

function Hosts() {
  const sp = useSearchParams();
  const auth = useLatch(useAuthModal().open || !!sp.get('auth'));
  const purchase = useLatch(usePurchasePopup().open || !!sp.get('credits') || !!sp.get('unlimited'));
  const gift = useLatch(useGiftPopup().open || !!sp.get('gift'));
  return (
    <>
      {/* Mounted in the order the layout always used: purchase before auth, so a
          sign-in raised from inside the purchase pop-up renders on top. */}
      {purchase && <PurchasePopupHost />}
      {gift && <GiftHost />}
      {auth && <AuthModalHost />}
    </>
  );
}

export default function LazyGlobals() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  // The launch track's phone shows only the conference page: no pop-up, gate,
  // auth prompt or advent door ever opens inside it (src/lib/previewFrame.ts).
  // Decided after mount, so nothing in it is even downloaded there.
  const outsideFrame = useOutsidePreviewFrame();
  if (!outsideFrame) return null;
  return (
    <>
      <SiteNotifications preload={!!user} />
      <Suspense fallback={null}><Hosts /></Suspense>
      {loading ? null : user ? <SignedInGates /> : ADVENT_DOORS_OVER && isQuickVisitPage(pathname) && !adventPreview() ? null : <AdventGate />}
    </>
  );
}
