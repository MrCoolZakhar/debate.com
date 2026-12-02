'use client';

// "Pay now": what the signed-in participant owes today, from my_open_balances()
// (open / partial invoices that are payable now: accepted, or payable before
// acceptance; their own or their delegation's as its lead). One row per
// conference and currency, with the amount, the due date when the organiser set
// one (invoices.due_date), and a button to /conferences/<slug>/pay.
//
// Two shapes: `PayNowCard` for one conference (the participant page) and
// `PaymentsDueSection` for every conference (/account/conferences). Both render
// nothing when nothing is owed, and nothing on a failed read (the /pay page
// stays reachable from the application card either way).

import { useEffect, useState } from 'react';
import Link from 'next/link';
import LockedPayButton from './PaymentsLocked';
import { CreditCard, ArrowRight, CalendarClock } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { centsToFee } from '@/lib/invoices';
import { SectionCard, OUTFIT } from './shared';
import { CARD_TITLE_STYLE } from './dashboardKit';

export interface OpenBalance {
  conference_id: string;
  slug: string;
  acronym: string | null;
  full_name: string | null;
  logo_url: string | null;
  start_date: string | null;
  currency: string;
  due_cents: number;
  items: number;
  due_date: string | null;
  payments_ready: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}
function isOverdue(iso: string): boolean {
  const today = new Date();
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return iso.slice(0, 10) < t;
}

export function useOpenBalances(userId: string | null, conferenceId?: string | null) {
  // Rows are kept with the key they were read for, so signing out (no user)
  // reads as null without a synchronous setState in the effect.
  const key = userId ? `${userId}|${conferenceId ?? ''}` : null;
  const [loaded, setLoaded] = useState<{ key: string; rows: OpenBalance[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    (async () => {
      const client = await getFreshAuthedClient();
      if (!client || cancelled) return;
      const { data, error } = await client.rpc('my_open_balances', { p_conference: conferenceId ?? null });
      if (cancelled) return;
      setLoaded({ key, rows: error ? [] : ((data as OpenBalance[] | null) ?? []) });
    })();
    return () => { cancelled = true; };
  }, [key, conferenceId]);
  return key && loaded?.key === key ? loaded.rows : null;
}

function BalanceRow({ b, showConference, payHref }: { b: OpenBalance; showConference: boolean; payHref?: string | null }) {
  const overdue = b.due_date ? isOverdue(b.due_date) : false;
  const name = b.acronym || b.full_name || 'Conference';
  return (
    <div className="flex items-center gap-3.5 flex-wrap">
      <div
        className="flex-shrink-0 flex items-center justify-center"
        style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'color-mix(in srgb, var(--gv-main) 7%, transparent)' }}
      >
        <CreditCard size={18} strokeWidth={2} style={{ color: 'var(--gv-main)' }} aria-hidden />
      </div>
      <div className="flex-1 min-w-0">
        {showConference && (
          <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 600, color: '#6B5F52', margin: 0 }}>{name}</p>
        )}
        <p style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, color: '#1C1410', margin: 0, fontVariantNumeric: 'tabular-nums' }}>
          {centsToFee(b.due_cents, b.currency)}
        </p>
        <p style={{ fontFamily: OUTFIT, fontSize: 12, color: overdue ? '#8B2020' : '#6B5F52', margin: '2px 0 0 0' }}>
          {b.due_date ? (
            <span className="inline-flex items-center gap-1">
              <CalendarClock size={12} aria-hidden />
              {overdue ? `Was due ${fmtDay(b.due_date)}` : `Due by ${fmtDay(b.due_date)}`}
            </span>
          ) : (
            `${b.items} ${b.items === 1 ? 'item' : 'items'} to pay`
          )}
        </p>
      </div>
      {b.payments_ready ? (
        <Link
          href={payHref || `/conferences/${b.slug}/pay`}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 focus:outline-none flex-shrink-0"
          style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, textDecoration: 'none' }}
        >
          Pay now <ArrowRight size={14} aria-hidden />
        </Link>
      ) : (
        // Payments not set up yet: paying waits, with a note and a way to ask (prompt 108).
        <LockedPayButton
          slug={b.slug}
          label={<>Pay now</>}
          className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 focus:outline-none flex-shrink-0"
          style={{ backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, border: 'none' }}
        />
      )}
    </div>
  );
}

/** One conference, on the participant page. `rows`: the caller already read
 *  my_open_balances for this conference (the dashboard's Payment section),
 *  so the card draws those instead of reading again. */
export function PayNowCard({ userId, conferenceId, rows: given }: { userId: string | null; conferenceId: string; rows?: OpenBalance[] | null }) {
  const own = useOpenBalances(given === undefined ? userId : null, conferenceId);
  const rows = given === undefined ? own : given;
  if (!rows || rows.length === 0) return null;
  return (
    <SectionCard>
      <h3 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 19, color: '#1C1410', margin: '0 0 14px 0' }}>
        Due now
      </h3>
      <div className="flex flex-col gap-4">
        {rows.map(b => <BalanceRow key={`${b.conference_id}:${b.currency}`} b={b} showConference={false} />)}
      </div>
    </SectionCard>
  );
}

/** Every conference, on /account/conferences. */
export function PaymentsDueSection({ userId, payHrefFor }: {
  userId: string | null;
  /** Where Pay now goes for a conference, when not /pay (prompt 11: a Pay when
   *  they apply application that is not sent yet pays on apply/finish). */
  payHrefFor?: (conferenceId: string) => string | null;
}) {
  const rows = useOpenBalances(userId, null);
  if (!rows || rows.length === 0) return null;
  return (
    <section className="mb-8" aria-label="Payments due">
      <h2 className="[overflow-wrap:anywhere]" style={{ ...CARD_TITLE_STYLE, marginBottom: 12 }}>Payments Due</h2>
      <SectionCard>
        <div className="flex flex-col gap-4">
          {rows.map(b => <BalanceRow key={`${b.conference_id}:${b.currency}`} b={b} showConference payHref={payHrefFor?.(b.conference_id) ?? null} />)}
        </div>
      </SectionCard>
    </section>
  );
}
