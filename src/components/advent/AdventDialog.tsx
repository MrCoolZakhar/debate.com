'use client';

// The Gavelling Advent Calendar pop-up (owner, 1 Dec 2026). 24 doors on a snowy
// night in MUNillion's pixel feel. Today's door glows; pressing it swings it open
// while the database draws (advent_open_day), then the scratch card flies out of
// the door and lands over the calendar with "What You Can Win" beside it. The card
// is a second step INSIDE this one dialog (a back button returns to the calendar),
// never a second pop-up. Opened by src/components/advent/AdventGate.tsx.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Press_Start_2P } from 'next/font/google';
import { ArrowLeft, Check, LockOpen, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { notifyUnlimitedChanged } from '@/lib/unlimitedStatus';
import {
  ADVENT_DAYS, ADVENT_TERMS_PATH, PRIZES, SPECIAL_DOOR_TAGS, WALLPAPERS_DOOR, DISCOUNT_WHEEL_DOOR, GIFT_CREDIT_DOOR, SPONSORED_DOOR, FREE_GUIDES_DOOR, MARKETING_SALE_DOOR, AMBASSADORS_DOOR, LIFETIME_DOOR, STICKERS_DOOR, MUN_WORDLE_DOOR, CRISIS_DOOR, WHEEL_PCTS, WORLDMUN_WHEEL_DOOR, worldmunWheelPreviewDraw, ambassadorsPreviewDraw, stickersPreviewDraw, munWordlePreviewDraw, crisisLaunchPreviewDraw, competitivePreviewDraw, discountWheelPreviewDraw, giftCreditPreviewDraw, marketingSalePreviewDraw, lifetimePreviewDraw, adventIsOver, wallpapersPreviewDraw, windowPreviewDraw, openAdventDoor, prizeInfo, previewDraw, saveGavelName, todayDoor,
  type AdventDraw, type AdventPreview,
} from '@/lib/advent';
import PixelIcon from './PixelIcon';
import PixelBow, { PixelArt } from './PixelBow';
import { BOW_ROWS, DOOR_WRAPS, HOLLY, PRICE_TAG, REGULAR, SPARKLE, WAX_SEAL, bowScale, type DoorWrap, type Ribbon } from './doorWraps';
import ScratchCard from './ScratchCard';
import CompetitiveDoorCard from './CompetitiveDoorCard';
import WallpapersDoorCard from './WallpapersDoorCard';
import DiscountWheelDoorCard from './DiscountWheelDoorCard';
import WorldmunWheelDoorCard from './WorldmunWheelDoorCard';
import GiftCreditDoorCard from './GiftCreditDoorCard';
import SponsoredDayDoorCard from './SponsoredDayDoorCard';
import FreeGuidesDoorCard from './FreeGuidesDoorCard';
import LifetimeDoorCard, { InfinitySign } from './LifetimeDoorCard';
import MarketingSaleDoorCard from './MarketingSaleDoorCard';
import AmbassadorsDoorCard from './AmbassadorsDoorCard';
import StickersDoorCard from './StickersDoorCard';
import MunWordleDoorCard from './MunWordleDoorCard';
import MerryCrisisDoorCard from './MerryCrisisDoorCard';
import { stickerThumb } from '@/lib/adventStickers';
import { DOOR_WALLPAPER, wallpaperUrls } from '@/lib/adventWallpapers';
import DoorCountdown from './DoorCountdown';

const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', variable: '--font-pixel', display: 'swap', preload: false });

/** The doors in calendar order (prompt 17): the 6-column grid fills 6 full rows, the phone's 4 columns 9. */
const ORDER = [7, 15, 1, 20, 3, 11, 24, 9, 5, 17, 2, 22, 13, 18, 10, 6, 14, 21, 12, 4, 19, 8, 16, 23];

/** A special door's wrapping (doorWraps.ts): ribbons, bow, extras. No words, no picture. */
function WrapFace({ day, wrap, compact }: { day: number; wrap: DoorWrap; compact: boolean }) {
  const rib = (r: Ribbon) => (r === 'v2'
    ? [<span key="v2a" className="av-r av-r-v2" style={{ left: 'calc(25% - 5px)' }} />, <span key="v2b" className="av-r av-r-v2" style={{ left: 'calc(75% - 5px)' }} />]
    : r === 'tape'
      ? [<span key="tape" className="av-r av-r-tape" />, <span key="tape2" className="av-r av-r-tape2" />]
      : <span key={r} className={`av-r av-r-${r}`} />);
  const scale = bowScale(day, compact);
  return (
    <>
      {wrap.ribbons.map(rib)}
      {wrap.extras?.includes('sheen') && <span className="av-sheen" />}
      {wrap.sparkles?.map(([x, y], i) => (
        <PixelArt key={i} grid={SPARKLE} palette={{ A: wrap.sparkle ?? '#FFF6CF' }} scale={4} className={`av-spark av-spark${i % 3}`} style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
      {wrap.extras?.includes('priceTag') && (
        <PixelArt grid={PRICE_TAG} palette={{ C: '#FFF8EE', G: '#EED98A', R: '#B3242B' }} scale={3} className="av-pricetag" />
      )}
      {wrap.extras?.includes('holly') && (
        <PixelArt
          grid={HOLLY}
          palette={{ L: '#2E7D4F', M: '#246B45', B: '#D52B39', b: '#B51A27' }}
          scale={4}
          className="av-holly"
          style={{ right: `calc(50% + ${5 * scale + 4}px)` }}
        />
      )}
      {wrap.bow && <PixelBow shape={wrap.bow.shape} a={wrap.bow.a} b={wrap.bow.b} scale={scale} className="av-bow" />}
    </>
  );
}

const SNOW = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: -((i * 1.7) % 12),
  dur: 9 + ((i * 13) % 9),
  size: i % 3 === 0 ? 4 : 3,
}));

const scratchedKey = (uid: string, day: number) => `gv-advent-scratched-2026-${day}:${uid}`;
function readScratched(uid: string, day: number): boolean {
  try { return window.localStorage.getItem(scratchedKey(uid, day)) === '1'; } catch { return false; }
}
function writeScratched(uid: string, day: number) {
  try { window.localStorage.setItem(scratchedKey(uid, day), '1'); } catch { /* shows the foil again next time */ }
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
/** Door 5's picture grows to fill the box (.9s) and its word swaps before the card flies out. */
const WP_GROW_MS = 1150;
/** Door 6's small wheel spins and DISCOUNT pops up before the card flies out (about door 5's total). */
const WHEEL_OPEN_MS = 1100;
/** The special gifts' kinds that take the full card stage. */
const NEW_GIFT_KINDS: AdventDraw['kind'][] = ['discount_wheel', 'gift_credit', 'sponsored_day', 'free_guides', 'marketing_sale', 'ambassadors', 'worldmun_wheel', 'unlimited_lifetime', 'stickers', 'mun_wordle', 'crisis_launch'];
/** Gifts 8, 10, 17, 20, 21, 23 and 24 play their moment inside the box while opening, then the card flies out (prompt 43). */
const GIFT_BOX_MS = 1400;
const BOX_MOMENT_DAYS = [GIFT_CREDIT_DOOR, SPONSORED_DOOR, MARKETING_SALE_DOOR, AMBASSADORS_DOOR, STICKERS_DOOR, LIFETIME_DOOR, FREE_GUIDES_DOOR, MUN_WORDLE_DOOR, CRISIS_DOOR];
/** Gift 17's box face and opening moment: the veto otter. */
const STICKER_FACE = '24-veto-otter';
/** Gift 24's box face and opening moment: the wrap's holly sprig. */
const HOLLY_PALETTE = { L: '#2E7D4F', M: '#246B45', B: '#D52B39', b: '#B51A27' };

/** Gift 23's three small tiles (green, gold, grey), a question mark on each: never a letter of the answer. */
function QuestionTiles() {
  return <>{['#2E8B57', '#E0B43A', '#3E4A45'].map((c, i) => <i key={c} style={{ background: c, animationDelay: `${300 + i * 200}ms` }}>?</i>)}</>;
}

/** The moment inside the box of gifts 8, 10 and 21 while it opens. Sizes are relative to the box. */
function GiftBoxMoment({ day }: { day: number }) {
  if (day === GIFT_CREDIT_DOOR) {
    return (
      <span className="av-om">
        <span className="av-o8v">1</span>
        <span className="av-ospark" style={{ left: '28%', top: '22%' }} />
        <span className="av-ospark" style={{ left: '72%', top: '18%', animationDelay: '1.08s' }} />
        <span className="av-ospark" style={{ left: '66%', top: '62%', animationDelay: '1.14s' }} />
        <span className="av-px av-oword">A CREDIT TO GIVE</span>
      </span>
    );
  }
  if (day === SPONSORED_DOOR) {
    return (
      <span className="av-om">
        <span className="av-o10t"><i />FREE</span>
        {[[-40, -30, '#9E2A2B'], [38, -34, '#E2BE5E'], [-34, 26, '#E2BE5E'], [44, 22, '#9E2A2B'], [4, -44, '#E2BE5E']].map(([x, y, c], i) => (
          <span key={i} className="av-oburst" style={{ background: c as string, ['--dx' as string]: `${x}px`, ['--dy' as string]: `${y}px` } as CSSProperties} />
        ))}
        <span className="av-px av-oword">FREE APPLICATIONS</span>
      </span>
    );
  }
  if (day === STICKERS_DOOR) {
    // Gift 17: the veto otter pops in with two sparks and STICKERS.
    return (
      <span className="av-om">
        {/* eslint-disable-next-line @next/next/no-img-element -- a plain CDN object URL on purpose (no next/image, no render route) */}
        <img className="av-o17" src={stickerThumb(STICKER_FACE)} alt="" width={96} height={96} decoding="async" draggable={false} />
        <span className="av-ospark" style={{ left: '24%', top: '24%' }} />
        <span className="av-ospark" style={{ left: '74%', top: '22%', animationDelay: '1.1s' }} />
        <span className="av-px av-oword">STICKERS</span>
      </span>
    );
  }
  if (day === MUN_WORDLE_DOOR) {
    // Gift 23: the three tiles pop in one by one, then WORD GAME.
    return (
      <span className="av-om">
        <span className="av-q av-o23"><QuestionTiles /></span>
        <span className="av-px av-oword">WORD GAME</span>
      </span>
    );
  }
  if (day === CRISIS_DOOR) {
    // Gift 24: the holly pops in with two sparks, then MERRY CRISIS.
    return (
      <span className="av-om">
        <PixelArt grid={HOLLY} palette={HOLLY_PALETTE} scale={9} className="av-o24" />
        <span className="av-ospark" style={{ left: '22%', top: '24%' }} />
        <span className="av-ospark" style={{ left: '76%', top: '22%', animationDelay: '1.1s' }} />
        <span className="av-px av-oword">MERRY CRISIS</span>
      </span>
    );
  }
  if (day === AMBASSADORS_DOOR) {
    return (
      <span className="av-om">
        <span className="av-o15">
          <span className="av-o15g" />
          <svg className="av-o15p" viewBox="0 0 40 56" aria-hidden><path d="M20 56 C20 56 2 32 2 20 A18 18 0 1 1 38 20 C38 32 20 56 20 56 Z" fill="#EED98A" /><circle cx="20" cy="19" r="9" fill="#7A1F20" /></svg>
        </span>
        <span className="av-ospark" style={{ left: '30%', top: '24%' }} />
        <span className="av-ospark" style={{ left: '70%', top: '28%', animationDelay: '1.1s' }} />
        <span className="av-px av-oword">BE AN AMBASSADOR</span>
      </span>
    );
  }
  if (day === LIFETIME_DOOR) {
    // Gift 20: the infinity sign pops in with two sparks and FOR LIFE.
    return (
      <span className="av-om">
        <span className="av-o20"><InfinitySign width={60} id="av-o20-grad" /></span>
        <span className="av-ospark" style={{ left: '26%', top: '26%' }} />
        <span className="av-ospark" style={{ left: '72%', top: '24%', animationDelay: '1.1s' }} />
        <span className="av-px av-oword">FOR LIFE</span>
      </span>
    );
  }
  if (day === MARKETING_SALE_DOOR) {
    return (
      <span className="av-om">
        <span className="av-o14"><i className="av-o14s" /><span className="av-o14t">75%</span></span>
        <span className="av-ospark" style={{ left: '30%', top: '26%' }} />
        <span className="av-ospark" style={{ left: '70%', top: '30%', animationDelay: '1.1s' }} />
        <span className="av-px av-oword">75% OFF MARKETING</span>
      </span>
    );
  }
  return (
    <span className="av-om av-o18">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`av-o18c${i === 3 ? ' last' : ''}`} style={{ animationDelay: `${200 + i * 120}ms`, background: i % 2 ? 'linear-gradient(#24364F 0 30%, #E9F4FC 30%)' : 'linear-gradient(#24364F 0 30%, #FFFDF6 30%)' }} />
      ))}
      <span className="av-px av-oword">FREE GUIDES</span>
    </span>
  );
}
/** In a preview, these days always open their own preview card. */
const PREVIEW_SPECIAL_DAYS = [4, 16, WALLPAPERS_DOOR, DISCOUNT_WHEEL_DOOR, GIFT_CREDIT_DOOR, SPONSORED_DOOR, MARKETING_SALE_DOOR, AMBASSADORS_DOOR, STICKERS_DOOR, FREE_GUIDES_DOOR, WORLDMUN_WHEEL_DOOR, LIFETIME_DOOR, MUN_WORDLE_DOOR, CRISIS_DOOR];

/** The opened box face of gifts 8, 10 and 21 (and, popping in, their opening). */
function NewGiftFace({ day, sent = false, pop = false }: { day: number; sent?: boolean; pop?: boolean }) {
  const p = pop ? ' av-gpop' : '';
  if (day === GIFT_CREDIT_DOOR) {
    return sent
      ? <span className={`av-g8 sent${p}`}><Check size={18} strokeWidth={3} /></span>
      : <span className={`av-g8${p}`}>1</span>;
  }
  if (day === SPONSORED_DOOR) return <span className={`av-px av-g10${p}`}>FREE</span>;
  if (day === MARKETING_SALE_DOOR) return <span className={`av-g14${p}`}>75%</span>;
  if (day === LIFETIME_DOOR) return <span className={`av-g20${p}`}><InfinitySign width={44} id={`av-g20-grad${pop ? '-pop' : ''}`} /></span>;
  if (day === STICKERS_DOOR) {
    // eslint-disable-next-line @next/next/no-img-element -- a plain CDN object URL on purpose (no next/image, no render route)
    return <img className={`av-g17${p}`} src={stickerThumb(STICKER_FACE)} alt="" width={96} height={96} decoding="async" draggable={false} />;
  }
  if (day === MUN_WORDLE_DOOR) return <span className={`av-q${p}`}><QuestionTiles /></span>;
  if (day === CRISIS_DOOR) return <PixelArt grid={HOLLY} palette={HOLLY_PALETTE} scale={9} className={`av-g24${p}`} />;
  if (day === AMBASSADORS_DOOR) {
    return (
      <span className={`av-g15${p}`}>
        <svg viewBox="0 0 40 56" aria-hidden><path d="M20 56 C20 56 2 32 2 20 A18 18 0 1 1 38 20 C38 32 20 56 20 56 Z" fill="#EED98A" /><circle cx="20" cy="19" r="9" fill="#7A1F20" /></svg>
      </span>
    );
  }
  return <span className={`av-g18${p}`}><LockOpen size={18} strokeWidth={1.8} /></span>;
}
/** The small wheel's rest angle in the opened box: the person's slice at the top. */
const wheelRest = (pct: number | null | undefined) => {
  const k = pct == null ? -1 : (WHEEL_PCTS as readonly number[]).indexOf(pct);
  return k < 0 ? 0 : (360 - k * 60) % 360;
};
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const CSS = `
.av-back{position:fixed;inset:0;z-index:95;background:rgba(5,8,12,.74);display:flex;align-items:center;justify-content:center;padding:16px;font-family:var(--font-brand),Inter,system-ui,sans-serif}
.av{position:relative;width:100%;max-width:940px;height:min(calc(100dvh - 48px),720px);display:flex;border-radius:20px;overflow:hidden;color:#F3EEDF;
  background:radial-gradient(120% 85% at 50% 0%,#1F324B 0%,#121C2A 55%,#0A1018 100%);
  box-shadow:0 0 0 4px #05080C,inset 0 0 0 3px rgba(238,217,138,.28),0 30px 80px rgba(0,0,0,.55);animation:avIn .5s cubic-bezier(.2,.9,.25,1.08) both}
@keyframes avIn{from{transform:translateY(24px) scale(.97);opacity:0}}
.av-px{font-family:var(--font-pixel),monospace;font-weight:400!important;letter-spacing:.02em;line-height:1.5}
.av-cal{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;padding:20px 22px 22px}
.av-snow{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0}
.av-flake{position:absolute;top:-10px;background:#FBF7EC;opacity:.75;animation:avFall var(--d) linear infinite;animation-delay:var(--dl)}
@keyframes avFall{0%{transform:translate(0,0)}50%{transform:translate(14px,55vh)}100%{transform:translate(-6px,110vh)}}
.av-head{position:relative;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:16px}
.av-eyebrow{margin:0;font-size:10px;color:#EED98A}
.av-title{margin:6px 0 0;font-size:clamp(22px,2.4vw,30px);font-weight:800;line-height:1.05;letter-spacing:-.02em;color:#FBF7EC}
.av-line{margin:6px 0 0;font-size:14px;line-height:1.45;color:#C9CFD6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.av-eyebrow,.av-head>div{min-width:0}
.av-eyebrow{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.av-x{flex:none;width:40px;height:40px;border-radius:12px;border:0;background:rgba(251,247,236,.1);color:#FBF7EC;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(251,247,236,.14)}
.av-x:hover{background:rgba(251,247,236,.18)}
.av-grid{position:relative;z-index:1;flex:1 1 auto;min-height:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-template-rows:repeat(6,minmax(0,1fr));grid-auto-flow:dense;gap:10px;margin-top:14px}
.av-s24{grid-column:span 2;grid-row:span 2}
.av-s1,.av-s4,.av-s6,.av-s10,.av-s12,.av-s14,.av-s18,.av-s22,.av-s23{grid-column:span 2}
.av-door{position:relative;border:0;padding:0;margin:0;background:transparent;border-radius:8px;perspective:520px;overflow:hidden;cursor:pointer;box-shadow:0 0 0 3px #05080C,0 6px 0 #05080C;color:inherit;font:inherit;text-align:center}
.av-in{position:absolute;inset:0;border-radius:8px;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#27395A,#090E15);box-shadow:inset 0 0 0 3px #05080C,inset 0 10px 18px rgba(0,0,0,.7)}
.av-mini{width:74%;max-width:130px;aspect-ratio:1.6/1;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:clamp(6px,.75vw,8px);color:#EED98A;
  background:radial-gradient(120% 90% at 50% 0%,#C8343A,#7A1A1D);box-shadow:inset 0 0 0 2px #EED98A,0 0 0 2px #4A0F11,0 0 20px rgba(238,217,138,.6);animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) both}
.av-mini i{display:block;width:62%;height:18%;margin-top:2px;border-radius:2px;background:repeating-linear-gradient(135deg,#C9D1D8 0 4px,#F4F7F9 4px 8px)}
@keyframes avPeek{from{transform:translateY(40%) scale(.6);opacity:0}}
.av-leaf{position:absolute;inset:0;transform-origin:0 50%;transform-style:preserve-3d;transition:transform .85s cubic-bezier(.3,1.3,.45,1)}
.av-door.open .av-leaf{transform:rotateY(-80deg)}
.av-face,.av-rear{position:absolute;inset:0;border-radius:8px;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.av-face{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;overflow:hidden;background:var(--c);box-shadow:inset 4px 4px 0 rgba(255,255,255,.2),inset -4px -4px 0 rgba(0,0,0,.28)}
.av-rear{transform:rotateY(180deg);background:var(--cd);box-shadow:inset -5px 0 0 rgba(0,0,0,.3)}
.av-num{position:relative;z-index:1;font-size:clamp(15px,1.9vw,22px);color:var(--ink);text-shadow:3px 3px 0 rgba(0,0,0,.28)}
.av-s24 .av-num{font-size:clamp(28px,4vw,46px)}
.av-tag{position:relative;z-index:1;max-width:92%;font-size:8px;line-height:1.6;text-align:center;color:var(--ink);opacity:.95}
.av-reg .av-face{padding-top:14px}
.av-bow{position:absolute;z-index:2;top:6px;left:50%;transform:translateX(-50%)}
.av-wrap .av-face{padding-top:var(--bow-pt,20px);padding-bottom:var(--tag-pb,0px)}
.av-wrap .av-num{line-height:1.2}
.av-wrap .av-tag{position:absolute;left:4%;right:4%;bottom:5px;max-width:none;z-index:3;white-space:nowrap;text-shadow:2px 2px 0 rgba(0,0,0,.35)}
.av-numbox{position:relative;z-index:2;padding:6px 6px 3px;border-radius:4px;background:rgba(0,0,0,.28)}
.av-numbox.light{background:rgba(255,255,255,.55)}
.av-numbox.light .av-num{text-shadow:none}
.av-r{position:absolute;z-index:1;background:var(--rb)}
.av-r-v{top:0;bottom:0;left:calc(50% - 6px);width:12px;box-shadow:inset 2px 0 0 rgba(255,255,255,.35),inset -2px 0 0 rgba(0,0,0,.25)}
.av-r-v2{top:0;bottom:0;width:10px;box-shadow:inset 2px 0 0 rgba(255,255,255,.35),inset -2px 0 0 rgba(0,0,0,.25)}
.av-r-h{left:0;right:0;top:calc(50% - 6px);height:12px;box-shadow:inset 0 2px 0 rgba(255,255,255,.35),inset 0 -2px 0 rgba(0,0,0,.25)}
.av-r-V{top:0;bottom:0;left:calc(50% - 13px);width:26px;box-shadow:inset 3px 0 0 rgba(255,255,255,.35),inset -3px 0 0 rgba(0,0,0,.25)}
.av-r-H{left:0;right:0;top:calc(50% - 13px);height:26px;box-shadow:inset 0 3px 0 rgba(255,255,255,.35),inset 0 -3px 0 rgba(0,0,0,.25)}
.av-r-tv{top:0;bottom:0;left:calc(50% - 2.5px);width:5px;box-shadow:inset 1px 0 0 rgba(255,255,255,.35),inset -1px 0 0 rgba(0,0,0,.25)}
.av-r-th{left:0;right:0;top:calc(50% - 2.5px);height:5px;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.25)}
.av-r-tape{left:calc(50% - 8px);top:-30%;width:16px;height:160%;transform:rotate(18deg);background:repeating-linear-gradient(45deg,#E0464F 0 6px,#16181C 6px 12px)}
.av-r-tape2{left:-20%;right:-20%;top:calc(50% - 8px);height:16px;transform:rotate(-12deg);background:repeating-linear-gradient(45deg,#E0464F 0 6px,#16181C 6px 12px)}
.av-pricetag{position:absolute;z-index:2;top:4px;right:10%;transform:rotate(12deg);transform-origin:50% 0}
.av-seal{position:relative;z-index:2;flex:none;margin-top:4px}
.av-s10 .av-face{padding-top:4px;gap:0}
/* Compact rows (prompt 21): the bow at the top, the number (and today's tag under it) anchored to the bottom. */
.av-compact .av-wrap .av-face{justify-content:flex-end;padding-top:0;padding-bottom:6px;gap:2px}
.av-compact .av-wrap .av-tag{position:static;max-width:96%;margin-top:1px}
.av-holly{position:absolute;z-index:2;top:14px}
.av-spark{position:absolute;z-index:2;animation:avSpark 1.6s steps(2) infinite}
.av-spark1{animation-delay:.5s}.av-spark2{animation-delay:1.1s}
@keyframes avSpark{0%,100%{opacity:1}50%{opacity:.15}}
.av-sheen{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}
.av-sheen::after{content:'';position:absolute;top:-20%;bottom:-20%;left:-40%;width:30%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);transform:skewX(-18deg);animation:avSheen 3.2s ease-in-out infinite}
@keyframes avSheen{0%{left:-40%}60%,100%{left:120%}}
.av-door.today{z-index:2;box-shadow:0 0 0 4px #EED98A,0 6px 0 #05080C;animation:avGlow 1.8s steps(5) infinite}
.av-door.today .av-face{filter:brightness(1.08) saturate(1.1)}
@keyframes avGlow{0%,100%{box-shadow:0 0 0 4px #EED98A,0 6px 0 #05080C,0 0 0 rgba(238,217,138,0)}50%{box-shadow:0 0 0 4px #FFF6CF,0 6px 0 #05080C,0 0 34px 10px rgba(238,217,138,.7)}}
/* Gifts still to come recede (Christian, 5 Dec 2026): what can be opened glows, the rest is clearly darker. */
.av-door.future{cursor:default;opacity:.62}
.av-door.future .av-face{filter:saturate(.3) brightness(.5)}
.av-door.shake{animation:avShake .42s steps(6)}
/* Door 6 (discount wheel): the box shakes, the lid swings, a small wheel spins inside and a DISCOUNT tag pops up,
   then the card flies out. Opened, the wheel rests with the person's slice at the top and their % on the tag. */
.av-door.av-wshake{animation:avWShake .6s ease-in-out}
@keyframes avWShake{0%,100%{transform:none}17%,50%{transform:rotate(-2.5deg)}33%,67%{transform:rotate(2.5deg)}84%{transform:none}}
.av-wh{height:72%;aspect-ratio:1;border-radius:50%;background:conic-gradient(from -30deg,#FFF8EE 0 60deg,#B3242B 60deg 120deg,#FFF8EE 120deg 180deg,#B3242B 180deg 240deg,#FFF8EE 240deg 300deg,#E2BE5E 300deg 360deg);box-shadow:0 0 0 3px #EED98A}
.av-wh.spin{animation:avWhSpin 1.3s cubic-bezier(.15,.8,.15,1) .3s both}
@keyframes avWhSpin{from{transform:rotate(0)}to{transform:rotate(1320deg)}}
.av-wtag{position:absolute;background:#FFF8EE;color:#B3242B;border-radius:5px;padding:3px 8px;font-weight:900;font-size:18px;line-height:1.2;transform:rotate(-6deg);box-shadow:0 2px 0 #C9BFA9}
.av-wtag.rest{right:12%;top:12%}
/* Gifts 8, 10 and 21 inside the opened box: a small red voucher with 1 (a check once sent), a wine FREE tag,
   a cream guide with a sky open lock. While opening, the same face pops up before the card flies out. */
.av-g8{width:56%;max-width:120px;aspect-ratio:1.6/1;border-radius:6px;display:grid;place-items:center;background:#C21E2C;box-shadow:inset 0 0 0 2px #EED98A;color:#FFF8EE;font-weight:900;font-size:clamp(16px,2vw,26px)}
.av-g8.sent{width:auto;aspect-ratio:1;padding:6px;border-radius:50%;background:#EED98A;color:#1C1410;box-shadow:none}
.av-g10{background:#9E2A2B;color:#FFF3EE;border-radius:5px;padding:6px 10px;font-size:clamp(8px,.9vw,11px);transform:rotate(-8deg);box-shadow:0 3px 0 #6E1C1D}
.av-o15{position:relative;margin-bottom:12%;width:30%;max-width:64px;aspect-ratio:1}
.av-o15g{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,#EED98A 0 1.2px,transparent 1.6px) 0 0/6px 6px,radial-gradient(circle at 35% 30%,#2E4566,#141E2E);box-shadow:0 0 0 2px rgba(238,217,138,.5)}
.av-o15p{position:absolute;left:50%;top:-6%;width:36%;margin-left:-18%;transform-origin:50% 100%;animation:avO15Drop .7s cubic-bezier(.3,1.4,.5,1) .3s both}
@keyframes avO15Drop{0%{opacity:0;transform:translateY(-160%)}55%{opacity:1;transform:translateY(0) scaleY(.85)}75%{transform:translateY(-18%)}100%{opacity:1;transform:translateY(0)}}
.av-g15{position:relative;width:34%;max-width:60px;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,#EED98A 0 1.2px,transparent 1.6px) 0 0/6px 6px,radial-gradient(circle at 35% 30%,#2E4566,#141E2E);box-shadow:0 0 0 2px rgba(238,217,138,.5)}
.av-g15 svg{position:absolute;left:50%;top:-8%;width:36%;margin-left:-18%}
.av-g14{background:#FFF8EE;color:#9E2A2B;border-radius:5px;padding:6px 10px;font-weight:900;font-size:clamp(12px,1.4vw,18px);transform:rotate(-6deg);box-shadow:0 3px 0 #C9BFA9}
/* Gift 14's box moment: a tiny cream price tag swings in from the top on its string. */
.av-o14{position:relative;margin-bottom:10%;display:flex;flex-direction:column;align-items:center;transform-origin:50% 0;animation:avO14Swing .9s cubic-bezier(.3,1.3,.5,1) .3s both}
.av-o14s{display:block;width:1px;height:clamp(10px,1.6vw,22px);background:#EED98A}
.av-o14t{background:#FFF8EE;color:#9E2A2B;border-radius:5px;padding:5px 10px;font-weight:900;font-size:clamp(12px,1.5vw,20px);box-shadow:0 3px 0 #C9BFA9,0 6px 12px rgba(0,0,0,.35)}
@keyframes avO14Swing{0%{opacity:0;transform:translateY(-60%) rotate(-25deg) scale(.5)}35%{opacity:1}60%{transform:translateY(0) rotate(8deg) scale(1)}100%{opacity:1;transform:translateY(0) rotate(-4deg) scale(1)}}
.av-g18{width:34%;max-width:62px;aspect-ratio:.8;border-radius:5px;display:grid;place-items:center;background:#FFFDF6;color:#7FC8F8;box-shadow:0 4px 10px rgba(0,0,0,.4)}
.av-gpop{animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) both}
.av-g17{display:block;height:78%;width:auto;max-width:90%;object-fit:contain}
.av-o17{display:block;height:62%;width:auto;max-width:80%;object-fit:contain;margin-bottom:12%;animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) .3s both}
.av-q{display:flex;align-items:center;justify-content:center;gap:4px}
.av-q i{width:clamp(18px,2.3vw,30px);aspect-ratio:1;display:grid;place-items:center;border-radius:5px;color:#FFFFFF;font-style:normal;font-weight:900;font-size:clamp(11px,1.4vw,18px);line-height:1;box-shadow:0 2px 0 rgba(0,0,0,.35)}
.av-o23{margin-bottom:10%}
.av-o23 i{animation:avPeek .4s cubic-bezier(.2,.9,.25,1.2) both}
.av-g24,.av-o24{width:58%;max-width:130px;height:auto}
.av-o24{margin-bottom:8%;animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) .3s both}
.av-g20{width:62%;max-width:88px;display:grid;place-items:center}
.av-g20 svg{width:100%;height:auto}
.av-o20{width:52%;max-width:110px;margin-bottom:12%;animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) .3s both}
.av-o20 svg{width:100%;height:auto}
/* Gift 15 (prompt 109): opening, a short woven red lanyard strap swings with WORLDMUN on it and a tiny cream
   badge at its end; opened, a small cream WorldMUN placard with the person's pct on a crimson tag. */
.av-owm{position:relative;margin-bottom:10%;display:flex;flex-direction:column;align-items:center;transform-origin:50% 0;animation:avOwmSwing 1.1s ease-in-out .2s both}
@keyframes avOwmSwing{0%{opacity:0;transform:translateY(-40%) rotate(-14deg)}25%{opacity:1;transform:translateY(0) rotate(9deg)}50%{transform:rotate(-6deg)}75%{transform:rotate(3deg)}100%{opacity:1;transform:rotate(0)}}
.av-owm-s{display:flex;align-items:center;justify-content:center;width:clamp(14px,1.7vw,20px);height:clamp(48px,6.2vw,74px);border-radius:2px;background:repeating-linear-gradient(35deg,#C8172B 0 3px,#B3121F 3px 5px);box-shadow:inset 0 0 0 1px #6E0A14}
.av-owm-s span{writing-mode:vertical-rl;transform:rotate(180deg);font-size:clamp(5px,.55vw,7px);line-height:1;color:#FFFFFF;letter-spacing:.06em}
.av-owm-c{width:6px;height:6px;margin-top:1px;border-radius:50%;box-shadow:0 0 0 2px #C9CCD1}
.av-owm-b{margin-top:3px;width:clamp(22px,2.6vw,32px);aspect-ratio:.78;border-radius:3px;background:#F6EEE3;box-shadow:inset 0 3px 0 #B3121F,0 3px 6px rgba(0,0,0,.4);transform:rotate(8deg)}
.av-gwm{display:flex;flex-direction:column;align-items:center;gap:4px}
.av-gwm-p{position:relative;width:clamp(46px,5.6vw,70px);padding:9px 4px 6px;border-radius:5px;background:#F6EEE3;color:#4E0C18;text-align:center;font-size:clamp(4px,.48vw,6px);line-height:1.5;box-shadow:inset 0 4px 0 #B3121F,0 4px 10px rgba(0,0,0,.45);transform:rotate(-6deg);overflow:hidden}
.av-gwm-p i{display:block;width:34%;height:3px;margin:0 auto 4px;border-radius:2px;background:#D9CBB8}
.av-gwm-p span{display:block}
.av-gwm-t{background:#B3121F;color:#FFFFFF;border-radius:4px;padding:2px 6px;font-size:clamp(6px,.7vw,9px);transform:rotate(4deg);box-shadow:0 2px 0 #6E0A14}
/* A scratch card opened but not scratched yet (prompt 109): a small silver foil card, so the person comes back. */
.av-gsc{width:62%;max-width:110px;aspect-ratio:1.6/1;border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:clamp(6px,.7vw,9px);color:#3A4048;
  background:repeating-linear-gradient(135deg,#C9D1D8 0 4px,#F4F7F9 4px 8px);box-shadow:inset 0 0 0 2px #EED98A,0 0 0 2px #4A0F11,0 4px 10px rgba(0,0,0,.4)}
.av-gsc span{background:rgba(244,247,249,.85);padding:0 3px;border-radius:2px}
/* Gifts 8, 10 and 21 open inside their box (prompt 43), like gifts 5 and 6: a voucher rises out, a FREE tag
   springs out of the shaking box, guide cards flip through; then the gift's words, then the card flies out. */
.av-om{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;pointer-events:none}
.av-oword{position:absolute;bottom:6%;left:4%;right:4%;text-align:center;font-size:clamp(5px,.6vw,7px);line-height:1.4;color:#EED98A;text-shadow:1px 1px 0 #05080C,0 0 6px rgba(5,8,12,.9);opacity:0;animation:avOWord .2s ease 1.05s both}
@keyframes avOWord{to{opacity:1}}
.av-o8v{position:relative;width:46%;max-width:110px;aspect-ratio:1.6/1;margin-bottom:12%;border-radius:6px;display:grid;place-items:center;background:#C21E2C;box-shadow:inset 0 0 0 1px #E2BE5E,0 4px 10px rgba(0,0,0,.4);color:#FFFFFF;font-weight:900;font-size:clamp(12px,1.6vw,22px);
  -webkit-mask:radial-gradient(circle at 0 50%,transparent 9%,#000 10%) left/51% 100% no-repeat,radial-gradient(circle at 100% 50%,transparent 9%,#000 10%) right/51% 100% no-repeat;
  mask:radial-gradient(circle at 0 50%,transparent 9%,#000 10%) left/51% 100% no-repeat,radial-gradient(circle at 100% 50%,transparent 9%,#000 10%) right/51% 100% no-repeat;
  animation:avO8Rise .75s cubic-bezier(.2,.9,.3,1.1) .3s both}
@keyframes avO8Rise{from{opacity:0;transform:translateY(160%) scale(.4) rotate(-12deg)}25%{opacity:1}to{opacity:1;transform:translateY(0) scale(1) rotate(-4deg)}}
.av-ospark{position:absolute;width:6px;height:6px;background:#EED98A;transform:rotate(45deg);opacity:0;animation:avOSpark .5s ease-out 1.02s both}
@keyframes avOSpark{0%{opacity:0;transform:rotate(45deg) scale(.3)}40%{opacity:1;transform:rotate(45deg) scale(1.2)}100%{opacity:0;transform:rotate(45deg) scale(.6)}}
.av-o10t{position:relative;margin-bottom:12%;display:inline-flex;align-items:center;gap:6px;padding:5px 10px 5px 16px;background:#9E2A2B;color:#FFFFFF;font-family:var(--font-pixel),monospace;font-size:clamp(7px,.9vw,11px);
  clip-path:polygon(12px 0,100% 0,100% 100%,12px 100%,0 50%);transform:scale(0);animation:avO10Pop .55s cubic-bezier(.2,1.4,.4,1) .4s both}
.av-o10t i{width:5px;height:5px;border-radius:50%;background:#FFF3EE;flex:none}
@keyframes avO10Pop{0%{transform:scale(0) rotate(0)}70%{transform:scale(1.15) rotate(-8deg)}100%{transform:scale(1) rotate(-8deg)}}
.av-oburst{position:absolute;left:50%;top:44%;width:5px;height:5px;opacity:0;animation:avOBurst .55s ease-out .75s both}
@keyframes avOBurst{0%{opacity:0;transform:translate(-50%,-50%) rotate(45deg)}25%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) rotate(45deg)}}
.av-o18{perspective:300px}
.av-o18c{position:absolute;left:50%;top:44%;width:22%;max-width:46px;aspect-ratio:.75;margin:-14% 0 0 -11%;border-radius:3px;box-shadow:0 3px 8px rgba(0,0,0,.45);opacity:0;animation:avO18Pass .6s cubic-bezier(.2,.7,.3,1) both}
.av-o18c.last{animation-name:avO18Stop}
@keyframes avO18Pass{0%{opacity:0;transform:translateX(260%) rotateY(0)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateX(-260%) rotateY(360deg)}}
@keyframes avO18Stop{0%{opacity:0;transform:translateX(260%) rotateY(0)}15%{opacity:1}100%{opacity:1;transform:translateX(0) rotateY(360deg)}}
.av-wtag.pop{left:50%;top:50%;font-size:clamp(7px,.8vw,10px);padding:5px 8px;transform:translate(-50%,-50%) rotate(-6deg);animation:avWTag .3s cubic-bezier(.2,1.4,.4,1) 1.6s both}
@keyframes avWTag{from{opacity:0;transform:translate(-50%,-50%) rotate(-6deg) scale(.4)}}
@keyframes avShake{0%,100%{transform:none}20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}
.av-door:not(.future):not(.open):hover .av-leaf{transform:rotateY(-14deg)}
.av-ground{position:relative;z-index:1;flex:none;margin:12px -22px -22px;height:24px;background:#E9EEF2;clip-path:polygon(0 40%,6% 40%,6% 20%,14% 20%,14% 50%,24% 50%,24% 10%,33% 10%,33% 35%,45% 35%,45% 15%,56% 15%,56% 45%,66% 45%,66% 25%,78% 25%,78% 5%,86% 5%,86% 40%,94% 40%,94% 20%,100% 20%,100% 100%,0 100%)}
.av-note{position:relative;z-index:1;flex:none;margin:10px 0 0;min-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px;font-weight:600;color:#EED98A}

.av-layer{position:absolute;inset:0;z-index:5;background:rgba(5,8,12,.8);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);overflow:hidden;padding:14px 18px 16px}
.av-stage{max-width:940px;margin:0 auto;animation:avFly .75s cubic-bezier(.2,.9,.25,1.04) both}
.av-stage.av-special{height:100%;display:flex;flex-direction:column;align-items:stretch}
.av-stage.av-special>.av-back-btn{align-self:flex-start}
/* Gift 14 (prompt 48): from 760 px the card is its board, 1100 x 640, with its own "Back to the calendar" inside
   it; the dialog's button above the card shows on phones only. Prompt 50: the normal 940 px dialog, 547 px tall
   (940 x 640 / 1100), so the board is scaled to about 0.85 and fills it edge to edge. */
@media (min-width:760px){
  .av.av-w14{height:min(calc(100dvh - 48px),547px)}
  .av-layer.av-l14{padding:0}
  .av-stage.av-s14{max-width:none}
  .av-stage.av-s14>.av-back-btn{display:none}
}
.av-in-mun{font-size:12px;color:#EED98A}
/* Door 5 (wallpapers): a gift box. Opening, the laptop 02 thumb sits small in the box with WALLPAPERS on its
   bottom edge, grows until it fills the inside (never past it: .av-door clips), the word turns into
   PICK YOUR WALLPAPER, then the card flies out. Opened, the thumb fills the inside. */
.av-in-wp{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:16px;transform:scale(.42);box-shadow:0 0 0 2px #EED98A,0 0 18px rgba(238,217,138,.55)}
.av-wpbox{position:absolute;inset:0;pointer-events:none}
.av-wpbox img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:16px;transform:scale(.42);box-shadow:0 0 0 2px #EED98A,0 0 18px rgba(238,217,138,.55);animation:avPeek .7s cubic-bezier(.2,.9,.25,1.2) both}
.av-wpword{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;transform:translateY(-29%)}
.av-wpword span{position:absolute;bottom:4px;left:4%;right:4%;text-align:center;font-size:clamp(5px,.6vw,7px);line-height:1.4;color:#EED98A;text-shadow:1px 1px 0 #05080C,0 0 6px rgba(5,8,12,.9)}
.av-wpword .b{opacity:0}
.av-wpbox.grow img{animation:avWpGrow .9s cubic-bezier(.22,1,.36,1) both}
.av-wpbox.grow .av-wpword{animation:avWpWord .9s cubic-bezier(.22,1,.36,1) both}
.av-wpbox.grow .av-wpword .a{animation:avWpOut .2s ease .9s both}
.av-wpbox.grow .av-wpword .b{animation:avWpIn .2s ease .9s both}
@keyframes avWpGrow{from{transform:scale(.42);border-radius:16px}to{transform:none;border-radius:8px;box-shadow:0 0 0 0 #EED98A,0 0 0 rgba(238,217,138,0)}}
@keyframes avWpWord{from{transform:translateY(-29%)}to{transform:none}}
@keyframes avWpOut{to{opacity:0}}
@keyframes avWpIn{from{opacity:0}to{opacity:1}}
@keyframes avFly{from{transform:translate(var(--fx,0px),var(--fy,40px)) scale(var(--fs,.9));opacity:.2}30%{opacity:1}to{transform:none;opacity:1}}
.av-back-btn{display:inline-flex;align-items:center;gap:8px;border:0;background:rgba(251,247,236,.1);color:#FBF7EC;border-radius:12px;padding:9px 14px;font:700 14px var(--font-brand),Inter,sans-serif;cursor:pointer}
.av-back-btn:hover{background:rgba(251,247,236,.18)}
.av-banner{margin:6px 0 0;text-align:center}
.av-banner .av-px{margin:0;font-size:10px;color:#EED98A}
.av-banner h2{margin:4px 0 0;font-size:clamp(22px,2.4vw,30px);font-weight:800;line-height:1.05;letter-spacing:-.02em;color:#FBF7EC}
.av-panels{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:18px;align-items:start;padding-top:14px}
.av-ticket-wrap{filter:drop-shadow(0 22px 34px rgba(0,0,0,.55))}
.av-card{position:relative;color:#FFF4E6;border-radius:18px;padding:18px 26px 14px;
  background:repeating-linear-gradient(135deg,rgba(255,255,255,.05) 0 10px,transparent 10px 20px),radial-gradient(120% 90% at 50% 0%,#C8343A 0%,#9E2A2B 45%,#6E1C1D 100%);
  box-shadow:inset 0 0 0 3px #EED98A,inset 0 0 0 7px #9E2A2B,inset 0 0 0 8px rgba(238,217,138,.55);
  -webkit-mask:radial-gradient(circle at 0 62%,transparent 13px,#000 14px) left/51% 100% no-repeat,radial-gradient(circle at 100% 62%,transparent 13px,#000 14px) right/51% 100% no-repeat;
  mask:radial-gradient(circle at 0 62%,transparent 13px,#000 14px) left/51% 100% no-repeat,radial-gradient(circle at 100% 62%,transparent 13px,#000 14px) right/51% 100% no-repeat}
.av-card-top{display:flex;justify-content:space-between;gap:10px;font-size:8px;color:#EED98A;opacity:.9}
.av-card-title{margin:10px 0 0;text-align:center;font-size:clamp(20px,2.4vw,28px);color:#EED98A;text-shadow:3px 3px 0 #4A0F11,0 0 18px rgba(238,217,138,.35)}
.av-card-sub{margin:6px 0 14px;text-align:center;font-size:13.5px;font-weight:600;color:#FFE3D6}
.av-cells-frame{padding:6px;border-radius:14px;background:linear-gradient(180deg,#F6E7A8,#D9B852);box-shadow:0 0 0 2px #4A0F11,inset 0 -3px 0 #B8952E}
.av-card-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;padding-top:11px;border-top:2px dashed rgba(238,217,138,.55);font-size:12.5px;font-weight:600;color:#FFE3D6}
.av-cells-wrap{position:relative;border-radius:10px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.av-cells{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:8px;background:#F3EAD3}
.av-cell{height:116px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#FFFFFF;border-radius:10px;box-shadow:inset 0 0 0 2px #E4DCCB;font-size:12.5px;font-weight:700;color:#4E463C;text-align:center;padding:6px;transition:opacity .4s,box-shadow .4s}
.av-cell.win{box-shadow:inset 0 0 0 3px #B8952E,0 0 0 3px #EED98A,0 0 24px rgba(238,217,138,.95);animation:avPop .5s steps(3) 2}
@keyframes avPop{50%{transform:scale(1.07)}}
.av-cell.dim{opacity:.4}
.av-foil{position:absolute;inset:0;width:100%;height:100%;z-index:2;transition:opacity .6s;cursor:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Ccircle cx='14' cy='14' r='12' fill='%23D9B852' stroke='%231C1410' stroke-width='2'/%3E%3Ccircle cx='14' cy='14' r='7.5' fill='none' stroke='%23B8952E' stroke-width='2'/%3E%3Ccircle cx='14' cy='14' r='1.6' fill='%231C1410'/%3E%3C/svg%3E") 14 14,crosshair}
.av-foil.gone{opacity:0;pointer-events:none}
.av-coin{position:absolute;z-index:3;left:10%;top:26%;pointer-events:none;filter:drop-shadow(0 4px 4px rgba(0,0,0,.35));animation:avRub 2.6s ease-in-out infinite;transition:opacity .3s}
.av-coin.off{opacity:0}
@keyframes avRub{0%,100%{transform:translate(0,0) rotate(-18deg)}25%{transform:translate(90px,40px) rotate(10deg)}50%{transform:translate(180px,0) rotate(-12deg)}75%{transform:translate(260px,50px) rotate(10deg)}}
.av-link{border:0;background:none;padding:2px;font:700 12.5px var(--font-brand),Inter,sans-serif;color:#FBF7EC;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.av-pop-back{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(5,8,12,.55);animation:avFade .25s ease both}
@keyframes avFade{from{opacity:0}}
.av-pop{position:relative;width:100%;max-width:440px;max-height:calc(100% - 44px);overflow:visible;text-align:center;padding:46px 22px 20px;border-radius:20px;color:#FBF7EC;
  background:radial-gradient(120% 90% at 50% 0%,#24364F,#121C2A 70%);box-shadow:0 0 0 3px #EED98A,0 0 0 7px #05080C,0 30px 70px rgba(0,0,0,.6);animation:avPopIn .45s cubic-bezier(.2,.9,.25,1.15) both;margin-top:34px}
@keyframes avPopIn{from{transform:translateY(18px) scale(.94);opacity:0}}
.av-pop.av-pop-plain{padding-top:26px;margin-top:0}
.av-pop-icon{position:absolute;left:50%;top:0;transform:translate(-50%,-50%);width:84px;height:84px;border-radius:50%;display:grid;place-items:center;background:#FBF7EC;box-shadow:0 0 0 4px #EED98A,0 0 0 8px #05080C,0 0 30px rgba(238,217,138,.5)}
.av-pop .av-px{margin:0;font-size:11px;color:#EED98A}
.av-pop h3{margin:10px 0 0;font-size:clamp(24px,2.6vw,30px);font-weight:800;line-height:1.1;color:#FBF7EC}
.av-pop p.av-sub{margin:10px auto 0;max-width:380px;font-size:14.5px;line-height:1.5;color:#C9CFD6}
.av-pop p.av-terms{margin:12px auto 0;max-width:380px;font-size:12.5px;line-height:1.5;color:#9FA8B2}
.av-pop a,.av-prizes a{font-weight:700;text-decoration:underline;text-underline-offset:3px;color:inherit}
.av-pop p.av-terms a{color:#EED98A}
.av-after{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:18px}
.av-gavel{display:flex;gap:8px;max-width:420px;margin:14px auto 0}
.av-gavel input{flex:1;min-width:0;height:44px;border-radius:12px;border:0;padding:0 14px;font:600 15px var(--font-brand),Inter,sans-serif;color:#1C1410;background:#FBF7EC}
.av-btn{height:46px;padding:0 20px;border-radius:12px;border:0;font:800 15px var(--font-brand),Inter,sans-serif;cursor:pointer}
.av-btn.gold{background:linear-gradient(180deg,#F6E7A8,#D9B852);color:#1C1410;box-shadow:inset 0 -3px 0 #B8952E}
.av-btn.ghost{background:rgba(251,247,236,.1);color:#FBF7EC}
.av-btn:disabled{opacity:.5;cursor:not-allowed}
.av-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:18px}
.av-prizes{background:#FBF7EC;color:#1C1410;border-radius:16px;padding:14px 14px 10px;margin-top:8px;box-shadow:0 0 0 4px #1B3828,0 0 0 8px #EED98A,0 20px 44px rgba(0,0,0,.5)}
.av-prizes h3{margin:0;font-size:18px;font-weight:800}
.av-prizes .lead{margin:4px 0 10px;font-size:13px;line-height:1.45;color:#6B6155}
.av-prizes ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0}
.av-prizes .terms{margin:8px 10px 2px;font-size:12.5px;color:#6B6155}
.av-prize{display:flex;align-items:center;gap:12px;padding:4px 10px;border-radius:12px}
.av-prize b{display:block;font-size:14.5px;font-weight:700}
.av-prize small{display:block;margin-top:1px;font-size:12.5px;color:#6B6155}
.av-prize.won{background:#FFF3C4;box-shadow:inset 0 0 0 2px #EED98A}
.av-fx{position:fixed;inset:0;pointer-events:none;z-index:96}
.av :is(a,button,input):focus{outline:none}
.av :is(a,button):focus-visible{outline:3px solid #EED98A;outline-offset:3px}
.av input:focus-visible{box-shadow:0 0 0 3px #EED98A}
@media (max-width:719px){
  .av-back{padding:10px}
  .av{height:min(calc(100dvh - 20px),720px);border-radius:16px}
  .av-cal{padding:16px 14px 18px}
  .av-wrap .av-tag{font-size:6px}
  .av-reg .av-tag{display:none}
  .av-grid{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(9,minmax(0,1fr));gap:8px}
  .av-ground{margin:10px -14px -18px}
  .av-layer{padding:14px 12px 22px;overflow-y:auto;overscroll-behavior:contain}
  .av-line{white-space:normal}
  .av-door.today .av-bow{display:none}
  .av-panels{grid-template-columns:1fr;gap:26px}
  .av-cell{height:96px}
  .av-card{padding:16px 18px 12px}
  .av-stage.av-special{height:auto}
  .av-stage.av-special.av-wp{height:100%}
}
/* Only a very short window may scroll (prompt 19: no scrolling pop-ups otherwise). */
@media (max-height:599px){
  .av-cal,.av-layer,.av-pop{overflow-y:auto}
  /* a scrolling pop-up would clip an overlapping icon, so on a short window it sits inside the card */
  .av-pop{margin-top:0;padding-top:20px;max-height:100%}
  .av-pop-icon{position:relative;left:auto;top:auto;transform:none;margin:4px auto 12px;width:64px;height:64px}
  .av-grid{flex:none;grid-template-rows:repeat(6,64px)}
}
@media (max-height:599px) and (max-width:719px){.av-grid{grid-template-rows:repeat(9,56px)}}
@media (prefers-reduced-motion:reduce){
  .av,.av-stage,.av-flake,.av-door.today,.av-coin,.av-cell.win,.av-door.shake,.av-mini,.av-pop,.av-pop-back,.av-spark,.av-sheen::after,.av-wpbox img,.av-wpword,.av-wpword span,.av-door.av-wshake,.av-wh.spin,.av-wtag.pop,.av-gpop,.av-oword,.av-o8v,.av-ospark,.av-o10t,.av-oburst,.av-o18c,.av-o14,.av-o15p,.av-owm,.av-o20,.av-o17,.av-o23 i,.av-o24{animation:none}
  .av-ospark,.av-oburst,.av-o18c:not(.last){display:none}
  .av-o10t{transform:rotate(-8deg)}
  .av-o18c.last,.av-oword{opacity:1}
  .av-door.today{box-shadow:0 0 0 4px #EED98A,0 6px 0 #05080C,0 0 34px 10px rgba(238,217,138,.7)}
  .av-leaf{transition:none}
}
`;

type Props = {
  uid: string | null;
  today: number;
  initialDraws: AdventDraw[];
  preview: AdventPreview;
  displayName: string;
  onClose: () => void;
  /** Signed out (owner, 3 Dec 2026): the calendar shows, and pressing an open door asks for an account first.
   *  The draw is tied to the account, so nothing is drawn before sign-up; the gate reopens the calendar after it. */
  onSignUp?: () => void;
};

export default function AdventDialog({ uid, today: todayProp, initialDraws, preview, displayName, onClose, onSignUp }: Props) {
  // Today's door, read again when the countdown reaches 06:00 UTC (prompt 26).
  const [today, setToday] = useState(todayProp);
  // A tomorrow's-door press shows a live countdown in the note instead of text.
  const [countNote, setCountNote] = useState<number | null>(null);
  // Every gift is out from 06:00 UTC on 25 December; the calendar stays open to 31 December (Part E, 15 Dec 2026).
  const [over, setOver] = useState(() => adventIsOver());
  const nextDoorUnlocked = useCallback(() => { setToday((t) => todayDoor() ?? t); setOver(adventIsOver()); setCountNote(null); }, []);
  const guest = !uid && !preview.on;
  const [draws, setDraws] = useState<Record<number, AdventDraw>>(() => {
    const m: Record<number, AdventDraw> = {};
    for (const d of initialDraws) m[d.day] = d;
    return m;
  });
  const [scratched, setScratched] = useState<Record<number, boolean>>(() => {
    const m: Record<number, boolean> = {};
    if (uid) for (const d of initialDraws) m[d.day] = readScratched(uid, d.day);
    return m;
  });
  const [active, setActive] = useState<AdventDraw | null>(null);
  const [fly, setFly] = useState<{ x: number; y: number; s: number } | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [growing, setGrowing] = useState<number | null>(null);
  const [shake, setShake] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [gavelName, setGavelName] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  // The result pop-up over the card; "See your card" hides it for that door.
  const [popHidden, setPopHidden] = useState<number | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const doorRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  // The real row height decides the bow size (prompt 19): under 84px the bows are drawn smaller.
  // Measured when the grid MOUNTS (prompt 22: it is not there on the first render), through a callback ref.
  const [compact, setCompact] = useState(false);
  const gridObserver = useRef<ResizeObserver | null>(null);
  const gridRef = useCallback((grid: HTMLDivElement | null) => {
    gridObserver.current?.disconnect();
    gridObserver.current = null;
    if (!grid) return;
    const measure = () => {
      const door = grid.querySelector<HTMLElement>('.av-door');
      if (door) setCompact(door.clientHeight < 84);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    gridObserver.current = ro;
  }, []);
  useEffect(() => () => { gridObserver.current?.disconnect(); }, []);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  // Doors whose grant was announced: door 1 (the starter card) and today's door can both be
  // opened in one visit (prompt 13), so this is per door.
  const grantedRef = useRef<Set<number>>(new Set());
  // The door the calendar focuses first: door 1 while it is not opened (prompt 13), else today's.
  const [firstFocus] = useState(() => (initialDraws.some((d) => d.day === 1) ? today : 1));

  // Credits and Unlimited are granted by the draw; tell every reader once the card is seen
  // (or the pop-up closes), so the balance in the nav never gives the prize away early.
  const announceGrant = useCallback((d: AdventDraw | null) => {
    if (!d || d.preview || grantedRef.current.has(d.day)) return;
    if (d.prize === 'credit_1' || d.prize === 'credits_3') { grantedRef.current.add(d.day); refreshCreditsEverywhere(); }
    else if (d.prize === 'unlimited_month') { grantedRef.current.add(d.day); notifyUnlimitedChanged(uid ?? undefined); }
  }, [uid]);

  const close = useCallback(() => { announceGrant(active); onClose(); }, [announceGrant, active, onClose]);
  const back = useCallback(() => {
    setActive(null);
    setPopHidden(null);
    window.setTimeout(() => {
      const d = active ? doorRefs.current[active.day] : null;
      (d ?? closeRef.current)?.focus();
    }, 0);
  }, [active]);

  const showPop = !!active && active.kind === 'scratch' && !!scratched[active.day] && popHidden !== active.day;
  const popRef = useRef<HTMLDivElement | null>(null);

  // The page behind never scrolls while the calendar is open.
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const prev = [html.style.overflow, body.style.overflow];
    html.style.overflow = 'hidden'; body.style.overflow = 'hidden';
    return () => { html.style.overflow = prev[0]; body.style.overflow = prev[1]; };
  }, []);
  useEffect(() => {
    if (showPop) window.setTimeout(() => popRef.current?.querySelector<HTMLElement>('input, button')?.focus(), 120);
  }, [showPop]);

  // Focus in, trapped, Escape goes back from the card and closes from the calendar.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    window.setTimeout(() => (doorRefs.current[firstFocus] ?? closeRef.current)?.focus(), 60);
    return () => { try { before?.focus(); } catch { /* left the page */ } };
  }, [firstFocus]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (active && showPop) setPopHidden(active.day); else if (active) back(); else close();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const scope = dialogRef.current.querySelector(active ? (showPop ? '.av-pop' : '.av-layer') : '.av-cal');
      if (!scope) return;
      const items = Array.from(scope.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href]')).filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!scope.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [active, back, close, showPop]);
  useEffect(() => {
    if (!active) return;
    window.setTimeout(() => {
      const b = backRef.current;
      if (b && b.getClientRects().length > 0) b.focus();
      else dialogRef.current?.querySelector<HTMLElement>('.gf14-backpill')?.focus();
    }, 80);
  }, [active]);
  // On phones the card stage scrolls (the prize list sits under the card); the result pop-up covers its top, so show it from the top.
  useEffect(() => { if (showPop) dialogRef.current?.querySelector('.av-layer')?.scrollTo({ top: 0 }); }, [showPop]);

  const confetti = useCallback(() => {
    const fx = fxRef.current;
    if (!fx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = fx.getContext('2d');
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#EED98A', '#B3262B', '#3F8A5A', '#FBF7EC', '#D9B852'];
    const bits = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 15 - 4,
      s: Math.floor(Math.random() * 3) * 2 + 4, c: cols[Math.floor(Math.random() * cols.length)], life: 0,
    }));
    const step = () => {
      c.clearRect(0, 0, innerWidth, innerHeight);
      let alive = 0;
      for (const b of bits) {
        b.vy += 0.38; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.life++;
        if (b.y > innerHeight + 20 || b.life > 200) continue;
        alive++;
        c.globalAlpha = Math.min(1, (200 - b.life) / 50);
        c.fillStyle = b.c;
        c.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
      }
      if (alive) requestAnimationFrame(step); else c.clearRect(0, 0, innerWidth, innerHeight);
    };
    requestAnimationFrame(step);
  }, []);

  const showCard = useCallback((d: AdventDraw) => {
    const door = doorRefs.current[d.day];
    const box = dialogRef.current?.getBoundingClientRect();
    if (door && box) {
      const r = door.getBoundingClientRect();
      const stageW = Math.min(940, box.width - 44);
      setFly({
        x: r.left + r.width / 2 - (box.left + box.width / 2),
        y: r.top + r.height / 2 - (box.top + Math.min(box.height, 520) / 2),
        s: Math.max(0.08, Math.min(0.4, r.width / stageW)),
      });
    } else setFly(null);
    setActive(d);
  }, []);

  const pressDoor = useCallback(async (day: number) => {
    if (opening !== null) return;
    setCountNote(null);
    // ?advent_preview=competitive: doors 4 and 16 open before their day, opened or not, signed out too. Nothing is written.
    // ?advent_preview=wallpapers does the same for door 5.
    // ?advent_preview=wheel / wheel80 for door 6.
    // In ANY preview a special gift opens its own preview card, never a made-up scratch card (prompt 42).
    if (preview.on && PREVIEW_SPECIAL_DAYS.includes(day)) {
      // Already opened in this preview: the card at once, like a real opened door.
      const seen = draws[day];
      if (seen) { showCard(seen); return; }
      setNote('');
      setOpening(day);
      const made = day === 4 || day === 16 ? competitivePreviewDraw(day) : day === WALLPAPERS_DOOR ? wallpapersPreviewDraw()
        : day === GIFT_CREDIT_DOOR ? giftCreditPreviewDraw(preview.gift8 ?? 'ready')
        : day === SPONSORED_DOOR ? windowPreviewDraw(10) : day === FREE_GUIDES_DOOR ? windowPreviewDraw(21)
        : day === MARKETING_SALE_DOOR ? marketingSalePreviewDraw()
        : day === LIFETIME_DOOR ? lifetimePreviewDraw()
        : day === AMBASSADORS_DOOR ? ambassadorsPreviewDraw()
        : day === STICKERS_DOOR ? stickersPreviewDraw()
        : day === MUN_WORDLE_DOOR ? munWordlePreviewDraw()
        : day === CRISIS_DOOR ? crisisLaunchPreviewDraw()
        : day === WORLDMUN_WHEEL_DOOR ? worldmunWheelPreviewDraw(preview.worldmun ?? 30)
        : discountWheelPreviewDraw(preview.wheel ?? 30);
      const [d] = await Promise.all([Promise.resolve(made), wait(BOX_MOMENT_DAYS.includes(day) && !reducedMotion() ? GIFT_BOX_MS : 900)]);
      if (d.kind === 'wallpapers' && !reducedMotion()) { setGrowing(day); await wait(WP_GROW_MS); setGrowing(null); }
      if (d.kind === 'discount_wheel' && !reducedMotion()) await wait(WHEEL_OPEN_MS);
      setDraws((m) => ({ ...m, [day]: d }));
      setOpening(null);
      showCard(d);
      return;
    }
    const existing = draws[day];
    if (existing) { showCard(existing); return; }
    if (day > today) {
      setShake(day); window.setTimeout(() => setShake(null), 450);
      if (day === today + 1) { setNote(''); setCountNote(day); } else setNote(`Gift ${day} opens on ${day} December`);
      return;
    }
    if (guest) { onSignUp?.(); return; }
    setNote('');
    setOpening(day);
    const draw = preview.on
      ? Promise.resolve({ ok: true as const, draw: previewDraw(day, preview.force), already: false })
      : openAdventDoor(day);
    const [res] = await Promise.all([draw, wait(BOX_MOMENT_DAYS.includes(day) && !reducedMotion() ? GIFT_BOX_MS : 900)]);
    if (!res.ok) { setOpening(null); notifyErr(res.message); return; }
    // A door opened elsewhere (another tab or device) skips the grow.
    if (res.draw.kind === 'wallpapers' && !res.already && !reducedMotion()) { setGrowing(day); await wait(WP_GROW_MS); setGrowing(null); }
    if (res.draw.kind === 'discount_wheel' && !res.already && !reducedMotion()) await wait(WHEEL_OPEN_MS);
    setDraws((m) => ({ ...m, [day]: res.draw }));
    if (res.already && uid) setScratched((m) => ({ ...m, [day]: readScratched(uid, day) }));
    setOpening(null);
    showCard(res.draw);
  }, [opening, draws, today, preview, uid, showCard, guest, onSignUp]);

  const onReveal = useCallback(() => {
    if (!active || active.kind !== 'scratch') return;
    const day = active.day;
    setScratched((m) => ({ ...m, [day]: true }));
    if (uid && !active.preview) writeScratched(uid, day);
    if (active.prize !== 'none') confetti();
    announceGrant(active);
  }, [active, uid, confetti, announceGrant]);

  const saveName = useCallback(async () => {
    if (!active || !gavelName.trim() || savingName) return;
    if (active.preview) { setNameSaved(true); notifyOk('Saved (preview)'); return; }
    setSavingName(true);
    const ok = await saveGavelName(active.day, gavelName);
    setSavingName(false);
    if (ok) { setNameSaved(true); notifyOk('Saved. We will put this name on your gavel'); }
    else notifyErr('Could not save the name. Try again.');
  }, [active, gavelName, savingName]);

  const revealed = !!active && !!scratched[active.day];
  const won = active && active.prize !== 'none' ? prizeInfo(active.prize) : null;
  const opened = Object.keys(draws).length;
  // Missed doors stay open until the calendar ends (owner, 2 Dec 2026): the lowest one not opened yet.
  const waitingDoor = Array.from({ length: Math.max(0, today - 1) }, (_, i) => i + 1).find((n) => !draws[n]) ?? null;
  const defaultNote: ReactNode = guest ? 'Tap the glowing gift to sign up and scratch'
    : !draws[1] && today !== 1
    ? 'Start with gift 1'
    : draws[today] && waitingDoor !== null
    ? `Gift ${waitingDoor} is still waiting. Open it`
    : draws[today]
    ? (today < ADVENT_DAYS && !over ? <DoorCountdown prefix="Next gift in " onZero={nextDoorUnlocked} /> : 'That was the last gift. Merry Christmas')
    : `Gift ${today} is ready. Open it`;
  // After the starter card (door 1) on a later day, today's door is offered from the result (prompt 13).
  const nextDoor = active && active.day === 1 && today !== 1 && !draws[today] ? today : null;
  const openNext = () => {
    if (nextDoor === null) return;
    announceGrant(active);
    setActive(null);
    setPopHidden(null);
    void pressDoor(nextDoor);
  };

  return (
    <Portal>
      <style>{CSS}</style>
      <div className="av-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div
          ref={dialogRef}
          className={`av ${pixel.variable}${active?.kind === 'marketing_sale' ? ' av-w14' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="av-title"
          data-advent=""
        >
          <div className="av-cal" aria-hidden={active ? true : undefined} inert={active ? true : undefined}>
            <div className="av-snow" aria-hidden>
              {SNOW.map((f, i) => (
                <span key={i} className="av-flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, '--d': `${f.dur}s`, '--dl': `${f.delay}s` } as CSSProperties} />
              ))}
            </div>
            <div className="av-head">
              <div>
                <p className="av-px av-eyebrow">GAVELLING · DECEMBER 2026</p>
                <h2 id="av-title" className="av-title">Advent Calendar</h2>
                <p className="av-line">{over
                  ? 'Every gift is out. Open the ones you missed until 31 December.'
                  : guest
                  ? 'One gift a day until Christmas Eve. Make a free account to open today\'s gift and every gift you missed.'
                  : 'One gift a day until Christmas Eve. Missed one? It is still waiting for you.'}</p>
              </div>
              <button ref={closeRef} type="button" className="av-x" aria-label="Close" onClick={close}>
                <X size={20} strokeWidth={1.75} aria-hidden />
              </button>
            </div>

            <div className={`av-grid${compact ? ' av-compact' : ''}`} ref={gridRef}>
              {ORDER.map((day) => {
                const d = draws[day];
                const isOpen = !!d || opening === day;
                // Door 1 is the starter card (prompt 13): openable and glowing on any day until it is opened.
                const starter = day === 1 && !d;
                // A past door not opened yet glows and opens like today's (owner, 2 Dec 2026).
                // After the 24th (adventIsOver) gift 24 is no longer today's: it waits like any missed gift, unstyled.
                const lastMissed = over && day === today;
                const pastOpen = (day < today || lastMissed) && !d && !starter;
                const isToday = ((day === today && !lastMissed) || starter || (day < today && !d)) && !d;
                const future = day > today;
                const wrap = DOOR_WRAPS[day];
                const [c, cd, ink] = wrap ? [wrap.bg, wrap.inside, wrap.num] : REGULAR[day % 3];
                // Three bands on a special door (prompt 19): the bow at the top, the number in
                // what is left, today's tag at the bottom, never touching at any row height.
                const bowPx = wrap?.bow ? BOW_ROWS[wrap.bow.shape] * bowScale(day, compact) + 4 + 4 : 4;
                const tagPx = isToday ? 22 : 0;
                const tag = SPECIAL_DOOR_TAGS[day] ?? (starter ? 'START HERE' : 'SCRATCH CARD');
                const special = !!SPECIAL_DOOR_TAGS[day];
                const state = d ? (d.kind === 'munillion_competitive' ? 'opened, competitive MUNillion' : d.kind === 'wallpapers' ? 'opened, wallpapers' : d.kind === 'discount_wheel' ? `opened, ${d.wheel?.pct ?? ''}% off credits` : d.kind === 'gift_credit' ? 'opened, a credit to give' : d.kind === 'sponsored_day' ? 'opened, free applications day' : d.kind === 'free_guides' ? 'opened, free guides day' : d.kind === 'marketing_sale' ? 'opened, 75% off marketing' : d.kind === 'ambassadors' ? 'opened, ambassador applications' : d.kind === 'stickers' ? 'opened, WhatsApp stickers' : d.kind === 'mun_wordle' ? 'opened, word game' : d.kind === 'crisis_launch' ? 'opened, Merry Crisis' : d.kind === 'unlimited_lifetime' ? 'opened, Unlimited for life' : d.kind === 'worldmun_wheel' ? `opened, ${d.wheel?.pct === 100 ? 'a free' : `${d.wheel?.pct ?? ''}% off`} Harvard WorldMUN ticket` : d.kind === 'scratch' && !scratched[day] ? 'opened, not scratched yet' : d.prize === 'none' ? 'opened, no prize' : `opened, won ${prizeInfo(d.prize).name}`)
                  : starter ? 'start here, ready to open' : pastOpen ? 'not opened yet, ready to open' : isToday ? 'today, ready to open' : future ? `opens on ${day} December` : 'closed';
                return (
                  <button
                    key={day}
                    ref={(el) => { doorRefs.current[day] = el; }}
                    type="button"
                    className={[
                      'av-door', `av-s${day}`,
                      isOpen ? 'open' : '', isToday ? 'today' : '', future ? 'future' : '',
                      shake === day ? 'shake' : '', opening === day && (day === DISCOUNT_WHEEL_DOOR || day === SPONSORED_DOOR) ? 'av-wshake' : '', wrap ? 'av-wrap' : 'av-reg',
                    ].filter(Boolean).join(' ')}
                    style={{ '--c': c, '--cd': cd, '--ink': ink, '--rb': wrap?.ribbon ?? 'transparent', '--bow-pt': `${bowPx}px`, '--tag-pb': `${tagPx}px` } as CSSProperties}
                    aria-label={`Gift ${day}, ${state}`}
                    aria-disabled={future ? true : undefined}
                    onClick={() => void pressDoor(day)}
                  >
                    <span className="av-in" aria-hidden>
                      {d ? (d.kind === 'munillion_competitive' ? <span className="av-px av-in-mun">MUN</span>
                        // eslint-disable-next-line @next/next/no-img-element -- the small thumb straight from the CDN
                        : d.kind === 'wallpapers' ? <img className="av-in-wp" src={wallpaperUrls(DOOR_WALLPAPER).thumb} alt="" loading="lazy" decoding="async" />
                        : d.kind === 'discount_wheel' ? (
                          <>
                            <span className="av-wh" style={{ transform: `rotate(${wheelRest(d.wheel?.pct)}deg)` }} />
                            {d.wheel?.pct ? <span className="av-wtag rest">{d.wheel.pct}%</span> : null}
                          </>
                        )
                        : d.kind === 'gift_credit' || d.kind === 'sponsored_day' || d.kind === 'free_guides' || d.kind === 'marketing_sale' || d.kind === 'ambassadors' || d.kind === 'unlimited_lifetime' || d.kind === 'stickers' || d.kind === 'mun_wordle' || d.kind === 'crisis_launch' ? <NewGiftFace day={day} sent={d.giftCredit?.state === 'sent'} />
                        : d.kind === 'worldmun_wheel' ? (
                          <span className="av-gwm">
                            <span className="av-gwm-p"><i /><span className="av-px">YOUR SPOT</span><span className="av-px">IS WAITING</span></span>
                            {d.wheel?.pct ? <span className="av-px av-gwm-t">{d.wheel.pct === 100 ? 'FREE' : `${d.wheel.pct}%`}</span> : null}
                          </span>
                        )
                        : !scratched[day] ? <span className="av-gsc"><span className="av-px">SCRATCH</span><span className="av-px">ME</span></span>
                        : d.prize === 'none' ? <PixelIcon kind="snow" size={26} /> : <PixelIcon kind={d.prize} size={day === 24 ? 64 : 36} />)
                        : opening === day && BOX_MOMENT_DAYS.includes(day) ? <GiftBoxMoment day={day} />
                        : opening === day && day === DISCOUNT_WHEEL_DOOR ? (
                          <>
                            <span className="av-wh spin" />
                            <span className="av-px av-wtag pop">DISCOUNT</span>
                          </>
                        )
                        : opening === day && day === WORLDMUN_WHEEL_DOOR ? (
                          <span className="av-om">
                            <span className="av-owm">
                              <span className="av-owm-s"><span className="av-px">WORLDMUN</span></span>
                              <span className="av-owm-c" />
                              <span className="av-owm-b" />
                            </span>
                          </span>
                        )
                        : opening === day && day === WALLPAPERS_DOOR ? (
                          <span className={`av-wpbox${growing === day ? ' grow' : ''}`}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- the small thumb straight from the CDN */}
                            <img src={wallpaperUrls(DOOR_WALLPAPER).thumb} alt="" decoding="async" />
                            <span className="av-wpword"><span className="av-px a">WALLPAPERS</span><span className="av-px b">PICK YOUR WALLPAPER</span></span>
                          </span>
                        )
                        : opening === day ? <span className="av-mini"><span className="av-px">{special ? 'MUN' : 'SCRATCH'}</span><span className="av-px">{special ? 'GAME' : 'CARD'}</span><i /></span> : null}
                    </span>
                    <span className="av-leaf" aria-hidden>
                      <span className="av-face">
                        {wrap ? (
                          <>
                            <WrapFace day={day} wrap={wrap} compact={compact} />
                            <span className={`av-numbox${wrap.light ? ' light' : ''}`}><span className="av-px av-num">{day}</span></span>
                            {day === 10 && <PixelArt grid={WAX_SEAL} palette={{ R: '#9E2A2B', C: '#C8343A' }} scale={compact ? 2 : 3} className="av-seal" />}
                            {isToday && <span className="av-px av-tag">{tag}</span>}
                          </>
                        ) : (
                          <>
                            <PixelBow a="#EED98A" b="#B8952E" scale={2} className="av-bow" />
                            {isToday && <span className="av-px av-tag">{tag}</span>}
                            <span className="av-px av-num">{day}</span>
                          </>
                        )}
                      </span>
                      <span className="av-rear" />
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="av-note" aria-live="polite">{countNote !== null ? <DoorCountdown prefix={`Gift ${countNote} opens in `} onZero={nextDoorUnlocked} /> : (note || defaultNote)}{opened > 1 ? ` · ${opened} gifts opened` : ''}</p>
            <div className="av-ground" aria-hidden />
          </div>

          {active && (
            <div className={`av-layer${active.kind === 'marketing_sale' ? ' av-l14' : ''}`}>
              <div
                key={active.day}
                className={`av-stage${active.kind === 'munillion_competitive' ? ' av-special' : active.kind === 'wallpapers' ? ' av-special av-wp' : active.kind === 'discount_wheel' || NEW_GIFT_KINDS.includes(active.kind) ? ' av-special av-wp' : ''}${active.kind === 'marketing_sale' ? ' av-s14' : ''}`}
                style={fly ? ({ '--fx': `${fly.x}px`, '--fy': `${fly.y}px`, '--fs': fly.s } as CSSProperties) : undefined}
              >
                <button ref={backRef} type="button" className="av-back-btn" onClick={back}>
                  <ArrowLeft size={18} strokeWidth={1.75} aria-hidden />
                  Back to the calendar
                </button>
                {active.kind === 'munillion_competitive' ? (
                  <CompetitiveDoorCard draw={active} closed={!active.preview && today > active.day} onClose={close} />
                ) : active.kind === 'wallpapers' ? (
                  <WallpapersDoorCard />
                ) : active.kind === 'discount_wheel' ? (
                  <DiscountWheelDoorCard draw={active} uid={uid} onClose={close} />
                ) : active.kind === 'worldmun_wheel' ? (
                  <WorldmunWheelDoorCard draw={active} uid={uid} onClose={close} />
                ) : active.kind === 'gift_credit' ? (
                  <GiftCreditDoorCard draw={active} onClose={close} />
                ) : active.kind === 'sponsored_day' ? (
                  <SponsoredDayDoorCard draw={active} onClose={close} />
                ) : active.kind === 'free_guides' ? (
                  <FreeGuidesDoorCard draw={active} onClose={close} />
                ) : active.kind === 'unlimited_lifetime' ? (
                  <LifetimeDoorCard draw={active} onClose={close} />
                ) : active.kind === 'marketing_sale' ? (
                  <MarketingSaleDoorCard draw={active} onClose={close} onBack={back} />
                ) : active.kind === 'ambassadors' ? (
                  <AmbassadorsDoorCard draw={active} onClose={close} />
                ) : active.kind === 'stickers' ? (
                  <StickersDoorCard />
                ) : active.kind === 'mun_wordle' ? (
                  <MunWordleDoorCard draw={active} uid={active.preview ? null : uid} onClose={close} />
                ) : active.kind === 'crisis_launch' ? (
                  <MerryCrisisDoorCard onClose={close} />
                ) : (<>
                <div className="av-banner"><p className="av-px">GIFT {active.day} · YOU GOT A</p><h2>Scratch Card</h2></div>
                <div className="av-panels">
                  <div>
                    <ScratchCard draw={active} revealed={revealed} onReveal={onReveal} />
                    {revealed && !showPop && (
                      <div className="av-after">
                        <button type="button" className="av-btn ghost" onClick={() => setPopHidden(null)}>See what you got</button>
                        <button type="button" className="av-btn gold" onClick={close}>Done</button>
                      </div>
                    )}
                  </div>
                  <aside className="av-prizes" aria-label="What you can win">
                    <h3>What You Can Win</h3>
                    <p className="lead">Find three of the same on your card to win that prize.</p>
                    <ul>
                      {PRIZES.map((p) => (
                        <li key={p.key} className={`av-prize${revealed && active.prize === p.key ? ' won' : ''}`}>
                          <PixelIcon kind={p.key} size={34} />
                          <span><b>{p.name[0].toUpperCase() + p.name.slice(1)}</b><small>{p.rarity}</small></span>
                        </li>
                      ))}
                    </ul>
                    <p className="terms">
                      <a href={ADVENT_TERMS_PATH} target="_blank" rel="noopener">Terms and conditions</a>
                    </p>
                  </aside>
                </div>
                </>)}
              </div>
            </div>
          )}
          {active && showPop && (
            <div className="av-pop-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setPopHidden(active.day); }}>
              <div ref={popRef} className={`av-pop${won ? '' : ' av-pop-plain'}`} role="group" aria-labelledby="av-pop-title" aria-live="polite">
                {won && (
                  <span className="av-pop-icon" aria-hidden>
                    <PixelIcon kind={won.key} size={52} />
                  </span>
                )}
                {won ? (
                  <>
                    <p className="av-px">YOU WON</p>
                    <h3 id="av-pop-title">{won.name[0].toUpperCase() + won.name.slice(1)}</h3>
                    <p className="av-sub">{won.won}</p>
                    {nextDoor !== null && <p className="av-sub">And gift {nextDoor} is waiting for you too.</p>}
                    {active.prize === 'gavel' && (
                      <div className="av-gavel">
                        <input
                          value={gavelName}
                          maxLength={40}
                          onChange={(e) => { setGavelName(e.target.value); setNameSaved(false); }}
                          aria-label="Name to put on your gavel"
                          placeholder="Name on your gavel"
                        />
                        <button type="button" className="av-btn gold" disabled={!gavelName.trim() || savingName || nameSaved} onClick={() => void saveName()}>
                          {nameSaved ? 'Saved' : 'Save name'}
                        </button>
                      </div>
                    )}
                    {won.byHand && (
                      <p className="av-terms">
                        {active.prize === 'gavel' ? 'Sent by the team. ' : 'Delegate fees of conferences hosted on Gavelling only, no cash value. '}
                        <a href={ADVENT_TERMS_PATH} target="_blank" rel="noopener">Read the terms</a>
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="av-px">NO MATCH TODAY</p>
                    <h3 id="av-pop-title">{nextDoor !== null ? `Better Luck on Gift ${nextDoor}` : 'Better Luck Tomorrow'}</h3>
                    <p className="av-sub">
                      {nextDoor !== null ? `No luck this time. Gift ${nextDoor} is waiting for you, so try again.`
                        : active.day < ADVENT_DAYS && !over ? `Gift ${active.day + 1} opens tomorrow with a new card.` : 'That was the last gift. Merry Christmas from Gavelling.'}
                    </p>
                  </>
                )}
                {active.preview && <p className="av-terms">Preview: nothing was added to any account.</p>}
                <div className="av-actions">
                  <button type="button" className="av-btn ghost" onClick={() => setPopHidden(active.day)}>See your card</button>
                  {nextDoor !== null ? (
                    <button type="button" className="av-btn gold" onClick={openNext}>Open gift {nextDoor}</button>
                  ) : (
                    <button type="button" className="av-btn gold" onClick={close}>Done</button>
                  )}
                </div>
                {active.day === today && today < ADVENT_DAYS && !over && (
                  <p className="av-sub"><DoorCountdown prefix="Next gift in " onZero={nextDoorUnlocked} /></p>
                )}
              </div>
            </div>
          )}
        </div>
        <canvas ref={fxRef} className="av-fx" aria-hidden />
      </div>
    </Portal>
  );
}
