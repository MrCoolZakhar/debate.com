'use client';

/**
 * One read for the launch track: the committees (with their seats and
 * countries) and the application roles (with fees and windows). Keyed on the
 * conference id; `reload()` re-reads after a step saves.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import type { Conference } from '@/app/manage/[slug]/layout';
import type { LaunchCommittee, LaunchData, LaunchRole } from './launchTypes';

type SlotRow = { country_code: string | null; country_name: string | null; delegation_size: number | null };
type CommitteeRow = Omit<LaunchCommittee, 'seats' | 'countries'> & { committee_country_slots: SlotRow[] | null };

export interface LaunchAppRow { role: string; status: string; submitted_at: string | null; attending: boolean | null }

/** What the database knows about the launch track beyond the old checklist. */
export interface LaunchServerState {
  /** conferences.shared_at is set. */
  shared: boolean;
  /** conferences.launch_skipped: steps the organiser moved past. */
  skipped: string[];
  /** done per key from conference_setup_status(); has 'share' and 'tour' once the new keys are on (the tour is the sidebar walkthrough now). */
  keys: Record<string, boolean>;
}

export function useLaunchData(
  conference: Conference,
  publicUrl: string,
  /** The server's own answer per checklist key (conference_setup_status), read ONCE by the
   *  dashboard page and shared: this hook never asks for it again. */
  statusKeys: Record<string, boolean>,
  statusLoaded: boolean,
): LaunchData & { loaded: boolean; serverLoaded: boolean; server: LaunchServerState; reloadServer: () => void } {
  const [committees, setCommittees] = useState<LaunchCommittee[]>([]);
  const [roles, setRoles] = useState<LaunchRole[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const [row, setRow] = useState<{ shared: boolean; skipped: string[] }>({ shared: false, skipped: [] });
  const [rowLoaded, setRowLoaded] = useState(false);
  const [serverTick, setServerTick] = useState(0);
  const seq = useRef(0);
  const serverSeq = useRef(0);
  const confId = conference.id;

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

  // The launch columns on the conference row. (The server's own step answer, the
  // share and tour keys once store_flags launch_track_keys is on, is read once by
  // the dashboard page and comes in as statusKeys.) A failed read keeps what we had.
  useEffect(() => {
    const mine = ++serverSeq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== serverSeq.current) return;
      const rowRes = await client.from('conferences').select('shared_at, launch_skipped').eq('id', confId).maybeSingle();
      if (mine !== serverSeq.current) return;
      setRowLoaded(true);
      if (!rowRes.error && rowRes.data) {
        const r = rowRes.data as { shared_at: string | null; launch_skipped: string[] | null };
        setRow({ shared: !!r.shared_at, skipped: Array.isArray(r.launch_skipped) ? r.launch_skipped : [] });
      }
    })();
  }, [confId, serverTick]);

  const server = useMemo<LaunchServerState>(
    () => ({ shared: row.shared, skipped: row.skipped, keys: statusKeys }),
    [row, statusKeys],
  );
  const serverLoaded = rowLoaded && statusLoaded;

  const reload = useCallback(() => setTick(t => t + 1), []);
  const reloadServer = useCallback(() => setServerTick(t => t + 1), []);

  return { conference, committees, roles, publicUrl, reload, loaded, serverLoaded, server, reloadServer };
}
