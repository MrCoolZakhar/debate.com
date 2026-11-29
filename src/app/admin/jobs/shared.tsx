'use client';

// Shared pieces of the staff Job Board tab: the RPC helper, the row types, the
// buttons and the small words (status, role, place) every part draws the same.

import type { ReactNode } from 'react';
import {
  Briefcase, CircleCheck, CircleHelp, Clock, EyeOff, Gavel, Lock, Users,
  type LucideIcon,
} from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, NEU_GRADIENTS, OUTFIT } from '@/components/neu';
import { GOLD_CTA_BG, GOLD_CTA_BG_HOVER, GOLD_CTA_INK, GOLD_CTA_SHADOW } from '@/components/GoldButton';
import type { JobCard, JobQuestionType, JobRole } from '@/lib/jobBoard';
import { RED } from '../staffBits';

export interface AdminQuestion {
  id: string;
  text: string;
  type: JobQuestionType;
  options: string[];
  ideal: string | null;
  essential: boolean;
}

export interface AdminListing extends JobCard {
  status: string | null;
  open: boolean;
  hidden_at: string | null;
  hidden_note: string | null;
  created_by_email: string | null;
  created_at: string | null;
  charged_credits: number | null;
  description: string | null;
  outside_url: string | null;
  premium_apply: 'link' | 'form' | null;
  questions: AdminQuestion[] | null;
  deadline: string | null;
  applicants: number | null;
}

export type RpcResult = { ok?: boolean; message?: string; field?: string; id?: string } | null;

export async function rpc<T = RpcResult>(fn: string, args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const client = await getFreshAuthedClient();
  if (!client) return { data: null, error: 'Not signed in.' };
  const { data, error } = await client.rpc(fn, args);
  if (error) return { data: null, error: error.message };
  return { data: data as T, error: null };
}

/** A write is verified only when the RPC answered ok: true. */
export function writeError(r: { data: RpcResult; error: string | null }): string | null {
  if (r.error) return r.error;
  if (!r.data || r.data.ok !== true) return r.data?.message ?? 'The database did not confirm the change.';
  return null;
}

// ── Words ───────────────────────────────────────────────────────────────────

export const AMBER = '#8A5A1F';
export const GOLD_DEEP = '#8A6A12';

export type StatusKey = 'live' | 'notopen' | 'hidden' | 'closed' | 'other';

export function statusKey(l: AdminListing): StatusKey {
  if (l.hidden_at) return 'hidden';
  const s = (l.status ?? '').toLowerCase();
  if (s === 'live' && l.open) return 'live';
  if (s === 'live') return 'notopen';
  if (s === 'closed') return 'closed';
  return 'other';
}

export function statusLook(l: AdminListing): { Icon: LucideIcon; word: string; color: string } {
  switch (statusKey(l)) {
    case 'live': return { Icon: CircleCheck, word: 'Live', color: NEU.forest };
    case 'notopen': return { Icon: Clock, word: 'Live, not open', color: AMBER };
    case 'hidden': return { Icon: EyeOff, word: 'Hidden', color: RED };
    case 'closed': return { Icon: Lock, word: 'Closed', color: NEU.inkSoft };
    default: {
      const s = (l.status ?? '').trim();
      return { Icon: CircleHelp, word: s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Unknown', color: NEU.inkSoft };
    }
  }
}

export const ROLE_ICON: Record<JobRole, LucideIcon> = {
  chair: Gavel,
  secretariat: Briefcase,
  staff: Users,
};

export function isOnline(l: AdminListing): boolean {
  return (l.conference?.format ?? '').toLowerCase() === 'online';
}

// ── Buttons ─────────────────────────────────────────────────────────────────

export const INPUT: React.CSSProperties = {
  fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, background: '#FFFFFF',
  border: '1px solid color-mix(in srgb, var(--gv-main) 16%, transparent)', borderRadius: 10,
  padding: '8px 11px', width: '100%',
};

export function MainButton({ children, onClick, disabled, busy, icon: Icon }: {
  children: ReactNode; onClick: () => void; disabled?: boolean; busy?: boolean; icon?: LucideIcon;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className="inline-flex items-center gap-1.5 focus:outline-none active:scale-[0.97] transition-transform"
      style={{
        fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, padding: '8px 14px', borderRadius: 10, border: 'none',
        cursor: disabled || busy ? 'default' : 'pointer', opacity: disabled || busy ? 0.6 : 1,
        color: '#FFFFFF', background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
        boxShadow: NEU.outSm, whiteSpace: 'nowrap',
      }}
    >
      {busy ? 'Working' : (<>{Icon && <Icon size={14} strokeWidth={1.5} aria-hidden />}{children}</>)}
    </button>
  );
}

/** The one gold call to action of the tab, in sentence case. */
export function GoldAction({ children, onClick, icon: Icon }: { children: ReactNode; onClick: () => void; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 focus:outline-none active:scale-[0.97] transition-transform"
      style={{
        fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, padding: '9px 16px', borderRadius: 12, border: 'none',
        cursor: 'pointer', color: GOLD_CTA_INK, background: GOLD_CTA_BG, boxShadow: GOLD_CTA_SHADOW, whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => { e.currentTarget.style.background = GOLD_CTA_BG_HOVER; }}
      onMouseLeave={e => { e.currentTarget.style.background = GOLD_CTA_BG; }}
    >
      {Icon && <Icon size={15} strokeWidth={1.5} aria-hidden />}
      {children}
    </button>
  );
}

export function SoftButton({ children, onClick, disabled, busy, danger, icon: Icon, href }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; busy?: boolean; danger?: boolean; icon?: LucideIcon; href?: string;
}) {
  const style: React.CSSProperties = {
    fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, padding: '7px 12px', borderRadius: 10,
    border: '1px solid color-mix(in srgb, var(--gv-main) 14%, transparent)',
    cursor: disabled || busy ? 'default' : 'pointer', opacity: disabled || busy ? 0.55 : 1,
    color: danger ? RED : NEU.forest, background: '#FFFFFF', boxShadow: NEU.outSm, whiteSpace: 'nowrap', textDecoration: 'none',
  };
  const inner = busy ? 'Working' : (<>{Icon && <Icon size={14} strokeWidth={1.5} aria-hidden />}{children}</>);
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 focus:outline-none" style={style}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy} className="inline-flex items-center gap-1.5 focus:outline-none active:scale-[0.97] transition-transform" style={style}>
      {inner}
    </button>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <p style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.ink, marginBottom: 5 }}>{children}</p>;
}

export function Toggle({ on, onClick, children, icon: Icon }: { on: boolean; onClick: () => void; children: ReactNode; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="inline-flex items-center gap-1.5 focus:outline-none active:scale-[0.97] transition-transform"
      style={{
        fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, padding: '6px 12px', borderRadius: 10, cursor: 'pointer',
        border: on ? '1px solid transparent' : '1px solid color-mix(in srgb, var(--gv-main) 16%, transparent)',
        color: on ? '#FFFFFF' : NEU.ink,
        background: on ? `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})` : '#FFFFFF',
      }}
    >
      {Icon && <Icon size={14} strokeWidth={1.5} aria-hidden />}
      {children}
    </button>
  );
}
