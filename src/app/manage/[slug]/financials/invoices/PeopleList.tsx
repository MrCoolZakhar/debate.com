'use client';

// PeopleList — the Invoices page's filters and rows (prompt 93). One row per
// person who is BILLED (a leader's delegate and advisor tickets sit under the
// leader), in financials_people's own order: something to do first, then what
// they owe, then name. Filters are pure; the page keeps them in the URL.

import { useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { OUTFIT } from '@/components/neu';
import { INK, INK_SOFT, FOREST, DEEP_GOLD, LINE } from '../dashboardKit';
import { chargeDate, notAcceptedYet, roleWord, type Coverage, type PersonRow } from './invoicesApi';
import DelegationPopupLink from '@/app/manage/[slug]/DelegationPopupLink';

export const INDEPENDENTS = '__independent';
export const PAGE_SIZE = 50;

export type StatusFilter = 'all' | 'owes' | 'not_accepted' | 'review' | 'paid' | 'refunded' | 'unclaimed' | 'closed';
export const STATUS_OPTIONS: { v: StatusFilter; label: string }[] = [
  { v: 'all', label: 'All' },
  { v: 'owes', label: 'Owes money' },
  { v: 'not_accepted', label: 'Not accepted yet' },
  { v: 'review', label: 'In review' },
  { v: 'paid', label: 'Paid in full' },
  { v: 'refunded', label: 'Refunded' },
  { v: 'unclaimed', label: 'Not claimed yet' },
  { v: 'closed', label: 'Closed' },
];

export interface Filters { q: string; delegation: string; status: StatusFilter; type: string }

/** refunded: the people with any refund (prompt 93), read beside the list; empty until read. */
export function filterPeople(people: PersonRow[], f: Filters, refunded: Set<string> = new Set()): PersonRow[] {
  const q = f.q.trim().toLowerCase();
  return people.filter(p => {
    if (q && ![p.name, p.email ?? '', p.delegation ?? ''].some(s => s.toLowerCase().includes(q))) return false;
    if (f.delegation === INDEPENDENTS ? !!p.delegation : (f.delegation && p.delegation !== f.delegation)) return false;
    switch (f.status) {
      // Not accepted yet counts as nothing outstanding (prompt 69).
      case 'owes': if (!(p.owed_cents > 0 && !p.closed && !notAcceptedYet(p.app_status, p.closed))) return false; break;
      case 'not_accepted': if (!notAcceptedYet(p.app_status, p.closed)) return false; break;
      case 'review': if (!(p.in_review_cents > 0)) return false; break;
      case 'paid': if (!(p.owed_cents === 0 && p.paid_cents > 0 && !p.closed)) return false; break;
      case 'refunded': if (!refunded.has(p.application_id)) return false; break;
      case 'unclaimed': if (p.claimed) return false; break;
      case 'closed': if (!p.closed) return false; break;
    }
    // The ticket filter is the ticket's real name (prompt 72), never a kind.
    if (f.type && !(p.labels ?? []).includes(f.type)) return false;
    return true;
  });
}

export const INV_CSS = `
.gv-inv-filters{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:0 0 14px}
.gv-inv-search{position:relative;flex:1 1 240px;min-width:200px;max-width:380px}
.gv-inv-search svg{position:absolute;left:14px;top:50%;transform:translateY(-50%);color:${INK_SOFT}}
.gv-inv-search input{width:100%;height:44px;padding:0 14px 0 40px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.2);background:#FFFFFF;font-family:${OUTFIT};font-size:14.5px;color:${INK}}
.gv-inv-search input:focus{outline:none;border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
.gv-inv-select{width:auto;min-height:44px;padding:0 12px 0 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.2);background:#FFFFFF;font-family:${OUTFIT};font-size:14px;font-weight:600;color:${INK};cursor:pointer;max-width:100%}
.gv-inv-select:focus{outline:none;border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
.gv-inv-list{display:flex;flex-direction:column;background:#FFFFFF;border-radius:20px;padding:4px 0;box-shadow:0 1px 0 rgba(27,56,40,0.08),0 18px 40px -32px rgba(27,56,40,0.35)}
.gv-inv-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px 18px;cursor:pointer;transition:background-color 120ms ease}
.gv-inv-row + .gv-inv-row{border-top:1px solid ${LINE}}
.gv-inv-row:hover{background:#FAF8F3}
.gv-inv-row:focus{outline:none}
.gv-inv-row:focus-visible{box-shadow:inset 0 0 0 2px ${FOREST}}
.gv-inv-row[data-selected]{background:rgba(238,217,138,0.18)}
.gv-inv-row input[type=checkbox]{width:20px;height:20px;accent-color:${FOREST};cursor:pointer}
.gv-inv-name{margin:0;font-size:15.5px;font-weight:700;line-height:1.3;color:${INK};overflow-wrap:anywhere}
.gv-inv-sub{margin:2px 0 0;font-size:13px;line-height:1.4;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-inv-flag{display:inline-flex;align-items:center;gap:6px;margin:0 0 4px;font-size:12.5px;font-weight:700;color:${DEEP_GOLD}}
.gv-inv-flag b{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#EED98A;color:${INK};font-size:12px;font-variant-numeric:tabular-nums}
.gv-inv-nums{display:flex;gap:22px;text-align:right}
.gv-inv-num{min-width:96px}
.gv-inv-num b{display:block;font-size:17px;font-weight:800;font-variant-numeric:tabular-nums;color:${INK}}
.gv-inv-num span{display:block;font-size:12px;color:${INK_SOFT}}
.gv-inv-num .gv-inv-ok{font-size:14px;font-weight:700;color:#2A5A3C}
@media (max-width:639px){
  .gv-inv-row{grid-template-columns:28px minmax(0,1fr)}
  .gv-inv-nums{grid-column:2;justify-content:flex-start;text-align:left}
  .gv-inv-num{min-width:0}
}
.gv-inv-more{display:contents}
.gv-inv-ftoggle,.gv-inv-fclear{display:none}
@media (max-width:639px){
  .gv-inv-filters .gv-inv-search{flex:1 1 0;min-width:0;max-width:none}
  .gv-inv-ftoggle{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.2);background:#FFFFFF;font-family:${OUTFIT};font-size:14px;font-weight:600;color:${INK};cursor:pointer;flex-shrink:0}
  .gv-inv-ftoggle:focus{outline:none}
  .gv-inv-ftoggle:focus-visible{border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
  .gv-inv-more{display:none}
  .gv-inv-more[data-open]{display:flex;flex-direction:column;gap:10px;flex-basis:100%;width:100%}
  .gv-inv-more[data-open] .gv-inv-select{width:100%}
  .gv-inv-fclear{display:inline-flex;align-self:flex-start;min-height:40px;align-items:center;padding:0;border:none;background:none;font-family:${OUTFIT};font-size:14px;font-weight:700;color:${INK};text-decoration:underline;cursor:pointer}
  .gv-inv-fclear:focus{outline:none}
  .gv-inv-fclear:focus-visible{box-shadow:0 0 0 2px ${FOREST}}
}
.gv-inv-bulk{position:sticky;bottom:16px;z-index:20;display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:14px 0 0;padding:12px 16px;border-radius:16px;background:#FFFFFF;box-shadow:0 2px 0 rgba(27,56,40,0.06),0 18px 40px -18px rgba(27,56,40,0.45)}
.gv-inv-bulk-count{font-size:15px;font-weight:800;color:${INK};margin-right:auto}
`;

/**
 * The selects of a filter bar (prompt 91, screen 28). From 640 px they sit in the bar as before;
 * below it a "Filters" button beside the search opens them in place, stacked full width, with
 * "Clear filters" under them. Used by the Invoices and Receipts filter bars.
 */
export function FilterSelects({ active, onClear, children }: { active: number; onClear: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="gv-inv-ftoggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden />
        {active > 0 ? `Filters (${active})` : 'Filters'}
      </button>
      <div className="gv-inv-more" data-open={open || undefined}>
        {children}
        <button type="button" className="gv-inv-fclear" onClick={onClear}>Clear filters</button>
      </div>
    </>
  );
}

export function FiltersBar({ f, delegations, ticketNames, onChange }: {
  f: Filters;
  delegations: string[];
  /** Every ticket name on the list, in order ("Delegate Ticket", "Registration Fee", an add-on's name). */
  ticketNames: string[];
  onChange: (patch: Partial<Filters>) => void;
}) {
  return (
    <div className="gv-inv-filters" role="search">
      <label className="gv-inv-search">
        <Search size={16} strokeWidth={2.4} aria-hidden />
        <input type="search" value={f.q} placeholder="Name, email or delegation" aria-label="Search people"
          onChange={e => onChange({ q: e.target.value })} />
      </label>
      <FilterSelects
        active={(f.delegation ? 1 : 0) + (f.status !== 'all' ? 1 : 0) + (f.type ? 1 : 0)}
        onClear={() => onChange({ delegation: '', status: 'all', type: '' })}
      >
      <GSelect className="gv-inv-select" aria-label="Delegation" value={f.delegation} onChange={v => onChange({ delegation: v })}
        options={[{ value: '', label: 'All delegations' }, ...delegations.map(d => ({ value: d, label: d })), { value: INDEPENDENTS, label: 'Independents' }]} />
      <GSelect<StatusFilter> className="gv-inv-select" aria-label="Status" value={f.status} onChange={v => onChange({ status: v })}
        options={STATUS_OPTIONS.map(o => ({ value: o.v, label: o.v === 'all' ? 'All statuses' : o.label }))} />
      <GSelect className="gv-inv-select" aria-label="Ticket type" value={f.type} onChange={v => onChange({ type: v })}
        options={[{ value: '', label: 'All tickets' }, ...ticketNames.map(n => ({ value: n, label: n }))]} />
      </FilterSelects>
    </div>
  );
}

export function PersonLine({ p, selected, onToggle, onOpen, money, readOnly, covered = null }: {
  p: PersonRow;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  money: (c: number, currency: string | null) => string;
  readOnly: boolean;
  /** A delegation ticket covers their own (prompt 76): who owes it, never "Nothing owed". */
  covered?: Coverage | null;
}) {
  const role = roleWord(p.role);
  const pending = notAcceptedYet(p.app_status, p.closed);
  return (
    <div
      className="gv-inv-row"
      role="button"
      tabIndex={0}
      data-selected={selected || undefined}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      aria-label={`${p.name}, open their payments`}
    >
      <span onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
        {!readOnly && (
          <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${p.name}`} />
        )}
      </span>
      <div style={{ minWidth: 0 }}>
        {p.to_do > 0 && (
          <p className="gv-inv-flag"><b>{p.to_do}</b> to review</p>
        )}
        <p className="gv-inv-name">{p.name}</p>
        {(role || p.delegation) && (
          <p className="gv-inv-sub">
            {role}
            {role && p.delegation ? ' · ' : null}
            {p.delegation && (p.society_id
              ? <DelegationPopupLink societyId={p.society_id} tab="payments">{p.delegation}</DelegationPopupLink>
              : p.delegation)}
          </p>
        )}
        {!p.claimed && <p className="gv-inv-sub">Not claimed yet</p>}
        {p.closed && <p className="gv-inv-sub">{p.app_status === 'withdrawn' ? 'Withdrawn' : 'Rejected'}</p>}
      </div>
      <div className="gv-inv-nums">
        <div className="gv-inv-num">
          {/* Not accepted yet (prompt 69): not in the Outstanding total, so the amount is soft and never called Outstanding. */}
          {p.owed_cents > 0
            ? (pending ? <b style={{ color: INK_SOFT, fontWeight: 600 }}>{money(p.owed_cents, p.currency)}</b> : <b>{money(p.owed_cents, p.currency)}</b>)
            : covered === 'owed'
              ? <b style={{ fontSize: 14, fontWeight: 700, color: INK }}>Delegation owes ticket</b>
              : covered === 'paid'
                ? <b className="gv-inv-ok">Paid by delegation</b>
                : <b className="gv-inv-ok">Nothing owed</b>}
          <span>{pending ? 'Not accepted yet' : 'Outstanding'}</span>
          {p.next_charge && <span>{money(p.next_charge.cents, p.currency)} by card on {chargeDate(p.next_charge.on)}</span>}
        </div>
        <div className="gv-inv-num">
          <b style={{ color: FOREST }}>{money(p.paid_cents, p.currency)}</b>
          <span>Paid</span>
        </div>
      </div>
    </div>
  );
}
