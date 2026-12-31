'use client';

// Conference Documents (Peter, 23 Dec 2026, drawing A: "smaller cards, and an extra column for
// other documents too"). One small white card per committee, how many papers are in as the one
// big number; pressing it opens the committee's papers, Edit its settings (CommitteeDocsPopup).
// The last column holds what waits for a decision (DocumentsTodo, only when there is any) and
// the conference's other documents. From 1100px the page fits the screen; below, it scrolls.
//
// Deep links: ?committee=<id> (with &pane=settings) opens that committee's
// pop-up; ?tab=everyone&doc=<id> opens that document's returned copies. Both
// leave the URL once read (replaceUrlInPlace).

import PageTitle from '@/app/manage/[slug]/PageTitle';
import { useState, useEffect, useCallback } from 'react';
import { Plus } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { chunk, fetchAllRows } from '@/lib/fetchAllRows';
import DocumentsTodo from './DocumentsTodo';
import AdditionalDocuments from './AdditionalDocuments';
import { fetchDocsOverview, type DocsOverview } from '@/lib/conferenceDocuments';
import CommitteeDocsPopup, { CommitteeLogo, formatDate, shortName, type CommitteeDoc, type DocsPane } from './CommitteeDocsPopup';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { useNow } from '@/lib/useNow';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS } from '../financials/dashboardKit';

const OUTFIT = "var(--font-brand), sans-serif";
const GREEN = '#2F6644';
const RED = '#8B2020';

interface GuideMark { conference_committee_id: string; is_published: boolean; title?: string | null }

/** Papers in, out of the countries given to somebody: a country sends one paper. */
interface PaperCount { sent: number; of: number }

function studyGuideLine(c: CommitteeDoc, guides: GuideMark[], now: number): { text: string; colour?: string } {
  const mine = guides.filter(g => g.conference_committee_id === c.id);
  const at = c.study_guides_publish_at ? new Date(c.study_guides_publish_at).getTime() : null;
  if (mine.length === 0) return { text: 'No study guide yet', colour: RED };
  if (mine.some(g => g.is_published) || (at !== null && at <= now)) return { text: 'Study guide is out', colour: GREEN };
  if (at !== null) return { text: `Study guide out ${formatDate(c.study_guides_publish_at!)}` };
  return { text: 'Study guide has no date', colour: RED };
}

function CommitteeCard({ c, guides, count, now, onOpen }: {
  c: CommitteeDoc;
  /** null = the read failed, so nothing is claimed. */
  guides: GuideMark[] | null;
  count: PaperCount | null;
  now: number;
  onOpen: (pane: DocsPane) => void;
}) {
  const sg = guides ? studyGuideLine(c, guides, now) : null;
  const off = !c.pp_submissions_enabled && !count?.sent;
  return (
    <article className="gv-dc">
      {/* The name's button stretches over the whole card; Edit sits above it. */}
      <button type="button" className="gv-dc-open" title={c.name} onClick={() => onOpen('submissions')} aria-label={`${c.name}: see its papers`}>
        <span className="gv-dc-logo"><CommitteeLogo c={c} size={42} /></span>
        <b>{shortName(c)}</b>
      </button>
      <div className="gv-dc-mid">
        {off || !count ? (
          <span className="gv-dc-off">{off ? 'Papers off' : 'Papers on'}</span>
        ) : (
          <>
            <strong style={{ color: count.sent > 0 ? GREEN : count.of > 0 ? RED : '#5C5248' }}>{count.sent}</strong>
            <span className="gv-dc-of">of {count.of}<br />{count.of === 1 ? 'paper' : 'papers'}</span>
          </>
        )}
        <button type="button" className="gv-dc-edit" onClick={() => onOpen('settings')} aria-label={`Edit ${c.name}`}>Edit</button>
      </div>
      {c.pp_submissions_enabled && c.position_paper_deadline && <small>Due {formatDate(c.position_paper_deadline)}</small>}
      {sg && <small style={{ color: sg.colour, fontWeight: sg.colour ? 700 : 500 }}>{sg.text}</small>}
    </article>
  );
}

/** The countries on `table`, by committee. null on a failed read: never shown as zero. */
async function readCountries(
  supabase: ReturnType<typeof getAuthedClient>, table: 'position_papers' | 'conference_allocations', committeeIds: string[],
): Promise<Map<string, Set<string>> | null> {
  const out = new Map<string, Set<string>>();
  for (const ids of chunk(committeeIds, 100)) {
    const { data, error } = await fetchAllRows<{ conference_committee_id: string; country_code: string }>((from, to) =>
      supabase.from(table).select('conference_committee_id, country_code').in('conference_committee_id', ids).order('id').range(from, to));
    if (error) return null;
    for (const row of data) {
      const set = out.get(row.conference_committee_id) ?? new Set<string>();
      set.add(row.country_code);
      out.set(row.conference_committee_id, set);
    }
  }
  return out;
}

export default function DocumentsPage() {
  const now = useNow();
  const { conference } = useManage();
  const { session } = useAuth();
  /** The stable half of `session`: loaders key on the token string, never the
   *  session object (CLAUDE.md §6, "No page reloads by itself"). */
  const accessToken = session?.access_token;

  const [committees, setCommittees] = useState<CommitteeDoc[]>([]);
  const [guides, setGuides] = useState<GuideMark[] | null>([]);
  const [counts, setCounts] = useState<Map<string, PaperCount> | null>(null);
  const [addRequest, setAddRequest] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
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
      const ids = rows.map(r => r.id);
      const [g, papers, places] = await Promise.all([
        supabase.from('study_guides').select('conference_committee_id, is_published, title').in('conference_committee_id', ids),
        readCountries(supabase, 'position_papers', ids),
        readCountries(supabase, 'conference_allocations', ids),
      ]);
      setGuides(g.error ? null : (g.data ?? []) as GuideMark[]);
      setCounts(papers && places ? new Map(ids.map(id => {
        const given = places.get(id) ?? new Set<string>();
        return [id, { of: given.size, sent: [...(papers.get(id) ?? [])].filter(code => given.has(code)).length }] as const;
      })) : null);
    } else {
      setGuides([]);
    }
    setLoading(false);
  }, [conference, accessToken]);

  useEffect(() => { void Promise.resolve().then(() => loadCommittees()); }, [loadCommittees]);

  // A committee opened from a deep link.
  if (deepCommittee && committees.length > 0) {
    setDeepCommittee(null);
    if (committees.some(c => c.id === deepCommittee.id)) setOpen(deepCommittee);
  }

  if (!conference) return null;

  const openCommittee = open ? committees.find(c => c.id === open.id) ?? null : null;
  // Each committee's study guide title, for the pop-up's copy view.
  const guideTitles = new Map((guides ?? []).map(g => [g.conference_committee_id, g.title ?? 'Study guide'] as const));

  return (
    <div className="gv-docs-page gv-page">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{PAGE_CSS}</style>
      <PageTitle title="Documents">
        <CrispButton onClick={() => setAddRequest(n => n + 1)}><Plus size={18} strokeWidth={2.4} aria-hidden />Add a file</CrispButton>
      </PageTitle>

      <div className="gv-docs-grid">
        <section className="gv-docs-left" aria-label="Committees">
          {loading ? (
            <div className="gv-docs-committees" aria-busy="true">
              {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <div key={i} className="gv-dc" style={{ minHeight: 138, opacity: 0.6 }} />)}
            </div>
          ) : committees.length === 0 ? (
            <div className="gv-docs-none">
              <h2>{loadFailed ? 'Your Committees Could Not Load' : 'Add Your Committees First'}</h2>
              {loadFailed
                ? <CrispButton onClick={() => { setLoading(true); void loadCommittees(); }}>Try again</CrispButton>
                : <CrispButton href={`/manage/${conference.slug}/committees`}>Add committees</CrispButton>}
            </div>
          ) : (
            <div className="gv-docs-committees">
              {committees.map(c => (
                <CommitteeCard key={c.id} c={c} guides={guides} count={counts?.get(c.id) ?? null} now={now} onOpen={pane => setOpen({ id: c.id, pane })} />
              ))}
            </div>
          )}
        </section>

        {/* The last column: what waits for a decision, then the other documents. */}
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
            addRequest={addRequest}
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

// From 1100px wide the page is the viewport: the committees and the last column scroll inside
// themselves only when there are more than fit.
const PAGE_CSS = `
.gv-docs-page{display:flex;flex-direction:column;width:100%;box-sizing:border-box}
.gv-docs-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:18px 12px;min-height:0}
.gv-docs-dash{min-width:0;min-height:0}
.gv-docs-dash .gv-st-card-head{margin-bottom:10px}
.gv-docs-dash .gv-st-card-title{font-size:20px;letter-spacing:-0.02em;line-height:1.15}
.gv-docs-left{min-width:0;min-height:0}
.gv-docs-committees{display:grid;grid-template-columns:repeat(auto-fill,minmax(164px,1fr));gap:24px 12px;align-content:start;padding-top:16px}
.gv-dc{position:relative;min-width:0;display:flex;flex-direction:column;padding:11px 14px 13px;background:#fff;border-radius:20px;color:#1C1410;font-family:${OUTFIT};box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);transition:background-color .15s}
.gv-dc:hover{background:#FDFBF5}
.gv-dc-open{min-height:24px;padding:0;padding-inline-start:46px;border:0;background:none;color:inherit;font-family:inherit;text-align:start;cursor:pointer}
.gv-dc-open::after{content:"";position:absolute;inset:0;border-radius:20px}
.gv-dc-open b{display:block;font-size:16px;font-weight:800;letter-spacing:-.015em;line-height:1.2;overflow-wrap:break-word;hyphens:auto}
.gv-dc-logo{position:absolute;top:-12px;inset-inline-start:10px;display:block;line-height:0;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #fff}
.gv-dc-mid{display:flex;align-items:center;gap:7px;min-height:44px;margin:9px 0 3px;font-variant-numeric:tabular-nums}
.gv-dc-mid strong{font-size:38px;font-weight:800;letter-spacing:-.04em;line-height:1.1}
.gv-dc-of{font-size:13px;font-weight:600;line-height:1.2;color:#5C5248}
.gv-dc-off{font-size:17px;font-weight:700;color:#5C5248}
.gv-dc small{font-size:13px;font-weight:500;line-height:1.35;color:#5C5248}
.gv-dc-edit{position:relative;z-index:1;margin-inline-start:auto;padding:0 0 1px;border:0;background:none;font:700 13.5px ${OUTFIT};color:#1C1410;box-shadow:0 1.5px 0 #1C1410;cursor:pointer}
.gv-dc-edit::after{content:"";position:absolute;inset:-12px -13px}
.gv-dc-edit:hover{opacity:.65}
.gv-dc-open:focus,.gv-dc-edit:focus{outline:none}
.gv-dc-open:focus-visible::after,.gv-dc-edit:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-docs-none{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:260px;padding:32px 20px;background:#fff;border-radius:20px;text-align:center;font-family:${OUTFIT};box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.gv-docs-none h2{margin:0;font-size:24px;font-weight:800;letter-spacing:-.03em;color:#1C1410}
.gv-docs-right{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0}
@media (min-width:1100px){
  .gv-docs-page{height:calc(100dvh - var(--gv-mtop));overflow:hidden}
  .gv-docs-grid{flex:1 1 auto;grid-template-columns:minmax(0,1fr) minmax(290px,340px);grid-template-rows:minmax(0,1fr)}
  /* The padding keeps the cards' shadows inside the scrolling box. */
  .gv-docs-left{overflow-y:auto;scrollbar-width:none;margin:0 -8px -20px;padding:0 8px 20px}
  .gv-docs-right{height:100%}
  .gv-docs-right>.gv-docs-dash{flex:0 1 auto;box-sizing:border-box;overflow:auto;scrollbar-width:none}
  .gv-docs-right>.gv-todo-card{max-height:50%}
  .gv-docs-right>.gv-adoc-card{flex:1 1 0}
}
`;
