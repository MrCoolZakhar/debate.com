'use client';

// The shared frame of advent gifts 8, 10 and 18 (design canvas "Advent Gifts 8 to 20", approved 6 Dec 2026).
// Drawn inside AdventDialog's card stage under "Back to the calendar": the header centred near the top (a
// pixel eyebrow, a big title ending in one Playfair italic accent word), then a two-column grid filling the
// rest, the visual left and the text right, stacking under 760 px. Plus the countdown box gifts 10 and 18
// share. Never odds, limits or counts (owner rule). CSS only, no images.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Link from '@/app/conferences/IntentLink';
import { GoldWord } from '@/components/BrandHeading';
import { ADVENT_TERMS_PATH, type GiftWindow } from '@/lib/advent';

export const GIFT_FRAME_CSS = `
.gf{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:20px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent;padding:30px 30px 24px;box-shadow:0 20px 44px rgba(0,0,0,.5)}
/* A card taller than the window scrolls inside the dialog (prompt 47): the body keeps its content height. */
.gf::-webkit-scrollbar{width:6px}
.gf::-webkit-scrollbar-thumb{background:rgba(255,255,255,.35);border-radius:3px}
.gf-deco{position:absolute;inset:0;pointer-events:none;z-index:0}
.gf-head{position:relative;z-index:1;flex:none;text-align:center}
.gf-eyebrow{margin:0;font-size:10px;letter-spacing:2px}
.gf-title{margin:6px 0 0;font-size:58px;font-weight:800;line-height:1.02;letter-spacing:-1px}
.gf-body{position:relative;z-index:1;flex:1 0 auto;display:grid;grid-template-columns:470px minmax(0,450px);gap:40px;align-items:center;justify-content:center;padding-top:16px}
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
/* The card fades in over 200 ms as it opens. */
.gf>.gf-head,.gf>.gf-body{animation:gfEnter 200ms ease-out both}
@keyframes gfEnter{from{opacity:0}to{opacity:1}}
@keyframes gfFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.gf-count{display:flex;flex-direction:column;gap:4px;align-self:flex-start;border-radius:12px;padding:10px 16px}
.gf-count .av-px{font-size:9px}
.gf-count b{font-size:26px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1.1}
.gf-count-inline{display:inline-flex;align-items:center;gap:14px;align-self:flex-start;border-radius:12px;padding:12px 16px;white-space:nowrap}
.gf-count-inline .av-px{font-size:11px;letter-spacing:1px}
.gf-count-inline b{font-size:26px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1.1}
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
@media (prefers-reduced-motion:reduce){.gf-float{animation:none}.gf>.gf-head,.gf>.gf-body{animation:none}}
`;

export function GiftFrame({
  background, ink, eyebrow, eyebrowColor, title, accent, accentColor, deco, visual, children, panelStyle,
  cols = { visual: 470, text: 450 }, className,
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
}) {
  return (
    <div className={className ? `gf ${className}` : 'gf'} style={{ background, color: ink }}>
      <style>{GIFT_FRAME_CSS}</style>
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

/** More than a day left: "7 days 7 hours", "1 day 3 hours". */
function daysHours(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  return `${d} ${d === 1 ? 'day' : 'days'} ${h} ${h === 1 ? 'hour' : 'hours'}`;
}

/** The inline countdown's value: "10d 17:42:09", or just "17:42:09" under a day. */
function daysClock(left: number): string {
  const d = Math.floor(left / 86_400);
  const rest = left % 86_400;
  const hms = `${two(Math.floor(rest / 3600))}:${two(Math.floor((rest % 3600) / 60))}:${two(rest % 60)}`;
  return d > 0 ? `${d}d ${hms}` : hms;
}

/**
 * A box counting down to the gift's day: STARTS IN before it, ENDS IN during it, "This day has ended" after.
 * layout "inline" (gift 14 only, prompt 48): the label and the value side by side on one line, "10d 17:42:09".
 */
export function GiftCountdown({ window: w, accent, box, ring, ink, layout = 'box' }: { window: GiftWindow; accent: string; box: string; ring: string; ink: string; layout?: 'box' | 'inline' }) {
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
  if (layout === 'inline') {
    return (
      <div className="gf-count-inline" style={style} role="timer">
        <span className="av-px" style={{ color: accent }}>{before ? 'STARTS IN' : 'ENDS IN'}</span>
        <b>{daysClock(left)}</b>
      </div>
    );
  }
  return (
    <div className="gf-count" style={style} role="timer">
      <span className="av-px" style={{ color: accent }}>{before ? 'STARTS IN' : 'ENDS IN'}</span>
      <b>{left >= 86_400 ? daysHours(left) : `${two(Math.floor(left / 3600))}:${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`}</b>
    </div>
  );
}
