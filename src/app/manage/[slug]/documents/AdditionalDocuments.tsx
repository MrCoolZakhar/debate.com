'use client';

/**
 * The conference's other documents (rules of procedure, a schedule, a consent form): the last
 * column of the Documents page (Peter, 23 Dec 2026: "an extra column for other documents too").
 * Each one is a row: press it to open the file, or its copies when people send them back.
 *
 * Everything else opens in ONE pop-up whose content changes (owner: a pop-up never opens
 * another one on top of itself): the full list (ConferenceDocsTab: order, download, remove),
 * the add flow, Edit, and a document's submissions.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { canPreviewDoc, downloadConferenceDoc, fetchDocsOverview, loadConferenceDocs, openConferenceDoc, type ConferenceDoc, type DocsOverview, type DocsOverviewItem } from '@/lib/conferenceDocuments';
import { notifyErr } from '@/lib/appNotify';
import { audienceLine, kindIcon } from './docsTabKit';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS, DashCard, IconDisc } from '../financials/dashboardKit';
import ConferenceDocsTab from './ConferenceDocsTab';
import DocumentPopup, { type EditableDoc } from './DocumentPopup';
import DocumentReturnsPopup from './DocumentReturnsPopup';

type View =
  | { kind: 'list' }
  | { kind: 'add' }
  | { kind: 'edit'; doc: EditableDoc }
  | { kind: 'returns'; doc: DocsOverviewItem };

export default function AdditionalDocuments({ conferenceId, overview, initialDocId, onInitialDocUsed, onChanged, addRequest = 0 }: {
  conferenceId: string;
  /** Goes up by one on each press of the page's "Add a file": opens the add flow. */
  addRequest?: number;
  /** The page's own overview read: undefined while pending, null when docs_extra
   *  is off or the read failed. It gives the first count without a second read. */
  overview: DocsOverview | null | undefined;
  /** ?tab=everyone&doc=<id>: open that document's submissions once. */
  initialDocId?: string | null;
  onInitialDocUsed?: () => void;
  /** Something changed here (the page refreshes Things to Do). */
  onChanged?: () => void;
}) {
  /** docs_extra on: step 4 of the add flow. */
  const extra = !!overview;
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [docs, setDocs] = useState<(ConferenceDoc | DocsOverviewItem)[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [seenAdd, setSeenAdd] = useState(addRequest);
  /** null = closed. The one pop-up shows one view at a time. */
  const [view, setView] = useState<View | null>(null);
  const [listKey, setListKey] = useState(0);
  const [flowSize, setFlowSize] = useState<'narrow' | 'wide'>('narrow');
  const [deepDoc, setDeepDoc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDocs = useCallback(async () => {
    if (!userId) return;
    if (extra) {
      const res = await fetchDocsOverview(conferenceId);
      setFailed(!res.ok);
      if (res.ok) setDocs(res.documents);
      return;
    }
    const c = await getFreshAuthedClient();
    if (!c) { setFailed(true); return; }
    const res = await loadConferenceDocs(c, conferenceId);
    setFailed(res.kind !== 'ok');
    if (res.kind === 'ok') setDocs(res.docs);
  }, [userId, extra, conferenceId]);

  // The first list: from the page's read, or the classic read when that is off.
  useEffect(() => {
    if (overview === undefined) return;
    void Promise.resolve().then(() => { if (overview) setDocs(overview.documents); else void loadDocs(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overview, userId, conferenceId]);

  // A ?doc= deep link opens the list, which opens that document's copies.
  if (initialDocId && deepDoc !== initialDocId) {
    setDeepDoc(initialDocId);
    setView({ kind: 'list' });
  }

  if (addRequest !== seenAdd) {
    setSeenAdd(addRequest);
    setFlowSize('narrow');
    setView({ kind: 'add' });
  }

  async function openDoc(doc: ConferenceDoc | DocsOverviewItem) {
    const client = await getFreshAuthedClient();
    // A Word file cannot be shown in a tab, so it downloads.
    const ok = !client ? false
      : doc.url || canPreviewDoc(doc.mime_type, doc.file_name) ? await openConferenceDoc(client, doc as unknown as ConferenceDoc)
      : await downloadConferenceDoc(client, doc);
    if (!ok) notifyErr('That document could not open. Try again.', 'conference-docs');
  }

  const refresh = () => { setListKey(k => k + 1); void loadDocs(); onChanged?.(); };
  const toList = () => { if (saving) return; setView({ kind: 'list' }); setListKey(k => k + 1); };
  const close = () => { if (saving) return; setView(null); refresh(); };
  const onFlowSize = useCallback((size: 'narrow' | 'wide') => setFlowSize(size), []);

  const inFlow = view?.kind === 'add' || view?.kind === 'edit';
  const panelClass = view?.kind === 'returns' ? 'gv-cd-rev'
    : inFlow ? (flowSize === 'wide' ? 'gv-cd-rev' : 'gv-cd-pop')
    : 'gv-adoc-pop';
  const label = view?.kind === 'add' ? 'Add a document'
    : view?.kind === 'edit' ? 'Edit the document'
    : view?.kind === 'returns' ? `Submissions for ${view.doc.title}`
    : 'Other Documents';

  return (
    <>
      <style>{CARD_CSS}</style>
      <DashCard
        title="Other Documents"
        hint="Documents you share with participants, like Rules of Procedure or a consent form. You can ask them to send a copy back"
        className="gv-docs-dash gv-adoc-card"
      >
        {failed && !docs ? (
          <p className="gv-adoc-none" role="alert">
            Your documents could not load.{' '}<button type="button" className="gv-adoc-link" onClick={() => { setFailed(false); void loadDocs(); }}>Try again</button>
          </p>
        ) : !docs ? (
          <div className="flex flex-col gap-2.5" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="gv-fd-ph" style={{ height: 52 }} />)}</div>
        ) : docs.length === 0 ? (
          <p className="gv-adoc-none">Share your rules, a schedule or a consent form here</p>
        ) : (
          <>
            <ul className="gv-adoc-list">
              {docs.map(doc => {
                const back = 'returned' in doc && doc.ask_back ? doc : null;
                return (
                  <li key={doc.id}>
                    <button type="button" className="gv-adoc-open" onClick={() => { void openDoc(doc); }}>
                      <IconDisc icon={kindIcon(doc.kind)} size={36} />
                      <span className="min-w-0"><b>{doc.title}</b><small>{audienceLine(doc.visible_to)}</small></span>
                    </button>
                    <span className="gv-adoc-acts">
                      {back && <button type="button" className="gv-adoc-link" onClick={() => setView({ kind: 'returns', doc: back })}>{back.returned} of {back.audience} sent back</button>}
                      <button type="button" className="gv-adoc-link" onClick={() => { setFlowSize('wide'); setView({ kind: 'edit', doc }); }} aria-label={`Edit ${doc.title}`}>Edit</button>
                    </span>
                  </li>
                );
              })}
            </ul>
            <button type="button" className="gv-adoc-link gv-adoc-all" onClick={() => setView({ kind: 'list' })}>Reorder or remove</button>
          </>
        )}
      </DashCard>

      {view && (
        <>
          <style>{PURCHASE_CSS}</style>
          <style>{STORE_CSS}</style>
          <style>{DASH_CSS}</style>
          <PurchaseShell tone="light" label={label} onClose={close} panelClass={panelClass} testId="additional-documents">
            {view.kind === 'list' && (
              <div className="gv-adoc-pop-body">
                <div className="gv-adoc-pop-head">
                  <h2 className="gv-fd-pop-title" style={{ margin: 0 }}>Other Documents</h2>
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { setFlowSize('narrow'); setView({ kind: 'add' }); }}>Add a file</button>
                </div>
                <ConferenceDocsTab
                  key={listKey}
                  conferenceId={conferenceId}
                  initialDocId={initialDocId}
                  onInitialDocUsed={onInitialDocUsed}
                  onViewSubmissions={doc => setView({ kind: 'returns', doc })}
                  onEdit={doc => { setFlowSize('wide'); setView({ kind: 'edit', doc }); }}
                />
              </div>
            )}

            {inFlow && (
              <div className="gv-adoc-flow">
                {view.kind === 'edit' && (
                  <button type="button" className="gv-st-link gv-adoc-back" disabled={saving} onClick={toList}>
                    <ArrowLeft size={16} strokeWidth={2.4} aria-hidden /> Back to Documents
                  </button>
                )}
                <DocumentPopup
                  key={view.kind === 'edit' ? `edit-${view.doc.id}` : 'add'}
                  embedded
                  conferenceId={conferenceId}
                  extra={extra}
                  editing={view.kind === 'edit' ? view.doc : null}
                  onClose={toList}
                  onSaved={() => { setSaving(false); refresh(); setView({ kind: 'list' }); }}
                  onBackToList={view.kind === 'add' ? toList : undefined}
                  onPanelChange={onFlowSize}
                  onBusyChange={setSaving}
                />
              </div>
            )}

            {view.kind === 'returns' && (
              <DocumentReturnsPopup
                embedded
                documentId={view.doc.id}
                title={view.doc.title}
                onBack={toList}
                onClose={close}
              />
            )}
          </PurchaseShell>
        </>
      )}
    </>
  );
}

const CARD_CSS = `
.gv-adoc-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.gv-adoc-list li{display:flex;flex-direction:column;border-radius:14px;margin:0 -8px;padding:7px 8px;transition:background-color .15s}
.gv-adoc-list li:hover{background:#F7F2E6}
.gv-adoc-open{display:flex;align-items:center;gap:11px;width:100%;padding:0;border:0;background:none;color:#1C1410;font-family:var(--font-brand),sans-serif;text-align:start;cursor:pointer}
.gv-adoc-open b{display:block;font-size:15.5px;font-weight:800;letter-spacing:-.01em;line-height:1.25;overflow-wrap:anywhere}
.gv-adoc-open small{display:block;margin-top:1px;font-size:13px;line-height:1.3;color:#5C5248}
.gv-adoc-acts{display:flex;flex-wrap:wrap;gap:4px 16px;padding:5px 0 2px 47px}
.gv-adoc-link{border:0;background:none;padding:0;font:700 13.5px var(--font-brand),sans-serif;color:#1C1410;text-decoration:underline;text-decoration-thickness:1.5px;text-underline-offset:3px;cursor:pointer}
.gv-adoc-link:hover{opacity:.65}
.gv-adoc-all{align-self:flex-start;margin-top:14px;font-size:14px}
.gv-adoc-open:focus,.gv-adoc-link:focus{outline:none}
.gv-adoc-open:focus-visible,.gv-adoc-link:focus-visible{outline:2px solid #B6871F;outline-offset:3px;border-radius:8px}
.gv-adoc-none{margin:6px 0 4px;font-family:var(--font-brand),sans-serif;font-size:15px;line-height:1.45;color:#5C5248}
.gv-buy-panel.gv-adoc-pop{max-width:1040px;width:100%;min-height:0;max-height:calc(100dvh - 48px)}
.gv-buy-panel.gv-adoc-pop .gv-buy-body{flex-direction:column;min-height:0;overflow-y:auto}
.gv-adoc-pop-body{padding:26px 28px 28px;display:flex;flex-direction:column;gap:18px;width:100%;box-sizing:border-box}
.gv-adoc-pop-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-right:44px}
.gv-adoc-flow{display:flex;flex-direction:column;min-height:0;height:100%;width:100%}
.gv-adoc-back{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;margin:20px 28px 0}
@media (max-width:743px){.gv-buy-panel.gv-adoc-pop{max-height:100dvh;height:100dvh;border-radius:0}
  .gv-buy-panel.gv-adoc-pop .gv-buy-x{top:calc(12px + env(safe-area-inset-top,0px))}}
`;
