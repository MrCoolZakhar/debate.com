'use client';

// The band at the top of /store and /store/credits while the Christmas discount (advent gift 6) runs
// (canvas "Advent Door 6: Big Discount Day", boards Store and Badges). With the person's %: "30% off all
// credits until New Year's Eve"; before they open gift 6: the teaser to open it (signed out: to sign up).
// Otherwise nothing renders. The calendar is gifts, never doors, in every word a person reads (owner,
// 5 Dec 2026). No odds or caps in any copy.

import type { CSSProperties } from 'react';
import { Press_Start_2P } from 'next/font/google';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { openAdventCalendar } from '@/lib/advent';
import { doorSixTeaserLive, useCreditDiscount } from '@/lib/creditDiscount';
import { DiscountTag } from './DiscountTag';

const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });

const BAND: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '10px 16px',
  padding: '12px 20px', background: 'repeating-linear-gradient(135deg, #B3242B 0 14px, #9A1E25 14px 28px)',
  borderBottom: '2px solid #EED98A', color: '#FFF8EE', textAlign: 'center',
};
const WORDS: CSSProperties = { fontFamily: 'var(--font-brand), Inter, sans-serif', fontSize: 19, fontWeight: 900, letterSpacing: '0.01em', lineHeight: 1.25 };
const LINK: CSSProperties = {
  border: 0, background: 'none', padding: 0, color: '#FFF8EE', fontFamily: 'var(--font-brand), Inter, sans-serif',
  fontSize: 15, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer',
};

export default function ChristmasDiscountStrip() {
  const { user, loading } = useAuth();
  const { pct, known } = useCreditDiscount();
  if (pct) {
    return (
      <div style={BAND} role="note">
        <DiscountTag pct={pct} size="lg" />
        <span style={WORDS}>{pct}% off all credits until New Year&apos;s Eve</span>
        <span className={pixel.className} style={{ fontSize: 10, color: '#EED98A' }}>ENDS 24 DEC</span>
      </div>
    );
  }
  if (loading || !known || !doorSixTeaserLive()) return null;
  return (
    <div style={BAND} role="note">
      <DiscountTag pct={null} size="lg" />
      <span style={WORDS}>{user ? 'Open gift 6 to win up to 80% off credits' : 'Sign up and open gift 6 to win up to 80% off credits'}</span>
      {user ? (
        <button type="button" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]" style={LINK} onClick={() => openAdventCalendar()}>Open the calendar</button>
      ) : (
        <button type="button" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]" style={LINK} onClick={() => openAuth()}>Sign up</button>
      )}
    </div>
  );
}
