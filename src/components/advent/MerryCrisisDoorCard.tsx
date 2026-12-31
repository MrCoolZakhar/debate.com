'use client';

// Gift 24 of the advent calendar (Christian, 22 Dec 2026): Merry Crisis, the Gavelling Crisis launch card. Design
// canvas "Advent Gifts 8 to 20", board Gift24CrisisLaunch. CSS and inline SVG only; no data, no prize.

import type { CSSProperties } from 'react';
import Link from '@/app/conferences/IntentLink';

/** The height of the string of lights at x (0 to 1), so the bulbs hang exactly on the wire. */
const wireY = (x: number) => 16 + 8 * Math.sin(x * Math.PI * 8);
const WIRE = Array.from({ length: 97 }, (_, i) => `${i === 0 ? 'M' : 'L'}${((i / 96) * 1000).toFixed(1)} ${wireY(i / 96).toFixed(2)}`).join(' ');
const BULB_COLORS = ['#F2C14E', '#E8505B', '#7FD1A0', '#6DB3F2', '#FFF3D0'];
const BULBS = Array.from({ length: 16 }, (_, i) => ({ x: (i + 0.5) / 16, color: BULB_COLORS[i % BULB_COLORS.length] }));

const SNOW = Array.from({ length: 30 }, (_, i) => ({
  left: (i * 37 + 3) % 100, rest: (i * 53 + 9) % 96, size: 3 + (i % 4), dur: 10 + ((i * 13) % 9), delay: -((i * 1.9) % 15),
}));
const CONFETTI = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 71 + 6) % 100, rest: (i * 29 + 14) % 90, color: i % 2 ? '#FFFFFF' : '#EED98A', dur: 8 + ((i * 7) % 6), delay: -((i * 2.3) % 12),
}));

const CSS = `
.mx{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:20px;overflow:hidden;color:#FFFFFF;text-align:center;
  background:radial-gradient(60% 70% at 50% 45%,#C8343A 0%,#7A1A1D 55%,#2A0809 100%);box-shadow:0 20px 44px rgba(0,0,0,.5)}
.mx-deco{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mx-wire{position:absolute;top:0;left:0;width:100%;height:32px}
.mx-bulb{position:absolute;width:12px;height:16px;margin-left:-6px;border-radius:50% 50% 50% 50%/40% 40% 60% 60%;background:var(--c);box-shadow:0 0 12px 2px var(--c);animation:mxBulb 2.4s ease-in-out infinite}
@keyframes mxBulb{0%,100%{opacity:1}50%{opacity:.3}}
.mx-flake,.mx-bit{position:absolute;top:-14px;animation:mxFall linear infinite}
.mx-flake{border-radius:50%;background:#FFFFFF;opacity:.65}
.mx-bit{width:7px;height:11px;border-radius:1px;opacity:.85;animation-name:mxTumble}
@keyframes mxFall{0%{transform:translate(0,0)}50%{transform:translate(16px,370px)}100%{transform:translate(-6px,740px)}}
@keyframes mxTumble{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(740px) rotate(540deg)}}
.mx-holly{position:absolute;bottom:14px;left:16px;width:124px;height:auto}
.mx-holly.r{left:auto;right:16px;transform:scaleX(-1)}
.mx-scroll{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:52px 32px 40px;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent}
.mx-scroll::-webkit-scrollbar{width:6px}
.mx-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.35);border-radius:3px}
.mx-body{margin:auto;display:flex;flex-direction:column;align-items:center;gap:20px}
.mx-body p,.mx-body h2{margin:0}
.mx-eyebrow{font-size:14px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#EED98A}
.mx-title{font-size:min(108px,12vw);font-weight:900;letter-spacing:-.04em;line-height:1;text-shadow:0 6px 24px rgba(42,8,9,.45)}
.mx-p{max-width:640px;font-size:20px;line-height:1.5}
.mx-btn{display:inline-flex;align-items:center;justify-content:center;height:58px;padding:0 40px;margin-top:6px;border-radius:12px;background:#EED98A;color:#2A0809;font-size:18px;font-weight:800;text-decoration:none}
.mx-btn:hover{background:#F6E7A8}
@media (max-width:759px){
  .mx-scroll{padding:48px 20px 76px}
  .mx-title{font-size:52px}
  .mx-p{font-size:17px}
  .mx-holly{width:80px;bottom:10px;left:10px}
  .mx-holly.r{right:10px}
}
/* Everything still: the snow and the confetti rest where they are. */
@media (prefers-reduced-motion:reduce){
  .mx-bulb,.mx-flake,.mx-bit{animation:none}
  .mx-flake,.mx-bit{top:var(--rest)}
}
`;

function Holly({ right = false }: { right?: boolean }) {
  return (
    <svg className={`mx-holly${right ? ' r' : ''}`} viewBox="0 0 124 84" focusable="false">
      <path d="M58 58C50 60 47 68 38 67C35 60 26 63 19 58C20 51 12 47 4 42C13 38 14 30 22 28C28 33 34 25 42 28C43 36 54 38 58 58Z" fill="#1F6B3A" />
      <path d="M58 58C62 50 58 42 64 35C71 37 73 28 81 24C86 30 94 25 104 22C102 31 108 36 104 43C97 43 97 52 89 55C82 51 74 60 58 58Z" fill="#2B8A4D" />
      <path d="M12 43L55 57M98 27L61 56" stroke="rgba(255,255,255,.28)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="52" cy="62" r="8" fill="#D9232F" />
      <circle cx="66" cy="63" r="8" fill="#E8333F" />
      <circle cx="59" cy="51" r="8" fill="#C41E2A" />
    </svg>
  );
}

export default function MerryCrisisDoorCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="mx">
      <style>{CSS}</style>
      <div className="mx-deco" aria-hidden>
        {SNOW.map((f, i) => (
          <span key={`s${i}`} className="mx-flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, '--rest': `${f.rest}%` } as CSSProperties} />
        ))}
        {CONFETTI.map((c, i) => (
          <span key={`c${i}`} className="mx-bit" style={{ left: `${c.left}%`, background: c.color, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s`, '--rest': `${c.rest}%` } as CSSProperties} />
        ))}
        <svg className="mx-wire" viewBox="0 0 1000 32" preserveAspectRatio="none" focusable="false">
          <path d={WIRE} fill="none" stroke="#2A3B2F" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {BULBS.map((b, i) => (
          <span key={`b${i}`} className="mx-bulb" style={{ left: `${b.x * 100}%`, top: wireY(b.x), '--c': b.color, animationDelay: `${(i % 5) * -0.48}s` } as CSSProperties} />
        ))}
        <Holly />
        <Holly right />
      </div>
      <div className="mx-scroll">
        <div className="mx-body">
          <p className="mx-eyebrow">Gift 24 · Merry Christmas</p>
          <h2 className="mx-title">Merry Crisis</h2>
          <p className="mx-p">Gavelling Crisis is out now. Run your crisis committee on it, with characters, secret directives and breaking news, all live. Go try it out.</p>
          <Link className="mx-btn" href="/crisis" onClick={onClose}>Try Crisis</Link>
        </div>
      </div>
    </div>
  );
}
