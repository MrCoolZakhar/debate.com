'use client';

// Every committee on one screen, never a scroll (Peter, 23 Dec 2026: "with 8
// committees you still need to scroll, all must be visible"). The grid is
// measured and the biggest picture that lets all of them fit is chosen, with
// the names on as many lines as they need. Below 1100px the page scrolls as a
// whole, so nothing is measured there and the page's own CSS decides.

import { useEffect, useRef, useState } from 'react';

export interface Fit { cols: number; size: number; font: number }

/** How many lines `name` needs in `width` px (Inter 700 is about 0.58em a letter). */
function linesOf(name: string, font: number, width: number): number {
  const room = Math.max(3, Math.floor(width / (font * 0.58)));
  let lines = 1, used = 0;
  for (const word of name.split(/\s+/)) {
    const need = word.length + (used ? 1 : 0);
    if (used && used + need > room) { lines++; used = word.length; } else used += need;
    while (used > room) { lines++; used -= room; }
  }
  return lines;
}

/** `ratio` is the picture's width over its height; `size` is the height chosen. */
export function fitGrid(names: string[], w: number, h: number, ratio: number, max: number): Fit | null {
  let best: Fit | null = null;
  for (let cols = 1; cols <= names.length; cols++) {
    const rows = Math.ceil(names.length / cols);
    const cw = w / cols;
    const font = cw >= 120 ? 15 : cw >= 88 ? 13.5 : 12.5;
    // Each row is as tall as its own longest name, so one long name does not shrink every picture.
    let words = 0;
    for (let r = 0; r < rows; r++) words += Math.max(...names.slice(r * cols, (r + 1) * cols).map(n => linesOf(n, font, cw - 6))) * font * 1.2;
    const size = Math.floor(Math.min((cw - 10) / ratio, (h - words) / rows - font * 1.35 - 12, max));
    // Equal pictures: the wider layout, with fewer half-empty rows.
    if (size >= 22 && (!best || size >= best.size)) best = { cols, size, font };
  }
  return best;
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
