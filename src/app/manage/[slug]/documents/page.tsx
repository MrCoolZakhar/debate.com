'use client';

// Conference Documents (prompt 129, 16 Oct 2026; Financials look since prompt
// 131): ONE page, no tabs. From a wide screen up it is two equal columns that
// fit the viewport with no page scroll, every card a Financials DashCard (3D
// emoji hanging over its top-left corner, an "i" beside the title):
//   LEFT   Position Papers and Study Guides: 24 committees a page, two or three
//          across, Page 1 of N with arrows past that; each row opens its pop-up
//          (CommitteeDocsPopup).
//   RIGHT  Things to Do (DocumentsTodo) and Additional Documents, stacked,
//          sharing the column's height.
// Below the breakpoint the columns stack and the page scrolls.
//
// Deep links: ?committee=<id> (with &pane=settings) opens that committee's
// pop-up; ?tab=everyone&doc=<id> opens that document's returned copies. Both
// leave the URL once read (replaceUrlInPlace).

import PageTitle from '@/app/manage/[slug]/PageTitle';
import { useState, useEffect, useCallback } from 'react';
import {  ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import DocumentsTodo from './DocumentsTodo';
import AdditionalDocuments from './AdditionalDocuments';
import { fetchDocsOverview, type DocsOverview } from '@/lib/conferenceDocuments';
import CommitteeDocsPopup, { CommitteeLogo, formatDate, shortName, type CommitteeDoc, type DocsPane } from './CommitteeDocsPopup';
import { useManage } from '@/app/manage/[slug]/layout';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { useNow } from '@/lib/useNow';
import { NEU } from '@/components/neu';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS, DashCard } from '../financials/dashboardKit';

const OUTFIT = "var(--font-brand), sans-serif";
const PER_PAGE = 24;
const GREEN = '#2F6644';

interface GuideMark { conference_committee_id: string; is_published: boolean; title?: string | null }

/** The three lines on a committee row: the full sentence (its tooltip and
 *  accessible name) and the short words drawn beside the line's icon. Every
 *  date carries its year ("Releases 1 Dec 2026"). */
function studyGuideLine(c: CommitteeDoc, guides: GuideMark[], now: number): { text: string; short: string; on: boolean } {
  const mine = guides.filter(g => g.conference_committee_id === c.id);
  const at = c.study_guides_publish_at ? new Date(c.study_guides_publish_at).getTime() : null;
  if (mine.some(g => g.is_published) || (mine.length > 0 && at !== null && at <= now)) return { text: 'Study guide published', short: 'Published', on: true };
  if (mine.length > 0 && at !== null && at > now) return { text: `Study guide releases ${formatDate(c.study_guides_publish_at!)}`, short: `Releases ${formatDate(c.study_guides_publish_at!)}`, on: false };
  return { text: 'Study guide not published', short: 'Not published', on: false };
}

function CommitteeCard({ c, guides, now, onOpen }: {
  c: CommitteeDoc;
  guides: GuideMark[];
  now: number;
  onOpen: (pane: DocsPane) => void;
}) {
  const sg = studyGuideLine(c, guides, now);
  const label = shortName(c);
  const papers = !c.pp_submissions_enabled ? 'Papers off' : c.position_paper_deadline ? `Papers due ${formatDate(c.position_paper_deadline)}` : 'Papers on';
  return (
    <article className="gv-docs-ccard">
      <button type="button" className="gv-docs-open" onClick={() => onOpen('submissions')} aria-label={`${c.name}: see its papers`}>
        <CommitteeLogo c={c} size={38} />
        <span className="min-w-0">
          <b>{label}</b>
          <small><span style={{ color: sg.on ? GREEN : undefined }}>{sg.text}</span>, <span style={{ color: c.pp_submissions_enabled ? GREEN : undefined }}>{papers.toLowerCase()}</span></small>
        </span>
      </button>
      <button type="button" className="gv-docs-edit" onClick={() => onOpen('settings')}>Edit</button>
    </article>
  );
}

export default function DocumentsPage() {
  const now = useNow();
  const { conference } = useManage();
  const { session } = useAuth();
  /** The stable half of `session`: loaders key on the token string, never the
   *  session object (CLAUDE.md §6, "No page reloads by itself"). */
  const accessToken = session?.access_token;

  const [committees, setCommittees] = useState<CommitteeDoc[]>([]);
  const [guides, setGuides] = useState<GuideMark[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<{ id: string; pane: DocsPane } | null>(null);
  const [deepDocId, setDeepDocId] = useState<string | null>(null);
  const [deepCommittee, setDeepCommittee] = useState<{ id: string; pane: DocsPane } | null>(null);
  // The overview when docs_extra is on for the conference (returned copies, View
  // submissions, step 4); null when off or unreadable, undefined while pending.
  const [overview, setOverview] = useState<DocsOverview | null | undefined>(undefined);
  const extraOn = !!overview;
  // Bumped after anything that may change Things to Do.
  const [todoVersion, setTodoVersion] = useState(0);
  const conferenceIdForMode = conference?.id ?? null;
  useEffect(() => {
    if (!conferenceIdForMode || !accessToken) return;
    let alive = true;
    void fetchDocsOverview(conferenceIdForMode).then(res => { if (alive) setOverview(res.ok && res.enabled ? res : null); });
    return () => { alive = false; };
    // Keyed on whether a token exists, never on its value (a refresh must not refetch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conferenceIdForMode, !!accessToken]);

  // Deep links, read once.
  useEffect(() => {
    const url = new URL(window.location.href);
    const committee = url.searchParams.get('committee');
    const pane: DocsPane = url.searchParams.get('pane') === 'settings' ? 'settings' : 'submissions';
    const doc = url.searchParams.get('tab') === 'everyone' ? url.searchParams.get('doc') : null;
    if (!committee && !doc && !url.searchParams.has('tab')) return;
    void Promise.resolve().then(() => {
      if (committee) setDeepCommittee({ id: committee, pane });
      if (doc) setDeepDocId(doc);
    });
    ['committee', 'pane', 'tab', 'doc'].forEach(k => url.searchParams.delete(k));
    replaceUrlInPlace(url.pathname + url.search + url.hash);
  }, []);

  const loadCommittees = useCallback(async () => {
    if (!conference || !accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await supabase
      .from('conference_committees')
      .select('id, name, abbreviation, logo_url, committee_type, position_paper_deadline, pp_submissions_enabled, pp_required, study_guides_publish_at, notification_email')
      .eq('conference_id', conference.id)
      .order('name', { ascending: true });
    // A failed read keeps what is on screen: it must never look like "no committees yet".
    if (error) { setLoadFailed(true); setLoading(false); return; }
    setLoadFailed(false);
    const rows = (data ?? []) as CommitteeDoc[];
    setCommittees(rows);
    if (rows.length > 0) {
      const { data: g } = await supabase
        .from('study_guides')
        .select('conference_committee_id, is_published, title')
        .in('conference_committee_id', rows.map(r => r.id));
      setGuides((g ?? []) as GuideMark[]);
    } else {
      setGuides([]);
    }
    setLoading(false);
  }, [conference, accessToken]);

  useEffect(() => { void Promise.resolve().then(() => loadCommittees()); }, [loadCommittees]);

  // A committee opened from a deep link: its pop-up, and the page that holds it.
  if (deepCommittee && committees.length > 0) {
    const ix = committees.findIndex(c => c.id === deepCommittee.id);
    setDeepCommittee(null);
    if (ix >= 0) {
      setPage(Math.floor(ix / PER_PAGE));
      setOpen(deepCommittee);
    }
  }

  if (!conference) return null;

  const pages = Math.max(1, Math.ceil(committees.length / PER_PAGE));
  const safePage = Math.min(page, pages - 1);
  const shown = committees.slice(safePage * PER_PAGE, safePage * PER_PAGE + PER_PAGE);
  const openCommittee = open ? committees.find(c => c.id === open.id) ?? null : null;
  // Each committee's study guide title, for the pop-up's copy view.
  const guideTitles = new Map(guides.map(g => [g.conference_committee_id, g.title ?? 'Study guide'] as const));

  return (
    <div className="gv-docs-page gv-page">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{PAGE_CSS}</style>
      <PageTitle title="Documents" />

      <div className="gv-docs-grid">
        {/* LEFT: Position Papers and Study Guides */}
        <DashCard
          title="Position Papers and Study Guides"
          hint="Each committee's study guide and position papers. Open a committee to see its papers or change its release date, submissions and deadline"
          className="gv-docs-dash gv-docs-left"
        >
          {loading ? (
            <div className="gv-docs-committees" aria-busy="true">
              {[0, 1, 2, 3, 4].map(i => <div key={i} className="gv-fd-ph" style={{ height: 74 }} />)}
            </div>
          ) : loadFailed && committees.length === 0 ? (
            <div className="flex flex-col items-center gap-4" style={{ padding: '32px 12px' }}>
              <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, color: '#1C1410' }}>Your committees could not load</p>
              <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { setLoading(true); void loadCommittees(); }}>Try again</button>
            </div>
          ) : committees.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px 12px' }}>
              <p style={{ fontFamily: OUTFIT, fontSize: 22, fontWeight: 800, color: '#1C1410', marginBottom: 6 }}>No committees yet</p>
              <p style={{ fontFamily: OUTFIT, fontSize: 15, color: NEU.inkSoft, marginBottom: 20 }}>Add committees before managing documents.</p>
              <Link
                href={`/manage/${conference.slug}/committees`}
                style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 15, color: '#EED98A', background: 'linear-gradient(90deg,#1B3828 0%,#2A5A3C 100%)', borderRadius: 12, padding: '0 22px', minHeight: 48, lineHeight: '48px', textDecoration: 'none', display: 'inline-block' }}
              >
                Add committees
              </Link>
            </div>
          ) : (
            <>
              <div className="gv-docs-committees">
                {shown.map(c => (
                  <CommitteeCard key={c.id} c={c} guides={guides} now={now} onOpen={pane => setOpen({ id: c.id, pane })} />
                ))}
              </div>
              {pages > 1 && (
                <div className="gv-docs-pager">
                  <span>Page {safePage + 1} of {pages}</span>
                  <button type="button" className="gv-docs-arrow" aria-label="Previous committees" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                    <ChevronLeft size={18} strokeWidth={2.4} aria-hidden />
                  </button>
                  <button type="button" className="gv-docs-arrow" aria-label="More committees" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>
                    <ChevronRight size={18} strokeWidth={2.4} aria-hidden />
                  </button>
                </div>
              )}
            </>
          )}
        </DashCard>

        {/* RIGHT: Things to Do, then Additional Documents (prompt 130). */}
        <div className="gv-docs-col gv-docs-right">
          <DocumentsTodo
            conferenceId={conference.id}
            extraOn={extraOn}
            version={todoVersion}
            onReviewed={() => { void loadCommittees(); }}
          />
          <AdditionalDocuments
            conferenceId={conference.id}
            overview={overview}
            initialDocId={deepDocId}
            onInitialDocUsed={() => setDeepDocId(null)}
            onChanged={() => setTodoVersion(v => v + 1)}
          />
        </div>
      </div>

      {open && openCommittee && (
        <CommitteeDocsPopup
          key={openCommittee.id}
          conferenceId={conference.id}
          conferenceSlug={conference.slug}
          committee={openCommittee}
          committees={committees}
          guideTitles={guideTitles}
          initialPane={open.pane}
          onCommitteeChange={next => setCommittees(prev => prev.map(c => (c.id === next.id ? next : c)))}
          onClose={() => { setOpen(null); void loadCommittees(); setTodoVersion(v => v + 1); }}
        />
      )}
    </div>
  );
}

// From 1100px wide the page is the viewport. The left card holds up to 24
// committees, two or three across (Peter, 23 Dec 2026: "Documents could show
// more on one page"); the right column's two cards share its height. Below that
// the columns stack and the page scrolls.
const PAGE_CSS = `
.gv-docs-page{display:flex;flex-direction:column;width:100%;box-sizing:border-box}
.gv-docs-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;min-height:0}
.gv-docs-dash{min-width:0;min-height:0}
.gv-docs-dash .gv-st-card-head{margin-bottom:10px}
.gv-docs-dash .gv-st-card-title{font-size:20px;letter-spacing:-0.02em;line-height:1.15}
.gv-docs-committees{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:2px 18px;align-content:start}
.gv-docs-ccard{display:flex;align-items:center;gap:10px;min-width:0;font-family:${OUTFIT};border-radius:14px;margin:0 -8px;padding:0 8px;transition:background-color .15s}
.gv-docs-ccard:hover{background:#F7F2E6}
.gv-docs-open{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:6px 0;border:0;background:none;color:#1C1410;font-family:inherit;text-align:start;cursor:pointer}
.gv-docs-open b{display:block;font-size:16px;font-weight:800;letter-spacing:-0.015em;line-height:1.2;overflow-wrap:anywhere}
.gv-docs-open small{display:block;font-size:13px;line-height:1.3;color:${NEU.inkSoft};margin-top:1px}
.gv-docs-edit{flex:none;border:0;background:none;padding:0 0 1px;font:700 14px ${OUTFIT};color:#1C1410;box-shadow:0 2px 0 #1C1410;cursor:pointer}
.gv-docs-edit:hover{opacity:.65}
.gv-docs-open:focus,.gv-docs-edit:focus{outline:none}
.gv-docs-open:focus-visible,.gv-docs-edit:focus-visible{outline:2px solid #B6871F;outline-offset:2px;border-radius:8px}
.gv-docs-right{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0}
.gv-docs-pager{display:flex;align-items:center;justify-content:flex-end;gap:6px;padding-top:12px;font-family:${OUTFIT};font-size:13.5px;font-weight:600;color:${NEU.inkSoft};font-variant-numeric:tabular-nums}
.gv-docs-pager span{margin-right:4px}
.gv-docs-arrow{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border:none;border-radius:999px;background:#FAF8F3;color:#1B3828;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(27,56,40,0.12)}
.gv-docs-arrow:disabled{opacity:0.35;cursor:default}
.gv-docs-arrow:focus{outline:none}
.gv-docs-arrow:focus-visible{outline:2px solid #1B3828;outline-offset:2px}
@media (min-width:1100px){
  .gv-docs-page{height:calc(100dvh - var(--gv-mtop));overflow:hidden}
  .gv-docs-grid{flex:1 1 auto;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
  .gv-docs-committees{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:none;overflow-x:hidden;padding:0 8px;margin:0 -8px}
  .gv-docs-right{height:100%}
  .gv-docs-right>.gv-docs-dash{flex:1 1 0;box-sizing:border-box;overflow:auto;scrollbar-width:none}
}
`;
