// societySeats.ts: which seats a delegation holds and which seats are free.
//
// Pure, no I/O. The Delegations tab, the delegation pop-up's Allocations tab and the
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

function slotSize(s: SeatSlot): number {
  return Math.max(1, Math.round(s.delegation_size || 1));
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
