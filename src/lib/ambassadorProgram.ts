'use client';

// Gavelling Ambassador applications (gift 12, 6 Dec 2026; migration ambassador_program_applications).
// ambassador_program() says whether the round is open (anyone); submit_ambassador_application(p_answers)
// saves or updates the caller's one application for the round and snapshots their MUN CV;
// my_ambassador_application() reads it back; /admin reviews through admin_ambassador_applications and
// admin_set_ambassador_application. The older ambassador_applications table and /api/ambassador are the
// retired form: nothing here touches them.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { supabase as anon } from '@/lib/supabase';
import { UserFacingError, friendlyError } from '@/lib/friendlyError';

export const AMBASSADOR_ANSWER_KEYS = ['city', 'country', 'school', 'year', 'used_gavelling', 'next_12_months', 'why', 'how', 'intro'] as const;
export type AmbassadorAnswerKey = (typeof AMBASSADOR_ANSWER_KEYS)[number];
export type AmbassadorAnswers = Record<AmbassadorAnswerKey, string>;
export type AmbassadorStatus = 'submitted' | 'shortlisted' | 'accepted' | 'declined';

export interface AmbassadorProgram {
  round: string;
  /** When applications open (ambassador_program().opens_at; 12 Dec 2026 06:00 UTC for this round, door 12). */
  opensAt: string;
  closesAt: string;
  open: boolean;
}

/** One conference from the MUN CV snapshot taken when the person applied. */
export interface AmbassadorCvEntry {
  conference_name?: string | null;
  entry_type?: string | null;
  committee?: string | null;
  allocation?: string | null;
  event_date?: string | null;
  awards?: string[] | null;
  logo_url?: string | null;
  [k: string]: unknown;
}

export interface MyAmbassadorApplication {
  id: string;
  answers: Partial<AmbassadorAnswers>;
  cv_snapshot: AmbassadorCvEntry[];
  status: AmbassadorStatus;
  created_at: string | null;
  updated_at: string | null;
}

export interface AdminAmbassadorApplication extends MyAmbassadorApplication {
  user_id: string;
  name: string | null;
  email: string | null;
  nationality: string | null;
  date_of_birth: string | null;
  avatar_url: string | null;
  admin_note: string | null;
}

export interface SubmitAmbassadorAnswer {
  ok: boolean;
  id?: string;
  new?: boolean;
  message?: string;
  /** The answer key (or 'experience' for the MUN CV) a refusal is about. */
  field?: string;
}

const SESSION = 'Your session has expired. Refresh the page and sign in again.';
// Open only between opening and closing (prompt 72: the old fallback said open before 15 December).
const PROGRAM_FALLBACK: AmbassadorProgram = {
  round: '2026-12',
  opensAt: '2026-12-12T06:00:00Z',
  closesAt: '2027-01-16T00:00:00Z',
  open: Date.now() >= Date.parse('2026-12-12T06:00:00Z') && Date.now() < Date.parse('2027-01-16T00:00:00Z'),
};

async function authed() {
  const c = await getFreshAuthedClient();
  if (!c) throw new UserFacingError(SESSION);
  return c;
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const STATUSES: AmbassadorStatus[] = ['submitted', 'shortlisted', 'accepted', 'declined'];

function readApplication(raw: unknown): MyAmbassadorApplication | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string') return null;
  return {
    id: o.id,
    answers: (o.answers && typeof o.answers === 'object' ? o.answers : {}) as Partial<AmbassadorAnswers>,
    cv_snapshot: Array.isArray(o.cv_snapshot) ? (o.cv_snapshot as AmbassadorCvEntry[]) : [],
    status: STATUSES.includes(o.status as AmbassadorStatus) ? (o.status as AmbassadorStatus) : 'submitted',
    created_at: str(o.created_at),
    updated_at: str(o.updated_at),
  };
}

/** Whether the round is open. A failed read falls back to the closing date. */
export async function fetchAmbassadorProgram(): Promise<AmbassadorProgram> {
  try {
    const { data, error } = await anon.rpc('ambassador_program');
    if (error || !data || typeof data !== 'object') return PROGRAM_FALLBACK;
    const o = data as Record<string, unknown>;
    return {
      round: str(o.round) ?? PROGRAM_FALLBACK.round,
      opensAt: str(o.opens_at) ?? PROGRAM_FALLBACK.opensAt,
      closesAt: str(o.closes_at) ?? PROGRAM_FALLBACK.closesAt,
      open: typeof o.open === 'boolean' ? o.open : PROGRAM_FALLBACK.open,
    };
  } catch {
    return PROGRAM_FALLBACK;
  }
}

export async function submitAmbassadorApplication(answers: AmbassadorAnswers): Promise<SubmitAmbassadorAnswer> {
  const fallback = 'Your application could not be sent. Try again in a moment.';
  try {
    const c = await authed();
    const { data, error } = await c.rpc('submit_ambassador_application', { p_answers: answers });
    if (error) return { ok: false, message: friendlyError(error, fallback) };
    const o = (data ?? {}) as Record<string, unknown>;
    return {
      ok: o.ok === true,
      id: str(o.id) ?? undefined,
      new: o.new === true,
      message: str(o.message) ?? (o.ok === true ? undefined : fallback),
      field: str(o.field) ?? undefined,
    };
  } catch (e) {
    return { ok: false, message: friendlyError(e, fallback) };
  }
}

/** The caller's application this round, or null. */
export async function fetchMyAmbassadorApplication(): Promise<MyAmbassadorApplication | null> {
  const c = await getFreshAuthedClient();
  if (!c) return null;
  const { data, error } = await c.rpc('my_ambassador_application');
  if (error) throw new UserFacingError(friendlyError(error, 'Could not read your application.'));
  return readApplication(data);
}

/** /admin: every application, or those with one status. Platform admins only (raw errors allowed). */
export async function fetchAdminAmbassadorApplications(status: AmbassadorStatus | null): Promise<AdminAmbassadorApplication[]> {
  const c = await authed();
  const { data, error } = await c.rpc('admin_ambassador_applications', { p_status: status });
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw): AdminAmbassadorApplication[] => {
    const base = readApplication(raw);
    if (!base) return [];
    const o = raw as Record<string, unknown>;
    return [{
      ...base,
      user_id: str(o.user_id) ?? '',
      name: str(o.name),
      email: str(o.email),
      nationality: str(o.nationality),
      date_of_birth: str(o.date_of_birth),
      avatar_url: str(o.avatar_url),
      admin_note: str(o.admin_note),
    }];
  });
}

/** /admin: set an application's status and the team's note. */
export async function adminSetAmbassadorApplication(id: string, status: AmbassadorStatus, note: string | null): Promise<{ ok: boolean; message?: string }> {
  const c = await authed();
  const { data, error } = await c.rpc('admin_set_ambassador_application', { p_id: id, p_status: status, p_note: note });
  if (error) throw error;
  const o = (data ?? {}) as Record<string, unknown>;
  return { ok: o.ok !== false, message: str(o.message) ?? undefined };
}
