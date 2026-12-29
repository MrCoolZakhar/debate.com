'use client';

// Plan and Credits: the balance as one big number beside the coins (Peter, 29 Dec 2026), Top up through the
// credits pop-up and Gift credits through the gift pop-up. `CreditUses` is the row of ways to use them.

import Link from '@/app/conferences/IntentLink';
import CrispButton from '@/components/CrispButton';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import { useCredits } from '@/hooks/useCredits';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { openGiftPopup } from '@/lib/giftVouchers';
import { useUnlimitedDetail } from '@/lib/subscriptionManage';
import { OUTFIT } from '../../accountUi';
import { RaisedCard, INK, INK_SOFT } from '../../accountShell';

export default function CreditsCard() {
  const { balance, loading } = useCredits();
  const { detail } = useUnlimitedDetail();
  const text = balance === null ? (loading ? '…' : '0') : balance.toLocaleString('en-US');
  const many = (balance ?? 0) > 1;
  const line = detail && detail.status !== 'none'
    ? 'They stay here while you are on Unlimited'
    : (balance ?? 0) > 0
      ? `Enough for ${text} ${balance === 1 ? 'application' : 'applications'}`
      : '1 credit per application, back if you are turned down';
  return (
    <RaisedCard className="gv-pc-card" aria-labelledby="gv-credits-title">
      <h2 id="gv-credits-title" className="gv-pc-h flex items-center" style={{ minHeight: 46 }}>Your credits</h2>
      <div className="my-auto">
        <div className="gv-pc-pile">
          <p className="gv-pc-count" aria-live="polite" style={{ fontSize: text.length > 4 ? 'clamp(46px,16cqi,76px)' : text.length > 2 ? 'clamp(66px,21cqi,96px)' : 'clamp(88px,26cqi,120px)' }}>
            {text}<span className="sr-only">{balance === 1 ? ' credit' : ' credits'}</span>
          </p>
          {/* A pile when there are several, one coin otherwise. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={many ? 'gv-pc-heap' : 'gv-pc-coin'} src={many ? '/credit-token-heap.webp' : '/credit-token.webp'} alt="" aria-hidden />
        </div>
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 18, lineHeight: 1.4, color: INK }}>{line}</p>
        <p style={{ margin: '4px 0 22px', fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.4, color: INK_SOFT }}>Credits never expire</p>
      </div>
      <div className="flex gap-2.5">
        <CrispButton size={56} className="flex-1" onClick={() => openCreditsPopup({ context: 'manage' })}>Top up</CrispButton>
        <CrispButton size={56} tone="line" onClick={() => openGiftPopup({ kind: 'credits' })}>Gift credits</CrispButton>
      </div>
    </RaisedCard>
  );
}

const WAYS: { icon: GavelIconName; title: string; href?: string; onClick?: () => void }[] = [
  { icon: 'ticket', title: 'Apply to conferences', href: '/explore' },
  { icon: 'books', title: 'Unlock premium guides', href: '/guides' },
  { icon: 'megaphone', title: 'Spotlight a conference', href: '/store' },
  { icon: 'gift', title: 'Send them as a gift', onClick: () => openGiftPopup({ kind: 'credits' }) },
];

export function CreditUses() {
  return (
    <nav className="gv-pc-uses" aria-label="Ways to use them">
      {WAYS.map((w) => {
        const inner = <><GavelIcon name={w.icon} size={60} /><span>{w.title}</span></>;
        return w.href
          ? <Link key={w.title} href={w.href} className="gv-pc-use gv-acct-card-link">{inner}</Link>
          : <button key={w.title} type="button" className="gv-pc-use gv-acct-card-link" onClick={w.onClick}>{inner}</button>;
      })}
    </nav>
  );
}
