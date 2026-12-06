'use client';

// The shared frame of advent gifts 8, 10 and 18 (design canvas "Advent Gifts 8 to 20", approved 6 Dec 2026).
// Drawn inside AdventDialog's card stage under "Back to the calendar": the header centred near the top (a
// pixel eyebrow, a big title ending in one Playfair italic accent word), then a two-column grid filling the
// rest, the visual left and the text right, stacking under 760 px. Plus the countdown box gifts 10 and 18
// share. Never odds, limits or counts (owner rule). CSS only, no images.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { GoldWord } from '@/components/BrandHeading';
import { ADVENT_TERMS_PATH, type GiftWindow } from '@/lib/advent';

export const GIFT_FRAME_CSS = `
.gf{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:20px;overflow:hidden;padding:30px 30px 24px;box-shadow:0 20px 44px rgba(0,0,0,.5)}
.gf-deco{position:absolute;inset:0;pointer-events:none;z-index:0}
.gf-head{position:relative;z-index:1;flex:none;text-align:center}
.gf-eyebrow{margin:0;font-size:10px;letter-spacing:2px}
.gf-title{margin:6px 0 0;font-size:58px;font-weight:800;line-height:1.02;letter-spacing:-1px}
.gf-body{position:relative;z-index:1;flex:1 1 auto;min-height:0;display:grid;grid-template-columns:470px minmax(0,450px);gap:40px;align-items:center;justify-content:center;padding-top:16px}
.gf-visual{display:flex;align-items:center;justify-content:center;min-width:0}
.gf-text{display:flex;flex-direction:column;gap:16px;max-width:450px;min-width:0}
.gf-text .av-px{margin:0;font-size:9px;letter-spacing:1px}
.gf-h{margin:0;font-size:34px;font-weight:800;line-height:1.1}
.gf-p{margin:0;font-size:17px;line-height:1.55}
.gf-small{margin:0;font-size:13px;line-height:1.45}
.gf-terms{font-size:12px;font-weight:700;text-decoration:underline;text-underline-offset:3px;color:inherit;align-self:flex-start}
.gf-btns{display:flex;flex-wrap:wrap;gap:12px}
.gf-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:52px;padding:0 24px;border:0;border-radius:12px;font:800 16px var(--font-brand),Inter,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
.gf-btn.ghost{background:transparent}
.gf-float{animation:gfFloat 3.2s ease-in-out infinite}
/* The opening moment (prompt 42): plays over the card's own background on a first open, then the card fades in. */
.gf-intro{position:absolute;inset:0;z-index:5;background:inherit;overflow:hidden;pointer-events:none}
.gf-intro-name{position:absolute;left:0;right:0;top:16%;text-align:center;z-index:2}
.gf-intro-name .av-px{margin:0;font-size:10px;letter-spacing:2px}
.gf-intro-name b{display:block;margin-top:8px;font-size:48px;font-weight:800;line-height:1.05;letter-spacing:-1px}
.gf-introing>.gf-head,.gf-introing>.gf-body,.gf-introing.no-deco>.gf-deco{visibility:hidden}
.gf-entered>.gf-head,.gf-entered>.gf-body{animation:gfEnter 200ms ease-out both}
@keyframes gfEnter{from{opacity:0}to{opacity:1}}
@keyframes gfFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.gf-count{display:flex;flex-direction:column;gap:4px;align-self:flex-start;border-radius:12px;padding:10px 16px}
.gf-count .av-px{font-size:9px}
.gf-count b{font-size:26px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1.1}
@media (max-width:759px){
  .gf{padding:16px 14px 18px;overflow-y:auto;overscroll-behavior:contain}
  .gf-eyebrow{font-size:10px;letter-spacing:1px}
  .gf-title{font-size:34px}
  .gf-body{display:flex;flex-direction:column;align-items:stretch;gap:16px;flex:none}
  .gf-panel{border-radius:16px;padding:16px}
  .gf-h{font-size:24px}
  .gf-p{font-size:15px}
  .gf-btn{flex:1 1 auto}
}
@media (max-width:759px){.gf-intro-name b{font-size:32px}}
@media (prefers-reduced-motion:reduce){.gf-float{animation:none}.gf-entered>.gf-head,.gf-entered>.gf-body{animation:none}}
`;

const INTRO_MS = 1600;
const INTRO_STILL_MS = 400;

export function GiftFrame({
  background, ink, eyebrow, eyebrowColor, title, accent, accentColor, deco, visual, children, panelStyle,
  cols = { visual: 470, text: 450 }, className, intro, introName, keepDecoInIntro = false,
}: {
  background: string;
  ink: string;
  eyebrow: string;
  eyebrowColor: string;
  title: string;
  accent: string;
  accentColor: string;
  /** Painted behind the content (ribbons, paper pattern). */
  deco?: ReactNode;
  visual: ReactNode;
  children: ReactNode;
  /** The text column's background when it stacks on a phone (a solid panel, as on the phone board). */
  panelStyle?: CSSProperties;
  /** The two columns' widths: the visual, and the text's maximum. */
  cols?: { visual: number; text: number };
  className?: string;
  /** The opening moment, played once over the card's background before the card shows (null: no moment). */
  intro?: ReactNode | null;
  /** The gift's name shown in the middle while the moment plays. */
  introName?: { eyebrow: string; name: string };
  /** Keep the card's painted decoration (ribbons, paper) visible during the moment. */
  keepDecoInIntro?: boolean;
}) {
  const [phase, setPhase] = useState<'intro' | 'entered' | 'plain'>(() => (intro ? 'intro' : 'plain'));
  useEffect(() => {
    if (phase !== 'intro') return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setPhase('entered'), still ? INTRO_STILL_MS : INTRO_MS);
    return () => window.clearTimeout(t);
  }, [phase]);
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rootClass = ['gf', className, phase === 'intro' ? 'gf-introing' : '', phase === 'intro' && !keepDecoInIntro ? 'no-deco' : '', phase === 'entered' ? 'gf-entered' : ''].filter(Boolean).join(' ');
  return (
    <div className={rootClass} style={{ background, color: ink }}>
      <style>{GIFT_FRAME_CSS}</style>
      {phase === 'intro' ? (
        <div className="gf-intro" aria-hidden>
          {introName ? (
            <div className="gf-intro-name">
              <p className="av-px" style={{ color: eyebrowColor }}>{introName.eyebrow}</p>
              <b style={{ color: ink }}>{introName.name}</b>
            </div>
          ) : null}
          {still ? null : intro}
        </div>
      ) : null}
      {deco ? <div className="gf-deco" aria-hidden>{deco}</div> : null}
      <div className="gf-head">
        <p className="av-px gf-eyebrow" style={{ color: eyebrowColor }}>{eyebrow}</p>
        <h2 className="gf-title" style={{ color: ink }}>{title} <GoldWord tone="dark" style={{ color: accentColor }}>{accent}</GoldWord></h2>
      </div>
      <div className="gf-body" style={{ gridTemplateColumns: `${cols.visual}px minmax(0, ${cols.text}px)` }}>
        <div className="gf-visual">{visual}</div>
        <div className="gf-text gf-panel-host" style={{ maxWidth: cols.text }}>
          <style>{`@media (max-width:759px){.gf-panel-host{${panelCss(panelStyle)}}}`}</style>
          {children}
        </div>
      </div>
    </div>
  );
}

function panelCss(s?: CSSProperties): string {
  if (!s) return '';
  return Object.entries(s).map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${String(v)}`).join(';') + ';border-radius:16px;padding:16px';
}

export function TermsLine({ id }: { id: string }) {
  return <Link className="gf-terms" href={`${ADVENT_TERMS_PATH}#${id}`} target="_blank" rel="noopener">Terms and conditions</Link>;
}

function two(n: number) { return String(n).padStart(2, '0'); }

/** A box counting down to the gift's day: STARTS IN before it, ENDS IN during it, "This day has ended" after. */
export function GiftCountdown({ window: w, accent, box, ring, ink }: { window: GiftWindow; accent: string; box: string; ring: string; ink: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const start = Date.parse(w.startsAt);
  const end = Date.parse(w.endsAt);
  const style: CSSProperties = { background: box, boxShadow: `inset 0 0 0 1.5px ${ring}`, color: ink };
  if (Number.isFinite(end) && now >= end) {
    return <div className="gf-count" style={style}><b style={{ fontSize: 18 }}>This day has ended</b></div>;
  }
  const before = Number.isFinite(start) && now < start;
  const left = Math.max(0, Math.floor(((before ? start : end) - now) / 1000));
  return (
    <div className="gf-count" style={style} role="timer">
      <span className="av-px" style={{ color: accent }}>{before ? 'STARTS IN' : 'ENDS IN'}</span>
      <b>{two(Math.floor(left / 3600))}:{two(Math.floor((left % 3600) / 60))}:{two(left % 60)}</b>
    </div>
  );
}
