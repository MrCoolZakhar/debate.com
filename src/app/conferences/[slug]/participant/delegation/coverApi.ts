'use client';

// Who a delegation's tickets cover (prompt 61): All (every member, in join
// order), Some (only the members the leaders pick) or None (everyone pays
// their own fee). delegation_cover reads it; set_delegation_cover changes it
// and re-covers the delegation at once (it sends nothing). A refusal carries
// the server's sentence. The client is taken at call time, never held.

import { createContext } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';

export type CoverMode = 'all' | 'some' | 'none';

export interface CoverMember {
  application_id: string;
  name: string | null;
  role: string;
  status: string;
  covered: boolean;
  picked: boolean;
  pays_own: boolean;
}

export interface Cover {
  mode: CoverMode;
  tickets: number;
  covered: number;
  unassigned: number;
  members: CoverMember[];
  /** One number per delegation (prompt 99): the delegates expected. Null when the server does not send it. */
  expectedSize: number | null;
  /** Under Some: how many delegates the leader pays for. */
  coverCount: number | null;
  /** The leader who holds the delegation's Delegate Tickets. */
  holderApplicationId: string | null;
  holderName: string | null;
  holderIsMe: boolean | null;
}

export type CoverResult = { ok: true; cover: Cover } | { ok: false; error: string };

function toCover(a: Record<string, unknown>): Cover {
  const n = (v: unknown) => { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; };
  const mode: CoverMode = a.mode === 'some' || a.mode === 'none' ? a.mode : 'all';
  return {
    mode,
    tickets: n(a.tickets),
    covered: n(a.covered),
    unassigned: n(a.unassigned),
    members: Array.isArray(a.members) ? (a.members as CoverMember[]) : [],
    expectedSize: num(a.expected_size),
    coverCount: num(a.cover_count),
    holderApplicationId: typeof a.holder_application_id === 'string' ? a.holder_application_id : null,
    holderName: typeof a.holder_name === 'string' && a.holder_name.trim() ? a.holder_name : null,
    holderIsMe: typeof a.holder_is_me === 'boolean' ? a.holder_is_me : null,
  };
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

async function call(fn: string, args: Record<string, unknown>, fallback: string): Promise<CoverResult> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data, error } = await c.rpc(fn, args);
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) return { ok: false, error: plainOrFallback(a?.error, fallback) };
    return { ok: true, cover: toCover(a) };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

export function readDelegationCover(societyId: string): Promise<CoverResult> {
  return call('delegation_cover', { p_society_id: societyId }, 'Who your delegation pays for could not be read.');
}

/** picks: the full list of covered members for 'some'; null keeps whoever is covered now.
 *  count (prompt 99): under Some, how many delegates the leader pays for (tickets follow it); null keeps it. */
export function setDelegationCover(societyId: string, mode: CoverMode, picks: string[] | null, count: number | null = null): Promise<CoverResult> {
  return call('set_delegation_cover', { p_society_id: societyId, p_mode: mode, p_picks: picks, p_count: count },
    'Who your delegation pays for could not be saved. Try again in a moment.');
}

/** The delegation's one Expected size (prompt 99); answers delegation_cover's shape. */
export function setDelegationExpectedSize(societyId: string, size: number): Promise<CoverResult> {
  return call('set_delegation_expected_size', { p_society_id: societyId, p_size: size },
    'The expected size could not be saved. Try again in a moment.');
}

/** A leader who holds no tickets moves the unpaid Delegate Tickets to themselves (prompt 99). */
export async function takeOverDelegationTickets(societyId: string): Promise<{ ok: true; moved: number } | { ok: false; error: string }> {
  const fallback = 'The tickets could not be moved. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: 'Your session has expired. Please sign in again.' };
    const { data, error } = await c.rpc('take_over_delegation_tickets', { p_society_id: societyId });
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const a = (data ?? null) as Record<string, unknown> | null;
    if (!a || a.ok !== true) return { ok: false, error: plainOrFallback(a?.error, fallback) };
    return { ok: true, moved: Number(a.moved ?? 0) || 0 };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

/** The leader card hands the cover to every row menu (MemberMenu) without threading it through the table. */
export interface CoverCtx { cover: Cover | null; societyId: string; onCoverChanged: (c: Cover) => void }
export const DelegationCoverContext = createContext<CoverCtx | null>(null);
