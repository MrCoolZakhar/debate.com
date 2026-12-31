'use client';

// PersonPopup — one person's whole money record (prompt 93), read from
// financials_person: what they owe, every payment as a receipt, what was
// waived or covered, every ledger line and the audit history. Every action
// (mark paid, mark unpaid, refund) re-reads this person AND the list behind;
// nothing on screen is patched by hand.
//
// Pop-ups never stack (prompt 76): Mark as paid, Mark as unpaid, Refund, the
// invoice details and an opened document are steps drawn INSIDE this drawer,
// each with Back to the person; closing the drawer closes them all.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, Clock, CreditCard, ExternalLink, Hourglass, Landmark, Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { PurchaseShell } from '@/components/purchase/purchaseKit';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { friendlyError } from '@/lib/friendlyError';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { InfoHint } from '@/components/HoverHint';
import { askFor, checkRoleSwap } from '../../applications/roleSwap';
import { otherLiveApplications, type PersonApp } from '../../applications/alsoApplied';
import { aidLeftLabel, useAidPool } from '@/lib/aidPool';
import { cents, signedProofUrl, type RefundItem } from '../financialsApi';
import { READ_ONLY_LINE, formatDate } from '../dashboardKit';
import MarkPaidDialog from '../MarkPaidDialog';
import MarkUnpaidDialog, { type UnpaidCover } from '../MarkUnpaidDialog';
import RefundDialog from '../RefundDialog';
import StepBack from '../StepBack';
import DocumentEditor from '../receipts/DocumentEditor';
import { DOCS_CSS } from '../receipts/docsKit';
import InvoiceDetailsPopup from '../receipts/InvoiceDetailsPopup';
import { createDocument, readDocuments, readInvoiceSettings, type DocumentRow, type InvoiceSettings } from '../receipts/documentsApi';
import { chargeDate, chargeWhen, isCoveredItem, itemName, notAcceptedYet, readCoveringLeaders, readPerson, roleWord, type AuditRow, type PersonDetail, type PersonInvoice, type PersonPayment } from './invoicesApi';
import { compareMoneyItems, displayName, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import CountStepper from '@/components/money/CountStepper';

const SOFT_GREEN = '#2A5A3C';
const DANGER = '#8B2020';
const INK_SOFT = '#5A5046';
/** The drawer's small outline buttons (prompt 93): Refund, Mark unpaid, Mark this payment unpaid. */
const SMALL_BTN: React.CSSProperties = { minHeight: 32, padding: '4px 12px', fontSize: 13 };
const TICKET_KINDS = new Set(['pledge_spot', 'advisor_spot']);

const AUDIT_WORDS: Record<string, string> = {
  payment_recorded: 'Payment recorded',
  payment_changed: 'Payment changed',
  invoice_created: 'Item added',
  invoice_deleted: 'Item removed',
  application_money_changed: 'Payment status changed',
  pool_changed: 'Delegation tickets changed',
};

function sentence(s: string): string {
  const t = s.replace(/_/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function str(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
}

function auditWords(a: AuditRow): string {
  if (a.action === 'invoice_status_changed') {
    const from = str(a.old?.status), to = str(a.new?.status);
    return from && to ? `Status changed from ${from} to ${to}` : 'Status changed';
  }
  if (a.action === 'invoice_amount_changed') {
    const cur = a.currency ?? 'USD';
    const num = (o: Record<string, unknown> | null) => {
      const v = o?.amount_cents ?? o?.amount;
      return typeof v === 'number' ? cents(v, cur) : str(v);
    };
    const from = num(a.old), to = num(a.new);
    return from && to ? `Price changed from ${from} to ${to}` : 'Price changed';
  }
  return AUDIT_WORDS[a.action] ?? sentence(a.action);
}

function methodWords(method: string | null, type: string): string {
  if (method === 'stripe') return type === 'refund' ? 'Card refund' : 'Card';
  if (type === 'manual_proof') return 'Proof';
  if (type === 'refund') return 'Refund';
  if (method === 'manual') return 'Manual';
  return method ? sentence(method) : sentence(type);
}

function howWords(p: PersonPayment): string {
  if (p.how === 'card') return 'Card';
  if (p.how === 'proof') return 'Proof approved';
  return p.by ? `Marked paid by ${p.by}` : 'Marked paid';
}

function waivedReason(i: PersonInvoice): string {
  if (/^covered by/i.test(i.label)) return displayName(i.label);
  if (i.aid_cents > 0) return 'Financial aid';
  return 'Fee waived';
}

type Sub =
  | { kind: 'paid'; ids: string[]; total: number; currency: string }
  | { kind: 'unpaid'; ids: string[]; label: string; title?: string; body?: string }
  | { kind: 'refund'; items: RefundItem[]; currency: string; countable?: boolean; startCount?: number }
  /** The invoice details form; once saved, the invoice for these items is made (prompt 76). */
  | { kind: 'details'; invoiceIds: string[] }
  | { kind: 'doc'; id: string };

/** History events shown at a time (prompt 76): the fold's count is what it lists, never the read's cap. */
const AUDIT_STEP = 50;

/** "for {name}" only when every item of a group is for the same person (prompt 68). */
function sharedFor(items: { for_name?: string | null }[]): string | null {
  const first = items[0]?.for_name ?? null;
  return first && items.every(i => (i.for_name ?? null) === first) ? first : null;
}

export default function PersonPopup({ applicationId, conferenceId, readOnly, onClose, onChanged }: {
  applicationId: string;
  conferenceId: string;
  /** Kept for the page; invoice details now open inside the drawer (prompt 76). */
  slug?: string;
  readOnly: boolean;
  onClose: () => void;
  /** Re-read the list behind after any landed action. */
  onChanged: () => void;
}) {
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [err, setErr] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [sub, setSub] = useState<Sub | null>(null);
  // Paid items ticked inside the open payment, for "Mark unpaid (n)" (prompt 105).
  const [paidTicks, setPaidTicks] = useState<Set<string>>(() => new Set());
  // How many of a grouped row ("Delegate Ticket x 8") an action takes, by group key (prompt 68).
  // Missing = the whole group. The first k items of the group are the ones sent.
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [proofErr, setProofErr] = useState('');
  // "Make an invoice" for the ticked open items (prompt 98).
  const [invBusy, setInvBusy] = useState(false);
  const [invErr, setInvErr] = useState<{ text: string; noSettings?: boolean } | null>(null);
  const invBusyRef = useRef(false);
  // This person's invoices and receipts (prompt 76), from the documents page's own read.
  const [docs, setDocs] = useState<DocumentRow[] | null>(null);
  const [docsAttempt, setDocsAttempt] = useState(0);
  // The invoice details for the Add invoice details step; null while it is read.
  const [invSettings, setInvSettings] = useState<InvoiceSettings | null>(null);
  const [invSettingsErr, setInvSettingsErr] = useState('');
  const [auditShown, setAuditShown] = useState(AUDIT_STEP);
  // Receipts live on their own page (prompt 89); this drawer lists invoices only.
  const { conference } = useManage();
  const receiptsHref = `/manage/${conference?.slug ?? ''}/financials/receipts`;
  const invoiceDocs = (docs ?? []).filter(d => d.kind === 'invoice');
  const hasReceipts = (docs ?? []).some(d => d.kind === 'receipt' || d.kind === 'refund');
  // One pool of aid per person (prompt 127), read again after every re-read of
  // this person. Shown in the aid's own (conference) currency, like every
  // amount on this card: the display-currency picker never converts it.
  const aidPool = useAidPool(applicationId, detail);

  useEffect(() => {
    let alive = true;
    readPerson(applicationId)
      .then(d => { if (!alive) return; setDetail(d); setErr(''); setTicked(new Set()); setPaidTicks(new Set()); setCounts({}); })
      .catch(e => { if (alive) setErr(friendlyError(e, 'This person could not be read. Try again in a moment.')); });
    return () => { alive = false; };
  }, [applicationId, attempt]);

  useEffect(() => {
    let alive = true;
    readDocuments(conferenceId)
      .then(all => { if (alive) setDocs(all.filter(d => d.application_id === applicationId)); })
      .catch(() => { if (alive) setDocs(prev => prev ?? []); });
    return () => { alive = false; };
  }, [conferenceId, applicationId, docsAttempt]);

  // After a landed write: back to the person, read again in place (the old record stays on screen meanwhile).
  const reread = useCallback(() => { setAttempt(a => a + 1); setDocsAttempt(a => a + 1); onChanged(); }, [onChanged]);

  const p = detail?.person;
  const invoices = detail?.invoices ?? [];
  const byId = new Map(invoices.map(i => [i.invoice_id, i]));
  const role = p?.role ?? '';
  // One name per product (prompt 76, note 5): never a raw kind, and a leader's own ticket at the
  // delegation's Delegate Ticket price is a Delegate Ticket, so the two are one row. Only a Head
  // Delegate Ticket at a different price keeps its own row.
  const delegatePrices = new Set(invoices.filter(i => itemName(i.label, i.kind, role) === 'Delegate Ticket' && i.kind !== 'role_fee').map(i => i.amount_cents));
  const nameOf = (i: { label: string; kind?: string | null; invoice_id?: string }): string => {
    const inv = i.invoice_id ? byId.get(i.invoice_id) : undefined;
    const kind = inv?.kind ?? i.kind ?? null;
    const name = displayName(itemName(inv?.label ?? i.label, kind, role));
    if (kind === 'role_fee' && name === 'Head Delegate Ticket' && inv && delegatePrices.has(inv.amount_cents)) return 'Delegate Ticket';
    return name;
  };
  // Covered by a delegation ticket (prompt 76): their own ticket is a waived "Covered by" item.
  // The delegation has paid for them once their application reads paid.
  const covered = invoices.some(isCoveredItem) ? (p?.payment_status === 'paid' ? 'paid' : 'owed') : null;
  // Whose ticket covers them (prompt 88): the delegation's leaders who pledged that kind of ticket.
  const coverSociety = covered ? (p?.society_id ?? null) : null;
  const coverForAdvisor = role === 'faculty-advisor';
  const [coverLeaders, setCoverLeaders] = useState<{ key: string; names: string[] | null } | null>(null);
  useEffect(() => {
    if (!coverSociety) return;
    let alive = true;
    const key = `${coverSociety}|${coverForAdvisor}`;
    void readCoveringLeaders(coverSociety, conferenceId, coverForAdvisor).then(names => { if (alive) setCoverLeaders({ key, names }); });
    return () => { alive = false; };
  }, [coverSociety, coverForAdvisor, conferenceId, attempt]);
  const leaderNames = coverLeaders && coverLeaders.key === `${coverSociety}|${coverForAdvisor}` ? coverLeaders.names : null;
  const coveredLine = !leaderNames || leaderNames.length === 0 ? 'Covered by a delegation ticket'
    : leaderNames.length === 1 ? `Covered by ${leaderNames[0]}'s delegation ticket`
    : `Covered by ${p?.delegation?.trim() || 'their delegation'}'s delegation tickets`;
  // Holds another role here (prompt 93): the same check Mark paid runs, read before anything is pressed.
  const checkApp = p && notAcceptedYet(p.app_status) ? p.application_id : null;
  const [holdsOther, setHoldsOther] = useState<{ app: string; holds: boolean } | null>(null);
  useEffect(() => {
    if (!checkApp) return;
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!c) return;
        const check = await checkRoleSwap(c, checkApp);
        if (alive) setHoldsOther({ app: checkApp, holds: askFor(check) !== null });
      } catch { /* unknown: Mark paid still refuses it with the same sentence */ }
    })();
    return () => { alive = false; };
  }, [checkApp, attempt]);
  const blockedRole = !!checkApp && holdsOther?.app === checkApp && holdsOther.holds;
  // Their other applications still under review here (prompt 98): marking paid accepts this one and
  // withdraws those, so the line names them, the same way the Applications page's alsoApplied does.
  const [withdraws, setWithdraws] = useState<{ app: string; roles: string[] } | null>(null);
  useEffect(() => {
    if (!checkApp) return;
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!c) return;
        const cols = 'id, user_id, invited_email, role, status';
        const me = await c.from('applications').select(cols).eq('id', checkApp).maybeSingle();
        if (me.error || !me.data) return;
        const all = await c.from('applications').select(cols).eq('conference_id', conferenceId);
        if (all.error || !all.data) return;
        const roles = otherLiveApplications(me.data as PersonApp, all.data as PersonApp[])
          .filter(o => o.status === 'submitted' || o.status === 'payment_pending')
          .map(o => o.role.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
        if (alive) setWithdraws({ app: checkApp, roles });
      } catch { /* unknown: the plain line shows */ }
    })();
    return () => { alive = false; };
  }, [checkApp, conferenceId, attempt]);
  const withdrawRoles = withdraws && withdraws.app === checkApp ? withdraws.roles : [];
  const withdrawWords = withdrawRoles.length === 0 ? ''
    : ` and withdraws their ${withdrawRoles.length === 1 ? withdrawRoles[0]
      : `${withdrawRoles.slice(0, -1).join(', ')} and ${withdrawRoles[withdrawRoles.length - 1]}`} application${withdrawRoles.length === 1 ? '' : 's'}`;
  // The Delegate and Advisor Tickets among some items, for the Mark unpaid line (prompt 93).
  const unpaidCover = (ids: string[]): UnpaidCover | null => {
    const kinds = ids.map(id => byId.get(id)?.kind ?? '');
    const delegateTickets = kinds.filter(k => k === 'pledge_spot').length;
    const advisorTickets = kinds.filter(k => k === 'advisor_spot').length;
    if (!p?.society_id || delegateTickets + advisorTickets === 0) return null;
    return { societyId: p.society_id, delegation: p.delegation?.trim() || 'the delegation', delegateTickets, advisorTickets };
  };
  const currency = invoices[0]?.currency ?? detail?.payments[0]?.currency ?? 'USD';
  const aidLeft = aidLeftLabel(aidPool, (c, cur) => cents(c, cur || currency));
  // Tickets are never numbered (prompt 68): items with the same name, price and state are one row "{name} x {N}".
  const outstanding = invoices.filter(i => i.status !== 'waived' && (i.due_cents > 0 || i.status === 'open' || i.status === 'partial')).sort(compareMoneyItems);
  const outGroups = groupMoneyItems(outstanding, {
    labelOf: nameOf,
    amountOf: i => i.due_cents,
    // Price kept items keep their own row (prompt 93), so the tag sits only on them.
    stateOf: i => `${i.in_review ? 'review' : i.in_started_payment ? 'started' : i.scheduled ? 'scheduled' : 'open'}${i.price_locked ? '|kept' : ''}`,
  });
  const waived = invoices.filter(i => i.status === 'waived' || i.aid_cents > 0).sort(compareMoneyItems);
  const waivedGroups = groupMoneyItems(waived, {
    labelOf: i => (isCoveredItem(i) ? displayName(i.label) : nameOf(i)),
    amountOf: i => i.status === 'waived' ? i.amount_cents : i.aid_cents,
    stateOf: i => waivedReason(i),
  });
  const countOf = (key: string, max: number) => Math.max(1, Math.min(max, counts[key] ?? max));
  const owed = outstanding.reduce((s, i) => s + i.due_cents, 0);
  // A Mark unpaid undoes a record and moves no money, so it is never shown as a refund (prompt 105).
  const returned = (detail?.payments ?? []).reduce((s, x) => s + (x.returned_cents || 0), 0);
  const refunded = (detail?.payments ?? []).reduce((s, x) => s + (x.refunded_cents || 0), 0);
  const paid = (detail?.payments ?? []).reduce((s, x) => s + x.total_cents, 0) - returned;
  // A payment whose money was all marked unpaid leaves Paid (prompt 93); it stays in All Transactions and History.
  const shownPayments = (detail?.payments ?? []).filter(x => !((x.undone_cents ?? 0) > 0 && (x.undone_cents ?? 0) >= x.total_cents));
  const tickedLines = outstanding.filter(i => ticked.has(i.invoice_id));
  const tickedTotal = tickedLines.reduce((s, i) => s + i.due_cents, 0);

  const makeInvoice = async () => {
    if (invBusyRef.current || tickedLines.length === 0) return;
    invBusyRef.current = true; setInvBusy(true); setInvErr(null);
    const r = await createDocument(conferenceId, 'invoice', applicationId, null, tickedLines.map(i => i.invoice_id));
    invBusyRef.current = false; setInvBusy(false);
    if (!r.ok) {
      setInvErr(r.code === 'no_settings' ? { text: 'Add your invoice details first. They go at the top of every invoice', noSettings: true } : { text: r.error });
      return;
    }
    setDocsAttempt(a => a + 1);
    setSub({ kind: 'doc', id: r.data.document_id });
  };

  // Add invoice details inside the drawer (prompt 76): the form is a step with Back, and once it is
  // saved the invoice for the items ticked when it opened is made at once, with the same call.
  const openDetails = () => {
    const ids = tickedLines.map(i => i.invoice_id);
    setInvSettings(null); setInvSettingsErr('');
    setSub({ kind: 'details', invoiceIds: ids });
    readInvoiceSettings(conferenceId)
      .then(setInvSettings)
      .catch(e => setInvSettingsErr(friendlyError(e, 'Your invoice details could not be read. Try again in a moment.')));
  };

  const afterDetails = async (ids: string[]) => {
    setSub(null);
    setInvErr(null);
    if (ids.length === 0 || invBusyRef.current) return;
    invBusyRef.current = true; setInvBusy(true);
    const r = await createDocument(conferenceId, 'invoice', applicationId, null, ids);
    invBusyRef.current = false; setInvBusy(false);
    if (!r.ok) { setInvErr({ text: r.error }); return; }
    setTicked(new Set());
    setDocsAttempt(a => a + 1);
  };

  const viewProof = async (path: string) => {
    setProofErr('');
    // Open the tab inside the click, then point it at the signed link, so the browser never blocks it.
    const w = window.open('', '_blank');
    if (w) w.opener = null;
    const url = await signedProofUrl(path);
    if (!url) { w?.close(); setProofErr('The proof could not be opened. Try again in a moment.'); return; }
    if (w) w.location.href = url; else window.open(url, '_blank', 'noopener');
  };

  const back = () => setSub(null);
  // Closing the drawer from a step closes everything; the list behind is read again in case the step wrote.
  const closeAll = () => { if (sub) onChanged(); onClose(); };
  const studio = sub?.kind === 'details' || sub?.kind === 'doc';
  // Doc ids from "Make an invoice" open as the document step too.
  const docStep = sub?.kind === 'doc' ? sub.id : null;

  const step = !sub ? null
    : sub.kind === 'paid' ? (
      <MarkPaidDialog
        inline
        conferenceId={conferenceId}
        invoiceIds={sub.ids}
        totalLabel={cents(sub.total, sub.currency)}
        onClose={back}
        onDone={() => { setSub(null); reread(); }}
        acceptFirst={p && notAcceptedYet(p.app_status) ? { appId: p.application_id, name: p.name, role: p.role, societyId: p.society_id ?? null } : null}
      />
    ) : sub.kind === 'unpaid' ? (
      <MarkUnpaidDialog
        inline
        invoiceIds={sub.ids}
        cover={unpaidCover(sub.ids)}
        payerName={p?.name ?? null}
        title={sub.title ?? 'Mark as Unpaid?'}
        body={sub.body ?? `${sub.label} goes back to owed, and the manual payment on it is taken off the record.`}
        onClose={back}
        onDone={() => { setSub(null); reread(); }}
      />
    ) : sub.kind === 'refund' ? (
      <RefundDialog
        inline
        items={sub.items}
        countable={sub.countable}
        startCount={sub.startCount}
        ticketIds={sub.items.filter(x => TICKET_KINDS.has(byId.get(x.invoice_id)?.kind ?? '')).map(x => x.invoice_id)}
        leaderName={p?.name ?? null}
        currency={sub.currency}
        conferenceId={conferenceId}
        onClose={back}
        onDone={() => { setSub(null); reread(); }}
      />
    ) : sub.kind === 'details' ? (
      invSettings ? (
        <InvoiceDetailsPopup
          inline
          conferenceId={conferenceId}
          initial={invSettings}
          readOnly={readOnly}
          onClose={back}
          onSaved={() => { void afterDetails(sub.invoiceIds); }}
        />
      ) : (
        <div className="gv-md-left" style={{ paddingBottom: 30 }}>
          <StepBack onBack={back} />
          {invSettingsErr
            ? <p className="gv-st-err" role="alert">{invSettingsErr} <button type="button" className="gv-st-link" onClick={openDetails}>Try again</button></p>
            : <p className="gv-st-quiet" aria-live="polite">Reading your invoice details</p>}
        </div>
      )
    ) : docStep ? (
      <DocumentEditor inline documentId={docStep} payerName={p?.name ?? null} readOnly={readOnly}
        onClose={() => { setSub(null); setDocsAttempt(a => a + 1); }} onChanged={() => setDocsAttempt(a => a + 1)} />
    ) : null;

  return (
    <>
      <style>{DOCS_CSS}</style>
      <PurchaseShell tone="light" label={sub ? stepLabel(sub) : p ? `${p.name}: payments` : 'Payments'} onClose={closeAll}
        panelClass={studio ? 'gv-md-studio' : 'gv-fd-wide'} testId="financials-person">
        {step ?? (
        <div className="gv-fd-pop">
          {!detail && !err && <p className="gv-st-quiet" aria-live="polite">Reading their payments</p>}
          {err && (
            <p className="gv-st-err" role="alert">
              {err} <button type="button" className="gv-st-link" onClick={() => { setErr(''); setAttempt(a => a + 1); }}>Try again</button>
            </p>
          )}
          {detail && p && (
            <>
              {/* Header */}
              <div className="flex items-start justify-between gap-5 flex-wrap" style={{ paddingRight: 40 }}>
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <h2 className="gv-fd-pop-title" style={{ paddingRight: 0, overflowWrap: 'anywhere' }}>{p.name}</h2>
                  {p.email && <p className="gv-fd-note" style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{p.email}</p>}
                  <p className="gv-fd-note" style={{ marginTop: 2, overflowWrap: 'anywhere' }}>
                    {[roleWord(p.role), p.delegation].filter(Boolean).join(' · ')}
                    {!p.claimed ? ' · Not claimed yet' : ''}
                  </p>
                </div>
                <div className="flex items-start gap-6 flex-wrap">
                  {/* Covered by a delegation ticket (prompt 76): who owes it, never "Nothing owed". */}
                  {owed === 0 && covered ? (
                    <div>
                      <Num label="Their ticket" value={covered === 'paid' ? 'Paid by delegation' : 'Delegation owes ticket'} tone={covered === 'paid' ? 'green' : 'word'} />
                      <p className="gv-fd-note" style={{ marginTop: 4, overflowWrap: 'anywhere' }}>{coveredLine}</p>
                    </div>
                  ) : (
                    <Num label={notAcceptedYet(p.app_status) ? 'Not accepted yet' : 'Outstanding'} value={owed > 0 ? cents(owed, currency) : 'Nothing owed'} tone={owed > 0 ? 'ink' : 'green'} />
                  )}
                  <Num label="Paid" value={cents(paid, currency)} tone="forest" />
                  {refunded > 0 && <Num label="Refunded" value={cents(refunded, currency)} tone="ink" />}
                </div>
              </div>

              {aidLeft && (
                <div style={{ padding: '12px 16px', borderRadius: 16, background: 'rgba(31,122,77,0.07)', boxShadow: 'inset 0 0 0 1.5px rgba(31,122,77,0.22)' }}>
                  <p style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: '#1C1410', fontVariantNumeric: 'tabular-nums' }}>{aidLeft}</p>
                  <p className="gv-fd-note" style={{ marginTop: 2 }}>Used by itself on anything they add</p>
                </div>
              )}

              {readOnly && <p className="gv-fd-note">{READ_ONLY_LINE}</p>}

              {/* Outstanding */}
              {outstanding.length > 0 && (
                <section aria-labelledby="gv-pp-out">
                  <p className="gv-fd-sect" id="gv-pp-out">Outstanding</p>
                  <div className="gv-fd-rows">
                    {outGroups.map(g => {
                      // One row per group (prompt 68): the checkbox ticks the first k of its items (k = the stepper, else all).
                      const i = g.items[0];
                      const locked = i.in_review;
                      const ids = g.items.map(x => x.invoice_id);
                      const k = countOf(`out:${g.key}`, g.count);
                      const anyTicked = ids.some(id => ticked.has(id));
                      const tickFirst = (n: number) => {
                        const next = new Set(ticked);
                        ids.forEach((id, idx) => { if (idx < n) next.add(id); else next.delete(id); });
                        setTicked(next);
                      };
                      const forName = sharedFor(g.items);
                      return (
                        <label key={g.key} className="gv-fd-check" style={{ cursor: readOnly || locked ? 'default' : 'pointer', alignItems: 'center' }}
                          title={locked ? 'Review its proof in Things to do' : undefined}>
                          {!readOnly && (
                            <input type="checkbox" checked={anyTicked} disabled={locked}
                              aria-label={`Select ${groupLabel(g)}`}
                              onChange={e => { if (e.target.checked) tickFirst(k); else tickFirst(0); }} />
                          )}
                          <span className="gv-fd-row-label" style={{ flex: 1 }}>
                            <span style={{ fontWeight: 700 }}>{groupLabel(g)}</span>
                            {i.price_locked && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 8, verticalAlign: '1px', padding: '1px 8px', borderRadius: 999, background: 'rgba(27,56,40,0.07)', fontSize: 12, fontWeight: 600, color: INK_SOFT }}>
                                Price kept
                                <InfoHint label="About Price kept" text={`A payment was recorded at this price, so it stays at ${cents(i.amount_cents, i.currency)}.`} />
                              </span>
                            )}
                            {forName && <small>for {forName}</small>}
                            {i.in_review && <small style={{ color: '#B6871F', display: 'flex', alignItems: 'center', gap: 4 }}><Hourglass size={12} strokeWidth={2.4} aria-hidden /> In review</small>}
                            {!i.in_review && i.in_started_payment && <small style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={12} strokeWidth={2.4} aria-hidden /> Waiting for their proof</small>}
                            {i.scheduled && <small style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Clock size={12} strokeWidth={2.4} aria-hidden /> Charged to their saved card on {chargeDate(i.scheduled.on)}, {chargeWhen(i.scheduled.on)}</small>}
                          </span>
                          {!readOnly && !locked && g.count > 1 && (
                            <CountStepper value={k} max={g.count} label={`How many ${g.name} to select`}
                              onChange={n => { setCounts(c => ({ ...c, [`out:${g.key}`]: n })); if (anyTicked) tickFirst(n); }} />
                          )}
                          {/* While any of the group is ticked, the amount is what is ticked (prompt 69). */}
                          <span className="gv-fd-row-amt">{cents(anyTicked ? g.items.filter(x => ticked.has(x.invoice_id)).reduce((t, x) => t + x.due_cents, 0) : g.total, i.currency)}</span>
                        </label>
                      );
                    })}
                  </div>
                  {!readOnly && (
                    <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 10 }}>
                      <button type="button" className="gv-st-btn gv-st-forest" disabled={tickedLines.length === 0 || blockedRole}
                        onClick={() => setSub({ kind: 'paid', ids: tickedLines.map(i => i.invoice_id), total: tickedTotal, currency })}>
                        {tickedLines.length > 0 ? `Mark ${tickedLines.length} paid` : 'Mark paid'}
                      </button>
                      <button type="button" className="gv-st-btn gv-st-outline" disabled={tickedLines.length === 0 || invBusy}
                        title={tickedLines.length === 0 ? 'Tick the items to put on the invoice' : undefined}
                        onClick={() => { void makeInvoice(); }}>
                        {invBusy ? 'Making the invoice' : 'Make an invoice'}
                      </button>
                      {outstanding.some(i => !i.in_review) && (
                        <button type="button" className="gv-st-link" onClick={() => setTicked(new Set(outstanding.filter(i => !i.in_review).map(i => i.invoice_id)))}>
                          Select all
                        </button>
                      )}
                    </div>
                  )}
                  {!readOnly && blockedRole && (
                    <p className="gv-fd-warn" style={{ marginTop: 8 }}>Holds another role here. Accept them from Applications first.</p>
                  )}
                  {!readOnly && !blockedRole && notAcceptedYet(p.app_status) && (
                    <p className="gv-fd-note" style={{ marginTop: 8 }}>Not accepted yet. Marking paid accepts them{withdrawWords}.</p>
                  )}
                  {invErr && (
                    <p className="gv-st-err" role="alert" style={{ marginTop: 8 }}>
                      {invErr.text}
                      {invErr.noSettings ? <> <button type="button" className="gv-st-link" onClick={openDetails}>Add invoice details</button></> : null}
                    </p>
                  )}
                </section>
              )}

              {/* Paid */}
              <section aria-labelledby="gv-pp-paid">
                <p className="gv-fd-sect" id="gv-pp-paid">Paid</p>
                {shownPayments.length === 0 ? (
                  <p className="gv-fd-note">No payments yet</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {shownPayments.map(pay => {
                      const isOpen = open === pay.key;
                      // What the payment kept (prompt 93): total minus refunded minus marked unpaid.
                      const kept = pay.total_cents - (pay.refunded_cents ?? 0) - (pay.undone_cents ?? 0);
                      return (
                        <div key={pay.key} style={{ borderRadius: 14, background: '#FFFFFF' }}>
                          <div className="flex items-center gap-3 flex-wrap" style={{ padding: '12px 14px' }}>
                            <button type="button" onClick={() => { setOpen(isOpen ? null : pay.key); setPaidTicks(new Set()); }} aria-expanded={isOpen}
                              className="flex items-center gap-3 focus:outline-none" style={{ flex: '1 1 240px', minWidth: 0, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }}>
                              {isOpen ? <ChevronDown size={16} strokeWidth={2.4} aria-hidden /> : <ChevronRight size={16} strokeWidth={2.4} aria-hidden />}
                              <span style={{ display: 'inline-flex', color: '#2A5A3C' }} aria-hidden>
                                {pay.how === 'card' ? <CreditCard size={16} strokeWidth={2.2} /> : <Landmark size={16} strokeWidth={2.2} />}
                              </span>
                              <span style={{ minWidth: 0 }}>
                                <span style={{ display: 'block', fontSize: 14.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{howWords(pay)}</span>
                                <span style={{ display: 'block', fontSize: 12.5, color: '#5A5046' }}>
                                  {formatDate(pay.at)}{pay.note ? ` · ${pay.note}` : ''}
                                </span>
                              </span>
                            </button>
                            <span style={{ textAlign: 'right' }}>
                              <span style={{ display: 'block', fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{cents(kept, pay.currency)}</span>
                              {(pay.refunded_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, color: DANGER, fontVariantNumeric: 'tabular-nums' }}>{cents(pay.refunded_cents!, pay.currency)} refunded</span>}
                              {(pay.undone_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{cents(pay.undone_cents!, pay.currency)} marked unpaid</span>}
                            </span>
                            {pay.proof_path && (
                              <button type="button" className="gv-st-link" onClick={() => { void viewProof(pay.proof_path!); }}>
                                <ExternalLink size={13} strokeWidth={2.4} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden /> View proof
                              </button>
                            )}
                          </div>
                          {isOpen && (() => {
                            // Items of this payment still paid and not paid by card: these can be marked unpaid (prompt 105).
                            const byHand = pay.how !== 'card' && !pay.items.some(x => byId.get(x.invoice_id)?.paid_by_card);
                            const stillPaid = pay.items.filter(x => { const v = byId.get(x.invoice_id); return !!v && v.refundable_cents > 0 && !v.paid_by_card; });
                            const tickedHere = stillPaid.filter(x => paidTicks.has(x.invoice_id));
                            return (
                            <div style={{ padding: '0 14px 12px 14px' }}>
                              {groupMoneyItems([...pay.items].sort(compareMoneyItems), {
                                // One row per name, amount and state (prompt 68): refunded and marked unpaid keep their own rows.
                                labelOf: nameOf,
                                amountOf: it => it.amount_cents,
                                stateOf: it => {
                                  const inv = byId.get(it.invoice_id);
                                  if (!inv || inv.refundable_cents <= 0) return itemWasRefunded(it, inv, pay) ? 'refunded' : 'unpaid';
                                  return inv.paid_by_card ? 'card' : 'hand';
                                },
                              }).map(g => {
                                const it = g.items[0];
                                const inv = byId.get(it.invoice_id);
                                const gone = !inv || inv.refundable_cents <= 0;
                                const canTick = !readOnly && !!inv && !gone && !inv.paid_by_card;
                                const gKey = `paid:${pay.key}:${g.key}`;
                                const k = countOf(gKey, g.count);
                                const firstK = g.items.slice(0, k);
                                const ids = g.items.map(x => x.invoice_id);
                                const anyTicked = ids.some(id => paidTicks.has(id));
                                const tickFirst = (n: number) => {
                                  const next = new Set(paidTicks);
                                  ids.forEach((id, idx) => { if (idx < n) next.add(id); else next.delete(id); });
                                  setPaidTicks(next);
                                };
                                const refundItems: RefundItem[] = g.items.flatMap(x => {
                                  const v = byId.get(x.invoice_id);
                                  return v ? [{ invoice_id: v.invoice_id, label: v.label, amount_cents: v.refundable_cents, paid_by_card: v.paid_by_card }] : [];
                                });
                                return (
                                  <div key={g.key} className="gv-fd-row" style={{ alignItems: 'center', borderTop: `1px solid rgba(27,56,40,0.12)` }}>
                                    <span className="gv-fd-row-label" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                      {canTick && (
                                        <input type="checkbox" checked={anyTicked} aria-label={`Select ${groupLabel(g)}`}
                                          style={{ width: 20, height: 20, accentColor: '#1B3828', flexShrink: 0 }}
                                          onChange={e => tickFirst(e.target.checked ? k : 0)} />
                                      )}
                                      <span style={{ minWidth: 0 }}>{groupLabel(g)}</span>
                                      {canTick && g.count > 1 && (
                                        <CountStepper value={k} max={g.count} label={`How many ${g.name} to mark unpaid`}
                                          onChange={n => { setCounts(c => ({ ...c, [gKey]: n })); if (anyTicked) tickFirst(n); }} />
                                      )}
                                    </span>
                                    <span className="flex items-center gap-3 flex-wrap" style={{ justifyContent: 'flex-end' }}>
                                      <span className="gv-fd-row-amt">{cents(g.total, pay.currency)}</span>
                                      {gone ? (
                                        <span style={{ fontSize: 12.5, color: '#5A5046', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                          <Undo2 size={12} strokeWidth={2.4} aria-hidden /> {itemWasRefunded(it, inv, pay) ? 'Refunded' : 'Marked unpaid'}
                                        </span>
                                      ) : !readOnly && inv ? (
                                        <>
                                          <button type="button" className="gv-st-btn gv-st-outline" style={SMALL_BTN} onClick={() => setSub({
                                            kind: 'refund', currency: inv.currency, items: refundItems, countable: true, startCount: k,
                                          })}>Refund</button>
                                          {!inv.paid_by_card && (
                                            <button type="button" className="gv-st-btn gv-st-outline" style={SMALL_BTN} onClick={() => setSub({
                                              kind: 'unpaid', ids: firstK.map(x => x.invoice_id),
                                              label: firstK.length > 1 ? `${nameOf(it)} x ${firstK.length}` : nameOf(it),
                                              ...(firstK.length > 1 ? { body: `${firstK.length} items go back to owed, and the manual payment on them is taken off the record.` } : {}),
                                            })}>Mark unpaid</button>
                                          )}
                                        </>
                                      ) : null}
                                    </span>
                                  </div>
                                );
                              })}
                              <div className="gv-fd-row gv-fd-total" style={{ borderTop: `1px solid rgba(27,56,40,0.12)`, alignItems: 'center' }}>
                                <span className="gv-fd-row-label" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                                  Total
                                  {!readOnly && byHand && stillPaid.length > 0 && (
                                    <button type="button" className="gv-st-btn gv-st-outline" style={SMALL_BTN} onClick={() => setSub({
                                      kind: 'unpaid', ids: stillPaid.map(x => x.invoice_id), label: 'This payment',
                                      title: 'Mark This Payment Unpaid?',
                                      body: `${stillPaid.length} item${stillPaid.length === 1 ? '' : 's'} on this payment go${stillPaid.length === 1 ? 'es' : ''} back to owed, and the manual payment on ${stillPaid.length === 1 ? 'it is' : 'them is'} taken off the record.`,
                                    })}>Mark this payment unpaid</button>
                                  )}
                                </span>
                                <span style={{ textAlign: 'right' }}>
                                  <span className="gv-fd-row-amt" style={{ display: 'block' }}>{cents(kept, pay.currency)}</span>
                                  {(pay.refunded_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, fontWeight: 400, color: DANGER, fontVariantNumeric: 'tabular-nums' }}>{cents(pay.refunded_cents!, pay.currency)} refunded</span>}
                                  {(pay.undone_cents ?? 0) > 0 && <span style={{ display: 'block', fontSize: 12.5, fontWeight: 400, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{cents(pay.undone_cents!, pay.currency)} marked unpaid</span>}
                                </span>
                              </div>
                              {!readOnly && tickedHere.length > 0 && (
                                <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 10 }}>
                                  <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setSub({
                                    kind: 'unpaid', ids: tickedHere.map(x => x.invoice_id), label: 'These items',
                                    title: 'Mark as Unpaid?',
                                    body: `${tickedHere.length} item${tickedHere.length === 1 ? '' : 's'} go${tickedHere.length === 1 ? 'es' : ''} back to owed, and the manual payment on ${tickedHere.length === 1 ? 'it is' : 'them is'} taken off the record.`,
                                  })}>Mark unpaid ({tickedHere.length})</button>
                                  <button type="button" className="gv-st-link" onClick={() => setPaidTicks(new Set())}>Clear</button>
                                </div>
                              )}
                            </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
                {proofErr && <p className="gv-st-err" role="alert">{proofErr}</p>}
              </section>

              {/* Waived and covered */}
              {waived.length > 0 && (
                <section aria-labelledby="gv-pp-waived">
                  <p className="gv-fd-sect" id="gv-pp-waived">Waived and Covered</p>
                  <div className="gv-fd-rows">
                    {waivedGroups.map(g => {
                      // Grouped like every money list (prompt 68): "Covered by delegation x 2".
                      const i = g.items[0];
                      const forName = sharedFor(g.items);
                      return (
                        <div key={g.key} className="gv-fd-row">
                          <span className="gv-fd-row-label">
                            {groupLabel(g)}
                            <small>{waivedReason(i)}{forName ? ` · for ${forName}` : ''}</small>
                          </span>
                          <span className="gv-fd-row-amt" style={{ color: '#5A5046' }}>
                            {cents(g.total, i.currency)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Invoices made (prompt 89): this person's invoices, opened inside the drawer. Receipts are on the Receipts page. */}
              {(invoiceDocs.length > 0 || hasReceipts) && (
                <section aria-labelledby="gv-pp-docs">
                  <p className="gv-fd-sect" id="gv-pp-docs">Invoices Made</p>
                  {invoiceDocs.length === 0 && <p className="gv-fd-note">No invoices made yet</p>}
                  <div className="gv-fd-rows">
                    {invoiceDocs.map(d => (
                      <button key={d.document_id} type="button" className="gv-fd-row focus:outline-none"
                        onClick={() => setSub({ kind: 'doc', id: d.document_id })}
                        style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', color: 'inherit' }}>
                        <span className="gv-fd-row-label">
                          Invoice {d.number}
                          <small>{formatDate(d.created_at)}{d.sent_to_payer_at ? ' · Sent to them' : ''}</small>
                        </span>
                        <span className="gv-fd-row-amt">{cents(d.subtotal_cents, d.currency)}</span>
                      </button>
                    ))}
                  </div>
                  {hasReceipts && (
                    <p className="gv-fd-note" style={{ marginTop: 8 }}>
                      Receipts are on the <Link href={receiptsHref} style={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3, color: 'inherit' }}>Receipts page</Link>
                    </p>
                  )}
                </section>
              )}

              {/* All transactions */}
              <Fold title="All Transactions" open={showLedger} onToggle={() => setShowLedger(v => !v)} count={detail.ledger.length}>
                {detail.ledger.length === 0 ? <p className="gv-fd-note">Nothing recorded yet</p> : (
                  <div className="gv-fd-rows">
                    {ledgerInOrder(detail.ledger).map(({ line: l, count, amount }, idx) => (
                      <div key={idx} className="gv-fd-row">
                        <span className="gv-fd-row-label">
                          {groupLabel({ name: displayName(itemName(l.label, l.label === 'Ticket' ? 'role_fee' : null, role)), count })}
                          <small>
                            {[formatDate(l.at), methodWords(l.method, l.type), l.status !== 'succeeded' ? sentence(l.status) : '', l.by, l.note || l.reason].filter(Boolean).join(' · ')}
                          </small>
                        </span>
                        <span className="gv-fd-row-amt" style={{ color: amount < 0 ? DANGER : undefined }}>
                          {amount < 0 ? `minus ${cents(-amount, l.currency)}` : cents(amount, l.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Fold>

              {/* History */}
              {/* The count is the events listed (prompt 76), never the read's cap of 200. */}
              <Fold title="History" open={showAudit} onToggle={() => setShowAudit(v => !v)} count={Math.min(detail.audit.length, auditShown)}>
                {detail.audit.length === 0 ? <p className="gv-fd-note">Nothing changed yet</p> : (
                  <div className="gv-fd-rows">
                    {detail.audit.slice(0, auditShown).map((a, idx) => (
                      <div key={idx} className="gv-fd-row">
                        <span className="gv-fd-row-label">
                          {auditWords(a)}
                          <small>{[formatDate(a.at), a.by ?? 'Gavelling', a.note].filter(Boolean).join(' · ')}</small>
                        </span>
                        {typeof a.amount_cents === 'number' && a.amount_cents !== 0 && (
                          <span className="gv-fd-row-amt">{cents(a.amount_cents, a.currency ?? currency)}</span>
                        )}
                      </div>
                    ))}
                    {detail.audit.length > auditShown && (
                      <button type="button" className="gv-st-link" style={{ marginTop: 8, alignSelf: 'flex-start' }} onClick={() => setAuditShown(n => n + AUDIT_STEP)}>
                        Show more
                      </button>
                    )}
                  </div>
                )}
              </Fold>
            </>
          )}
        </div>
        )}
      </PurchaseShell>
    </>
  );
}

function stepLabel(sub: Sub): string {
  switch (sub.kind) {
    case 'paid': return 'Mark as paid';
    case 'unpaid': return sub.title ?? 'Mark as unpaid';
    case 'refund': return 'Refund';
    case 'details': return 'Your invoice details';
    case 'doc': return 'Document';
  }
}

/** Whether an item no longer paid went back as a refund (money sent) rather than a Mark unpaid:
 *  the item's own refunded_cents, else the invoice's, else the payment's split when it is all one kind. */
function itemWasRefunded(it: { refunded_cents?: number }, inv: PersonInvoice | undefined, pay: PersonPayment): boolean {
  if (typeof it.refunded_cents === 'number') return it.refunded_cents > 0;
  if (inv && typeof inv.refunded_cents === 'number') return inv.refunded_cents > 0;
  return (pay.refunded_cents ?? 0) > 0 && (pay.undone_cents ?? 0) === 0;
}

function Num({ label, value, tone }: { label: string; value: string; tone: 'ink' | 'forest' | 'green' | 'word' }) {
  const color = tone === 'green' ? SOFT_GREEN : tone === 'forest' ? '#1B3828' : '#1C1410';
  return (
    <div>
      <span style={{ display: 'block', fontSize: tone === 'green' || tone === 'word' ? 17 : 24, fontWeight: 900, letterSpacing: '-0.02em', color, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#5A5046' }}>{label}</span>
    </div>
  );
}

function Fold({ title, open, onToggle, count, children }: { title: string; open: boolean; onToggle: () => void; count: number; children: React.ReactNode }) {
  return (
    <section>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex items-center gap-2 focus:outline-none"
        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', color: '#1C1410' }}>
        {open ? <ChevronDown size={16} strokeWidth={2.4} aria-hidden /> : <ChevronRight size={16} strokeWidth={2.4} aria-hidden />}
        <span className="gv-fd-sect" style={{ margin: 0 }}>{title}</span>
        <span style={{ fontSize: 12.5, color: '#5A5046', fontVariantNumeric: 'tabular-nums' }}>{count}</span>
      </button>
      {open && <div style={{ marginTop: 8 }}>{children}</div>}
    </section>
  );
}

/** All Transactions: newest first between payments as the server gives them; the
 *  lines of one payment moment (the same second) in item order, and lines of that
 *  moment with the same name, amount, method, type, status, author and note folded
 *  into one line "{name} x {N}" with the summed amount (prompt 68: tickets are never
 *  numbered, so a card payment of 17 tickets reads Delegate Ticket x 17). Display only. */
function ledgerInOrder<T extends { at: string; label: string; amount_cents: number; method: string | null; type: string; status: string; by: string | null; note: string | null; reason: string | null }>(
  lines: T[],
): { line: T; count: number; amount: number }[] {
  const out: { line: T; count: number; amount: number }[] = [];
  let run: T[] = [];
  const sec = (l: T) => (l.at ?? '').slice(0, 19);
  const flush = () => {
    const folded = new Map<string, { line: T; count: number; amount: number }>();
    for (const l of run.sort(compareMoneyItems)) {
      const key = [displayName(l.label), l.amount_cents, l.method ?? '', l.type, l.status, l.by ?? '', l.note || l.reason || ''].join('|');
      const f = folded.get(key);
      if (f) { f.count += 1; f.amount += l.amount_cents; } else folded.set(key, { line: l, count: 1, amount: l.amount_cents });
    }
    out.push(...folded.values());
    run = [];
  };
  for (const l of lines) {
    if (run.length > 0 && sec(run[0]) !== sec(l)) flush();
    run.push(l);
  }
  flush();
  return out;
}
