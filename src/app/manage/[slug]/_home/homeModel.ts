// What the finished dashboard shows, worked out from rows the page already has
// (Peter, 22 Dec 2026, Round 4). Pure: no reads here.

import type { LaunchCommittee, LaunchRole } from '../_launch/launchTypes';
import type { FeePhase } from '@/lib/finance';
import { formatFee } from '@/lib/utils';

export const DAY_MS = 86_400_000;

export interface HomePlaces {
  /** Places paid for are the main number; false for a free conference, or one whose money is not in Gavelling. */
  byMoney: boolean;
  paid: number;
  /** Delegates coming: accepted, or billed when that is more (a delegation pays for places before it names people). */
  coming: number;
  /** 0 when nobody has said how many. */
  total: number;
  /** Accepted delegates still without a committee and country. */
  toAllocate: number;
}

export interface HomeCommittee { id: string; short: string; name: string; emblem: string; given: number; places: number }

export interface Milestone {
  key: string;
  day: Date | null;
  /** "10 Jan" */
  date: string;
  label: string;
  /** The second line: what the fee does. */
  note?: string;
  kind: 'now' | 'opens' | 'fee' | 'close' | 'day';
}

export const isDelegate = (role: string) => role === 'delegate' || role === 'head-delegate';
const COMING = new Set(['accepted', 'assigned', 'checked-in']);
export const isComing = (status: string) => COMING.has(status);

export function dayStart(d: Date): Date { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
export function parseDay(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : dayStart(d);
}
const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function placesOf(input: {
  accepted: number; toAllocate: number; paid: number; open: number; priced: boolean;
  committees: LaunchCommittee[]; expected: number;
}): HomePlaces {
  const { accepted, toAllocate, paid, open, priced, committees, expected } = input;
  const byMoney = paid + open > 0 || (priced && accepted === 0);
  return {
    byMoney,
    paid,
    coming: Math.max(accepted, paid + open),
    total: Math.max(committees.reduce((n, c) => n + c.seats, 0), expected || 0),
    toAllocate,
  };
}

const ROLE_WORDS: Record<string, string> = {
  delegate: 'Delegates', 'head-delegate': 'Head delegates', 'faculty-advisor': 'Advisors', observer: 'Observers', chair: 'Chairs', staff: 'Staff', secretariat: 'Secretariat',
};
function listWords(w: string[]): string {
  const l = w.map((x, i) => (i === 0 ? x : x.toLowerCase()));
  return l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
}

/** The delegate fee's next rise or fall after a phase ends. */
function feeAfter(phases: FeePhase[], i: number, flat: number | null): number | null {
  const next = phases[i + 1];
  if (next) return Number(next.amount);
  return flat != null && flat > 0 ? flat : null;
}

export function milestonesOf(input: {
  roles: LaunchRole[]; start: string | null; tbd: boolean; name: string; currency: string; verified: boolean; today: Date;
}): Milestone[] {
  const { roles, tbd, name, currency, verified, today } = input;
  const start = tbd ? null : parseDay(input.start);
  const out: Milestone[] = [{ key: 'now', day: today, date: 'Today', label: verified ? 'Verified' : 'Today', kind: 'now' }];
  const ahead = (d: Date | null): d is Date => !!d && d > today && (!start || d <= start);
  const on = roles.filter(r => r.is_enabled);
  const delegate = on.find(r => r.role === 'delegate');

  const opens = parseDay(delegate?.applications_open_at);
  if (ahead(opens)) out.push({ key: 'opens', day: opens, date: short(opens), label: 'Applications open', kind: 'opens' });

  const phases = [...(delegate?.fee_phases ?? [])].filter(p => p.end_date && p.start_date).sort((a, b) => a.end_date.localeCompare(b.end_date));
  phases.forEach((p, i) => {
    const d = parseDay(p.end_date);
    const now = Number(p.amount);
    const then = feeAfter(phases, i, delegate?.fee_amount ?? null);
    if (!ahead(d) || then == null || then === now) return;
    const cur = delegate?.fee_currency || currency;
    out.push({
      key: `fee-${i}`, day: d, date: short(d), kind: 'fee',
      label: `${/fee/i.test(p.label || '') ? p.label : p.label ? `${p.label} fee` : 'Early fee'} ends`,
      note: then > now ? `up ${formatFee(then - now, cur)} to ${formatFee(then, cur)}` : `down to ${formatFee(then, cur)}`,
    });
  });

  // One day for every role: one mark. Different days: one mark each, naming who.
  const byDay = new Map<number, { day: Date; roles: string[] }>();
  for (const r of on) {
    const d = parseDay(r.applications_close_at);
    if (!ahead(d)) continue;
    const at = byDay.get(d.getTime()) ?? { day: d, roles: [] };
    at.roles.push(ROLE_WORDS[r.role] ?? r.role);
    byDay.set(d.getTime(), at);
  }
  for (const g of byDay.values()) {
    out.push({
      key: `close-${g.day.getTime()}`, day: g.day, date: short(g.day), kind: 'close',
      // The delegates' day is THE day; the others are named ("Chairs close").
      label: byDay.size === 1 || g.roles.includes(ROLE_WORDS.delegate) ? 'Applications close' : `${listWords(g.roles)} close`,
    });
  }
  out.sort((a, b) => (a.day?.getTime() ?? 0) - (b.day?.getTime() ?? 0));
  if (!start) out.push({ key: 'day', day: null, date: '', label: 'Dates to be decided', kind: 'day' });
  else if (start > today) out.push({ key: 'day', day: start, date: short(start), label: name, kind: 'day' });
  return out;
}

/** Where each mark stands, 0 to 100: by its date, but never closer than `gap` to its neighbour. */
export function spread(marks: Milestone[], gap: number): number[] {
  const n = marks.length;
  if (n < 2) return marks.map(() => 0);
  const g = Math.min(gap, 100 / (n - 1));
  const t0 = marks[0].day?.getTime() ?? 0;
  const t1 = marks[n - 1].day?.getTime() ?? t0;
  const pos = marks.map((m, i) => (i === n - 1 ? 100 : m.day && t1 > t0 ? ((m.day.getTime() - t0) / (t1 - t0)) * 100 : (i / (n - 1)) * 100));
  for (let i = 1; i < n; i++) pos[i] = Math.max(pos[i], pos[i - 1] + g);
  pos[n - 1] = 100;
  for (let i = n - 2; i > 0; i--) pos[i] = Math.min(pos[i], pos[i + 1] - g);
  return pos;
}

/** Applied and accepted, added up over time, in even steps. */
export interface SeriesPoint { t: number; applied: number; accepted: number }
export function seriesOf(rows: { submitted_at: string | null; status: string }[], steps = 28): SeriesPoint[] {
  const at = rows.map(r => ({ t: r.submitted_at ? Date.parse(r.submitted_at) : NaN, ok: isComing(r.status) })).filter(r => Number.isFinite(r.t)).sort((a, b) => a.t - b.t);
  if (at.length === 0) return [];
  const t0 = at[0].t;
  const t1 = Math.max(at[at.length - 1].t, new Date().getTime());
  const out: SeriesPoint[] = [];
  let i = 0, applied = 0, accepted = 0;
  for (let s = 0; s <= steps; s++) {
    const t = t0 + ((t1 - t0) * s) / steps;
    while (i < at.length && (at[i].t <= t || s === steps)) { applied++; if (at[i].ok) accepted++; i++; }
    out.push({ t, applied, accepted });
  }
  return out;
}
