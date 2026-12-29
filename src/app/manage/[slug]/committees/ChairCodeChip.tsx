import type { getAuthedClient } from '@/lib/supabase-auth';

// The CHAIR PASSWORD (13 Oct 2026: shown and copied as the 4 digits of chairJoinSuffix
// alone, no longer as "{session code}-{suffix}"; the join page asks for exactly that).
// Since 26 Nov 2026 (owner) it is shown for every conference room: session_join_rules
// answers chairs_open true for a conference room, so the password works even with
// chairs seated (an emergency or last-minute chair). Chairs seated with their
// Gavelling account still go in without it. Nothing else under /manage shows it.
//
// Open or gated is decided by the server's own `session_join_rules(p_code)`
// (its `chairs_open`), the same RPC the join page reads, so the card can never
// disagree with the door it opens. It fails closed: any error, a missing
// suffix, or a committee without a linked session shows nothing.

type Client = ReturnType<typeof getAuthedClient>;

/** One batched pass for the whole grid: one `committees` read for every
 *  suffix, then `session_join_rules` per session in parallel. Returns the chair
 *  password (the 4-digit suffix) keyed by conference_committees.id, wherever session_join_rules
 *  says chairs_open (every conference room since 26 Nov 2026). */
export async function loadOpenDaisChairCodes(
  supabase: Client,
  rows: { id: string; session_id: string | null }[],
): Promise<Record<string, string>> {
  const linked = rows.filter(r => !!r.session_id);
  if (linked.length === 0) return {};
  try {
    const { data, error } = await supabase
      .from('committees')
      .select('id, code, settings')
      .in('id', linked.map(r => r.session_id as string));
    if (error || !data) return {};
    type SessionRow = { id: string; code: string | null; settings: { chairJoinSuffix?: unknown } | null };
    const byId = new Map((data as SessionRow[]).map(s => [s.id, s]));
    const entries = await Promise.all(linked.map(async (r): Promise<[string, string] | null> => {
      const s = byId.get(r.session_id as string);
      const suffix = s?.settings?.chairJoinSuffix;
      if (!s?.code || typeof suffix !== 'string' || suffix === '') return null;
      const { data: rules, error: rulesError } = await supabase.rpc('session_join_rules', { p_code: s.code });
      if (rulesError || (rules as { chairs_open?: boolean } | null)?.chairs_open !== true) return null;
      return [r.id, suffix];
    }));
    return Object.fromEntries(entries.filter((e): e is [string, string] => e !== null));
  } catch {
    return {};
  }
}
