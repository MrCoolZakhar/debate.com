'use client';

// FinishPayment — "Pay to Send Your Application" (prompt 7, 1 Dec 2026).
// The applicant's payment_pending application (?app, their own) and its open
// items from my_pay_overview, kept to this application's invoices. Paying
// reuses /pay's pop-ups unchanged: CardPayPopup (with the application id for
// create-checkout), the main manual method or "Select Your Payment Method"
// when the conference has extra ways, then ManualPayPopup for the proof. A
// proof needs a usable Gavelling credit first (the apply page's canApply
// test, creditCover.ts); without one the credits pop-up opens and the proof
// step follows once the balance is re-read. Nothing here writes the
// application's status: the database turns it into 'submitted' once every
// item is paid or has a proof waiting, and this page follows it (every 2 s
// for 30 s, then every 10 s while visible), then queues "application
// received" once (claim_application_received_email) and goes to the
// confirmation page. Leaving before paying (Pay later, an in-app link, the
// back button) opens "Your Application Is Not Sent Yet" (prompt 11); the
// browser's own question stays for closing the tab. A voucher can be used on
// the applicant's own ticket before paying (VoucherPanel, the /pay control).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '@/components/ModalOverlay';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from '@/app/conferences/IntentLink';
import { CreditCard, Info } from 'lucide-react';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { openAuth } from '@/lib/authModal';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { queueParticipantEventEmail } from '@/lib/emailEvents';
import { PAY_CSS, INK, INK_SOFT, LINE } from '../../pay/payKit';
import { money, readPayOverview, type PayItem, type PayOverview, type PayWay } from '../../pay/payApi';
import { readStarted, startManualPayment, startManualPaymentWay } from '../../pay/manualApi';
import CardPayPopup from '../../pay/CardPayPopup';
import { PlanLines, planFirstTotal, usePlanQuotes } from '../../pay/PayFlowPopup';
import ManualPayPopup, { type ManualMode } from '../../pay/ManualPayPopup';
import PaymentMethodPicker, { KIND_LABEL } from '../../pay/PaymentMethodPicker';
import LockedPayButton from '../../participant/PaymentsLocked';
import VoucherPanel from '../../pay/VoucherPanel';
import { groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import { useApplyCreditCover } from './creditCover';

export interface FinishConference {
  id: string;
  slug: string;
  full_name: string;
  acronym: string | null;
  credits_sponsored: boolean | null;
}

type AppRow = { id: string; status: string; role: string; society_id: string | null };

const PAYABLE = new Set(['unpaid', 'rejected', 'refunded']);
const QUICK_MS = 2000;
const QUICK_FOR_MS = 30000;
const SLOW_MS = 10000;
const IDLE_AFTER_MS = 10 * 60000;
const IDLE_MS = 60000;
const STILL_RECORDING = 'We are still recording your payment. This page updates itself.';

const FINISH_CSS = `
.gv-fin{width:100%;margin:0 auto;padding:40px clamp(16px,4vw,64px) calc(48px + env(safe-area-inset-bottom))}
.gv-fin-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;align-items:start}
@media (min-width:900px){.gv-fin-grid{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:28px}}
.gv-fin-title{margin:0;font-size:clamp(28px,3vw,40px);font-weight:800;letter-spacing:-0.025em;line-height:1.1;color:var(--gv-on-bg)}
.gv-fin-line{margin:10px 0 28px;font-size:16px;line-height:1.5;color:${INK_SOFT};max-width:62ch}
.gv-fin-row{display:flex;justify-content:space-between;gap:16px;padding:14px 0}
.gv-fin-row + .gv-fin-row{border-top:1px solid ${LINE}}
.gv-fin-total{display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin-top:6px;padding-top:16px;border-top:1.5px solid color-mix(in srgb, var(--gv-main) 22%, transparent)}
.gv-fin .gv-pay-forest:hover:not(:disabled){background:linear-gradient(90deg,var(--gv-main) 0%,var(--gv-main-mid) 100%);filter:brightness(1.08)}
.gv-fin-later{display:flex;flex-wrap:wrap;gap:12px;margin-top:20px}
.gv-fin-bg{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(28,20,16,0.45);animation:gv-fin-fade 180ms cubic-bezier(0.22,1,0.36,1)}
.gv-fin-modal{width:100%;max-width:460px;background:#FFFFFF;border-radius:28px;padding:28px 26px 24px;box-shadow:0 30px 80px -30px rgba(28,20,16,0.55);animation:gv-fin-rise 220ms cubic-bezier(0.22,1,0.36,1)}
.gv-fin-modal-btns{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
@keyframes gv-fin-fade{from{opacity:0}to{opacity:1}}
@keyframes gv-fin-rise{from{opacity:0;transform:translateY(8px) scale(0.98)}to{opacity:1;transform:none}}
@media (max-width:639px){.gv-fin-bg{align-items:flex-end;padding:0}.gv-fin-modal{max-width:none;border-radius:28px 28px 0 0;padding-bottom:max(24px,env(safe-area-inset-bottom))}}
@media (prefers-reduced-motion:reduce){.gv-fin-bg,.gv-fin-modal{animation:none}}
`;

export default function FinishPayment({ conference }: { conference: FinishConference }) {
  const router = useRouter();
  const params = useSearchParams();
  const role = params.get('role') ?? 'delegate';
  const appId = params.get('app');
  const slug = conference.slug;
  const { user, session, loading: authLoading } = useAuth();
  const uid = user?.id ?? null;
  const tokenRef = useRef<string | null>(null);
  useEffect(() => { tokenRef.current = session?.access_token ?? null; }, [session]);

  const [app, setApp] = useState<AppRow | null>(null);
  const [overview, setOverview] = useState<PayOverview | null>(null);
  const [appInvoices, setAppInvoices] = useState<Set<string> | null>(null);
  // The voucher discount really sitting on the applicant's own ticket (my_voucher_discount), minor units.
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [notMine, setNotMine] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(a => a + 1), []);

  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [manualPop, setManualPop] = useState<{ batchId: string; totalCents: number; currency: string; mode: ManualMode; tabOpened?: boolean; wayId: string | null } | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [pickErr, setPickErr] = useState('');
  // After a pop-up reports done: 'quick' polls every 2 s for 30 s, then 'slow' every 10 s.
  const [waiting, setWaiting] = useState<'no' | 'quick' | 'slow'>('no');
  // "Your Application Is Not Sent Yet": Pay later, an in-app link or the back button.
  // What opened it: Pay later, an in-app link (its href) or the back button. The last two
  // also offer "Leave anyway" (prompt 13), which follows the link or goes back.
  const [leaveAsk, setLeaveAsk] = useState<false | 'later' | 'back' | { href: string }>(false);
  useModalEscape(() => setLeaveAsk(false), !!leaveAsk);
  const leavingRef = useRef(false);
  const finishingRef = useRef(false);

  const { covered, refresh: refreshCover } = useApplyCreditCover(conference.id, conference.credits_sponsored === true, role, app?.id ?? null, app?.society_id ?? null);

  // Step 5: the application left payment_pending. "Application received" is
  // queued once, whoever sees the change first, then the confirmation page.
  const finish = useCallback(async (id: string) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    leavingRef.current = true;
    try {
      const c = await getFreshAuthedClient();
      const { data, error } = c ? await c.rpc('claim_application_received_email', { p_application_id: id }) : { data: null, error: null };
      const token = tokenRef.current;
      if (!error && data === true && token) void queueParticipantEventEmail(token, conference.id, 'application_received', [id]);
    } catch { /* the email is a courtesy; the application is in either way */ }
    router.replace(`/conferences/${slug}/apply/confirmation?role=${encodeURIComponent(role)}&timing=with_application`);
  }, [conference.id, role, router, slug]);

  // Load: the application (must be the caller's), its invoices and the pay overview.
  useEffect(() => {
    if (!uid || !appId) return;
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!c) { if (alive) setLoadError('Your session has expired. Please sign in again.'); return; }
        const { data: row, error } = await c.from('applications')
          .select('id, status, role, society_id')
          .eq('id', appId)
          .eq('user_id', uid)
          .eq('conference_id', conference.id)
          .maybeSingle();
        if (!alive) return;
        if (error) throw error;
        if (!row) { setNotMine(true); return; }
        const a = row as AppRow;
        setApp(a);
        if (a.status !== 'payment_pending') { void finish(a.id); return; }
        const [inv, o, vRes] = await Promise.all([
          c.from('invoices').select('id').eq('application_id', a.id),
          readPayOverview(conference.id),
          // A failed read counts as no voucher.
          Promise.resolve(c.rpc('my_voucher_discount', { p_application_id: a.id })).catch(() => ({ data: 0, error: true })),
        ]);
        if (!alive) return;
        if (inv.error) throw inv.error;
        const v = vRes.error ? 0 : Number(vRes.data ?? 0);
        setVoucherDiscount(Number.isFinite(v) && v > 0 ? v : 0);
        const ids = new Set(((inv.data ?? []) as { id: string }[]).map(r => r.id));
        setAppInvoices(ids);
        setOverview(o);
        setLoadError('');
        // Nothing left to pay but still pending (a proof or card payment on its way): follow it.
        const mine = o.items.filter(i => ids.has(i.invoice_id));
        // A started payment still waiting for its proof is offered on the page instead.
        if (!mine.some(i => (PAYABLE.has(i.state) && i.due_cents > 0) || i.state === 'started')) setWaiting(w => (w === 'no' ? 'slow' : w));
      } catch (e) {
        if (alive) setLoadError(friendlyError(e, 'Your application could not be read. Try again in a moment.'));
      }
    })();
    return () => { alive = false; };
  }, [uid, appId, conference.id, attempt, finish]);

  const items = useMemo<PayItem[]>(
    () => (overview && appInvoices ? overview.items.filter(i => appInvoices.has(i.invoice_id) && i.state !== 'refund_closed') : []),
    [overview, appInvoices],
  );
  const payable = useMemo(() => items.filter(i => PAYABLE.has(i.state) && i.due_cents > 0), [items]);
  const ids = useMemo(() => payable.map(i => i.invoice_id), [payable]);
  // Two-part payments (prompt 62, AUMUN X only): read whenever the main method is card, whatever the
  // extra methods (prompt 64). Two-part tickets are paid by card: the pay box shows the first parts and a
  // "Payment 1 of 2" line each, and Pay goes straight to the card (no method picker).
  const cardMain = overview?.conference.method === 'stripe';
  const planQuotes = usePlanQuotes(ids, cardMain);
  // Nothing left to start, but a payment was started and still needs its proof.
  const startedOnly = payable.length === 0 && items.some(i => i.state === 'started');
  // Everything is paid (or covered, waived, or a proof waits) but the
  // application is still payment_pending: only the Gavelling credit is left
  // (prompt 10). Buying one sends it by itself in the database.
  const creditOnly = !!overview && !!appInvoices && payable.length === 0 && !startedOnly;
  const [creditBought, setCreditBought] = useState(false);
  const showCredit = creditOnly && !creditBought;
  // The poll re-reads the items too while the page is not on the credit step,
  // so a payment that settled without a credit turns into "One Step Left".
  const refreshItemsRef = useRef(true);
  useEffect(() => { refreshItemsRef.current = !creditOnly; }, [creditOnly]);

  // Follow the application once a payment was made (step 4).
  useEffect(() => {
    if (waiting === 'no' || !appId || !uid) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();
    // 2 s at first, then 10 s, and once a minute after ten minutes.
    const idle = () => waiting === 'slow' && Date.now() - startedAt >= IDLE_AFTER_MS;
    const every = () => (waiting === 'quick' ? QUICK_MS : idle() ? IDLE_MS : SLOW_MS);
    let round = 0;
    const check = async () => {
      if (!alive) return;
      if (document.visibilityState === 'hidden') { timer = setTimeout(check, every()); return; }
      try {
        const c = await getFreshAuthedClient();
        const { data } = c
          ? await c.from('applications').select('status').eq('id', appId).eq('user_id', uid).maybeSingle()
          : { data: null };
        if (!alive) return;
        const st = (data as { status?: string } | null)?.status;
        if (st && st !== 'payment_pending') { void finish(appId); return; }
      } catch { /* try again on the next round */ }
      if (!alive) return;
      round += 1;
      if (refreshItemsRef.current && (idle() || round % 3 === 0)) reload();
      if (waiting === 'quick' && Date.now() - startedAt >= QUICK_FOR_MS) { setWaiting('slow'); return; }
      timer = setTimeout(check, every());
    };
    timer = setTimeout(check, every());
    return () => { alive = false; if (timer) clearTimeout(timer); };
  }, [waiting, appId, uid, finish, reload]);

  // Leaving before paying asks first: the browser's own question on unload,
  // and "Your Application Is Not Sent Yet" for in-app links and the back button.
  const guardOn = app?.status === 'payment_pending' && (waiting === 'no' || showCredit);
  useEffect(() => {
    if (!guardOn) return;
    const onBefore = (e: BeforeUnloadEvent) => {
      if (leavingRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      if (leavingRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download') || a.dataset.gvLeaveOk !== undefined) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveAsk({ href: url.pathname + url.search + url.hash });
    };
    const onPop = () => {
      if (leavingRef.current) return;
      window.history.pushState(window.history.state, '', window.location.href);
      setLeaveAsk('back');
    };
    window.history.pushState(window.history.state, '', window.location.href);
    window.addEventListener('beforeunload', onBefore);
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('beforeunload', onBefore);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop);
    };
  }, [guardOn]);


  // ── Early returns (every hook is above) ──────────────────────────────────
  if (authLoading || (uid && appId && !app && !notMine && !loadError)) {
    return <div className="flex-1 flex items-center justify-center py-24"><Loader size={64} label="Loading your application" /></div>;
  }
  if (!uid) {
    return (
      <Shell>
        <h1 className="gv-fin-title">Pay to Send Your Application</h1>
        <p className="gv-fin-line">Sign in to finish your application.</p>
        <button type="button" className="gv-pay-btn gv-pay-forest" onClick={() => openAuth({ next: typeof window !== 'undefined' ? window.location.pathname + window.location.search : undefined })}>Sign in</button>
      </Shell>
    );
  }
  if (!appId || notMine) {
    return (
      <Shell>
        <h1 className="gv-fin-title">We Could Not Find This Application</h1>
        <p className="gv-fin-line">It may belong to another account. Your applications are in My conferences.</p>
        <Link href="/account/conferences" className="gv-pay-btn gv-pay-forest">My conferences</Link>
      </Shell>
    );
  }
  if (loadError && !overview) {
    return (
      <Shell>
        <h1 className="gv-fin-title">Pay to Send Your Application</h1>
        <p className="gv-pay-err" role="alert" style={{ margin: '10px 0 20px' }}>{loadError}</p>
        <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => { setLoadError(''); reload(); }}>Try again</button>
      </Shell>
    );
  }
  if (!overview || !app) {
    return <div className="flex-1 flex items-center justify-center py-24"><Loader size={64} label="Loading your application" /></div>;
  }

  const c = overview.conference;
  const ways = c.ways ?? [];
  const hasWays = ways.length > 0;
  const manual = c.method === 'manual';
  const canPay = c.ready && !!c.method;
  const currency = payable[0]?.currency ?? c.currency;
  const total = payable.reduce((s, i) => s + i.due_cents, 0);
  const totalLabel = money(total, currency);
  const payLabel = planQuotes.length > 0 ? money(planFirstTotal(payable, planQuotes), currency) : totalLabel;
  const mainKind = c.method === 'stripe' ? KIND_LABEL.card : KIND_LABEL[c.manual_kind ?? 'link'];
  const wayById = (id: string | null | undefined): PayWay | null => (id ? ways.find(w => w.id === id) ?? null : null);
  const confFor = (way: PayWay | null): PayOverview['conference'] => way ? {
    ...c, method: 'manual', manual_kind: way.manual_kind, payment_url: way.payment_url,
    instructions: way.instructions, qr_path: way.qr_path, bank: way.bank,
  } : c;
  const dashboardHref = `/conferences/${slug}/role/${encodeURIComponent(role)}`;

  // A manual payment for this application's items, then the proof pop-up.
  // `tab`: the payment link's tab, opened by the click itself; null when it
  // could not be (after the credits pop-up), so the pop-up offers to open it.
  const startManual = async (tab: Window | null | undefined, way: PayWay | null) => {
    if (busy || ids.length === 0) { tab?.close(); return; }
    setBusy(true); setNotice('');
    const r = way ? await startManualPaymentWay(ids, way.id) : await startManualPayment(ids);
    if (!r.ok) {
      tab?.close();
      if (r.code === 'way_gone') { setBusy(false); setPickErr(r.error); setPickOpen(true); reload(); return; }
      if (r.code === 'item_in_started_payment' && r.startedBatchId) {
        // Already started (this page earlier, or /pay): carry on with its proof.
        const s = await readStarted(conference.id).catch(() => null);
        setBusy(false);
        const p = s?.payments.find(x => x.batch_id === r.startedBatchId);
        if (p) { setManualPop({ batchId: p.batch_id, totalCents: p.total_cents, currency: p.currency, mode: 'upload', wayId: p.payment_way_id ?? null }); return; }
        setNotice(r.error);
        return;
      }
      setBusy(false);
      setNotice(r.error);
      return;
    }
    setBusy(false);
    if (r.free) { tab?.close(); setWaiting('quick'); return; }
    if (tab) tab.location.href = `/conferences/${slug}/pay/go${way ? `?way=${encodeURIComponent(way.id)}` : ''}`;
    setManualPop({ batchId: r.batchId, totalCents: r.totalCents, currency: r.currency, mode: 'pay', tabOpened: tab !== undefined ? !!tab : undefined, wayId: way?.id ?? null });
  };

  // A proof needs a usable credit: the credits pop-up first, then the proof step.
  const askCredit = (way: PayWay | null) => {
    if (covered === null) { setNotice('We are checking your credits. Try again in a moment.'); return; }
    openCreditsPopup({
      context: 'apply',
      conferenceName: c.full_name || c.acronym || undefined,
      preselect: 1,
      line: 'Sending an application uses 1 Gavelling Credit.',
      onComplete: () => { void (async () => { await refreshCover(); void startManual(null, way); })(); },
    });
  };

  const payMain = () => {
    if (!manual) { setPaying(true); return; }
    if (covered !== true) { askCredit(null); return; }
    if (c.manual_kind === 'link' && c.payment_url && !busy) {
      const t = window.open('', '_blank');
      if (t) t.opener = null;
      void startManual(t, null);
      return;
    }
    void startManual(undefined, null);
  };

  const pickWay = (way: PayWay) => {
    if (busy) return;
    setPickOpen(false); setPickErr('');
    if (covered !== true) { askCredit(way); return; }
    let t: Window | null | undefined;
    if (way.manual_kind === 'link' && way.payment_url) {
      t = window.open('', '_blank');
      if (t) t.opener = null;
    }
    void startManual(t, way);
  };

  // The started payment of this application's items: its proof step.
  const resumeStarted = async () => {
    if (busy) return;
    if (covered !== true) {
      if (covered === null) { setNotice('We are checking your credits. Try again in a moment.'); return; }
      openCreditsPopup({
        context: 'apply',
        conferenceName: c.full_name || c.acronym || undefined,
        preselect: 1,
        line: 'Sending an application uses 1 Gavelling Credit.',
        onComplete: () => { void (async () => { await refreshCover(); reload(); })(); },
      });
      return;
    }
    setBusy(true); setNotice('');
    const s = await readStarted(conference.id).catch(() => null);
    setBusy(false);
    const p = s?.payments.find(x => x.items.some(it => appInvoices?.has(it.invoice_id)));
    if (!p) { setNotice('Your payment could not be found. Refresh the page and try again.'); return; }
    setManualPop({ batchId: p.batch_id, totalCents: p.total_cents, currency: p.currency, mode: 'upload', wayId: p.payment_way_id ?? null });
  };

  // "One Step Left": the credits pop-up, then follow the status as after a payment.
  const addCredit = () => {
    openCreditsPopup({
      context: 'apply',
      conferenceName: c.full_name || c.acronym || undefined,
      preselect: 1,
      line: 'Sending an application uses 1 Gavelling Credit.',
      onComplete: () => { void (async () => { await refreshCover(); setCreditBought(true); setWaiting('quick'); })(); },
    });
  };

  const onPay = () => {
    if (ids.length === 0 || busy) return;
    if (hasWays && planQuotes.length === 0) { setPickErr(''); setPickOpen(true); return; }
    payMain();
  };

  // The voucher on the applicant's own ticket (the /pay control, VoucherPanel).
  const ownTicket = items.find(i => i.kind === 'role_fee' && i.owner_is_me) ?? null;
  const discount = ownTicket && ownTicket.paid_cents === 0 ? voucherDiscount : 0;
  const leaveOk = () => { leavingRef.current = true; };
  // "Leave anyway": the guard stands down, then the link they clicked, or back past the guard's own entry.
  const leaveAnyway = () => {
    const ask = leaveAsk;
    leavingRef.current = true;
    setLeaveAsk(false);
    if (ask === 'back') window.history.go(-2);
    else if (ask && ask !== 'later') router.push(ask.href);
  };

  return (
    <Shell>
      {leaveAsk && (
        <div className="gv-fin-bg" onMouseDown={e => { if (e.target === e.currentTarget) setLeaveAsk(false); }}>
          <div className="gv-fin-modal" role="dialog" aria-modal="true" aria-labelledby="gv-fin-leave-t" aria-describedby="gv-fin-leave-d">
            <h2 id="gv-fin-leave-t" style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.015em', color: INK }}>Your Application Is Not Sent Yet</h2>
            <p id="gv-fin-leave-d" style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.55, color: INK_SOFT }}>
              It reaches the organizers only once you pay. You can pay any time from your applicant dashboard.
            </p>
            <div className="gv-fin-modal-btns">
              <Link href={dashboardHref} data-gv-leave-ok="" className="gv-pay-btn gv-pay-forest" onClick={leaveOk}>Open my applicant dashboard</Link>
              <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => setLeaveAsk(false)} autoFocus>Stay and pay</button>
            </div>
            {leaveAsk !== 'later' && (
              <p style={{ margin: '14px 0 0' }}>
                <button
                  type="button"
                  onClick={leaveAnyway}
                  className="focus:outline-none focus-visible:outline-2"
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 14, fontWeight: 800, color: INK, textDecoration: 'underline', textUnderlineOffset: 3 }}
                >
                  Leave anyway
                </button>
              </p>
            )}
          </div>
        </div>
      )}

      <h1 className="gv-fin-title">Pay to Send Your Application</h1>
      <p className="gv-fin-line">Your application is saved. It goes to the organizers as soon as you pay.</p>

      <div className="gv-fin-grid">
        <section className="gv-pay-card" aria-labelledby="gv-fin-items">
          <h2 id="gv-fin-items" className="gv-pay-sect">What you pay</h2>
          {items.length === 0 ? (
            <p className="gv-pay-quiet">Nothing is left to pay on this application.</p>
          ) : (
            <div>
              {/* Same name, price and state as one row "Delegate Ticket x 8" with the total (prompt 68). */}
              {groupMoneyItems(items, {
                amountOf: x => (PAYABLE.has(x.state) && x.due_cents > 0 ? x.due_cents : x.amount_cents),
                stateOf: x => `${x.state}|${PAYABLE.has(x.state) && x.due_cents > 0 ? 'due' : ''}|${(x.currency || '').toUpperCase()}|${x.for_name ?? ''}`,
              }).map(g => {
                const i = g.items[0];
                const due = PAYABLE.has(i.state) && i.due_cents > 0;
                const holdsOwn = !!ownTicket && g.items.some(x => x.invoice_id === ownTicket.invoice_id);
                return (
                  <div key={g.key} className="gv-fin-row">
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 15.5, fontWeight: 700, color: INK, overflowWrap: 'anywhere' }}>{groupLabel(g)}</span>
                      {i.for_name && <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>{i.for_name}</span>}
                      {!due && (
                        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: INK_SOFT }}>
                          {i.state === 'in_review' ? 'Proof waiting for review' : i.state === 'started' ? 'Payment started' : i.state === 'paid' ? 'Paid' : 'Not charged'}
                        </span>
                      )}
                      {holdsOwn && (i.state === 'unpaid' || i.state === 'rejected') && waiting === 'no' && (
                        <VoucherPanel conferenceId={c.id} applicationId={app.id} discountCents={discount} currency={i.currency} onChanged={reload} />
                      )}
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {money(g.total, i.currency)}
                    </span>
                  </div>
                );
              })}
              <div className="gv-fin-total">
                <span style={{ fontSize: 15, fontWeight: 700, color: INK_SOFT }}>Total</span>
                <span style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.02em', color: INK, fontVariantNumeric: 'tabular-nums' }}>{totalLabel}</span>
              </div>
            </div>
          )}
        </section>

        <section className="gv-pay-card" aria-labelledby="gv-fin-how">
          {showCredit ? (
            // Paid, only the Gavelling credit is left (prompt 10).
            <>
              <h2 id="gv-fin-how" style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.015em', color: INK }}>One Step Left</h2>
              <p style={{ margin: '6px 0 16px', fontSize: 15, lineHeight: 1.5, color: INK_SOFT }}>
                Your payment is in. Sending an application uses 1 Gavelling Credit.
              </p>
              <button type="button" className="gv-pay-btn gv-pay-forest" style={{ width: '100%' }} onClick={addCredit}>
                Add a credit
              </button>
            </>
          ) : (
          <>
          <h2 id="gv-fin-how" className="gv-pay-sect">How you pay</h2>
          {waiting !== 'no' ? (
            <p className="gv-pay-quiet" aria-live="polite" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <Info size={17} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
              {waiting === 'quick' ? 'Recording your payment' : STILL_RECORDING}
            </p>
          ) : (
            <>
              <p style={{ margin: '0 0 16px', fontSize: 15, lineHeight: 1.5, color: INK }}>
                {planQuotes.length > 0
                  ? 'Two-part tickets are paid by card'
                  : hasWays
                  ? 'Choose how to pay on the next step.'
                  : <>{c.main_name || mainKind}{c.main_name ? <span style={{ color: INK_SOFT }}> · {mainKind}</span> : null}</>}
              </p>
              {startedOnly ? (
                <button type="button" className="gv-pay-btn gv-pay-forest" style={{ width: '100%' }} disabled={busy} onClick={() => { void resumeStarted(); }}>
                  Upload your proof
                </button>
              ) : !canPay ? (
                <LockedPayButton slug={slug} className="gv-pay-btn gv-pay-forest" label={<>Pay {totalLabel}</>} />
              ) : (
                <>
                  {planQuotes.length > 0 && <div style={{ marginBottom: 12 }}><PlanLines quotes={planQuotes} /></div>}
                  <button type="button" className="gv-pay-btn gv-pay-forest" style={{ width: '100%' }} disabled={busy || ids.length === 0} onClick={onPay}>
                    <CreditCard size={17} strokeWidth={1.75} aria-hidden /> {busy ? 'Starting your payment' : `Pay ${payLabel}`}
                  </button>
                </>
              )}
              {notice && <p className="gv-pay-err" role="alert" style={{ marginTop: 10 }}>{notice}</p>}
            </>
          )}
          </>
          )}
        </section>
      </div>

      <div className="gv-fin-later">
        {guardOn && (
          <button type="button" className="gv-pay-btn gv-pay-outline" onClick={() => setLeaveAsk('later')}>Pay later</button>
        )}
        <Link href={dashboardHref} data-gv-leave-ok="" className="gv-pay-btn gv-pay-outline" onClick={leaveOk}>Go to my applicant dashboard</Link>
      </div>

      {paying && (
        <CardPayPopup
          conferenceId={c.id}
          conferenceName={c.full_name}
          invoiceIds={ids}
          applicationId={app.id}
          totalLabel={totalLabel}
          dues={Object.fromEntries(payable.map(i => [i.invoice_id, i.due_cents]))}
          currency={currency}
          onClose={(stillWaiting) => { setPaying(false); if (stillWaiting) setWaiting('quick'); else reload(); }}
          onSettled={() => { setPaying(false); setWaiting('quick'); }}
        />
      )}
      {manualPop && (
        <ManualPayPopup
          conference={confFor(wayById(manualPop.wayId))}
          wayId={wayById(manualPop.wayId)?.id ?? null}
          batchId={manualPop.batchId}
          totalCents={manualPop.totalCents}
          currency={manualPop.currency}
          mode={manualPop.mode}
          tabOpened={manualPop.tabOpened}
          onClose={() => { setManualPop(null); reload(); }}
          onDone={() => { setManualPop(null); setWaiting('quick'); }}
        />
      )}
      {pickOpen && (
        <PaymentMethodPicker
          mainName={c.main_name}
          mainKind={mainKind}
          showMain
          ways={ways}
          busy={busy}
          error={pickErr}
          onPickMain={() => { setPickOpen(false); setPickErr(''); payMain(); }}
          onPickWay={pickWay}
          onClose={() => { setPickOpen(false); setPickErr(''); }}
        />
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="gv-pay gv-fin">
      <style>{PAY_CSS}</style>
      <style>{FINISH_CSS}</style>
      {children}
    </main>
  );
}
