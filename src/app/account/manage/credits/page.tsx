'use client';

// Manage account: Plan and Credits (prompt 16, owner Christian, 2 Dec 2026: the
// old Credits and Subscription pages merged). The title, a gift banner while a
// gift waits to be opened, Your Plan (id "plan", PlanCard.tsx) beside Your
// Credits (CreditsCard.tsx), then Activity (ActivityCard.tsx) full width. Every
// card is the account pages' own RaisedCard and CardHead.

import { Gift } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import CrispButton from '@/components/CrispButton';
import { giftLabel, useReceivedGifts, useReloadOnGiftClose } from '@/lib/giftVouchers';
import { OUTFIT, T } from '../../accountUi';
import { AccountHero, RaisedCard, DEEP_GOLD, INK } from '../../accountShell';
import PlanCard from './PlanCard';
import CreditsCard from './CreditsCard';
import ActivityCard from './ActivityCard';

const CSS = `
.gv-pc-grid{display:grid;grid-template-columns:1fr;gap:20px;align-items:start}
@media (min-width:1100px){.gv-pc-grid{grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:24px}}
`;

function GiftBanner() {
  const { user } = useAuth();
  const received = useReceivedGifts(user?.id ?? null);
  const available = (received?.gifts ?? []).filter((g) => g.state === 'available');
  if (!received || received.available <= 0 || available.length === 0) return null;
  const newest = available.reduce((a, b) => (Date.parse(b.sent_at ?? '') > Date.parse(a.sent_at ?? '') ? b : a));
  const more = available.length - 1;
  const label = giftLabel(newest.kind, newest.amount);
  return (
    <RaisedCard className="flex flex-col sm:flex-row sm:items-center gap-4 mb-5" aria-label="A gift for you">
      <Gift size={30} strokeWidth={1.5} aria-hidden style={{ color: DEEP_GOLD, flexShrink: 0 }} />
      <p className="flex-1 min-w-0 [overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body + 1, lineHeight: 1.45, color: INK }}>
        <b>{newest.sender_name} sent you a gift.</b>{' '}
        {label.charAt(0).toUpperCase() + label.slice(1)} is waiting for you{more > 0 ? `, and ${more} more` : ''}
      </p>
      <CrispButton tone="forest" href="/account/manage/gifts" className="self-start sm:self-center">Open it</CrispButton>
    </RaisedCard>
  );
}

export default function PlanAndCreditsPage() {
  useReloadOnGiftClose();
  return (
    <div>
      <style>{CSS}</style>
      <AccountHero title="Plan and Credits" />
      <GiftBanner />
      <div className="gv-pc-grid">
        <PlanCard />
        <CreditsCard />
      </div>
      <div className="mt-6">
        <ActivityCard />
      </div>
    </div>
  );
}
