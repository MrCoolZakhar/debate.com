// Gavelling Crisis map: a name gives way to the pieces. City, landmark and character names try the other sides of their
// dot or portrait before they hide, so nothing is printed over a unit, a portrait, a count or a character's name.

import { createBoxGrid, type GridBox } from './spatialGrid';

export type Side = 'right' | 'left' | 'above' | 'below';
/** City and landmark names sit to the right of their dot unless a piece is there. */
export const PLACE_SIDES: Side[] = ['right', 'left', 'above', 'below'];
/** A character's name sits under the portrait unless something is there. */
export const NAME_SIDES: Side[] = ['below', 'above', 'right', 'left'];

/** Unit tokens (the marker box, so the pop-in animation never shrinks it) with their strength and group counts. */
export const UNIT_PINS = '.wm-unit:not(.wm-hid), .wm-unit:not(.wm-hid) .wm-badge, .wm-unit:not(.wm-hid) .wm-count';
/** Everything a place name must keep off. */
export const ALL_PINS = `${UNIT_PINS}, .wm-char-disc, .wm-char-name:not(.wm-name-off)`;

/** The boxes of everything drawn that matches, in the map's own pixels (what map.project answers). DOM reads only. */
export function readBoxes(root: HTMLElement, selector: string) {
  const grid = createBoxGrid();
  const host = root.getBoundingClientRect();
  for (const el of root.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) grid.add({ x1: r.left - host.left, y1: r.top - host.top, x2: r.right - host.left, y2: r.bottom - host.top });
  }
  return grid;
}

/** A name `w` by `h` on one side of `a` (a dot is a box of no size), `gap` pixels away. */
export function sideBox(side: Side, a: GridBox, w: number, h: number, gap: number): GridBox {
  const cx = (a.x1 + a.x2) / 2; const cy = (a.y1 + a.y2) / 2;
  if (side === 'right') return { x1: a.x2 + gap, y1: cy - h / 2, x2: a.x2 + gap + w, y2: cy + h / 2 };
  if (side === 'left') return { x1: a.x1 - gap - w, y1: cy - h / 2, x2: a.x1 - gap, y2: cy + h / 2 };
  if (side === 'above') return { x1: cx - w / 2, y1: a.y1 - gap - h, x2: cx + w / 2, y2: a.y1 - gap };
  return { x1: cx - w / 2, y1: a.y2 + gap, x2: cx + w / 2, y2: a.y2 + gap + h };
}

/** The usual side first, then the one the name is on now (so it does not hop about), then the rest. */
export function sideOrder(sides: Side[], now?: Side): Side[] {
  if (!now || now === sides[0]) return sides;
  return [sides[0], now, ...sides.slice(1).filter((s) => s !== now)];
}

type Grid = ReturnType<typeof createBoxGrid>;

/**
 * Where a city or landmark name goes. With no piece on its usual side it stays there (and is left out when another place
 * name has that room). With a piece there it takes the first other side free of pieces and names. Null: hide it.
 */
export function placeSide(a: GridBox, w: number, h: number, gap: number, pins: Grid, names: Grid, now?: Side): { side: Side; box: GridBox } | null {
  const [usual, ...others] = sideOrder(PLACE_SIDES, now === 'right' ? undefined : now);
  const first = sideBox(usual, a, w, h, gap);
  if (!pins.overlaps(first, 1)) return names.overlaps(first, 0) ? null : { side: usual, box: first };
  for (const side of others) {
    const box = sideBox(side, a, w, h, gap);
    if (!pins.overlaps(box, 1) && !names.overlaps(box, 0)) return { side, box };
  }
  return null;
}
