'use client';

// "Your delegation" on a shared seat (2 or 3 delegates) (owner, 24 Sep 2026: "they
// should be able to see the name and email of their double delegate. Make
// sure they are set up to share a delegate portal"). Both seat holders of the
// same committee + country see the same card: the partner, the shared seat,
// the shared position paper and the shared live-session seat.
//
// What is shared, and where it already was:
// • The partner's name and email come from `my_co_delegates(conference)`, a
//   SECURITY DEFINER read that answers for the CALLER's own allocations only.
//   Profiles RLS would not give an email to a seatmate, so this is the one
//   read path for it.
// • The position paper is one row per (committee, country); the seatmate RLS
//   policies on `position_papers` already let either holder read and submit it.
// • The live seat is one delegation: `delegate_seat_claims` capacity is the
//   slot's delegation_size, so both can hold it at once.
// Renders nothing on a single seat.

import { useEffect, useState } from 'react';
import { Users, Copy, Check, FileText, Radio, Armchair } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { FlagImg } from '@/components/FlagImg';
import ProfileLink from '@/components/ProfileLink';
import { SectionCard, OUTFIT } from './shared';
import { CARD_TITLE_STYLE } from './dashboardKit';
import type { ParticipantAllocation } from './types';

export interface CoDelegateRow {
  allocation_id: string;
  committee_name: string;
  committee_abbreviation: string | null;
  country_code: string;
  country_name: string;
  my_seat: number | null;
  capacity: number;
  partner_user_id: string | null;
  partner_name: string | null;
  partner_email: string | null;
  partner_avatar_url: string | null;
  partner_seat: number | null;
}

const PAPER_WORDS: Record<string, string> = {
  submitted: 'Submitted, waiting for the chairs',
  approved: 'Approved by the chairs',
  rejected: 'Returned by the chairs',
};

function initials(name: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

/** The double-delegation partner of the viewer's own seat (null on a single
 *  seat), and the shared position paper's status (undefined while reading).
 *  Shared by this card and the delegate's committee card. */
export function useCoDelegate(conferenceId: string, myAllocation: ParticipantAllocation | null): {
  row: CoDelegateRow | null;
  /** Every co-delegate the database returns for this seat (one row per partner). */
  rows: CoDelegateRow[];
  paperStatus: string | null | undefined;
} {
  const { session } = useAuth();
  const [row, setRow] = useState<CoDelegateRow | null>(null);
  const [rows, setRows] = useState<CoDelegateRow[]>([]);
  const [paperStatus, setPaperStatus] = useState<string | null | undefined>(undefined);
  const token = session?.access_token ?? null;
  const allocationId = myAllocation?.id ?? null;

  useEffect(() => {
    if (!token || !allocationId) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(token);
      const { data, error } = await supabase.rpc('my_co_delegates', { p_conference: conferenceId });
      if (cancelled || error) return;
      const all = ((data ?? []) as CoDelegateRow[]).filter(r => r.allocation_id === allocationId && r.capacity >= 2);
      const mine = all[0] ?? null;
      setRow(mine);
      setRows(all);
      if (mine && mine.capacity >= 2 && myAllocation) {
        const { data: paper } = await supabase
          .from('position_papers')
          .select('status')
          .eq('conference_committee_id', myAllocation.conference_committee_id)
          .eq('country_code', myAllocation.country_code)
          .maybeSingle();
        if (!cancelled) setPaperStatus((paper as { status: string } | null)?.status ?? null);
      }
    })().catch(() => { /* the card simply stays hidden */ });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, allocationId, conferenceId]);

  return { row, rows, paperStatus };
}

export default function CoDelegateCard({ conferenceId, myAllocation }: {
  conferenceId: string;
  myAllocation: ParticipantAllocation | null;
}) {
  const { row, rows, paperStatus } = useCoDelegate(conferenceId, myAllocation);
  const [copied, setCopied] = useState<string | null>(null);

  if (!row || !myAllocation) return null;

  // One entry per co-delegate; a seat of 3 shows both of the others. An empty
  // place still reads "not assigned yet".
  // my_co_delegates returns one row per partner (one row with no partner when
  // nobody else holds the country), so the empty places are capacity - 1 - partners.
  const filled = (rows.length > 0 ? rows : [row]).filter(p => !!(p.partner_name || p.partner_email || p.partner_user_id));
  const empties = Math.max(0, row.capacity - 1 - filled.length);
  const partners: CoDelegateRow[] = [
    ...filled,
    ...Array.from({ length: empties }, () => ({ ...row, partner_user_id: null, partner_name: null, partner_email: null, partner_avatar_url: null, partner_seat: null })),
  ];
  const everyone = row.capacity >= 3 ? 'all' : 'both';
  const committeeLabel = row.committee_abbreviation || row.committee_name;
  const sessionCode = myAllocation.conference_committees?.session_code ?? null;

  function copyEmail(email: string | null) {
    if (!email) return;
    navigator.clipboard?.writeText(email).then(() => {
      setCopied(email);
      setTimeout(() => setCopied(null), 2000);
    }).catch(() => {});
  }

  return (
    <SectionCard>
      <div className="flex items-center gap-2.5 mb-5">
        <Users size={18} strokeWidth={2.2} style={{ color: 'var(--gv-main)' }} aria-hidden />
        <h3 className="font-bold text-[16px]" style={{ color: '#1C1410', fontFamily: OUTFIT, margin: 0 }}>
          Your Delegation
        </h3>
      </div>

      {/* The co-delegates */}
      <div className="flex flex-col gap-5">
      {partners.map((p, idx) => {
        const hasPartner = !!(p.partner_name || p.partner_email);
        return (
      <div key={p.partner_user_id ?? p.partner_email ?? idx} className="flex items-center gap-4">
        {p.partner_avatar_url ? (
          <img
            src={p.partner_avatar_url}
            alt=""
            style={{ width: 56, height: 56, borderRadius: 9999, objectFit: 'cover', flexShrink: 0, boxShadow: '0 4px 12px color-mix(in srgb, var(--gv-main) 18%, transparent)' }}
          />
        ) : (
          <div
            aria-hidden
            className="flex items-center justify-center font-bold"
            style={{ width: 56, height: 56, borderRadius: 9999, flexShrink: 0, backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT, fontSize: 18 }}
          >
            {hasPartner ? initials(p.partner_name ?? p.partner_email) : '?'}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 style={CARD_TITLE_STYLE}>Your Co-Delegate</h3>
          {hasPartner ? (
            <>
              <p className="font-bold text-[17px] [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: OUTFIT, margin: '2px 0 0' }}>
                {p.partner_name
                  ? <ProfileLink userId={p.partner_user_id} name={p.partner_name}>{p.partner_name}</ProfileLink>
                  : p.partner_email}
              </p>
              {p.partner_email && (
                <div className="flex items-center gap-2 mt-1 min-w-0">
                  <span className="text-[13px] min-w-0 [overflow-wrap:anywhere] select-all" style={{ color: '#574B40', fontFamily: OUTFIT }}>
                    {p.partner_email}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyEmail(p.partner_email)}
                    aria-label={copied === p.partner_email ? 'Email copied' : 'Copy email address'}
                    title={copied === p.partner_email ? 'Copied' : 'Copy email address'}
                    className="flex items-center justify-center focus:outline-none flex-shrink-0"
                    style={{ width: 28, height: 28, borderRadius: 9999, border: 'none', cursor: 'pointer', backgroundColor: 'color-mix(in srgb, var(--gv-main) 7%, transparent)' }}
                  >
                    {copied
                      ? <Check size={13} strokeWidth={2.6} style={{ color: 'var(--gv-main-light)' }} />
                      : <Copy size={13} strokeWidth={2.4} style={{ color: '#574B40' }} />}
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-[14px]" style={{ color: '#574B40', fontFamily: OUTFIT, margin: '4px 0 0' }}>
              Not assigned yet. We will email you when they are.
            </p>
          )}
        </div>
      </div>
        );
      })}
      </div>

      {/* What you share */}
      <div className="mt-6 pt-5 flex flex-col gap-3.5" style={{ borderTop: '1px solid rgba(221,212,192,0.55)' }}>
        <div className="flex items-center gap-3">
          <Armchair size={16} strokeWidth={2.2} style={{ color: 'var(--gv-main)', flexShrink: 0 }} aria-hidden />
          <FlagImg code={row.country_code} size={20} className="rounded-sm" label={row.country_name} />
          <span className="text-[13.5px]" style={{ color: '#2E2820', fontFamily: OUTFIT }}>
            One place: <strong>{row.country_name}</strong> in {committeeLabel}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <FileText size={16} strokeWidth={2.2} style={{ color: 'var(--gv-main)', flexShrink: 0 }} aria-hidden />
          <span className="text-[13.5px]" style={{ color: '#2E2820', fontFamily: OUTFIT }}>
            One position paper:{' '}
            {paperStatus === undefined ? '' : paperStatus ? (PAPER_WORDS[paperStatus] ?? 'Submitted') : 'not submitted yet. Any of you can submit it.'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Radio size={16} strokeWidth={2.2} style={{ color: 'var(--gv-main)', flexShrink: 0 }} aria-hidden />
          <span className="text-[13.5px]" style={{ color: '#2E2820', fontFamily: OUTFIT }}>
            {sessionCode
              ? `One placard in the live session. You can ${everyone} join the same place, each on your own phone.`
              : `One placard in the live session. You can ${everyone} join the same place once it opens.`}
          </span>
        </div>
      </div>
    </SectionCard>
  );
}
