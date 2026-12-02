'use client';

// Plan and Credits: Your Credits (prompt 16). The balance (the same shared read
// the header counter uses), Top up through the credits pop-up, Gift credits
// through the gift pop-up, then the ways to use them (the owner wants these in
// place of the old year figures).

import Link from 'next/link';
import { BookOpen, Gift, Megaphone, Search, type LucideIcon } from 'lucide-react';
import { useCredits } from '@/hooks/useCredits';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { openGiftPopup } from '@/lib/giftVouchers';
import { OUTFIT, T } from '../../accountUi';
import { CardHead, RaisedCard, FOREST, INK, INK_SOFT } from '../../accountShell';

const SMALL_BTN: React.CSSProperties = { minHeight: 44, padding: '0 14px', fontSize: T.body };

const WAYS: { Icon: LucideIcon; title: string; line: string; label: string; href?: string; onClick?: () => void }[] = [
  { Icon: Search, title: 'Apply to conferences', line: '1 credit each, back if turned down', label: 'Explore', href: '/conferences/explore' },
  { Icon: BookOpen, title: 'Unlock premium guides', line: 'Position papers, speeches and more', label: 'Guides', href: '/guides' },
  { Icon: Megaphone, title: 'Spotlight a conference', line: 'Promotions and extra emails, in the Store', label: 'Store', href: '/store' },
  { Icon: Gift, title: 'Send them as a gift', line: 'To a friend or your delegation', label: 'Gift', onClick: () => openGiftPopup({ kind: 'credits' }) },
];

export default function CreditsCard() {
  const { balance, loading } = useCredits();
  const text = balance === null ? (loading ? '…' : '0') : balance.toLocaleString('en-US');
  return (
    <RaisedCard aria-labelledby="gv-credits-title">
      <CardHead title={<span id="gv-credits-title">Your Credits</span>} />
      <div className="flex items-center gap-3" aria-live="polite">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/credit-token.webp" alt="" aria-hidden width={44} height={44} style={{ flexShrink: 0 }} />
        <p className="flex items-baseline flex-wrap gap-x-2" style={{ margin: 0 }}>
          <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 'clamp(40px, 6vw, 52px)', lineHeight: 1, letterSpacing: '-0.03em', color: FOREST, fontVariantNumeric: 'tabular-nums' }}>
            {text}
          </span>
          <span style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: T.body + 1, color: INK }}>{balance === 1 ? 'credit' : 'credits'}</span>
        </p>
      </div>
      <p style={{ margin: '8px 0 0', fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>Credits never expire</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="gv-acct-btn" onClick={() => openCreditsPopup({ context: 'manage' })}>Top up</button>
        <button type="button" className="gv-acct-btn2" onClick={() => openGiftPopup({ kind: 'credits' })}>Gift credits</button>
      </div>

      <p style={{ margin: '28px 0 0', fontFamily: OUTFIT, fontSize: T.body + 1, fontWeight: 800, color: INK }}>Ways to use them</p>
      <ul style={{ margin: '10px 0 0', padding: 0, listStyle: 'none' }}>
        {WAYS.map((w, i) => (
          <li
            key={w.title}
            className="flex items-center gap-3 py-3"
            style={{ borderTop: i === 0 ? 'none' : '1px solid rgba(221,212,192,0.7)' }}
          >
            <w.Icon size={22} strokeWidth={1.5} aria-hidden style={{ color: INK, flexShrink: 0 }} />
            <span className="min-w-0 flex-1" style={{ fontFamily: OUTFIT }}>
              <span style={{ display: 'block', fontSize: T.body, fontWeight: 700, color: INK, lineHeight: 1.35 }}>{w.title}</span>
              <span style={{ display: 'block', fontSize: T.caption + 1, color: INK_SOFT, lineHeight: 1.4 }}>{w.line}</span>
            </span>
            {w.href ? (
              <Link href={w.href} className="gv-acct-btn2" style={SMALL_BTN}>{w.label}</Link>
            ) : (
              <button type="button" className="gv-acct-btn2" style={SMALL_BTN} onClick={w.onClick}>{w.label}</button>
            )}
          </li>
        ))}
      </ul>
    </RaisedCard>
  );
}
