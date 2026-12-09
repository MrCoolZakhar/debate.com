// The {{fee}} token for every email (prompt 59, 9 Dec 2026): what the person really owes, read from their
// invoices through money_for_applications, never rebuilt from the role settings. Owed above 0 is the /pay
// total; else the ticket's own amount (so "Fee covered" style emails still name their fee); else no entry.
// A failed read returns an empty map and never throws: a missing {{fee}} takes the missing-field path
// (default copy, flagged to the organiser), never a role price.

import type { SupabaseClient } from '@supabase/supabase-js';
import { formatFee } from '@/lib/utils';

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

export async function readFeeTokens(client: SupabaseClient, applicationIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(applicationIds.filter(Boolean))];
  if (ids.length === 0) return out;
  try {
    const { data, error } = await client.rpc('money_for_applications', { p_application_ids: ids });
    if (error || !Array.isArray(data)) return out;
    for (const raw of data) {
      const r = (raw ?? {}) as Record<string, unknown>;
      const id = typeof r.application_id === 'string' ? r.application_id : null;
      if (!id) continue;
      const currency = typeof r.currency === 'string' && r.currency ? r.currency : 'USD';
      const owed = num(r.owed_cents);
      const ticket = (r.ticket ?? null) as Record<string, unknown> | null;
      const ticketAmount = ticket ? num(ticket.amount_cents) : 0;
      const cents = owed > 0 ? owed : ticketAmount > 0 ? ticketAmount : 0;
      if (cents > 0) out.set(id, formatFee(cents / 100, currency));
    }
  } catch {
    return new Map();
  }
  return out;
}
