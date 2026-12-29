'use client';

// Gift 20 of the advent calendar (owners, 15 Dec 2026): Gavelling Unlimited for life, one payment, on sale from
// 06:00 UTC 20 Dec 2026 to 06:00 UTC 1 Jan 2027 (the window is the draw's special; the price and whether the
// person already has it come from unlimited_lifetime_offer() through useLifetimeOffer, never typed here).
// Design canvas "Advent Gifts 8 to 20", board Gift20. NO SHINE (Christian, 15 Dec 2026): the price and the main
// button are one flat gold, no gradient, glow, drop shadow, sheen or sparkle. The confetti falls behind the
// text, CSS only, from a fixed list so the server and the browser agree; none under reduced motion.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { Infinity as InfinityIcon } from 'lucide-react';
import type { AdventDraw } from '@/lib/advent';
import { formatUsd } from '@/lib/creditPricing';
import { useLifetimeOffer } from '@/lib/lifetimeOffer';
import { openUnlimitedPopup } from '@/lib/purchasePopup';
import { GiftCountdown, GiftFrame, TermsLine } from './giftCardFrame';

const SKY = '#7FC8F8';
const INK = '#F3F7FC';
const GOLD = '#EED98A';
const FALLBACK_WINDOW = { startsAt: '2026-12-20T06:00:00Z', endsAt: '2027-01-01T06:00:00Z' };

export const INFINITY_PATH = 'M100 55 C80 20, 25 20, 25 55 C25 90, 80 90, 100 55 C120 20, 175 20, 175 55 C175 90, 120 90, 100 55 Z';

/** The infinity sign (viewBox 0 0 200 110, stroke 16, a left to right sky gradient). */
export function InfinitySign({ width, id }: { width: number; id: string }) {
  return (
    <svg width={width} height={Math.round((width * 110) / 200)} viewBox="0 0 200 110" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#CFE9FB" />
          <stop offset="50%" stopColor="#7FC8F8" />
          <stop offset="100%" stopColor="#3E8FD0" />
        </linearGradient>
      </defs>
      <path d={INFINITY_PATH} fill="none" stroke={`url(#${id})`} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const CONFETTI_COLOURS = ['#EED98A', '#7FC8F8', '#CFE9FB', '#3E8FD0', '#FFF8EE'];
/** 60 pieces from a fixed formula: the same on the server and in the browser. */
const CONFETTI = Array.from({ length: 60 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  delay: -((i * 53) % 90) / 10,
  dur: 7 + ((i * 29) % 50) / 10,
  rot: (i * 47) % 360,
  colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
}));

const CSS = `
.gf20-conf{position:absolute;top:-20px;width:9px;height:14px;border-radius:2px;opacity:.75;animation:gf20Fall linear infinite}
@keyframes gf20Fall{0%{transform:translateY(-20px) rotate(var(--r))}100%{transform:translateY(110vh) rotate(calc(var(--r) + 540deg))}}
.gf20-vis{display:flex;flex-direction:column;align-items:center;gap:18px}
.gf20-inf{width:400px;max-width:100%}
.gf20-inf svg{width:100%;height:auto}
.gf20-price{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.gf20-price b{font-size:116px;font-weight:900;line-height:.95;letter-spacing:-3px;color:${GOLD}}
.gf20-gold{background:${GOLD};color:#141E2E;box-shadow:none}
@media (max-width:759px){
  .gf20-inf{width:220px}
  .gf20-price b{font-size:84px;letter-spacing:-2px}
}
@media (prefers-reduced-motion:reduce){.gf20-conf{display:none}}
`;

function Confetti() {
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {CONFETTI.map((c, i) => (
        <span
          key={i}
          className="gf20-conf"
          style={{ left: `${c.left}%`, background: c.colour, animationDelay: `${c.delay}s`, animationDuration: `${c.dur}s`, ['--r' as string]: `${c.rot}deg` }}
        />
      ))}
    </div>
  );
}

function Visual() {
  return (
    <div className="gf20-vis">
      <div className="gf20-inf gf-float"><InfinitySign width={400} id="gf20-inf-grad" /></div>
      <p className="av-px" style={{ margin: 0, fontSize: 12, letterSpacing: 2, color: SKY }}>UNLIMITED · FOR LIFE</p>
    </div>
  );
}

export default function LifetimeDoorCard({ draw, onClose }: { draw: AdventDraw; onClose: () => void }) {
  const w = draw.window ?? FALLBACK_WINDOW;
  const offer = useLifetimeOffer();
  const end = Date.parse(w.endsAt);
  const [over, setOver] = useState(() => Number.isFinite(end) && Date.now() >= end);
  useEffect(() => {
    if (over || !Number.isFinite(end)) return;
    const ms = end - Date.now();
    if (ms > 2_000_000_000) return;
    const id = window.setTimeout(() => setOver(true), Math.max(0, ms) + 500);
    return () => window.clearTimeout(id);
  }, [end, over]);

  const priceCents = offer.priceCents;
  return (
    <GiftFrame
      background="radial-gradient(70% 60% at 30% 40%, #10243A 0%, #0B1420 60%, #06090F 100%)"
      ink={INK}
      eyebrow="GIFT 20 · THE BIGGEST OFFER OF THE YEAR"
      eyebrowColor={SKY}
      title="Unlimited for"
      accent="Life"
      accentColor={SKY}
      deco={<Confetti />}
      visual={<Visual />}
      panelStyle={{ background: '#10243A' }}
    >
      <style>{CSS}</style>
      <p className="av-px" style={{ color: SKY }}>UNTIL 31 DECEMBER</p>
      {priceCents > 0 ? (
        <div className="gf20-price">
          <b>{formatUsd(priceCents)}</b>
          <span style={{ fontSize: 16, fontWeight: 700, color: '#C9D6E6' }}>one-time payment</span>
        </div>
      ) : null}
      <p className="gf-p" style={{ color: '#C9D6E6' }}>
        Get access to unlimited applications, unlimited guides, unlimited Job Board and, in the future, unlimited MUNillion and Gavelling Binder.
      </p>
      <GiftCountdown window={w} accent={SKY} box="rgba(0,0,0,.3)" ring="rgba(127,200,248,.35)" ink={INK} layout="inline" />
      {offer.owned ? (
        <p className="gf-p" style={{ fontWeight: 700 }}>You have Unlimited for life. Thank you for being part of Gavelling.</p>
      ) : (
        <>
          <div className="gf-btns">
            {!over && (
              <button
                type="button"
                className="gf-btn gf20-gold focus:outline-none"
                onClick={() => { onClose(); openUnlimitedPopup({ plan: 'lifetime' }); }}
              >
                <InfinityIcon size={20} strokeWidth={1.8} aria-hidden />
                Get Unlimited for life
              </button>
            )}
            <Link className="gf-btn ghost" href="/store/credits#unlimited" onClick={onClose} style={{ color: INK, boxShadow: `inset 0 0 0 2px ${SKY}` }}>
              What is included
            </Link>
          </div>
          <p className="gf-small" style={{ color: '#C9D6E6' }}>
            Already on monthly or yearly? Your current plan stops renewing and you will never be charged again.
          </p>
        </>
      )}
      <TermsLine id="unlimited-for-life" />
    </GiftFrame>
  );
}
