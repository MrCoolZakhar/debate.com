'use client';
// Gavelling Crisis: every read and write. Pages call these; nothing else talks to the crisis tables.
// Each function takes the page's { conf, crisis } slugs and reads a fresh client at call time.
// Writes that matter return a value the caller checks; errors become plain sentences via crisisError().

import type { SupabaseClient } from '@supabase/supabase-js';
import { friendlyError, UserFacingError } from '@/lib/friendlyError';
import { serverNowIso } from '@/lib/serverClock';
import { getCrisisClient, saveCrisisToken, anonClient } from './client';
import { sharedReadKey, sharedRead, forgetSharedReads, tickRead } from './shared';
import { MAX_SIDE, ONE_YEAR_CACHE, shrinkImage } from '@/lib/shrinkImage';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { maxBytesFor, resolveFileType } from './mediaTypes';
import {
  type UnitKind,
  MEMBER_COLUMNS,
  type Cabinet, type Character, type CharacterSecret, type Crisis, type Directive, type DirectiveNote,
  type MapRegion, type MapShape, type MapUnit, type Member, type News, type Resource, type ResourceType,
  type ResolvedCrisis, type RegionGeometry, type DirectiveOutcome, type DirectiveKind, type DirectiveStatus, type Meeting, type MeetingStatus, type CharacterStatus, type CrisisNotification,
} from './types';

/** loadCore's refusal when this person can no longer see the crisis (taken off it, or it was closed). The gate shows 'removed'. */
export class CrisisAccessLost extends UserFacingError {}

export interface CrisisRef { conf: string; crisis: string; id: string }

const RPC_MESSAGES: Record<string, string> = {
  crisis_forbidden: 'You do not have access to do that in this crisis.',
  crisis_character_locked: 'Locked. Wait for another character. The crisis team will assign it soon.',
  crisis_not_found: 'That could not be found. It may have been removed.',
  crisis_bad_outcome: 'Pick an outcome before sending.',
  crisis_reply_required: 'Write a reply before sending.',
  crisis_bad_role: 'Pick a role for this person.',
  crisis_bad_patch: 'That setting could not be saved.',
  crisis_bad_owner: 'That owner no longer exists. Pick another one and send again.',
  crisis_hate_speech: 'That has a slur or hate speech in it, which is not allowed on Gavelling. Change it and try again.',
  crisis_not_a_crisis_committee: 'Only a crisis committee can run a crisis. Change the committee type to Crisis in Manage, Committees first.',
  crisis_name_is_test: 'Give the crisis a real name. A name with test, demo or sample in it cannot be used.',
  crisis_demo_no_email: 'The demo crisis sends no emails. Invites work in your own crisis.',
  crisis_demo_text_not_allowed: 'Please keep it clean. Swear words and insults are not allowed in the demo.',
  crisis_already_director: 'That person already runs this crisis, so they cannot be added as a chair or delegate.',
  crisis_committee_taken: 'That committee is already a cabinet of a crisis.',
  crisis_meeting_decided: 'This meeting was already held, declined or cancelled.',
  crisis_demo_keep: 'The shared demo keeps its people, characters and committees. You can change them in your own crisis.',
  crisis_from_the_map: 'The map sets this number. Change the map and it follows.',
  crisis_share_short: 'There is not that much left to take.',
  crisis_share_total: 'That is more than the whole total. Take it from another cabinet instead.',
  crisis_share_bad: 'Pick two different sides and an amount above zero.',
  crisis_demo_slow_down: 'You are going fast. Wait a few minutes, then try again.',
};

export function crisisError(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  const msg = (error as { message?: string } | null)?.message ?? '';
  for (const key of Object.keys(RPC_MESSAGES)) if (msg.includes(key)) return RPC_MESSAGES[key];
  return friendlyError(error, fallback);
}

async function c(ref: Pick<CrisisRef, 'conf' | 'crisis'>): Promise<SupabaseClient> {
  return getCrisisClient(ref.conf, ref.crisis);
}

// ─────────── Shared reads (20 Nov 2026, crisis load hotfix) ───────────
export { crisisClientKey, sharedReadKey, sharedRead, forgetSharedReads } from './shared';

function must<T>(res: { data: T | null; error: unknown }, fallback: string): T {
  if (res.error) throw new UserFacingError(crisisError(res.error, fallback));
  if (res.data === null) throw new UserFacingError(fallback);
  return res.data;
}

// ─────────── Entry ───────────

export interface MyCrisis {
  crisis_id: string; crisis_slug: string; crisis_name: string; conference_slug: string; conference_name: string;
  conference_acronym: string; logo_url: string | null; start_date: string | null; role: string;
}

export async function listMyCrises(): Promise<MyCrisis[]> {
  const client = await getCrisisClient('', '');
  const res = await client.rpc('crisis_my_list');
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not load your crises.'));
  return (res.data ?? []) as MyCrisis[];
}

export type CodeLoginResult =
  | { ok: true; conference_slug: string; crisis_slug: string; display_name: string; role: string }
  | { ok: false; reason: 'wrong' | 'locked'; wait_seconds?: number };

/** Sign in with a personal code. On success the token is stored for that crisis on this device. */
/** A random id for this browser, so wrong room-code guesses lock only this device (docs/crisis/sql/029). */
function loginDeviceId(): string | null {
  try {
    const k = 'gavelling-crisis-device';
    let v = window.localStorage.getItem(k);
    if (!v) { v = crypto.randomUUID(); window.localStorage.setItem(k, v); }
    return v;
  } catch { return null; }
}

export async function codeLogin(code: string, password: string): Promise<CodeLoginResult> {
  const res = await anonClient.rpc('crisis_code_login', { p_code: code, p_password: password, p_device: loginDeviceId() });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not sign you in. Try again.'));
  const r = res.data as { ok: boolean; token?: string; conference_slug?: string; crisis_slug?: string; display_name?: string; role?: string; reason?: 'wrong' | 'locked'; wait_seconds?: number };
  if (!r.ok || !r.token || !r.conference_slug || !r.crisis_slug) return { ok: false, reason: r.reason ?? 'wrong', wait_seconds: r.wait_seconds };
  saveCrisisToken(r.conference_slug, r.crisis_slug, r.token);
  return { ok: true, conference_slug: r.conference_slug, crisis_slug: r.crisis_slug, display_name: r.display_name ?? '', role: r.role ?? 'delegate' };
}

export async function codeLogout(ref: CrisisRef): Promise<void> {
  const client = await c(ref);
  await client.rpc('crisis_code_logout', { p_crisis: ref.id });
}

export async function resolveCrisis(conf: string, crisis: string): Promise<ResolvedCrisis> {
  const client = await getCrisisClient(conf, crisis);
  const res = await client.rpc('crisis_resolve', { p_conference_slug: conf, p_crisis_slug: crisis });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not open this crisis.'));
  return res.data as ResolvedCrisis;
}

export async function heartbeat(ref: CrisisRef): Promise<void> {
  const client = await c(ref);
  await client.rpc('crisis_heartbeat', { p_crisis: ref.id });
}

/** Just the presence stamps of everyone in the crisis (the "online" dots refresh from this, not from a full core reload). */
export async function readPresence(ref: CrisisRef): Promise<Array<{ id: string; last_seen_at: string | null }>> {
  const client = await c(ref);
  const res = await client.from('crisis_members').select('id, last_seen_at').eq('crisis_id', ref.id);
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not refresh who is online.'));
  return (res.data ?? []) as Array<{ id: string; last_seen_at: string | null }>;
}

/** Organiser: switch Gavelling Crisis on for a crisis committee. */
export async function enableCrisis(conferenceCommitteeId: string, pkg: 'basic' | 'full', name?: string): Promise<{ crisis_id: string; slug: string; created: boolean }> {
  const client = await getCrisisClient('', '');
  const res = await client.rpc('crisis_enable', { p_conference_committee: conferenceCommitteeId, p_package: pkg, p_name: name ?? null });
  return must(res as { data: { crisis_id: string; slug: string; created: boolean } | null; error: unknown }, 'Could not switch on Gavelling Crisis.');
}

/** Organiser or Crisis Director: put a crisis away (archived) or bring it back. Nothing is deleted (docs/crisis/sql/061). */
export async function setCrisisArchived(crisisId: string, archived: boolean): Promise<void> {
  const client = await getCrisisClient('', '');
  const res = await client.rpc('crisis_set_archived', { p_crisis: crisisId, p_archived: archived });
  must(res, archived ? 'Could not archive the crisis.' : 'Could not restore the crisis.');
}

/** Whether this account may switch Gavelling Crisis on (part 47: Peter only until 24 Dec 2026 00:00 UTC). A failed read is "no". */
let canCreateAsk: Promise<boolean> | null = null;
export function crisisCanCreate(): Promise<boolean> {
  if (!canCreateAsk) {
    canCreateAsk = (async () => {
      const client = await getCrisisClient('', '');
      const res = await client.rpc('crisis_can_create');
      // Only a yes is kept: "no" turns into "yes" at the public opening (24 Dec 2026), and a tab already open asks again.
      if (res.error || res.data !== true) canCreateAsk = null;
      return !res.error && res.data === true;
    })().catch(() => { canCreateAsk = null; return false; });
  }
  return canCreateAsk;
}

/** Find the crisis already linked to a conference committee (organiser view in Manage). */
export async function crisisForCommittee(conferenceCommitteeId: string): Promise<{ crisis_id: string; slug: string } | null> {
  const client = await getCrisisClient('', '');
  const res = await client.from('crisis_cabinets').select('crisis_id, crises(slug)').eq('conference_committee_id', conferenceCommitteeId).maybeSingle();
  if (res.error || !res.data) return null;
  const row = res.data as unknown as { crisis_id: string; crises: { slug: string } | null };
  return row.crises ? { crisis_id: row.crisis_id, slug: row.crises.slug } : null;
}

// ─────────── Core world ───────────

export interface CrisisCore {
  crisis: Crisis;
  cabinets: Cabinet[];
  members: Member[];
  characters: Character[];
}

export async function loadCore(ref: CrisisRef): Promise<CrisisCore> {
  const client = await c(ref);
  const [cr, cabs, mem, chars] = await Promise.all([
    client.from('crises').select('*').eq('id', ref.id).single(),
    client.from('crisis_cabinets').select('*').eq('crisis_id', ref.id).order('sort'),
    client.from('crisis_members').select(MEMBER_COLUMNS).eq('crisis_id', ref.id).order('display_name'),
    // Staff and chairs get whole rows; a delegate gets their own whole and their cabinet's without powers, guide or hidden position (docs/crisis/sql/075).
    client.rpc('crisis_cast', { p_crisis: ref.id }),
  ]);
  // The crisis row is gone from this person's view: they were taken off it, or it was closed (prompt 56).
  const crErr = cr.error as { code?: string } | null;
  if (crErr?.code === 'PGRST116' || (!cr.error && cr.data === null)) throw new CrisisAccessLost("You don't have access to this crisis anymore.");
  const members = must(mem, 'Could not load the people.') as unknown as Member[];
  const characters = must(chars, 'Could not load the characters.') as Character[];
  // Non-staff read only their own row and their own cabinet's characters (docs/crisis/sql/029a); everyone else comes from
  // crisis_people (names and pictures, never an email or code) and crisis_world (what the crisis lets them see).
  const [people, world] = await Promise.all([
    client.rpc('crisis_people', { p_crisis: ref.id }),
    client.rpc('crisis_world', { p_crisis: ref.id }),
  ]);
  // A failed read throws, so the page keeps the names it has instead of showing "Unknown".
  if (people.error || world.error) throw new UserFacingError(crisisError(people.error ?? world.error, 'Could not load this crisis.'));
  const haveM = new Set(members.map((m) => m.id));
  for (const m of ((people.data ?? []) as Member[])) if (!haveM.has(m.id)) members.push(m);
  const haveC = new Set(characters.map((x) => x.id));
  for (const w of ((world.data ?? []) as Array<Partial<Character> & { id: string }>)) {
    if (haveC.has(w.id)) continue;
    characters.push({
      crisis_id: ref.id, title: null, bio: null, picture_url: null, powers: null, location: null, status: 'active', status_note: null,
      owner_member_id: null, slot_id: null, sort: 0, guide_url: null, guide_name: null, location_lng: null, location_lat: null,
      ...w,
    } as unknown as Character);
  }
  return {
    crisis: must(cr, 'Could not load this crisis.') as Crisis,
    cabinets: must(cabs, 'Could not load the cabinets.') as Cabinet[],
    members,
    characters,
  };
}

/** The delegate's own secret goals (staff notes are never sent to a delegate). */
export async function loadMyGoals(ref: CrisisRef): Promise<string | null> {
  const client = await c(ref);
  const res = await client.rpc('crisis_my_goals', { p_crisis: ref.id });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not load the goals.'));
  return typeof res.data === 'string' && res.data.trim() ? res.data : null;
}

/** A character this person played before, with the private conversation of that time (read only; docs/crisis/sql/074). */
export interface PastCharacter {
  character_id: string; name: string; title: string | null; picture_url: string | null; bio: string | null; status: Character['status'];
  cabinet: string | null; color: string | null; from: string; to: string;
  messages: Array<{ id: string; mine: boolean | null; from_staff: boolean; body: string; created_at: string }>;
}
export async function loadMyPast(ref: CrisisRef): Promise<PastCharacter[]> {
  const client = await c(ref);
  return must(await client.rpc('crisis_my_past', { p_crisis: ref.id }), 'Could not load your earlier characters.') as PastCharacter[];
}

/** Takes a cabinet out of the crisis (Directors; docs/crisis/sql/075). Its committee and seats in Manage stay. */
export type RemoveCabinetResult = { ok: true; characters: number; people_kept: number } | { ok: false; reason: 'last' | 'draft' | 'demo' };
export async function removeCabinet(ref: CrisisRef, cabinetId: string): Promise<RemoveCabinetResult> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_remove_cabinet', { p_cabinet: cabinetId });
  forgetSharedReads(ref.id);
  return must(res, 'Could not remove the cabinet.') as RemoveCabinetResult;
}

/** Joins two crises of one conference: everything of `from` moves into `into`, and the emptied one is archived. */
export type MergeCrisesResult = { ok: true; slug: string } | { ok: false; reason: 'same' | 'other_conference' | 'archived' | 'draft' | 'demo' };
export async function mergeCrises(intoId: string, fromId: string): Promise<MergeCrisesResult> {
  const client = await getCrisisClient('', '');
  const res = await client.rpc('crisis_merge', { p_into: intoId, p_from: fromId });
  forgetSharedReads(intoId); forgetSharedReads(fromId);
  return must(res, 'Could not join the crises.') as MergeCrisesResult;
}

/** Characters of other cabinets as this viewer may see them (names only or full, per settings). */
export async function loadWorld(ref: CrisisRef): Promise<Array<Pick<Character, 'id' | 'cabinet_id' | 'name' | 'status' | 'title' | 'bio' | 'picture_url'>>> {
  const client = await c(ref);
  return tickRead('loadWorld', ref, client, async () => {
    const res = await client.rpc('crisis_world', { p_crisis: ref.id });
    return must(res, 'Could not load the characters.') as Array<Pick<Character, 'id' | 'cabinet_id' | 'name' | 'status' | 'title' | 'bio' | 'picture_url'>>;
  });
}

export async function loadSecrets(ref: CrisisRef): Promise<CharacterSecret[]> {
  const client = await c(ref);
  const res = await client.from('crisis_character_secrets').select('*').eq('crisis_id', ref.id);
  return must(res, 'Could not load the goals.') as CharacterSecret[];
}

export async function saveSecret(ref: CrisisRef, characterId: string, patch: Partial<Pick<CharacterSecret, 'goals' | 'staff_notes'>>): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_character_secrets')
    .upsert({ character_id: characterId, crisis_id: ref.id, ...patch, updated_at: serverNowIso() }).select('character_id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the goals.'));
}

export async function patchCrisis(ref: CrisisRef, patch: Partial<Pick<Crisis, 'name' | 'scenario_at' | 'directives_open' | 'directives_paused_note'>>): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crises').update(patch).eq('id', ref.id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save that change.'));
}

export async function patchSettings(ref: CrisisRef, patch: Record<string, unknown>): Promise<Record<string, unknown>> {
  const client = await c(ref);
  const res = await client.rpc('crisis_patch_settings', { p_crisis: ref.id, p_patch: patch });
  return must(res, 'Could not save that setting.') as Record<string, unknown>;
}

export async function saveCharacter(ref: CrisisRef, row: Partial<Character> & { id?: string }): Promise<string> {
  const client = await c(ref);
  const { id, ...rest } = row;
  const res = id
    ? await client.from('crisis_characters').update(rest).eq('id', id).select('id')
    : await client.from('crisis_characters').insert({ ...rest, crisis_id: ref.id }).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the character.'));
  return (res.data[0] as { id: string }).id;
}

export async function deleteCharacter(ref: CrisisRef, id: string): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_characters').delete().eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not remove the character.'));
}

export async function syncRoster(ref: CrisisRef): Promise<{ characters_added: number; members_added: number }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_sync_roster', { p_crisis: ref.id });
  return must(res, 'Could not bring in the seats and delegates.') as { characters_added: number; members_added: number };
}

export async function saveCabinet(ref: CrisisRef, id: string, patch: Partial<Pick<Cabinet, 'name' | 'short_name' | 'color' | 'sort'>>): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_cabinets').update(patch).eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the cabinet.'));
}

// ─────────── People ───────────

export async function addMember(ref: CrisisRef, m: { role: Member['role']; name: string; email?: string | null; cabinetId?: string | null; characterId?: string | null }): Promise<string> {
  const client = await c(ref);
  const res = await client.rpc('crisis_add_member', {
    p_crisis: ref.id, p_role: m.role, p_name: m.name, p_email: m.email ?? null, p_cabinet: m.cabinetId ?? null, p_character: m.characterId ?? null,
  });
  return must(res, 'Could not add this person.') as string;
}

export async function saveMember(ref: CrisisRef, id: string, patch: Partial<Pick<Member, 'role' | 'cabinet_id' | 'character_id' | 'display_name'>>): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_members').update(patch).eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save this person.'));
}

export async function removeMember(ref: CrisisRef, id: string): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_members').delete().eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not remove this person.'));
}

// ─────────── Staff invites (part 40) ───────────

export type StaffInviteRole = 'director' | 'assistant_director' | 'backroomer';
/** A seat's invite (part 46) carries the member it links: a chair or delegate already on the list. */
export type InviteRole = StaffInviteRole | 'chair' | 'delegate';

export interface StaffInviteRow { id: string; role: InviteRole; email: string; invited_name: string | null; created_at: string; member_id: string | null }

export type InviteStaffResult =
  | { ok: true; invite_id: string; account_exists: boolean }
  | { ok: false; reason: 'bad_role' | 'bad_email' | 'already_member'; role?: string };

/** Invite someone by email. The database queues the invite email itself; calling it again on a pending invite sends the same link again. */
export async function inviteStaff(ref: CrisisRef, i: { role: StaffInviteRole; email: string; name?: string | null }): Promise<InviteStaffResult> {
  const client = await c(ref);
  const res = await client.rpc('crisis_invite_staff', { p_crisis: ref.id, p_role: i.role, p_email: i.email, p_name: i.name ?? null });
  const r = must(res, 'Could not send the invite.') as { ok: boolean; invite_id?: string; account_exists?: boolean; reason?: 'bad_role' | 'bad_email' | 'already_member'; role?: string };
  if (r.ok && r.invite_id) return { ok: true, invite_id: r.invite_id, account_exists: !!r.account_exists };
  return { ok: false, reason: r.reason ?? 'bad_email', role: r.role };
}

export type SetMemberEmailResult =
  | { ok: true; invited: boolean; account_exists?: boolean }
  | { ok: false; reason: 'bad_email' | 'already_member' | 'has_account' | 'bad_role'; name?: string };

/** Set, change or clear the email of someone not yet on a Gavelling account. A set email gets an invite (part 46); the old invite stops working. */
export async function setMemberEmail(ref: CrisisRef, memberId: string, email: string | null): Promise<SetMemberEmailResult> {
  const client = await c(ref);
  const res = await client.rpc('crisis_set_member_email', { p_member: memberId, p_email: email });
  return must(res, 'Could not save the email.') as SetMemberEmailResult;
}

/** True when a pending invite was cancelled. */
export async function cancelStaffInvite(ref: CrisisRef, inviteId: string): Promise<boolean> {
  const client = await c(ref);
  const res = await client.rpc('crisis_cancel_staff_invite', { p_invite: inviteId });
  return must(res, 'Could not cancel this invite.') as boolean;
}

/** Pending invites of this crisis, newest first (Directors only, by RLS). */
export async function listStaffInvites(ref: CrisisRef): Promise<StaffInviteRow[]> {
  const client = await c(ref);
  const res = await client.from('crisis_staff_invites').select('id, role, email, invited_name, created_at, member_id')
    .eq('crisis_id', ref.id).eq('status', 'pending').order('created_at', { ascending: false });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not load the pending invites.'));
  return (res.data ?? []) as StaffInviteRow[];
}

export type StaffInvite =
  | { ok: true; status: 'pending' | 'accepted' | 'declined' | 'revoked'; role: InviteRole; email: string; crisis_name: string; crisis_slug: string; conference_name: string; acronym: string | null; conference_slug: string; logo_url: string | null; character_name?: string | null; cabinet_name?: string | null }
  | { ok: false; reason: 'not_found' };

/** What the invite page shows. Callable signed out. */
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function getStaffInvite(token: string): Promise<StaffInvite> {
  // A token that is not a whole uuid was cut off when the link was copied; the RPC is never called for it (prompt 56).
  if (!UUID_SHAPE.test(token)) throw new UserFacingError("This invite link isn't valid. It may have been cut off when it was copied. Ask your Crisis Director to send it again.");
  const res = await anonClient.rpc('get_crisis_staff_invite', { p_token: token });
  if (res.error || !res.data) throw new UserFacingError(crisisError(res.error, 'Could not load this invite.'));
  return res.data as StaffInvite;
}

export type RespondStaffInviteResult =
  | { ok: true; accepted: true; conference_slug: string; crisis_slug: string }
  | { ok: true; accepted: false }
  | { ok: false; reason: 'signin' | 'not_found' | 'accepted' | 'declined' | 'revoked' | 'wrong_account' | 'already_member'; invited_email?: string; role?: string };

/** Accept or decline an invite on the signed-in Gavelling account. */
export async function respondStaffInvite(token: string, accept: boolean): Promise<RespondStaffInviteResult> {
  const client = await getFreshAuthedClient();
  if (!client) return { ok: false, reason: 'signin' };
  const res = await client.rpc('respond_crisis_staff_invite', { p_token: token, p_accept: accept });
  if (res.error || !res.data) throw new UserFacingError(crisisError(res.error, 'Could not answer this invite. Try again.'));
  return res.data as RespondStaffInviteResult;
}

export interface MyPendingInvite {
  token: string; role: InviteRole; crisis_name: string; crisis_slug: string; conference_slug: string;
  acronym: string | null; logo_url: string | null; character_name: string | null; cabinet_name: string | null;
}

/** Invites waiting for the signed-in account (or its confirmed email), so someone who signed up without the link
 *  still finds them on /crisis (docs/crisis/sql/050). */
export async function listMyPendingInvites(): Promise<MyPendingInvite[]> {
  const client = await getFreshAuthedClient();
  if (!client) return [];
  const res = await client.rpc('crisis_my_pending_invites');
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not load your invites.'));
  return (Array.isArray(res.data) ? res.data : []) as MyPendingInvite[];
}

// ─────────── Directives ───────────

/** Directives still being worked on (everyone waits on someone): always loaded in full. */
export const OPEN_DIRECTIVE_STATUSES: DirectiveStatus[] = ['awaiting_coauthors', 'awaiting_chair', 'changes_requested', 'queued', 'claimed', 'clarify'];
/** Finished ones: loaded newest first, in pages. */
export const CLOSED_DIRECTIVE_STATUSES: DirectiveStatus[] = ['answered', 'rejected', 'withdrawn'];
export const DIRECTIVE_PAGE = 200;

/** Reads every row of a query that may hold more than the server's 1,000-row answer, in order, 1,000 at a time. */
export async function readAllRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>, fallback: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await page(from, from + 999);
    if (res.error) throw new UserFacingError(crisisError(res.error, fallback));
    const rows = (res.data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/** Every open directive plus the newest page of finished ones, newest first. For older finished ones use listClosedDirectivesPage. */
export async function listDirectives(ref: CrisisRef): Promise<Directive[]> {
  const client = await c(ref);
  return sharedRead(sharedReadKey('listDirectives', ref, client), ref.id, () => readDirectives(ref, client));
}
async function readDirectives(ref: CrisisRef, client: SupabaseClient): Promise<Directive[]> {
  const [open, closed] = await Promise.all([
    readAllRows<Directive>((from, to) => client.from('crisis_directives').select('*').eq('crisis_id', ref.id)
      .in('status', OPEN_DIRECTIVE_STATUSES).order('no', { ascending: false }).range(from, to), 'Could not load the directives.'),
    client.from('crisis_directives').select('*').eq('crisis_id', ref.id)
      .in('status', CLOSED_DIRECTIVE_STATUSES).order('no', { ascending: false }).limit(DIRECTIVE_PAGE),
  ]);
  const rows = [...open, ...(must(closed, 'Could not load the directives.') as Directive[])];
  return rows.sort((a, b) => b.no - a.no);
}

/** The next page of finished directives (answered, rejected, withdrawn) older than number `beforeNo`, newest first. */
export async function listClosedDirectivesPage(ref: CrisisRef, beforeNo: number): Promise<Directive[]> {
  const client = await c(ref);
  const res = await client.from('crisis_directives').select('*').eq('crisis_id', ref.id)
    .in('status', CLOSED_DIRECTIVE_STATUSES).lt('no', beforeNo).order('no', { ascending: false }).limit(DIRECTIVE_PAGE);
  return must(res, 'Could not load older directives.') as Directive[];
}

/** How many directives there are in these statuses, counted in the database (what the lists show beside "Show older"). */
export async function countDirectives(ref: CrisisRef, statuses: DirectiveStatus[]): Promise<number> {
  const client = await c(ref);
  const res = await client.from('crisis_directives').select('id', { count: 'exact', head: true }).eq('crisis_id', ref.id).in('status', statuses);
  if (res.error || res.count === null) throw new UserFacingError(crisisError(res.error, 'Could not count the directives.'));
  return res.count;
}

/** The few columns Statistics and the points need, for EVERY directive of the crisis (no cap, nothing long). */
export type DirectiveStatRow = Pick<Directive, 'id' | 'kind' | 'status' | 'outcome' | 'author_character_id' | 'answered_by' | 'answered_at' | 'created_at'>;
export async function loadDirectiveStatRows(ref: CrisisRef): Promise<DirectiveStatRow[]> {
  const client = await c(ref);
  return readAllRows<DirectiveStatRow>((from, to) => client.from('crisis_directives')
    .select('id, kind, status, outcome, author_character_id, answered_by, answered_at, created_at')
    .eq('crisis_id', ref.id).order('no', { ascending: false }).range(from, to), 'Could not load the statistics.');
}

/** The cabinet directives waiting in the backroom that are assigned to this member (the Crisis Director's prompt reads these). */
export async function listQueuedCabinetDirectivesFor(ref: CrisisRef, memberId: string): Promise<Directive[]> {
  const client = await c(ref);
  const res = await client.from('crisis_directives').select('*')
    .eq('crisis_id', ref.id).eq('kind', 'committee').eq('status', 'queued').eq('assigned_member_id', memberId)
    .order('updated_at', { ascending: true }).limit(100);
  return must(res, 'Could not load the directives.') as Directive[];
}

export async function listNotes(ref: CrisisRef, directiveId: string): Promise<DirectiveNote[]> {
  const client = await c(ref);
  const res = await client.from('crisis_directive_notes').select('*').eq('directive_id', directiveId).order('created_at');
  return must(res, 'Could not load the notes.') as DirectiveNote[];
}

export interface DirectiveDraft {
  kind: DirectiveKind; title: string; receiver?: string | null; body: string; themes: string[];
  resources_used?: string; goal?: string; affects?: string; covert?: boolean; coauthors?: string[];
  /** Public or Private (docs/crisis/sql/051); the database keeps it only while the setting is on. */
  visibility?: 'public' | 'private';
  /** The same id on a retry returns the directive already sent instead of a second one (docs/crisis/sql/029b). */
  request_id?: string;
}
export type SubmitResult =
  | { ok: true; id: string; no: number; cabinet_no?: number | null; awaiting_chair?: boolean; awaiting_coauthors?: boolean }
  | { ok: false; reason: 'paused'; note?: string | null }
  | { ok: false; reason: 'cooldown'; wait_seconds: number }
  | { ok: false; reason: 'too_long'; limit: number }
  | { ok: false; reason: 'inactive'; status: 'dead' | 'arrested' | 'missing' | 'waiting' };

/** A co-author signs a joint directive (accept) or steps out of it (decline) (docs/crisis/sql/054). `sent` = it went to the backroom. */
export async function respondCoauthor(ref: CrisisRef, directiveId: string, accept: boolean): Promise<{ ok: boolean; sent?: boolean; reason?: 'not_pending' }> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_respond_coauthor', { p_directive: directiveId, p_accept: accept });
  forgetSharedReads(ref.id);
  return must(res, 'Could not save your answer. Try again.') as { ok: boolean; sent?: boolean; reason?: 'not_pending' };
}

/** The author sends a joint directive on without the co-authors who have not answered yet. */
export async function sendWithoutCoauthors(ref: CrisisRef, directiveId: string): Promise<{ ok: boolean }> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_send_without_coauthors', { p_directive: directiveId });
  forgetSharedReads(ref.id);
  return must(res, 'Could not send it. Try again.') as { ok: boolean };
}

export async function submitDirective(ref: CrisisRef, d: DirectiveDraft): Promise<SubmitResult> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_submit_directive', { p_crisis: ref.id, p: d });
  forgetSharedReads(ref.id);
  return must(res, 'Could not send the directive. Your text is kept, try again.') as SubmitResult;
}

/** The chair of a cabinet sends a waiting cabinet directive on to the backroom (approve) or turns it back with an optional note.
 *  False means it was no longer waiting. */
export async function reviewDirectiveAsChair(ref: CrisisRef, directiveId: string, approve: boolean, note?: string | null): Promise<boolean> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_chair_review_directive', { p_directive: directiveId, p_approve: approve, p_note: note?.trim() ? note.trim() : null });
  forgetSharedReads(ref.id);
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not save that decision. Try again.'));
  return res.data === true;
}

/** The chair asks for changes on a waiting cabinet directive (docs/crisis/sql/028): it goes back to its author as a draft,
 *  with the note. False means it was no longer waiting. Reject is reviewDirectiveAsChair(..., false). */
export async function requestDirectiveChanges(ref: CrisisRef, directiveId: string, note?: string | null): Promise<boolean> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_chair_request_changes', { p_directive: directiveId, p_note: note?.trim() ? note.trim() : null });
  forgetSharedReads(ref.id);
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not send it back. Try again.'));
  return res.data === true;
}

export type ResendResult =
  | { ok: true; id: string; awaiting_chair: boolean }
  | { ok: false; reason: 'not_returned' }
  | { ok: false; reason: 'inactive'; status: 'dead' | 'arrested' | 'missing' | 'waiting' }
  | { ok: false; reason: 'paused'; note?: string | null }
  | { ok: false; reason: 'too_long'; limit: number };

/** The author sends a directive the chair returned (status changes_requested) again, edited. It keeps its number. */
export async function resendDirective(ref: CrisisRef, directiveId: string, d: Pick<DirectiveDraft, 'title' | 'body' | 'themes' | 'receiver' | 'covert'>): Promise<ResendResult> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_resend_directive', { p_directive: directiveId, p: d });
  forgetSharedReads(ref.id);
  return must(res, 'Could not send the directive. Your text is kept, try again.') as ResendResult;
}

/** Claim for yourself (memberId omitted) or hand to another staff member. */
export async function assignDirective(ref: CrisisRef, directiveId: string, memberId?: string | null): Promise<void> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_assign_directive', { p_directive: directiveId, p_member: memberId ?? null });
  forgetSharedReads(ref.id);
  must(res, 'Could not move this directive.');
}

/** Everything a reply can also do in the same press (docs/crisis/sql/010). */
export interface AnswerEffects {
  resources?: Array<{ id: string; delta: number }>;
  /** Slices of a shared total: `amount` from one cabinet to another, '' = nobody (docs/crisis/sql/082). */
  shares?: Array<{ type: string; from: string; to: string; amount: number }>;
  news?: { title: string; body?: string; source_label?: string; audience_cabinet_id?: string | null; banner_url?: string | null; attachment_url?: string | null; attachment_name?: string | null };
  /** Change any character's status (kill, arrest, missing, back to active). Any staff. */
  characters?: Array<{ id: string; status: CharacterStatus; status_note?: string | null }>;
  /** Move a unit or change its amount (units power). */
  units?: Array<{ id: string; lng?: number; lat?: number; strength?: number }>;
  /** Hand a country to a cabinet or to nobody (map power). */
  regions?: Array<{ key: string; owner_cabinet_id: string | null }>;
  /** A whole map edit set (the map editor's EditSet), applied in the same transaction (map power). */
  map?: object;
}

export type AnswerResult =
  | { ok: true; news_id: string | null; news_published?: boolean; repeat?: boolean; edited?: boolean }
  | { ok: false; reason: 'already_answered' | 'not_open' };

/** Sends a reply. Put a `request_id` in effects that stays the same across retries of the same reply (a repeat is a
 *  no-op), and `edit: true` to change an answered directive's words and outcome (its effects never run again). */
/** A delegate's cabinet directives, every one in their cabinet, approved or not (crisis_cabinet_directives; owner, 4 Dec 2026). Empty for anyone else. */
export async function listCabinetDirectives(ref: CrisisRef): Promise<Directive[]> {
  const client = await c(ref);
  return tickRead('listCabinetDirectives', ref, client, async () => {
    const res = await client.rpc('crisis_cabinet_directives', { p_crisis: ref.id });
    if (res.error) {
      if (res.error.code === 'PGRST202') return []; // not applied yet
      throw res.error;
    }
    return (Array.isArray(res.data) ? res.data : []) as Directive[];
  });
}

/** The status of some directives, by id (the bell hides "new directive" notices once the directive is dealt with). */
export async function directiveStatuses(ref: CrisisRef, ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const client = await c(ref);
  const res = await client.from('crisis_directives').select('id, status').in('id', ids);
  if (res.error) throw res.error;
  return new Map(((res.data ?? []) as Array<{ id: string; status: string }>).map((r) => [r.id, r.status]));
}

/** Who wrote some directives, by directive id: the author's character first, then the accepted co-authors' (the bell shows their pictures). A failed read is empty. */
export async function directiveAuthors(ref: CrisisRef, ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const client = await c(ref);
  const [d, co] = await Promise.all([
    client.from('crisis_directives').select('id, author_character_id').in('id', ids),
    client.from('crisis_directive_coauthors').select('directive_id, character_id, status').in('directive_id', ids),
  ]);
  for (const r of (d.data ?? []) as Array<{ id: string; author_character_id: string | null }>) out.set(r.id, r.author_character_id ? [r.author_character_id] : []);
  for (const r of (co.data ?? []) as Array<{ directive_id: string; character_id: string; status: string }>) {
    if (r.status === 'pending') continue;
    const cur = out.get(r.directive_id) ?? [];
    if (!cur.includes(r.character_id)) out.set(r.directive_id, [...cur, r.character_id]);
  }
  return out;
}

export async function answerDirective(ref: CrisisRef, directiveId: string, outcome: DirectiveOutcome, reply: string, effects: AnswerEffects & { request_id?: string; edit?: boolean } = {}): Promise<AnswerResult> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_answer_directive', { p_directive: directiveId, p_outcome: outcome, p_reply: reply, p_effects: effects });
  forgetSharedReads(ref.id);
  return must(res, 'Could not send the reply. It is kept, try again.') as AnswerResult;
}

export type EditDirectiveResult = { ok: true } | { ok: false; reason: 'answered' | 'being_answered' | 'approved' | 'joint' } | { ok: false; reason: 'too_long'; limit: number };

/** The author edits their directive until staff answer it (docs/crisis/sql/030). */
export async function editDirective(ref: CrisisRef, directiveId: string, d: Partial<Pick<DirectiveDraft, 'title' | 'body' | 'themes' | 'receiver' | 'covert'>>): Promise<EditDirectiveResult> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_edit_directive', { p_directive: directiveId, p: d });
  forgetSharedReads(ref.id);
  return must(res, 'Could not save your changes. Your text is kept, try again.') as EditDirectiveResult;
}

/** The author withdraws their directive until staff answer it. */
export async function withdrawDirective(ref: CrisisRef, directiveId: string): Promise<{ ok: boolean; reason?: 'answered' }> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_withdraw_directive', { p_directive: directiveId });
  forgetSharedReads(ref.id);
  return must(res, 'Could not withdraw the directive. Try again.') as { ok: boolean; reason?: 'answered' };
}

/** The committee room(s) a crisis chair opens as chair: their own cabinet's for a chair, every cabinet's for staff
 *  (docs/crisis/sql/029, part 33). The password lets the join link fill it in. */
export async function loadChairRooms(ref: CrisisRef): Promise<Array<{ cabinet_id: string; cabinet_name: string; code: string | null; chair_password: string | null }>> {
  const client = await c(ref);
  const res = await client.rpc('crisis_chair_rooms', { p_crisis: ref.id });
  return must(res, 'Could not load the committee room.') as Array<{ cabinet_id: string; cabinet_name: string; code: string | null; chair_password: string | null }>;
}

/** The author changes their own latest clarification note until the backroom replies after it (docs/crisis/sql/029, part 36). */
export async function editNote(ref: CrisisRef, noteId: string, body: string): Promise<{ ok: boolean; reason?: 'replied' | 'empty' }> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_edit_note', { p_note: noteId, p_body: body });
  forgetSharedReads(ref.id);
  return must(res, 'Could not save your change. Your text is kept, try again.') as { ok: boolean; reason?: 'replied' | 'empty' };
}

/** Gives a delegate whose character died or was arrested a spare character (docs/crisis/sql/029g). */
export async function giveSpare(ref: CrisisRef, memberId: string, spareId: string): Promise<{ ok: boolean; reason?: 'taken'; seat_moved?: boolean }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_give_spare', { p_member: memberId, p_spare: spareId });
  return must(res, 'Could not give the spare character.') as { ok: boolean; reason?: 'taken'; seat_moved?: boolean };
}

/** Tells the crisis team a reply to this directive is being typed (on) or no longer is (off). Presence only, never an error to the person. */
export async function markDrafting(ref: CrisisRef, directiveId: string, on = true): Promise<void> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  await client.rpc('crisis_mark_drafting', { p_directive: directiveId, p_on: on });
  forgetSharedReads(ref.id);
}

export async function addNote(ref: CrisisRef, directiveId: string, body: string, internal = false): Promise<void> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_add_directive_note', { p_directive: directiveId, p_body: body, p_internal: internal });
  forgetSharedReads(ref.id);
  must(res, 'Could not send the note.');
}

// ─────────── News ───────────

export async function listNews(ref: CrisisRef): Promise<News[]> {
  const client = await c(ref);
  return tickRead('listNews', ref, client, async () => {
    const res = await client.from('crisis_news').select('*').eq('crisis_id', ref.id).order('created_at', { ascending: false }).limit(500);
    return must(res, 'Could not load the news.') as News[];
  });
}

export async function saveNews(ref: CrisisRef, id: string | null, n: { title: string; body: string; source_label?: string | null; image_url?: string | null; banner_url?: string | null; attachment_url?: string | null; attachment_name?: string | null; audience_cabinet_id?: string | null }): Promise<string> {
  const client = await c(ref);
  const res = await client.rpc('crisis_save_news', { p_crisis: ref.id, p_id: id, p: n });
  return must(res, 'Could not save the news.') as string;
}

export async function publishNews(ref: CrisisRef, newsId: string): Promise<{ rooms: number }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_publish_news', { p_news: newsId });
  return must(res, 'Could not publish the news.') as { rooms: number };
}

/** Directors turn a waiting press release down. (Approving is publishNews.) */
export async function rejectPressRelease(ref: CrisisRef, newsId: string): Promise<void> {
  const client = await c(ref);
  const res = await client.rpc('crisis_review_press_release', { p_news: newsId, p_approve: false });
  must(res, 'Could not reject that release.');
}

// ─────────── Resources ───────────

export async function loadResources(ref: CrisisRef): Promise<{ types: ResourceType[]; resources: Resource[] }> {
  const client = await c(ref);
  return tickRead('loadResources', ref, client, async () => {
    const [t, r] = await Promise.all([
      client.from('crisis_resource_types').select('*').eq('crisis_id', ref.id).order('sort'),
      client.from('crisis_resources').select('*').eq('crisis_id', ref.id),
    ]);
    return { types: must(t, 'Could not load the resources.') as ResourceType[], resources: must(r, 'Could not load the resources.') as Resource[] };
  });
}

export async function addResourceType(ref: CrisisRef, t: { name: string; unit?: string | null; scope: 'character' | 'cabinet' }): Promise<string> {
  const client = await c(ref);
  const res = await client.from('crisis_resource_types').insert({ ...t, crisis_id: ref.id }).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not add the resource.'));
  return (res.data[0] as { id: string }).id;
}

/** Rename a resource type or change its measure (unit); the new unit shows on every tile of that type. */
export async function saveResourceType(ref: CrisisRef, id: string, patch: { name?: string; unit?: string | null }): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_resource_types').update(patch).eq('id', id).eq('crisis_id', ref.id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the resource.'));
}

export async function createResource(ref: CrisisRef, r: { type_id: string; character_id?: string | null; cabinet_id?: string | null; amount: number }): Promise<string> {
  const client = await c(ref);
  const res = await client.from('crisis_resources').insert({ ...r, crisis_id: ref.id }).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not add the resource.'));
  return (res.data[0] as { id: string }).id;
}

export async function adjustResource(ref: CrisisRef, resourceId: string, delta: number, reason?: string): Promise<number> {
  const client = await c(ref);
  const res = await client.rpc('crisis_adjust_resource', { p_resource: resourceId, p_delta: delta, p_reason: reason ?? null });
  return must(res, 'Could not change the resource.') as number;
}

/** Makes a shared total, or a number the map sets (docs/crisis/sql/082). `start`: cabinet id to its first slice. */
export async function addSpecialResource(ref: CrisisRef, r: { name: string; unit: string | null; kind: 'shared' | 'land' | 'units'; total?: number; unitKinds?: UnitKind[]; start?: Record<string, number> }): Promise<string> {
  const client = await c(ref);
  const res = await client.rpc('crisis_add_special_resource', {
    p_crisis: ref.id, p_name: r.name, p_unit: r.unit, p_kind: r.kind, p_total: r.total ?? null, p_unit_kinds: r.unitKinds ?? null, p_start: r.start ?? {},
  });
  return must(res, 'Could not add the resource.') as string;
}

/** Moves a slice of a shared total from one cabinet to another; null = nobody. */
export async function moveShare(ref: CrisisRef, typeId: string, from: string | null, to: string | null, amount: number, reason: string): Promise<number> {
  const client = await c(ref);
  const res = await client.rpc('crisis_move_share', { p_type: typeId, p_from: from, p_to: to, p_amount: amount, p_reason: reason });
  return must(res, 'Could not move the share.') as number;
}

// ─────────── Notes only the crisis team reads ───────────

/** A unit's "Note for the crisis team" and a meeting's "What was agreed" never travel with the row everyone reads: staff get them here
 *  (docs/crisis/sql/071, and 073 closes the columns). A failed read shows no notes, never an error. */
async function staffNotes(client: SupabaseClient, ref: CrisisRef): Promise<{ units: Record<string, string>; meetings: Record<string, string> }> {
  const res = await client.rpc('crisis_staff_notes', { p_crisis: ref.id });
  const d = (res.error ? null : res.data) as { units?: Record<string, string>; meetings?: Record<string, string> } | null;
  return { units: d?.units ?? {}, meetings: d?.meetings ?? {} };
}
const UNIT_COLUMNS = 'id, crisis_id, owner_cabinet_id, kind, name, strength, lng, lat, revealed_to, suspected_by, created_at, updated_at, sight_km, custom_type, picture_url, details';
const MEETING_COLUMNS = 'id, crisis_id, requested_by_member, requested_by_character, character_ids, intention, duration_minutes, wanted_time, status, decided_by, decided_at, staff_note, created_at, updated_at, started_at, ended_at, paused_at, paused_seconds, delegates_due_at';

// ─────────── Map ───────────

export async function loadMap(ref: CrisisRef): Promise<{ regions: MapRegion[]; units: MapUnit[]; shapes: MapShape[] }> {
  const client = await c(ref);
  // Paged: one request stops at 1,000 rows without a word, so a big map silently lost the rest.
  const PAGE = 1000;
  const paged = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => {
    const out: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const rows = must(await page(from, from + PAGE - 1), 'Could not load the map.') as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  };
  const [regions, units, shapes, notes] = await Promise.all([
    paged<MapRegion>((a, b) => client.from('crisis_map_regions').select('*').eq('crisis_id', ref.id).order('region_key').range(a, b)),
    paged<Omit<MapUnit, 'note'>>((a, b) => client.from('crisis_units').select(UNIT_COLUMNS).eq('crisis_id', ref.id).order('created_at').order('id').range(a, b)),
    paged<MapShape>((a, b) => client.from('crisis_shapes').select('*').eq('crisis_id', ref.id).order('created_at').order('id').range(a, b)),
    staffNotes(client, ref),
  ]);
  return { regions, units: units.map((u) => ({ ...u, note: notes.units[u.id] ?? null })), shapes };
}

export async function setRegionOwner(ref: CrisisRef, regionKey: string, ownerCabinetId: string | null): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_map_regions')
    .upsert({ crisis_id: ref.id, region_key: regionKey, owner_cabinet_id: ownerCabinetId, updated_at: serverNowIso() })
    .select('region_key');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not change the border.'));
}

/** Saves edited country outlines in one write (map power), keeping each row's owner. null geometry = the world map's own. */
export async function saveRegionGeometries(
  ref: CrisisRef, rows: Array<{ key: string; owner_cabinet_id: string | null; geometry: RegionGeometry | null }>,
): Promise<void> {
  if (!rows.length) return;
  const client = await c(ref);
  const at = serverNowIso();
  const res = await client.from('crisis_map_regions')
    .upsert(rows.map((r) => ({ crisis_id: ref.id, region_key: r.key, owner_cabinet_id: r.owner_cabinet_id, geometry: r.geometry, updated_at: at })))
    .select('region_key');
  if (res.error || (res.data?.length ?? 0) < rows.length) throw new UserFacingError(crisisError(res.error, 'Could not change the border.'));
}

export async function saveUnit(ref: CrisisRef, u: Partial<MapUnit> & { id?: string }): Promise<string> {
  const client = await c(ref);
  const { id, ...rest } = u;
  const res = id
    ? await client.from('crisis_units').update(rest).eq('id', id).select('id')
    : await client.from('crisis_units').insert({ ...rest, crisis_id: ref.id }).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the unit.'));
  return (res.data[0] as { id: string }).id;
}

export async function deleteUnit(ref: CrisisRef, id: string): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_units').delete().eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not remove the unit.'));
}

export async function saveShape(ref: CrisisRef, s: Partial<MapShape> & { id?: string }): Promise<string> {
  const client = await c(ref);
  const { id, ...rest } = s;
  const res = id
    ? await client.from('crisis_shapes').update(rest).eq('id', id).select('id')
    : await client.from('crisis_shapes').insert({ ...rest, crisis_id: ref.id }).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the shape.'));
  return (res.data[0] as { id: string }).id;
}

export async function deleteShape(ref: CrisisRef, id: string): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_shapes').delete().eq('id', id).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not remove the shape.'));
}

/** Applies a whole map edit set in one transaction (docs/crisis/sql/020); answers the ids of the added shapes, in order. */
export async function applyMapSet(ref: CrisisRef, set: Record<string, unknown>): Promise<string[]> {
  const client = await c(ref);
  const res = await client.rpc('crisis_apply_map_set', { p_crisis: ref.id, p_set: set });
  const out = must(res, 'Could not save the map changes.') as { ok?: boolean; added?: string[] };
  if (!out.ok) throw new UserFacingError('Could not save the map changes.');
  return Array.isArray(out.added) ? out.added : [];
}

/** The crisis team's shared unsent map draft (staff only); null when there is none. */
export async function loadMapDraft(ref: CrisisRef): Promise<unknown | null> {
  return (await loadMapDraftVersioned(ref)).payload;
}

/** The shared draft with its version (0 when there is none), for saveMapDraftVersioned. */
export async function loadMapDraftVersioned(ref: CrisisRef): Promise<{ payload: unknown | null; version: number; updated_by: string | null }> {
  const client = await c(ref);
  const res = await client.from('crisis_map_drafts').select('payload, version, updated_by').eq('crisis_id', ref.id).maybeSingle();
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not load the unsent map changes.'));
  const row = res.data as { payload?: unknown; version?: number; updated_by?: string | null } | null;
  return { payload: row?.payload ?? null, version: row?.version ?? 0, updated_by: row?.updated_by ?? null };
}

export type MapDraftSave =
  | { ok: true; version: number }
  | { ok: false; reason: 'newer'; version: number; payload: unknown; updated_by: string | null };

/** Saves the shared draft only if nobody saved since `base` (docs/crisis/sql/029c). On 'newer' merge the returned
 *  payload with yours and save again on its version. */
export async function saveMapDraftVersioned(ref: CrisisRef, payload: Record<string, unknown>, base: number): Promise<MapDraftSave> {
  const client = await c(ref);
  const res = await client.rpc('crisis_save_map_draft', { p_crisis: ref.id, p_payload: payload, p_base: base });
  return must(res, 'Could not save the unsent map changes.') as MapDraftSave;
}

export type MapSend =
  | { ok: true; added: string[]; addedUnits: string[] }
  | { ok: false; reason: 'already_sent' }
  | { ok: false; reason: 'newer'; version: number; payload: unknown; updated_by: string | null };

/** Sends the team's unsent map changes ONCE: the changes and the clearing of the draft are one transaction under a lock, so two
 *  people pressing at the same moment send one set (docs/crisis/sql/075). `set` is the draft as read at version `base`. */
export async function sendMapDraft(ref: CrisisRef, set: Record<string, unknown>, base: number): Promise<MapSend> {
  const client = await c(ref);
  const res = await client.rpc('crisis_send_map_draft', { p_crisis: ref.id, p_base: base, p_set: set });
  return must(res, 'Could not send the changes.') as MapSend;
}

/** After a send: clears the draft only if it is still the version that was sent; a newer one is kept. */
export async function clearMapDraftVersioned(ref: CrisisRef, base: number): Promise<{ ok: boolean; kept?: boolean; version?: number }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_clear_map_draft', { p_crisis: ref.id, p_base: base });
  return must(res, 'Could not clear the unsent map changes.') as { ok: boolean; kept?: boolean; version?: number };
}

/** Writes the shared draft; a null payload throws it away. */
export async function saveMapDraft(ref: CrisisRef, payload: Record<string, unknown> | null): Promise<void> {
  const client = await c(ref);
  if (payload === null) {
    const del = await client.from('crisis_map_drafts').delete().eq('crisis_id', ref.id);
    if (del.error) throw new UserFacingError(crisisError(del.error, 'Could not clear the unsent map changes.'));
    return;
  }
  const res = await client.from('crisis_map_drafts')
    .upsert({ crisis_id: ref.id, payload, updated_at: serverNowIso() })
    .select('crisis_id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not save the unsent map changes.'));
}

// ─────────── Media (bucket crisis-media, public; see docs/crisis/sql/006) ───────────

const BANNER_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_MEDIA_BYTES = 20 * 1024 * 1024;

// Every path carries its own time stamp and is never overwritten, so a browser may keep a copy for a year.
async function upload(ref: CrisisRef, path: string, file: Blob, contentType: string = file.type): Promise<string> {
  const client = await c(ref);
  const res = await client.storage.from('crisis-media').upload(path, file, { contentType, cacheControl: ONE_YEAR_CACHE, upsert: false });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not upload the file. Try again.'));
  return client.storage.from('crisis-media').getPublicUrl(path).data.publicUrl;
}

/** A news banner: JPG, PNG, WebP or GIF up to 20 MB. The path shape is trusted by the live room
 *  (CRISIS_BANNER_PATH in src/lib/chatAttachments.ts): change both together. */
export async function uploadCrisisBanner(ref: CrisisRef, file: File): Promise<string> {
  if (!BANNER_TYPES.includes(file.type)) throw new UserFacingError('Use a JPG, PNG, WebP or GIF image.');
  if (file.size > MAX_MEDIA_BYTES) throw new UserFacingError('The image is over 20 MB.');
  const small = await shrinkImage(file, { maxSide: MAX_SIDE.banner });
  return upload(ref, `${ref.id}/news/${Date.now()}-banner.${small.ext}`, small.blob, small.contentType);
}

/** A picture attached to a directive or a clarification: JPG, PNG, WebP or GIF up to 20 MB. Returns the public address. */
export async function uploadCrisisImage(ref: CrisisRef, file: File): Promise<string> {
  if (!BANNER_TYPES.includes(file.type)) throw new UserFacingError('Use a JPG, PNG, WebP or GIF image.');
  if (file.size > MAX_MEDIA_BYTES) throw new UserFacingError('The image is over 20 MB.');
  const small = await shrinkImage(file, { maxSide: MAX_SIDE.banner });
  return upload(ref, `${ref.id}/directives/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${small.ext}`, small.blob, small.contentType);
}

/** Any attached file: audio (mp3, m4a, wav, ogg), video (mp4, webm, mov), PDF, Word, PowerPoint, Excel, text, csv, zip or an image.
 *  Documents and images up to 20 MB, audio and video up to 50 MB (the bucket allows the same: docs/crisis/sql/hultmun-press-media.sql). */
export async function uploadCrisisFile(ref: CrisisRef, file: File): Promise<{ url: string; name: string }> {
  const type = resolveFileType(file);
  if (!type) throw new UserFacingError('Use an audio, video, PDF, Word, PowerPoint, Excel, text or image file.');
  if (file.size > maxBytesFor(type)) throw new UserFacingError(`The file is over ${type.startsWith('audio/') || type.startsWith('video/') ? 50 : 20} MB.`);
  const safe = file.name.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'file';
  const url = await upload(ref, `${ref.id}/files/${Date.now()}-${safe}`, file, type);
  return { url, name: file.name };
}

// ─────────── View as, room codes ───────────

/** Directors (through their own account) open the crisis as another person on this device. */
/** The shared demo (part 48): what "Try it as" needs, for any signed-in account. No emails, codes or people on an account. */
export interface DemoTryAs {
  members: Member[];
  characters: Array<Pick<Character, 'id' | 'crisis_id' | 'cabinet_id' | 'name' | 'picture_url' | 'status'>>;
  cabinets: Array<Pick<Cabinet, 'id' | 'crisis_id' | 'conference_committee_id' | 'name' | 'short_name' | 'color' | 'sort'>>;
  rooms: Array<{ cabinet_id: string; code: string; chair_password: string | null }>;
}
export async function loadDemoTryAs(crisisId: string): Promise<DemoTryAs> {
  const client = await getCrisisClient('', '');
  const res = await client.rpc('crisis_demo_try_as', { p_crisis: crisisId });
  return must(res, 'Could not load the people in this crisis.') as DemoTryAs;
}

export async function viewAs(ref: CrisisRef, memberId: string): Promise<void> {
  const client = await getCrisisClient('', ''); // the account, never a stored token
  const res = await client.rpc('crisis_view_as', { p_member: memberId });
  const r = must(res, 'Could not open the crisis as this person.') as { token: string; conference_slug: string; crisis_slug: string };
  saveCrisisToken(r.conference_slug, r.crisis_slug, r.token);
}

/** Public: the crisis behind a live room code, or null. */
export async function crisisForRoom(code: string): Promise<{ conference_slug: string; crisis_slug: string; name: string } | null> {
  const res = await anonClient.rpc('crisis_for_room', { p_code: code });
  if (res.error) return null;
  return (res.data as { conference_slug: string; crisis_slug: string; name: string } | null) ?? null;
}

// ─────────── Meetings ───────────

export async function listMeetings(ref: CrisisRef): Promise<Meeting[]> {
  const client = await c(ref);
  return tickRead('listMeetings', ref, client, async () => {
    const [res, notes] = await Promise.all([
      client.from('crisis_meetings').select(MEETING_COLUMNS).eq('crisis_id', ref.id).order('created_at', { ascending: false }).limit(1000),
      staffNotes(client, ref),
    ]);
    return (must(res, 'Could not load the meetings.') as Array<Omit<Meeting, 'outcome_note'>>).map((m) => ({ ...m, outcome_note: notes.meetings[m.id] ?? null }));
  });
}

/** An invited delegate accepts or declines a meeting request (docs/crisis/sql/029e). */
export async function respondMeeting(ref: CrisisRef, meetingId: string, accept: boolean): Promise<{ ok: boolean; status?: MeetingStatus; reason?: 'decided' }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_respond_meeting', { p_meeting: meetingId, p_accept: accept });
  return must(res, 'Could not save your answer. Try again.') as { ok: boolean; status?: MeetingStatus; reason?: 'decided' };
}

/** Who answered an invitation so far. */
export async function listMeetingResponses(ref: CrisisRef): Promise<Array<{ meeting_id: string; character_id: string; response: 'accepted' | 'declined'; responded_at: string }>> {
  const client = await c(ref);
  return tickRead('listMeetingResponses', ref, client, async () => {
    const res = await client.from('crisis_meeting_responses').select('meeting_id, character_id, response, responded_at').eq('crisis_id', ref.id);
    return must(res, 'Could not load the answers.') as Array<{ meeting_id: string; character_id: string; response: 'accepted' | 'declined'; responded_at: string }>;
  });
}

/** Pause or reopen directives for one cabinet (the crisis-wide switch still pauses every cabinet). */
export async function setCabinetDirectivesOpen(ref: CrisisRef, cabinetId: string, open: boolean, note?: string | null): Promise<void> {
  const client = await c(ref);
  const res = await client.from('crisis_cabinets').update({ directives_open: open, directives_paused_note: open ? null : (note?.trim() || null) })
    .eq('id', cabinetId).select('id');
  if (res.error || !res.data?.length) throw new UserFacingError(crisisError(res.error, 'Could not change the pause.'));
}

/** The last change of each resource, read directly in the database (staff). */
export async function loadResourceLastChanges(ref: CrisisRef): Promise<Array<{ resource_id: string; delta: number; amount_after: number; reason: string | null; created_at: string }>> {
  const client = await c(ref);
  const res = await client.rpc('crisis_resource_last_changes', { p_crisis: ref.id });
  return must(res, 'Could not load the resources.') as Array<{ resource_id: string; delta: number; amount_after: number; reason: string | null; created_at: string }>;
}

export type RequestMeetingResult = { ok: true; id: string; status: MeetingStatus } | { ok: false; reason: 'nobody' | 'other_cabinet' };

/** The characters the caller may ask to a meeting: names and pictures only (docs/crisis/sql/037). Other cabinets are included while crossCabinetMeetings is on, even when otherCabinets is 'hidden'. */
export type MeetingPerson = Pick<Character, 'id' | 'cabinet_id' | 'name' | 'status' | 'picture_url'>;
export async function loadMeetingPeople(ref: CrisisRef): Promise<MeetingPerson[]> {
  const client = await c(ref);
  const res = await client.rpc('crisis_meeting_people', { p_crisis: ref.id });
  return (must(res, 'Could not load who you can meet.') as MeetingPerson[] | null) ?? [];
}

// Third parties on the map (docs/crisis/sql/037). Each needs the map power.
export type AddPartyResult = { ok: true; id: string; existing: boolean } | { ok: false; reason: 'name' | 'too_many' };
export async function addThirdParty(ref: CrisisRef, name: string, color: string): Promise<AddPartyResult> {
  const client = await c(ref);
  const res = await client.rpc('crisis_add_party', { p_crisis: ref.id, p_name: name, p_color: color });
  return must(res, 'Could not add that owner. Try again.') as AddPartyResult;
}
export async function editThirdParty(ref: CrisisRef, id: string, name: string, color: string): Promise<{ ok: boolean; reason?: 'name' }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_edit_party', { p_crisis: ref.id, p_id: id, p_name: name, p_color: color });
  return must(res, 'Could not save that owner. Try again.') as { ok: boolean; reason?: 'name' };
}
/** Refused with 'in_draft' while the team's unsent map changes give anything to it (docs/crisis/sql/038). */
export async function removeThirdParty(ref: CrisisRef, id: string): Promise<{ ok: boolean; reason?: 'in_draft' }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_remove_party', { p_crisis: ref.id, p_id: id });
  return (must(res, 'Could not remove that owner. Try again.') as { ok: boolean; reason?: 'in_draft' } | null) ?? { ok: true };
}
export async function requestMeeting(ref: CrisisRef, m: { character_ids: string[]; intention: string; duration_minutes: number; wanted_time?: string | null }): Promise<RequestMeetingResult> {
  const client = await c(ref);
  const res = await client.rpc('crisis_request_meeting', { p_crisis: ref.id, p: m });
  return must(res, 'Could not ask for the meeting. Try again.') as RequestMeetingResult;
}

export async function decideMeeting(ref: CrisisRef, meetingId: string, status: MeetingStatus, staffNote?: string | null, outcomeNote?: string | null): Promise<void> {
  const client = await c(ref);
  const res = await client.rpc('crisis_decide_meeting', { p_meeting: meetingId, p_status: status, p_staff_note: staffNote ?? null, p_outcome_note: outcomeNote ?? null });
  must(res, 'Could not save that meeting decision.');
}

/** False when the crisis team had already decided it. */
export async function cancelMeeting(ref: CrisisRef, meetingId: string): Promise<boolean> {
  const client = await c(ref);
  const res = await client.rpc('crisis_cancel_meeting', { p_meeting: meetingId });
  return must(res, 'Could not cancel the meeting.') === true;
}

// ─────────── Notifications (the bell) ───────────

export async function listNotifications(ref: CrisisRef): Promise<CrisisNotification[]> {
  const client = await c(ref);
  return sharedRead(sharedReadKey('listNotifications', ref, client), ref.id, async () => {
    const res = await client.from('crisis_notifications').select('*').eq('crisis_id', ref.id).order('created_at', { ascending: false }).limit(80);
    return must(res, 'Could not load notifications.') as CrisisNotification[];
  });
}

/** Mark some (or, with no ids, all) of my notifications read. */
export async function markNotificationsRead(ref: CrisisRef, ids?: string[]): Promise<void> {
  forgetSharedReads(ref.id);
  const client = await c(ref);
  const res = await client.rpc('crisis_mark_notifications_read', { p_crisis: ref.id, p_ids: ids ?? null });
  forgetSharedReads(ref.id);
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not mark those as read.'));
}

// ─────────── Backroom messages (docs/crisis/sql/052) ───────────
// One thread per delegate's character. The crisis team reads every thread; a delegate reads their own.

export interface BackroomMessage {
  id: string; crisis_id: string; character_id: string; author_member_id: string | null;
  from_staff: boolean; to_member_id: string | null; body: string; created_at: string;
}
export interface BackroomRead { member_id: string; character_id: string; read_at: string }
export interface BackroomContact { id: string; name: string; role: 'director' | 'assistant_director' | 'backroomer' }

export async function listBackroomMessages(ref: CrisisRef): Promise<BackroomMessage[]> {
  const client = await c(ref);
  return tickRead('listBackroomMessages', ref, client, async () => {
    const rows = await readAllRows<BackroomMessage>((from, to) => client.from('crisis_backroom_messages').select('*').eq('crisis_id', ref.id)
      .order('created_at', { ascending: false }).order('id').range(from, to), 'Could not load the messages.');
    return rows.reverse();
  });
}

export async function listBackroomReads(ref: CrisisRef): Promise<BackroomRead[]> {
  const client = await c(ref);
  return tickRead('listBackroomReads', ref, client, async () => {
    const res = await client.from('crisis_backroom_message_reads').select('member_id, character_id, read_at').eq('crisis_id', ref.id);
    return must(res, 'Could not load the messages.') as BackroomRead[];
  });
}

export async function backroomContacts(ref: CrisisRef): Promise<BackroomContact[]> {
  const client = await c(ref);
  const res = await client.rpc('crisis_backroom_contacts', { p_crisis: ref.id });
  const data = must(res, 'Could not load the crisis team.');
  return (Array.isArray(data) ? data : []) as BackroomContact[];
}

export type SendBackroomResult = { ok: true; id: string } | { ok: false; reason: 'empty' | 'too_long' | 'slow_down'; limit?: number };

/** A delegate writes to the backroom (toMember null) or one person on the crisis team; staff answer in a character's thread. */
export async function sendBackroomMessage(ref: CrisisRef, body: string, opts: { toMember?: string | null; character?: string | null } = {}): Promise<SendBackroomResult> {
  const client = await c(ref);
  const res = await client.rpc('crisis_send_backroom_message', { p_crisis: ref.id, p_body: body, p_to_member: opts.toMember ?? null, p_character: opts.character ?? null });
  return must(res, 'Could not send the message. Your text is kept, try again.') as SendBackroomResult;
}

export async function markBackroomRead(ref: CrisisRef, characterId: string): Promise<void> {
  const client = await c(ref);
  const res = await client.rpc('crisis_mark_backroom_read', { p_crisis: ref.id, p_character: characterId });
  if (res.error) throw new UserFacingError(crisisError(res.error, 'Could not mark it read.'));
}

// ── The thank-you gift (docs/crisis/sql/055): one personal Unlimited voucher per delegate ──
export interface CrisisGift { code: string; saved: boolean; activated: boolean; expires_at: string | null }
export async function myGift(ref: CrisisRef): Promise<CrisisGift | null> {
  const client = await c(ref);
  const res = await client.rpc('crisis_my_gift', { p_crisis: ref.id });
  if (res.error) return null;
  return (res.data as CrisisGift | null) ?? null;
}
export async function saveGift(ref: CrisisRef): Promise<void> {
  const client = await c(ref);
  await client.rpc('crisis_save_gift', { p_crisis: ref.id });
}
export async function activateGift(ref: CrisisRef): Promise<{ ok: boolean; until?: string; already?: boolean; message?: string }> {
  const client = await c(ref);
  const res = await client.rpc('crisis_activate_gift', { p_crisis: ref.id });
  return must(res, 'Could not activate your voucher. Try again.') as { ok: boolean; until?: string; already?: boolean; message?: string };
}

// ─────────── Review round 2 (14 Dec 2026): the people in a meeting, and delegate messages nobody has answered ───────────

/** The characters in some meetings, by meeting id: the one who asks first, then the ones asked (the bell shows their pictures). A failed read is empty. */
export async function meetingCharacters(ref: CrisisRef, ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const client = await c(ref);
  const res = await client.from('crisis_meetings').select('id, requested_by_character, character_ids').in('id', ids);
  for (const r of (res.data ?? []) as Array<{ id: string; requested_by_character: string | null; character_ids: string[] | null }>) {
    out.set(r.id, [...new Set([r.requested_by_character, ...(r.character_ids ?? [])].filter((x): x is string => !!x))]);
  }
  return out;
}

/** A delegate thread whose latest message is the delegate's own: nobody on the crisis team has answered yet. */
export interface UnansweredBackroomThread {
  character_id: string;
  /** When the newest unanswered message was written, and its text. */
  last_at: string;
  /** When the oldest unanswered message was written (how long the delegate has waited). */
  since: string;
  body: string;
  /** How many delegate messages came after the crisis team's last answer. */
  count: number;
  /** The crisis team members the unanswered messages were addressed to by name; `to_backroom` when any went to the whole backroom. */
  to_members: string[];
  to_backroom: boolean;
}

/** Read only (staff): every thread whose latest message is from the delegate. Reads every message of the crisis. */
export async function listUnansweredBackroomThreads(ref: CrisisRef): Promise<UnansweredBackroomThread[]> {
  const client = await c(ref);
  const rows = await readAllRows<{ character_id: string; from_staff: boolean; to_member_id: string | null; body: string; created_at: string }>((from, to) =>
    client.from('crisis_backroom_messages').select('character_id, from_staff, to_member_id, body, created_at')
      .eq('crisis_id', ref.id).order('created_at', { ascending: false }).order('id').range(from, to), 'Could not load the messages.');
  const stopped = new Set<string>();
  const open = new Map<string, UnansweredBackroomThread>();
  // Newest first: the delegate messages seen before a thread's first staff message are the unanswered ones; that staff message ends the count.
  for (const r of rows) {
    if (stopped.has(r.character_id)) continue;
    if (r.from_staff) { stopped.add(r.character_id); continue; }
    const t = open.get(r.character_id);
    if (!t) {
      open.set(r.character_id, { character_id: r.character_id, last_at: r.created_at, since: r.created_at, body: r.body, count: 1, to_members: r.to_member_id ? [r.to_member_id] : [], to_backroom: !r.to_member_id });
    } else {
      t.count += 1;
      t.since = r.created_at;
      if (r.to_member_id) { if (!t.to_members.includes(r.to_member_id)) t.to_members.push(r.to_member_id); } else t.to_backroom = true;
    }
  }
  return [...open.values()];
}
