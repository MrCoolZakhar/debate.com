'use client';

// Every committee on one screen, never a scroll (Peter, 23 Dec 2026: "with 8
// committees you still need to scroll, all must be visible"). The grid is
// measured and the biggest picture that lets all of them fit is chosen, with
// the names on as many lines as they need. Below 1100px the page scrolls as a
// whole, so nothing is measured there and the page's own CSS decides.

import { useEffect, useRef, useState } from 'react';

export interface Fit { cols: number; size: number; font: number }

/** How wide a word is, in px, in the site's own font (only ever asked in the browser, once measured). */
let pen: CanvasRenderingContext2D | null = null;
const wordWidth = (word: string, font: number) => {
  pen ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!pen) return word.length * font * 0.65;
  const face = getComputedStyle(document.body).getPropertyValue('--font-brand').trim() || 'Inter';
  pen.font = `700 ${font}px ${face}, sans-serif`;
  return pen.measureText(word).width;
};

/** How many lines `name` needs in `width` px, and whether a word has to be broken to fit. */
function linesOf(name: string, font: number, width: number): { lines: number; broken: boolean } {
  let lines = 1, used = 0, broken = false;
  for (const word of name.split(/\s+/)) {
    const need = wordWidth(word, font), gap = used ? font * 0.28 : 0;
    if (used && used + gap + need > width) { lines++; used = need; } else used += gap + need;
    while (used > width) { lines++; used -= width; broken = true; }
  }
  return { lines, broken };
}

/** `ratio` is the picture's width over its height; `size` is the height chosen. */
export function fitGrid(names: string[], w: number, h: number, ratio: number, max: number): Fit | null {
  // A layout that breaks a word in half ("UNES CO") is only used when no other fits.
  let best: Fit | null = null, fallback: Fit | null = null;
  for (let cols = 1; cols <= names.length; cols++) {
    const rows = Math.ceil(names.length / cols);
    const cw = w / cols;
    const font = cw >= 120 ? 15 : cw >= 88 ? 13.5 : 12.5;
    // Each row is as tall as its own longest name, so one long name does not shrink every picture.
    let words = 0, broken = false;
    for (let r = 0; r < rows; r++) {
      const row = names.slice(r * cols, (r + 1) * cols).map(n => linesOf(n, font, cw - 3));
      words += Math.max(...row.map(x => x.lines)) * font * 1.2;
      broken = broken || row.some(x => x.broken);
    }
    const size = Math.floor(Math.min((cw - 10) / ratio, (h - words) / rows - font * 1.35 - 12, max));
    // Equal pictures: the wider layout, with fewer half-empty rows.
    if (size < 22) continue;
    if (broken) { if (!fallback || size >= fallback.size) fallback = { cols, size, font }; }
    else if (!best || size >= best.size) best = { cols, size, font };
  }
  return best ?? fallback;
}

export function useFitGrid(names: string[], ratio = 1, max = 104) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const some = names.length > 0;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox(window.innerWidth >= 1100 ? { w: el.clientWidth, h: el.clientHeight } : null);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [some]);
  return { ref, fit: box && some ? fitGrid(names, box.w, box.h, ratio, max) : null };
}
