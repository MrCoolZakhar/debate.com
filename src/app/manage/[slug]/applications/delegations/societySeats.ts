// societySeats.ts: which seats a delegation holds, which seats are free, and
// ONE suggested set of countries that fits the spots still needing a seat.
//
// Pure, no I/O. The Delegations tab, the delegation pop-up's Seats tab and the
// allocation page all read the conference's committees with their
// `committee_country_slots` and `conference_allocations` and hand them here,
// so a "free seat" means the same thing on every screen.
//
// Rules:
//   - A seat is one person. A shared slot (`delegation_size` 2 or 3) is that
//     many seats, and counts as many everywhere.
//   - A delegation is given WHOLE country slots (a block seat takes every seat
//     of the country in that committee, as the assignment page does), so only
//     a slot with no allocation at all is free to give.
//   - Observer slots are never given to a delegation.
//   - A delegation holds an allocation when the row carries its `society_id`
//     (a block seat, filled or not) or belongs to one of its members.
//     A seat is FILLED when a person is on it.

import { isIsoCode, parseGroups } from '@/lib/slotGroups';

export interface SeatSlot {
  id: string;
  country_code: string;
  country_name: string;
  delegation_size: number;
  is_observer?: boolean | null;
  /** A custom seat's own crest (slotGroups), drawn in place of the country flag. */
  logo_url?: string | null;
}

export interface SeatAllocation {
  id: string;
  country_code: string;
  country_name?: string | null;
  seat: number | null;
  society_id: string | null;
  application_id: string | null;
  user_id: string | null;
}

export interface SeatCommittee {
  id: string;
  name: string;
  abbreviation: string | null;
  logo_url: string | null;
  /** `conference_committees.committee_type` and `.groups`, when the read asked for them. */
  committee_type?: string | null;
  groups?: unknown;
  committee_country_slots: SeatSlot[];
  conference_allocations: SeatAllocation[];
}

/** One whole country slot in one committee that nobody holds. */
export interface FreeSlot {
  committeeId: string;
  committeeName: string;
  abbreviation: string | null;
  logoUrl: string | null;
  countryCode: string;
  countryName: string;
  /** Seats in the slot: 1, 2 or 3. */
  size: number;
}

/** A country across the conference's committees. */
export interface CountrySeats {
  code: string;
  name: string;
  /** Free seats, a shared slot counted as its size. */
  free: number;
  freeSlots: FreeSlot[];
  /** Every committee seating this country, free or not, in committee order. */
  committees: { committeeId: string; name: string; abbreviation: string | null; logoUrl: string | null; size: number; free: boolean }[];
}

function slotSize(s: SeatSlot): number {
  return Math.max(1, Math.round(s.delegation_size || 1));
}

/** Every country that has a delegate slot somewhere, with its free seats. Sorted by name. */
export function countrySeats(committees: SeatCommittee[]): CountrySeats[] {
  const byCode = new Map<string, CountrySeats>();
  const ordered = committees.slice().sort((a, b) => committeeKey(a).localeCompare(committeeKey(b)));
  for (const c of ordered) {
    const taken = new Set(c.conference_allocations.map(a => a.country_code));
    for (const s of c.committee_country_slots) {
      if (s.is_observer) continue;
      const code = s.country_code;
      let entry = byCode.get(code);
      if (!entry) {
        entry = { code, name: s.country_name, free: 0, freeSlots: [], committees: [] };
        byCode.set(code, entry);
      }
      const size = slotSize(s);
      const free = !taken.has(code);
      entry.committees.push({ committeeId: c.id, name: c.name, abbreviation: c.abbreviation, logoUrl: c.logo_url, size, free });
      if (free) {
        entry.free += size;
        entry.freeSlots.push({
          committeeId: c.id, committeeName: c.name, abbreviation: c.abbreviation, logoUrl: c.logo_url,
          countryCode: code, countryName: s.country_name, size,
        });
      }
    }
  }
  return Array.from(byCode.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function committeeKey(c: SeatCommittee): string {
  return `${(c.abbreviation ?? '').trim() || c.name}`.toLowerCase();
}

/** Seats a delegation holds (given) and how many of them have a person on them (filled). */
export function societySeatCounts(
  committees: SeatCommittee[],
  societyId: string,
  memberApplicationIds: ReadonlySet<string>,
): { given: number; filled: number } {
  let given = 0;
  let filled = 0;
  for (const c of committees) {
    for (const a of c.conference_allocations) {
      const mine = a.society_id === societyId || (!!a.application_id && memberApplicationIds.has(a.application_id));
      if (!mine) continue;
      given += 1;
      if (a.application_id || a.user_id) filled += 1;
    }
  }
  return { given, filled };
}

/** The allocation rows a delegation holds, for showing a person's seat. */
export function societyAllocations(
  committees: SeatCommittee[],
  societyId: string,
  memberApplicationIds: ReadonlySet<string>,
): { committee: SeatCommittee; allocation: SeatAllocation }[] {
  const out: { committee: SeatCommittee; allocation: SeatAllocation }[] = [];
  for (const c of committees) {
    for (const a of c.conference_allocations) {
      if (a.society_id === societyId || (!!a.application_id && memberApplicationIds.has(a.application_id))) {
        out.push({ committee: c, allocation: a });
      }
    }
  }
  return out;
}

export interface SuggestedCountry {
  code: string;
  name: string;
  /** Seats taken from this country (a shared slot as its size). */
  n: number;
  /** True when every free seat of the country is used. */
  whole: boolean;
  slots: FreeSlot[];
}

export interface Suggestion {
  countries: SuggestedCountry[];
  /** Seats in the suggestion. */
  total: number;
  /** True when `total` equals the seats asked for. */
  exact: boolean;
}

/** Seat counts a country can give PART of: any k below its total that some set of its free slots (1 to 3 seats each) adds up to. */
function partialAmounts(c: CountrySeats): number[] {
  const reach = new Set<number>([0]);
  for (const slot of c.freeSlots) {
    for (const r of Array.from(reach)) reach.add(r + slot.size);
  }
  const out: number[] = [];
  for (let k = 1; k < c.free; k++) if (reach.has(k)) out.push(k);
  return out;
}

/** The slots that make up exactly k seats of a country: bigger slots first, then smaller, in committee order. */
function pickSlots(c: CountrySeats, k: number): FreeSlot[] {
  if (k >= c.free) return c.freeSlots.slice();
  const ordered = c.freeSlots.map((slot, i) => ({ slot, i })).sort((x, y) => y.slot.size - x.slot.size || x.i - y.i).map(x => x.slot);
  // can(i, left): do slots i.. add up to exactly `left`?
  const memo = new Map<string, boolean>();
  const can = (i: number, left: number): boolean => {
    if (left === 0) return true;
    if (i >= ordered.length || left < 0) return false;
    const key = `${i}:${left}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const ok = can(i + 1, left - ordered[i].size) || can(i + 1, left);
    memo.set(key, ok);
    return ok;
  };
  const picked: FreeSlot[] = [];
  let left = k;
  for (let i = 0; i < ordered.length && left > 0; i++) {
    if (ordered[i].size <= left && can(i + 1, left - ordered[i].size)) {
      picked.push(ordered[i]);
      left -= ordered[i].size;
    }
  }
  return picked;
}

const INF = Number.POSITIVE_INFINITY;

/**
 * ONE set of countries whose free seats add up exactly to `need`, preferring
 * the fewest countries and whole countries: a set of whole countries when one
 * exists, else whole countries plus part of one more. When the conference has
 * fewer free seats than `need`, the largest total it can reach.
 */
export function suggestSeats(countries: CountrySeats[], need: number): Suggestion {
  const empty: Suggestion = { countries: [], total: 0, exact: need <= 0 };
  if (need <= 0) return empty;
  // Bigger countries first, then by name, so ties land on a stable answer.
  const list = countries.filter(c => c.free > 0).sort((a, b) => b.free - a.free || a.name.localeCompare(b.name));
  if (list.length === 0) return { ...empty, exact: false };
  const N = need;
  // dp0[s]: fewest whole countries summing to s. dp1[s]: fewest countries
  // summing to s with exactly one of them taken in part. Back pointers per item.
  const dp0 = new Array<number>(N + 1).fill(INF);
  const dp1 = new Array<number>(N + 1).fill(INF);
  dp0[0] = 0;
  // Per item and sum: the step that improved the state, or null when the item left it as it was.
  type Step = { amt: number; whole: boolean; from: 0 | 1 };
  const steps0: (Step | null)[][] = [];
  const steps1: (Step | null)[][] = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    const parts = partialAmounts(c);
    const prev0 = dp0.slice();
    const prev1 = dp1.slice();
    const row0 = new Array<Step | null>(N + 1).fill(null);
    const row1 = new Array<Step | null>(N + 1).fill(null);
    for (let s = 0; s <= N; s++) {
      // Whole country.
      if (c.free <= s) {
        if (prev0[s - c.free] + 1 < dp0[s]) { dp0[s] = prev0[s - c.free] + 1; row0[s] = { amt: c.free, whole: true, from: 0 }; }
        if (prev1[s - c.free] + 1 < dp1[s]) { dp1[s] = prev1[s - c.free] + 1; row1[s] = { amt: c.free, whole: true, from: 1 }; }
      }
      // Part of this country, the one partial of the set.
      for (const k of parts) {
        if (k > s) break;
        if (prev0[s - k] + 1 < dp1[s]) { dp1[s] = prev0[s - k] + 1; row1[s] = { amt: k, whole: false, from: 0 }; }
      }
    }
    steps0.push(row0);
    steps1.push(row1);
  }

  // The best reachable total: exactly N when possible, else the largest below it.
  let target = -1;
  let layer: 0 | 1 = 0;
  for (let s = N; s > 0; s--) {
    if (dp0[s] < INF && dp0[s] <= dp1[s]) { target = s; layer = 0; break; }
    if (dp1[s] < INF) { target = s; layer = 1; break; }
  }
  if (target <= 0) return { ...empty, exact: false };

  // Walk back. A step recorded at item i applies only when the state at
  // (i, s, layer) was set by item i (it stays null when i left it unchanged).
  const picked: SuggestedCountry[] = [];
  let s = target;
  let L: 0 | 1 = layer;
  for (let i = list.length - 1; i >= 0 && s > 0; i--) {
    const step = (L === 0 ? steps0 : steps1)[i][s];
    if (!step) continue;
    const c = list[i];
    picked.push({ code: c.code, name: c.name, n: step.amt, whole: step.whole, slots: pickSlots(c, step.amt) });
    s -= step.amt;
    L = step.from;
  }
  picked.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const total = picked.reduce((t, p) => t + p.n, 0);
  return { countries: picked, total, exact: total === need };
}

// ── Every country, seat by seat (the pop-up's Allocations tab, owner 21 Oct 2026) ──
//
// "Show all possible countries, not only those free in all committees; show
// which committees each country is available in; add and remove simply."
// Every country that is a delegate slot in ANY committee, A to Z, with one chip
// per SEAT of each committee (a shared country has one per delegate), A to Z by
// committee acronym. A seat is this delegation's, another holder's, or free.
// A seat is matched by (committee, country, seat number); a row with no seat
// number is seat 1, as everywhere else.

export type SeatChipState = 'free' | 'mine' | 'taken';

export interface SeatChip {
  /** committeeId:countryCode:seat, stable across reads. */
  key: string;
  committeeId: string;
  committeeName: string;
  abbreviation: string | null;
  logoUrl: string | null;
  /** The committee's short label (acronym, else its display name), what chips sort by. */
  committeeLabel: string;
  countryCode: string;
  countryName: string;
  /** The place's number inside the slot (1 to 3); internal, never shown. */
  seat: number;
  /** Seats in the slot: 1, 2 or 3. */
  slotSize: number;
  state: SeatChipState;
  /** The allocation on the seat, null when free. */
  allocationId: string | null;
  /** The delegation the allocation names (a block seat), any delegation. */
  holderSocietyId: string | null;
  applicationId: string | null;
  /** Somebody is on the seat (an application or an account). */
  filled: boolean;
  /** This delegation holds it as a block seat (society_id), so an empty one can be taken back. */
  block: boolean;
  /** A custom seat: a custom committee, one with groups, or a seat that is not
   *  a real country (a character). Listed after the countries. */
  custom: boolean;
}

export interface CountryRow {
  code: string;
  name: string;
  /** A custom seat's own crest, when any committee draws one. */
  logoUrl: string | null;
  chips: SeatChip[];
}

const seatCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export function countryMatrix(
  committees: SeatCommittee[],
  societyId: string,
  memberApplicationIds: ReadonlySet<string>,
  label: (name: string, abbreviation: string | null) => string,
): CountryRow[] {
  const byCode = new Map<string, CountryRow>();
  for (const c of committees) {
    const committeeLabel = label(c.name, c.abbreviation);
    const customCommittee = c.committee_type === 'custom' || parseGroups(c.groups).length > 0;
    const bySeat = new Map<string, SeatAllocation>();
    for (const a of c.conference_allocations) {
      const k = `${a.country_code}:${a.seat ?? 1}`;
      if (!bySeat.has(k)) bySeat.set(k, a);
    }
    for (const s of c.committee_country_slots) {
      if (s.is_observer) continue;
      let row = byCode.get(s.country_code);
      if (!row) {
        row = { code: s.country_code, name: s.country_name, logoUrl: s.logo_url ?? null, chips: [] };
        byCode.set(s.country_code, row);
      } else if (!row.logoUrl && s.logo_url) {
        row.logoUrl = s.logo_url;
      }
      const size = slotSize(s);
      for (let seat = 1; seat <= size; seat++) {
        const a = bySeat.get(`${s.country_code}:${seat}`) ?? null;
        const mine = !!a && (a.society_id === societyId || (!!a.application_id && memberApplicationIds.has(a.application_id)));
        row.chips.push({
          key: `${c.id}:${s.country_code}:${seat}`,
          committeeId: c.id, committeeName: c.name, abbreviation: c.abbreviation, logoUrl: c.logo_url, committeeLabel,
          countryCode: s.country_code, countryName: s.country_name,
          seat, slotSize: size,
          state: !a ? 'free' : mine ? 'mine' : 'taken',
          allocationId: a?.id ?? null,
          holderSocietyId: a?.society_id ?? null,
          applicationId: a?.application_id ?? null,
          filled: !!(a && (a.application_id || a.user_id)),
          block: !!a && a.society_id === societyId,
          custom: customCommittee || !isIsoCode(s.country_code),
        });
      }
    }
  }
  const rows = Array.from(byCode.values());
  for (const r of rows) r.chips.sort((a, b) => seatCollator.compare(a.committeeLabel, b.committeeLabel) || a.seat - b.seat);
  return rows.sort((a, b) => seatCollator.compare(a.name, b.name));
}

/** Lower case with the accents taken off, for searching country names. */
export function foldForSearch(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
