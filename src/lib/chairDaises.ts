// chairDaises.ts: which committees a chair sits on.
//
// A chair's committee is `conference_committees.chair_user_ids`. Their
// application's own `assigned_committee_id` is empty for most of them (a chair
// invited to a committee, or added from Committees, never gets one), so an
// email that read only the application told two chairs in three nothing about
// their committee (found 23 Dec 2026).

import type { getAuthedClient } from '@/lib/supabase-auth';

export interface ChairDais {
  id: string;
  abbreviation: string | null;
  name: string;
  logo_url: string | null;
  topics: string[] | null;
  session_code: string | null;
}

/** Every committee each of these people chairs at this conference. One read.
 *  Throws when the read fails: an email must never tell a chair "no committee
 *  yet" because we could not look. */
export async function loadChairDaises(
  supabase: ReturnType<typeof getAuthedClient>,
  conferenceId: string,
  userIds: (string | null)[],
): Promise<Map<string, ChairDais[]>> {
  const out = new Map<string, ChairDais[]>();
  const ids = new Set(userIds.filter((id): id is string => !!id));
  if (ids.size === 0) return out;
  const { data, error } = await supabase
    .from('conference_committees')
    .select('id, abbreviation, name, logo_url, topics, session_code, chair_user_ids')
    .eq('conference_id', conferenceId)
    .order('name');
  if (error) throw error;
  for (const { chair_user_ids, ...c } of (data ?? []) as (ChairDais & { chair_user_ids: string[] | null })[]) {
    for (const uid of chair_user_ids ?? []) {
      if (ids.has(uid)) out.set(uid, [...(out.get(uid) ?? []), c]);
    }
  }
  return out;
}
