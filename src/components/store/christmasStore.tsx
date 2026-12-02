'use client';

// ── The Store at Christmas: Motion to Gift (prompt 15, 2 Dec 2026) ──────────
//
// While the running (or previewed, ?sale_preview=christmas_2026) sale's key is
// 'christmas_2026', StoreShell adds the class gv-xmas to the Store's root and
// mounts ChristmasStoreStyles: the same layout, the black palette swapped for
// Christmas red (every override is scoped to .gv-s.gv-xmas, so no other sale
// and no sale draw any differently). Here too:
//   XMAS_GREEN   the ONE green every green card uses at Christmas: exactly the
//                Unlimited card of /store/credits (owner: "we need the same green")
//   XmasDecor    the gold edge, ribbon, bow, holly, lights and snow drawn on a
//                card (the Credits board treatment the owner approved); the card
//                carries gv-xmas-decked so its content starts below the decor and
//                clear of the ribbon
//   XmasLights   one string of twinkling bulbs (the decor's and the hero's)

import { CHRISTMAS_SALE_KEY, useRunningSale } from '@/lib/storeSale';

export { CHRISTMAS_SALE_KEY };

/** True while the running (or previewed) sale is Motion to Gift. */
export function useChristmasStore(): boolean {
  return useRunningSale()?.key === CHRISTMAS_SALE_KEY;
}

/** The Unlimited card's green on /store/credits (gv-cu-plan-unl), the one green at Christmas. */
export const XMAS_GREEN = {
  base: '#1B3828',
  line: '#2A5A3C',
  photo: '/onboarding/hall-01.jpg',
  glass: 'linear-gradient(165deg, rgba(27,56,40,0.80) 0%, rgba(14,30,20,0.92) 100%)',
  inset: '0 0 0 1px #2A5A3C inset',
} as const;

const BULBS = ['#F2D27A', '#2E9E5B', '#FFF8EE', '#E0464F'];

/** A string of small lights: a dark wire in scallops, a bulb at the foot of each. */
export function XmasLights({ count, height, bulb = 1, className }: { count: number; height: number; bulb?: number; className?: string }) {
  const w = count * 100;
  let d = 'M0 10';
  for (let i = 0; i < count; i += 1) d += ` Q${i * 100 + 50} 70 ${(i + 1) * 100} 10`;
  const bw = Math.round(10 * bulb);
  const bh = Math.round(16 * bulb);
  return (
    <div className={`gv-xl${className ? ` ${className}` : ''}`} style={{ height }} aria-hidden>
      <svg className="gv-xl-wire" viewBox={`0 0 ${w} 100`} preserveAspectRatio="none" width="100%" height="100%">
        <path d={d} fill="none" stroke="#1A0B0B" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => (
        <svg
          key={i}
          className={`gv-xl-b gv-xl-b${i % 4}`}
          width={bw}
          height={bh}
          viewBox="0 0 10 16"
          style={{ left: `${((i + 0.5) / count) * 100}%`, top: `calc(40% - ${Math.round(bh * 0.2)}px)` }}
        >
          <rect x="3" y="0" width="4" height="4" rx="1" fill="#2B2420" />
          <ellipse cx="5" cy="10" rx="4.2" ry="5.6" fill={BULBS[i % 4]} />
          <ellipse cx="3.6" cy="8.4" rx="1.2" ry="1.8" fill="#FFFFFF" opacity="0.55" />
        </svg>
      ))}
    </div>
  );
}

function Bow() {
  return (
    <svg className="gv-xd-bow" width="84" height="60" viewBox="0 0 84 60">
      <defs>
        <linearGradient id="gvXdGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F2D27A" />
          <stop offset="1" stopColor="#C79A2E" />
        </linearGradient>
      </defs>
      <path d="M38 30 L26 58 L33 54 L40 32 Z" fill="url(#gvXdGold)" stroke="#A97F22" strokeWidth="1" />
      <path d="M46 30 L58 58 L51 54 L44 32 Z" fill="url(#gvXdGold)" stroke="#A97F22" strokeWidth="1" />
      <path d="M42 26 C22 2, 2 10, 10 26 C16 38, 34 34, 42 26 Z" fill="url(#gvXdGold)" stroke="#A97F22" strokeWidth="1.2" />
      <path d="M42 26 C62 2, 82 10, 74 26 C68 38, 50 34, 42 26 Z" fill="url(#gvXdGold)" stroke="#A97F22" strokeWidth="1.2" />
      <path d="M38 25 C28 16, 18 16, 16 24" fill="none" stroke="#A97F22" strokeWidth="1.2" opacity="0.7" />
      <path d="M46 25 C56 16, 66 16, 68 24" fill="none" stroke="#A97F22" strokeWidth="1.2" opacity="0.7" />
      <rect x="35.5" y="19" width="13" height="14" rx="4.5" fill="#C79A2E" stroke="#A97F22" strokeWidth="1" />
      <ellipse cx="39.5" cy="23" rx="2.6" ry="1.8" fill="#FFF3C4" opacity="0.85" />
    </svg>
  );
}

function Holly() {
  return (
    <svg className="gv-xd-holly" width="48" height="34" viewBox="0 0 48 34">
      <path d="M24 18 C16 6, 4 6, 2 12 C8 12, 8 18, 4 20 C10 22, 12 26, 10 30 C16 26, 22 24, 24 18 Z" fill="#2E7D4F" />
      <path d="M24 18 C30 6, 42 2, 46 8 C40 10, 42 14, 44 18 C38 18, 36 22, 36 26 C30 22, 26 22, 24 18 Z" fill="#246B45" />
      <circle cx="21.5" cy="18.5" r="3.6" fill="#D52B39" />
      <circle cx="28" cy="20" r="3.6" fill="#D52B39" />
      <circle cx="24.5" cy="13.5" r="3.6" fill="#D52B39" />
      <circle cx="23.5" cy="12.4" r="1" fill="#FFFFFF" opacity="0.6" />
    </svg>
  );
}

/** The Christmas treatment on one card: put it first inside a card that has position relative and gv-xmas-decked. */
export function XmasDecor() {
  return (
    <span className="gv-xd" aria-hidden>
      <span className="gv-xd-snow gv-xmas-snow" />
      <span className="gv-xd-edge" />
      <XmasLights count={7} height={30} className="gv-xd-lights" />
      <span className="gv-xd-ribbon" />
      <Holly />
      <Bow />
    </span>
  );
}

const SNOW = `radial-gradient(circle at 20% 30%, rgba(255,248,238,0.55) 0 1.2px, transparent 1.8px),
  radial-gradient(circle at 70% 60%, rgba(255,248,238,0.45) 0 1px, transparent 1.6px),
  radial-gradient(circle at 45% 85%, rgba(255,248,238,0.4) 0 1.4px, transparent 2px)`;

const RED = {
  page: '#4E0A10',
  card: '#650F18',
  line: '#86222C',
  edge: '#7A1A23',
  soft: '#F3DCD6',
  gold: '#F2D27A',
  cream: '#FFF8EE',
  ticker: '#8E1420',
};

const X = '.gv-s.gv-xmas';

const CSS = `
/* The decor */
.gv-xd{position:absolute;inset:0;z-index:2;pointer-events:none;border-radius:inherit;overflow:hidden}
.gv-xd-edge{position:absolute;inset:0;border:2px solid #E2B84E;border-radius:inherit}
.gv-xd-snow{position:absolute;inset:0;opacity:.35}
.gv-xmas-snow{background-image:${SNOW};background-size:120px 120px,170px 170px,230px 230px}
.gv-xd-ribbon{position:absolute;top:0;bottom:0;right:58px;width:14px;background:linear-gradient(90deg,#F2D27A 0%,#C79A2E 100%);box-shadow:0 0 0 1px rgba(169,127,34,.35)}
.gv-xd-bow{position:absolute;top:4px;right:23px}
.gv-xd-holly{position:absolute;top:22px;right:98px}
.gv-xd-lights{position:absolute !important;top:0;left:14px;right:160px;width:auto !important}
.gv-xl{position:relative;width:100%}
.gv-xl-wire{position:absolute;inset:0;overflow:visible}
.gv-xl-b{position:absolute;transform:translateX(-50%);animation:gvXlTw 2.4s ease-in-out infinite}
.gv-xl-b1{animation-delay:.6s}.gv-xl-b2{animation-delay:1.2s}.gv-xl-b3{animation-delay:1.8s}
@keyframes gvXlTw{0%,100%{opacity:1;filter:drop-shadow(0 0 3px rgba(255,236,170,.75))}50%{opacity:.45;filter:none}}
@media (prefers-reduced-motion:reduce){.gv-xl-b{animation:none}}

/* A card wearing the decor: its content starts below the lights and bow, clear of the ribbon */
${X} .gv-xmas-decked{position:relative;overflow:hidden;padding-top:106px;padding-right:96px}
${X} .gv-sbp-panel.gv-xmas-decked{padding-top:96px;padding-right:92px}
${X} .gv-cu-plan-unl.gv-xmas-decked{padding-top:102px;padding-right:96px}
@media (max-width:639px){${X} .gv-xmas-decked,${X} .gv-cu-plan-unl.gv-xmas-decked{padding-top:94px;padding-right:88px}}

${X} .gv-cu-plan-unl>.gv-xd{position:absolute;z-index:2}

/* The palette */
${X}{background:${RED.page};color:${RED.cream}}
${X} .gv-s-navband,${X} .gv-s-bar{background:${RED.page}}
${X} .gv-s-bar{border-bottom-color:${RED.edge}}
${X} .gv-s-caps{color:${RED.cream}}
${X} .gv-s-label{color:${RED.gold}}
${X} .gv-s-line{color:${RED.soft}}
${X} .gv-s-a{color:${RED.cream}}
${X} .gv-s-card{background:${RED.card};border-color:${RED.line}}
${X} .gv-s-cream{background:${RED.cream};color:${RED.page}}
${X} .gv-s-outline{color:${RED.cream};box-shadow:inset 0 0 0 1.5px rgba(255,248,238,.55)}
${X} .gv-s-outline:hover{box-shadow:inset 0 0 0 1.5px ${RED.cream};background:rgba(255,248,238,.08)}
${X} .gv-s-btn:focus-visible,${X} .gv-s-tab:focus-visible,${X} .gv-s-a:focus-visible{outline-color:${RED.gold}}
${X} .gv-s-soon{background:${RED.cream};color:${RED.page}}
${X} .gv-s-tabs{background:${RED.card};border-color:${RED.line}}
${X} .gv-s-tab{color:${RED.soft}}
${X} .gv-s-tab:hover{color:${RED.cream}}
${X} .gv-s-tab[aria-current="page"]{background:${RED.cream};color:${RED.page}}
${X} .gv-s-bal{color:${RED.soft}}
${X} .gv-s-bal b{color:${RED.cream}}
${X} .gv-s-cd-box{background:${RED.card};border-color:${RED.line}}
${X} .gv-s-cd-n{color:${RED.cream}}
${X} .gv-s-cd-w{color:${RED.soft}}
${X} .gv-s-head{border-bottom-color:${RED.line}}
${X} .gv-s-cue{background:rgba(78,10,16,.6);color:${RED.cream}}

/* The heroes */
${X} .gv-xmas-hero{background:#5C0C14;border-top-color:${RED.edge};border-bottom-color:${RED.edge}}
${X} .gv-xmas-hero::before{content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(40% 50% at 92% 95%,rgba(242,210,122,.22),rgba(242,210,122,0) 100%),radial-gradient(38% 46% at 6% 4%,rgba(46,125,79,.32),rgba(46,125,79,0) 100%)}
${X} .gv-xmas-hero::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.3;background-image:${SNOW};background-size:120px 120px,170px 170px,230px 230px}
${X} .gv-xmas-hero .gv-st-hero-in,${X} .gv-xmas-hero .gv-cu-hero-in{z-index:1}
${X} .gv-xmas-hero .gv-st-hero-glow,${X} .gv-xmas-hero .gv-cu-hero-glow{display:none}
.gv-xmas-hero-lights{position:absolute !important;top:0;left:0;right:0;z-index:1}
${X} .gv-xmas-hero .gv-st-hero-copy,${X} .gv-xmas-hero .gv-cu-hero-copy{padding-top:88px}
@media (min-width:1024px){${X} .gv-xmas-hero .gv-st-hero-copy,${X} .gv-xmas-hero .gv-cu-hero-copy{padding-top:104px}}
${X} .gv-st-ticker,${X} .gv-cu-ticker{background:${RED.cream};color:${RED.ticker};border-bottom-color:${RED.edge}}
.gv-xmas-advent{display:flex;align-items:center;gap:12px;flex-wrap:wrap;max-width:520px;padding:12px 14px;border-radius:14px;background:rgba(23,77,49,.55);border:1px solid #2E7D4F;font-size:15px;line-height:1.45;color:${RED.cream}}
.gv-xmas-advent p{margin:0;flex:1 1 220px}
.gv-xmas-advent b{color:${RED.gold}}
.gv-xmas-advent-btn{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:0 14px;border-radius:10px;border:none;cursor:pointer;background:#2E7D4F;color:${RED.cream};font:inherit;font-size:14px;font-weight:800;white-space:nowrap;transition:background-color 160ms ease-out}
.gv-xmas-advent-btn:hover{background:#38925D}
.gv-xmas-advent-btn:focus{outline:none}
.gv-xmas-advent-btn:focus-visible{outline:2px solid ${RED.gold};outline-offset:3px}

/* /store */
${X} .gv-st-pc{background:${RED.card};border-color:${RED.line}}
${X} .gv-st-pc-img{background:${RED.edge}}
${X} .gv-st-pc-line{color:${RED.soft}}
${X} .gv-st-pc-foot{border-top-color:${RED.line}}
${X} .gv-st-price{color:${RED.soft}}
${X} .gv-st-price b{color:${RED.cream}}
${X} .gv-st-price-skel{background:${RED.edge}}
${X} .gv-st-dc-name{color:${RED.cream}}
${X} .gv-st-mkt .gv-st-pc,${X} .gv-st-mkt .gv-st-dc{background:${XMAS_GREEN.base};border-color:${XMAS_GREEN.line}}
${X} .gv-st-mkt .gv-st-pc-img{background:${XMAS_GREEN.line}}
${X} .gv-st-mkt .gv-st-pc-foot{border-top-color:${XMAS_GREEN.line}}
${X} .gv-st-mkt .gv-st-pc-line,${X} .gv-st-mkt .gv-st-price,${X} .gv-st-mkt .gv-st-price b{color:${RED.cream}}
${X} .gv-st-mkt .gv-st-price-skel{background:${XMAS_GREEN.line}}

/* /store/credits */
${X} .gv-cu-switch{background:${RED.card};border-color:${RED.line}}
${X} .gv-cu-seg{color:${RED.soft}}
${X} .gv-cu-seg:hover{color:${RED.cream}}
${X} .gv-cu-seg[aria-checked="true"]{background:${RED.cream};color:${RED.page}}
${X} .gv-cu-plan-line,${X} .gv-cu-price span,${X} .gv-cu-was{color:${RED.soft}}
${X} .gv-cu-plan-unl .gv-cu-plan-line,${X} .gv-cu-plan-unl .gv-cu-price span{color:#E8E3D6}
${X} .gv-cu-note{color:${RED.gold}}
${X} .gv-cu-chip{background:${RED.gold};color:${RED.page}}
${X} .gv-cu-tick{background:rgba(242,210,122,.16);color:${RED.gold}}
${X} .gv-cu-tick-on{background:${RED.cream};color:${XMAS_GREEN.base}}
${X} .gv-cu-soon{color:${RED.gold}}
${X} .gv-cu-faq .gv-faq{border-top-color:${RED.line}}
${X} .gv-cu-faq .gv-faq-row{border-bottom-color:${RED.line}}
${X} .gv-cu-faq .gv-faq-q{color:${RED.cream}}
${X} .gv-cu-faq .gv-faq-q svg,${X} .gv-cu-faq .gv-faq-a p{color:${RED.soft}}
${X} .gv-cu-faq .gv-faq-act{background:${RED.cream};color:${RED.page}}

/* The bundle picker */
${X} .gv-sbp-num{color:${RED.cream}}
${X} .gv-sbp-unit,${X} .gv-sbp-each,${X} .gv-sbp-custom-max{color:${RED.soft}}
${X} .gv-sbp-each b{color:${RED.cream}}
${X} .gv-sbp-was{color:#D9B3AC}
${X} .gv-sbp-chip[aria-checked="true"]{background:${RED.cream};color:${RED.page};border-color:${RED.cream}}
${X} .gv-sbp-nudge{color:${RED.gold};border-color:rgba(242,210,122,.6)}
${X} .gv-sbp-fine,${X} .gv-sbp-save{color:${RED.gold}}
${X} .gv-sbp-err{background:${RED.edge}}
${X} .gv-sbp-card{background:${RED.card};border-color:${RED.line}}
${X} .gv-sbp-card:focus-visible{box-shadow:0 0 0 2px ${RED.page},0 0 0 4px ${RED.cream}}
${X} .gv-sbp-input{background:${RED.page};border-color:${RED.line};color:${RED.cream}}
${X} .gv-sbp-disc[data-on="true"],${X} .gv-sbp-card[aria-checked="true"] .gv-sbp-disc{background:${RED.cream};color:${RED.page}}
.gv-sbp-for{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin-top:22px;border-radius:14px;border:1px solid ${RED.line};background:${RED.page}}
.gv-sbp-for button{min-height:56px;padding:6px 10px;border-radius:10px;border:none;background:transparent;color:${RED.soft};font:inherit;cursor:pointer;text-align:center;transition:background-color 160ms ease-out,color 160ms ease-out}
.gv-sbp-for button:hover{color:${RED.cream}}
.gv-sbp-for button:focus{outline:none}
.gv-sbp-for button:focus-visible{outline:2px solid ${RED.gold};outline-offset:2px}
.gv-sbp-for button[aria-checked="true"]{background:${RED.cream};color:${RED.page}}
.gv-sbp-for b{display:block;font-size:14.5px;font-weight:900}
.gv-sbp-for small{display:block;margin-top:2px;font-size:12px;font-weight:700}
@media (prefers-reduced-motion:reduce){.gv-sbp-for button{transition:none}}
.gv-sbp-ribbon{position:absolute;top:0;bottom:0;right:22px;width:8px;opacity:.85;pointer-events:none;background:linear-gradient(90deg,#F2D27A 0%,#C79A2E 100%)}
`;

export function ChristmasStoreStyles() {
  return <style>{CSS}</style>;
}
