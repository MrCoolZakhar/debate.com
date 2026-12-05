'use client';

// Manage account: Gifts and Codes (prompt 16, owner Christian, 2 Dec 2026: the
// old Promo code page plus gifts). Have a Code? with the three counts, Gifts for
// You, Gifts You Sent. A redeem, an activation or a gift sent from the pop-up
// reloads both lists and the counts (useReceivedGifts is shared with the rail).

import { useCallback, useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { GoldWord } from '@/components/BrandHeading';
import { friendlyError } from '@/lib/friendlyError';
import { fetchSentGifts, openGiftPopup, reloadReceivedGifts, useReceivedGifts, useReloadOnGiftClose, type SentGift } from '@/lib/giftVouchers';
import { AccountHero, HeroOverlap } from '../../accountShell';
import CodeCard from './CodeCard';
import PrizeVouchers from './PrizeVouchers';
import GiftsForYou from './GiftsForYou';
import GiftsYouSent from './GiftsYouSent';

export default function GiftsAndCodesPage() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const received = useReceivedGifts(uid);
  const [sent, setSent] = useState<{ uid: string; rows: SentGift[] } | null>(null);
  const [sentError, setSentError] = useState('');

  const loadSent = useCallback(() => {
    if (!uid) return;
    void fetchSentGifts().then(
      (rows) => { setSent({ uid, rows }); setSentError(''); },
      (e) => setSentError(friendlyError(e, 'Could not load the gifts you sent. Refresh the page to try again.')),
    );
  }, [uid]);

  useEffect(() => { loadSent(); }, [loadSent]);
  useReloadOnGiftClose(loadSent);

  const reloadAll = useCallback(() => { reloadReceivedGifts(); loadSent(); }, [loadSent]);

  return (
    <div>
      <AccountHero
        label="Manage account"
        title={<>Gifts and <GoldWord>Codes</GoldWord></>}
        line="Every gift you have received and sent, and where you redeem a code"
        aside={(
          <button type="button" className="gv-acct-btn" onClick={() => openGiftPopup()}>
            <Gift size={18} strokeWidth={1.5} aria-hidden />
            Send a gift
          </button>
        )}
      />
      <HeroOverlap>
        <div className="flex flex-col gap-6">
          <PrizeVouchers uid={uid} />
          <CodeCard received={received} onRedeemed={reloadAll} />
          <GiftsForYou received={received} uid={uid} />
          <GiftsYouSent sent={sent && sent.uid === uid ? sent.rows : null} error={sentError} />
        </div>
      </HeroOverlap>
    </div>
  );
}
