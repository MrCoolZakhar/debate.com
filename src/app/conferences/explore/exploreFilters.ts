// ── Explore filters: the pure part ───────────────────────────────────────────
// Open applications, price and dates (owner, 25 Sep 2026) beside the older
// country / format / level filters. Facets come from ONE call to
// `explore_conference_facets(p_ids)` (anon-callable): per conference the roles
// whose applications are open right now, the delegate fee in its own currency
// (what the card prints, unchanged) and an APPROXIMATE USD figure used only to
// bucket the price filter. Everything here is a function of that row and the
// conference's date-only columns; no React, no I/O.

import { convertApprox } from '@/lib/fxRates';
import { EXPERIENCE_KEYS, type ExperienceKey } from './exploreCommittees';

// ── Facets ───────────────────────────────────────────────────────────────────

export interface ConferenceFacet {
  conference_id: string;
  /** Roles enabled AND inside their application window right now. */
  open_roles: string[];
  delegate_fee: number | null;
  fee_currency: string | null;
  /** Approximate USD, for bucketing only; 0 when free; null when nothing is open. */
  delegate_fee_usd: number | null;
}

export type FacetMap = Map<string, ConferenceFacet>;

export function parseFacets(rows: unknown): FacetMap {
  const out: FacetMap = new Map();
  if (!Array.isArray(rows)) return out;
  for (const r of rows as Partial<ConferenceFacet>[]) {
    if (!r || typeof r.conference_id !== 'string') continue;
    out.set(r.conference_id, {
      conference_id: r.conference_id,
      open_roles: Array.isArray(r.open_roles) ? r.open_roles.filter((x): x is string => typeof x === 'string') : [],
      delegate_fee: typeof r.delegate_fee === 'number' ? r.delegate_fee : r.delegate_fee == null ? null : Number(r.delegate_fee),
      fee_currency: typeof r.fee_currency === 'string' ? r.fee_currency : null,
      delegate_fee_usd: typeof r.delegate_fee_usd === 'number' ? r.delegate_fee_usd : r.delegate_fee_usd == null ? null : Number(r.delegate_fee_usd),
    });
  }
  return out;
}

// ── Open applications ────────────────────────────────────────────────────────

export const ROLE_OPTIONS = [
  { key: 'chair', label: 'Chair' },
  { key: 'delegate', label: 'Delegate' },
  { key: 'observer', label: 'Observer' },
  { key: 'head-delegate', label: 'Head delegate' },
  { key: 'faculty-advisor', label: 'Faculty advisor' },
] as const;

export type RoleKey = (typeof ROLE_OPTIONS)[number]['key'];
const ROLE_KEYS = new Set<string>(ROLE_OPTIONS.map((r) => r.key));

/** A conference matches when ANY selected role is open. No selection = every conference. */
export function matchesRoles(facet: ConferenceFacet | undefined, selected: ReadonlySet<RoleKey>): boolean {
  if (selected.size === 0) return true;
  if (!facet) return false;
  for (const r of facet.open_roles) if (selected.has(r as RoleKey)) return true;
  return false;
}

// ── Price ────────────────────────────────────────────────────────────────────

export type PriceFilter = '' | 'free' | 'under50' | 'under100' | 'max';

// ── Price in the visitor's currency (Peter, 22 Dec 2026: "currency, max") ───

/** The nearest 1, 2 or 5 times a power of ten: "Under €50", "Under ¥10,000". */
function roundStep(n: number): number {
  const mag = Math.pow(10, Math.floor(Math.log10(n)));
  const steps = [1, 2, 5, 10].map((s) => s * mag);
  return steps.reduce((a, b) => (Math.abs(Math.log(b / n)) < Math.abs(Math.log(a / n)) ? b : a));
}

/** The Under 50 / Under 100 limits in `currency`, as round numbers. */
export function priceSteps(currency: string): { under50: number; under100: number } {
  const lo = convertApprox(50, 'USD', currency) ?? 50;
  const hi = convertApprox(100, 'USD', currency) ?? 100;
  return { under50: roundStep(lo), under100: roundStep(hi) };
}

/** The delegate fee now in `currency` (approximate); null when nothing is open or it cannot be converted. */
function feeIn(facet: ConferenceFacet | undefined, currency: string): number | null {
  if (!facet) return null;
  if (facet.delegate_fee === 0 || facet.delegate_fee_usd === 0) return 0;
  if (facet.delegate_fee != null && facet.fee_currency) {
    if (facet.fee_currency.toUpperCase() === currency) return facet.delegate_fee;
    const v = convertApprox(facet.delegate_fee, facet.fee_currency, currency);
    if (v !== null) return v;
  }
  return facet.delegate_fee_usd == null ? null : convertApprox(facet.delegate_fee_usd, 'USD', currency);
}

export function matchesPriceIn(facet: ConferenceFacet | undefined, filter: PriceFilter, currency: string, max: number | null): boolean {
  if (filter === '' || (filter === 'max' && !max)) return true;
  const fee = feeIn(facet, currency);
  if (fee === null) return false;
  if (filter === 'free') return fee === 0;
  if (filter === 'max') return fee <= (max ?? 0);
  return fee < priceSteps(currency)[filter];
}

// ── Size ─────────────────────────────────────────────────────────────────────

export type SizeKey = 'small' | 'medium' | 'large';
export const SIZE_OPTIONS: { key: SizeKey; label: string }[] = [
  { key: 'small', label: 'Under 200' },
  { key: 'medium', label: '200 to 499' },
  { key: 'large', label: '500 or more' },
];
export function sizeOf(delegates: number | null | undefined): SizeKey | null {
  if (!delegates || delegates <= 0) return null;
  return delegates < 200 ? 'small' : delegates < 500 ? 'medium' : 'large';
}

// ── Dates ────────────────────────────────────────────────────────────────────

export type DateFilter = '' | 'month' | 'quarter' | 'later';

export const DATE_OPTIONS: { key: DateFilter; label: string }[] = [
  { key: 'month', label: 'This month' },
  { key: 'quarter', label: 'Next 3 months' },
  { key: 'later', label: 'Later' },
  { key: '', label: 'Any time' },
];

/** 'YYYY-MM-DD' → a LOCAL midnight Date, never `new Date('YYYY-MM-DD')`
 *  (which is UTC midnight and reads one day early west of Greenwich). */
export function parseDateOnly(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toDateOnly(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function startOfToday(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Date buckets are on the conference's START day. "This month": starts on or
 * before the last day of this calendar month (finished conferences are already
 * out of the list). "Next 3 months": starts within 90 days from today. "Later":
 * starts after that. A dates-TBD conference (no start_date) matches Any only.
 */
export function matchesDateBucket(startDate: string | null | undefined, filter: DateFilter, now = new Date()): boolean {
  if (filter === '') return true;
  const start = parseDateOnly(startDate);
  if (!start) return false;
  const today = startOfToday(now);
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const in90 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 90);
  if (filter === 'month') return start <= endOfMonth;
  if (filter === 'quarter') return start <= in90;
  return start > in90;
}

/** 'YYYY-MM' of today plus n months. */
export function monthKey(n: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth() + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
/** The first and last day of a run of months, both 'YYYY-MM'. */
export function monthsToRange(a: string, b: string): { from: string; to: string } {
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  const [y, m] = hi.split('-').map(Number);
  return { from: `${lo}-01`, to: toDateOnly(new Date(y, m, 0)) };
}
/** The months a from / to range covers whole, or null when it is any other range. */
export function rangeToMonths(from: string, to: string): { a: string; b: string } | null {
  if (!from || !to) return null;
  const a = from.slice(0, 7), b = to.slice(0, 7);
  const r = monthsToRange(a, b);
  return r.from === from && r.to === to ? { a, b } : null;
}
/** "Jun 2027" or "Jun 2027 to Aug 2027". */
export function monthsLabel(m: { a: string; b: string }): string {
  const word = (k: string) => (parseDateOnly(`${k}-01`) as Date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  return m.a === m.b ? word(m.a) : `${word(m.a)} to ${word(m.b)}`;
}

/** A custom from / to range on the START day, both ends inclusive; either end may be empty. */
export function matchesDateRange(startDate: string | null | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  const start = parseDateOnly(startDate);
  if (!start) return false;
  const lo = parseDateOnly(from);
  const hi = parseDateOnly(to);
  if (lo && start < lo) return false;
  if (hi && start > hi) return false;
  return true;
}

// ── The URL ──────────────────────────────────────────────────────────────────
// Every active filter is in the query so a filtered view can be shared:
//   ?search= ?continent= ?country= (repeatable) ?format= ?level= ?roles=a,b
//   ?price= ?max= ?currency= ?when= ?from= ?to= ?sort=asc|desc ?city= ?size=
//   ?experience= ?crisis=1 ?checkmark=1 ?committee=a,b

/** best = Recommended, the default. */
export type ExploreSort = 'best' | 'asc' | 'desc';

export interface ExploreQuery {
  search: string;
  format: string;
  level: string;
  roles: RoleKey[];
  price: PriceFilter;
  when: DateFilter;
  from: string;
  to: string;
  sort: ExploreSort;
  /** The highest price, with `price` = max. */
  max: number | null;
  currency: string;
  city: string;
  size: SizeKey[];
  experience: ExperienceKey[];
  crisis: boolean;
  checkmark: boolean;
  committees: string[];
  /** Only conferences whose Store pays applicants' credit (?sponsored=1). */
  sponsored: boolean;
}

export function readExploreQuery(sp: { get(name: string): string | null }): ExploreQuery {
  const roles = (sp.get('roles') ?? '').split(',').map((s) => s.trim()).filter((s): s is RoleKey => ROLE_KEYS.has(s));
  const price = sp.get('price') as PriceFilter | null;
  const when = sp.get('when') as DateFilter | null;
  const list = (k: string) => (sp.get(k) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const max = Number(sp.get('max'));
  const currency = (sp.get('currency') ?? '').toUpperCase();
  const sort = sp.get('sort');
  const isDate = (s: string | null) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  return {
    search: sp.get('search') ?? '',
    format: sp.get('format') ?? '',
    level: sp.get('level') ?? '',
    roles,
    price: price === 'free' || price === 'under50' || price === 'under100' || (price === 'max' && max > 0) ? price : '',
    when: when === 'month' || when === 'quarter' || when === 'later' ? when : '',
    from: isDate(sp.get('from')) ? (sp.get('from') as string) : '',
    to: isDate(sp.get('to')) ? (sp.get('to') as string) : '',
    sort: sort === 'desc' || sort === 'asc' ? sort : 'best',
    max: Number.isFinite(max) && max > 0 ? max : null,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : 'USD',
    city: sp.get('city') ?? '',
    size: list('size').filter((k): k is SizeKey => SIZE_OPTIONS.some((o) => o.key === k)),
    experience: list('experience').filter((k): k is ExperienceKey => EXPERIENCE_KEYS.includes(k)),
    crisis: sp.get('crisis') === '1',
    checkmark: sp.get('checkmark') === '1',
    committees: list('committee').slice(0, 12),
    sponsored: sp.get('sponsored') === '1',
  };
}

/** The query string for the current filters, '' when nothing is set. Keeps
 *  the region keys the page already owns (`continent`, `country`). */
export function writeExploreQuery(q: ExploreQuery & { continent?: string | string[] | null; country?: string | string[] | null }): string {
  const p = new URLSearchParams();
  if (q.search) p.set('search', q.search);
  // Several regions: one ?continent= per region, like the countries below.
  for (const c of Array.isArray(q.continent) ? q.continent : q.continent ? [q.continent] : []) p.append('continent', c);
  // Several countries: one ?country= per country, in the order chosen.
  for (const c of Array.isArray(q.country) ? q.country : q.country ? [q.country] : []) p.append('country', c);
  if (q.format) p.set('format', q.format);
  if (q.level) p.set('level', q.level);
  if (q.roles.length) p.set('roles', q.roles.join(','));
  if (q.price) p.set('price', q.price);
  if (q.when) p.set('when', q.when);
  if (q.from) p.set('from', q.from);
  if (q.to) p.set('to', q.to);
  if (q.price === 'max' && q.max) p.set('max', String(q.max));
  if (q.price && q.price !== 'free' && q.currency !== 'USD') p.set('currency', q.currency);
  if (q.city) p.set('city', q.city);
  if (q.size.length) p.set('size', q.size.join(','));
  if (q.experience.length) p.set('experience', q.experience.join(','));
  if (q.crisis) p.set('crisis', '1');
  if (q.checkmark) p.set('checkmark', '1');
  if (q.committees.length) p.set('committee', q.committees.join(','));
  if (q.sort !== 'best') p.set('sort', q.sort);
  if (q.sponsored) p.set('sponsored', '1');
  const s = p.toString();
  return s ? `?${s}` : '';
}
