'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from '@/app/conferences/IntentLink';
import { Send, Search, Award } from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import Loader from '@/components/Loader';
import RegistrationConfirmation, { type RegistrationConfirmationState } from '@/components/RegistrationConfirmation';
import { useAuth } from '@/components/AuthProvider';
import { supabase as anonClient } from '@/lib/supabase';
import { getAuthedClient } from '@/lib/supabase-auth';
import { themeCssVars, type ConferenceTheme } from '@/lib/theme';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import SubmissionToast from '@/components/SubmissionToast';
import { readPayOverview } from '../../pay/payApi';

const OUTFIT = "var(--font-brand), sans-serif";
const PAYABLE = new Set(['unpaid', 'rejected', 'refunded']);

/** This application's money from the ledger (my_pay_overview), the way the
 *  role page reads it (prompt 11, 1 Dec 2026). Cents. */
interface AppMoney { owedCents: number; reviewCents: number; paidCents: number; currency: string | null;
  /** Two-part payments (prompt 64): payment 2 booked on the saved card, and its earliest date. */
  scheduledCents: number; scheduledOn: string | null }

/** The conference fields this page reads. `conferences` is readable by anyone
 *  with the link (USING (true)), so the anon client is enough. */
interface ConfRow {
  id: string;
  slug: string;
  full_name: string;
  acronym: string;
  start_date: string | null;
  end_date: string | null;
  city: string | null;
  country: string | null;
  banner_url: string | null;
  logo_url: string | null;
  fee_amount: number | null;
  fee_currency: string | null;
  theme: ConferenceTheme | null;
}

const CONF_SELECT =
  'id, slug, full_name, acronym, start_date, end_date, city, country, banner_url, logo_url, fee_amount, fee_currency, theme';

interface AppRow {
  id: string;
  role: string;
  payment_status: string;
  amount_paid: number | null;
  society_id: string | null;
  status: string | null;
}

function ConfirmationInner({ conference }: { conference: ConfRow }) {
  const { slug } = useParams() as { slug: string };
  const searchParams = useSearchParams();
  const { user, session, loading: authLoading } = useAuth();
  const router = useRouter();

  const rawRole = searchParams.get('role');
  const role = rawRole ?? 'delegate';
  const portalHref = rawRole ? `/conferences/${slug}/role/${rawRole}` : `/conferences/${slug}`;
  const timing = searchParams.get('timing');
  const resubmitted = searchParams.get('resubmitted') === '1';

  // The application the applicant just filed, plus its delegation. Read, never
  // written: the pass shows what the row says and nothing else. A signed-out
  // or slow read simply leaves the money row off the pass.
  const [app, setApp] = useState<AppRow | null>(null);
  const [delegation, setDelegation] = useState<string | null>(null);
  // The signed-in caller's application has been read (a payment_pending one
  // redirects to apply/finish first, so the pass never flashes before paying).
  const [checked, setChecked] = useState(false);
  // The person's own money, never the role price (prompt 59): the application's own items when it has
  // an invoice (so a proof waiting for review never reads as "Payment due"), else what they will owe
  // (role_fee_net_minor: special fees, vouchers and aid included). A failed read leaves both null.
  const [ledger, setLedger] = useState<AppMoney | null>(null);
  const [hasInvoice, setHasInvoice] = useState(false);
  const [dueCents, setDueCents] = useState<number | null>(null);

  useEffect(() => {
    if (authLoading || !user || !session) return;
    let cancelled = false;
    (async () => {
      const authed = getAuthedClient(session.access_token);
      // applications has no created_at column: ordering by it was a 400 on
      // every load (and the pass never showed its money row). submitted_at is
      // the filing time; an imported row with none sorts last.
      const { data, error } = await authed
        .from('applications')
        .select('id, role, payment_status, amount_paid, society_id, status')
        .eq('conference_id', conference.id)
        .eq('user_id', user.id)
        .eq('role', role)
        .order('submitted_at', { ascending: false, nullsFirst: false })
        .limit(5);
      if (cancelled) return;
      // A failed read simply leaves the money row off the pass (see above).
      if (error) { setChecked(true); return; }
      const rows = (data ?? []) as AppRow[];
      const row = rows[0] ?? null;
      // Pay when they apply: nobody sees "Application Sent" before paying.
      // (A payment_pending row has no submitted_at yet, so it can sort after an older one.)
      const pending = rows.find(r => r.status === 'payment_pending');
      if (pending) {
        router.replace(`/conferences/${slug}/apply/finish?role=${encodeURIComponent(role)}&app=${pending.id}`);
        return;
      }
      if (row) {
        try {
          const [inv, o] = await Promise.all([
            authed.from('invoices').select('id').eq('application_id', row.id),
            readPayOverview(conference.id),
          ]);
          if (cancelled) return;
          if (!inv.error) {
            const ids = new Set(((inv.data ?? []) as { id: string }[]).map(r => r.id));
            if (ids.size === 0) {
              // No ticket yet (roles that make it on acceptance): what they will owe.
              const { data: net, error: netError } = await authed.rpc('role_fee_net_minor', { p_application_id: row.id });
              if (cancelled) return;
              if (!netError && net != null && Number.isFinite(Number(net))) setDueCents(Math.max(0, Number(net)));
            } else {
              setHasInvoice(true);
              const mine = o.items.filter(i => ids.has(i.invoice_id) && i.state !== 'refund_closed');
              const sum = (list: typeof mine, pick: (i: (typeof mine)[number]) => number) => list.reduce((t, i) => t + pick(i), 0);
              setLedger({
                owedCents: sum(mine.filter(i => PAYABLE.has(i.state) && i.due_cents > 0), i => i.due_cents),
                scheduledCents: sum(mine.filter(i => i.state === 'scheduled'), i => i.scheduled?.cents ?? i.due_cents),
                scheduledOn: mine.map(i => (i.state === 'scheduled' ? i.scheduled?.on : null)).filter((d): d is string => !!d).sort()[0] ?? null,
                reviewCents: sum(mine.filter(i => i.state === 'in_review'), i => i.amount_cents - i.paid_cents),
                paidCents: sum(mine, i => i.paid_cents),
                currency: mine[0]?.currency ?? o.conference.currency ?? null,
              });
            }
          }
        } catch { /* no money row on the pass rather than a wrong one */ }
        if (cancelled) return;
      }
      setApp(row);
      setChecked(true);
      if (row?.society_id) {
        const { data: soc } = await authed
          .from('societies')
          .select('name')
          .eq('id', row.society_id)
          .maybeSingle();
        if (!cancelled) setDelegation((soc as { name?: string } | null)?.name ?? null);
      }
    })();
    return () => { cancelled = true; };
  }, [authLoading, user, session, conference.id, role, router, slug, timing]);

  // The one-time, per-role, after-submitting message an organizer may have
  // written — shown as a toast, never blocking the pass above. Readable by
  // link (USING (true)), same anon client as the conferences read; degrades
  // silently to no toast on any error, a missing row, or a blank message,
  // which is every conference today.
  const [submission, setSubmission] = useState<{ message: string; linkLabel: string | null; linkUrl: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await anonClient
          .from('application_role_configs')
          .select('submission_message, submission_link_label, submission_link_url')
          .eq('conference_id', conference.id)
          .eq('role', role)
          .maybeSingle();
        if (cancelled) return;
        if (error || !data) return;
        const row = data as { submission_message: string | null; submission_link_label: string | null; submission_link_url: string | null };
        if (!row.submission_message || !row.submission_message.trim()) return;
        setSubmission({
          message: row.submission_message,
          linkLabel: row.submission_link_label,
          linkUrl: row.submission_link_url,
        });
      } catch {
        if (!cancelled) setSubmission(null);
      }
    })();
    return () => { cancelled = true; };
  }, [conference.id, role]);

  const paidAmount = Number(app?.amount_paid ?? 0);
  const paid = app?.payment_status === 'paid';
  // With an invoice: owed, then a proof being checked, then paid. Without one, what they will owe
  // (role_fee_net_minor); a failed read leaves the money row off the pass.
  const withLedger = hasInvoice;
  const passState: RegistrationConfirmationState = withLedger
    ? (ledger && ledger.owedCents > 0 ? 'due' : ledger && ledger.reviewCents > 0 ? 'in_review' : ledger ? 'paid' : 'due')
    : (paid ? 'paid' : 'due');
  const passAmount = withLedger
    ? (!ledger ? null : passState === 'due' ? ledger.owedCents / 100 : passState === 'in_review' ? ledger.reviewCents / 100 : (ledger.paidCents > 0 ? ledger.paidCents / 100 : null))
    : dueCents == null ? null : (paid ? paidAmount : dueCents / 100);
  // Payment only becomes available after acceptance for some roles, so the
  // pass must not offer a Pay button the conference cannot honour yet.
  const payable = timing !== 'after_acceptance';

  const accepted = app?.status === 'accepted' || app?.status === 'assigned' || app?.status === 'checked-in';
  const timeline = [
    timing === 'with_application'
      ? { icon: Send, label: 'Paid and sent', sub: 'Your payment and application are in', state: 'done' as const }
      : { icon: Send, label: resubmitted ? 'Resubmitted' : 'Submitted', sub: resubmitted ? 'Your updated application is in' : 'Your application is in', state: 'done' as const },
    { icon: Search, label: 'Under review', sub: 'The team reads it over', state: 'active' as const },
    { icon: Award, label: 'Decision', sub: 'You hear back by email', state: 'todo' as const },
  ];

  if (authLoading || (user && session && !checked)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ ...themeCssVars(conference.theme ?? {}), backgroundColor: 'var(--gv-bg)' } as React.CSSProperties}>
        <Loader size={64} label="Loading confirmation" />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ ...themeCssVars(conference.theme ?? {}), backgroundColor: 'var(--gv-bg)' } as React.CSSProperties}
    >
      <div
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
          backgroundSize: '300px 300px',
          mixBlendMode: 'multiply',
          opacity: 0.18,
        }}
      />
      <SiteNav />
      <style>{`@keyframes gvRise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }`}</style>

      {submission && (
        <SubmissionToast
          conferenceName={conferenceAcronymLabel(conference) || conference.full_name}
          message={submission.message}
          linkLabel={submission.linkLabel}
          linkUrl={submission.linkUrl}
        />
      )}

      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-16">
        <RegistrationConfirmation
          conference={conference}
          state={passState}
          // Only an accepted application reads as a place (26 Nov 2026); before it, "Application Sent".
          accepted={accepted}
          role={role}
          delegation={delegation}
          // Allocations do not exist at registration, and there is no
          // allocation-date column to promise one from.
          committee={null}
          amount={passAmount}
          nextPayment={withLedger && ledger && ledger.owedCents === 0 && ledger.scheduledCents > 0 && ledger.scheduledOn
            ? { amount: ledger.scheduledCents / 100, on: ledger.scheduledOn }
            : null}
          currency={(withLedger ? ledger?.currency : null) || conference.fee_currency || 'USD'}
          continueHref={portalHref}
          payHref={payable ? `/conferences/${slug}/pay` : null}
          conferenceId={conference.id}
          paymentTiming={timing}
        >
          {/* What happens next: the application still has to be read. */}
          <div className="w-full mx-auto mt-12" style={{ maxWidth: 440 }}>
            {!accepted && (
              <div
                className="rounded-2xl px-5 py-6"
                style={{
                  backgroundColor: 'var(--gv-surface)',
                  border: '1.5px solid var(--gv-border)',
                  boxShadow: '0 2px 6px color-mix(in srgb, var(--gv-main) 5%, transparent), 0 16px 40px color-mix(in srgb, var(--gv-main) 8%, transparent)',
                }}
              >
                <p
                  className="mb-5"
                  style={{ fontFamily: OUTFIT, fontSize: '10px', fontWeight: 800, letterSpacing: '0.16em', color: 'var(--gv-accent)', textTransform: 'uppercase' }}
                >
                  What happens next
                </p>
                <div className="flex items-start justify-between">
                  {timeline.map((t, i) => {
                    const Icon = t.icon;
                    const done = t.state === 'done';
                    const active = t.state === 'active';
                    const discBg = done
                      ? 'linear-gradient(150deg, #16301F, var(--gv-main-mid))'
                      : active
                      ? 'radial-gradient(circle at 50% 36%, color-mix(in srgb, var(--gv-accent) 28%, transparent) 0%, color-mix(in srgb, var(--gv-surface) 0%, transparent) 74%)'
                      : 'var(--gv-bg)';
                    const discBorder = done
                      ? '1.5px solid color-mix(in srgb, var(--gv-accent) 40%, transparent)'
                      : active
                      ? '1.5px solid color-mix(in srgb, var(--gv-accent) 50%, transparent)'
                      : '1.5px solid var(--gv-border)';
                    const iconColor = done ? 'var(--gv-on-main)' : active ? 'var(--gv-accent)' : 'var(--gv-muted)';
                    return (
                      <div key={t.label} className="flex items-start flex-1" style={{ animation: 'gvRise 480ms cubic-bezier(0.2,0,0,1) both', animationDelay: `${900 + i * 60}ms` }}>
                        <div className="flex flex-col items-center flex-1 min-w-0">
                          <span
                            className="flex items-center justify-center rounded-full flex-shrink-0"
                            style={{
                              width: '44px',
                              height: '44px',
                              background: discBg,
                              border: discBorder,
                              boxShadow: active ? '0 0 0 4px color-mix(in srgb, var(--gv-accent) 18%, transparent)' : 'none',
                            }}
                          >
                            <Icon size={19} strokeWidth={2.2} style={{ color: iconColor }} />
                          </span>
                          <p
                            className="mt-2.5 text-center"
                            style={{ fontFamily: OUTFIT, fontSize: '12.5px', fontWeight: 700, color: active || done ? 'var(--gv-on-surface)' : 'var(--gv-muted)' }}
                          >
                            {t.label}
                          </p>
                          <p
                            className="mt-0.5 px-1 text-center"
                            style={{ fontFamily: OUTFIT, fontSize: '10.5px', color: 'var(--gv-muted)', lineHeight: 1.35 }}
                          >
                            {t.sub}
                          </p>
                        </div>
                        {i < timeline.length - 1 && (
                          <div
                            className="flex-shrink-0"
                            style={{
                              width: '20px',
                              height: '2px',
                              marginTop: '21px',
                              borderRadius: '2px',
                              backgroundColor: done ? 'var(--gv-main-mid)' : 'var(--gv-border)',
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-center">
              <Link
                href="/explore"
                className="mt-6 text-xs font-bold focus:outline-none transition-colors"
                style={{ color: 'var(--gv-main)', textDecoration: 'underline', textUnderlineOffset: 3, fontFamily: OUTFIT }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-on-bg)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = 'var(--gv-main)'; }}
              >
                Explore more conferences
              </Link>
            </div>
          </div>
        </RegistrationConfirmation>
      </div>
    </div>
  );
}

export default function ConfirmationPage() {
  const { slug } = useParams() as { slug: string };
  // Published theme only: this page is only ever reached by really
  // submitting an application, which preview mode cannot do, so there is no
  // draft-vs-published distinction to make here.
  const [conference, setConference] = useState<ConfRow | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await anonClient
          .from('conferences')
          .select(CONF_SELECT)
          .eq('slug', slug)
          .maybeSingle();
        if (cancelled) return;
        // Any error, or no row for this slug, degrades to a plain confirmation
        // rather than ever hanging on this fetch.
        if (error || !data) {
          setMissing(true);
          return;
        }
        setConference(data as unknown as ConfRow);
      } catch {
        if (!cancelled) setMissing(true);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  // Conference not resolved yet: the same loading UI the page always showed,
  // in Gavelling's own colours (nothing to override yet), so there is no
  // flash of the wrong palette once the real theme arrives.
  if (!conference) {
    if (missing) {
      return (
        <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--gv-bg)' }}>
          <SiteNav />
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <h1 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 28, color: 'var(--gv-on-bg)' }}>
              Your Application Is In
            </h1>
            <p className="mt-2 text-sm" style={{ fontFamily: OUTFIT, color: 'var(--gv-muted)' }}>
              We could not load this conference right now. Your submission was saved.
            </p>
            <Link
              href="/account/conferences"
              className="mt-6 focus:outline-none"
              style={{
                fontFamily: OUTFIT, fontWeight: 700, fontSize: 13,
                backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)',
                padding: '12px 24px', borderRadius: 12, textDecoration: 'none',
              }}
            >
              My conferences
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--gv-bg)' }}>
        <Loader size={64} label="Loading confirmation" />
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen flex items-center justify-center"
          style={{ ...themeCssVars(conference.theme ?? {}), backgroundColor: 'var(--gv-bg)' } as React.CSSProperties}
        >
          <Loader size={64} label="Loading confirmation" />
        </div>
      }
    >
      <ConfirmationInner conference={conference} />
    </Suspense>
  );
}
