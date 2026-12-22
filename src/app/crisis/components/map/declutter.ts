// Gavelling Crisis map: keeping it readable (owner, 4 Dec 2026).
// 1. Units of one side standing close together become ONE token with a count; zooming in (or a click on it) spreads them.
//    At the deepest zoom, where zooming cannot separate them any more, they fan out around their spot instead.
// 2. Country names step aside from tokens and from each other, and hide when there is no room. A character's name
//    tries the other sides of the portrait when it would sit under a token or another name, and hides when none is
//    free; it comes back on hover.
// Once per call, in batches: read, write the groups, read the pieces where they now stand, write the names. No React
// state. Screen grids keep every comparison to neighbours.

import type { Map as MLMap, Marker as MLMarker } from 'maplibre-gl';
import { NAME_SIDES, UNIT_PINS, readBoxes, sideBox, sideOrder, type Side } from './labelSides';
import { createBoxGrid, createPointGrid, type GridBox } from './spatialGrid';

export interface MarkerRec { marker: MLMarker; el: HTMLElement }

export interface DeclutterInput {
  map: MLMap;
  units: Map<string, MarkerRec>;
  chars: Map<string, MarkerRec>;
  labels: Map<string, { mk: MLMarker }>;
  /** owner id per unit (null: nobody), its strength, and its name for the group's tooltip. */
  unitInfo: (id: string) => { owner: string | null; strength: number; name: string } | null;
  /** Units that must stay on their own: selected, being moved, the one a reply is about. */
  keepAlone: Set<string>;
  /** The token size in pixels right now. */
  tokenPx: number;
}

type Box = GridBox;
const boxOf = (r: DOMRect, ox: number, oy: number): Box => ({ x1: r.left - ox, y1: r.top - oy, x2: r.right - ox, y2: r.bottom - oy });

/** The member ids of every group, keyed by the unit that stands for it. Read by a click on the group. */
export type Groups = Map<string, string[]>;

export function declutter(inp: DeclutterInput): Groups {
  const { map, units, chars, labels, unitInfo, keepAlone, tokenPx } = inp;
  const groups: Groups = new Map();
  const deepest = map.getZoom() >= map.getMaxZoom() - 0.05;

  // ── 1. group units (reads: projections only) ──
  type U = { id: string; m: MarkerRec; x: number; y: number; owner: string | null; strength: number; name: string };
  const list: U[] = [];
  for (const [id, m] of units) {
    const info = unitInfo(id);
    if (!info) continue;
    const p = map.project(m.marker.getLngLat());
    list.push({ id, m, x: p.x, y: p.y, ...info });
  }
  list.sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1));
  const near = tokenPx * 0.9;
  const grid = createPointGrid(near);
  list.forEach((u, i) => grid.add(i, u.x, u.y));
  const taken = new Set<string>();
  const plan: Array<{ lead: U; members: U[] }> = [];
  for (const a of list) {
    if (taken.has(a.id)) continue;
    taken.add(a.id);
    const members = [a];
    if (!keepAlone.has(a.id) && !a.m.el.dataset.drag) {
      for (const i of grid.near(a.x, a.y)) {
        const b = list[i];
        if (taken.has(b.id) || keepAlone.has(b.id) || b.m.el.dataset.drag || b.owner !== a.owner) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < near) { members.push(b); taken.add(b.id); }
      }
    }
    plan.push({ lead: a, members });
  }

  // ── 2. read the country labels ──
  const host = map.getContainer().getBoundingClientRect();
  const ox = host.left; const oy = host.top;
  const labelRecs = [...labels.values()].map((l) => {
    const el = l.mk.getElement();
    const off = l.mk.getOffset();
    const r = el.getBoundingClientRect();
    // Where the label would sit with no offset.
    const b = boxOf(r, ox, oy);
    return { mk: l.mk, el, big: el.classList.contains('wm-clabel-big'), base: { x1: b.x1 - off.x, y1: b.y1 - off.y, x2: b.x2 - off.x, y2: b.y2 - off.y } };
  });

  // ── 3. write: groups ──
  // A token leaving a group gets its own name back (aria-label, which the hover hint reads).
  const ungroup = (el: HTMLElement) => {
    el.querySelector('.wm-count')?.remove();
    el.classList.remove('wm-hid');
    if (el.dataset.group && el.dataset.title0) el.setAttribute('aria-label', el.dataset.title0);
    delete el.dataset.group;
    delete el.dataset.title0;
  };
  for (const { lead, members } of plan) {
    const el = lead.m.el;
    if (members.length < 2) { ungroup(el); lead.m.marker.setOffset([0, 0]); continue; }
    if (deepest) {
      // Zooming cannot pull them apart: fan them out round the spot, each one its own token.
      const n = members.length;
      const r = tokenPx * (n <= 3 ? 0.62 : 0.8);
      const cx = members.reduce((t, g) => t + g.x, 0) / n;
      const cy = members.reduce((t, g) => t + g.y, 0) / n;
      members.forEach((g, k) => {
        const ang = (k / n) * Math.PI * 2 - Math.PI / 2;
        ungroup(g.m.el);
        g.m.marker.setOffset([Math.round(cx + r * Math.cos(ang) - g.x), Math.round(cy + r * Math.sin(ang) - g.y)]);
      });
      continue;
    }
    lead.m.marker.setOffset([0, 0]);
    groups.set(lead.id, members.map((g) => g.id));
    el.querySelector('.wm-count')?.remove();
    el.classList.remove('wm-hid');
    if (!el.dataset.group) el.dataset.title0 = el.getAttribute('aria-label') ?? '';
    el.dataset.group = String(members.length);
    const count = document.createElement('span');
    count.className = 'wm-count';
    count.textContent = String(members.length);
    el.appendChild(count);
    const names = members.map((g) => g.name).join(', ');
    el.setAttribute('aria-label', `${members.length} units: ${names}. Click to see them apart.`);
    for (const g of members.slice(1)) {
      ungroup(g.m.el);
      g.m.el.classList.add('wm-hid');
      g.m.marker.setOffset([0, 0]);
    }
  }

  // Every character name is let back in before it is measured: a hidden one has no size, and would be placed blind.
  const nameEls = [...chars.values()].map((m) => ({ m, nameEl: m.el.querySelector<HTMLElement>('.wm-char-name') }));
  for (const { nameEl } of nameEls) nameEl?.classList.remove('wm-name-off');

  // ── 4. read the pieces as they now stand: tokens and their counts, portraits, name sizes ──
  const obstacles = readBoxes(map.getContainer(), UNIT_PINS);
  const charRecs = nameEls.map(({ m, nameEl }) => {
    const disc = boxOf((m.el.querySelector<HTMLElement>('.wm-char-disc') ?? m.el).getBoundingClientRect(), ox, oy);
    obstacles.add(disc);
    const r = nameEl?.getBoundingClientRect();
    return { disc, nameEl, w: r?.width ?? 0, h: r?.height ?? 0 };
  });

  // ── 5. write: characters' names (they win over country and place names) ──
  const placed = createBoxGrid();
  for (const c of charRecs) {
    // No size: the name is put away inside a crowd.
    if (!c.nameEl || !c.w) continue;
    let at: Side | null = null;
    for (const side of sideOrder(NAME_SIDES, c.nameEl.dataset.side as Side | undefined)) {
      const b = sideBox(side, c.disc, c.w, c.h, side === 'below' || side === 'above' ? 2 : 3);
      if (obstacles.overlaps(b, 2, c.disc) || placed.overlaps(b)) continue;
      at = side;
      placed.add(b);
      break;
    }
    c.nameEl.classList.toggle('wm-name-off', !at);
    if (at && at !== 'below') c.nameEl.dataset.side = at; else delete c.nameEl.dataset.side;
  }

  // ── 6. write: country names, the big ones first ──
  const steps = [0, -1, 1, -2, 2];
  labelRecs.sort((a, b) => Number(b.big) - Number(a.big));
  for (const l of labelRecs) {
    const h = Math.max(10, l.base.y2 - l.base.y1);
    let done = false;
    for (const s of steps) {
      const dy = s * (h + 4);
      const b = { x1: l.base.x1, y1: l.base.y1 + dy, x2: l.base.x2, y2: l.base.y2 + dy };
      if (obstacles.overlaps(b) || placed.overlaps(b, 4)) continue;
      l.mk.setOffset([0, dy]);
      l.el.classList.remove('wm-lab-off');
      placed.add(b);
      done = true;
      break;
    }
    if (!done) { l.mk.setOffset([0, 0]); l.el.classList.add('wm-lab-off'); }
  }

  // Names fade when the whole world is in view.
  const root = map.getContainer().closest<HTMLElement>('.wm-root');
  if (root) { if (map.getZoom() < 2.4) root.dataset.far = '1'; else delete root.dataset.far; }
  return groups;
}

/** Token sizes follow the zoom a little (smaller from far, larger close in), times the crisis's marker size. */
export function tokenScale(zoom: number, setting: 'small' | 'normal' | 'large'): number {
  const z = Math.max(1.5, Math.min(6, zoom));
  const byZoom = 0.8 + ((z - 1.5) / 4.5) * 0.35;
  const base = setting === 'small' ? 0.8 : setting === 'large' ? 1.25 : 1;
  return Math.round(byZoom * base * 20) / 20;
}
