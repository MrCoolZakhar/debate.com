'use client';

// DocumentsExtraTab.tsx — the Documents for Everyone list when Document Uploads
// is switched on for the conference (prompt 111). Every read is
// conference_documents_overview; adding and editing go through
// save_conference_document (DocumentPopup), Remove through
// remove_conference_document (the row stops showing, the stored file and every
// returned copy are kept), and "Returned copies" opens DocumentReturnsPopup.
// The move arrows write sort_order exactly as the classic tab does.
// It is drawn inside the View Documents pop-up (prompt 130): rows with
// "{n} of {m} sent back", Edit, View submissions (the caller swaps the pop-up
// to that document's copies), the arrows and Remove.

import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FileText } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import {
  canPreviewDoc, downloadConferenceDoc, fetchDocsOverview, formatDocSize, linkHost, openConferenceDoc, removeConferenceDocument,
  type ConferenceDoc, type DocsOverview, type DocsOverviewItem,
} from '@/lib/conferenceDocuments';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS, IconDisc, TINT_GOLD } from '../financials/dashboardKit';
import { CD_CSS, EXTRA_CSS, audienceLine, kindIcon } from './docsTabKit';
import { formatDate } from './CommitteeDocsPopup';

export default function DocumentsExtraTab({ conferenceId, initial, initialDocId, onInitialDocUsed, onViewSubmissions, onEdit }: {
  conferenceId: string;
  initial: DocsOverview;
  /** View submissions: the caller shows that document's copies. */
  onViewSubmissions: (doc: DocsOverviewItem) => void;
  /** Edit: the caller turns its pop-up into the edit flow (prompt 131). */
  onEdit: (doc: DocsOverviewItem) => void;
  /** From ?doc=: open that document's submissions once. */
  initialDocId?: string | null;
  onInitialDocUsed?: () => void;
}) {
  const [overview, setOverview] = useState<DocsOverview>(initial);
  const [busy, setBusy] = useState(false);
  /** Remove asks on the row itself (never a pop-up on a pop-up). */
  const [asking, setAsking] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const res = await fetchDocsOverview(conferenceId);
    if (res.ok) setOverview(res);
  }, [conferenceId]);

  // The ?doc= deep link opens that document's submissions, once.
  useEffect(() => {
    if (!initialDocId) return;
    const doc = overview.documents.find(d => d.id === initialDocId);
    if (doc) void Promise.resolve().then(() => onViewSubmissions(doc));
    onInitialDocUsed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDocId]);

  const docs = overview.documents;

  async function move(index: number, dir: -1 | 1) {
    if (busy) return;
    const target = index + dir;
    if (target < 0 || target >= docs.length) return;
    const previous = overview;
    const next = [...docs];
    [next[index], next[target]] = [next[target], next[index]];
    const renumbered = next.map((d, i) => ({ ...d, sort_order: i }));
    const changed = renumbered.filter(d => docs.find(p => p.id === d.id)?.sort_order !== d.sort_order);
    setOverview({ ...overview, documents: renumbered });
    setBusy(true);
    const supabase = await getFreshAuthedClient();
    const results = supabase ? await Promise.all(changed.map(d =>
      supabase.from('conference_documents').update({ sort_order: d.sort_order }).eq('id', d.id).select('id'),
    )) : null;
    setBusy(false);
    const failed = !results || results.some(r => r.error || (r.data ?? []).length === 0);
    if (failed) {
      setOverview(previous);
      notifyErr("Couldn't change the order. Please try again.", 'conference-docs');
      void reload();
    }
  }

  async function remove(doc: DocsOverviewItem) {
    if (busy) return;
    setBusy(true);
    const res = await removeConferenceDocument(doc.id);
    setBusy(false);
    if (!res.ok) { notifyErr(res.error, 'conference-docs'); return; }
    notifyOk('Document removed', 'conference-docs');
    void reload();
  }

  async function open(doc: DocsOverviewItem) {
    const client = await getFreshAuthedClient();
    const ok = client ? await openConferenceDoc(client, doc as unknown as ConferenceDoc) : false;
    if (!ok) notifyErr("Couldn't open the document. Please try again.", 'conference-docs');
  }

  async function download(doc: DocsOverviewItem) {
    const client = await getFreshAuthedClient();
    const ok = client ? await downloadConferenceDoc(client, doc) : false;
    if (!ok) notifyErr("Couldn't download the document. Please try again.", 'conference-docs');
  }

  return (
    <div className="gv-st flex flex-col gap-6">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{CD_CSS}</style>
      <style>{EXTRA_CSS}</style>

      {docs.length === 0 ? (
        <section className="gv-st-card gv-fd-card">
          <div className="gv-cd-empty">
            <IconDisc icon={{ emoji: 'Scroll', lucide: FileText, tint: TINT_GOLD }} size={72} />
            <p className="gv-cd-empty-title">No documents yet</p>
          </div>
        </section>
      ) : (
        <ul className="gv-cd-rows" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {docs.map((doc, i) => {
            const source = doc.url ? linkHost(doc.url) : [doc.file_name, formatDocSize(doc.file_size_bytes)].filter(Boolean).join(', ');
            const some = (doc.visible_to ?? []).length > 0;
            return (
              <li key={doc.id} className="gv-cd-row">
                <IconDisc icon={kindIcon(doc.kind)} size={54} />
                <div className="gv-cd-row-main">
                  <p className="gv-cd-row-title">{doc.title}</p>
                  <p className="gv-cd-row-sub">{source || 'No file'}</p>
                  {doc.description && <p className="gv-cd-row-desc" title={doc.description}>{doc.description}</p>}
                  {doc.ask_back && (
                    <p className="gv-cd-row-ret">
                      <span><b>{doc.returned}</b> of {doc.audience} sent back</span>
                      {doc.to_review > 0 && <span className="gv-cd-gold">{doc.to_review} to review</span>}
                      {(doc.due_at || doc.due_label) && <span>Due {doc.due_at ? formatDate(doc.due_at) : doc.due_label}</span>}
                      {doc.required && <span style={{ fontWeight: 700 }}>Required</span>}
                    </p>
                  )}
                  <span className="gv-cd-row-who" data-some={some}>
                    {audienceLine(doc.visible_to)}{doc.accepted_only ? '' : ' · Including applicants under review'}
                  </span>
                </div>
                <div className="gv-cd-row-actions">
                  {/* Open where the browser can show it (a link, a PDF, an image) and Download for
                      every file, side by side (prompt 143); a Word file only downloads. */}
                  {(doc.url || canPreviewDoc(doc.mime_type, doc.file_name)) && (
                    <button type="button" className="gv-st-btn gv-st-outline" onClick={() => open(doc)}>Open</button>
                  )}
                  {!doc.url && doc.file_path && (
                    <button type="button" className="gv-st-btn gv-st-outline" onClick={() => download(doc)}>Download</button>
                  )}
                  <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => onEdit(doc)}>Edit</button>
                  {doc.ask_back && (
                    <button type="button" className="gv-st-btn gv-st-outline" onClick={() => onViewSubmissions(doc)}>
                      View submissions
                    </button>
                  )}
                  <button type="button" className="gv-cd-move" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${doc.title} up`} title="Move up">
                    <ArrowUp size={19} strokeWidth={2.4} />
                  </button>
                  <button type="button" className="gv-cd-move" disabled={busy || i === docs.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${doc.title} down`} title="Move down">
                    <ArrowDown size={19} strokeWidth={2.4} />
                  </button>
                  <button type="button" className="gv-st-link gv-cd-del" style={{ padding: '0 8px', minHeight: 44 }} disabled={busy} onClick={() => setAsking(doc.id)}>Remove</button>
                </div>
                {asking === doc.id && (
                  <div className="gv-cd-ask" role="alert">
                    <span>Remove &ldquo;{doc.title}&rdquo;? It leaves every participant&apos;s page. Copies already sent back are kept.</span>
                    <span className="gv-cd-ask-btns">
                      <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => setAsking(null)}>Keep</button>
                      <button type="button" className="gv-st-btn gv-cd-ask-yes" disabled={busy} onClick={() => { setAsking(null); void remove(doc); }} autoFocus>Remove</button>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

    </div>
  );
}
