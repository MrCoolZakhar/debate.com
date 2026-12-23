// Emails to many people, in parts. Three limits, each met by a real conference (MUNIK expects 1,400):
//   - one read with hundreds of ids in its address is refused,
//   - one insert of a thousand rendered emails is megabytes and can time out,
//   - over 600 emails due within 10 minutes PAUSE ALL of Gavelling's email (email_burst_check).
// So reads go 100 ids at a time, and each 100 emails leave 10 minutes after the 100 before.

import type { SupabaseClient } from '@supabase/supabase-js';
import { chunk } from '@/lib/fetchAllRows';

const PART = 100;
const PART_GAP_MS = 10 * 60_000;

export interface PartsError { message: string; hint?: string | null; code?: string | null }

/** One read per 100 ids, in the order given; the first refused part is the answer's error. */
export async function readInParts(
  ids: string[],
  read: (part: string[]) => PromiseLike<{ data: unknown; error: PartsError | null }>,
): Promise<{ data: unknown[] | null; error: PartsError | null }> {
  const out: unknown[] = [];
  for (const group of chunk(chunk(ids, PART), 4)) {
    const answers = await Promise.all(group.map(read));
    for (const a of answers) {
      if (a.error) return { data: null, error: a.error };
      out.push(...((a.data as unknown[] | null) ?? []));
    }
  }
  return { data: out, error: null };
}

/** Queue rows 100 at a time. `saved` holds what is in the outbox, also when a later part is refused. */
export async function insertOutboxInParts<T extends object>(
  supabase: SupabaseClient,
  rows: T[],
  startAt?: string | null,
): Promise<{ saved: T[]; error: PartsError | null }> {
  const saved: T[] = [];
  const start = startAt ? new Date(startAt).getTime() : Date.now();
  for (const [i, part] of chunk(rows, PART).entries()) {
    const later = i > 0 ? { send_after: new Date(start + i * PART_GAP_MS).toISOString() } : null;
    const { error } = await supabase.from('email_outbox').insert(later ? part.map(r => ({ ...r, ...later })) : part);
    if (error) return { saved, error };
    saved.push(...part);
  }
  return { saved, error: null };
}
