// The special advent doors (prompt 17, Christian, 2 Dec 2026, the "Advent
// Calendar Doors" canvas). Each special day is wrapped as its own present that
// hints at that day's gift: no words and no picture before its day, only the
// wrapping, the ribbons, the bow and the number. Regular days share one calm look
// (REGULAR, by day % 3). The doors never change look during the month.

import type { BowShape } from './PixelBow';

/** v: 12px vertical; v2: two 10px verticals at 25% and 75%; h: 12px horizontal;
 *  V / H: 26px; tv / th: the thin 5px ones; tape: crisis tape. */
export type Ribbon = 'v' | 'v2' | 'h' | 'V' | 'H' | 'tv' | 'th' | 'tape';
export type Extra = 'priceTag' | 'waxSeal' | 'sheen' | 'holly';

export interface DoorWrap {
  /** The face background (any CSS background). */
  bg: string;
  /** The inside of the door: a darker shade of the face, #10241A for patterned wraps. */
  inside: string;
  ribbons: Ribbon[];
  ribbon?: string;
  bow?: { shape: BowShape; a: string; b: string };
  extras?: Extra[];
  /** Pixel sparkles: [left %, top %] each. */
  sparkles?: [number, number][];
  sparkle?: string;
  num: string;
  /** The number box: dark behind it, or light on the pale wraps. */
  light?: boolean;
}

/** Regular doors (2, 3, 7, 9, 11, 12, 13, 17, 19, 20, 21), by day % 3: face, inside, number. */
export const REGULAR: Record<number, [string, string, string]> = {
  0: ['#9E2A2B', '#6E1C1D', '#FBF7EC'],
  1: ['#1B3828', '#10241A', '#EED98A'],
  2: ['#F3EEDF', '#CFC6AE', '#9E2A2B'],
};

const GOLD_BOW = { shape: 'bow' as const, a: '#EED98A', b: '#B8952E' };
const PATTERN_INSIDE = '#10241A';

/** Competitive MUNillion's wrap (gifts 4 and 16, owners, 15 Dec 2026): night blue with gold dots, gold ribbon and bow.
 *  One constant so the two rounds can never drift apart. */
const COMPETITIVE_WRAP: DoorWrap = {
  bg: 'radial-gradient(circle, #EED98A 0 1.5px, transparent 2px) 0 0 / 22px 22px, radial-gradient(circle, #FFF6CF 0 1px, transparent 1.5px) 11px 11px / 22px 22px, #24364F',
  inside: PATTERN_INSIDE, ribbons: ['v'], ribbon: '#EED98A', bow: GOLD_BOW, num: '#EED98A',
};

export const DOOR_WRAPS: Record<number, DoorWrap> = {
  1: { bg: '#2F6B45', inside: '#1E4A2F', ribbons: ['v', 'h'], ribbon: '#EED98A', bow: GOLD_BOW, num: '#EED98A' },
  4: COMPETITIVE_WRAP,
  // Door 5, the wallpapers (Christian, 5 Dec 2026): the Pick Your Wallpaper card's green with its gold glow.
  5: {
    bg: 'radial-gradient(90% 70% at 50% -12%, rgba(238,217,138,.32), transparent 62%), #0F2418',
    inside: '#0A160F', ribbons: ['v', 'h'], ribbon: '#EED98A', bow: GOLD_BOW, num: '#EED98A',
  },
  6: {
    bg: 'repeating-linear-gradient(135deg, #B3242B 0 10px, #8E1C22 10px 20px)',
    inside: PATTERN_INSIDE, ribbons: ['h'], ribbon: '#FFF8EE', bow: { shape: 'bow', a: '#FFF8EE', b: '#D9D0BE' }, extras: ['priceTag'], num: '#FFF8EE',
  },
  8: { bg: '#1B3828', inside: '#10241A', ribbons: ['v2', 'h'], ribbon: '#D52B39', bow: { shape: 'bow', a: '#D52B39', b: '#8E1420' }, num: '#EED98A' },
  10: {
    bg: 'linear-gradient(160deg, transparent calc(50% - .5px), #D9D0BE calc(50% - .5px) calc(50% + .5px), transparent calc(50% + .5px)), linear-gradient(20deg, transparent calc(50% - .5px), #D9D0BE calc(50% - .5px) calc(50% + .5px), transparent calc(50% + .5px)), #F3EEDF',
    inside: '#CFC6AE', ribbons: [], extras: ['waxSeal'], num: '#9E2A2B', light: true,
  },
  14: {
    bg: 'repeating-linear-gradient(0deg, rgba(238,217,138,.18) 0 4px, transparent 4px 20px), repeating-linear-gradient(90deg, rgba(158,42,43,.45) 0 6px, transparent 6px 20px), #1E5A3A',
    inside: PATTERN_INSIDE, ribbons: ['v'], ribbon: '#FFF8EE', bow: { shape: 'bow', a: '#FFF8EE', b: '#D9D0BE' }, num: '#FFF8EE',
  },
  // Door 15, the Harvard WorldMUN wheel (prompt 108, 14 Dec 2026): WorldMUN's crimson with cream ribbons.
  15: {
    bg: 'repeating-linear-gradient(45deg, rgba(255,255,255,.10) 0 6px, transparent 6px 18px), linear-gradient(160deg, #CE2232, #6A0B14)',
    inside: '#4A0810', ribbons: ['v', 'h'], ribbon: '#F6EEE3', bow: { shape: 'bow', a: '#F6EEE3', b: '#D9CBB8' }, num: '#F6EEE3',
  },
  // Door 16, Competitive MUNillion round 2 (game 20, 15 Dec 2026): the same wrap as door 4.
  16: COMPETITIVE_WRAP,
  // Door 18 (the Archive): the kraft-paper wrap, moved from door 15 on 14 Dec 2026.
  18: {
    bg: 'repeating-linear-gradient(90deg, rgba(0,0,0,.05) 0 2px, transparent 2px 9px), #B7864B',
    inside: PATTERN_INSIDE, ribbons: ['tv', 'th'], ribbon: '#F3E2C0', bow: { shape: 'bow', a: '#F3E2C0', b: '#C9A36B' }, num: '#3A2512', light: true,
  },
  // Door 20: the midnight infinity-bow wrap, moved from door 18 on 14 Dec 2026.
  20: {
    bg: 'linear-gradient(135deg, #24364F, #141E2E)',
    inside: '#0D141F', ribbons: ['v', 'h'], ribbon: '#7FC8F8', bow: { shape: 'infinity', a: '#7FC8F8', b: '#FFF8EE' }, num: '#CFE9FB',
  },
  22: {
    bg: 'linear-gradient(135deg, #F6E7A8 0%, #D9B852 40%, #FFF1B8 55%, #A98C34 100%)',
    inside: '#7A6424', ribbons: ['v', 'h'], ribbon: '#FFF8EE', bow: { shape: 'bow', a: '#FFF8EE', b: '#E9DCB8' },
    extras: ['sheen'], sparkles: [[12, 22], [84, 18], [22, 74], [72, 78], [48, 88]], sparkle: '#FFF8EE', num: '#5A4108', light: true,
  },
  // Door 23, the word game (Christian, 22 Dec 2026): emerald with a gold glow, gold ribbons and bow.
  23: {
    bg: 'radial-gradient(90% 80% at 70% 15%, rgba(224,180,58,.28), transparent 60%), linear-gradient(160deg, #14563C, #0A2A1E)',
    inside: '#06180F', ribbons: ['v', 'h'], ribbon: '#E0B43A', bow: { shape: 'bow', a: '#E0B43A', b: '#A67F1E' }, num: '#F6EEE3',
  },
  24: {
    bg: 'radial-gradient(90% 80% at 50% 30%, #C8343A, #7A1A1D)',
    inside: '#4A0F11', ribbons: ['V', 'H'], ribbon: '#EED98A', bow: { shape: 'big', a: '#EED98A', b: '#B8952E' },
    extras: ['holly'], sparkles: [[10, 14], [88, 12], [14, 84], [86, 82], [30, 56], [70, 60]], sparkle: '#FFF6CF', num: '#FFF8EE',
  },
};

/** The bow's pixels per cell on a special door. compact: the rows are under 84px (a laptop, a phone; prompt 19). */
export function bowScale(day: number, compact = false): number {
  // Compact (prompt 21): 2 on every special door, 3 on door 24, so the bow never meets the number.
  if (day === 24) return compact ? 3 : 5;
  if (day === 8 || day === 16) return compact ? 2 : 3;
  return compact ? 2 : 4;
}

/** Rows in each bow shape, for the space the bow takes at the top of a door. */
export const BOW_ROWS: Record<string, number> = { bow: 6, big: 9, infinity: 5 };

/** Door 6's blank price tag: a gold string, a cream body 10 by 13, a red hole. */
export const PRICE_TAG = [
  '....GG....',
  '...G..G...',
  '...G..G...',
  '..CCCCCC..',
  '.CCCCCCCC.',
  'CCCCRRCCCC',
  'CCCCRRCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
  'CCCCCCCCCC',
];

/** Door 10's wax seal, 8 by 8. */
export const WAX_SEAL = [
  '..RRRR..',
  '.RRRRRR.',
  'RRRCCRRR',
  'RRCCCCRR',
  'RRCCCCRR',
  'RRRCCRRR',
  '.RRRRRR.',
  '..RRRR..',
];

/** Door 24's holly sprig: two leaves (L, M) and three berries (B, b). */
export const HOLLY = [
  'LL.......MM',
  'LLL..B..MMM',
  '.LLLBbBMMM.',
  '..LL.B.MM..',
  '...L...M...',
];

/** A sparkle: a 4px square with 4px arms. */
export const SPARKLE = ['.A.', 'AAA', '.A.'];
