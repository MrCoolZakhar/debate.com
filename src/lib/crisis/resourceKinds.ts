// Gavelling Crisis: the kinds of resource (Peter, 22 Dec 2026; docs/crisis/sql/082). A plain count is each holder's own amount. A
// shared total is one fixed amount split between the cabinets: what one gains another loses. Land and unit numbers come from the map.

import { amount as fmtAmount } from './format';
import type { Cabinet, Resource, ResourceType } from './types';

type Kinded = Pick<ResourceType, 'kind'> | null | undefined;

/** Drawn as one pie for the whole crisis (everyone sees every slice). */
export const isPie = (t: Kinded): boolean => t?.kind === 'shared' || t?.kind === 'land';
/** Set by the map: nobody types it. */
export const isFromMap = (t: Kinded): boolean => t?.kind === 'land' || t?.kind === 'units';
export const isCount = (t: Kinded): boolean => !t?.kind || t.kind === 'count';

/** 16879714 -> "16.9m"; smaller numbers in full. */
export function bigAmount(n: number): string {
  return Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 1 })}m` : fmtAmount(n);
}

export interface PieSlice {
  /** The cabinet, or 'others' (cabinets this person may not know), or 'rest' (nobody's). */
  key: string;
  name: string;
  color: string;
  amount: number;
  /** 0 to 100 of the whole. */
  pct: number;
  cabinet: Cabinet | null;
  resource: Resource | null;
}

export interface Pie { type: ResourceType; total: number; slices: PieSlice[] }

const REST = '#D9D2C3';
const OTHERS = '#A89F8E';

/** One pie: a slice per cabinet in the crisis's own order, then what belongs to nobody. */
export function pieOf(type: ResourceType, resources: Resource[], cabinets: Cabinet[]): Pie {
  const rows = resources.filter((r) => r.type_id === type.id && r.cabinet_id);
  const held = rows.reduce((n, r) => n + Number(r.amount), 0);
  const total = type.kind === 'shared' ? Number(type.total ?? held) : held;
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  const known = new Set(cabinets.map((c) => c.id));
  const slices: PieSlice[] = cabinets.flatMap((cabinet) => {
    const resource = rows.find((r) => r.cabinet_id === cabinet.id);
    if (!resource) return [];
    const n = Number(resource.amount);
    return [{ key: cabinet.id, name: cabinet.short_name || cabinet.name, color: cabinet.color, amount: n, pct: pct(n), cabinet, resource }];
  });
  const others = rows.filter((r) => !known.has(r.cabinet_id ?? '')).reduce((n, r) => n + Number(r.amount), 0);
  if (others > 0) slices.push({ key: 'others', name: 'Others', color: OTHERS, amount: others, pct: pct(others), cabinet: null, resource: null });
  const rest = Math.round((total - held) * 100) / 100;
  if (rest > 0) slices.push({ key: 'rest', name: 'Nobody', color: REST, amount: rest, pct: pct(rest), cabinet: null, resource: null });
  return { type, total, slices };
}

/** Whole percent; a small slice never reads as nothing. */
export const pctText = (p: number): string => (p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%`);

/** What stands beside a slice: "45%" when it is counted in percent, else the amount with its measure. */
export function sliceAmount(type: Pick<ResourceType, 'unit' | 'kind'>, n: number): string {
  return `${bigAmount(n)}${type.unit === '%' ? '%' : type.unit ? ` ${type.unit}` : ''}`;
}

/** One cabinet's share of a pie, 0 to 100; null when the type is no pie. */
export function shareOf(type: ResourceType | undefined, resource: Resource, resources: Resource[]): number | null {
  if (!type || !isPie(type)) return null;
  const total = type.kind === 'shared' ? Number(type.total ?? 0) : resources.filter((r) => r.type_id === type.id).reduce((n, r) => n + Number(r.amount), 0);
  return total > 0 ? (Number(resource.amount) / total) * 100 : 0;
}

/** Who a gain is taken from unless the backroom picks someone else: the biggest other cabinet, or nobody's part when no cabinet has any. */
export function biggestOther(typeId: string, cabinetId: string, resources: Resource[]): string {
  const rows = resources.filter((r) => r.type_id === typeId && r.cabinet_id && r.cabinet_id !== cabinetId && Number(r.amount) > 0);
  return rows.sort((a, b) => Number(b.amount) - Number(a.amount))[0]?.cabinet_id ?? '';
}
