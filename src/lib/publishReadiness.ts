// What a conference needs before it can be public. 22 Nov 2026 (owner): a logo, a banner and at
// least one committee. 4 Dec 2026 (Peter): only the banner stays required. The logo and the
// committees became optional, because forcing them made organisers leave the creation wizard (a
// third of the people who reached the committees step stopped there) or add one placeholder
// committee and never another. Committees are added in the dashboard's launch track instead, and
// the checkmark still needs one. A banner is always set by the wizard (a random bundled preset
// until the organiser picks one), so this only stops an older conference that has none.
// This is the rule for every later Publish (the manage header and the Settings switch).

import type { getAuthedClient } from '@/lib/supabase-auth';

type Client = ReturnType<typeof getAuthedClient>;

export interface PublishFacts {
  logo_url?: string | null;
  banner_url?: string | null;
}

/** The missing items, in plain words ("a banner"). The committee count is kept in the signature
 *  for the callers but no longer decides anything. */
export function publishMissing(conf: PublishFacts, _committeeCount?: number): string[] { // eslint-disable-line @typescript-eslint/no-unused-vars
  const missing: string[] = [];
  if (!conf.banner_url?.trim()) missing.push('a banner');
  return missing;
}

/** "Add a banner before publishing." / null when nothing is missing. */
export function publishBlockSentence(missing: string[]): string | null {
  if (missing.length === 0) return null;
  const list = missing.length === 1
    ? missing[0]
    : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
  return `Add ${list} before publishing.`;
}

/**
 * Answers what is still missing. It reads nothing any more (the committee count used to be read
 * here); the client and id stay in the signature so the two callers are unchanged, and `error` is
 * always null.
 */
export async function checkPublishReady(
  _client: Client,
  _conferenceId: string,
  conf: PublishFacts,
): Promise<{ missing: string[]; sentence: string | null; error: unknown | null }> {
  const missing = publishMissing(conf);
  return { missing, sentence: publishBlockSentence(missing), error: null };
}
