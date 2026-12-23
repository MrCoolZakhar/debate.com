// Gavelling Crisis: forces (Peter, 22 Dec 2026: "ships at sea and ships on the map, that's the same thing"). A resource that counts
// ships, aircraft, troops or missiles and the units of that kind on the map belong together, so a cabinet shows them once, in one band.
// What the map has shows up by itself: nobody has to add a resource for it.

import { isPie } from './resourceKinds';
import type { ResourceType, UnitKind } from './types';

export interface ForceFamily { key: string; label: string; kinds: UnitKind[]; name?: RegExp }

export const FORCE_FAMILIES: ForceFamily[] = [
  { key: 'ships', label: 'Ships', kinds: ['navy', 'sub'], name: /\bships?\b|warship|battleship|flagship|submarine|\bfleets?\b|\bnavy\b|\bnaval\b/i },
  { key: 'aircraft', label: 'Aircraft', kinds: ['air'], name: /\baircraft\b|airplane|\bplanes?\b|\bjets?\b|bomber|\bair force\b/i },
  { key: 'troops', label: 'Troops', kinds: ['army'], name: /\btroops?\b|soldier|infantry|cavalry|\barmy\b|\barmies\b|\barmed forces\b|\bdivisions?\b|militia/i },
  { key: 'missiles', label: 'Missiles', kinds: ['missile'], name: /missile|warhead/i },
  { key: 'bases', label: 'Bases', kinds: ['base'] },
  { key: 'spies', label: 'Spies', kinds: ['spy'] },
  { key: 'other', label: 'Other units', kinds: ['custom'] },
];

/** The family a cabinet's resource belongs to, or null when it is not a force. A percentage never is. */
export function forceOf(t: ResourceType): ForceFamily | null {
  if (t.scope !== 'cabinet' || isPie(t) || t.unit === '%') return null;
  if (t.kind === 'units') return FORCE_FAMILIES.find((f) => t.unit_kinds?.some((k) => f.kinds.includes(k))) ?? null;
  return FORCE_FAMILIES.find((f) => f.name?.test(t.name)) ?? null;
}

export interface MapUnitRow { owner_cabinet_id: string | null; kind: UnitKind; strength: number }

/** cabinet id -> family key -> the strength on the map. */
export function forcesOnMap(units: MapUnitRow[]): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  for (const u of units) {
    const f = u.owner_cabinet_id ? FORCE_FAMILIES.find((x) => x.kinds.includes(u.kind)) : null;
    if (!f || !u.owner_cabinet_id) continue;
    const mine = out.get(u.owner_cabinet_id) ?? {};
    mine[f.key] = (mine[f.key] ?? 0) + Number(u.strength ?? 1);
    out.set(u.owner_cabinet_id, mine);
  }
  return out;
}

/** The most that can be pinned. */
export const MAX_PINS = 3;
const BIG = 2;

/** The resources drawn big, in order: what the backroom pinned, and until there are two, the first plain amounts in the list. */
export function bigTypes(types: ResourceType[]): ResourceType[] {
  const pinned = types.filter((t) => t.pinned_at).sort((a, b) => String(a.pinned_at).localeCompare(String(b.pinned_at))).slice(0, MAX_PINS);
  if (pinned.length >= BIG) return pinned;
  const rest = types.filter((t) => !t.pinned_at && t.kind !== 'units');
  const rank = (t: ResourceType) => (t.unit === '%' ? 2 : forceOf(t) ? 1 : 0);
  return [...pinned, ...[...rest].sort((a, b) => rank(a) - rank(b) || a.sort - b.sort).slice(0, BIG - pinned.length)];
}

export type Look = 'wide' | 'tall' | 'small';
export interface Place { look: Look; cols: number; rows: number }

/** The irregular layout on five columns: a wide one, a tall one with small ones stacked beside it, then uneven pairs. The same for every cabinet. */
export function mosaic(big: number, small: number): { big: Place[]; small: Place[] } {
  const beside = big >= 2 ? Math.min(3, small) : 0;
  const tallRows = beside === 1 ? 3 : beside * 2;
  const wide: Place = { look: 'wide', cols: 5, rows: 3 };
  // Nothing small to stand beside the big ones: the last two pinned stand side by side, never equal rows.
  if (!small && big >= 2) {
    const pair: Place[] = [{ look: 'tall', cols: 2, rows: 4 }, { look: 'tall', cols: 3, rows: 4 }];
    return { big: big === 2 ? pair.reverse() : [wide, ...pair], small: [] };
  }
  return {
    big: Array.from({ length: big }, (_, i) => (i === 1 && beside ? { look: 'tall' as const, cols: 2, rows: tallRows } : wide)),
    small: Array.from({ length: small }, (_, i) => {
      if (i < beside) return { look: 'small' as const, cols: 3, rows: tallRows / beside };
      const k = i - beside;
      const last = i === small - 1 && k % 2 === 0;
      const narrowFirst = Math.floor(k / 2) % 2 === 1;
      return { look: 'small' as const, cols: last ? 5 : (k % 2 === 0) === narrowFirst ? 2 : 3, rows: 2 };
    }),
  };
}
