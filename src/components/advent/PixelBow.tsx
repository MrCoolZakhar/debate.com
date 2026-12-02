// The advent doors' pixel art (prompt 17, Christian, 2 Dec 2026): crisp-edged
// SVGs drawn from text grids. PixelBow draws the bows ('bow' on every door,
// 'big' on door 24, 'infinity' on door 18); PixelArt draws any other grid with
// its own palette (door 6's price tag, door 10's wax seal, door 24's holly, the
// sparkles). '.' is an empty cell.

import type { CSSProperties } from 'react';

const BOWS = {
  bow: [
    'AA...AA',
    'AAA.AAA',
    'AABBBAA',
    'AAA.AAA',
    '..A.A..',
    '.A...A.',
  ],
  big: [
    'AA......AA',
    'AAA....AAA',
    'AAAA..AAAA',
    'AABAABBAAA',
    'AAAABBAAAA',
    'AABAABBAAA',
    '..A.BB.A..',
    '.A..BB..A.',
    'A........A',
  ],
  infinity: [
    '.AA...AA.',
    'A..A.A..A',
    'A...B...A',
    'A..A.A..A',
    '.AA...AA.',
  ],
} as const;

export type BowShape = keyof typeof BOWS;

export function PixelArt({ grid, palette, scale, className, style }: {
  grid: readonly string[];
  palette: Record<string, string>;
  scale: number;
  className?: string;
  style?: CSSProperties;
}) {
  const w = Math.max(...grid.map((r) => r.length));
  const h = grid.length;
  const cells: { x: number; y: number; c: string }[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const c = palette[row[x]];
      if (c) cells.push({ x, y, c });
    }
  });
  return (
    <svg
      className={className}
      style={style}
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden
      focusable="false"
    >
      {cells.map((p) => <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} />)}
    </svg>
  );
}

export default function PixelBow({ shape = 'bow', a, b, scale = 2, className, style }: {
  shape?: BowShape;
  a: string;
  b: string;
  scale?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return <PixelArt grid={BOWS[shape]} palette={{ A: a, B: b }} scale={scale} className={className} style={style} />;
}
