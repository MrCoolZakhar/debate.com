// A real first and last name before applying or publishing (Peter, 22 Dec 2026).
// The database refuses both on its own (name_required_to_apply / _publish);
// these open the name pop-up instead of leaving the person at an error.

import type { SupabaseClient } from '@supabase/supabase-js';
import { nameProblem, tidyName } from './personName';
import { openNameGate, type NameGateReason } from './nameGateEvents';

/** The signed-in person's own name, or null when it could not be read. */
async function readMyName(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await client.from('profiles').select('display_name').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  return tidyName((data as { display_name: string | null }).display_name);
}

/** True when the person may carry on. Otherwise opens the name pop-up and
 *  returns false. A failed read lets them through: the database still checks. */
export async function ensureRealName(client: SupabaseClient, userId: string, reason: NameGateReason): Promise<boolean> {
  const name = await readMyName(client, userId);
  if (name === null || nameProblem(name) === null) return true;
  openNameGate(reason, { current: name });
  return false;
}

export function isNameRefusal(error: unknown, reason: NameGateReason): boolean {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.includes(`name_required_to_${reason}`);
}

/** When `error` is the database refusing on the name, opens the pop-up and returns true. */
export function openNameGateOnRefusal(error: unknown, client: SupabaseClient, userId: string, reason: NameGateReason): boolean {
  if (!isNameRefusal(error, reason)) return false;
  void readMyName(client, userId).then((name) => openNameGate(reason, { current: name ?? '' }));
  return true;
}
