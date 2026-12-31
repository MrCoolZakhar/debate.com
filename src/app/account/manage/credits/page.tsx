'use client';

// Manage account: Plan and Credits, two cards (Peter, 29 Dec 2026): a gift banner while a gift waits to be
// opened, Your credits (CreditsCard.tsx) beside the plan (id "plan", PlanCard.tsx), the ways to use credits,
// then Activity (ActivityCard.tsx).

import { useAuth } from '@/components/AuthProvider';
import CrispButton from '@/components/CrispButton';
import { GavelIcon } from '@/components/GavelIcon';
import { giftLabel, useReceivedGifts, useReloadOnGiftClose } from '@/lib/giftVouchers';
import { OUTFIT } from '../../accountUi';
import { AccountHero, RaisedCard, RAISED, INK } from '../../accountShell';
import PlanCard from './PlanCard';
import CreditsCard, { CreditUses } from './CreditsCard';
import ActivityCard from './ActivityCard';

const CSS = `
.gv-pc{container:gv-pc/inline-size;display:grid;gap:18px}
.gv-pc-two{display:grid;gap:18px}
.gv-pc-card{position:relative;display:flex;flex-direction:column;container:gv-pc-card/inline-size;min-width:0}
.gv-pc-h{margin:0;font-family:${OUTFIT};font-size:24px;font-weight:800;letter-spacing:-0.025em;line-height:1.2;color:${INK}}
.gv-pc-pile{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:6px 0 10px}
.gv-pc-count{margin:0;font-family:${OUTFIT};font-weight:800;letter-spacing:-0.05em;line-height:1;color:${INK};font-variant-numeric:tabular-nums}
.gv-pc-heap,.gv-pc-coin{width:40%;max-width:200px;height:auto;flex:none;filter:drop-shadow(0 8px 10px rgba(60,44,20,.24))}
.gv-pc-coin{width:31%;max-width:124px;margin-right:12px}
.gv-pc-uses{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gv-pc-use{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:16px 12px;border:none;border-radius:20px;background:#FFFFFF;box-shadow:${RAISED};cursor:pointer;
  font-family:${OUTFIT};font-size:15.5px;font-weight:700;line-height:1.25;color:${INK};text-align:center;text-decoration:none}
.gv-pc-use:focus{outline:none}
.gv-pc-use:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-pc .gv-mtabs{background:#F0EADC;box-shadow:none}
@container gv-pc (max-width:460px){.gv-pc .gv-mtabs{display:flex;gap:2px}.gv-pc .gv-mtab{flex:1 1 auto;justify-content:center;gap:4px;padding:0 5px;font-size:13px}}
@container gv-pc (min-width:700px){
  .gv-pc-two{grid-template-columns:1fr 1fr}
  .gv-pc-uses{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
}
@container gv-pc (min-width:940px){
  .gv-pc-use{flex-direction:row;justify-content:flex-start;gap:14px;padding:16px 18px;font-size:16px;text-align:start}
}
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
      <GavelIcon name="gift" size={60} />
      <p className="flex-1 min-w-0 [overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: OUTFIT, fontSize: 16.5, lineHeight: 1.45, color: INK }}>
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
      <AccountHero title="Plan and credits" />
      <GiftBanner />
      <div className="gv-pc">
        <div className="gv-pc-two">
          <CreditsCard />
          <PlanCard />
        </div>
        <CreditUses />
        <ActivityCard />
      </div>
    </div>
  );
}
