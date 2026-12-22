// remindMe.ts: the "Remind me" bell on a conference page (owner, 22 Dec 2026).
//
// A reminder IS a 'want' conference pick (src/lib/conferencePicks.ts): the hourly job
// conference-pick-open-emails sends one email when that conference takes applications on Gavelling.
// set_my_conference_picks REPLACES the person's whole set, typed-in conferences included, so every
// write here reads the set first, strictly, and writes nothing when that read fails.
//
// What the job never emails, so the bell must not promise it: a conference that is over, one already
// taking applications when picked (the database marks it as told), a Gavelling listing while it is a
// listing (only after its organisers claim it and open applications), and anyone who turned off
// Conference Announcements on their profile.

import type { SupabaseClient } from '@supabase/supabase-js';
import { chosenFromMyPicks, saveMyPicks, type ChosenPick, type MyPick, type PickConference } from '@/lib/conferencePicks';

/** The database keeps 60 conferences of a set and drops the rest in no particular order. */
const MAX_PICKED = 60;

export interface ReminderState {
  on: boolean;
  /** The person turned these emails off on their profile. */
  emailsOff: boolean;
}

interface OwnPick { kind: string; open_notified_at: string | null }

async function readOwnPick(client: SupabaseClient, conferenceId: string): Promise<OwnPick | null | undefined> {
  const { data, error } = await client.from('conference_picks')
    .select('kind, open_notified_at').eq('conference_id', conferenceId).maybeSingle();
  if (error) return undefined;
  return (data as OwnPick | null) ?? null;
}

/** A pick whose one email has already gone is not a waiting reminder. */
const isWaiting = (p: OwnPick | null | undefined): boolean => p?.kind === 'want' && !p.open_notified_at;

/** null when it could not be read. */
export async function readReminder(client: SupabaseClient, userId: string, conferenceId: string): Promise<ReminderState | null> {
  try {
    const [pick, prefs] = await Promise.all([
      readOwnPick(client, conferenceId),
      client.from('profiles').select('notify_email_marketing').eq('id', userId).maybeSingle(),
    ]);
    if (pick === undefined) return null;
    return {
      on: isWaiting(pick),
      emailsOff: (prefs.data as { notify_email_marketing?: boolean | null } | null)?.notify_email_marketing === false,
    };
  } catch {
    return null;
  }
}

/** Not fetchMyPicks: that reads an answer of the wrong shape as "no picks", and saving over it would wipe them. */
async function readWholeSet(client: SupabaseClient): Promise<ChosenPick[] | null> {
  const { data, error } = await client.rpc('my_conference_picks');
  if (error || !Array.isArray(data)) return null;
  // A 'want' for a conference that is over must not be sent again: the database would save it as
  // 'attended' and start a MUN CV entry for a conference the person never went to. It is left out.
  const today = new Date().toISOString().slice(0, 10);
  return chosenFromMyPicks(data as MyPick[]).filter((c) => {
    const last = c.conference?.end_date || c.conference?.start_date;
    return !(c.kind === 'want' && last && last.slice(0, 10) < today);
  });
}

export async function setReminder(
  client: SupabaseClient,
  conference: PickConference,
  on: boolean,
): Promise<'ok' | 'failed' | 'full'> {
  try {
    const [all, current] = await Promise.all([readWholeSet(client), readOwnPick(client, conference.id)]);
    if (!all || current === undefined) return 'failed';
    const others = all.filter((c) => c.key !== conference.id);
    if (!on) return (await saveMyPicks(client, others, 'profile')) ? 'ok' : 'failed';
    if (isWaiting(current)) return 'ok';
    if (others.filter((c) => c.conference).length >= MAX_PICKED) return 'full';
    // Told once already (applications opened, then closed): only a new row waits again.
    if (current?.kind === 'want' && !(await saveMyPicks(client, others, 'profile'))) return 'failed';
    const saved = await saveMyPicks(client, [...others, {
      key: conference.id, kind: 'want', name: conference.full_name, conference,
    }], 'profile');
    if (!saved) return 'failed';
    // The database silently leaves out what it does not accept: say it is set only when it is.
    return isWaiting(await readOwnPick(client, conference.id)) ? 'ok' : 'failed';
  } catch {
    return 'failed';
  }
}

// ── Pressed while signed out: remembered through sign-in (a Google redirect or a
//    confirmation email opened in another tab included), then saved. ──
const PENDING_KEY = 'gavelling-remind-me';
const PENDING_MS = 60 * 60 * 1000;

export function rememberReminder(conferenceId: string): void {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify({ id: conferenceId, at: Date.now() })); } catch { /* private mode */ }
}

export function reminderIsPending(conferenceId: string): boolean {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null') as { id?: string; at?: number } | null;
    return !!p && p.id === conferenceId && typeof p.at === 'number' && Date.now() - p.at < PENDING_MS;
  } catch {
    return false;
  }
}

export function forgetReminder(): void {
  try { localStorage.removeItem(PENDING_KEY); } catch { /* private mode */ }
}
