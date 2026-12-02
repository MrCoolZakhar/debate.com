// Pixel-art prize icons for the advent calendar (MUNillion's pixel feel, drawn as SVG
// rectangles so they stay sharp at any size). One letter per pixel, '.' is empty.

import type { ReactNode } from 'react';
import type { AdventSymbol } from '@/lib/advent';

const PALETTE: Record<string, string> = {
  K: '#1C1410', G: '#EED98A', D: '#B8952E', Y: '#FFF6CF', W: '#FBF7EC',
  R: '#B3262B', F: '#1B3828', f: '#3F8A5A', S: '#C9D3DC', B: '#8A5A33', b: '#5A3420',
};

type IconKind = AdventSymbol | 'snow';

const MAPS: Record<IconKind, string[]> = {
  credit_1: [
    '...KKKKKK...',
    '..KGGGGGGK..',
    '.KGYGGKGGDK.',
    'KGYGGKKGGGDK',
    'KGGGGGKGGGDK',
    'KGGGGGKGGGDK',
    'KGGGGGKGGGDK',
    'KGGGGGKGGGDK',
    'KGGGGKKKGGDK',
    '.KGGGGGGGDK.',
    '..KDDDDDDK..',
    '...KKKKKK...',
  ],
  credits_3: [
    '..KKKKKKKK..',
    '.KYGGGGGGGK.',
    '.KDDDDDDDDK.',
    '.KKKKKKKKKK.',
    '.KYGGGGGGGK.',
    '.KDDDDDDDDK.',
    '.KKKKKKKKKK.',
    '.KYGGGGGGGK.',
    '.KGGGGGGGGK.',
    '.KDDDDDDDDK.',
    '..KKKKKKKK..',
    '............',
  ],
  unlimited_month: [
    '............',
    '............',
    '............',
    '.KKK....KKK.',
    'KfffK..KfffK',
    'KfK.fKKf.KfK',
    'KfK..ff..KfK',
    'KfK.fKKf.KfK',
    'KfffK..KfffK',
    '.KKK....KKK.',
    '............',
    '............',
  ],
  voucher_10: [
    '............',
    'KKKKKKKKKKKK',
    'KffffffffffK',
    'KffffWfffffK',
    'KfffWWWffffK',
    'KfffWffffffK',
    'KfffWWWffffK',
    'KfffffWffffK',
    'KfffWWWffffK',
    'KffffWfffffK',
    'KFFFFFFFFFFK',
    'KKKKKKKKKKKK',
  ],
  voucher_50: [
    '.KKKKKKKKKK.',
    '.KDDDDDDDDK.',
    'KKKKKKKKKKKK',
    'KGGGGKGGGGGK',
    'KGGGKKKGGGGK',
    'KGGGKGGGGGGK',
    'KGGGKKKGGGGK',
    'KGGGGGKGGGGK',
    'KGGGKKKGGGGK',
    'KGGGGKGGGGGK',
    'KDDDDDDDDDDK',
    'KKKKKKKKKKKK',
  ],
  gavel: [
    '.KKKKKKK....',
    'KBBBBBBBK...',
    'KSSSSSSSK...',
    'KBBYBBBBK...',
    'KBBBBBBBK...',
    'KSSSSSSSK...',
    '.KKKKbbKK...',
    '.....KbbK...',
    '......KbbK..',
    '.......KbbK.',
    '........KbbK',
    '.........KK.',
  ],
  free_mun_year: [
    '.KK......KK.',
    'KKKKKKKKKKKK',
    'KRRRRRRRRRRK',
    'KRRRRRRRRRRK',
    'KKKKKKKKKKKK',
    'KWWWWGGWWWWK',
    'KWWWGGGGWWWK',
    'KWGGGGGGGGWK',
    'KWWGGGGGGWWK',
    'KWWGGWWGGWWK',
    'KWWWWWWWWWWK',
    'KKKKKKKKKKKK',
  ],
  snow: [
    '...W...',
    '.W.W.W.',
    '..WWW..',
    'WWWWWWW',
    '..WWW..',
    '.W.W.W.',
    '...W...',
  ],
};

export default function PixelIcon({ kind, size = 48, title }: { kind: IconKind; size?: number; title?: string }) {
  const rows = MAPS[kind];
  const h = rows.length;
  const w = rows[0].length;
  const rects: ReactNode[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = PALETTE[row[x]];
      if (c) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={c} />);
    }
  });
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ display: 'block', imageRendering: 'pixelated' }}
    >
      {rects}
    </svg>
  );
}
