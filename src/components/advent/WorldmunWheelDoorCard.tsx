'use client';

// Gift 15 of the advent calendar (prompt 108, 14 Dec 2026): the Harvard WorldMUN wheel. Drawn inside
// AdventDialog's card stage under "Back to the calendar" (design canvas "Advent Gifts 8 to 20", boards
// Gift15Spin, Gift15Won, Gift15Phone and Gift15States). The server already drew the person's discount when the
// gift opened (advent_open_day, special.pct: 10, 30, 50 or 100); the wheel never decides anything, it only
// lands on that pct. Whatever the discount does to a ticket is the database's (my_worldmun_gift reads it);
// the client never applies or computes a price. Harvard WorldMUN's own crimson, not Gavelling's green. CSS
// and inline SVG only, no image files (the WorldMUN logo is the conference's own logo_url). Never show odds,
// counts or how many free tickets exist.

import { useEffect, useId, useRef, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { supabase } from '@/lib/supabase';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { ADVENT_TERMS_PATH, type AdventDraw } from '@/lib/advent';
import { formatCents } from '@/app/manage/[slug]/financials/shared';

const SPIN_MS = 4300;
const WORLDMUN_PATH = '/conferences/worldmun';

/** The 8 segments clockwise from the top: alternating cream and red, "Free" in gold. */
const SEGMENTS: { label: string; pct: number; fill: string; ink: string }[] = [
  { label: '10%', pct: 10, fill: '#F6EEE3', ink: '#5A0A16' },
  { label: '30%', pct: 30, fill: '#A51C30', ink: '#FFFFFF' },
  { label: '10%', pct: 10, fill: '#F6EEE3', ink: '#5A0A16' },
  { label: '50%', pct: 50, fill: '#A51C30', ink: '#FFFFFF' },
  { label: '10%', pct: 10, fill: '#F6EEE3', ink: '#5A0A16' },
  { label: '30%', pct: 30, fill: '#A51C30', ink: '#FFFFFF' },
  { label: '10%', pct: 10, fill: '#F6EEE3', ink: '#5A0A16' },
  { label: 'Free', pct: 100, fill: '#EED98A', ink: '#5A0A16' },
];
const CONIC = `conic-gradient(${SEGMENTS.map((s, i) => `${s.fill} ${i * 45}deg ${(i + 1) * 45}deg`).join(',')})`;

/** Segment i's middle sits under the pointer at the top. */
const restAngle = (i: number) => (360 - (22.5 + i * 45)) % 360;
const matching = (pct: number | null) => SEGMENTS.map((s, i) => (s.pct === pct ? i : -1)).filter((i) => i >= 0);

const spunKey = (uid: string) => `gv-advent-worldmun-spun:${uid}`;
/** The segment this person's spin landed on, or -1 when they have not spun on this device. */
function readSpun(uid: string | null, pct: number | null): number {
  if (!uid) return -1;
  try {
    const raw = window.localStorage.getItem(spunKey(uid));
    if (raw === null) return -1;
    const i = Number(raw);
    const ok = matching(pct);
    if (ok.length === 0) return -1;
    return ok.includes(i) ? i : ok[0];
  } catch { return -1; }
}
function writeSpun(uid: string | null, i: number): void {
  if (!uid) return;
  try { window.localStorage.setItem(spunKey(uid), String(i)); } catch { /* private mode */ }
}
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type GiftState = 'no_application' | 'applied' | 'used' | 'paid' | 'covered';
type GiftAnswer =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'ok'; state: GiftState; priceCents: number | null; wasCents: number | null; currency: string };
const STATES: GiftState[] = ['no_application', 'applied', 'used', 'paid', 'covered'];

/** Confetti in cream, white and gold, for 50 and 100 only. Fixed positions, so a render never reshuffles them. */
const CONFETTI = Array.from({ length: 40 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  bg: ['#F6EEE3', '#FFFFFF', '#E9D9C2', '#E9C46A'][i % 4],
  dur: `${3.5 + ((i * 7) % 35) / 10}s`,
  delay: `-${((i * 13) % 70) / 10}s`,
  rot: `${(i * 29) % 90}deg`,
}));

/** Twinkling sparkles on the crimson (prompt 110): fixed at module level, never random per render, and kept out
 *  of the text: x 0 to 40% or 90 to 100%, or the top and bottom 10%. `mid` ones hide on phones. */
const STAR_PATH = 'M10 0 C11 7 13 9 20 10 C13 11 11 13 10 20 C9 13 7 11 0 10 C7 9 9 7 10 0Z';
const sparkleSpot = (i: number, salt: number): { x: number; y: number } => {
  const a = ((i * 73 + salt * 31) % 97) / 97;
  const b = ((i * 41 + salt * 17 + 11) % 89) / 89;
  switch (i % 4) {
    case 0: return { x: a * 40, y: b * 100 };
    case 1: return { x: 90 + a * 10, y: b * 100 };
    case 2: return { x: a * 100, y: b * 10 };
    default: return { x: a * 100, y: 90 + b * 10 };
  }
};
const isMid = (x: number, y: number) => !(x < 12 || x > 88 || y < 8);
const STARS = Array.from({ length: 22 }, (_, i) => {
  const { x, y } = sparkleSpot(i, 3);
  const color = ['#FFF6D8', '#EED98A', '#FFFFFF'][i % 3];
  return { x, y, mid: isMid(x, y), size: 10 + ((i * 5) % 13), color, dur: `${2 + ((i * 7) % 36) / 10}s`, delay: `-${((i * 11) % 50) / 10}s` };
});
const DOTS = Array.from({ length: 50 }, (_, i) => {
  const { x, y } = sparkleSpot(i, 7);
  const color = ['rgba(255,255,255,.8)', 'rgba(238,217,138,.9)', 'rgba(255,236,200,.7)'][i % 3];
  return { x, y, mid: isMid(x, y), size: 2 + (i % 3), color, dur: `${2 + ((i * 13) % 36) / 10}s`, delay: `-${((i * 7) % 55) / 10}s` };
});

const STRAP_TEXT = 'HARVARD ✦ WORLDMUN ✦ RIGA ✦ '.repeat(8);

const CSS = `
.wm{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:4px;padding:44px 34px 112px 0}
.wm-card{position:relative;z-index:2;flex:1 1 auto;min-height:0;container-type:size;border-radius:20px;overflow:hidden;color:#F6EEE3;
  background:radial-gradient(42% 60% at 23% 50%, rgba(255,214,140,.30) 0%, transparent 70%),radial-gradient(90% 90% at 60% 20%, rgba(255,255,255,.10) 0%, transparent 45%),radial-gradient(120% 110% at 35% 45%, #C42339 0%, #A51C30 38%, #7A1024 72%, #4A0714 100%);
  box-shadow:0 30px 70px rgba(30,4,10,.4),inset 0 0 0 1.5px rgba(238,217,138,.35);font-family:var(--font-brand),Inter,system-ui,sans-serif}
.wm-in{position:relative;z-index:2;height:100%;box-sizing:border-box;display:flex;align-items:center;gap:44px;--lane:150px;padding:0 var(--lane) 0 56px;
  --ws:clamp(200px,min(calc(100cqw - var(--lane) - 420px),calc(100cqh - 140px)),340px)}
.wm-wheel{position:relative;flex:0 0 auto;width:var(--ws);height:var(--ws)}
.wm-gold{position:absolute;inset:calc(var(--ws) * -0.085);border-radius:50%;background:linear-gradient(145deg, #FBEFC0 0%, #EED98A 30%, #C9A23E 62%, #F4DE95 82%, #B88A2E 100%);box-shadow:0 26px 50px rgba(30,2,8,.55),inset 0 2px 3px rgba(255,255,255,.7),inset 0 -3px 6px rgba(90,50,0,.35)}
.wm-rim{position:absolute;inset:-7px;border-radius:50%;background:#5A0A16;box-shadow:inset 0 3px 8px rgba(0,0,0,.5)}
.wm-bulb{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px;border-radius:50%;background:radial-gradient(circle at 35% 35%, #FFFFFF 0%, #FFF4C8 40%, #F2C14E 100%);box-shadow:0 0 10px 3px rgba(255,226,140,.85),0 0 22px 6px rgba(255,200,90,.35);animation:wmBulb 1.2s ease-in-out infinite}
.wm-bulb.odd{animation-delay:.6s}
.wm-wheel.fast .wm-bulb{animation-duration:.4s}
@keyframes wmBulb{0%,100%{opacity:1}50%{opacity:.35}}
.wm-face{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:${CONIC}}
.wm-div{position:absolute;left:50%;top:0;width:2px;height:50%;margin-left:-1px;background:rgba(255,255,255,.55);transform-origin:50% 100%}
.wm-gloss{position:absolute;inset:0;border-radius:50%;background:radial-gradient(70% 55% at 32% 22%, rgba(255,255,255,.30) 0%, rgba(255,255,255,0) 60%);pointer-events:none}
.wm-hubring{position:absolute;left:50%;top:50%;width:calc(24% + 16px);height:calc(24% + 16px);transform:translate(-50%,-50%);border-radius:50%;background:linear-gradient(145deg, #FBEFC0, #C9A23E 60%, #F4DE95);box-shadow:0 6px 16px rgba(0,0,0,.4)}
.wm-face.spin{transition:transform 4.2s cubic-bezier(.12,.8,.12,1)}
.wm-lab{position:absolute;left:50%;top:50%;transform-origin:0 0}
.wm-lab span{display:flex;flex-direction:column;align-items:center;transform:translateX(-50%);line-height:1;white-space:nowrap}
.wm-lab b{font-weight:900;letter-spacing:-.02em}
.wm-lab i{margin-top:3px;font-style:normal;font-size:calc(var(--ws) * 0.032);font-weight:800;letter-spacing:.12em}
.wm-hub{position:absolute;left:50%;top:50%;width:24%;height:24%;transform:translate(-50%,-50%);border-radius:50%;background:#FFFFFF;box-shadow:0 4px 14px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;overflow:hidden}
.wm-hub img{width:78%;height:78%;object-fit:contain}
.wm-ptr{position:absolute;left:50%;top:calc(var(--ws) * -0.15);width:calc(var(--ws) * 0.13);height:auto;transform:translateX(-50%);overflow:visible;filter:drop-shadow(0 4px 5px rgba(30,2,8,.5))}
.wm-col{flex:0 1 360px;min-width:0;max-width:360px;display:flex;flex-direction:column;gap:12px}
.wm-eye{display:flex;align-items:center;gap:14px}
.wm-logo{flex:none;width:60px;height:60px;border-radius:50%;background:#FFFFFF;box-shadow:0 8px 24px rgba(30,4,10,.35);display:flex;align-items:center;justify-content:center;overflow:hidden}
.wm-logo img{width:80%;height:80%;object-fit:contain}
.wm-eye p{margin:0;min-width:0;font-size:12px;line-height:1.35;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#F4DE95;overflow-wrap:anywhere}
.wm-h{margin:6px 0 0;font-size:clamp(24px,3.4cqw,38px);line-height:1.03;font-weight:900;letter-spacing:-.03em;color:#FFFFFF;text-wrap:balance}
.wm-p{margin:0;font-size:14.5px;line-height:1.5;color:rgba(255,245,240,.92)}
.wm-p.b{color:#FFFFFF;font-weight:600}
.wm-row{box-sizing:border-box;max-width:100%;flex-wrap:wrap;margin-top:4px;display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:14px;background:rgba(40,0,6,.25);border:1px solid rgba(255,240,235,.22)}
.wm-row .l{font-size:14px;font-weight:600;color:rgba(255,245,240,.85)}
.wm-row s{margin-left:auto;font-size:16px;font-weight:600;color:rgba(255,245,240,.6)}
.wm-row b{font-size:26px;font-weight:900;color:#FFFFFF;letter-spacing:-.02em}
.wm-row .l+b{margin-left:auto}
.wm-btn{box-sizing:border-box;max-width:100%;align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;gap:10px;height:54px;padding:0 30px;border-radius:12px;border:none;background:#EED98A;color:#4A0714;font:900 18px var(--font-brand),Inter,sans-serif;text-decoration:none;box-shadow:0 5px 0 #C9A23E,0 12px 24px rgba(30,2,8,.4);cursor:pointer}
.wm-btn:hover{background:#F4E3A0}
.wm-btn:active:not(:disabled){transform:translateY(2px);box-shadow:0 3px 0 #C9A23E,0 12px 24px rgba(30,2,8,.4)}
.wm-btn:disabled{opacity:.6;cursor:default}
.wm-btn:focus-visible{box-shadow:0 0 0 3px #4A0714,0 0 0 5px #EED98A}
.wm-foot{margin:8px 0 0;max-width:100%;font-size:12.5px;line-height:1.45;color:rgba(246,238,227,.75)}
.wm-foot a{color:#F6EEE3;font-weight:700;text-decoration:underline}
.wm-pop{animation:wmPop .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes wmPop{from{transform:scale(.85);opacity:0}to{transform:none;opacity:1}}
.wm-conf{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}
.wm-conf i{position:absolute;top:-20px;width:9px;height:14px;border-radius:2px;animation:wmFall linear infinite}
@keyframes wmFall{to{transform:translateY(900px) rotate(540deg)}}
.wm-tw{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none}
.wm-tw svg,.wm-tw i{position:absolute;opacity:.12;animation:wmTwk ease-in-out infinite}
.wm-tw i{border-radius:50%}
@keyframes wmTwk{0%,100%{opacity:.12;transform:scale(.5)}50%{opacity:1;transform:scale(1.1)}}
.wm-back,.wm-front{position:absolute;top:44px;right:-6px;width:300px;pointer-events:none;overflow:visible}
.wm-back{z-index:1}
.wm-front{z-index:3}
.wm-front svg{filter:drop-shadow(0 12px 10px rgba(40,0,6,.45))}
.wm-back svg,.wm-front svg{position:absolute;left:0;top:0;overflow:visible}
.wm-badge{position:absolute;width:280px;transform-origin:50% 0;filter:drop-shadow(0 24px 30px rgba(20,2,6,.5))}
.wm-badge>div{position:relative;border-radius:20px;background:linear-gradient(180deg,#FFFFFF,#F6EEE3);padding:22px 22px 24px;text-align:center;border:1px solid #E1D3BF;overflow:hidden;font-family:var(--font-brand),Inter,system-ui,sans-serif}
.wm-badge .sheen{position:absolute;left:0;top:0;width:46%;height:34%;background:linear-gradient(135deg,rgba(255,255,255,.75) 0%,rgba(255,255,255,0) 70%);pointer-events:none}
.wm-badge .band{position:absolute;left:0;right:0;top:0;height:6px;background:linear-gradient(90deg,#B3121F,#D21C2D,#B3121F)}
.wm-badge .slot{margin:4px auto 14px;width:62px;height:10px;border-radius:6px;background:#D9CBB8;box-shadow:inset 0 1px 2px rgba(0,0,0,.25)}
.wm-badge .disc{width:84px;height:84px;margin:0 auto 12px;border-radius:50%;background:#FFFFFF;display:flex;align-items:center;justify-content:center;overflow:hidden;box-shadow:inset 0 0 0 1px #EADFCF,0 2px 6px rgba(0,0,0,.08)}
.wm-badge .disc img{width:80%;height:80%;object-fit:contain}
.wm-badge .role{font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#B3121F}
.wm-badge .spot{margin-top:6px;font-size:30px;line-height:1.02;font-weight:900;letter-spacing:-.025em;color:#4E0C18}
.wm-badge .where{margin-top:12px;font-size:13px;font-weight:600;color:#7A5A50}
@container (min-width:860px){
  .wm-in{--lane:190px;padding-left:60px}
  .wm-p{font-size:15.5px}
}
@media (max-width:719px){
  .wm{padding:30px 20px 86px 0}
  .wm-card{overflow-y:auto;container-type:inline-size;
    background:radial-gradient(42% 60% at 50% 28%, rgba(255,214,140,.30) 0%, transparent 70%),radial-gradient(90% 90% at 60% 20%, rgba(255,255,255,.10) 0%, transparent 45%),radial-gradient(120% 110% at 35% 45%, #C42339 0%, #A51C30 38%, #7A1024 72%, #4A0714 100%)}
  .wm-tw .mid{display:none}
  .wm-in{height:auto;min-height:100%;flex-direction:column;justify-content:center;gap:14px;padding:30px 50px 26px 20px;text-align:center;--ws:clamp(200px,calc(100cqw - 110px),270px)}
  .wm-wheel{margin:34px 0 22px}
  .wm-col{flex:none;max-width:none;align-items:center}
  .wm-logo{display:none}
  .wm-h{font-size:30px}
  .wm-p{font-size:14.5px}
  .wm-btn{align-self:stretch}
  .wm-row{align-self:stretch}
  .wm-foot{max-width:none}
  .wm-back,.wm-front{top:30px;right:-20px}
}
@media (prefers-reduced-motion:reduce){
  .wm-face.spin{transition:none}
  .wm-pop,.wm-conf i{animation:none}
  .wm-conf{display:none}
  .wm-bulb{animation:none;opacity:1}
  .wm-tw svg,.wm-tw i{animation:none;opacity:.7;transform:none}
}
`;

/** One strand of the lanyard. Front strands get the stitches, the sheen, the edge lines and the words. */
function Strand({ d, id, front, w, weave, textSize }: { d: string; id: string; front: boolean; w: number; weave: string; textSize: number }) {
  if (!front) {
    return (
      <>
        <path d={d} fill="none" stroke="#4A0810" strokeWidth={w + 3} />
        <path d={d} fill="none" stroke={`url(#${weave})`} strokeWidth={w} />
      </>
    );
  }
  return (
    <>
      <path id={id} d={d} fill="none" stroke="#6E0A14" strokeWidth={w + 3} />
      <path d={d} fill="none" stroke={`url(#${weave})`} strokeWidth={w} />
      <path d={d} fill="none" stroke="rgba(255,245,240,.55)" strokeWidth={w - 5} strokeDasharray="3 3" />
      <path d={d} fill="none" stroke={`url(#${weave})`} strokeWidth={w - 8} />
      <path d={d} fill="none" stroke="rgba(255,255,255,.16)" strokeWidth={Math.round(w * 0.42)} />
      <path d={d} fill="none" stroke="rgba(255,255,255,.32)" strokeWidth="2.2" strokeLinecap="round" transform="translate(-5,-3)" />
      <path d={d} fill="none" stroke="rgba(40,0,6,.25)" strokeWidth="3" transform="translate(5,4)" />
      <text fontFamily="var(--font-brand),Inter,sans-serif" fontWeight="800" fontSize={textSize} letterSpacing="2.2" fill="#FFFFFF" fillOpacity=".96" dy={textSize * 0.36} stroke="rgba(90,0,10,.35)" strokeWidth=".6" style={{ paintOrder: 'stroke' }}>
        <textPath href={`#${id}`} startOffset="3%">{STRAP_TEXT}</textPath>
      </text>
    </>
  );
}

function Defs({ uid }: { uid: string }) {
  return (
    <defs>
      <pattern id={`${uid}wf`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width="5" height="5" fill="#C8172B" /><rect width="2.2" height="5" fill="#B3121F" /><rect width="5" height=".8" fill="rgba(255,255,255,.10)" />
      </pattern>
      <pattern id={`${uid}wb`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <rect width="5" height="5" fill="#8E1420" /><rect width="2.2" height="5" fill="#7A0F1A" />
      </pattern>
      <linearGradient id={`${uid}mt`} x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#FAFAFA" /><stop offset=".35" stopColor="#C9CCD1" /><stop offset=".6" stopColor="#8D929A" /><stop offset=".8" stopColor="#E4E6EA" /><stop offset="1" stopColor="#7C8189" />
      </linearGradient>
    </defs>
  );
}

function Logo({ src, alt = '' }: { src: string | null; alt?: string }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- the conference's own logo, straight from storage
  return <img src={src} alt={alt} decoding="async" />;
}

export default function WorldmunWheelDoorCard({ draw, uid, onClose }: { draw: AdventDraw; uid: string | null; onClose: () => void }) {
  const pct = draw.wheel?.pct ?? null;
  // Opened after the discount's own end (the calendar stays open to 31 December): nothing left to spend.
  const [ended] = useState(() => { const e = Date.parse(draw.wheel?.endsAt ?? ''); return Number.isFinite(e) && Date.now() >= e; });
  const preview = !!draw.preview;
  const canSpin = matching(pct).length > 0;
  const [landed, setLanded] = useState<number>(() => (preview ? -1 : readSpun(uid, pct)));
  const [phase, setPhase] = useState<'ready' | 'spinning' | 'done'>(() => (landed >= 0 ? 'done' : 'ready'));
  const [turn, setTurn] = useState(() => (landed >= 0 ? restAngle(landed) : 0));
  const [justLanded, setJustLanded] = useState(false);
  const [logo, setLogo] = useState<string | null>(null);
  const [gift, setGift] = useState<GiftAnswer>({ kind: 'loading' });
  const [phone, setPhone] = useState(false);
  const [size, setSize] = useState({ w: 860, h: 480, foot: 0, col: 0 });
  const timer = useRef<number | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const colRef = useRef<HTMLDivElement | null>(null);
  const footRef = useRef<HTMLParagraphElement | null>(null);
  const rid = useId().replace(/[^a-zA-Z0-9]/g, '');

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  // The WorldMUN logo: the conference's own logo_url, read through the public client.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.from('conferences').select('logo_url').eq('slug', 'worldmun').maybeSingle();
        const url = (data as { logo_url?: string | null } | null)?.logo_url;
        if (!cancelled && typeof url === 'string' && url) setLogo(url);
      } catch { /* the discs stay white */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Phone first: the stacked layout and the smaller lanyard.
  useEffect(() => {
    const mq = window.matchMedia('(max-width:719px)');
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // The lanyard follows the card's own size and where the text column ends (layout sizes, so the dialog's
  // opening scale never skews them). Card coordinates: the column's offsets are taken inside .wm-in, which
  // starts at the card's top.
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const read = () => {
      const col = colRef.current;
      const foot = footRef.current;
      const next = {
        w: el.offsetWidth,
        h: el.offsetHeight,
        foot: col && foot ? foot.offsetTop : 0,
        col: col ? col.offsetTop + col.offsetHeight : 0,
      };
      setSize((s) => (Math.abs(s.w - next.w) < 1 && Math.abs(s.h - next.h) < 1 && Math.abs(s.foot - next.foot) < 1 && Math.abs(s.col - next.col) < 1 ? s : next));
    };
    const ro = new ResizeObserver(read);
    ro.observe(el);
    if (colRef.current) ro.observe(colRef.current);
    read();
    return () => ro.disconnect();
  }, []);

  // After the spin: what the discount did to this person's ticket, from the database.
  useEffect(() => {
    if (phase !== 'done') return undefined;
    let cancelled = false;
    void (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) { if (!cancelled) setGift({ kind: 'failed' }); return; }
        const { data, error } = await client.rpc('my_worldmun_gift');
        if (cancelled) return;
        const o = (data ?? null) as Record<string, unknown> | null;
        if (error || !o || o.ok !== true || !STATES.includes(o.state as GiftState)) { setGift({ kind: 'failed' }); return; }
        setGift({
          kind: 'ok',
          state: o.state as GiftState,
          priceCents: typeof o.price_cents === 'number' ? o.price_cents : null,
          wasCents: typeof o.was_cents === 'number' ? o.was_cents : null,
          currency: typeof o.currency === 'string' && o.currency ? o.currency : 'USD',
        });
      } catch {
        if (!cancelled) setGift({ kind: 'failed' });
      }
    })();
    return () => { cancelled = true; };
  }, [phase]);

  const land = () => { setPhase('done'); setJustLanded(true); };

  const spin = () => {
    if (phase !== 'ready') return;
    const ok = matching(pct);
    if (ok.length === 0) return;
    const i = ok[Math.floor(Math.random() * ok.length)];
    setLanded(i);
    if (!preview) writeSpun(uid, i);
    if (reducedMotion()) { setTurn(restAngle(i)); land(); return; }
    setPhase('spinning');
    setTurn(1800 + restAngle(i));
    timer.current = window.setTimeout(land, SPIN_MS);
  };

  const done = phase === 'done';
  const party = done && justLanded && (pct === 50 || pct === 100);
  const title = !done ? 'Win Discounts for Harvard WorldMUN' : pct === 100 ? 'Your WorldMUN Ticket Is Free' : `You Won ${pct}% Off Harvard WorldMUN`;

  // ── The lanyard, in a 300 px wide frame whose x = 260 is the card's right edge and y = 0 its top ──
  // It lives in a lane on the card's right side (the text column's padding-right is the same width), every
  // point is a fraction of the lane or of the card, and the curls scale with the lane so they stay soft arcs.
  const R = 260;
  const H = size.h;
  const wide = size.w >= 860;
  const lane = phone ? 50 : wide ? 190 : 150;
  const c = phone ? 0.6 : lane / 190;
  const sw = phone ? 24 : wide ? 34 : 28;
  const clipScale = phone ? 1 : 1.45 * c;
  const badgeScale = phone ? 0.5 : wide ? 0.72 : 0.6;
  const bw = 280 * badgeScale;
  const bh = 285 * badgeScale;
  const d = phone ? 34 : lane * 0.42;
  const cx = R - d;
  const clipLen = 46 * clipScale;
  // The badge's top: below the buttons' row (the small print starts there), and low enough that its tilted
  // lower-left edge, which leans out of the lane, only passes below the column's end.
  const tilt = (11 * Math.PI) / 180;
  const safeDepth = Math.max(0, (lane - d - Math.cos(tilt) * (bw / 2)) / Math.sin(tilt));
  let badgeTop = phone
    ? (size.col > 0 && size.col <= H ? Math.max(size.col + 6, H - bh * 0.45) : H + 4)
    : Math.max(H * 0.42, size.foot, size.col + 10 - safeDepth);
  badgeTop = Math.max(badgeTop, 90 + clipLen);
  const cy = badgeTop - clipLen;
  const x0 = R - lane * (phone ? 0.8 : 0.63);
  const L = cy - 2;
  const k = (phone ? 0.3 : 0.82 * c) * Math.min(1, L / 300);
  const front = `M ${x0} 2 C ${x0 + 46 * k} ${2 + L * 0.19}, ${x0 - 49 * k} ${2 + L * 0.35}, ${x0 - 4 * k} ${2 + L * 0.53} S ${x0 + 58 * k} ${2 + L * 0.85}, ${cx} ${cy}`;
  const over = `M ${x0} 14 C ${x0 - 4 * c} ${-30 * c}, ${x0 + 42 * c} ${-48 * c}, ${x0 + 58 * c} 26`;
  const rise = Math.max(30, Math.min(112 * c, cy - 10 - 80 * c));
  const yE = cy - rise;
  const toEdge = `M ${cx} ${cy} C ${cx + (R - cx) * 0.4} ${cy - rise * 0.34}, ${cx + (R - cx) * 0.76} ${cy - rise * 0.7}, ${R} ${yE}`;
  const behind = `M ${R - 10} ${yE + 6} C ${R + 36 * c} ${yE - 16 * c}, ${R + 40 * c} ${yE - 66 * c}, ${R - 10} ${yE - 74 * c}`;
  const frameH = Math.max(H, badgeTop + bh) + 60;

  return (
    <div className="wm">
      <style>{CSS}</style>

      <div className="wm-back" style={{ height: frameH }} aria-hidden>
        <svg width="300" height={frameH} viewBox={`0 0 300 ${frameH}`}>
          <Defs uid={`${rid}b`} />
          <Strand d={over} id={`${rid}ab`} front={false} w={sw} weave={`${rid}bwb`} textSize={0} />
          <Strand d={behind} id={`${rid}bb`} front={false} w={sw} weave={`${rid}bwb`} textSize={0} />
        </svg>
      </div>

      <div ref={cardRef} className="wm-card">
        {party ? (
          <div className="wm-conf" aria-hidden>
            {CONFETTI.map((c, i) => <i key={i} style={{ left: c.left, background: c.bg, animationDuration: c.dur, animationDelay: c.delay, transform: `rotate(${c.rot})` }} />)}
          </div>
        ) : null}
        <div className="wm-tw" aria-hidden>
          {STARS.map((t, i) => (
            <svg key={`s${i}`} className={t.mid ? 'mid' : undefined} viewBox="0 0 20 20" width={t.size} height={t.size}
              style={{ left: `${t.x}%`, top: `${t.y}%`, animationDuration: t.dur, animationDelay: t.delay, filter: `drop-shadow(0 0 4px ${t.color})` }}>
              <path d={STAR_PATH} fill={t.color} />
            </svg>
          ))}
          {DOTS.map((t, i) => (
            <i key={`d${i}`} className={t.mid ? 'mid' : undefined}
              style={{ left: `${t.x}%`, top: `${t.y}%`, width: t.size, height: t.size, background: t.color, boxShadow: `0 0 6px 1px ${t.color}`, animationDuration: t.dur, animationDelay: t.delay }} />
          ))}
        </div>
        <div className="wm-in">
          <div className={`wm-wheel${phase === 'spinning' ? ' fast' : ''}`} aria-hidden>
            <div className="wm-gold" />
            <div className="wm-rim" />
            {Array.from({ length: 16 }, (_, k) => (
              <span key={k} className={`wm-bulb${k % 2 ? ' odd' : ''}`} style={{ transform: `rotate(${k * 22.5}deg) translateY(calc(var(--ws) * -0.545))` }} />
            ))}
            <div className={`wm-face${phase === 'spinning' ? ' spin' : ''}`} style={{ transform: `rotate(${turn}deg)` }}>
              {SEGMENTS.map((_, i) => <span key={`v${i}`} className="wm-div" style={{ transform: `rotate(${i * 45}deg)` }} />)}
              {SEGMENTS.map((s, i) => (
                <div key={i} className="wm-lab" style={{ transform: `rotate(${22.5 + i * 45}deg) translateY(calc(var(--ws) * -0.34))` }}>
                  <span style={{ color: s.ink }}>
                    <b style={{ fontSize: `calc(var(--ws) * ${s.pct === 100 ? 0.074 : 0.084})` }}>{s.label}</b>
                    {s.pct !== 100 ? <i>OFF</i> : null}
                  </span>
                </div>
              ))}
            </div>
            <div className="wm-gloss" />
            <div className="wm-hubring" />
            <div className="wm-hub"><Logo src={logo} /></div>
            <svg className="wm-ptr" viewBox="0 0 50 62">
              <defs>
                <linearGradient id={`${rid}pg`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#FBEFC0" /><stop offset=".5" stopColor="#EED98A" /><stop offset="1" stopColor="#C9A23E" />
                </linearGradient>
              </defs>
              <path d="M25 60 L6 22 A21 21 0 1 1 44 22 Z" fill={`url(#${rid}pg)`} stroke="#8A5E14" strokeWidth="2" />
              <circle cx="25" cy="20" r="8" fill="#FFF8DC" stroke="#C9A23E" strokeWidth="2" />
            </svg>
          </div>

          <div ref={colRef} className="wm-col">
            <div className="wm-eye">
              <span className="wm-logo" aria-hidden><Logo src={logo} /></span>
              <p>Gift 15 · Harvard WorldMUN Riga 2027</p>
            </div>
            <h2 className={`wm-h${done ? ' wm-pop' : ''}`}>{title}</h2>
            {!done ? (
              <>
                <p className="wm-p">Spin for money off your Harvard WorldMUN 2027 ticket, 14 to 18 March in Riga, Latvia. See you in Riga!</p>
                <div style={{ marginTop: 6 }}>
                  <button type="button" className="wm-btn focus:outline-none" onClick={spin} disabled={phase !== 'ready' || !canSpin}>
                    {phase === 'spinning' ? 'Spinning...' : 'Spin'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="wm-p">It comes off your own ticket, whatever your role. Pay before 24 December to keep it.</p>
                <GiftStateBlock gift={gift} ended={ended} onClose={onClose} />
              </>
            )}
            <p ref={footRef} className="wm-foot">
              Ends 23:59 UTC on 24 December. One per person, for your own ticket only.{' '}
              <a href={`${ADVENT_TERMS_PATH}#gift-15`} target="_blank" rel="noopener" className="focus:outline-none">Terms</a>
            </p>
          </div>
        </div>
      </div>

      <div className="wm-front" style={{ height: frameH }} aria-hidden>
        <svg width="300" height={frameH} viewBox={`0 0 300 ${frameH}`}>
          <Defs uid={`${rid}f`} />
          <Strand d={toEdge} id={`${rid}bf`} front w={sw} weave={`${rid}fwf`} textSize={wide && !phone ? 10 : 8} />
          <Strand d={front} id={`${rid}af`} front w={sw} weave={`${rid}fwf`} textSize={wide && !phone ? 10 : 8} />
          <g transform={`translate(${cx},${cy - 8}) scale(${clipScale})`}>
            <ellipse cx="0" cy="-6" rx="13" ry="9" fill="none" stroke={`url(#${rid}fmt)`} strokeWidth="4" />
            <rect x="-5" y="2" width="10" height="9" rx="2" fill={`url(#${rid}fmt)`} stroke="#6E737B" strokeWidth=".8" />
            <path d="M -9 12 C -14 24, -12 40, 0 46 C 12 40, 14 24, 9 12 Z" fill={`url(#${rid}fmt)`} stroke="#6E737B" strokeWidth="1" />
            <path d="M -3 18 C -6 26, -5 34, 0 38" fill="none" stroke="rgba(255,255,255,.8)" strokeWidth="1.6" />
            <circle cx="0" cy="49" r="5" fill="none" stroke={`url(#${rid}fmt)`} strokeWidth="3" />
          </g>
        </svg>
        <div className="wm-badge" style={{ left: cx - 140, top: badgeTop, transform: `scale(${badgeScale}) rotate(11deg)`, transformOrigin: '50% 0' }}>
          <div>
            <span className="band" />
            <span className="sheen" />
            <div className="slot" />
            <div className="disc"><Logo src={logo} /></div>
            <div className="role">Delegate</div>
            <div className="spot">Your Spot Is Waiting</div>
            <div className="where">Harvard WorldMUN · Riga 2027</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What the discount did to this person's ticket, by the database's state. */
function GiftStateBlock({ gift, ended, onClose }: { gift: GiftAnswer; ended: boolean; onClose: () => void }) {
  if (gift.kind === 'loading') return null;
  // Past its end date the buttons that would spend it give way to one line (used, paid and covered keep their words).
  const spendable = gift.kind === 'failed' || !['used', 'paid', 'covered'].includes(gift.state);
  if (ended && spendable) return <p className="wm-p b">This discount ended on 24 December</p>;
  const apply = (
    <div style={{ marginTop: 6 }}>
      <Link className="wm-btn focus:outline-none" href={WORLDMUN_PATH} onClick={onClose}>Apply now</Link>
    </div>
  );
  if (gift.kind === 'failed') return apply;
  switch (gift.state) {
    case 'no_application':
      return (
        <>
          <p className="wm-p b">Apply to Harvard WorldMUN 2027 in Riga and your discount is already on your ticket.</p>
          {apply}
        </>
      );
    case 'applied':
      return (
        <>
          <div className="wm-row">
            <span className="l">Your ticket</span>
            {gift.wasCents !== null ? <s>{formatCents(gift.wasCents, gift.currency)}</s> : null}
            <b>{gift.priceCents === 0 ? 'Free' : formatCents(gift.priceCents, gift.currency)}</b>
          </div>
          <div style={{ marginTop: 6 }}>
            <Link className="wm-btn focus:outline-none" href={`${WORLDMUN_PATH}/pay`} onClick={onClose}>Pay now</Link>
          </div>
        </>
      );
    case 'used':
      return (
        <>
          <p className="wm-p b">You used it. See you in Riga!</p>
          <div style={{ marginTop: 6 }}>
            <Link className="wm-btn focus:outline-none" href={WORLDMUN_PATH} onClick={onClose}>Open WorldMUN</Link>
          </div>
        </>
      );
    case 'paid':
      return <p className="wm-p b">Your ticket was already paid, so there is nothing left to discount.</p>;
    case 'covered':
      return <p className="wm-p b">Your delegation already bought your ticket, so there is nothing to discount.</p>;
    default:
      return apply;
  }
}
