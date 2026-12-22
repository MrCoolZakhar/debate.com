// Gavelling Crisis map: screen grids, so marker comparisons only look at neighbours instead of every other piece.

/** Points by screen cell. `near` answers every point that could be within `cell` pixels, in the order they were added. */
export function createPointGrid(cell: number) {
  const size = Math.max(1, cell);
  const cells = new Map<string, number[]>();
  return {
    add(index: number, x: number, y: number): void {
      const key = `${Math.floor(x / size)},${Math.floor(y / size)}`;
      const list = cells.get(key);
      if (list) list.push(index); else cells.set(key, [index]);
    },
    near(x: number, y: number): number[] {
      const cx = Math.floor(x / size); const cy = Math.floor(y / size);
      const out: number[] = [];
      for (let i = cx - 1; i <= cx + 1; i++) {
        for (let j = cy - 1; j <= cy + 1; j++) {
          const list = cells.get(`${i},${j}`);
          if (list) for (const n of list) out.push(n);
        }
      }
      return out.sort((a, b) => a - b);
    },
  };
}

export interface GridBox { x1: number; y1: number; x2: number; y2: number }

/** A box wider or taller than this many cells is simply checked every time. */
const MAX_SPAN = 32;

/** Boxes by screen cell, for "does anything here overlap this box". */
export function createBoxGrid(cell = 64) {
  const cells = new Map<string, GridBox[]>();
  const large: GridBox[] = [];
  const span = (b: GridBox, pad: number) => ({
    i1: Math.floor((b.x1 - pad) / cell), i2: Math.floor((b.x2 + pad) / cell),
    j1: Math.floor((b.y1 - pad) / cell), j2: Math.floor((b.y2 + pad) / cell),
  });
  const hits = (a: GridBox, b: GridBox, pad: number) => a.x1 < b.x2 + pad && a.x2 + pad > b.x1 && a.y1 < b.y2 + pad && a.y2 + pad > b.y1;
  const all: GridBox[] = [];
  return {
    add(b: GridBox): void {
      all.push(b);
      const s = span(b, 0);
      if (s.i2 - s.i1 > MAX_SPAN || s.j2 - s.j1 > MAX_SPAN) { large.push(b); return; }
      for (let i = s.i1; i <= s.i2; i++) {
        for (let j = s.j1; j <= s.j2; j++) {
          const key = `${i},${j}`;
          const list = cells.get(key);
          if (list) list.push(b); else cells.set(key, [b]);
        }
      }
    },
    /** True when a box already added (other than `skip`) overlaps `q` within `pad` pixels. */
    overlaps(q: GridBox, pad = 2, skip?: GridBox): boolean {
      const test = (o: GridBox) => o !== skip && hits(q, o, pad);
      const s = span(q, pad);
      if (s.i2 - s.i1 > MAX_SPAN || s.j2 - s.j1 > MAX_SPAN) return all.some(test);
      if (large.some(test)) return true;
      for (let i = s.i1; i <= s.i2; i++) {
        for (let j = s.j1; j <= s.j2; j++) {
          if (cells.get(`${i},${j}`)?.some(test)) return true;
        }
      }
      return false;
    },
  };
}
