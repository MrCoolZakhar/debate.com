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
  free_mun: 'Free MUN',
  gavel: 'Gavel',
  free_mun_year: 'MUNs for a year',
};

const REVEAL_AT = 0.55;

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

    const paint = () => {
      const r = box.getBoundingClientRect();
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

    const cleared = () => {
      const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
      let n = 0, total = 0;
      for (let i = 3; i < data.length; i += 64) { total++; if (data[i] === 0) n++; }
      return total ? n / total : 0;
    };
    const check = () => { if (!doneRef.current && cleared() > REVEAL_AT) finish(); };
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const scratch = (p: { x: number; y: number }) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 38;
      ctx.beginPath(); ctx.moveTo((last ?? p).x, (last ?? p).y); ctx.lineTo(p.x, p.y); ctx.stroke();
      last = p;
      if (++moves % 10 === 0) check();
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
    const onResize = () => { if (!touched && !doneRef.current) paint(); };

    paint();
    // Repaint once the pixel font is in, unless scratching has started.
    if (document.fonts?.load) {
      void document.fonts.load(`14px ${family}`).then(() => { if (alive && !touched && !doneRef.current) paint(); }).catch(() => {});
    }
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', onResize);
    return () => {
      alive = false;
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', onResize);
    };
  }, [cv, startedRevealed, finish]);

  const wins = revealed ? winningCells(draw) : [];

  return (
    <div className="av-card">
      <div className="av-card-head">
        <span className="av-px av-card-title">CHRISTMAS SCRATCH</span>
        <span className="av-card-door">Door {draw.day}</span>
      </div>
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
      <div className="av-card-foot">
        <span>Three of the same wins that prize</span>
        {!revealed && (
          <button type="button" className="av-link" onClick={finish}>Reveal all</button>
        )}
      </div>
    </div>
  );
}
