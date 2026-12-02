'use client';

// The advent scratch card: six squares under a festive foil. The squares come from
// the database draw (src/lib/advent.ts); scratching only reveals them. Canvas only,
// no React state per frame. Styles are in AdventDialog's style block (.av-card*).

import { useCallback, useEffect, useRef, useState } from 'react';
import PixelIcon from './PixelIcon';
import { winningCells, type AdventDraw, type AdventSymbol } from '@/lib/advent';

const SHORT: Record<AdventSymbol, string> = {
  credit_1: '1 credit',
  credits_3: '3 credits',
  unlimited_month: 'Unlimited',
  voucher_10: '$10 voucher',
  voucher_50: '$50 voucher',
  gavel: 'Gavel',
  free_mun_year: 'MUNs for a year',
};

/** Owner, 1 Dec 2026: the card shows what you got once EVERY square is clearly scratched:
 *  at least this share of the middle of each square (its picture and name) cleared. */
const SQUARE_CLEAR_AT = 0.6;
/** The middle of a square that counts, as a share of its width and height. */
const SQUARE_CORE = 0.7;
/** The coin's scratch, in CSS pixels: small and centred on the pointer (the coin cursor's hotspot). */
const BRUSH_R = 11;

export default function ScratchCard({ draw, revealed, onReveal }: {
  draw: AdventDraw;
  revealed: boolean;
  onReveal: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const coinRef = useRef<HTMLDivElement>(null);
  // State, not a ref: the dialog mounts inside a Portal a tick after the first commit.
  const [cv, setCv] = useState<HTMLCanvasElement | null>(null);
  const [startedRevealed] = useState(revealed);
  const revealRef = useRef(onReveal);
  useEffect(() => { revealRef.current = onReveal; }, [onReveal]);
  const doneRef = useRef(revealed);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    revealRef.current();
  }, []);

  useEffect(() => {
    if (startedRevealed) return undefined;
    const box = boxRef.current, coin = coinRef.current;
    if (!cv || !box) return undefined;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return undefined;
    const dpr = window.devicePixelRatio || 1;
    let down = false, last: { x: number; y: number } | null = null, moves = 0, touched = false, alive = true;
    const family = getComputedStyle(box).getPropertyValue('--font-pixel').trim() || 'monospace';

    // Layout size, never getBoundingClientRect: the card is still flying out (scaled) when it mounts.
    const size = () => ({ width: box.clientWidth, height: box.clientHeight });
    const paint = () => {
      const r = size();
      cv.width = Math.max(1, Math.round(r.width * dpr));
      cv.height = Math.max(1, Math.round(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(0, 0, r.width, r.height);
      g.addColorStop(0, '#C9D1D8'); g.addColorStop(0.25, '#F4F7F9'); g.addColorStop(0.5, '#B4BEC7');
      g.addColorStop(0.75, '#EEF2F5'); g.addColorStop(1, '#A3AEB8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, r.width, r.height);
      // Candy-cane stripes.
      ctx.save();
      ctx.strokeStyle = 'rgba(179,38,43,0.16)'; ctx.lineWidth = 12;
      for (let x = -r.height; x < r.width + r.height; x += 34) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + r.height, r.height); ctx.stroke();
      }
      ctx.restore();
      // Pixel snowflakes and glitter.
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
        ctx.fillRect(Math.floor(Math.random() * r.width), Math.floor(Math.random() * r.height), 2, 2);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let x = 22; x < r.width; x += 70) {
        for (let y = 18; y < r.height; y += 54) {
          const ox = x + ((y / 54) % 2 ? 35 : 0);
          ctx.fillRect(ox - 1, y - 5, 2, 10); ctx.fillRect(ox - 5, y - 1, 10, 2);
          ctx.fillRect(ox - 3, y - 3, 2, 2); ctx.fillRect(ox + 1, y - 3, 2, 2);
          ctx.fillRect(ox - 3, y + 1, 2, 2); ctx.fillRect(ox + 1, y + 1, 2, 2);
        }
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const label = 'SCRATCH HERE';
      ctx.font = `14px ${family}`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(28,20,16,0.82)';
      ctx.fillRect(r.width / 2 - tw / 2 - 12, r.height / 2 - 16, tw + 24, 32);
      ctx.fillStyle = '#EED98A';
      ctx.fillText(label, r.width / 2, r.height / 2 + 1);
    };

    // Every square's middle, in canvas pixels. offsetLeft / offsetTop are layout values
    // (relative to the wrap), so the fly-in transform never skews them.
    const squares = () => Array.from(box.querySelectorAll<HTMLElement>('.av-cell')).map((el) => {
      const w = el.offsetWidth * SQUARE_CORE, h = el.offsetHeight * SQUARE_CORE;
      const x = el.offsetLeft + (el.offsetWidth - w) / 2, y = el.offsetTop + (el.offsetHeight - h) / 2;
      return { x: Math.round(x * dpr), y: Math.round(y * dpr), w: Math.round(w * dpr), h: Math.round(h * dpr) };
    });
    const allSquaresScratched = () => {
      const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
      const rects = squares();
      if (rects.length === 0) return false;
      const step = Math.max(2, Math.round(3 * dpr));
      return rects.every((q) => {
        let n = 0, total = 0;
        for (let yy = q.y; yy < q.y + q.h && yy < cv.height; yy += step) {
          for (let xx = q.x; xx < q.x + q.w && xx < cv.width; xx += step) {
            total++;
            if (data[(yy * cv.width + xx) * 4 + 3] < 40) n++;
          }
        }
        return total > 0 && n / total >= SQUARE_CLEAR_AT;
      });
    };
    const check = () => { if (!doneRef.current && allSquaresScratched()) finish(); };
    // Pointer to canvas space: the rect may be scaled by a transform, the drawing never is.
    const pos = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const sx = r.width ? cv.clientWidth / r.width : 1, sy = r.height ? cv.clientHeight / r.height : 1;
      return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
    };
    // A coin edge, not a round brush: small stamps with a ragged rim along the stroke.
    const stamp = (x: number, y: number) => {
      ctx.beginPath(); ctx.arc(x, y, BRUSH_R, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2, d = BRUSH_R * (0.7 + Math.random() * 0.45);
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + Math.random() * 2.2, 0, Math.PI * 2); ctx.fill();
      }
    };
    const scratch = (p: { x: number; y: number }) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      const from = last ?? p;
      const dist = Math.hypot(p.x - from.x, p.y - from.y);
      const steps = Math.max(1, Math.ceil(dist / 3));
      for (let i = 1; i <= steps; i++) stamp(from.x + ((p.x - from.x) * i) / steps, from.y + ((p.y - from.y) * i) / steps);
      last = p;
      if (++moves % 8 === 0) check();
    };
    const onDown = (e: PointerEvent) => {
      if (doneRef.current) return;
      touched = true; coin?.classList.add('off');
      down = true; last = null;
      try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
      scratch(pos(e));
    };
    const onMove = (e: PointerEvent) => { if (down && !doneRef.current) scratch(pos(e)); };
    const onUp = () => { if (!down) return; down = false; last = null; check(); };
    const ro = new ResizeObserver(() => { if (!touched && !doneRef.current) paint(); });

    paint();
    // Repaint once the pixel font is in, unless scratching has started.
    if (document.fonts?.load) {
      void document.fonts.load(`14px ${family}`).then(() => { if (alive && !touched && !doneRef.current) paint(); }).catch(() => {});
    }
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    ro.observe(box);
    return () => {
      ro.disconnect();
      alive = false;
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [cv, startedRevealed, finish]);

  const wins = revealed ? winningCells(draw) : [];

  const serial = `No. 2026-12-${String(draw.day).padStart(2, '0')}`;

  return (
    <div className="av-ticket-wrap">
      <div className="av-card">
        <div className="av-card-top">
          <span className="av-px">GAVELLING</span>
          <span className="av-px">{serial}</span>
        </div>
        <h3 className="av-px av-card-title">SCRATCH CARD</h3>
        <p className="av-card-sub">Find three of the same to win that prize</p>
        <div className="av-cells-frame">
          <div className="av-cells-wrap" ref={boxRef}>
            <div className="av-cells" aria-hidden={!revealed}>
              {draw.cells.map((c, i) => (
                <div key={i} className={`av-cell${wins.includes(i) ? ' win' : ''}${revealed && wins.length && !wins.includes(i) ? ' dim' : ''}`}>
                  <PixelIcon kind={c} size={46} />
                  <span>{SHORT[c]}</span>
                </div>
              ))}
            </div>
            {!startedRevealed && (
              <>
                <div className={`av-coin${revealed ? ' off' : ''}`} ref={coinRef} aria-hidden>
                  <PixelIcon kind="credit_1" size={36} />
                </div>
                <canvas
                  ref={setCv}
                  className={`av-foil${revealed ? ' gone' : ''}`}
                  aria-label="Scratch the foil to reveal your six squares"
                />
              </>
            )}
          </div>
        </div>
        <div className="av-card-foot">
          <span>Door {draw.day} · {draw.day} December 2026</span>
          {!revealed && (
            <button type="button" className="av-link" onClick={finish}>Reveal all</button>
          )}
        </div>
      </div>
    </div>
  );
}
