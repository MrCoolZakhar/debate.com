'use client';

/**
 * Financials → Receipts (prompt 89, 10 Dec 2026; was Invoices and Receipts,
 * prompt 98). A formal receipt in the conference's own name and numbering for
 * payments already made, built like Invoices: one row per person who paid
 * (financials_payments grouped by application on the client, newest payment
 * first), and a click opens that person's pop-up, where their payments are
 * ticked and "Generate receipt" makes one (create_money_document). A payment
 * with refunds offers a refund receipt there too (prompt 109).
 * The first visit opens "Your Invoice Details" (get / save_invoice_settings);
 * the "Invoice details" button reopens it. ?doc=<id> opens that document.
 * Invoices for what someone still owes are made from the Invoices page.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { FileText, Settings2 } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { GavelIcon } from '@/components/GavelIcon';
import { PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { friendlyError } from '@/lib/friendlyError';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { STORE_CSS } from '../../store/storeKit';
import { DASH_CSS, READ_ONLY_LINE } from '../dashboardKit';
import { INV_CSS, PAGE_SIZE } from '../invoices/PeopleList';
import { DOCS_CSS } from './docsKit';
import {
  readDocuments, readInvoiceSettings, readPayments,
  type DocumentRow, type InvoiceSettings, type MoneyPayment,
} from './documentsApi';
import {
  NO_FILTERS, RECEIPTS_CSS, ReceiptPersonLine, ReceiptsFiltersBar, filterPeople, groupPeople, type ReceiptFilters,
} from './DocsLists';
import InvoiceDetailsPopup from './InvoiceDetailsPopup';
import DocumentEditor from './DocumentEditor';
import ReceiptsPersonPopup from './ReceiptsPersonPopup';

export default function ReceiptsPage() {
  const { conference, financialsReadOnly } = useManage();
  const pathname = usePathname();
  const params = useSearchParams();
  const conferenceId = conference?.id ?? null;

  const [settings, setSettings] = useState<InvoiceSettings | null>(null);
  const [payments, setPayments] = useState<MoneyPayment[] | null>(null);
  const [docs, setDocs] = useState<DocumentRow[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useState<ReceiptFilters>(NO_FILTERS);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editor, setEditor] = useState<string | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const autoOpened = useRef(false);
  const docParamDone = useRef(false);

  useEffect(() => {
    if (!conferenceId) return;
    let alive = true;
    Promise.all([readInvoiceSettings(conferenceId), readPayments(conferenceId), readDocuments(conferenceId)])
      .then(([s, p, d]) => { if (!alive) return; setSettings(s); setPayments(p); setDocs(d); setError(''); })
      .catch(e => { if (alive) setError(friendlyError(e, 'Your receipts could not be read. Try again in a moment.')); });
    return () => { alive = false; };
  }, [conferenceId, attempt]);

  const reload = useCallback(() => setAttempt(a => a + 1), []);

  // First visit: the walkthrough opens by itself once.
  useEffect(() => {
    if (!settings || settings.settings || autoOpened.current || financialsReadOnly) return;
    autoOpened.current = true;
    void Promise.resolve().then(() => setDetailsOpen(true));
  }, [settings, financialsReadOnly]);

  // ?doc=<id> opens that document once.
  useEffect(() => {
    if (docParamDone.current) return;
    const id = params.get('doc');
    if (!id) return;
    docParamDone.current = true;
    void Promise.resolve().then(() => setEditor(id));
  }, [params]);

  const people = useMemo(() => groupPeople(payments ?? [], docs ?? []), [payments, docs]);
  const filtered = useMemo(() => filterPeople(people, filters), [people, filters]);

  if (!conference) return null;

  const ready = !!settings?.settings;
  const page = filtered.slice(0, shown);
  const person = personId ? people.find(p => p.applicationId === personId) ?? null : null;
  const docName = (id: string) => {
    const d = (docs ?? []).find(x => x.document_id === id);
    return (d?.application_id && people.find(p => p.applicationId === d.application_id)?.name) || d?.billed_to?.attn || null;
  };

  const closeEditor = () => {
    setEditor(null);
    if (params.get('doc')) {
      const next = new URLSearchParams(params.toString());
      next.delete('doc');
      const qs = next.toString();
      replaceUrlInPlace(qs ? `${pathname}?${qs}` : pathname);
    }
    reload();
  };

  const loading = !settings || !payments || !docs;

  return (
    <div className="gv-st">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{INV_CSS}</style>
      <style>{RECEIPTS_CSS}</style>
      {(detailsOpen || editor || person) ? <><style>{PURCHASE_CSS}</style><style>{DOCS_CSS}</style></> : null}

      {financialsReadOnly && <p className="gv-st-quiet" style={{ marginBottom: 14 }}>{READ_ONLY_LINE}</p>}

      {loading && error ? (
        <p className="gv-st-err" role="alert">
          {error} <button type="button" className="gv-st-link" onClick={() => { setError(''); reload(); }}>Try again</button>
        </p>
      ) : loading ? (
        <div className="gv-fd-ph" style={{ minHeight: 320 }} aria-busy="true" aria-label="Reading your payments" />
      ) : (
        <>
          <div className="flex items-center justify-end gap-3 flex-wrap" style={{ marginBottom: 16 }}>
            <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setDetailsOpen(true)}>
              <Settings2 size={16} strokeWidth={2.4} aria-hidden /> Invoice details
            </button>
          </div>

          {!ready && (
            <div className="gv-st-card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <span className="gv-fd-set-icon" style={{ marginBottom: 0 }} aria-hidden><FileText size={18} strokeWidth={2.2} /></span>
              <p style={{ margin: 0, flex: '1 1 260px', fontSize: 15, fontWeight: 700 }}>Add your invoice details first. They go at the top of every invoice and receipt</p>
              {!financialsReadOnly && <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setDetailsOpen(true)}>Add invoice details</button>}
            </div>
          )}

          {people.length === 0 ? (
            <div className="gv-st-card" style={{ textAlign: 'center', padding: '40px 22px' }}>
              <GavelIcon name="coins" size={84} style={{ margin: '0 auto 12px' }} />
              <p style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>No payments yet</p>
            </div>
          ) : (
            <>
              <ReceiptsFiltersBar f={filters} onChange={patch => { setFilters(f => ({ ...f, ...patch })); setShown(PAGE_SIZE); }} />
              {filtered.length === 0 ? (
                <div className="gv-st-card" style={{ textAlign: 'center', padding: '32px 22px' }}>
                  <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 700 }}>No one matches these filters</p>
                  <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
                </div>
              ) : (
                <div className="gv-inv-list">
                  {page.map(p => <ReceiptPersonLine key={p.applicationId} p={p} onOpen={() => setPersonId(p.applicationId)} />)}
                </div>
              )}
              {filtered.length > shown && (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
                  <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setShown(s => s + PAGE_SIZE)}>
                    Show more ({filtered.length - shown} left)
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {person && (
        <ReceiptsPersonPopup
          person={person}
          conferenceId={conference.id}
          readOnly={financialsReadOnly}
          onClose={() => setPersonId(null)}
          onChanged={reload}
        />
      )}
      {detailsOpen && settings && !person && (
        <InvoiceDetailsPopup
          conferenceId={conference.id}
          initial={settings}
          readOnly={financialsReadOnly}
          onClose={() => setDetailsOpen(false)}
          onSaved={() => { setDetailsOpen(false); reload(); }}
        />
      )}
      {editor && !person && (
        <DocumentEditor
          documentId={editor}
          payerName={docName(editor)}
          readOnly={financialsReadOnly}
          onClose={closeEditor}
          onChanged={reload}
        />
      )}
    </div>
  );
}
