'use client';

// Financial aid review, organizer side. Aid is a SEPARATE application
// (financial_aid_requests table) from the conference application itself —
// reviewing/granting here never touches the applicant's application row
// except for the one explicit side effect: a full grant also waives payment.

import { useCallback, useEffect, useState } from 'react';
import { Archive, Check, CheckCircle2, Clock, HeartHandshake, TriangleAlert, Users, X, XCircle } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { queueEventEmail, notifyIfNeeded, turnOnDefaultEmail } from '@/lib/emailEvents';
import { useDraftNotices, DraftNoticeList } from '@/components/DraftNotice';
import { useConfirmModal } from '@/components/ConfirmModal';
import { ModalOverlay } from '@/components/CommitteeEditorModal';
import { formatFee } from '@/lib/utils';
import { NEU, OUTFIT } from '@/components/neu';
import Avatar from '@/components/Avatar';
import ProfileLink from '@/components/ProfileLink';
import { type CustomAnswers, normalizeBlocks, questionsOf, displayAnswer } from '@/lib/customQuestions';
import { APPLICATION_UPLOADS_BUCKET } from '@/lib/applicationUploads';
import { friendlyError } from '@/lib/friendlyError';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { notifyErr, clearErr } from '@/lib/appNotify';
import { moneyMapFrom, type MoneyRow } from '@/lib/applicationMoney';

interface AidRequestRow {
  id: string;
  application_id: string;
  user_id: string;
  statement: string | null;
  requested_amount: number | null;
  custom_answers: CustomAnswers | null;
  status: 'pending' | 'approved' | 'denied';
  granted_amount: number | null;
  reviewed_at: string | null;
  created_at: string;
  /** Set for delegation-pool requests (submitted by an advisor for their whole
   *  delegation); null for individual requests, unchanged behaviour. */
  society_id: string | null;
  societies: { name: string } | null;
  applications: {
    id: string;
    role: string;
    status?: string;
    payment_status: string;
    // `id` is profiles.id, needed for the public MUN CV link; `avatar_url` is
    // public.profiles.avatar_url, the single column profile pictures live in.
    profiles: { id: string; display_name: string; email: string; avatar_url: string | null } | null;
  } | null;
}

/** One row of aid_review_fees (prompt 59), minor units: the person's own fee today before aid, and
 *  their delegation's Delegate Ticket price. */
interface AidFee { own: number; ticket: number; currency: string }

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function roleLabel(role: string) {
  const map: Record<string, string> = {
    delegate: 'Delegate', chair: 'Chair', 'head-delegate': 'Head Delegate',
    'faculty-advisor': 'Faculty Advisor', observer: 'Observer',
  };
  return map[role] ?? role;
}

const STATUS_STYLES: Record<AidRequestRow['status'], { color: string; label: string; Icon: typeof Clock }> = {
  pending: { color: '#9A6B2F', label: 'Pending', Icon: Clock },
  approved: { color: '#2A5A3C', label: 'Approved', Icon: CheckCircle2 },
  denied: { color: '#8B2020', label: 'Denied', Icon: XCircle },
};

function StatusChip({ status }: { status: AidRequestRow['status'] }) {
  const s = STATUS_STYLES[status];
  const Icon = s.Icon;
  return (
    <span
      className="inline-flex items-center gap-1 font-semibold flex-shrink-0"
      style={{ fontSize: 12, fontFamily: OUTFIT, color: s.color }}
    >
      <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
      {s.label}
    </span>
  );
}

/** Marks a pool request an advisor filed for their whole delegation, distinct
 *  from an individual applicant's own aid request. */
function DelegationChip() {
  return (
    <span
      className="inline-flex items-center gap-1 font-semibold"
      style={{ fontSize: 12, fontFamily: OUTFIT, color: NEU.forest }}
    >
      <Users size={14} strokeWidth={2.2} aria-hidden="true" />
      Delegation
    </span>
  );
}

export default function AidRequestsSection({ conferenceId, conferenceSlug, aidBlocks, currency }: { conferenceId: string; conferenceSlug: string; aidBlocks: unknown[]; /** The conference's ONE currency (prompt 126). */ currency?: string }) {
  const { session } = useAuth();
  const { draftNotices, pushDraftNotice, dismissDraftNotice } = useDraftNotices();
  const { confirm, modal: confirmModal } = useConfirmModal();
  // Normalizes the raw jsonb block list (backward compatible with legacy
  // flat CustomQuestion arrays) and keeps only question blocks — Title and
  // Section blocks never render as blank questions here. Includes archived
  // questions so a deleted question's answer stays labeled and readable.
  const normalizedAidQuestions = questionsOf(normalizeBlocks(aidBlocks), { includeArchived: true });

  const [requests, setRequests] = useState<AidRequestRow[]>([]);
  // The real fee per application (aid_review_fees); null when that read failed.
  const [aidFees, setAidFees] = useState<Map<string, AidFee> | null>(() => new Map());
  // What each person still owes now, from their invoices (money_for_applications); null when that read failed.
  const [owedMoney, setOwedMoney] = useState<Map<string, MoneyRow> | null>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | AidRequestRow['status']>('pending');
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [grantAmount, setGrantAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const loadRequests = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    const supabase = getAuthedClient(session.access_token);
    const reqRes = await fetchAllRows((from, to) => supabase
      .from('financial_aid_requests')
      .select(`
        id, application_id, user_id, statement, requested_amount, custom_answers, status, granted_amount, reviewed_at, created_at,
        society_id, societies (name),
        applications (id, role, status, payment_status, profiles (id, display_name, email, avatar_url))
      `)
      .eq('conference_id', conferenceId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to));
    // A failed read is not an empty list: keep what is on screen and say so.
    if (reqRes.error) {
      notifyErr(friendlyError(reqRes.error, 'Aid requests could not load. Try again.'), 'aid');
      setLoadFailed(true);
      setLoading(false);
      return;
    }
    setLoadFailed(false);
    // Pay when they apply (prompt 8): a payment_pending application is not sent yet.
    const rows = ((reqRes.data ?? []) as unknown as AidRequestRow[]).filter(r => r.applications?.status !== 'payment_pending');
    // One read of every request's real fee (aid_review_fees); a failure shows no fee and never waives.
    let fees: Map<string, AidFee> | null = new Map();
    const appIds = [...new Set(rows.map(r => r.application_id).filter(Boolean))];
    if (appIds.length > 0) {
      try {
        const { data, error } = await supabase.rpc('aid_review_fees', { p_application_ids: appIds });
        if (error || !Array.isArray(data)) fees = null;
        else {
          for (const raw of data as { application_id: string; own_fee_cents: number | null; delegate_ticket_cents: number | null; currency: string | null }[]) {
            fees.set(raw.application_id, { own: Number(raw.own_fee_cents ?? 0), ticket: Number(raw.delegate_ticket_cents ?? 0), currency: raw.currency ?? '' });
          }
        }
      } catch { fees = null; }
    }
    // What each person owes now (the /pay total); a failure hides the Owes figure, never guesses it.
    let owed: Map<string, MoneyRow> | null = new Map();
    if (appIds.length > 0) {
      try {
        const { data, error } = await supabase.rpc('money_for_applications', { p_application_ids: appIds });
        owed = error || !Array.isArray(data) ? null : moneyMapFrom(data);
      } catch { owed = null; }
    }
    setRequests(rows);
    setAidFees(fees);
    setOwedMoney(owed);
    setLoading(false);
  }, [conferenceId, session]);

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => loadRequests()); }, [loadRequests]);

  /** The request's real fee in major units (own fee for a person, the Delegate Ticket for a delegation),
   *  null when it could not be read. */
  function feeFor(r: AidRequestRow): { amount: number | null; currency: string } {
    const f = aidFees?.get(r.application_id) ?? null;
    const cents = f ? (r.society_id ? f.ticket : f.own) : null;
    return { amount: cents != null && Number.isFinite(cents) ? cents / 100 : null, currency: currency || f?.currency || '' };
  }

  /** What the person still owes now in major units, null when unknown (read failed or no row). */
  function owedFor(r: AidRequestRow): number | null {
    const m = owedMoney?.get(r.application_id) ?? null;
    return m ? m.owedCents / 100 : null;
  }

  const filtered = requests.filter(r => statusFilter === 'all' || r.status === statusFilter);
  const reviewing = requests.find(r => r.id === reviewId) ?? null;

  function openReview(r: AidRequestRow) {
    setActionError('');
    clearErr('aid');
    setGrantAmount(r.requested_amount != null ? String(r.requested_amount) : '');
    setReviewId(r.id);
  }

  async function handleApprove(r: AidRequestRow) {
    if (!session || busyId || !r.applications) return;
    const granted = parseFloat(grantAmount);
    if (Number.isNaN(granted) || granted < 0) {
      setActionError('Enter a valid amount to grant.');
      return;
    }
    setBusyId(r.id);
    setActionError('');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setBusyId(null);
      setActionError('Your session has expired, please refresh and sign in again.');
      return;
    }
    const { data, error } = await supabase
      .from('financial_aid_requests')
      .update({ status: 'approved', granted_amount: granted, reviewed_at: new Date().toISOString() })
      .eq('id', r.id)
      .select('id');
    if (error || !data || data.length !== 1) {
      setBusyId(null);
      setActionError(friendlyError(error, 'Could not save the decision. Please try again.'));
      return;
    }

    // Full aid is applied by the server (apply_aid_pool); it also sends Fee Waived a day after Aid Approved.
    try {
      const result = await queueEventEmail(supabase, conferenceId, 'aid_approved', [r.application_id]);
      notifyIfNeeded(result, pushDraftNotice);
    } catch {
      notifyErr('Aid approved, but the notification email could not be queued.', 'aid');
    }
    setBusyId(null);
    setReviewId(null);
    await loadRequests();
  }

  /** A file answer on an aid request: a 10-minute signed link made inside the click. */
  async function openAidFile(path: string) {
    if (!path) return;
    // The tab opens inside the click, before any await, so it is never blocked.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    const client = await getFreshAuthedClient();
    const { data, error } = client
      ? await client.storage.from(APPLICATION_UPLOADS_BUCKET).createSignedUrl(path, 600)
      : { data: null, error: true };
    if (error || !data?.signedUrl) { tab?.close(); notifyErr("This file can't be opened right now.", 'aid'); return; }
    if (tab) tab.location.href = data.signedUrl; else window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function openDenyConfirm(r: AidRequestRow) {
    if (!session || busyId) return;
    const { confirmed } = await confirm({
      title: 'Deny This Aid Request?',
      body: 'The applicant will be notified. The standard fee still applies, and their conference application is not affected.',
      confirmLabel: 'Deny aid',
      danger: true,
    });
    if (!confirmed) return;
    handleDeny(r);
  }

  async function handleDeny(r: AidRequestRow) {
    if (!session || busyId) return;
    setBusyId(r.id);
    setActionError('');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setBusyId(null);
      setActionError('Your session has expired, please refresh and sign in again.');
      return;
    }
    const { data, error } = await supabase
      .from('financial_aid_requests')
      .update({ status: 'denied', reviewed_at: new Date().toISOString() })
      .eq('id', r.id)
      .select('id');
    if (error || !data || data.length !== 1) {
      setBusyId(null);
      setActionError(friendlyError(error, 'Could not save the decision. Please try again.'));
      return;
    }
    try {
      const result = await queueEventEmail(supabase, conferenceId, 'aid_denied', [r.application_id]);
      notifyIfNeeded(result, pushDraftNotice);
    } catch {
      notifyErr('Aid denied, but the notification email could not be queued.', 'aid');
    }
    setBusyId(null);
    setReviewId(null);
    await loadRequests();
  }

  const FILTER_TABS: { value: 'all' | AidRequestRow['status']; label: string }[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Approved' },
    { value: 'denied', label: 'Denied' },
    { value: 'all', label: 'All' },
  ];

  return (
    <div>
      <DraftNoticeList
        notices={draftNotices}
        conferenceSlug={conferenceSlug}
        onDismiss={dismissDraftNotice}
        onTurnOn={async (eventKey) => {
          if (!session) return;
          const supabase = getAuthedClient(session.access_token);
          await turnOnDefaultEmail(supabase, conferenceId, eventKey);
        }}
      />

      <div className="flex items-center gap-2 mb-5 flex-wrap">
        {FILTER_TABS.map(tab => {
          const active = statusFilter === tab.value;
          const count = tab.value === 'all' ? requests.length : requests.filter(r => r.status === tab.value).length;
          return (
            <button
              key={tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className="inline-flex items-center gap-1.5 focus:outline-none"
              style={{
                padding: '7px 14px', borderRadius: 999,
                fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, letterSpacing: '0.03em',
                color: active ? NEU.gold : NEU.ink,
                backgroundColor: active ? NEU.forest : NEU.surface,
                boxShadow: active ? 'none' : NEU.outSm,
                border: 'none', cursor: 'pointer',
              }}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {loading && requests.length === 0 ? (
        <div className="flex flex-col gap-2.5" aria-busy="true">
          {[0, 1, 2].map(i => <div key={i} className="animate-pulse" style={{ height: 72, borderRadius: 16, backgroundColor: 'rgba(27,56,40,0.08)' }} />)}
        </div>
      ) : loadFailed && requests.length === 0 ? (
        <div className="flex flex-col items-center text-center py-16">
          <p className="text-sm font-semibold" style={{ color: NEU.ink, fontFamily: OUTFIT }}>Aid requests could not load</p>
          <button type="button" onClick={() => { void loadRequests(); }} className="mt-2 text-sm font-bold underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main)]" style={{ color: NEU.forest, fontFamily: OUTFIT, background: 'none', border: 'none', cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center text-center py-16">
          <HeartHandshake size={28} style={{ color: NEU.muted, marginBottom: 10 }} />
          <p className="text-sm font-semibold" style={{ color: NEU.ink, fontFamily: OUTFIT }}>No {statusFilter === 'all' ? '' : statusFilter} aid requests</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map(r => {
            const isDelegation = !!r.society_id;
            const name = isDelegation
              ? (r.societies?.name ?? 'Unknown delegation')
              : (r.applications?.profiles?.display_name ?? 'Unknown applicant');
            const { currency } = feeFor(r);
            const owes = owedFor(r);
            // The person behind the request: the applicant on an individual
            // request, the advisor who filed the pool on a delegation one.
            // Profile picture comes from public.profiles.avatar_url, joined in
            // through applications → profiles in loadRequests().
            const person = r.applications?.profiles ?? null;
            return (
              /* A div with role="button", not a <button>: the row now contains a
                 ProfileLink (an <a>), and an anchor inside a button is invalid
                 HTML that browsers silently unnest. The link passes `nested` so
                 clicking the name opens the CV without also opening the review
                 modal. */
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => openReview(r)}
                onKeyDown={(e) => {
                  // Only the row itself. Without this, Enter on the focused CV
                  // link would navigate AND open the review modal — `nested`
                  // stops the click, but the keydown still bubbles.
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReview(r); }
                }}
                /* focus-visible ring: the row is keyboard-operable, and
                   `focus:outline-none` alone would leave a keyboard user with
                   no idea which row Enter is about to open. */
                className="w-full text-left rounded-2xl px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] transition-shadow"
                style={{ backgroundColor: NEU.surface, boxShadow: NEU.outSm, border: 'none', cursor: 'pointer' }}
              >
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {isDelegation ? (
                      <>
                        <p className="font-semibold text-sm [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>{name}</p>
                        <DelegationChip />
                        {/* The advisor is a person, so they get the picture here —
                            the row's headline is the delegation, not a face.
                            inkSoft, not muted: muted is a 3.15:1 wash and must not
                            carry a readable name (see NEU in components/neu). */}
                        <ProfileLink
                          nested
                          userId={person?.id}
                          name={person?.display_name}
                          className="flex items-center gap-2.5 min-w-0"
                        >
                          <Avatar url={person?.avatar_url ?? null} name={person?.display_name ?? '?'} size={20} />
                          <span className="text-xs [overflow-wrap:anywhere]" style={{ color: NEU.inkSoft, fontFamily: OUTFIT }}>
                            {person?.display_name ?? 'Unknown advisor'}
                          </span>
                        </ProfileLink>
                      </>
                    ) : (
                      <>
                        <ProfileLink
                          nested
                          userId={person?.id}
                          name={person?.display_name}
                          className="flex items-center gap-2.5 min-w-0"
                        >
                          <Avatar url={person?.avatar_url ?? null} name={name} size={26} />
                          <p className="font-semibold text-sm [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT }}>{name}</p>
                        </ProfileLink>
                        <span className="text-xs" style={{ color: NEU.muted, fontFamily: OUTFIT }}>{roleLabel(r.applications?.role ?? '')}</span>
                      </>
                    )}
                    <StatusChip status={r.status} />
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-xs" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
                      {[
                        isDelegation ? 'Delegation pool' : owes != null ? `Owes ${formatFee(owes, currency)}` : null,
                        r.requested_amount != null ? `Requested ${formatFee(r.requested_amount, currency)}` : null,
                        r.status === 'approved' && r.granted_amount != null ? `Granted ${formatFee(r.granted_amount, currency)}` : null,
                      ].filter(Boolean).join(' · ')}
                    </span>
                    <span className="text-[11px]" style={{ color: NEU.muted, fontFamily: OUTFIT }}>{formatDate(r.created_at)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reviewing && (
        <ModalOverlay onClose={() => { if (!busyId) setReviewId(null); }}>
          <div
            className="rounded-[28px] p-6 flex flex-col gap-4"
            style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0', width: 480, maxWidth: 'calc(100vw - 32px)', maxHeight: '85dvh', overflowY: 'auto' }}
          >
            <div className="flex items-center justify-between gap-3">
              {/* Wrapper div, not the ProfileLink itself, carries the flex row:
                  an unclaimed account renders the children bare, and without it
                  the avatar and the name would become separate justify-between
                  items and drift apart. Picture is public.profiles.avatar_url. */}
              <div className="flex items-center gap-2.5 min-w-0">
                <ProfileLink
                  userId={reviewing.applications?.profiles?.id}
                  name={reviewing.applications?.profiles?.display_name}
                  className="flex items-center gap-2.5 min-w-0"
                >
                  <Avatar
                    url={reviewing.applications?.profiles?.avatar_url ?? null}
                    name={reviewing.applications?.profiles?.display_name ?? '?'}
                    size={32}
                  />
                  <p className="font-black text-lg [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                    {reviewing.applications?.profiles?.display_name ?? 'Unknown applicant'}
                  </p>
                </ProfileLink>
              </div>
              <StatusChip status={reviewing.status} />
            </div>
            <p className="text-xs -mt-3" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>
              {reviewing.society_id ? (
                <>Delegation · {reviewing.societies?.name ?? 'Unknown delegation'}</>
              ) : (
                <>{roleLabel(reviewing.applications?.role ?? '')}{owedFor(reviewing) != null ? ` · Owes ${formatFee(owedFor(reviewing) ?? 0, feeFor(reviewing).currency)}` : ''}</>
              )}
              {reviewing.requested_amount != null && ` · Requested ${formatFee(reviewing.requested_amount, feeFor(reviewing).currency)}`}
            </p>

            <div>
              <p className="text-xs font-semibold mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT }}>Statement</p>
              <p
                className="text-sm whitespace-pre-wrap"
                style={{ color: reviewing.statement ? '#1C1410' : '#9A8A78', fontFamily: OUTFIT, fontStyle: reviewing.statement ? 'normal' : 'italic' }}
              >
                {reviewing.statement || 'No statement provided.'}
              </p>
            </div>

            {normalizedAidQuestions.length > 0 && (
              <div className="flex flex-col gap-3 pt-3" style={{ borderTop: '1px solid #F0EDE6' }}>
                {normalizedAidQuestions.map(q => {
                  const ans = displayAnswer(q, reviewing.custom_answers?.[q.id]);
                  return (
                    <div key={q.id}>
                      <p className="flex items-center gap-1.5 text-xs font-semibold mb-1" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                        {q.label}
                        {q.archived && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold"
                            style={{ color: NEU.inkSoft }}
                          >
                            <Archive size={13} strokeWidth={2.2} aria-hidden="true" />
                            Archived
                          </span>
                        )}
                      </p>
                      {q.type === 'file_upload' && ans ? (
                        // A file answer: signed inside the click (organisers read the conference's folder).
                        <button
                          type="button"
                          onClick={() => { void openAidFile(String(reviewing.custom_answers?.[q.id] ?? '')); }}
                          className="text-sm text-left focus:outline-none [overflow-wrap:anywhere]"
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#1C1410', fontFamily: OUTFIT, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}
                        >
                          {ans}
                        </button>
                      ) : (
                      <p className="text-sm" style={{ color: ans ? '#1C1410' : '#9A8A78', fontFamily: OUTFIT, fontStyle: ans ? 'normal' : 'italic' }}>
                        {ans || 'No answer provided.'}
                      </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {reviewing.status === 'pending' ? (
              <div className="pt-3 flex flex-col gap-3" style={{ borderTop: '1px solid #F0EDE6' }}>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: '#1C1410', fontFamily: OUTFIT }}>
                    {reviewing.society_id ? 'Amount to grant to the delegation' : 'Amount to grant'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={grantAmount}
                    onChange={(e) => setGrantAmount(e.target.value)}
                    className="w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
                    style={{ border: '1px solid #DDD4C0', backgroundColor: '#FFFFFF', color: '#1C1410', fontFamily: OUTFIT }}
                  />
                  <p className="text-[11px] mt-1.5" style={{ color: '#9A8A78', fontFamily: OUTFIT }}>
                    {reviewing.society_id
                      ? "This amount is a pool applied across the delegation's spots at checkout."
                      : 'Aid comes off everything they owe. Granting what they owe in full clears their balance.'}
                  </p>
                </div>

                {actionError && (
                  <div className="flex items-start gap-2 rounded-xl px-3.5 py-2.5" style={{ backgroundColor: 'rgba(139,32,32,0.08)', border: '1px solid rgba(139,32,32,0.22)' }}>
                    <TriangleAlert size={14} style={{ color: '#8B2020', marginTop: 1, flexShrink: 0 }} />
                    <p className="text-[12.5px]" style={{ color: '#8B2020', fontFamily: OUTFIT, lineHeight: 1.5 }}>{actionError}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={() => handleApprove(reviewing)}
                    disabled={busyId === reviewing.id}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
                    style={{ backgroundColor: 'rgba(61,122,82,0.12)', color: '#3D7A52', border: '1px solid rgba(61,122,82,0.3)', fontFamily: OUTFIT, opacity: busyId === reviewing.id ? 0.6 : 1 }}
                  >
                    <Check size={14} />
                    {busyId === reviewing.id ? 'Saving…' : 'Approve aid'}
                  </button>
                  <button
                    onClick={() => openDenyConfirm(reviewing)}
                    disabled={busyId === reviewing.id}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold focus:outline-none transition-colors"
                    style={{ backgroundColor: 'rgba(139,32,32,0.1)', color: '#8B2020', border: '1px solid rgba(139,32,32,0.2)', fontFamily: OUTFIT, opacity: busyId === reviewing.id ? 0.6 : 1 }}
                  >
                    <X size={14} />
                    Deny aid
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 flex items-center gap-2" style={{ borderTop: '1px solid #F0EDE6' }}>
                {reviewing.status === 'approved' ? <Check size={14} style={{ color: '#2A5A3C' }} /> : <X size={14} style={{ color: '#6B5F52' }} />}
                <p className="text-xs" style={{ color: '#6B5F52', fontFamily: OUTFIT }}>
                  {reviewing.status === 'approved'
                    ? `Approved${reviewing.granted_amount != null ? `, granted ${formatFee(reviewing.granted_amount, feeFor(reviewing).currency)}` : ''}${reviewing.reviewed_at ? ` on ${formatDate(reviewing.reviewed_at)}` : ''}.`
                    : `Denied${reviewing.reviewed_at ? ` on ${formatDate(reviewing.reviewed_at)}` : ''}.`}
                </p>
              </div>
            )}

            <button
              onClick={() => setReviewId(null)}
              className="rounded-xl py-2 text-sm font-semibold focus:outline-none"
              style={{ border: '1.5px solid #DDD4C0', color: '#1C1410', backgroundColor: 'transparent', fontFamily: OUTFIT }}
            >
              Close
            </button>
          </div>
        </ModalOverlay>
      )}

      {confirmModal}
    </div>
  );
}
