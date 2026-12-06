'use client';

// Gift 10 of the advent calendar (Christian, 6 Dec 2026): Sponsored Day. From 06:00 UTC 10 Dec to 06:00 UTC
// 11 Dec no application takes a Gavelling credit: the database short-circuits the credit gate and every
// conference reads as credit sponsored (gavelling_sponsored_now). This card only tells the person and sends
// them to Explore. Design canvas "Advent Gifts 8 to 20", gift 10 boards. Never odds, limits or counts.

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { AdventDraw } from '@/lib/advent';
import { GiftCountdown, GiftFrame, TermsLine } from './giftCardFrame';

const WINE = '#9E2A2B';
const RIBBON = 'linear-gradient(90deg, #7E1F20, #9E2A2B 50%, #B8413F)';

function Paper() {
  return (
    <>
      <span style={{
        position: 'absolute', inset: 0, opacity: 0.09,
        background: `radial-gradient(circle, ${WINE} 1.6px, transparent 2px) 0 0 / 46px 46px, radial-gradient(circle, ${WINE} 1.1px, transparent 1.5px) 23px 23px / 46px 46px`,
      }} />
      <span style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 14, background: RIBBON }} />
      <span style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 14, background: RIBBON }} />
    </>
  );
}

const CSS = `
.gf10 .gf-visual{justify-content:flex-start;padding-left:24px}
@media (max-width:759px){.gf10 .gf-visual{justify-content:center;padding-left:0}}
/* The opening moment: a wine box shakes twice, the FREE tag springs out of it with a few sparkles. */
.gf10-box{position:absolute;left:50%;bottom:14%;width:150px;height:100px;margin-left:-75px;border-radius:8px;background:linear-gradient(160deg,#B8413F,#7E1F20);box-shadow:0 14px 26px rgba(80,30,20,.3);animation:gf10Shake 350ms ease-in-out both}
.gf10-box::before{content:'';position:absolute;left:0;right:0;top:0;height:54px;background:linear-gradient(160deg,#9E2A2B,#6E1C1D);clip-path:polygon(0 0,100% 0,50% 100%);border-radius:8px 8px 0 0}
@keyframes gf10Shake{0%,100%{transform:none}20%,60%{transform:rotate(-5deg)}40%,80%{transform:rotate(5deg)}}
.gf10-pop{position:absolute;left:50%;top:50%;z-index:1;transform:translate(-50%,-30%) scale(0);animation:gf10Pop 550ms cubic-bezier(.2,.9,.3,1.3) 350ms both}
@keyframes gf10Pop{0%{transform:translate(-50%,0) scale(0) rotate(0)}70%{transform:translate(-50%,-30%) scale(1.15) rotate(-8deg)}100%{transform:translate(-50%,-30%) scale(1) rotate(-8deg)}}
.gf10-spark{position:absolute;left:50%;top:50%;width:8px;height:8px;opacity:0;animation:gf10Spark 600ms ease-out 650ms both}
@keyframes gf10Spark{0%{opacity:0;transform:translate(-50%,-50%) rotate(45deg)}20%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(45deg)}}
`;

const SPARKS = [
  { dx: -170, dy: -90, c: '#9E2A2B' }, { dx: 160, dy: -110, c: '#EED98A' }, { dx: -120, dy: 60, c: '#EED98A' },
  { dx: 190, dy: 30, c: '#9E2A2B' }, { dx: 20, dy: -150, c: '#B08A2E' }, { dx: -40, dy: 110, c: '#B8413F' },
];

function Opening() {
  return (
    <>
      <style>{CSS}</style>
      <span className="gf10-box" />
      <span className="gf10-pop"><TagShape still /></span>
      {SPARKS.map((p, i) => (
        <span key={i} className="gf10-spark" style={{ background: p.c, ['--dx' as string]: `${p.dx}px`, ['--dy' as string]: `${p.dy}px` } as CSSProperties} />
      ))}
    </>
  );
}

function Tag() {
  return (
    <>
      <style>{CSS}</style>
      <TagShape />
    </>
  );
}

/** The wine gift tag: 290 x 168, tilted -8 deg, floating (still inside the opening moment, which tilts it). */
function TagShape({ still = false }: { still?: boolean }) {
  return (
    <div className={still ? undefined : 'gf-float'} style={{ filter: 'drop-shadow(0 18px 26px rgba(80,30,20,.28))' }}>
      <div style={{ position: 'relative', width: 290, maxWidth: '72vw', aspectRatio: '330 / 190', transform: still ? undefined : 'rotate(-8deg)' }}>
        <svg viewBox="0 0 330 190" width="100%" height="100%" aria-hidden style={{ position: 'absolute', inset: 0 }}>
          <defs>
            <linearGradient id="gf10tag" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#B8413F" />
              <stop offset="1" stopColor="#7E1F20" />
            </linearGradient>
          </defs>
          <path d="M70 8 H312 Q322 8 322 18 V172 Q322 182 312 182 H70 Q62 182 56 176 L12 104 Q8 95 12 86 L56 14 Q62 8 70 8 Z" fill="url(#gf10tag)" />
          <path d="M74 20 H304 Q310 20 310 26 V164 Q310 170 304 170 H74 Q69 170 65 166 L26 101 Q23 95 26 89 L65 24 Q69 20 74 20 Z" fill="none" stroke="#FFF3EE" strokeOpacity=".7" strokeWidth="2" strokeDasharray="7 6" />
          <circle cx="52" cy="95" r="11" fill="#FFF3EE" stroke="#B08A2E" strokeWidth="4" />
        </svg>
        <div style={{ position: 'absolute', left: '22%', right: '4%', top: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#FFF3EE', gap: 6 }}>
          <span style={{ fontSize: 56, fontWeight: 900, lineHeight: 1 }}>FREE</span>
          <span className="av-px" style={{ fontSize: 13, textAlign: 'center' }}>APPLICATIONS ALL DAY</span>
        </div>
      </div>
    </div>
  );
}

export default function SponsoredDayDoorCard({ draw, onClose, intro = false }: { draw: AdventDraw; onClose: () => void; intro?: boolean }) {
  const w = draw.window ?? { startsAt: '2026-12-10T06:00:00Z', endsAt: '2026-12-11T06:00:00Z' };
  return (
    <GiftFrame
      background="radial-gradient(80% 70% at 30% 45%, #FFFDF6 0%, #F3EEDF 60%, #E6DCC4 100%)"
      ink="#1C1410"
      eyebrow="GIFT 10 · SPONSORED DAY"
      eyebrowColor={WINE}
      title="Apply for"
      accent="Free"
      accentColor={WINE}
      deco={<Paper />}
      className="gf10"
      cols={{ visual: 340, text: 560 }}
      intro={intro ? <Opening /> : null}
      introName={{ eyebrow: 'GIFT 10', name: 'Free Applications' }}
      keepDecoInIntro
      visual={<Tag />}
      panelStyle={{ background: '#FFFDF6' }}
    >
      <p className="av-px" style={{ color: WINE }}>NO CREDITS TODAY</p>
      <h3 className="gf-h">Gavelling sponsors every application today</h3>
      <p className="gf-p" style={{ color: '#4A3F33' }}>
        Apply to any conference on Gavelling until 06:00 UTC tomorrow and we will sponsor the credit. There is no limit: apply to as many as you would like.
      </p>
      <GiftCountdown window={w} accent={WINE} box="#FFFDF6" ring="#D9D0BE" ink="#1C1410" />
      <div className="gf-btns">
        <Link className="gf-btn" href="/conferences/explore" onClick={onClose} style={{ background: WINE, color: '#FFF3EE', boxShadow: '0 4px 0 #6E1C1D' }}>
          Find a conference
          <ArrowRight size={18} strokeWidth={1.8} aria-hidden />
        </Link>
      </div>
      <TermsLine id="sponsored-day" />
    </GiftFrame>
  );
}
