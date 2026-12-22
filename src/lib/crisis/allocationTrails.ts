'use client';

// Gavelling Crisis: "Old Name - New Name" on a person's seat (owner, 22 Dec 2026: a spare or a swapped character is, in effect,
// more than one allocation). crisis_allocation_trails (SQL 074) returns { user_id: [earlier character names, oldest first] };
// organisers get everyone, anybody else only themselves. One read, kept 30 s. A failed read shows nothing extra.

import { createContext, createElement as h, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';

export type AllocationTrails = Record<string, string[]>;

const NONE: AllocationTrails = {};
const NO_NAMES: string[] = [];
const TTL_MS = 30_000;
const cache = new Map<string, { at: number; stamp: string; read: Promise<AllocationTrails> }>();

/** Provided by the Manage allocations page, read by its seat chips and the committee pop-up. */
export const AllocationTrailsContext = createContext<AllocationTrails>(NONE);

async function read(conferenceId: string): Promise<AllocationTrails> {
  const client = await getFreshAuthedClient();
  if (!client) return NONE;
  const { data, error } = await client.rpc('crisis_allocation_trails', { p_conference: conferenceId });
  if (error) throw error;
  return data && typeof data === 'object' ? (data as AllocationTrails) : NONE;
}

/** `stamp` describes the seats on screen: a different one reads again even inside the 30 s. */
function loadAllocationTrails(conferenceId: string, viewerId: string, stamp: string): Promise<AllocationTrails> {
  const key = `${conferenceId}:${viewerId}`;
  const hit = cache.get(key);
  if (hit && hit.stamp === stamp && Date.now() - hit.at < TTL_MS) return hit.read;
  const next = read(conferenceId).catch(() => { cache.delete(key); return NONE; });
  cache.set(key, { at: Date.now(), stamp, read: next });
  return next;
}

/** Every trail the signed-in person may see at this conference. Pass null to read nothing (no crisis committee). */
export function useAllocationTrails(conferenceId: string | null | undefined, stamp = ''): AllocationTrails {
  const { session } = useAuth();
  const viewerId = session?.user.id ?? null;
  const [answer, setAnswer] = useState<{ key: string; trails: AllocationTrails } | null>(null);
  const key = conferenceId && viewerId ? `${conferenceId}:${viewerId}` : null;

  useEffect(() => {
    if (!conferenceId || !viewerId) return;
    let alive = true;
    void loadAllocationTrails(conferenceId, viewerId, stamp).then(trails => {
      if (alive) setAnswer({ key: `${conferenceId}:${viewerId}`, trails });
    });
    return () => { alive = false; };
  }, [conferenceId, viewerId, stamp]);

  return key && answer?.key === key ? answer.trails : NONE;
}

/** The signed-in person's own earlier characters, from their crisis committee seat. Pass null for any other committee. */
export function useMyAllocationTrail(conferenceCommitteeId: string | null | undefined): string[] {
  const { session } = useAuth();
  const viewerId = session?.user.id ?? null;
  const [conference, setConference] = useState<{ committeeId: string; id: string } | null>(null);

  useEffect(() => {
    if (!conferenceCommitteeId || !viewerId) return;
    let alive = true;
    void (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const { data } = await client.from('conference_committees').select('conference_id').eq('id', conferenceCommitteeId).maybeSingle();
        const id = (data as { conference_id?: string } | null)?.conference_id;
        if (alive && id) setConference({ committeeId: conferenceCommitteeId, id });
      } catch { /* nothing extra is shown */ }
    })();
    return () => { alive = false; };
  }, [conferenceCommitteeId, viewerId]);

  const conferenceId = conference && conference.committeeId === conferenceCommitteeId ? conference.id : null;
  const trails = useAllocationTrails(conferenceId, conferenceCommitteeId ?? '');
  return (viewerId && conferenceId ? trails[viewerId] : undefined) ?? NO_NAMES;
}

/** The earlier names worth showing beside the seat held now. */
export function earlierNames(trail: string[] | undefined, current: string): string[] {
  if (!trail?.length) return NO_NAMES;
  const now = current.trim().toLowerCase();
  return [...new Set(trail.map(n => n.trim()).filter(n => n && n.toLowerCase() !== now))];
}

/** "Old Name - New Name": the old ones struck and lighter, the seat held now (`children`) as it always is. Wraps, never cut. */
export function SeatTrail({ trail, current, children }: { trail: string[] | undefined; current: string; children: ReactNode }) {
  const old = earlierNames(trail, current);
  if (old.length === 0) return children;
  return h(
    'span',
    { style: { overflowWrap: 'anywhere' } },
    ...old.flatMap(name => [
      h('span', { key: name, style: { textDecoration: 'line-through', opacity: 0.55, fontWeight: 500 } }, name),
      ' - ',
    ]),
    children,
  );
}
