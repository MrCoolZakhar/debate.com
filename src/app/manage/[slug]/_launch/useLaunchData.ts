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

export function useLaunchData(
  conference: Conference,
  apps: LaunchAppRow[],
  acceptedChairs: number,
  money: ConferenceMoney | null,
  publicUrl: string,
): LaunchData & { loaded: boolean } {
  const [committees, setCommittees] = useState<LaunchCommittee[]>([]);
  const [roles, setRoles] = useState<LaunchRole[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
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

  const reload = useCallback(() => setTick(t => t + 1), []);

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

  return { conference, committees, roles, counts, money, publicUrl, reload, loaded };
}
