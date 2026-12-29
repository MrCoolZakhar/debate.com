'use client';

// Gift 12 of the advent calendar (Christian, 6 Dec 2026; moved from door 15 on 11 Dec 2026): Gavelling Ambassador applications, open until
// 00:00 UTC 16 Jan 2027 (advent_special_doors 12, kind 'ambassadors'). The card sends the person to
// /ambassadors/apply. Design canvas "Advent Gifts 8 to 20", board Gift15: the wine background with gold
// sparkles, the /about gold dot world map with a pin on every country we have an ambassador in today
// (src/app/about/ambassadors.ts, the same projection as /about). Never odds, limits or counts.

import Link from '@/app/conferences/IntentLink';
import { ArrowRight } from 'lucide-react';
import type { AdventDraw } from '@/lib/advent';
import { AMBASSADORS, COUNTRY_POINTS, MAP_ASPECT, projectToMap } from '@/app/about/ambassadors';
import { GiftFrame, TermsLine } from './giftCardFrame';

const GOLD = '#EED98A';
const SPARK = 'M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z';

/** One pin per country with an ambassador, as fractions of the map. */
const PINS = Array.from(new Set(AMBASSADORS.map((a) => a.country)))
  .map((c) => COUNTRY_POINTS[c])
  .filter((pt): pt is [number, number] => Array.isArray(pt))
  .map(([lat, lon]) => projectToMap(lat, lon));

/** Twinkling sparkles over the background: [left %, top %, size px, delay s]. */
const SPARKS: [number, number, number, number][] = [
  [45, 55, 9, 1.08], [84, 21, 10, 1.14], [61, 21, 9, 0.73], [11, 78, 12, 1.52], [59, 40, 9, 1.57], [8, 7, 7, 1.44],
  [77, 34, 10, 2.02], [52, 63, 9, 0.01], [10, 64, 9, 2.39], [97, 81, 12, 0.61], [75, 51, 6, 0.17], [91, 9, 9, 2.35],
  [40, 11, 12, 0.48], [67, 35, 8, 0.8], [70, 5, 9, 1.91], [19, 55, 9, 1.22], [13, 43, 7, 0], [85, 94, 10, 0.73],
  [87, 23, 9, 2.39], [22, 28, 10, 0.79],
];

const CSS = `
.gf15-spark{position:absolute;transform:translate(-50%,-50%);animation:gf15Tw 2.4s ease-in-out infinite}
@keyframes gf15Tw{0%,100%{opacity:.25;transform:translate(-50%,-50%) scale(.6)}50%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
.gf15-map{position:relative;width:100%;max-width:540px;aspect-ratio:${MAP_ASPECT};margin:0 auto}
.gf15-dots{position:absolute;inset:0;background:#FFFFFF;opacity:1;-webkit-mask:url(/about/world-dots.svg) center/100% 100% no-repeat;mask:url(/about/world-dots.svg) center/100% 100% no-repeat}
.gf15-pin{position:absolute;transform:translate(-50%,-100%);display:block;line-height:0}
.gf15-join{margin:0;font-size:44px;font-weight:800;line-height:1.1}
.gf15-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;align-self:flex-start;height:52px;padding:0 26px;border-radius:12px;background:${GOLD};color:#2A2205;font:800 16px var(--font-brand),Inter,sans-serif;text-decoration:none;box-shadow:0 4px 0 #B9A24B}
.gf15-btn:focus{outline:none}
.gf15-btn:focus-visible{outline:3px solid #FFF8EE;outline-offset:3px}
.gf15-small{margin:0;font-size:13px;line-height:1.5;color:#E3BDB4}
.gf15-small a{color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px}
@media (max-width:759px){.gf15-join{font-size:32px}.gf15-btn{align-self:stretch}}
@media (prefers-reduced-motion:reduce){.gf15-spark{animation:none;opacity:.8}}
`;

function Sparkles() {
  return (
    <>
      {SPARKS.map(([x, y, size, delay], i) => (
        <svg key={i} className="gf15-spark" width={size} height={size} viewBox="0 0 10 10" aria-hidden style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }}>
          <path d={SPARK} fill="#F7DF94" />
        </svg>
      ))}
    </>
  );
}

function WorldMap() {
  return (
    <div className="gf15-map" aria-hidden>
      <span className="gf15-dots" />
      {PINS.map((p, i) => (
        <span key={i} className="gf15-pin" style={{ left: `${(p.x * 100).toFixed(2)}%`, top: `${(p.y * 100).toFixed(2)}%` }}>
          <svg width="19" height="26" viewBox="0 0 40 56">
            <path d="M20 56 C20 56 2 32 2 20 A18 18 0 1 1 38 20 C38 32 20 56 20 56 Z" fill={GOLD} />
            <circle cx="20" cy="19" r="9" fill="#7A1F20" />
          </svg>
        </span>
      ))}
    </div>
  );
}

export default function AmbassadorsDoorCard({ onClose }: { draw: AdventDraw; onClose: () => void }) {
  return (
    <>
      <style>{CSS}</style>
      <GiftFrame
        background="radial-gradient(90% 85% at 29% 60%, #C2413F 0%, #9E2A2B 45%, #4E1314 100%)"
        ink="#FFF8EE"
        eyebrow="GIFT 12 · AMBASSADORS"
        eyebrowColor={GOLD}
        title="Become an"
        accent="Ambassador"
        accentColor={GOLD}
        deco={<Sparkles />}
        cols={{ visual: 460, text: 420 }}
        visual={<WorldMap />}
        panelStyle={{ background: '#7A1F20' }}
      >
        <p className="av-px" style={{ color: GOLD }}>NOW OPEN</p>
        <h3 className="gf15-join">Join the team</h3>
        <p className="gf-p" style={{ color: '#F3D9D2' }}>
          We are picking ambassadors from every part of the world. Ambassadors get Gavelling Unlimited for free, merch, and a network of MUNers from over 70 countries.
        </p>
        <Link className="gf15-btn" href="/ambassadors/apply" onClick={onClose}>
          <ArrowRight size={18} strokeWidth={1.8} aria-hidden />
          Apply to be an ambassador
        </Link>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <p className="gf15-small">Applications close 15 January.</p>
          <p className="gf15-small">Email <a href="mailto:info@gavelling.com">info@gavelling.com</a> with any questions.</p>
        </div>
        <TermsLine id="ambassadors" />
      </GiftFrame>
    </>
  );
}
