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
  };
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

/** picks: the full list of covered members for 'some'; null keeps whoever is covered now. */
export function setDelegationCover(societyId: string, mode: CoverMode, picks: string[] | null): Promise<CoverResult> {
  return call('set_delegation_cover', { p_society_id: societyId, p_mode: mode, p_picks: picks },
    'Who your delegation pays for could not be saved. Try again in a moment.');
}

/** The leader card hands the cover to every row menu (MemberMenu) without threading it through the table. */
export interface CoverCtx { cover: Cover | null; societyId: string; onCoverChanged: (c: Cover) => void }
export const DelegationCoverContext = createContext<CoverCtx | null>(null);
