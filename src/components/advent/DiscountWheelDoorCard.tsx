'use client';

// Door 6 of the advent calendar (owners, 5 Dec 2026): Big Discount Day. Drawn inside AdventDialog's card
// stage under "Back to the calendar" (design canvas "Advent Door 6: Big Discount Day", boards Main, Jackpot
// and Mobile). The server already drew the person's discount when the door opened (advent_open_day, stored
// in advent_discounts); the wheel never decides anything, it only lands on that pct. CSS and inline SVG
// only, no image files. Never show odds, limits or how many jackpots exist (owner rule, 5 Dec 2026).

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GoldWord } from '@/components/BrandHeading';
import { WHEEL_PCTS, announceCreditDiscountChanged, type AdventDraw } from '@/lib/advent';
import { formatUsd, priceCentsFor, useCreditPriceTable } from '@/lib/creditPricing';

const SPIN_MS = 4300;
const spunKey = (uid: string) => `gv-advent-wheel-spun:${uid}`;

function readSpun(uid: string | null): boolean {
  if (!uid) return false;
  try { return window.localStorage.getItem(spunKey(uid)) === '1'; } catch { return false; }
}
function writeSpun(uid: string | null): void {
  if (!uid) return;
  try { window.localStorage.setItem(spunKey(uid), '1'); } catch { /* private mode */ }
}
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Slice k of 0..5 sits at k*60 degrees clockwise from the top. */
const restAngle = (k: number) => (360 - k * 60) % 360;

const SLICES = [
  { d: 'M200 200 L105 35.5 A190 190 0 0 1 295 35.5 Z', fill: '#FFF8EE', ink: '#B3242B' },
  { d: 'M200 200 L295 35.5 A190 190 0 0 1 390 200 Z', fill: '#B3242B', ink: '#FFF8EE' },
  { d: 'M200 200 L390 200 A190 190 0 0 1 295 364.5 Z', fill: '#FFF8EE', ink: '#B3242B' },
  { d: 'M200 200 L295 364.5 A190 190 0 0 1 105 364.5 Z', fill: '#B3242B', ink: '#FFF8EE' },
  { d: 'M200 200 L105 364.5 A190 190 0 0 1 10 200 Z', fill: '#FFF8EE', ink: '#B3242B' },
  { d: 'M200 200 L10 200 A190 190 0 0 1 105 35.5 Z', fill: '#E2BE5E', ink: '#4A2A05' },
];

const BULBS = Array.from({ length: 24 }, (_, i) => {
  const a = (i * 15 * Math.PI) / 180;
  return { cx: Math.round((200 + 194 * Math.sin(a)) * 10) / 10, cy: Math.round((200 - 194 * Math.cos(a)) * 10) / 10, b: i % 2 === 1 };
});

const CSS = `
.dw{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;gap:12px;margin-top:12px;border-radius:20px;overflow:hidden;padding:18px 30px 24px;color:#FFF8EE;
  background:repeating-linear-gradient(135deg,rgba(255,255,255,.035) 0 14px,transparent 14px 28px),radial-gradient(80% 70% at 30% 45%,#A3222A 0%,#7A1A1D 55%,#4A0F11 100%);
  box-shadow:0 20px 44px rgba(0,0,0,.5)}
.dw-head{flex:none;text-align:center}
.dw-head .av-px{margin:0;font-size:11px;letter-spacing:1px;color:#EED98A}
.dw-head h2{margin:6px 0 0;font-size:42px;font-weight:800;line-height:1.05;letter-spacing:-.02em;color:#FFF8EE}
.dw-body{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:470px minmax(0,1fr);gap:40px;align-items:center}
.dw-wheel{position:relative;width:var(--ws,440px);height:var(--ws,440px);margin-left:16px}
.dw-wheel svg{position:absolute;inset:0;width:100%;height:100%;filter:drop-shadow(0 18px 30px rgba(0,0,0,.5))}
.dw-turn{transform-origin:200px 200px}
.dw-turn.spin{transition:transform 4.2s cubic-bezier(.12,.8,.12,1)}
.dw-bulb{animation:dwBlink 1s steps(2) infinite}
.dw-bulb.b{animation-delay:.5s}
@keyframes dwBlink{50%{fill:#7A1A1D}}
.dw-hub{position:absolute;left:42.5%;top:42.5%;width:15%;height:15%;border-radius:50%;border:0;padding:0;background:transparent;color:#FFF8EE;font-size:clamp(9px,1.1vw,12px);cursor:pointer}
.dw-hub:disabled{cursor:default}
.dw-side{position:relative;padding-right:24px}
.dw-col{display:flex;flex-direction:column;gap:16px;max-width:430px}
.dw-col .av-px{margin:0;font-size:11px;letter-spacing:1px;color:#EED98A}
.dw-big{margin:0;font-size:34px;font-weight:900;line-height:1.05}
.dw-p{margin:0;font-size:16px;line-height:1.5;color:#F3DCD3}
.dw-p s{color:#D9A8A0}
.dw-p b{color:#FFF8EE}
.dw-btn{align-self:flex-start;display:inline-flex;align-items:center;gap:10px;border:0;border-radius:12px;padding:16px 30px;background:#EED98A;color:#2A2205;font:800 18px var(--font-brand),Inter,sans-serif;text-decoration:none;box-shadow:0 4px 0 #B9A24B;cursor:pointer}
.dw-btn:hover{background:#F4E4A6}
.dw-btn:disabled{opacity:.6;cursor:default}
.dw-pop{animation:dwPop .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes dwPop{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}
.dw-won{display:flex;align-items:center;gap:16px}
.dw-tag{position:relative;background:#FFF8EE;color:#B3242B;border-radius:10px;padding:10px 20px 10px 30px;font-weight:900;font-size:64px;line-height:1;box-shadow:0 6px 0 #C9BFA9;transform:rotate(-4deg)}
.dw-tag i{position:absolute;left:10px;top:50%;margin-top:-6px;width:12px;height:12px;border-radius:50%;background:#B3242B}
.dw-tag.jp{background:linear-gradient(135deg,#FFF1B8,#E2BE5E 55%,#B8952E);color:#4A2A05;box-shadow:0 6px 0 #8A6A1E,0 0 40px rgba(238,217,138,.6)}
.dw-tag.jp i{background:#4A2A05}
.dw-off{font-size:26px;font-weight:900;line-height:1.05}
.dw-small{font-size:13px;line-height:1.4;color:#E3C1B9}
.dw-small.m{display:none}
.dw-spark{position:absolute;transform:rotate(45deg)}
@media (max-width:719px){
  .dw{padding:14px 16px 18px;gap:10px;background:repeating-linear-gradient(135deg,rgba(255,255,255,.035) 0 14px,transparent 14px 28px),radial-gradient(90% 60% at 50% 35%,#A3222A 0%,#7A1A1D 55%,#4A0F11 100%)}
  .dw-head .av-px{font-size:9px}
  .dw-head h2{font-size:32px}
  .dw-body{display:flex;flex-direction:column;gap:12px;align-items:stretch}
  .dw-wheel{--ws:min(320px,calc(100dvh - 470px));align-self:center;margin:0;flex:none}
  .dw-side{padding:0}
  .dw-col{max-width:none;gap:12px;align-items:center;text-align:center}
  .dw-big{font-size:26px}
  .dw-p{font-size:15px}
  .dw-btn{align-self:stretch;justify-content:center;padding:15px}
  .dw-won{justify-content:center;gap:12px}
  .dw-tag{font-size:48px;padding:8px 16px 8px 26px}
  .dw-tag i{left:9px;width:10px;height:10px;margin-top:-5px}
  .dw-off{font-size:22px}
  .dw-small{display:none}
  .dw-small.m{display:block;font-size:12px}
}
@media (prefers-reduced-motion:reduce){
  .dw-turn.spin{transition:none}
  .dw-bulb,.dw-pop{animation:none}
}
`;

export default function DiscountWheelDoorCard({ draw, uid, onClose }: { draw: AdventDraw; uid: string | null; onClose: () => void }) {
  const pct = draw.wheel?.pct ?? null;
  const k = pct === null ? -1 : (WHEEL_PCTS as readonly number[]).indexOf(pct);
  const preview = !!draw.preview;
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'done'>(() => (!preview && k >= 0 && readSpun(uid) ? 'done' : 'ready'));
  const [turn, setTurn] = useState(() => (phase === 'done' && k >= 0 ? restAngle(k) : 0));
  const timer = useRef<number | null>(null);
  const announced = useRef(false);
  const { table } = useCreditPriceTable();

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (phase !== 'done' || announced.current) return;
    announced.current = true;
    announceCreditDiscountChanged();
  }, [phase]);

  const spin = () => {
    if (phase !== 'ready' || k < 0) return;
    if (!preview) writeSpun(uid);
    if (reducedMotion()) { setTurn(restAngle(k)); setPhase('done'); return; }
    setPhase('spinning');
    setTurn(1800 + restAngle(k));
    timer.current = window.setTimeout(() => setPhase('done'), SPIN_MS);
  };

  const jackpot = pct === 80;
  const normal = table ? priceCentsFor(100, table) : null;
  const discounted = normal !== null && pct !== null ? Math.max(50, Math.round((normal * (100 - pct)) / 100)) : null;

  return (
    <div className="dw">
      <style>{CSS}</style>
      <div className="dw-head">
        <p className="av-px">DOOR 6 · BIG DISCOUNT DAY</p>
        <h2>Spin for Your <GoldWord tone="dark">Discount</GoldWord></h2>
      </div>

      <div className="dw-body">
        <div className="dw-wheel">
          <svg viewBox="0 0 400 400" aria-hidden>
            <circle cx="200" cy="200" r="198" fill="#4A0F11" stroke="#EED98A" strokeWidth="8" />
            <g className={`dw-turn${phase === 'spinning' ? ' spin' : ''}`} style={{ transform: `rotate(${turn}deg)` }}>
              {SLICES.map((s) => <path key={s.d} d={s.d} fill={s.fill} />)}
              <g fontFamily="var(--font-brand),Inter,sans-serif" fontWeight="900" textAnchor="middle">
                {WHEEL_PCTS.map((p, i) => (
                  <g key={p} transform={`rotate(${i * 60} 200 200)`}>
                    <text x="200" y="88" fontSize={p === 80 ? 44 : 40} fill={SLICES[i].ink}>{p}%</text>
                    <text x="200" y="106" fontSize="11" fontWeight="800" letterSpacing="1.5" fill={SLICES[i].ink}>OFF</text>
                  </g>
                ))}
              </g>
            </g>
            <g fill="#FFF6CF">
              {BULBS.map((b) => <circle key={`${b.cx}-${b.cy}`} className={`dw-bulb${b.b ? ' b' : ''}`} cx={b.cx} cy={b.cy} r="4.5" />)}
            </g>
            <circle cx="200" cy="200" r="44" fill="#EED98A" stroke="#B8952E" strokeWidth="4" />
            <circle cx="200" cy="200" r="30" fill="#B3242B" />
            <path d="M200 -2 L222 34 L200 50 L178 34 Z" fill="#EED98A" stroke="#4A0F11" strokeWidth="4" strokeLinejoin="round" />
          </svg>
          <button type="button" className="dw-hub av-px" aria-label="Spin the wheel" onClick={spin} disabled={phase !== 'ready' || k < 0}>SPIN</button>
        </div>

        <div className="dw-side">
          {phase !== 'done' ? (
            <div className="dw-col">
              <p className="av-px">EVERYONE WINS</p>
              <p className="dw-big">Up to 80% off credits</p>
              <p className="dw-p">Spin once. Your discount comes off every credit purchase, any bundle, until Christmas.</p>
              <button type="button" className="dw-btn" onClick={spin} disabled={phase !== 'ready' || k < 0}>
                {phase === 'spinning' ? 'Spinning...' : 'Spin the wheel'}
              </button>
            </div>
          ) : (
            <>
              {jackpot ? (
                <>
                  <span className="dw-spark" aria-hidden style={{ left: -30, top: -40, width: 10, height: 10, background: '#FFF6CF' }} />
                  <span className="dw-spark" aria-hidden style={{ right: 60, top: -70, width: 8, height: 8, background: '#EED98A' }} />
                  <span className="dw-spark" aria-hidden style={{ right: 10, bottom: -40, width: 12, height: 12, background: '#FFF6CF' }} />
                </>
              ) : null}
              <div className="dw-col dw-pop" style={{ gap: 14 }}>
                <p className="av-px">{jackpot ? 'JACKPOT' : 'YOU WON'}</p>
                <div className="dw-won">
                  <div className={`dw-tag${jackpot ? ' jp' : ''}`}><i aria-hidden />{pct}%</div>
                  <div className="dw-off">off credits</div>
                </div>
                <p className="dw-p">
                  On every credit purchase, any bundle, until Christmas.
                  {normal !== null && discounted !== null ? <> 100 credits: <s>{formatUsd(normal)}</s> <b>{formatUsd(discounted)}</b></> : null}
                </p>
                <Link className="dw-btn" href="/store/credits" onClick={onClose}>
                  Use it in the store
                  <ArrowRight size={18} strokeWidth={2.2} aria-hidden />
                </Link>
                <div className="dw-small">Your discount shows on every credit price for you, on every credit purchase until 24 December.</div>
                <div className="dw-small m">Ends 24 December.</div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
