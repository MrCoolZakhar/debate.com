'use client';

// ── Mounted once in the root layout, right after <PurchasePopupHost /> ──────
//
// Renders the Send a Gift pop-up while the store says it is open
// (openGiftPopup(), src/lib/giftVouchers.ts), and handles the return from a
// hosted or 3-D Secure card payment on ANY page: ?gift=sent&session_id=... says
// the gift is on its way, ?gift=cancelled is cleared with no message. A signed-out
// person who presses a gift button is asked to sign in first.

import { Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { loadPopup } from '@/lib/loadPopup';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';
import { closeGiftPopup, useGiftPopup } from '@/lib/giftVouchers';
import { openAuth } from '@/lib/authModal';
import { notifyOk } from '@/lib/appNotify';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';

const SendGiftPopup = dynamic(loadPopup(() => import('./SendGiftPopup'), 'asked'), { ssr: false });

export default function GiftHost() {
  const st = useGiftPopup();
  const { user, loading } = useAuth();
  const signedOut = !loading && !user;

  useEffect(() => {
    if (st.open && signedOut) {
      closeGiftPopup();
      openAuth({ title: 'Sign In to Send a Gift' });
    }
  }, [st.open, signedOut]);

  return (
    <>
      <Suspense fallback={null}><GiftReturnHandler /></Suspense>
      {st.open && user ? <SendGiftPopup key={st.nonce} request={st.request} /> : null}
    </>
  );
}

function GiftReturnHandler() {
  const sp = useSearchParams();
  const gift = sp.get('gift');
  useEffect(() => {
    if (gift !== 'sent' && gift !== 'cancelled') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('gift');
    url.searchParams.delete('session_id');
    const q = url.searchParams.toString();
    replaceUrlInPlace(url.pathname + (q ? `?${q}` : '') + url.hash);
    if (gift === 'sent') {
      notifyOk('Payment received. Your gift is on its way.');
      refreshCreditsEverywhere();
    }
  }, [gift]);
  return null;
}
