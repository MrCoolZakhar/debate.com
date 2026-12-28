// Gavelling Crisis: how big the portraits on the Characters page are. Everyone is the same size, whatever their cabinet (Peter,
// 28 Dec 2026: "I don't think anybody's more important than the others"): the biggest size at which every cabinet fits the window.

import { useEffect, useState, type RefObject } from 'react';

const FIGURE = { max: 172, min: 92, plain: 104, phone: 96 };
const GAP = 14;
/** Room beside and under a portrait: its name, title and who plays it. Three fit beside each other on a phone. */
export const cellW = (f: number) => (f <= FIGURE.phone ? f + 10 : Math.max(116, f + 14));
const cellH = (f: number) => f + (f > 130 ? 106 : 100);
const HEAD = 66;
const PAD_W = 24;
const PAD_H = 44;

/** The share of the width each cabinet gets: by its number of people, but never more than 1.7 times the smallest. */
export const cabinetShares = (counts: number[]) => { const low = Math.max(3, Math.min(...counts)); return counts.map((n) => Math.min(1.7, Math.max(3, n) / low)); };

/** `fits` is false when the cabinets are too many, too full or the window too small: then the plain size, and the page or the card scrolls. */
export function useFigureSize(box: RefObject<HTMLElement | null>, countsKey: string, heightLeft: number): { size: number; wide: boolean } {
  const [out, setOut] = useState<{ size: number; wide: boolean }>({ size: FIGURE.plain, wide: false });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const counts = countsKey.split(',').map(Number);
    const measure = () => {
      const W = el.clientWidth; const H = window.innerHeight - heightLeft;
      const wide = window.innerWidth >= 1024 && counts.length <= 3 && window.innerHeight >= 620;
      let size = W < 520 ? FIGURE.phone : FIGURE.plain;
      if (wide) {
        const shares = cabinetShares(counts); const sum = shares.reduce((a, b) => a + b, 0);
        const widths = shares.map((s) => ((W - GAP * (counts.length - 1)) * s) / sum - PAD_W);
        for (let f = FIGURE.max; f >= FIGURE.min; f -= 4) {
          if (counts.every((n, i) => Math.ceil(n / Math.max(1, Math.floor(widths[i] / cellW(f)))) * cellH(f) + HEAD + PAD_H <= H)) { size = f; break; }
        }
      }
      setOut((prev) => (prev.size === size && prev.wide === wide ? prev : { size, wide }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [box, countsKey, heightLeft]);
  return out;
}
