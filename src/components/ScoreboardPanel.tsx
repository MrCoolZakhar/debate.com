'use client';

// ─────────────────────────────────────────────────────────────────────────────
// The chair's scoreboard — the trophy button on /chair/[code].
//
// It used to carry its OWN ranking list and its own drill-in: a second, plainer
// implementation of the delegate performance table the organiser dashboard
// already had, drifting from it in both look and arithmetic. It now renders the
// SHARED `ScoreboardTable` / `DelegateDetail` (`@/components/ScoreboardTable`),
// fed by `buildSessionScoreboardRows` — the in-memory sibling of the conference
// side's `loadConferenceScoreboard`. Chairs and secretariat now look at the same
// object, and it can only ever be improved in one place.
//
// FOUR THINGS ARE SESSION-ONLY and have no organiser equivalent, so they stay
// here rather than moving into the shared table:
//   • the forest header bar with Download record (an .xlsx workbook) and ✕, and the strip of session
//     figures under it;
//   • the MANUAL plus / minus (`scoreboard/ManualAdjust`) — every chair, the
//     Moderator AND a Commenter, awards points (Oct 2026; never once the session has
//     ended, and never on the organiser's read-only board), so it rides in the chair's own drill-in
//     (`scoreboard/DelegateProfile`, handed to the shared table through its
//     `renderDetail` slot), with the chair's score cell (`renderScore`) and no
//     notes column (`hideNotesColumn`): chair notes are not counted;
//   • the Matrix tab, the chair's wide numeric grid;
//   • the History tab (`scoreboard/HistoryTab`), the session read back segment
//     by segment with the chairs' notes in place.
//
// EVERY ONE OF THOSE IS A DEFAULTED-OFF PROP OR A SEPARATE COMPONENT, never a
// change to what the organiser board renders: `onSortChange`, `sortDir`,
// `circleFlags`, `flagSize` and `renderDetail` are all absent on the conferences
// side, which therefore still draws plain headers, 20px rectangular flags, its
// SORT BY pills and `DelegateDetail`, unchanged.
//
// THREE NUMBERS THAT USED TO DISAGREE, and now do not:
//   1. the ranking list showed the BLENDED headline while the drill-in header
//      showed `drillTotal`, the raw objective ledger sum. Whenever
//      `scoreBlend > 0` those are different numbers with no label between them.
//      The drill-in header is gone; the shared detail's summary strip prints the
//      objective explicitly, labelled OBJECTIVE PTS whenever it differs from the
//      score badge, with the blend spelled out in its tooltip.
//   2. the Matrix's "Total" column was objective-only and silently disagreed
//      with the Ranking tab's badge for the same delegation. It is now labelled
//      "Points" (objective) and sits beside an explicit "Score" column carrying
//      the same headline the Ranking tab shows.
//   3. the CSV exported only the objective total. The .xlsx record that replaced it
//      (23 Sep 2026) carries score, objective points and quality per delegation.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useRef, useState } from 'react';
import GrowDialog from '@/components/GrowDialog';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { NEU, OUTFIT } from '@/components/neu';
import { SOFT, RED, CARD_BORDER_COLOR } from '@/components/scoreboardTokens';
import {
  ScoreboardTable, sortScoreboardRows, naturalSortDir,
  type SortKey, type SortDir, type ScoreboardLabels,
} from '@/components/ScoreboardTable';
import { IconStat, STAT_ICONS, TINT } from '@/components/scoreboard/SessionScoreboardParts';
import DelegateProfile from '@/components/scoreboard/DelegateProfile';
import ManualAdjust from '@/components/scoreboard/ManualAdjust';
import HistoryTab from '@/components/scoreboard/HistoryTab';
import { Committee } from '@/lib/types';
import { getCountryDisplayName } from '@/lib/countries';
import SeatName from '@/components/SeatName';
import { motionNames } from '@/lib/committeeFlags';
import { floorTranslate } from '@/lib/floorName';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import { buildSessionScoreboardRows, sessionPointSlices, manualAuthorIndex, isDocumentNote } from '@/lib/sessionScoreboard';
import { buildSessionHistory, type HistorySpeech } from '@/lib/sessionHistory';
import { useEverPresent, readSessionStatusHistory, rosterStatusSig } from '@/lib/attendanceHistory';
import {
  formatSpeakingTime,
} from '@/lib/conferenceScoreboard';
import { logEvent, getFeedbackForCommittee, type FeedbackEntry } from '@/lib/committeeService';
import { updateFeedbackContent } from '@/lib/feedbackEdit';
import { NoteEditingProvider } from '@/components/scoreboard/EditableNote';
import { useChairAwards } from '@/lib/sessionAwardsLink';
import { Trophy, ListOrdered, Grid3x3, History, FileSpreadsheet } from 'lucide-react';

export default function ScoreboardPanel({ committee, onClose, feedbackVersion = 0, chairName = '' }: {
  committee: Committee; onClose: () => void; feedbackVersion?: number;
  /** Kept for the callers; no longer read. Since Oct 2026 a Commenter may adjust points
   *  too, so nothing on this board depends on holding the gavel. */
  isViewOnly?: boolean;
  /** This device's chair name (`?chairName=`). Only comments written under it are editable. */
  chairName?: string;
}) {
  const { language } = useLanguage();
  const t = useT();
  const [tab, setTab] = useState<'ranking' | 'matrix' | 'history'>('ranking');
  const [sortKey, setSortKey] = useState<SortKey>('score');
  // The sort control is gone: the columns themselves are the control now, and a
  // column can be read either way round. `naturalSortDir` keeps the arrow the
  // header draws and the order `sortScoreboardRows` produces in agreement.
  const [sortDir, setSortDir] = useState<SortDir>(naturalSortDir('score'));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  // The board opens with a grow animation. The feedback read usually lands inside it, and
  // applying it then rebuilds and re-rasterises the whole table mid-motion (the "occasional
  // lag"). A result that arrives before the dialog has finished opening is held and applied
  // on `onOpened` instead.
  const openedRef = useRef(false);
  const heldFeedback = useRef<FeedbackEntry[] | null>(null);

  // Re-reads on every realtime `feedback` event, so notes and ratings written by another
  // chair appear while the scoreboard is open. This was mount-only, which meant the board
  // silently went stale the moment a second chair wrote anything.
  useEffect(() => {
    let cancelled = false;
    // Chair notes are readable only with the chair suffix header (RLS), so read through it.
    getFeedbackForCommittee(committee.id, { code: committee.code, chairSuffix: committee.dbChairJoinSuffix ?? undefined }).then((rows) => {
      if (cancelled) return;
      if (openedRef.current) setFeedback(rows);
      else heldFeedback.current = rows;
    });
    return () => { cancelled = true; };
  }, [committee.id, committee.code, committee.dbChairJoinSuffix, feedbackVersion]);
  const handleOpened = () => {
    openedRef.current = true;
    if (heldFeedback.current) { setFeedback(heldFeedback.current); heldFeedback.current = null; }
  };

  // Awards are decided on the conference page, never here — this is only a signpost, and
  // it exists ONLY for conference-linked sessions. An anonymous standalone session renders
  // nothing (PRD hard gate). The href is prefetched so the click can open synchronously in
  // a new tab without tripping popup blockers; a slow/failed prefetch falls back to the
  // chair's conference hub at click time.
  const isConferenceSession = committee.sessionOrigin === 'conference';
  // Only when the conference set awards up for this committee (11 Oct 2026).
  const awardsTarget = useChairAwards(committee.code, isConferenceSession);
  const awardsHref = awardsTarget?.offered ? awardsTarget.href : null;
  const openAwards = () => {
    if (awardsHref) window.open(awardsHref, '_blank', 'noopener,noreferrer');
  };


  // The shared table deliberately does NOT call `useT()` — its other callers are
  // the English-only organiser dashboard, which would otherwise start rendering
  // Spanish column headers. The translated session hands it its strings instead.
  // `t` that reads the chair's own name for the main floor wherever a string names it.
  const tFloor = useMemo(() => floorTranslate(t, committee), [t, committee.dbSettings]); // eslint-disable-line react-hooks/exhaustive-deps
  const labels: ScoreboardLabels = useMemo(() => ({
    colRank: t('sb_col_rank'),
    colDelegation: t('sb_col_delegation'),
    colCommittee: t('sb_col_committee'),
    colSpeeches: t('sb_col_speeches'),
    colTime: t('sb_col_time'),
    colNotes: t('sb_col_notes'),
    colScore: t('sb_col_score'),
    sectionThisSession: t('sb_section_this_session'),
    sectionPointsBreakdown: t('sb_section_points_breakdown'),
    sectionChairRatings: t('sb_section_chair_ratings'),
    sectionChairComments: t('sb_section_chair_comments'),
    statSpeeches: t('sb_stat_speeches'),
    statSpeakingTime: t('sb_stat_speaking_time'),
    statMotions: t('sb_stat_motions'),
    statRightsOfReply: t('sb_stat_rights_of_reply'),
    statWpDr: t('sb_stat_wp_dr'),
    statChairNotes: t('sb_stat_chair_notes'),
    statPoints: t('sb_stat_points'),
    statObjectivePts: t('sb_stat_objective_pts'),
    statQuality: t('sb_stat_quality'),
    titleQuality: t('sb_title_quality'),
    qualityUnrated: t('sb_quality_unrated'),
    titleSpeechesSplit: tFloor('sb_title_speeches_split'),
    titleMotions: t('sb_title_motions'),
    titleWpDr: t('sb_title_wp_dr'),
    titleLedgerBlended: t('sb_title_ledger_blended'),
    titleLedger: t('sb_title_ledger'),
    titleRowSpeeches: tFloor('sb_title_row_speeches'),
    titleScoreBlended: t('sb_title_score_blended'),
    titleScore: t('sb_title_score'),
    titleFactorAvgOne: t('sb_title_factor_avg_one'),
    titleFactorAvgMany: t('sb_title_factor_avg_many'),
    emptyNoScored: t('sb_empty_no_scored'),
    emptyNoRatings: t('sb_empty_no_ratings'),
    emptyNoComments: t('sb_empty_no_comments'),
    observer: t('sb_observer'),
    absent: t('sb_absent'),
    speechOne: t('sb_speech_one'),
    speechMany: t('sb_speech_many'),
    commentSpeechSeconds: t('sb_comment_speech_seconds'),
    commentLevelSpeech: t('sb_comment_level_speech'),
    commentLevelSession: t('sb_comment_level_session'),
    commentLevelConference: t('sb_comment_level_conference'),
    // The same four words the comment dock tags a speech with, so a chair reads
    // the identical vocabulary while writing the note and while reading it back.
    ctxGsl: tFloor('fb_tag_gsl'),
    ctxModerated: t('fb_tag_caucus'),
    ctxUnmoderated: t('fb_tag_unmod'),
    ctxTour: t('fb_tag_tour'),
    commentWritten: t('sb_comment_written'),
    sortAscending: t('sb_sort_asc'),
    sortDescending: t('sb_sort_desc'),
  }), [t, tFloor]);

  // Attendance counts a delegation present at ANY point of the session (owner, 23 Oct
  // 2026): the roll-call history, re-read when a status moves. Until it lands (or when it
  // is refused) the current status decides, as before.
  const everPresent = useEverPresent(
    committee.id,
    () => readSessionStatusHistory(committee),
    rosterStatusSig(committee.delegates),
  );
  const allRows = useMemo(
    () => buildSessionScoreboardRows(committee, feedback, language, { everPresent }),
    [committee, feedback, language, everPresent],
  );
  const rows = useMemo(
    () => sortScoreboardRows(allRows, sortKey, language, sortDir),
    [allRows, sortKey, language, sortDir],
  );

  const totals = useMemo(() => ({
    delegations: allRows.length,
    speeches: allRows.reduce((s, r) => s + r.gslSpeeches + r.caucusSpeeches, 0),
    seconds: allRows.reduce((s, r) => s + r.speakingSeconds, 0),
  }), [allRows]);

  // Place by score, ties sharing a place, for the profile's top line.
  const rankOf = useMemo(() => {
    const byScore = [...allRows].sort((a, b) => b.headline - a.headline);
    const out = new Map<string, number>();
    byScore.forEach((r, i) => {
      const prev = byScore[i - 1];
      out.set(r.key, prev && prev.headline === r.headline ? out.get(prev.key)! : i + 1);
    });
    return out;
  }, [allRows]);
  const maxHeadline = useMemo(() => Math.max(0, ...allRows.map((r) => r.headline)), [allRows]);

  // The session history, built once: the profile's timeline reads each speech,
  // with its chair notes already placed, from here, so the History tab and the
  // profile can never place a note differently.
  // Notes written on a document introduction never belong to a speech (isDocumentNote):
  // History only gets the rest, so they stay in the profile's "Other comments".
  const speechFeedback = useMemo(() => feedback.filter((f) => !isDocumentNote(f)), [feedback]);
  const history = useMemo(() => buildSessionHistory(committee, speechFeedback), [committee, speechFeedback]);
  // Who awarded / deducted each manual row (the `by` field on the ledger JSON).
  const manualAuthors = useMemo(() => manualAuthorIndex(committee), [committee]);
  const speechesByCountry = useMemo(() => {
    const out = new Map<string, HistorySpeech[]>();
    for (const seg of history) for (const sp of seg.speeches) {
      const list = out.get(sp.country);
      if (list) list.push(sp); else out.set(sp.country, [sp]);
    }
    return out;
  }, [history]);

  // ── Correcting a comment already written ─────────────────────────────────
  // The History tab and the profile both read their notes out of `feedback`, so
  // one optimistic patch of that array changes the text on both at once. Then the
  // row-counted write (`updateFeedbackContent`, which is itself conditional on
  // `chair_name`) says whether it landed; if it did not, the old text goes back
  // and `EditableNote` keeps the editor open with what the chair typed.
  //
  // A chair may only correct their OWN row (AGENTS.md: a feedback row is owned by
  // its author). The check is here, in the statement, and in the UI — three places
  // on purpose, because the chair suffix is the only write credential and every
  // chair device has it (rule 15).
  const saveNote = async (id: string, content: string): Promise<boolean> => {
    const row = feedback.find((f) => f.id === id);
    if (!row || !chairName || row.chairName !== chairName) return false;
    const before = row.content;
    if (before === content) return true;
    setFeedback((prev) => prev.map((f) => (f.id === id ? { ...f, content } : f)));
    const ok = await updateFeedbackContent(
      id, chairName, content, committee.code, committee.dbChairJoinSuffix ?? undefined,
    );
    if (!ok) setFeedback((prev) => prev.map((f) => (f.id === id ? { ...f, content: before } : f)));
    return ok;
  };
  const noteEditing = useMemo(
    () => (chairName ? { chairName, save: saveNote } : null),
    // `saveNote` closes over the current `feedback`, so it is rebuilt with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chairName, feedback, committee.code, committee.dbChairJoinSuffix],
  );

  // Same write as the old Award / Deduct form: one manual ledger row, absolute
  // value, the reason (now optional) as its note. Any chair may write it (Moderator or
  // Commenter): both hold the chair suffix the insert goes through. The row also names
  // the chair (`by`), an extra JSON field every ledger reader ignores; it is built as a
  // variable rather than a literal because `logEvent`'s parameter type does not list it.
  const applyManual = (country: string, delta: number, reason: string) => {
    if (!delta || committee.endedAt) return;
    const event = {
      country,
      type: (delta < 0 ? 'manual-deduct' : 'manual-award') as 'manual-deduct' | 'manual-award',
      value: Math.abs(delta), ...(reason ? { note: reason } : {}),
      ...(chairName.trim() ? { by: chairName.trim() } : {}),
    };
    logEvent(committee.id, event, committee.code, committee.dbChairJoinSuffix ?? undefined);
  };

  // The whole session as one Excel workbook (src/lib/sessionRecordExport.ts): History,
  // Scores, Per motion, Speeches, Attendance, Documents. Replaces the old CSV, which was
  // one flat sheet and lost the motions, the roll call and the papers.
  const [exporting, setExporting] = useState<'idle' | 'busy' | 'failed'>('idle');
  const exportRecord = async () => {
    if (exporting === 'busy') return;
    setExporting('busy');
    try {
      const { downloadSessionRecord } = await import('@/lib/sessionRecordExport');
      await downloadSessionRecord(committee, feedback);
      setExporting('idle');
    } catch (e) {
      console.error('Record export failed:', e);
      setExporting('failed');
    }
  };

  const TH: React.CSSProperties = {
    fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.08em',
    color: SOFT, borderBottom: `2px solid ${CARD_BORDER_COLOR}`, padding: '6px 8px',
  };
  const TD: React.CSSProperties = {
    fontFamily: OUTFIT, fontSize: 12, color: SOFT, fontVariantNumeric: 'tabular-nums',
    borderBottom: `1px solid ${CARD_BORDER_COLOR}`, padding: '6px 8px', textAlign: 'end',
  };

  return (
    // Grows out of the trophy in the top bar, like Motions and Documents.
    <GrowDialog
      originSelector='[data-tutorial="tab-scoreboard"]'
      onClose={onClose}
      onOpened={handleOpened}
      ariaLabel={t('sb_title')}
      /* Height is capped as a % of the overlay, NEVER in vh: this modal is portalled into
         #fit-root, which is scale()d, so vh resolves against the real viewport while the
         overlay's own box is only FitToScreen's BASE_H. % matches Motions/Documents. */
      panelClassName="w-full max-w-3xl max-h-[92%] rounded-2xl overflow-hidden flex flex-col"
      panelStyle={{ backgroundColor: NEU.surface, border: `1px solid ${CARD_BORDER_COLOR}`, boxShadow: NEU.out, fontFamily: OUTFIT }}
      backdropStyle={{ background: 'rgba(28,20,16,0.45)' }}
    >
      {(requestClose) => (
        // No DOM node of its own, so the panel's flex column is untouched. It
        // carries this chair's name and the checked save down to every comment
        // the History tab and the profiles render.
        <NoteEditingProvider value={noteEditing}>
          {/* `gv-sort-th` styles the shared table's pressable column headers, and
              `gv-sb-seg` the History tab's segment headers. Both live here because
              this panel is the only place either renders: the organiser board
              passes no `onSortChange`, so its headers are plain spans and these
              rules never match anything on the conferences side. */}
          <style>{`
            @keyframes sbFade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
            .gv-sort-th:hover{color:${NEU.forest}}
            .gv-sort-th:active{transform:scale(0.96)}
            .gv-sb-seg{transition:background 160ms cubic-bezier(0.22,1,0.36,1),transform 160ms cubic-bezier(0.22,1,0.36,1)}
            .gv-sb-seg:hover{background:rgba(27,56,40,0.05)}
            .gv-sb-seg:active{transform:scale(0.995)}
            /* A chair's own comment, clickable in place. Quiet until pointed at:
               the note must still read as a note, not as a form field. */
            .gv-note-edit{transition:background 140ms cubic-bezier(0.22,1,0.36,1)}
            .gv-note-edit:hover{background:rgba(238,217,138,0.20)}
            .gv-note-pen{opacity:0;transition:opacity 140ms ease-out}
            .gv-note-edit:hover .gv-note-pen,.gv-note-edit:focus-visible .gv-note-pen{opacity:0.8}
            @media (hover:none){.gv-note-pen{opacity:0.55}}
          `}</style>
          {/* Header */}
          <div className="px-5 py-3 flex items-center gap-3 shrink-0 sticky top-0 z-10" style={{ backgroundColor: NEU.forest }}>
            <div className="w-1 h-4 rounded-full" style={{ backgroundColor: NEU.gold }} />
            <span className="text-sm font-black tracking-wide" style={{ color: NEU.gold }}>{t('sb_title')}</span>
            <div className="ms-auto flex items-center gap-2">
              {awardsHref && (
                <button onClick={openAwards} title={t('chair_ended_awards_title')}
                  className="text-xs font-bold px-3 py-1.5 rounded-lg gv-lift inline-flex items-center gap-1.5"
                  style={{ backgroundColor: 'rgba(238,217,138,0.14)', color: NEU.gold, border: `1px solid rgba(238,217,138,0.35)` }}>
                  <Trophy size={13} strokeWidth={2.4} aria-hidden="true" />
                  {t('sb_awards_link')}
                </button>
              )}
              <button onClick={() => { void exportRecord(); }} disabled={exporting === 'busy'}
                title={exporting === 'failed' ? t('session_record_failed') : t('session_record_hint')}
                className="text-xs font-bold px-3 py-1.5 rounded-lg gv-lift inline-flex items-center gap-1.5 disabled:opacity-70 disabled:cursor-wait"
                style={{ backgroundColor: exporting === 'failed' ? '#F3D9D3' : NEU.gold, color: exporting === 'failed' ? '#8B2020' : NEU.forest }}>
                <FileSpreadsheet size={13} strokeWidth={2.4} aria-hidden="true" />
                {exporting === 'busy' ? t('session_record_busy') : exporting === 'failed' ? t('session_record_retry') : t('sb_export_record')}
              </button>
              <button onClick={requestClose} className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#EDE7D8] hover:text-white hover:bg-[rgba(238,217,138,0.12)] text-lg leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]" aria-label={t('sb_close')}>✕</button>
            </div>
          </div>

          {/* ── THE FOUR FIGURES, MOVED UP AND GIVEN GLYPHS ──────────────────
              They used to sit inside the Ranking tab, below the sort pills,
              which put the session's headline numbers a tab-switch away and a
              scroll down. They are true of the whole session, not of one tab,
              so they belong above the tabs — and as one line of chips rather
              than four full-width tiles, which is what "moved higher" buys in
              vertical space on a 13-inch dais laptop. */}
          <div className="flex gap-2 flex-wrap px-4 pt-3 shrink-0">
            <IconStat compact icon={STAT_ICONS.delegations} label={t('sb_stat_delegations')} value={String(totals.delegations)} />
            <IconStat compact icon={STAT_ICONS.speeches} label={t('sb_stat_speeches')} value={String(totals.speeches)} />
            <IconStat compact icon={STAT_ICONS.time} label={t('sb_stat_speaking_time')} value={formatSpeakingTime(totals.seconds)} tint={TINT.sage} />
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-4 pt-3 shrink-0">
            {([
              ['ranking', t('sb_tab_ranking'), ListOrdered],
              ['matrix', t('sb_tab_matrix'), Grid3x3],
              ['history', t('sb_tab_history'), History],
            ] as const).map(([id, label, Icon]) => (
              <button key={id} onClick={() => { setTab(id); setExpanded(null); }}
                aria-pressed={tab === id}
                className="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                style={{ fontFamily: OUTFIT, backgroundColor: tab === id ? NEU.forest : 'transparent', color: tab === id ? NEU.gold : SOFT, border: tab === id ? 'none' : `1px solid ${CARD_BORDER_COLOR}`, minHeight: 32 }}>
                <Icon size={13} strokeWidth={2.4} aria-hidden />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4">
            {tab === 'ranking' && (
              <div style={{ animation: 'sbFade 160ms ease-out' }}>
                {/* NO SORT CONTROL. The columns are the control: pressing one
                    sorts by it, pressing it again reverses it. The organiser
                    board still passes no `onSortChange`, so its SORT BY pills
                    and its plain headers are exactly as they were. */}
                <ScoreboardTable
                  rows={rows}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSortChange={(key, dir) => { setSortKey(key); setSortDir(dir); }}
                  showCommitteeColumn={false}
                  expanded={expanded}
                  onExpand={setExpanded}
                  locale={language}
                  circleFlags
                  flagSize={34}
                  hideNotesColumn
                  wrapHeaders
                  columnWidths={{ speeches: 92, time: 84, score: 96 }}
                  renderScore={(row) => {
                    const pct = maxHeadline > 0 ? Math.max(0, Math.min(100, (row.headline / maxHeadline) * 100)) : 0;
                    return (
                      <span
                        className="inline-flex flex-col items-end"
                        style={{ gap: 4, fontFamily: OUTFIT }}
                        title={row.quality != null
                          ? t('sb_title_score_blended').replace('{objective}', String(row.objective)).replace('{quality}', String(row.quality))
                          : t('sb_title_score').replace('{objective}', String(row.objective))}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 3, lineHeight: 1 }}>
                          <span style={{ fontWeight: 800, fontSize: 16, color: NEU.forest, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' }}>
                            {row.headline}
                          </span>
                          <span style={{ fontWeight: 700, fontSize: 10, color: SOFT }}>{t('sb_pts')}</span>
                        </span>
                        <span aria-hidden style={{ width: 52, height: 3, borderRadius: 999, backgroundColor: 'rgba(27,56,40,0.10)', overflow: 'hidden' }}>
                          <span style={{ display: 'block', height: '100%', width: `${pct}%`, borderRadius: 999, backgroundColor: rankOf.get(row.key) === 1 ? '#C9A43A' : NEU.forest }} />
                        </span>
                      </span>
                    );
                  }}
                  renderDetail={(row) => (
                    <DelegateProfile
                      row={row}
                      rank={rankOf.get(row.key) ?? 0}
                      rankTotal={allRows.length}
                      slices={sessionPointSlices(committee, row.ledger, language, t('sb_breakdown_manual'))}
                      speeches={speechesByCountry.get(row.country) ?? []}
                      manualAuthors={manualAuthors}
                      consultationName={motionNames(committee, language).consultation}
                      floorSettings={committee}
                      extra={committee.endedAt ? undefined : (
                        <ManualAdjust key={row.key} onApply={(delta, reason) => applyManual(row.country, delta, reason)} />
                      )}
                    />
                  )}
                  labels={labels}
                  emptyText={t('sb_empty_no_delegations')}
                />
              </div>
            )}

            {tab === 'history' && (
              <div style={{ animation: 'sbFade 160ms ease-out' }}>
                <HistoryTab committee={committee} feedback={speechFeedback} manualAuthors={manualAuthors} />
              </div>
            )}

            {/* Matrix */}
            {tab === 'matrix' && (
              <div className="overflow-x-auto" style={{ animation: 'sbFade 160ms ease-out' }}>
                <table className="w-full" style={{ borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, textAlign: 'start' }}>{t('sb_col_delegation')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={tFloor('sb_matrix_gsl_title')}>{tFloor('sb_matrix_gsl')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_cauc_title')}>{t('sb_matrix_cauc')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_time_title')}>{t('sb_col_time')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_mot_title')}>{t('sb_matrix_mot')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_rtr_title')}>{t('sb_matrix_rtr')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_wp_title')}>{t('sb_matrix_wp')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_dr_title')}>{t('sb_matrix_dr')}</th>
                      {/* THIS COLUMN IS ALREADY INSIDE POINTS. Manual awards and
                          deductions are ledger rows like any other, so a chair who
                          reads ± as something to add to Points counts them twice.
                          The header says so, the tooltip says so, and the legend
                          under the table says so. */}
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_manual_title')}>±</th>
                      {/* WAS "TOTAL", AND IT WAS NOT THE TOTAL ANYONE ELSE MEANT.
                          This column is `computeObjectiveScore` — the ledger sum
                          — while the Ranking tab's badge is the blended
                          headline. Under any `scoreBlend > 0` they differ, and
                          the column was labelled as though they could not. Both
                          are shown now, each under its own name, with QUALITY
                          between them so the thing that moves one into the other
                          is visible rather than hidden in a tooltip. */}
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_matrix_points_title')}>{t('sb_stat_points')}</th>
                      <th style={{ ...TH, textAlign: 'end' }} title={t('sb_title_quality')}>{t('sb_matrix_quality')}</th>
                      <th style={{ ...TH, textAlign: 'end', color: NEU.forest }} title={t('sb_matrix_score_title')}>{t('sb_col_score')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...allRows].sort((a, b) => b.headline - a.headline).map((r) => (
                      <tr key={r.key}>
                        {/* Cap the name column so a long delegation name wraps onto a second
                            line instead of widening the table (which would force the whole
                            row to scroll). Never cut with an ellipsis. */}
                        <td style={{ ...TD, textAlign: 'start', maxWidth: 220 }}>
                          <span className="flex items-center gap-2 min-w-0">
                            {/* Round and bigger here too, so the Matrix and the
                                Ranking tab identify a delegation the same way. */}
                            <span className="shrink-0 flex"><SeatCircleFlag country={r.country} size={26} decorative /></span>
                            <SeatName name={getCountryDisplayName(r.country, language)} max={20} className="min-w-0" style={{ color: NEU.ink, lineHeight: 1.2 }} subScale={0.8} />
                          </span>
                        </td>
                        <td style={TD}>{r.gslSpeeches}</td>
                        <td style={TD}>{r.caucusSpeeches}</td>
                        <td style={TD}>{formatSpeakingTime(r.speakingSeconds)}</td>
                        <td style={TD}>{r.motions}</td>
                        <td style={TD}>{r.rightsOfReply}</td>
                        <td style={TD}>{r.workingPapers}</td>
                        <td style={TD}>{r.draftResolutions}</td>
                        <td style={{ ...TD, color: r.manual < 0 ? RED : SOFT }}>{r.manual}</td>
                        <td style={{ ...TD, color: NEU.ink }}>{r.objective}</td>
                        {/* An index out of 100, never points — the row already
                            carried it and the matrix showed neither it nor the
                            factor ratings, which is why the SCORE column looked
                            like it was inventing a number. */}
                        <td style={{ ...TD, color: r.quality != null ? NEU.ink : SOFT }}>
                          {/* A short muted word, like the organiser board's
                              SessionBoard: no dash placeholders anywhere. */}
                          {r.quality != null ? r.quality : t('sb_quality_none')}
                        </td>
                        <td style={{ ...TD, color: NEU.forest, fontWeight: 900 }}>{r.headline}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {/* THE THREE TOTALS, SAID IN WORDS.
                    Tooltips are not enough here: the owner read the matrix as
                    double counting, because ± sits beside POINTS (it is already
                    inside it) and SCORE sits beside POINTS with nothing visible
                    between them to explain the difference. This line names all
                    three, in reading order, under the table they describe. */}
                {allRows.length > 0 && (
                  <p style={{ fontFamily: OUTFIT, fontSize: 11.5, lineHeight: 1.6, color: SOFT, marginBlockStart: 12 }}>
                    {t('sb_matrix_legend')}
                  </p>
                )}
                {allRows.length === 0 && (
                  <p style={{ fontFamily: OUTFIT, fontSize: 13, color: SOFT, textAlign: 'center', padding: '32px 0' }}>
                    {t('sb_empty_no_delegations')}
                  </p>
                )}
              </div>
            )}
          </div>
        </NoteEditingProvider>
      )}
    </GrowDialog>
  );
}
