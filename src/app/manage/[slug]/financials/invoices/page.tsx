'use client';

/**
 * Financials → Invoices (prompt 93). One row per person who is BILLED, from
 * financials_people (a leader's delegate and advisor tickets sit under the
 * leader), with filters kept in the URL, bulk Mark paid / Mark unpaid, and a
 * pop-up per person (financials_person) with every item, payment, refund,
 * ledger line and audit row. Every write is mark_invoices_paid,
 * mark_invoices_unpaid or a refund; after each one the list is read again.
 * Proofs are reviewed in the dashboard's Things to do, not here.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { GavelIcon } from '@/components/GavelIcon';
import { PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { friendlyError } from '@/lib/friendlyError';
import { STORE_CSS } from '../../store/storeKit';
import { DASH_CSS, READ_ONLY_LINE } from '../dashboardKit';
import { cents, readDashboard, type FinancialsDashboard } from '../financialsApi';
import { InfoHint } from '../../settings/applicationsUi';
import { useFinancialsCurrency } from '../shared';
import MarkPaidDialog from '../MarkPaidDialog';
import MarkUnpaidDialog from '../MarkUnpaidDialog';
import { itemName, notAcceptedYet, readCoverage, readInvoiceLines, readPeople, readRefundedPeople, type Coverage, type InvoiceLine, type PersonRow } from './invoicesApi';
import { compareMoneyItems, displayName, groupLabel, groupMoneyItems } from '@/lib/moneyItemOrder';
import { FiltersBar, INV_CSS, PAGE_SIZE, PersonLine, filterPeople, type Filters, type StatusFilter, STATUS_OPTIONS } from './PeopleList';
import { BulkBar } from './BulkBar';
import PersonPopup from './PersonPopup';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';

type Step =
  | { kind: 'paid' }
  | { kind: 'unpaid'; ids: string[]; cardOnly: number };

export default function FinancialsInvoicesPage() {
  const { conference, financialsReadOnly } = useManage();
  const { currency, disp } = useFinancialsCurrency();
  const pathname = usePathname();
  const params = useSearchParams();
  const [people, setPeople] = useState<PersonRow[] | null>(null);
  // The header numbers come from financials_dashboard, never from adding rows,
  // so this page and the dashboard always agree (prompt 99).
  const [head, setHead] = useState<FinancialsDashboard | null>(null);
  // Who a delegation ticket covers (prompt 76); empty until read, or when it cannot be.
  const [coverage, setCoverage] = useState<Map<string, Coverage>>(() => new Map());
  // People with any refund, for the Refunded filter (prompt 93); empty until read.
  const [refunded, setRefunded] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [shown, setShown] = useState(PAGE_SIZE);
  const [personId, setPersonId] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const conferenceId = conference?.id ?? null;

  useEffect(() => {
    if (!conferenceId) return;
    let alive = true;
    readPeople(conferenceId)
      .then(p => { if (!alive) return; setPeople(p); setError(''); })
      .catch(e => { if (alive) setError(friendlyError(e, 'The people billed could not be read. Try again in a moment.')); });
    // The header is a nicety: if it cannot be read, the line is simply left out.
    readDashboard(conferenceId).then(d => { if (alive) setHead(d); }).catch(() => { if (alive) setHead(null); });
    void readCoverage(conferenceId).then(m => { if (alive) setCoverage(m); });
    void readRefundedPeople(conferenceId).then(m => { if (alive) setRefunded(m); });
    return () => { alive = false; };
  }, [conferenceId, attempt]);

  const reload = useCallback(() => setAttempt(a => a + 1), []);

  const statusParam = params.get('status') ?? 'all';
  const filters: Filters = {
    q: params.get('q') ?? '',
    delegation: params.get('delegation') ?? '',
    status: (STATUS_OPTIONS.some(o => o.v === statusParam) ? statusParam : 'all') as StatusFilter,
    type: params.get('type') ?? '',
  };

  const setFilters = (patch: Partial<Filters>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (!v || v === 'all') next.delete(k); else next.set(k, String(v));
    }
    const qs = next.toString();
    replaceUrlInPlace(qs ? `${pathname}?${qs}` : pathname);
    setShown(PAGE_SIZE);
  };

  const all = useMemo(() => people ?? [], [people]);
  const delegations = useMemo(
    () => Array.from(new Set(all.map(p => p.delegation).filter((d): d is string => !!d))).sort((a, b) => a.localeCompare(b)),
    [all],
  );
  // The ticket filter's names (prompt 72): tickets first, then Registration Fee, then the rest, each alphabetical.
  const ticketNames = useMemo(() => {
    const rank = (n: string) => (/Ticket/.test(n) ? 0 : n === 'Registration Fee' ? 1 : 2);
    return Array.from(new Set(all.flatMap(p => p.labels ?? [])))
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  }, [all]);
  // An old link with a kind key (role_fee, pledge_spot) or a name no one has: back to All tickets once loaded.
  const typeParam = params.get('type') ?? '';
  useEffect(() => {
    if (people === null || !typeParam || ticketNames.includes(typeParam)) return;
    const next = new URLSearchParams(params.toString());
    next.delete('type');
    const qs = next.toString();
    replaceUrlInPlace(qs ? `${pathname}?${qs}` : pathname);
  }, [people, typeParam, ticketNames, params, pathname]);
  const filtered = filterPeople(all, filters, refunded);
  const page = filtered.slice(0, shown);

  if (!conference) return null;

  const money = (c: number, cur: string | null) =>
    !cur || cur.toUpperCase() === currency.toUpperCase() ? disp((c || 0) / 100) : cents(c, cur);


  const chosen = all.filter(p => selected.has(p.application_id));
  // Money is never marked for someone not accepted yet (prompt 72): they are opened one by one to accept and mark paid.
  const notAcceptedChosen = chosen.filter(p => p.open_invoice_ids.length > 0 && notAcceptedYet(p.app_status, p.closed)).length;
  const payable = chosen.filter(p => p.open_invoice_ids.length > 0 && !notAcceptedYet(p.app_status, p.closed));
  const payIds = payable.flatMap(p => p.open_invoice_ids);
  const payTotal = payable.reduce((s, p) => s + Math.max(0, p.owed_cents - p.in_review_cents), 0);
  const unpayable = chosen.filter(p => p.manual_paid_invoice_ids.length > 0);
  const cardOnly = chosen.filter(p => p.manual_paid_invoice_ids.length === 0 && p.any_card).length;
  const pageAllSelected = page.length > 0 && page.every(p => selected.has(p.application_id));

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  const afterWrite = () => { setStep(null); setSelected(new Set()); reload(); };

  return (
    <div className="gv-st">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{INV_CSS}</style>
      {(step || personId) ? <style>{PURCHASE_CSS}</style> : null}

      {head && (
        <p className="gv-st-quiet" style={{ margin: '-14px 0 18px', fontSize: 14.5, fontVariantNumeric: 'tabular-nums', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 }}>
          <span>{head.people_billed} {head.people_billed === 1 ? 'person' : 'people'} billed</span>
          <span aria-hidden>·</span>
          <span style={{ color: '#1C1410', fontWeight: 700 }}>{disp(head.outstanding.total_cents / 100)} outstanding</span>
          {head.outstanding.unclaimed_cents > 0 && (
            <>
              <span aria-hidden>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, opacity: 0.8 }}>
                {disp(head.outstanding.unclaimed_cents / 100)} not claimed yet
                <InfoHint label="About not claimed yet" text="People you imported who have not made their Gavelling account yet. They can pay once they sign up" size={14} />
              </span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{disp(head.received.total_cents / 100)} paid</span>
        </p>
      )}
      {financialsReadOnly && <p className="gv-st-quiet" style={{ marginBottom: 14 }}>{READ_ONLY_LINE}</p>}

      {!people && error ? (
        <p className="gv-st-err" role="alert">
          {error} <button type="button" className="gv-st-link" onClick={() => { setError(''); reload(); }}>Try again</button>
        </p>
      ) : !people ? (
        <div className="gv-fd-ph" style={{ minHeight: 320 }} aria-busy="true" aria-label="Reading the people billed" />
      ) : all.length === 0 ? (
        <div className="gv-st-card" style={{ textAlign: 'center', padding: '40px 22px' }}>
          <GavelIcon name="receipt" size={84} style={{ margin: '0 auto 12px' }} />
          <p style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Nobody has been billed yet</p>
        </div>
      ) : (
        <>
          <FiltersBar f={filters} delegations={delegations} ticketNames={ticketNames} onChange={setFilters} />
          {filtered.length === 0 ? (
            <div className="gv-st-card" style={{ textAlign: 'center', padding: '32px 22px' }}>
              <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>Nobody matches these filters</p>
              <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setFilters({ q: '', delegation: '', status: 'all', type: '' })}>Clear filters</button>
            </div>
          ) : (
            <div className="gv-inv-list">
              {page.map(p => (
                <PersonLine
                  key={p.application_id}
                  p={p}
                  selected={selected.has(p.application_id)}
                  onToggle={() => toggle(p.application_id)}
                  onOpen={() => setPersonId(p.application_id)}
                  money={money}
                  readOnly={financialsReadOnly}
                  covered={coverage.get(p.application_id) ?? null}
                />
              ))}
            </div>
          )}
          {filtered.length > shown && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
              <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setShown(s => s + PAGE_SIZE)}>
                Show more ({filtered.length - shown} left)
              </button>
            </div>
          )}
          {!financialsReadOnly && (
            <BulkBar
              count={selected.size}
              canPaid={payIds.length > 0}
              canUnpaid={unpayable.length > 0}
              pageAllSelected={pageAllSelected}
              onMarkPaid={() => setStep({ kind: 'paid' })}
              onMarkUnpaid={() => setStep({ kind: 'unpaid', ids: unpayable.flatMap(p => p.manual_paid_invoice_ids), cardOnly })}
              onSelectPage={() => setSelected(new Set([...selected, ...page.map(p => p.application_id)]))}
              onClear={() => setSelected(new Set())}
            />
          )}
        </>
      )}

      {step?.kind === 'paid' && (
        <MarkPaidDialog
          conferenceId={conference.id}
          invoiceIds={payIds}
          totalLabel={cents(payTotal, currency)}
          summary={
            <BulkPaidSummary
              people={payable}
              totalLabel={cents(payTotal, currency)}
              leftOut={chosen.length - payable.length - notAcceptedChosen}
              notAccepted={notAcceptedChosen}
            />
          }
          onClose={() => setStep(null)}
          onDone={afterWrite}
        />
      )}
      {step?.kind === 'unpaid' && (
        <MarkUnpaidDialog
          invoiceIds={step.ids}
          payerName={unpayable.length === 1 ? unpayable[0].name : null}
          title="Mark as Unpaid?"
          body={[
            `${step.ids.length} item${step.ids.length === 1 ? '' : 's'} that were marked paid go back to owed.`,
            step.cardOnly > 0 ? `Card payments can only be refunded, so ${step.cardOnly} ${step.cardOnly === 1 ? 'person is' : 'people are'} left out.` : '',
          ].filter(Boolean).join(' ')}
          onClose={() => setStep(null)}
          onDone={afterWrite}
        />
      )}
      {personId && (
        <PersonPopup
          applicationId={personId}
          conferenceId={conference.id}
          slug={conference.slug}
          readOnly={financialsReadOnly}
          onClose={() => setPersonId(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

/** The bulk Mark paid summary (prompt 93): who, the items grouped by name and price, and the total.
 *  The items are read when it opens; while they are read (or if they cannot be) it shows the count. */
function BulkPaidSummary({ people, totalLabel, leftOut, notAccepted }: {
  people: PersonRow[];
  totalLabel: string;
  leftOut: number;
  notAccepted: number;
}) {
  const ids = people.flatMap(p => p.open_invoice_ids);
  const idsKey = ids.join(',');
  const [lines, setLines] = useState<InvoiceLine[] | null>(null);
  useEffect(() => {
    let alive = true;
    void readInvoiceLines(idsKey ? idsKey.split(',') : []).then(l => { if (alive) setLines(l); });
    return () => { alive = false; };
  }, [idsKey]);
  const roleOf = new Map<string, string>();
  for (const p of people) for (const id of p.open_invoice_ids) roleOf.set(id, p.role);
  const who = people.length <= 1 ? people[0]?.name ?? ''
    : people.length <= 3 ? `${people.slice(0, -1).map(p => p.name).join(', ')} and ${people[people.length - 1].name}`
    : `${people.length} people`;
  const groups = lines
    ? groupMoneyItems([...lines].sort(compareMoneyItems), {
      labelOf: l => displayName(itemName(l.label, l.kind, roleOf.get(l.invoice_id) ?? '')),
      amountOf: l => l.due_cents,
    })
    : null;
  // The list refreshes under the pop-up once everything is paid, so nobody is left to name (YMDC, 23 Dec 2026).
  if (people.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p style={{ margin: 0, fontSize: 15.5, lineHeight: 1.5, overflowWrap: 'anywhere' }}>For {who}</p>
      <div className="gv-fd-rows">
        {groups ? groups.map(g => (
          <div key={g.key} className="gv-fd-row">
            <span className="gv-fd-row-label" style={{ overflowWrap: 'anywhere' }}>{groupLabel(g)}</span>
            <span className="gv-fd-row-amt">{cents(g.total, g.items[0]?.currency ?? 'USD')}</span>
          </div>
        )) : (
          <div className="gv-fd-row">
            <span className="gv-fd-row-label">{ids.length} item{ids.length === 1 ? '' : 's'}</span>
          </div>
        )}
        <div className="gv-fd-row gv-fd-total">
          <span className="gv-fd-row-label">Total</span>
          <span className="gv-fd-row-amt">{totalLabel}</span>
        </div>
      </div>
      {leftOut > 0 && (
        <p className="gv-fd-note">
          {leftOut} selected {leftOut === 1 ? 'person has' : 'people have'} nothing to mark paid right now (nothing owed, or a proof in review), so they are left out
        </p>
      )}
      {notAccepted > 0 && (
        <p className="gv-fd-note">
          {notAccepted} selected {notAccepted === 1 ? 'person is' : 'people are'} not accepted yet, so they are left out. Open them one by one to accept and mark paid.
        </p>
      )}
    </div>
  );
}
