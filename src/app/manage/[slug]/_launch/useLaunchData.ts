'use client';

/**
 * One read for the launch track: the committees (with their seats and
 * countries) and the application roles (with fees and windows). Keyed on the
 * conference id; `reload()` re-reads after a step saves. Applications and
 * money are already read by the dashboard and come in as arguments.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import type { Conference } from '@/app/manage/[slug]/layout';
import type { ConferenceMoney } from '@/lib/conferenceMoney';
import type { LaunchCommittee, LaunchCounts, LaunchData, LaunchRole } from './launchTypes';

type SlotRow = { country_code: string | null; country_name: string | null; delegation_size: number | null };
type CommitteeRow = Omit<LaunchCommittee, 'seats' | 'countries'> & { committee_country_slots: SlotRow[] | null };

export interface LaunchAppRow { role: string; status: string }

/** What the database knows about the launch track beyond the old checklist. */
export interface LaunchServerState {
  /** conferences.shared_at is set. */
  shared: boolean;
  /** conferences.launch_skipped: steps the organiser moved past. */
  skipped: string[];
  /** done per key from conference_setup_status(); has 'share' and 'tour' once the new keys are on (the tour is the sidebar walkthrough now). */
  keys: Record<string, boolean>;
}

/** Applications that came in (not unclaimed imports, withdrawn or unpaid ones). */
export interface LaunchReceived { total: number; week: number }

export function useLaunchData(
  conference: Conference,
  apps: LaunchAppRow[],
  acceptedChairs: number,
  money: ConferenceMoney | null,
  publicUrl: string,
): LaunchData & { loaded: boolean; serverLoaded: boolean; server: LaunchServerState; received: LaunchReceived | null; reloadServer: () => void } {
  const [committees, setCommittees] = useState<LaunchCommittee[]>([]);
  const [roles, setRoles] = useState<LaunchRole[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const [server, setServer] = useState<LaunchServerState>({ shared: false, skipped: [], keys: {} });
  const [serverLoaded, setServerLoaded] = useState(false);
  const [received, setReceived] = useState<LaunchReceived | null>(null);
  const [serverTick, setServerTick] = useState(0);
  const seq = useRef(0);
  const serverSeq = useRef(0);
  const receivedSeq = useRef(0);
  const confId = conference.id;
  const appCount = apps.length;

  useEffect(() => {
    const mine = ++seq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== seq.current) return;
      const [cRes, rRes] = await Promise.all([
        client
          .from('conference_committees')
          .select('id, name, abbreviation, logo_url, topics, delegation_size, chair_user_ids, committee_country_slots(country_code, country_name, delegation_size)')
          .eq('conference_id', confId)
          .order('name', { ascending: true }),
        client
          .from('application_role_configs')
          .select('id, role, is_enabled, applications_open_at, applications_close_at, fee_amount, fee_currency, fee_phases, custom_questions')
          .eq('conference_id', confId),
      ]);
      if (mine !== seq.current) return;
      // A failed read keeps what we had: never wipe the track on a blip.
      if (!cRes.error) {
        setCommittees(((cRes.data ?? []) as unknown as CommitteeRow[]).map(c => {
          const slots = c.committee_country_slots ?? [];
          return {
            id: c.id, name: c.name, abbreviation: c.abbreviation, logo_url: c.logo_url,
            topics: c.topics, delegation_size: c.delegation_size, chair_user_ids: c.chair_user_ids,
            seats: slots.reduce((n, s) => n + (s.delegation_size ?? 1), 0),
            countries: slots.map(s => ({ code: s.country_code, name: s.country_name ?? '' })),
          };
        }));
      }
      if (!rRes.error) setRoles((rRes.data ?? []) as LaunchRole[]);
      setLoaded(true);
    })();
  }, [confId, tick]);

  // The launch columns on the conference row and the server's own step answer
  // (share and tour keys once store_flags launch_track_keys is on). A failed
  // read keeps what we had.
  useEffect(() => {
    const mine = ++serverSeq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== serverSeq.current) return;
      const [rowRes, statusRes] = await Promise.all([
        client.from('conferences').select('shared_at, launch_skipped').eq('id', confId).maybeSingle(),
        client.rpc('conference_setup_status', { p_conference_id: confId }),
      ]);
      if (mine !== serverSeq.current) return;
      setServerLoaded(true);
      setServer(prev => {
        const next = { ...prev };
        if (!rowRes.error && rowRes.data) {
          const r = rowRes.data as { shared_at: string | null; launch_skipped: string[] | null };
          next.shared = !!r.shared_at;
          next.skipped = Array.isArray(r.launch_skipped) ? r.launch_skipped : [];
        }
        const items = (statusRes.data as { items?: { key?: unknown; done?: unknown }[] } | null)?.items;
        if (!statusRes.error && Array.isArray(items)) {
          const keys: Record<string, boolean> = {};
          for (const i of items) if (typeof i.key === 'string') keys[i.key] = i.done === true;
          next.keys = keys;
        }
        return next;
      });
    })();
  }, [confId, serverTick, conference.is_verified]);

  // Applications received: two head counts, no rows downloaded. Live ones only:
  // someone with an account (an invited-but-unclaimed import has none), not
  // withdrawn and not an unpaid Pay-when-they-apply draft. Re-read when the
  // dashboard's own application list changes size.
  useEffect(() => {
    const mine = ++receivedSeq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== receivedSeq.current) return;
      const base = () => client
        .from('applications')
        .select('id', { count: 'exact', head: true })
        .eq('conference_id', confId)
        .not('user_id', 'is', null)
        .not('status', 'in', '(withdrawn,payment_pending)');
      const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const [allRes, weekRes] = await Promise.all([base(), base().gte('submitted_at', weekAgo)]);
      if (mine !== receivedSeq.current) return;
      if (allRes.error) return;
      setReceived({ total: allRes.count ?? 0, week: weekRes.error ? 0 : weekRes.count ?? 0 });
    })();
  }, [confId, appCount]);

  const reload = useCallback(() => setTick(t => t + 1), []);
  const reloadServer = useCallback(() => setServerTick(t => t + 1), []);

  const counts = useMemo<LaunchCounts>(() => {
    let delegates = 0, advisors = 0, observers = 0;
    for (const a of apps) {
      if (a.role === 'delegate' || a.role === 'head-delegate') delegates++;
      else if (a.role === 'faculty-advisor') advisors++;
      else if (a.role === 'observer') observers++;
    }
    const chairs = acceptedChairs;
    return {
      delegates, advisors, chairs, observers,
      total: delegates + advisors + chairs + observers,
      expected: conference.expected_delegates ?? 0,
    };
  }, [apps, acceptedChairs, conference.expected_delegates]);

  return { conference, committees, roles, counts, money, publicUrl, reload, loaded, serverLoaded, server, received, reloadServer };
}
