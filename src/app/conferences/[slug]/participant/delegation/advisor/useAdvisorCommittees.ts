'use client';

// The faculty advisor's Committees section: only the committees the advisor's
// delegation sits in, with its people and open seats in each.
//
// Sources (all reads, keyed on ids, never on a token):
//   the delegation's seats   my_advisor_delegation() (the board's own read, shared
//                            cache in src/lib/advisorDelegation.ts): every seat of
//                            the caller's society in this conference, block seats
//                            with nobody in them included, plus the live room code
//   the committees           conference_committees (anon: id, name, abbreviation,
//                            logo_url, topics), as the conference page reads them
//   when the live room opens the conference's first day (my_advisor_delegation's
//                            startDate / endDate / timezone, conferenceWindow.ts);
//                            the old advisor release date is not read (owner, 23 Oct 2026)
//   the people's photos      my_delegation_roster(p_society) (avatar_url), matched
//                            to a seat by committee, country and name; its `sent`
//                            flag hides a person's seat the organisers have not
//                            sent yet (prompt 84)
//
// A seat with no application and no name is an Open seat (my_advisor_delegation
// returns role null and studentName null only for a block seat).

import { useEffect, useMemo, useState } from 'react';
import { supabase as anonSupabase } from '@/lib/supabase';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { committeeDisplayName } from '@/lib/presetNames';
import { useMyAdvisorDelegation } from '@/lib/advisorDelegation';
import type { ConferenceDates } from '@/lib/advisorBoard/conferenceWindow';

export interface AdvisorSeatPerson {
  name: string | null;
  role: string | null;
  avatarUrl: string | null;
}

export interface AdvisorCommitteeSeat {
  key: string;
  countryName: string;
  countryCode: string | null;
  seat: number;
  /** Null for an Open seat. */
  person: AdvisorSeatPerson | null;
}

export interface AdvisorCommittee {
  key: string;
  /** conference_committees.id, null when the committee list could not be matched. */
  id: string | null;
  name: string;
  abbreviation: string | null;
  logoUrl: string | null;
  topics: string[];
  sessionCode: string | null;
  seats: AdvisorCommitteeSeat[];
  /** How many of the delegation's people sit here (open seats not counted). */
  people: number;
}

export type AdvisorCommitteesState =
  | { kind: 'loading' }
  | { kind: 'error'; retry: () => void }
  /** my_advisor_delegation has no delegation for this conference: the old all-committees card. */
  | { kind: 'no-delegation' }
  | { kind: 'ready'; committees: AdvisorCommittee[]; dates: ConferenceDates };

interface CommitteeMeta {
  id: string;
  name: string;
  abbreviation: string | null;
  logo_url: string | null;
  topics: string[] | null;
}

interface RosterPhoto {
  key: string;
  url: string;
}

/** What the roster says about one person's seat: committee|country|name, and whether the organisers sent it. */
interface RosterSeat {
  place: string;
  key: string;
  sent: boolean;
}

const lc = (v: string | null | undefined) => (v ?? '').trim().toLowerCase();

export function useAdvisorCommittees(conferenceId: string, societyId: string): AdvisorCommitteesState {
  const delegation = useMyAdvisorDelegation();
  const [meta, setMeta] = useState<{ key: string; committees: CommitteeMeta[] } | null>(null);
  const [photos, setPhotos] = useState<{ key: string; list: RosterPhoto[]; seats: RosterSeat[] | null } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { data: ccData } = await anonSupabase.from('conference_committees')
          .select('id, name, abbreviation, logo_url, topics')
          .eq('conference_id', conferenceId);
        if (!alive) return;
        setMeta({ key: conferenceId, committees: (ccData ?? []) as CommitteeMeta[] });
      } catch {
        // The seats still render from my_advisor_delegation, with the emblem chain's fallbacks.
        if (alive) setMeta({ key: conferenceId, committees: [] });
      }
    })();
    return () => { alive = false; };
  }, [conferenceId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!alive) return;
        if (!c) { setPhotos({ key: societyId, list: [], seats: null }); return; }
        const { data, error } = await c.rpc('my_delegation_roster', { p_society: societyId });
        if (!alive) return;
        if (error) { setPhotos({ key: societyId, list: [], seats: null }); return; }
        const members = ((data as { members?: unknown } | null)?.members ?? []) as {
          name?: string | null; avatar_url?: string | null;
          allocation?: { committee?: string | null; country_name?: string | null; sent?: boolean | null } | null;
        }[];
        const list: RosterPhoto[] = [];
        const seats: RosterSeat[] = [];
        for (const m of Array.isArray(members) ? members : []) {
          if (!m?.allocation) continue;
          const place = `${lc(m.allocation.committee)}|${lc(m.allocation.country_name)}`;
          const key = `${place}|${lc(m.name)}`;
          seats.push({ place, key, sent: m.allocation.sent === true });
          if (m.avatar_url) list.push({ key, url: m.avatar_url });
        }
        setPhotos({ key: societyId, list, seats });
      } catch {
        // Photos are a nicety; without the roster no person's seat is shown (see below).
        if (alive) setPhotos({ key: societyId, list: [], seats: null });
      }
    })();
    return () => { alive = false; };
  }, [societyId]);

  const conference = delegation.conferences.find(c => c.conferenceId === conferenceId) ?? null;
  const metaHere = meta?.key === conferenceId ? meta : null;
  const photoMap = useMemo(() => {
    const m = new Map<string, string>();
    if (photos?.key === societyId) for (const p of photos.list) m.set(p.key, p.url);
    return m;
  }, [photos, societyId]);

  // Only SENT seats show a person (prompt 84, note 34). my_advisor_delegation has no
  // sent flag, so each person's seat is checked against the roster's: a seat shows
  // when the roster has that person there sent, or (the names not matching) the
  // place holds a sent seat. Until the roster is read, or when it cannot be, no
  // person's seat shows; open seats always do.
  const sentIndex = useMemo(() => {
    const seats = photos?.key === societyId ? photos.seats : null;
    if (!seats) return null;
    return {
      byKey: new Map(seats.map(r => [r.key, r.sent] as const)),
      placeSent: new Set(seats.filter(r => r.sent).map(r => r.place)),
    };
  }, [photos, societyId]);

  const committees = useMemo<AdvisorCommittee[] | null>(() => {
    if (!conference) return null;
    const byKey = new Map<string, AdvisorCommittee>();
    const all = metaHere?.committees ?? [];
    for (const s of conference.seats) {
      const open = !s.studentName && !s.role;
      // A person in a seat the organisers have not sent yet: the seat (and a committee
      // holding only such seats) is not shown at all.
      if (!open) {
        const place = `${lc(s.committeeName)}|${lc(s.countryName)}`;
        const exact = sentIndex?.byKey.get(`${place}|${lc(s.studentName)}`);
        const sent = !sentIndex ? false : exact !== undefined ? exact : sentIndex.placeSent.has(place);
        if (!sent) continue;
      }
      const match = all.find(c => c.name === s.committeeName && lc(c.abbreviation) === lc(s.committeeAbbreviation))
        ?? all.find(c => c.name === s.committeeName)
        ?? null;
      const key = match?.id ?? `name:${s.committeeName}|${s.committeeAbbreviation ?? ''}`;
      let entry = byKey.get(key);
      if (!entry) {
        entry = {
          key,
          id: match?.id ?? null,
          name: s.committeeName,
          abbreviation: s.committeeAbbreviation ?? match?.abbreviation ?? null,
          logoUrl: match?.logo_url ?? null,
          topics: (match?.topics ?? []).filter(t => typeof t === 'string' && t.trim()),
          sessionCode: null,
          seats: [],
          people: 0,
        };
        byKey.set(key, entry);
      }
      if (!entry.sessionCode && s.sessionCode) entry.sessionCode = s.sessionCode;
      const person: AdvisorSeatPerson | null = open ? null : {
        name: s.studentName,
        role: s.role,
        avatarUrl: photoMap.get(`${lc(s.committeeName)}|${lc(s.countryName)}|${lc(s.studentName)}`) ?? null,
      };
      if (person) entry.people += 1;
      entry.seats.push({
        key: `${s.countryCode ?? s.countryName}|${s.seat}|${entry.seats.length}`,
        countryName: s.countryName,
        countryCode: s.countryCode,
        seat: s.seat,
        person,
      });
    }
    const out = [...byKey.values()];
    for (const c of out) {
      c.seats.sort((a, b) => a.countryName.localeCompare(b.countryName) || a.seat - b.seat);
    }
    const label = (c: AdvisorCommittee) => (c.abbreviation ?? '').trim() || committeeDisplayName(c.name, c.abbreviation);
    return out.sort((a, b) => b.people - a.people || label(a).localeCompare(label(b)) || a.name.localeCompare(b.name));
  }, [conference, metaHere, photoMap, sentIndex]);

  // Once anything was read it stays on screen through a re-read (no loader).
  // Waits for the roster too, so a sent seat never pops in after the page drew without it.
  const rosterRead = photos?.key === societyId;
  if (conference && committees && metaHere && rosterRead) {
    if (!conference.societyName && conference.seats.length === 0) return { kind: 'no-delegation' };
    return {
      kind: 'ready',
      committees,
      dates: { startDate: conference.startDate, endDate: conference.endDate, timezone: conference.timezone, datesTbd: conference.datesTbd },
    };
  }
  if (delegation.status === 'loading' || !metaHere || (conference && !rosterRead)) return { kind: 'loading' };
  if (delegation.status === 'error') return { kind: 'error', retry: delegation.reload };
  return { kind: 'no-delegation' };
}
