'use client';

// /conferences/[slug]/pay — Conference Payments (rebuilt in prompt 95).
// One screen answers "what do I owe, for what, and how do I pay it". Since
// prompt 101 a sticky rail splits it into two tabs (?tab=completed):
//   Outstanding  the item list, Ongoing Payments (a proof waiting for the organiser,
//                or not accepted; prompt 73) and the pay bar (unpaid,
//                rejected, refunded, and started / in review as locked lines)
//   Completed    paid (receipts and paid items), not charged
//                (waived, covered), and invoices and receipts
// The items are the payer's OWN only (my_pay_overview, 8 Oct 2026).
//   BalanceHeader   To pay (by type), Paid, Waiting for review
//   ItemList        every item with its state in words; what can be paid now grouped
//                   ("Delegate Ticket x 4", prompt 60), X or minus to remove
//   PayBar          the total to pay, Generate invoice and Pay, pinned to the bottom
//   PayFlowPopup    the stepped pop-up behind Pay, Generate invoice and Upload proof
//   ReceiptsList    every payment as a receipt
//   ActionsColumn   only the actions that apply (aid, add-ons, tickets, credits)
// Everything shown comes from my_pay_overview (payApi.ts). Card payments run
// inside Gavelling (CardPayPopup); manual conferences upload proof in
// ManualPayPopup.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from '@/app/conferences/IntentLink';
import { PAYMENT_WAY_KIND_WORD } from '@/lib/paymentWayKind';
import { ArrowLeft, CircleCheck } from 'lucide-react';
import AuthLink from '@/components/auth/AuthLink';
import SiteNav from '@/components/SiteNav';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { roleLabel } from '../participant/shared';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { toSpecialFeeInfo, type SpecialFeeInfo } from '@/lib/specialFeeReason';
import type { InvoiceRow } from '@/lib/invoices';
import { themeCssVars } from '@/lib/theme';
import { friendlyError } from '@/lib/friendlyError';
import { GoldWord } from '@/components/BrandHeading';
import { statusPriority } from '../participant/shared';
import {
  PaymentsNotSetUp,
  type ActiveAddon, type AidRequestRow, type PayConference, type PayRoleConfig,
} from './payPanels';
import { PAY_CSS, GREEN, INK, INK_SOFT } from './payKit';
import {
  applyDiscount, discountsAvailable, money, readDelegationCover, readMyPlans, readPayOverview, removeAddon, removePledgedTicket,
  type DelegationCover, type MyPlan, type PayItem, type PayOverview, type PayRefund, type PayWay,
} from './payApi';
import PayFlowPopup, { type FlowMode, type FlowPick, type FlowStart } from './PayFlowPopup';
import { groupPayable } from './payGroups';
import { notifyOk } from '@/lib/appNotify';
import BalanceHeader, { itemsCurrency } from './BalanceHeader';
import ItemList from './ItemList';
import PayBar from './PayBar';
import ReceiptsList, { ReceiptPopup } from './ReceiptsList';
import ActionsColumn from './ActionsColumn';
import { useSettleWait, SLOW_LINE, WAITING_LINE } from './settleWait';
import { cancelStartedPayment, proofLink, readStarted, startManualPayment, startManualPaymentWay, type StartedInfo } from './manualApi';
import PaymentMethodPicker, { KIND_LABEL } from './PaymentMethodPicker';
import ManualPayPopup, { type ManualMode } from './ManualPayPopup';
import StartedPayments from './StartedPayments';
import { HowItWorksPopup, LockPopup, NotReceivedPopup, RefundRequestPopup } from './SmallPopups';
import { readMyDocs, receiptFor, type MyDocs } from './payDocsApi';
import { DocViewPopup, DocumentsSection, MakeDocPopup, PAYDOCS_CSS, downloadById, invoiceable, type MakePreset } from './PayDocuments';

// What the Outstanding tab holds (prompt 101). Paid items are shown only as
// their receipts on Completed (prompt 102).
// 'scheduled' (prompt 64): payment 2 of a two-part ticket is booked; it stays in the list, untickable.
// 'in_review' is not here (prompt 92, screen 74): an item whose payment waits for review shows only in its
// Ongoing Payments card, and comes back here once that payment is denied, cancelled or expires.
const OUTSTANDING_STATES = new Set(['unpaid', 'rejected', 'refunded', 'started', 'scheduled']);

const INVOICE_SELECT = 'id, conference_id, kind, label, amount_cents, amount_paid_cents, currency, status, gates_acceptance, payable_before_acceptance, application_id, society_id, config_id, aid_applied_cents, quantity, created_at';

type RoleConfigRow = PayRoleConfig & { is_enabled: boolean | null };

export default function PayPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { user, session, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [conference, setConference] = useState<PayConference | null>(null);
  // Applications saved but not sent yet (Pay when they apply, prompt 18), from the read below.
  const [notSent, setNotSent] = useState<{ id: string; role: string }[]>([]);
  const [overview, setOverview] = useState<PayOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [roleConfigs, setRoleConfigs] = useState<RoleConfigRow[]>([]);
  const [addons, setAddons] = useState<ActiveAddon[]>([]);
  const [aidRequest, setAidRequest] = useState<AidRequestRow | null>(null);
  // The voucher discount really sitting on the person's own ticket (my_voucher_discount), minor units.
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  // Two-part payments (prompt 62): the caller's running plans, by invoice id, read with the overview.
  const [plans, setPlans] = useState<Map<string, MyPlan>>(() => new Map());
  const [addonInvoices, setAddonInvoices] = useState<InvoiceRow[]>([]);
  const [attempt, setAttempt] = useState(0);

  // The items being paid, chosen in PayFlowPopup (prompt 60; there are no tick boxes any more).
  const [flowIds, setFlowIds] = useState<string[]>([]);
  // The stepped pop-up behind Pay, Generate invoice and Upload proof.
  const [flow, setFlow] = useState<FlowMode | null>(null);
  const [notice, setNotice] = useState('');
  // Discount codes at checkout (prompt 107). codesOn = checkout_discounts_available; a code is entered in PayFlowPopup.
  const [codesOn, setCodesOn] = useState(false);
  // Leaders: who the delegation's tickets cover (delegation_cover), read once per load; null when unread.
  const [cover, setCover] = useState<DelegationCover | null>(null);
  // Manual conferences (prompt 96): started payments, the pay / proof pop-up, locks, refunds.
  const [started, setStarted] = useState<StartedInfo | null>(null);
  // Several roles per person (9 Nov 2026): role fees of applications that wait
  // while another of this person's applications here is under review
  // (application_payment_on_hold). Not tickable until one role is accepted.
  const [heldInvoiceIds, setHeldInvoiceIds] = useState<Set<string>>(() => new Set());
  // A special fee is never hidden (owner, 12 Nov 2026): tickets at a special price,
  // by invoice id (special_fee_items), read after every overview read. Display only.
  const [specialItems, setSpecialItems] = useState<Map<string, SpecialFeeInfo>>(() => new Map());
  useEffect(() => {
    const ids = (overview?.items ?? []).filter(i => i.kind === 'role_fee' || i.kind === 'pledge_spot').map(i => i.invoice_id);
    if (ids.length === 0) return;
    let alive = true;
    void (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const { data, error } = await client.rpc('special_fee_items', { p_invoice_ids: ids });
        const d = (data ?? null) as { ok?: boolean; items?: ({ invoice_id: string } & Record<string, unknown>)[] } | null;
        if (!alive || error || !d?.ok || !Array.isArray(d.items)) return;
        const m = new Map<string, SpecialFeeInfo>();
        for (const it of d.items) { const info = toSpecialFeeInfo(it); if (info && info.special !== null) m.set(it.invoice_id, info); }
        setSpecialItems(m);
      } catch { /* a failed read changes nothing */ }
    })();
    return () => { alive = false; };
  }, [overview]);
  const [manualPop, setManualPop] = useState<{
    batchId: string; totalCents: number; currency: string; mode: ManualMode;
    /** 'resubmit': the organizer's reason, and the payment's items for "Start a new payment". */
    reason?: string | null; itemIds?: string[];
    /** In-person payment (prompt 114): open asking "Finish without a proof?"; or add a first proof to a payment sent without one. */
    askWithout?: boolean; noProofYet?: boolean;
    /** The extra payment method it was started with (prompt 31); null = the main method. */
    wayId?: string | null;
  } | null>(null);
  // Several payment methods (prompt 31): "Select Your Payment Method" before paying or uploading a proof.
  const [pickPop, setPickPop] = useState<{ mode: ManualMode; ids: string[]; code: string | null } | null>(null);
  const [pickErr, setPickErr] = useState('');
  // Outstanding or Completed (prompt 101), kept in the URL as ?tab=completed.
  const [tab, setTabState] = useState<'outstanding' | 'completed'>('outstanding');
  const [lockFor, setLockFor] = useState<{ batchId: string; mine: boolean } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [refundAsk, setRefundAsk] = useState<{ items: PayItem[] } | null>(null);
  const [notReceived, setNotReceived] = useState<PayItem[] | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  // Leaders (prompt 73): "How it works" beside the subtitle.
  const [howOpen, setHowOpen] = useState(false);
  const [receiptKey, setReceiptKey] = useState<string | null>(null);
  const [returnWait, setReturnWait] = useState(false);
  // Invoices and receipts (prompt 98): nothing shows until the conference has its invoice details.
  const [myDocs, setMyDocs] = useState<MyDocs | null>(null);
  const [docsAttempt, setDocsAttempt] = useState(0);
  const [makeDoc, setMakeDoc] = useState<{ preset: MakePreset | null; invoiceIds?: string[]; invoiceOnly?: boolean } | null>(null);
  const [viewDoc, setViewDoc] = useState<string | null>(null);
  // A download's slot ('receipt', 'refund:<key>' or a listed document's id): making it now, and the one just done (prompt 109).
  const [docBusy, setDocBusy] = useState<string | null>(null);
  const [docDone, setDocDone] = useState<string | null>(null);
  const docDoneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [receiptPdfErr, setReceiptPdfErr] = useState('');
  const [docListErr, setDocListErr] = useState('');

  // ?payment=success&session_id: back from 3-D Secure, wait for the webhook.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('payment') !== 'success') return;
    void Promise.resolve().then(() => setReturnWait(true));
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !session) { void Promise.resolve().then(() => setLoading(false)); return; }
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const unread = (error: unknown) => {
        setLoadError(friendlyError(error, 'Your payments could not be read. Try again in a moment.'));
        setLoading(false);
      };
      const { data: confData, error: confError } = await supabase
        .from('conferences')
        .select(`
          id, full_name, acronym, fee_currency, contact_email,
          payment_method, connect_onboarding_status, platform_collects, external_payment_url, external_payment_note,
          financial_aid_enabled, aid_questions, aid_intro, theme
        `)
        .eq('slug', slug)
        .maybeSingle();
      if (cancelled) return;
      if (confError) { unread(confError); return; }
      if (!confData?.id) { setLoading(false); return; }
      const conf = confData as PayConference;
      setConference(conf);

      // Same sync as before: whatever this person newly owes is created first.
      const { data: appsData, error: appsError } = await supabase
        .from('applications').select('id, role, status, society_id')
        .eq('conference_id', conf.id).eq('user_id', user.id);
      if (appsError) { if (!cancelled) unread(appsError); return; }
      const apps = (appsData ?? []) as { id: string; role: string; status: string; society_id: string | null }[];
      if (!cancelled) setNotSent(apps.filter(a => a.status === 'payment_pending').map(a => ({ id: a.id, role: a.role })));
      // No application here: nothing to read, the "No application on file" card says so.
      if (apps.length === 0) { setOverview(null); setLoading(false); return; }
      for (const a of apps.filter(x => x.status !== 'rejected' && x.status !== 'withdrawn')) {
        await supabase.rpc('sync_participant_invoices', { p_application_id: a.id });
      }
      if (cancelled) return;

      try {
        const [o, st, rc, ad, pl] = await Promise.all([
          readPayOverview(conf.id),
          readStarted(conf.id).catch(() => ({ manual: false, payments: [], locked: {} }) as StartedInfo),
          supabase.from('application_role_configs').select('role, fee_amount, fee_currency, fee_phases, payment_timing, is_enabled').eq('conference_id', conf.id),
          supabase.from('addons').select('id, label, description, amount_cents, currency').eq('conference_id', conf.id).eq('active', true),
          readMyPlans(conf.id),
        ]);
        if (cancelled) return;
        setOverview(o);
        setPlans(new Map(pl.map(p => [p.invoice_id, p] as const)));
        setStarted(st);
        // One check per application under review; then one read of their role-fee invoices.
        {
          const review = apps.filter(a => a.status === 'submitted');
          const heldApps: string[] = [];
          for (const a of review) {
            const { data: onHold } = await supabase.rpc('application_payment_on_hold', { p_app: a.id });
            if (onHold === true) heldApps.push(a.id);
          }
          let held = new Set<string>();
          if (heldApps.length > 0) {
            const { data: inv } = await supabase.from('invoices').select('id').in('application_id', heldApps).eq('kind', 'role_fee');
            held = new Set(((inv ?? []) as { id: string }[]).map(r => r.id));
          }
          if (cancelled) return;
          setHeldInvoiceIds(held);
        }
        setLoadError('');
        setRoleConfigs((rc.data as RoleConfigRow[]) ?? []);
        setAddons((ad.data as ActiveAddon[]) ?? []);
        const primary = [...o.me].sort((a, b) => statusPriority(a.status) - statusPriority(b.status))[0];
        if (primary) {
          const [aidRes, invRes, vRes] = await Promise.all([
            supabase.from('financial_aid_requests').select('status, granted_amount')
              .eq('application_id', primary.application_id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
            supabase.from('invoices').select(INVOICE_SELECT).eq('application_id', primary.application_id).neq('status', 'void'),
            // A failed read counts as no voucher.
            Promise.resolve(supabase.rpc('my_voucher_discount', { p_application_id: primary.application_id })).catch(() => ({ data: 0, error: true })),
          ]);
          if (cancelled) return;
          const v = vRes.error ? 0 : Number(vRes.data ?? 0);
          setVoucherDiscount(Number.isFinite(v) && v > 0 ? v : 0);
          setAidRequest((aidRes.data as AidRequestRow | null) ?? null);
          setAddonInvoices((invRes.data as InvoiceRow[]) ?? []);
        }
      } catch (e) {
        if (!cancelled) setLoadError(friendlyError(e, 'Your payments could not be read. Try again in a moment.'));
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, authLoading, user?.id, attempt]);

  const reload = useCallback(() => setAttempt(a => a + 1), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('tab') === 'completed') void Promise.resolve().then(() => setTabState('completed'));
  }, []);
  const setTab = useCallback((t: 'outstanding' | 'completed') => {
    setTabState(t);
    const url = new URL(window.location.href);
    if (t === 'completed') url.searchParams.set('tab', 'completed'); else url.searchParams.delete('tab');
    window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
  }, []);

  const docsConfId = conference?.id ?? null;
  useEffect(() => {
    if (!docsConfId || !user) return;
    let alive = true;
    // A failed read only hides the documents; paying is never blocked by it.
    readMyDocs(docsConfId).then(d => { if (alive) setMyDocs(d); }).catch(() => { if (alive) setMyDocs(null); });
    return () => { alive = false; };
  }, [docsConfId, user, docsAttempt, attempt]);

  // ?doc=<id> (the "Send to payer" email's link) opens that document once.
  const docParamDone = useRef(false);
  useEffect(() => {
    if (docParamDone.current || typeof window === 'undefined') return;
    const id = new URLSearchParams(window.location.search).get('doc');
    if (!id) return;
    docParamDone.current = true;
    void Promise.resolve().then(() => setViewDoc(id));
  }, []);

  const wait = useSettleWait(returnWait && !!conference, async () => {
    if (!conference) return false;
    const o = await readPayOverview(conference.id);
    setOverview(o);
    const recent = Date.now() - 15 * 60 * 1000;
    const nothingPending = !o.items.some(i => i.state === 'unpaid' && flowIds.includes(i.invoice_id));
    return nothingPending && o.payments.some(p => p.how === 'card' && new Date(p.at).getTime() >= recent);
  });
  useEffect(() => {
    if (wait !== 'done' && wait !== 'gave_up') return;
    void Promise.resolve().then(() => {
      setReturnWait(false);
      setFlowIds([]);
      reload();
      const url = new URL(window.location.href);
      if (url.searchParams.has('payment')) {
        url.searchParams.delete('payment'); url.searchParams.delete('session_id');
        window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
      }
    });
  }, [wait, reload]);

  // Codes are offered only while the switch is on and the conference has a live code.
  const codesConfId = conference?.id ?? null;
  useEffect(() => {
    if (!codesConfId || !user) return;
    let alive = true;
    void discountsAvailable(codesConfId).then(v => { if (alive) setCodesOn(v); });
    return () => { alive = false; };
  }, [codesConfId, user]);

  // My own payments that never got their proof (awaiting_proof: started, then left, screen 85) are not
  // held and show nowhere (prompt 82): their items read as unpaid and carry no lock. Paying them again
  // cancels the old one first (startReleasing below).
  const abandoned = useMemo(
    () => new Set((started?.payments ?? []).filter(p => p.status === 'awaiting_proof').map(p => p.batch_id)),
    [started],
  );
  const items = useMemo(
    () => (overview?.items ?? []).map(i => {
      const lock = started?.locked[i.invoice_id];
      const left = i.state === 'started' && !!lock && lock.mine && abandoned.has(lock.batch_id);
      const it = left ? { ...i, state: 'unpaid' as const } : i;
      return heldInvoiceIds.has(i.invoice_id) ? { ...it, payable: false } : it;
    }),
    [overview, heldInvoiceIds, started, abandoned],
  );
  // An item that costs nothing is never something to pay (OAKMUN, 14 Oct 2026:
  // a "Conference Registration Fee ₹0" sat on Outstanding).
  const outstandingItems = useMemo(
    () => items.filter(i => OUTSTANDING_STATES.has(i.state) && (i.amount_cents > 0 || i.due_cents > 0)),
    [items],
  );
  // What can be paid now, grouped (prompt 60): "Delegate Ticket x 4".
  const lockedMap = useMemo(() => {
    if (!started) return undefined;
    return Object.fromEntries(Object.entries(started.locked).filter(([, l]) => !(l.mine && abandoned.has(l.batch_id))));
  }, [started, abandoned]);
  const payGroups = useMemo(() => groupPayable(outstandingItems, lockedMap), [outstandingItems, lockedMap]);

  // Leaders: who the delegation's tickets cover, once per load (a failed read hides it).
  const leaderSociety = overview?.me.find(m => m.is_leader && m.society_id)?.society_id ?? null;
  useEffect(() => {
    if (!leaderSociety) { void Promise.resolve().then(() => setCover(null)); return; }
    let alive = true;
    void readDelegationCover(leaderSociety).then(c => { if (alive) setCover(c); });
    return () => { alive = false; };
  }, [leaderSociety, attempt]);

  if (!conference || !overview) {
    return (
      <Frame theme={conference?.theme} slug={slug}>
        {authLoading || loading ? (
          <div className="flex items-center justify-center py-24"><Loader size={72} label="Loading payment details" /></div>
        ) : !user ? (
          <div className="gv-pay-card" style={{ padding: 32, textAlign: 'center' }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>Sign in to continue</p>
            <p className="gv-pay-quiet" style={{ marginTop: 6 }}>You need to be signed in to pay or request financial aid</p>
            <AuthLink next={`/conferences/${slug}/pay`} className="gv-pay-btn gv-pay-forest" style={{ marginTop: 16 }}>Sign in</AuthLink>
          </div>
        ) : loadError ? (
          <div className="gv-pay-card" style={{ padding: 28 }}>
            <p className="gv-pay-err" role="alert">{loadError}</p>
            <button type="button" className="gv-pay-link" style={{ marginTop: 10 }} onClick={() => { setLoading(true); setLoadError(''); reload(); }}>Try again</button>
          </div>
        ) : (
          <div className="gv-pay-card" style={{ padding: 32, textAlign: 'center' }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>{conference ? 'No application on file' : 'Conference not found'}</p>
            {conference && <p className="gv-pay-quiet" style={{ marginTop: 6 }}>You need an application to this conference before you can pay</p>}
          </div>
        )}
      </Frame>
    );
  }

  const c = overview.conference;
  const primary = [...overview.me].sort((a, b) => statusPriority(a.status) - statusPriority(b.status))[0] ?? null;
  const leaderMe = overview.me.find(m => m.is_leader && m.society_id) ?? null;
  const roleCfg = (role: string) => roleConfigs.find(r => r.role === role) ?? null;
  const canPay = c.ready && !!c.method;

  // The voucher discount on the person's own unpaid ticket, read from the database (prompt 59): only a
  // voucher that really sits on the ticket shows, never the role price minus the ticket.
  const ownTicket = items.find(i => i.kind === 'role_fee' && i.owner_is_me);
  const discount = ownTicket && ownTicket.paid_cents === 0 ? voucherDiscount : 0;

  // A manual payment; when one of my own abandoned payments still holds an item, cancel it (verified)
  // and start once more (prompt 82: nothing is held when someone backs out).
  const startReleasing = async (ids: string[], code: string | null | undefined, way: PayWay | null) => {
    const go = () => (way ? startManualPaymentWay(ids, way.id, code) : startManualPayment(ids, code));
    const r = await go();
    if (!r.ok && r.code === 'item_in_started_payment' && r.startedBatchId && abandoned.has(r.startedBatchId)) {
      const c2 = await cancelStartedPayment(r.startedBatchId);
      if (c2.ok) return go();
    }
    return r;
  };

  const onRemove = async (it: PayItem): Promise<string | null> => {
    const r = it.kind === 'addon'
      ? (primary ? await removeAddon(primary.application_id, it.invoice_id) : { ok: false as const, error: 'This add-on could not be removed.' })
      : await removePledgedTicket(it.invoice_id);
    if (!r.ok) return r.error;
    setFlowIds(prev => prev.filter(id => id !== it.invoice_id));
    reload();
    return null;
  };

  const receipt = receiptKey ? overview.payments.find(p => p.key === receiptKey) ?? null : null;
  const manual = c.method === 'manual';
  // Extra payment methods beside the main one (prompt 31); [] for most conferences, and then nothing changes.
  const ways = c.ways ?? [];
  const hasWays = ways.length > 0;
  const wayById = (id: string | null | undefined): PayWay | null => (id ? ways.find(w => w.id === id) ?? null : null);
  /** The conference with an extra method's details laid over it, for the pop-ups that read them. */
  const confFor = (way: PayWay | null): PayOverview['conference'] => way ? {
    ...c, method: 'manual', manual_kind: way.manual_kind, payment_url: way.payment_url,
    instructions: way.instructions, qr_path: way.qr_path, bank: way.bank,
  } : c;

  // Manual, outside the pay flow (a new payment for a proof that was not accepted, prompt 102):
  // start it, then the proof pop-up. The pay flow starts its payments through onStart.
  const startManual = async (ids: string[], mode: ManualMode, code?: string | null, way?: PayWay | null) => {
    if (startBusy || ids.length === 0) return;
    setStartBusy(true); setNotice('');
    const r = await startReleasing(ids, code, way ?? null);
    setStartBusy(false);
    if (!r.ok) {
      if (r.code === 'way_gone') {
        // The method was removed meanwhile: say so, re-read, and offer the list again.
        setPickErr(r.error);
        setPickPop({ mode, ids, code: code ?? null });
        reload();
        return;
      }
      if (r.code === 'item_in_started_payment' && r.startedBatchId) {
        const mine = !!started?.payments.some(p => p.batch_id === r.startedBatchId);
        setLockFor({ batchId: r.startedBatchId, mine });
      } else setNotice(r.error); // also code 'not_ready': payments are not set up yet (prompt 114)
      return;
    }
    // The code covered everything: the items are paid and there is no started payment.
    if (r.free) {
      setFlowIds([]);
      notifyOk('Your code covers these items. They are paid', 'pay');
      reload();
      return;
    }
    setManualPop({ batchId: r.batchId, totalCents: r.totalCents, currency: r.currency, mode, wayId: way?.id ?? null });
    setFlowIds([]);
    reload();
  };

  // Continue on the pay flow's step before Pay (prompt 73): hold a code for a card, or start the
  // manual payment, and answer what happened; the flow shows the payment as its last step.
  // Nothing re-reads here, so the flow's choices stay as they were if the person goes back.
  const onStart = async (ids: string[], code: string | null, pick: FlowPick): Promise<FlowStart> => {
    const mode: ManualMode = flow === 'upload' ? 'upload' : 'pay';
    setNotice('');
    const way = pick.kind === 'way' ? pick.way : null;
    const picked = items.filter(i => ids.includes(i.invoice_id));
    const cur = picked[0]?.currency ?? c.currency;
    if (!way && mode === 'pay' && !manual) {
      // Card after a left payment (prompt 88): my own unfinished manual payments (no proof, not in
      // review: awaiting_proof only) still holding a chosen item are cancelled first, each a checked
      // cancel_started_payment. A payment with a proof or in review is never in `abandoned`.
      const held = Array.from(new Set(ids
        .map(id => started?.locked[id])
        .filter((l): l is NonNullable<typeof l> => !!l && l.mine && abandoned.has(l.batch_id))
        .map(l => l.batch_id)));
      for (const batchId of held) {
        const cancelled = await cancelStartedPayment(batchId);
        if (!cancelled.ok) return { kind: 'error', message: cancelled.error };
      }
      setFlowIds(ids);
      if (!code) return { kind: 'card', holdId: null, totalCents: picked.reduce((t, i) => t + i.due_cents, 0), currency: cur };
      // Card with a code: hold the lowered prices first (checkout_discount_apply); the card charges them.
      const r = await applyDiscount(ids, code);
      if (!r.ok) return { kind: 'error', message: r.error };
      if (r.data.free) {
        setFlowIds([]);
        notifyOk('Your code covers these items. They are paid', 'pay');
        reload();
        return { kind: 'done' };
      }
      return { kind: 'card', holdId: r.data.hold_id || null, totalCents: r.data.total_after_cents, currency: r.data.currency || cur };
    }
    const r = await startReleasing(ids, code, way);
    if (!r.ok) {
      // A removed method: re-read, so the method step lists what is left.
      if (r.code === 'way_gone') reload();
      return { kind: 'error', message: r.error };
    }
    if (r.free) {
      notifyOk('Your code covers these items. They are paid', 'pay');
      reload();
      return { kind: 'done' };
    }
    return { kind: 'manual', batchId: r.batchId, totalCents: r.totalCents, currency: r.currency, wayId: way?.id ?? null };
  };

  const kind = c.manual_kind ?? 'link';
  const labelFor = (k: PayWay['manual_kind'], url: string | null) => k === 'qr' ? 'Open payment QR' : k === 'phone' ? 'View phone number' : k === 'bank' ? 'View bank details' : k === 'in_person' ? 'Payment instructions'
    : (url ? 'Open payment page' : null);

  // "Select Your Payment Method" (prompt 31), only for a new payment after a proof was not
  // accepted and its method is gone; the pay flow has its own method step.
  const pickMain = () => {
    if (!pickPop) return;
    const { ids, code, mode } = pickPop;
    setPickPop(null); setPickErr('');
    void startManual(ids, mode, code);
  };
  const pickWay = (way: PayWay) => {
    if (!pickPop || startBusy) return;
    const { ids, code, mode } = pickPop;
    setPickPop(null); setPickErr('');
    void startManual(ids, mode, code, way);
  };

  const openLock = (invoiceId: string) => {
    const l = started?.locked[invoiceId];
    if (l) setLockFor({ batchId: l.batch_id, mine: l.mine });
  };

  const viewProof = async (path: string) => {
    const w = window.open('', '_blank');
    if (w) w.opener = null;
    const url = await proofLink(path);
    if (!url) { w?.close(); setNotice('The proof could not be opened. Try again in a moment.'); return; }
    if (w) w.location.href = url; else window.open(url, '_blank', 'noopener');
  };

  const itemsById = new Map(items.map(i => [i.invoice_id, i]));
  const notCharged = items.filter(i => i.state === 'waived' || i.state === 'covered');
  // Refunded in full and closed (prompt 104): never owed, never on Outstanding.
  const refundClosed = items.filter(i => i.state === 'refund_closed');
  // The tab counts the ROWS the Outstanding list shows (prompt 69): a group is one
  // row, an item outside every group is its own row; only rows with something to pay count.
  const isToPay = (i: PayItem) => (i.state === 'unpaid' || i.state === 'rejected' || i.state === 'refunded') && i.due_cents > 0;
  const inPayGroups = new Set(payGroups.flatMap(g => g.items.map(i => i.invoice_id)));
  const toPayCount = payGroups.filter(g => g.items.some(isToPay)).length
    + outstandingItems.filter(i => !inPayGroups.has(i.invoice_id) && isToPay(i)).length;

  const docsReady = !!myDocs?.settings_ready;
  // Everything still to pay, in review and not payable yet included; never paid items (prompt 83).
  const openForInvoice = items.filter(invoiceable);
  const downloadDoc = async (id: string, onError: (msg: string) => void, slot: string = id) => {
    if (docBusy) return;
    if (docDoneTimer.current) clearTimeout(docDoneTimer.current);
    setDocDone(null);
    setDocBusy(slot);
    const problem = await downloadById(id);
    setDocBusy(null);
    if (problem) { onError(problem); return; }
    setDocDone(slot);
    docDoneTimer.current = setTimeout(() => setDocDone(null), 3500);
  };
  const receiptPdf = () => {
    if (!receipt || !myDocs) return;
    setReceiptPdfErr('');
    const existing = receiptFor(myDocs.documents, receipt.key);
    if (existing) { void downloadDoc(existing.document_id, setReceiptPdfErr, 'receipt'); return; }
    setReceiptKey(null);
    setMakeDoc({ preset: { kind: 'receipt', keys: [receipt.key] } });
  };
  // A refund receipt (prompt 109): the one already made, else made now through the billing step.
  const refundPdf = (r: PayRefund) => {
    setReceiptPdfErr('');
    if (r.document_id) { void downloadDoc(r.document_id, setReceiptPdfErr, `refund:${r.key}`); return; }
    setReceiptKey(null);
    setMakeDoc({ preset: { kind: 'refund', keys: [r.key] } });
  };
  const closeViewDoc = () => {
    setViewDoc(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('doc')) {
      url.searchParams.delete('doc');
      window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
    }
  };

  // The pay bar's second action on manual conferences: choose the items in the pop-up, then the proof.
  // Only when some way of paying takes a proof (prompt 65): a conference paid only in person shows none.
  const proofWay = (manual && c.manual_kind !== 'in_person') || ways.some(w => w.manual_kind !== 'in_person');
  const uploadProofButton = proofWay ? (
    <button type="button" className="gv-pay-btn gv-pay-outline" disabled={startBusy}
      title="Already paid? Choose the items you paid for, then upload your proof"
      onClick={() => { setNotice(''); setFlow('upload'); }}>
      Upload proof
    </button>
  ) : undefined;
  // One source of truth (prompt 82): the pay bar's To pay is my_pay_overview's totals, the header's figure.
  const toPayLabel = money(overview.totals.owed_cents, itemsCurrency(overview) ?? c.currency);
  const specialName = c.acronym || c.full_name;

  return (
    <Frame theme={conference.theme} slug={slug}>
      <h1 style={{ margin: 0, fontSize: 'clamp(28px, 3vw, 36px)', fontWeight: 900, letterSpacing: '-0.02em', color: INK }}>
        Conference <GoldWord tone="light" style={{ color: 'var(--gv-accent)' }}>Payments</GoldWord>
      </h1>
      <p style={{ margin: '4px 0 22px', fontSize: 15, color: INK_SOFT, overflowWrap: 'anywhere' }}>
        {c.full_name}
        {leaderMe && (
          <>
            {' '}
            <button type="button" className="focus:outline-none" onClick={() => setHowOpen(true)}
              style={{ marginLeft: 6, padding: 0, border: 'none', background: 'none', fontFamily: 'inherit', fontSize: 14.5, fontWeight: 700, color: INK, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}>
              How it works
            </button>
          </>
        )}
      </p>

      {(wait === 'waiting' || wait === 'slow') && (
        <div className="gv-pay-card" role="status" style={{ marginBottom: 16, padding: '14px 18px', fontSize: 15, fontWeight: 700 }}>
          {wait === 'slow' ? SLOW_LINE : WAITING_LINE}
        </div>
      )}

      <div className="gv-pay-layout">
        <nav className="gv-pay-rail" aria-label="Payments">
          <button type="button" className="gv-pay-tab" aria-current={tab === 'outstanding' ? 'page' : undefined} onClick={() => setTab('outstanding')}>
            <span>Outstanding</span>
            {toPayCount > 0 && <span className="gv-pay-tab-n" aria-label={`${toPayCount} to pay`}>{toPayCount}</span>}
          </button>
          <button type="button" className="gv-pay-tab" aria-current={tab === 'completed' ? 'page' : undefined} onClick={() => setTab('completed')}>
            <span>Completed</span>
          </button>
        </nav>

        {/* Below 1024px .gv-pay-mid is display:contents (prompt 82, phone order): the balance (.gv-pay-head),
            the tab's items (with Ongoing Payments) or paid list, the action cards (.gv-pay-side), then documents (.gv-pay-after). */}
        <div className="gv-pay-mid flex flex-col gap-5" style={{ minWidth: 0 }}>
          <div className="gv-pay-head flex flex-col gap-5" style={{ minWidth: 0 }}>
            <BalanceHeader o={overview} special={specialItems} cover={leaderMe && cover ? {
              members: cover.members,
              delegation: overview.delegation?.find(d => d.society_id === leaderMe.society_id)?.name ?? leaderMe.delegation ?? null,
            } : null} />
            {tab === 'outstanding' && notSent.map(a => (
              <p key={a.id} className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: 'var(--font-brand), sans-serif', fontSize: 14.5, lineHeight: 1.5, color: '#1C1410' }}>
                Your {roleLabel(a.role)} application is not sent yet. It goes to the organizers once its ticket is paid.{' '}
                <Link href={`/conferences/${slug}/apply/finish?role=${encodeURIComponent(a.role)}&app=${a.id}`} style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3, color: 'inherit' }}>
                  Finish it
                </Link>
              </p>
            ))}
            {!canPay && <PaymentsNotSetUp contactEmail={c.contact_email} />}
            {heldInvoiceIds.size > 0 && (
              <p role="status" className="[overflow-wrap:anywhere]" style={{ margin: 0, padding: '12px 16px', borderRadius: 14, fontFamily: 'var(--font-brand), sans-serif', fontSize: 14, lineHeight: 1.5, color: '#1C1410', backgroundColor: 'color-mix(in srgb, var(--gv-accent) 16%, transparent)', border: '1px solid color-mix(in srgb, var(--gv-accent) 36%, transparent)' }}>
                You applied for more than one role here. You can pay once the organisers accept you for one of them.
              </p>
            )}
          </div>

          {/* Each tab is ONE wrapper: below 1024px .gv-pay-mid is display:contents, and a
              sticky PayBar that became its own grid item could not stick (its grid
              area is only as tall as itself). */}
          {tab === 'outstanding' ? (
            <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
              <ItemList
                items={outstandingItems}
                groups={payGroups}
                plans={plans}
                ticketFloor={leaderMe && cover ? {
                  tickets: overview.delegation?.find(d => d.society_id === leaderMe.society_id)?.delegate_tickets ?? 0,
                  delegates: cover.members.length,
                } : null}
                onReceipt={setReceiptKey}
                onRemove={onRemove}
                locked={lockedMap}
                onLock={openLock}
                onViewProof={(path) => { void viewProof(path); }}
                // Codes are a step of the pay flow now (prompt 82): only the voucher already on the ticket shows.
                below={(it) => (it.kind === 'role_fee' && it.owner_is_me && discount > 0 && (it.state === 'unpaid' || it.state === 'rejected'))
                  ? <p className="gv-pay-sub" style={{ color: GREEN, fontWeight: 700 }}>Voucher applied: {money(discount, it.currency)} off</p>
                  : null}
                special={specialItems}
                conferenceName={specialName}
              />
              {/* Started payments are not completed (owner, Christian, 2 Dec 2026): they sit here, before the sticky PayBar. */}
              {canPay && (manual || hasWays) && started && (
                <StartedPayments
                  payments={started.payments}
                  special={specialItems}
                  conferenceName={specialName}
                  highlight={highlight}
                  wayFor={hasWays ? (p) => {
                    const w = wayById(p.payment_way_id);
                    if (w) return { label: labelFor(w.manual_kind, w.payment_url), inPerson: w.manual_kind === 'in_person' };
                    return p.payment_way_id ? { label: null, inPerson: false } : null;
                  } : undefined}
                  onViewProof={(path) => { void viewProof(path); }}
                  onChanged={reload}
                  methodName={(p) => {
                    const w = wayById(p.payment_way_id);
                    if (w) return w.name?.trim() || PAYMENT_WAY_KIND_WORD[w.manual_kind] || null;
                    if (p.payment_way_id) return p.payment_way_name ?? null;
                    return c.main_name?.trim() || (p.payment_way_kind ? PAYMENT_WAY_KIND_WORD[p.payment_way_kind] : null) || (c.manual_kind ? PAYMENT_WAY_KIND_WORD[c.manual_kind] : null) || null;
                  }}
                  onReplace={(p) => setManualPop({ batchId: p.batch_id, totalCents: p.total_cents, currency: p.currency, mode: 'replace', noProofYet: !p.proof_path, wayId: p.payment_way_id ?? null })}
                  inPerson={kind === 'in_person'}
                  onRestart={(p) => setManualPop({
                    batchId: p.batch_id, totalCents: p.total_cents, currency: p.currency, mode: 'resubmit',
                    reason: p.review_note, itemIds: p.items.map(i => i.invoice_id), wayId: p.payment_way_id ?? null,
                  })}
                />
              )}
              {payGroups.length > 0 && (
                <PayBar
                  totalLabel={toPayLabel}
                  onPay={() => { setNotice(''); setFlow('pay'); }}
                  onInvoice={docsReady && myDocs ? () => { setNotice(''); setMakeDoc({ preset: null, invoiceOnly: true }); } : undefined}
                  lockedSlug={canPay ? undefined : slug}
                  busy={startBusy}
                  notice={notice}
                  extra={canPay ? uploadProofButton : undefined}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-5" style={{ minWidth: 0 }}>
              {overview.payments.length === 0 ? (
                // Nothing paid yet (prompt 82): one centred card instead of a bare page.
                <div className="gv-pay-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center', padding: '32px 20px' }}>
                  <CircleCheck size={32} strokeWidth={1.5} aria-hidden style={{ color: INK }} />
                  <p style={{ margin: 0, fontSize: 18, fontWeight: 800, color: INK }}>Nothing Paid Yet</p>
                  <p style={{ margin: 0, fontSize: 14.5, color: INK_SOFT }}>Payments you finish show here with their receipts.</p>
                </div>
              ) : (
                <ReceiptsList payments={overview.payments} itemsById={itemsById} onOpen={key => { setReceiptPdfErr(''); setReceiptKey(key); }} />
              )}
              {notCharged.length > 0 && (
                <section aria-labelledby="gv-pay-notcharged">
                  <p className="gv-pay-sect" id="gv-pay-notcharged">Not Charged</p>
                  <ItemList items={notCharged} grouped onReceipt={setReceiptKey} onRemove={onRemove} />
                </section>
              )}
              {refundClosed.length > 0 && (
                <section aria-labelledby="gv-pay-refunded">
                  <p className="gv-pay-sect" id="gv-pay-refunded">Refunded</p>
                  <ItemList items={refundClosed} grouped onReceipt={setReceiptKey} onRemove={onRemove}
                    onNotReceived={setNotReceived} onViewProof={(path) => { void viewProof(path); }} />
                </section>
              )}
            </div>
          )}
          {/* Documents are their own block (prompt 82): on phones they come after the side cards. */}
          {tab === 'completed' && docsReady && myDocs && (
            <div className="gv-pay-after flex flex-col gap-5" style={{ minWidth: 0 }}>
                <DocumentsSection
                  docs={myDocs.documents}
                  canMake={overview.payments.length > 0 || openForInvoice.length > 0}
                  onMake={() => setMakeDoc({ preset: null })}
                  onOpen={setViewDoc}
                  onDownload={id => { setDocListErr(''); void downloadDoc(id, setDocListErr); }}
                  downloading={docBusy}
                  downloaded={docDone}
                  error={docListErr}
                />
            </div>
          )}
        </div>

        {primary && (
          <div className="gv-pay-side" style={{ minWidth: 0 }}>
          <ActionsColumn
            conference={conference}
            aidOpen={c.aid_open}
            primaryAppId={primary.application_id}
            leader={leaderMe ? { id: leaderMe.application_id, society_id: leaderMe.society_id as string, role: leaderMe.role } : null}
            addons={addons}
            addonInvoices={addonInvoices}
            delegateConfig={roleCfg('delegate')}
            advisorConfig={roleCfg('faculty-advisor')}
            delegateOpen={!!roleCfg('delegate')?.is_enabled}
            advisorOpen={!!roleCfg('faculty-advisor')?.is_enabled}
            aidRequest={aidRequest}
            currency={c.currency}
            onChanged={reload}
            onAidSubmitted={reload}
            delegation={overview.delegation}
            moneyKey={overview}
            owesSomething={items.some(i => i.owner_is_me && i.payable && i.due_cents > 0)}
          />
          </div>
        )}
      </div>

      {flow && payGroups.length > 0 && (
        <PayFlowPopup
          mode={flow}
          groups={payGroups}
          special={specialItems}
          conferenceName={specialName}
          codes={codesOn && canPay}
          leaderSocietyId={leaderMe?.society_id ?? null}
          cover={leaderMe ? cover : null}
          onCoverSaved={setCover}
          methods={{
            show: hasWays,
            mainName: c.main_name,
            mainKind: c.method === 'stripe' ? KIND_LABEL.card : KIND_LABEL[c.manual_kind ?? 'link'],
            showMain: flow === 'pay' || manual,
            ways,
          }}
          cardMain={c.method === 'stripe'}
          busy={startBusy}
          onClose={() => { setFlow(null); reload(); }}
          onInvoice={(ids) => { setFlow(null); setMakeDoc({ preset: null, invoiceIds: ids }); }}
          onStart={onStart}
          payment={{
            conferenceId: c.id,
            conferenceName: c.full_name,
            slug,
            confFor: (wayId) => confFor(wayById(wayId)),
            onCardSettled: () => { setFlow(null); setFlowIds([]); reload(); },
            onCardWaiting: () => { setFlow(null); setReturnWait(true); },
            onManualDone: (batchId) => {
              setFlow(null);
              setFlowIds([]);
              setTab('outstanding');
              setHighlight(batchId);
              setTimeout(() => setHighlight(h => (h === batchId ? null : h)), 3500);
              reload();
            },
            onCancelled: () => { /* nothing is held: the flow re-reads when it closes */ },
          }}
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
          reason={manualPop.reason}
          askWithoutProof={manualPop.askWithout}
          noProofYet={manualPop.noProofYet}
          onStartNew={manualPop.itemIds ? () => {
            // The old flow: a new payment for this payment's items that can still be paid.
            const ids = (manualPop.itemIds ?? []).filter(id => {
              const it = itemsById.get(id);
              return !!it && (it.state === 'unpaid' || it.state === 'rejected' || it.state === 'refunded') && it.due_cents > 0;
            });
            const way = wayById(manualPop.wayId);
            setManualPop(null);
            if (ids.length === 0) { setNotice('These items no longer need paying'); reload(); }
            // Its method was removed meanwhile: pick another one.
            else if (manualPop.wayId && !way && hasWays) { setPickErr(''); setPickPop({ mode: 'upload', ids, code: null }); }
            else void startManual(ids, 'upload', null, way);
          } : undefined}
          onClose={() => { setManualPop(null); reload(); }}
          onDone={() => {
            const id = manualPop.batchId;
            setManualPop(null);
            setTab('outstanding');
            if (id) { setHighlight(id); setTimeout(() => setHighlight(h => (h === id ? null : h)), 3500); }
            reload();
          }}
        />
      )}
      {pickPop && (
        <PaymentMethodPicker
          mainName={c.main_name}
          mainKind={c.method === 'stripe' ? KIND_LABEL.card : KIND_LABEL[c.manual_kind ?? 'link']}
          showMain={pickPop.mode === 'pay' || manual}
          ways={ways}
          busy={startBusy}
          error={pickErr}
          onPickMain={pickMain}
          onPickWay={pickWay}
          onClose={() => { setPickPop(null); setPickErr(''); }}
        />
      )}
      {howOpen && <HowItWorksPopup onClose={() => setHowOpen(false)} />}
      {lockFor && (
        <LockPopup
          mine={lockFor.mine}
          onClose={() => setLockFor(null)}
          onGo={() => {
            const id = lockFor.batchId;
            setLockFor(null);
            setTab('outstanding');
            setHighlight(id);
            setTimeout(() => setHighlight(h => (h === id ? null : h)), 3500);
          }}
        />
      )}
      {refundAsk && refundAsk.items.length > 0 && (
        <RefundRequestPopup items={refundAsk.items} preselect={refundAsk.items.map(i => i.invoice_id)} onClose={() => setRefundAsk(null)} onDone={() => { setRefundAsk(null); reload(); }} />
      )}
      {notReceived && (
        <NotReceivedPopup items={notReceived} onClose={() => setNotReceived(null)} onDone={() => { setNotReceived(null); reload(); }} />
      )}

      {receipt && (
        <ReceiptPopup
          payment={receipt}
          conferenceName={c.full_name}
          onClose={() => setReceiptKey(null)}
          pdf={docsReady ? { busy: docBusy, done: docDone, error: receiptPdfErr, onDownload: receiptPdf, onRefund: refundPdf } : null}
          itemsById={itemsById}
          special={specialItems}
          specialConferenceName={specialName}
          onRequestRefund={(list) => { setReceiptKey(null); setRefundAsk({ items: list }); }}
          onNotReceived={(list) => { setReceiptKey(null); setNotReceived(list); }}
        />
      )}
      {viewDoc && <style>{PAYDOCS_CSS}</style>}
      {makeDoc && docsReady && myDocs && (
        <MakeDocPopup
          conferenceId={c.id}
          payments={overview.payments}
          openItems={openForInvoice}
          billing={myDocs.billing}
          suggestion={myDocs.billing_suggestion}
          preset={makeDoc.preset}
          invoiceIds={makeDoc.invoiceIds}
          invoiceOnly={makeDoc.invoiceOnly}
          onClose={() => setMakeDoc(null)}
          onMade={() => setDocsAttempt(a => a + 1)}
        />
      )}
      {viewDoc && <DocViewPopup documentId={viewDoc} onClose={closeViewDoc} />}
    </Frame>
  );
}

function Frame({ theme, slug, children }: { theme: PayConference['theme'] | undefined; slug: string; children: React.ReactNode }) {
  return (
    <div className="gv-pay min-h-screen flex flex-col" style={{ ...themeCssVars(theme ?? {}), backgroundColor: 'var(--gv-bg)' }}>
      <style>{PAY_CSS}</style>
      <SiteNav />
      <div className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 pt-8 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
        <Link href={`/conferences/${slug}/role`} className="gv-pay-link gv-pay-back" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 6, fontSize: 13.5 }}>
          <ArrowLeft size={15} strokeWidth={2.4} aria-hidden /> Back to conference
        </Link>
        {children}
      </div>
    </div>
  );
}
