'use client';

// DocsLists — the Receipts page's list (prompt 89, 10 Dec 2026): one row per
// person who paid, grouped on the client from financials_payments by
// application, newest payment first. The rows use the Invoices page's look
// (INV_CSS) without a checkbox: the whole row opens that person's pop-up,
// where their payments are ticked and the receipt is made.

import { Search } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { FOREST, INK_SOFT, formatDate } from '../dashboardKit';
import { cents } from '../financialsApi';
import type { DocumentRow, MoneyPayment } from './documentsApi';
import DelegationPopupLink from '@/app/manage/[slug]/DelegationPopupLink';
import { FilterSelects } from '../invoices/PeopleList';

export type How = '' | 'card' | 'proof' | 'marked';
export type ReceiptState = '' | 'refunds' | 'none';
export interface ReceiptFilters { q: string; how: How; state: ReceiptState }
export const NO_FILTERS: ReceiptFilters = { q: '', how: '', state: '' };

/** What a payment kept: its total less what was refunded and what was marked unpaid. */
export const netOf = (p: MoneyPayment) => p.total_cents - (p.refunded_cents ?? 0) - (p.undone_cents ?? 0);

/** One person who paid, with their payments (newest first) and their receipts. */
export interface ReceiptPerson {
  applicationId: string;
  name: string;
  delegation: string | null;
  payments: MoneyPayment[];
  last: string;
  currency: string;
  net: number;
  refunded: number;
  /** Their receipts and refund receipts (financials_documents), newest first. */
  docs: DocumentRow[];
  /** Receipts proper (not refund receipts), for "No receipt yet". */
  receiptCount: number;
}

export function groupPeople(payments: MoneyPayment[], docs: DocumentRow[]): ReceiptPerson[] {
  const byApp = new Map<string, MoneyPayment[]>();
  for (const p of payments) {
    if (!p.application_id) continue;
    const list = byApp.get(p.application_id) ?? [];
    list.push(p);
    byApp.set(p.application_id, list);
  }
  const docsByApp = new Map<string, DocumentRow[]>();
  for (const d of docs) {
    if (!d.application_id || (d.kind !== 'receipt' && d.kind !== 'refund')) continue;
    const list = docsByApp.get(d.application_id) ?? [];
    list.push(d);
    docsByApp.set(d.application_id, list);
  }
  const people: ReceiptPerson[] = [];
  for (const [applicationId, list] of byApp) {
    const sorted = [...list].sort((a, b) => b.at.localeCompare(a.at));
    const mine = (docsByApp.get(applicationId) ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at));
    people.push({
      applicationId,
      name: sorted[0].name,
      delegation: sorted.find(p => p.delegation)?.delegation ?? null,
      payments: sorted,
      last: sorted[0].at,
      currency: sorted[0].currency,
      net: sorted.reduce((s, p) => s + netOf(p), 0),
      refunded: sorted.reduce((s, p) => s + (p.refunded_cents ?? 0), 0),
      docs: mine,
      receiptCount: mine.filter(d => d.kind === 'receipt').length,
    });
  }
  // Most recent payment first.
  return people.sort((a, b) => b.last.localeCompare(a.last));
}

export function filterPeople(list: ReceiptPerson[], f: ReceiptFilters): ReceiptPerson[] {
  const q = f.q.trim().toLowerCase();
  return list.filter(p => {
    if (q && ![p.name, p.delegation ?? '', ...p.docs.map(d => d.number), ...p.payments.flatMap(x => x.documents.map(d => d.number))]
      .some(s => (s ?? '').toLowerCase().includes(q))) return false;
    // A person matches a way of paying when any of their payments does.
    if (f.how && !p.payments.some(x => x.how === f.how)) return false;
    if (f.state === 'refunds' && !(p.refunded > 0)) return false;
    if (f.state === 'none' && p.receiptCount > 0) return false;
    return true;
  });
}

/** The row without a checkbox column; on a phone the amounts sit under the name. */
export const RECEIPTS_CSS = `
.gv-inv-row.gv-rc-row{grid-template-columns:minmax(0,1fr) auto}
@media (max-width:639px){
  .gv-inv-row.gv-rc-row{grid-template-columns:minmax(0,1fr)}
  .gv-inv-row.gv-rc-row .gv-inv-nums{grid-column:1}
}
`;

export function ReceiptsFiltersBar({ f, onChange }: { f: ReceiptFilters; onChange: (patch: Partial<ReceiptFilters>) => void }) {
  return (
    <div className="gv-inv-filters" role="search">
      <label className="gv-inv-search">
        <Search size={16} strokeWidth={2.4} aria-hidden />
        <input type="search" value={f.q} placeholder="Name, delegation or number" aria-label="Search people"
          onChange={e => onChange({ q: e.target.value })} />
      </label>
      <FilterSelects active={(f.how ? 1 : 0) + (f.state ? 1 : 0)} onClear={() => onChange({ how: '', state: '' })}>
      <GSelect<How> className="gv-inv-select" aria-label="How it was paid" value={f.how} onChange={v => onChange({ how: v })}
        options={[{ value: '', label: 'Every way of paying' }, { value: 'card', label: 'Card' }, { value: 'proof', label: 'Proof approved' }, { value: 'marked', label: 'Marked paid' }]} />
      <GSelect<ReceiptState> className="gv-inv-select" aria-label="Receipts" value={f.state} onChange={v => onChange({ state: v })}
        options={[{ value: '', label: 'Everyone' }, { value: 'refunds', label: 'Has refunds' }, { value: 'none', label: 'No receipt yet' }]} />
      </FilterSelects>
    </div>
  );
}

export function ReceiptPersonLine({ p, onOpen }: { p: ReceiptPerson; onOpen: () => void }) {
  const n = p.payments.length;
  const made = p.docs.length;
  return (
    <div className="gv-inv-row gv-rc-row" role="button" tabIndex={0} onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      aria-label={`${p.name}, open their payments`}>
      <div style={{ minWidth: 0 }}>
        <p className="gv-inv-name">{p.name}</p>
        {p.delegation && (
          <p className="gv-inv-sub">
            <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
              <DelegationPopupLink societyName={p.delegation} tab="payments">{p.delegation}</DelegationPopupLink>
            </span>
          </p>
        )}
        <p className="gv-inv-sub">{n} payment{n === 1 ? '' : 's'} · last on {formatDate(p.last)}</p>
      </div>
      <div className="gv-inv-nums">
        <div className="gv-inv-num">
          <b style={{ color: FOREST }}>{cents(p.net, p.currency)}</b>
          <span>Paid</span>
          {p.refunded > 0 && <span style={{ color: '#8B2020' }}>Refunded {cents(p.refunded, p.currency)}</span>}
          {made > 0 && <span style={{ color: INK_SOFT }}>{made} receipt{made === 1 ? '' : 's'} made</span>}
        </div>
      </div>
    </div>
  );
}
