'use client';

// ─────────────────────────────────────────────────────────────────────────────
// The delegate performance table — ONE implementation, two callers.
//
//   • the per-committee scoreboard that opens from a live-status card
//     (`CommitteeScoreboardModal`), which is what the owner asked for: clicking
//     Points opens the same scoreboard the chairs see;
//   • the conference-wide `/manage/[slug]/scoreboard` route, which keeps the
//     cross-committee comparison and the CSV export.
//
//   • and, since the move to `src/components/`, the CHAIR's own session
//     scoreboard (`ScoreboardPanel`), which used to carry a second, plainer
//     implementation of the same list and drill-in. It feeds this table from
//     the in-memory committee via `buildSessionScoreboardRows`
//     (`src/lib/sessionScoreboard.ts`) instead of from Supabase.
//
// It was extracted rather than duplicated. It also drops the hardcoded palette
// the standalone page was carrying — `#FAF8F3`, `#D8CDB6` and above all
// `#9A8A78`, which measures 2.71:1 on this background and was labelling every
// column header and every secondary fact in the table.
//
// It was colocated under `live/` while the conferences dashboard was its only
// caller; it now lives here, its documented long-term home, because the chair
// console is a caller too and `live/` is not importable as a shared component
// root. `live/tokens.ts` still re-exports the palette, so nothing on the
// conferences side changed.
// ─────────────────────────────────────────────────────────────────────────────

import SeatName from '@/components/SeatName';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { MessageSquareQuote, ChevronRight, ChevronUp, ChevronDown, Trophy, ExternalLink } from 'lucide-react';
import { NEU, NeuInset, NeuPill, OUTFIT, EASE } from '@/components/neu';
import { SeatFlag } from '@/components/SeatFlag';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { getCountryDisplayName } from '@/lib/countries';
import { committeeDisplayName } from '@/lib/presetNames';
import {
  formatSpeakingTime, COMMENT_LEVEL_LABEL, COMMENT_CONTEXT_LABEL,
  type ConferenceScoreboard, type ScoreboardComment, type ScoreboardDelegateRow,
} from '@/lib/conferenceScoreboard';
import { SOFT, RED, CARD_BORDER_COLOR } from './scoreboardTokens';

// Manage surfaces are English-only, so country names resolve against 'en' unless
// a caller says otherwise. The chair console IS translated, so it passes its own
// locale down; every conferences-side caller omits it and keeps 'en'.
const LOCALE = 'en';
export const displayCountry = (c: string, locale: string = LOCALE) => getCountryDisplayName(c, locale);

// ── Labels ───────────────────────────────────────────────────────────────────
//
// WHY A PROP AND NOT `useT()`. This file has two kinds of caller and they do not
// agree about language. The organiser dashboard (`src/app/manage/**`) is
// English-only ON PURPOSE — not one of its files imports the translation
// context — so calling `useT()` in here would drop Spanish column headers into
// an otherwise English page. The session console IS translated, so it builds
// this object from `useT()` and passes it down; every conferences-side caller
// omits it and gets the literals that were hardcoded here before, verbatim.
// Same shape of escape hatch as `locale` / `detailSummary` / `detailExtra`.
//
// Values with `{placeholders}` are filled by `fmt` below; each placeholder is
// used once, exactly as `t()` in LanguageContext does it.
export interface ScoreboardLabels {
  colRank: string; colDelegation: string; colCommittee: string;
  colSpeeches: string; colTime: string; colNotes: string; colScore: string;
  sectionThisSession: string; sectionPointsBreakdown: string;
  sectionChairRatings: string; sectionChairComments: string;
  statSpeeches: string; statSpeakingTime: string; statMotions: string;
  statRightsOfReply: string; statWpDr: string; statChairNotes: string;
  statPoints: string; statObjectivePts: string;
  /** The subjective half of the board, as a visible number. It had no label
   *  anywhere before: `row.quality` reached the screen only inside `title=`
   *  tooltips and one CSV column, so the one qualitative thing a chair could
   *  actually SEE was the per-factor bar. */
  statQuality: string; titleQuality: string; qualityUnrated: string;
  titleSpeechesSplit: string; titleMotions: string; titleWpDr: string;
  titleLedgerBlended: string; titleLedger: string;
  titleRowSpeeches: string; titleScoreBlended: string; titleScore: string;
  titleFactorAvgOne: string; titleFactorAvgMany: string;
  emptyNoScored: string; emptyNoRatings: string; emptyNoComments: string;
  observer: string; absent: string;
  speechOne: string; speechMany: string; commentSpeechSeconds: string;
  /** A note's level, when it is not an ordinary speech note. */
  commentLevelSpeech: string; commentLevelSession: string; commentLevelConference: string;
  /** The speaking context a speech note hangs off. Same four words the organiser
   *  live wall uses, so the two surfaces never invent rival vocabulary. */
  ctxGsl: string; ctxModerated: string; ctxUnmoderated: string; ctxTour: string;
  /** Tooltip on a note whose speech time and typing time differ. */
  commentWritten: string;
  /** Tooltips on a sortable column header. Session-only: the organiser board has
   *  no sortable headers, so it never renders either of these. */
  sortAscending?: string;
  sortDescending?: string;
}

/** The exact literals this file carried before the prop existed. Any caller that
 *  passes nothing renders byte-identically to the pre-prop component. */
export const DEFAULT_SCOREBOARD_LABELS: ScoreboardLabels = {
  colRank: '#',
  colDelegation: 'DELEGATION',
  colCommittee: 'COMMITTEE',
  colSpeeches: 'SPEECHES',
  colTime: 'TIME',
  colNotes: 'NOTES',
  colScore: 'SCORE',
  sectionThisSession: 'THIS SESSION',
  sectionPointsBreakdown: 'POINTS BREAKDOWN',
  sectionChairRatings: 'CHAIR RATINGS',
  sectionChairComments: 'CHAIR COMMENTS',
  statSpeeches: 'SPEECHES',
  statSpeakingTime: 'SPEAKING TIME',
  statMotions: 'MOTIONS',
  statRightsOfReply: 'RIGHTS OF REPLY',
  statWpDr: 'WP / DR',
  statChairNotes: 'CHAIR NOTES',
  statPoints: 'POINTS',
  statObjectivePts: 'OBJECTIVE PTS',
  statQuality: 'QUALITY',
  titleQuality: 'Mean of the chair factor ratings, on a 0 to 100 scale. It is not points, and it is not added to them.',
  qualityUnrated: 'Not rated',
  titleSpeechesSplit: "{gsl} on the speakers' list · {caucus} in caucus",
  titleMotions: 'Motions this delegation raised',
  titleWpDr: 'Sponsored {wp} working paper(s) and {dr} draft resolution(s)',
  titleLedgerBlended: 'Ledger total. Score badge shows {headline}, blended with chair quality {quality}/100.',
  titleLedger: 'Ledger total.',
  titleRowSpeeches: '{gsl} GSL · {caucus} caucus',
  titleScoreBlended: '{objective} objective points · quality {quality}/100',
  titleScore: '{objective} objective points',
  titleFactorAvgOne: 'Average of {n} rating',
  titleFactorAvgMany: 'Average of {n} ratings',
  emptyNoScored: 'No scored activity yet.',
  emptyNoRatings: 'No factor ratings recorded by the chairs.',
  emptyNoComments: 'No written comments yet.',
  observer: 'Observer',
  absent: 'Absent',
  speechOne: 'speech',
  speechMany: 'speeches',
  commentSpeechSeconds: '{n}s speech',
  commentLevelSpeech: COMMENT_LEVEL_LABEL.speech,
  commentLevelSession: COMMENT_LEVEL_LABEL.session,
  commentLevelConference: COMMENT_LEVEL_LABEL.conference,
  ctxGsl: COMMENT_CONTEXT_LABEL['speakers-list'],
  ctxModerated: COMMENT_CONTEXT_LABEL['moderated-caucus'],
  ctxUnmoderated: COMMENT_CONTEXT_LABEL['unmoderated-caucus'],
  ctxTour: COMMENT_CONTEXT_LABEL['tour-de-table'],
  commentWritten: 'Written {time}',
  sortAscending: 'Sorted low to high',
  sortDescending: 'Sorted high to low',
};

const fmt = (tpl: string, vars: Record<string, string | number>): string =>
  tpl.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

export type SortKey = 'score' | 'speeches' | 'time' | 'comments' | 'name';

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'score', label: 'SCORE' },
  { key: 'speeches', label: 'SPEECHES' },
  { key: 'time', label: 'SPEAKING TIME' },
  { key: 'comments', label: 'COMMENTS' },
  { key: 'name', label: 'DELEGATION' },
];

export type SortDir = 'asc' | 'desc';

/** The direction a column reads in when you first press it: names climb A→Z,
 *  every figure starts with the biggest. Exported so a caller's header arrows and
 *  this function can never disagree about which way "unflipped" points. */
export const naturalSortDir = (key: SortKey): SortDir => (key === 'name' ? 'asc' : 'desc');

export function sortScoreboardRows(
  rows: ScoreboardDelegateRow[], sortKey: SortKey, locale: string = LOCALE,
  /** Omitted → exactly the order this function has always produced. Passing the
   *  opposite of `naturalSortDir(sortKey)` reverses it, which is what a second
   *  press on a sortable column header does. No organiser caller passes it. */
  dir?: SortDir,
): ScoreboardDelegateRow[] {
  const byName = (a: ScoreboardDelegateRow, b: ScoreboardDelegateRow) =>
    displayCountry(a.country, locale).localeCompare(displayCountry(b.country, locale), locale);
  const withComments = (r: ScoreboardDelegateRow) => r.comments.filter((c) => c.content.trim()).length;
  const flip = dir && dir !== naturalSortDir(sortKey) ? -1 : 1;
  return [...rows].sort((a, b) => flip * (() => {
    switch (sortKey) {
      case 'speeches': return (b.gslSpeeches + b.caucusSpeeches) - (a.gslSpeeches + a.caucusSpeeches) || byName(a, b);
      case 'time': return b.speakingSeconds - a.speakingSeconds || byName(a, b);
      case 'comments': return withComments(b) - withComments(a) || byName(a, b);
      case 'name': return byName(a, b);
      default: return b.headline - a.headline || byName(a, b);
    }
  })());
}

// ── Factor bar ───────────────────────────────────────────────────────────────

function FactorBar({ name, average, scaleMax, ratings, labels }: { name: string; average: number; scaleMax: number; ratings: number; labels: ScoreboardLabels }) {
  const pct = Math.max(0, Math.min(100, (average / Math.max(1, scaleMax)) * 100));
  return (
    <div style={{ marginBlockEnd: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBlockEnd: 3 }}>
        <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 600, color: NEU.ink }}>{name}</span>
        <span
          style={{ fontFamily: OUTFIT, fontSize: 11, color: SOFT, marginInlineStart: 'auto', fontVariantNumeric: 'tabular-nums' }}
          title={fmt(ratings === 1 ? labels.titleFactorAvgOne : labels.titleFactorAvgMany, { n: ratings })}
        >
          {average} / {scaleMax}
        </span>
      </div>
      <div style={{ height: 6, borderRadius: 999, backgroundColor: 'rgba(27,56,40,0.09)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, backgroundColor: NEU.forest }} />
      </div>
    </div>
  );
}

// ── Drill-in ─────────────────────────────────────────────────────────────────

const SECTION_LABEL: React.CSSProperties = {
  fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.12em',
  // `NEU.deepGold` is 2.72:1 here and was carrying every section heading in the
  // drill-in. Forest is 10.73:1 and is the same family.
  color: NEU.forest, marginBlockEnd: 8,
};

export function DelegateDetail({ row, summary = false, extra, labels = DEFAULT_SCOREBOARD_LABELS, locale = LOCALE }: {
  row: ScoreboardDelegateRow;
  /** Formats the timestamps below. Defaults to the organiser's English. */
  locale?: string;
  /** Translated strings. Omitted by every organiser caller → English literals. */
  labels?: ScoreboardLabels;
  /** Opt-in activity strip above the breakdown — everything this delegation has
   *  actually DONE this session, not only what it scored for. Off by default so
   *  the organiser drill-in is unchanged; the chair's scoreboard turns it on. */
  summary?: boolean;
  /** Slot under the breakdown. The chair's scoreboard puts its manual
   *  award / deduct control here; the organiser passes nothing, because on the
   *  conferences side this view is read-only — only chairs award points. */
  extra?: React.ReactNode;
}) {
  // Group the ledger by source, exactly as the chair's drill-in does. Only one
  // row is ever expanded at a time and a ledger is a few dozen entries, so this
  // runs on render without memoisation.
  const grouped: { sourceId: string; label: string; rows: typeof row.ledger; subtotal: number }[] = [];
  for (const r of row.ledger) {
    let g = grouped.find((x) => x.sourceId === r.sourceId);
    if (!g) { g = { sourceId: r.sourceId, label: r.label, rows: [], subtotal: 0 }; grouped.push(g); }
    g.rows.push(r);
    g.subtotal += r.pts;
  }
  const comments = row.comments.filter((c) => c.content.trim());

  const speeches = row.gslSpeeches + row.caucusSpeeches;
  // Dates were hardcoded 'en-GB' and ignored the locale entirely, so an Arabic session
  // still read "4 Sept 2026". Mapping the organiser's 'en' back to 'en-GB' keeps that
  // surface byte-identical — it is English-only by design — while a translated session
  // finally formats in its own locale.
  const dateLocale = locale === 'en' ? 'en-GB' : locale;

  // ── A note's metadata line ────────────────────────────────────────────────
  //
  // It used to print level, author, seconds and a DAY/MONTH/YEAR date. Three
  // things were wrong with that at once. The level is 'speech' on every row ever
  // written, so it said nothing. The date has no time in it, so every note in an
  // eight-hour session collapsed onto one identical string. And the speaking
  // context was on the row all along and simply never rendered, so a chair could
  // not tell a GSL note from a caucus note at all.
  //
  // Now it reads: where the speech was given, what it was about, who wrote it, how
  // long it ran, and when — to the minute.
  const stamp = (iso: string) =>
    new Date(iso).toLocaleString(dateLocale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const levelLabel = (c: ScoreboardComment) =>
    c.level === 'session' ? labels.commentLevelSession
      : c.level === 'conference' ? labels.commentLevelConference
        : c.level === 'document' ? COMMENT_LEVEL_LABEL.document
          : c.level === 'caucus' ? COMMENT_LEVEL_LABEL.caucus
            : labels.commentLevelSpeech;

  // A speech note leads with WHERE it was given; anything else leads with what
  // kind of note it is. An unknown context falls back to the stored value rather
  // than being dropped, so a context added later still shows something true.
  const contextLabel = (c: ScoreboardComment): string => {
    if (c.level !== 'speech') return levelLabel(c);
    switch (c.speechContext) {
      case 'speakers-list': return labels.ctxGsl;
      case 'moderated-caucus': return labels.ctxModerated;
      case 'unmoderated-caucus': return labels.ctxUnmoderated;
      case 'tour-de-table': return labels.ctxTour;
      default: return c.speechContext ? c.speechContext.toUpperCase() : levelLabel(c);
    }
  };

  const commentMeta = (c: ScoreboardComment): string => [
    contextLabel(c),
    c.speechTopic?.trim() || '',
    c.chairName || '',
    c.speechSeconds ? fmt(labels.commentSpeechSeconds, { n: c.speechSeconds }) : '',
    // `spokenAt` is when the SPEECH happened; `createdAt` is when the chair typed,
    // which for a note written on a past speech can be an hour later. Show the
    // speech, fall back to the row's own time on the older rows that have no
    // `spokenAt`, and keep the typing time in the tooltip.
    c.spokenAt || c.createdAt ? stamp((c.spokenAt || c.createdAt) as string) : '',
  ].filter(Boolean).join(' · ');

  const commentMetaTitle = (c: ScoreboardComment): string | undefined =>
    c.spokenAt && c.createdAt && c.spokenAt !== c.createdAt
      ? fmt(labels.commentWritten, { time: stamp(c.createdAt) })
      : undefined;

  return (
    <div style={{ backgroundColor: 'rgba(27,56,40,0.035)', borderBlockStart: `1px solid ${CARD_BORDER_COLOR}`, padding: '16px 18px' }}>
      {summary && (
        <>
          <p style={SECTION_LABEL}>{labels.sectionThisSession}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBlockEnd: 18 }}>
            <Stat label={labels.statSpeeches} value={String(speeches)} title={fmt(labels.titleSpeechesSplit, { gsl: row.gslSpeeches, caucus: row.caucusSpeeches })} />
            <Stat label={labels.statSpeakingTime} value={formatSpeakingTime(row.speakingSeconds)} />
            <Stat label={labels.statMotions} value={String(row.motions)} title={labels.titleMotions} />
            <Stat label={labels.statRightsOfReply} value={String(row.rightsOfReply)} />
            <Stat label={labels.statWpDr} value={`${row.workingPapers} / ${row.draftResolutions}`} title={fmt(labels.titleWpDr, { wp: row.workingPapers, dr: row.draftResolutions })} />
            <Stat label={labels.statChairNotes} value={String(comments.length)} />
            {/* OBJECTIVE, NOT THE BADGE. The score badge on the row is the
                HEADLINE — objective points blended with chair quality per
                `scoreBlend`. The ledger below sums to the objective total, so
                whenever a blend is set the two legitimately differ, and the
                fix is to label them, not to print one number twice. */}
            <Stat
              label={row.quality != null && row.headline !== row.objective ? labels.statObjectivePts : labels.statPoints}
              value={String(row.objective)}
              title={row.quality != null ? fmt(labels.titleLedgerBlended, { headline: row.headline, quality: row.quality }) : labels.titleLedger}
            />
            {/* QUALITY, AS A NUMBER A CHAIR CAN READ.
                `row.quality` existed on every row from the first version of this
                table and reached the screen only through `title=` tooltips and one
                CSV column, so the only visible qualitative thing was the factor bar
                further down — and a chair looking at POINTS beside SCORE had no way
                to see what moved one into the other. It is an INDEX out of 100, not
                points: it is scaled into the committee's own point unit before the
                blend (see `qualityPointScale` in scoring.ts), never added raw. */}
            <Stat
              label={labels.statQuality}
              value={row.quality != null ? `${row.quality}` : labels.qualityUnrated}
              title={labels.titleQuality}
            />
          </div>
        </>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
        {/* Points breakdown */}
        <div style={{ flex: '1 1 280px', minWidth: 0 }}>
          <p style={SECTION_LABEL}>{labels.sectionPointsBreakdown}</p>
          {grouped.length === 0 && (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: SOFT }}>{labels.emptyNoScored}</p>
          )}
          {grouped.map((g) => (
            <div key={g.sourceId} style={{ marginBlockEnd: 10 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: NEU.forest, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {g.label}
                </span>
                <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, marginInlineStart: 'auto', fontVariantNumeric: 'tabular-nums', color: g.subtotal < 0 ? RED : NEU.forest }}>
                  {g.subtotal < 0 ? '' : '+'}{g.subtotal}
                </span>
              </div>
              {g.rows.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, padding: '2px 0' }}>
                  <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: SOFT, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.detail || r.label}
                    {r.timestamp ? ` · ${new Date(r.timestamp).toLocaleString(dateLocale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}
                  </span>
                  <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontVariantNumeric: 'tabular-nums', color: r.pts < 0 ? RED : NEU.ink, flexShrink: 0 }}>
                    {r.pts < 0 ? '' : '+'}{r.pts}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>

        {/* Chair ratings + comments */}
        <div style={{ flex: '1 1 280px', minWidth: 0 }}>
          <p style={SECTION_LABEL}>{labels.sectionChairRatings}</p>
          {row.factors.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: SOFT, marginBlockEnd: 14 }}>
              {labels.emptyNoRatings}
            </p>
          ) : (
            <div style={{ marginBlockEnd: 14 }}>
              {row.factors.map((f) => (
                <FactorBar key={f.id} name={f.name} average={f.average} scaleMax={f.scaleMax} ratings={f.ratings} labels={labels} />
              ))}
            </div>
          )}

          <p style={SECTION_LABEL}>{labels.sectionChairComments}</p>
          {comments.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: SOFT }}>{labels.emptyNoComments}</p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                style={{
                  backgroundColor: NEU.surface, border: `1px solid ${CARD_BORDER_COLOR}`, borderRadius: 10,
                  padding: '9px 11px', marginBlockEnd: 7,
                }}
              >
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.ink, lineHeight: 1.5 }}>{c.content}</p>
                <p title={commentMetaTitle(c)} style={{ fontFamily: OUTFIT, fontSize: 10.5, color: SOFT, marginBlockStart: 5 }}>
                  {commentMeta(c)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
      {extra}
    </div>
  );
}

// ── Table ────────────────────────────────────────────────────────────────────

const HEADER_CELL: React.CSSProperties = {
  fontFamily: OUTFIT, fontWeight: 800, fontSize: 10, letterSpacing: '0.1em', color: SOFT,
};

export function ScoreboardTable({
  rows,
  sortKey,
  showCommitteeColumn,
  expanded,
  onExpand,
  emptyText = 'No delegations match this filter.',
  locale = LOCALE,
  detailSummary = false,
  detailExtra,
  labels = DEFAULT_SCOREBOARD_LABELS,
  onSortChange,
  sortDir,
  circleFlags = false,
  flagSize,
  renderDetail,
  hideNotesColumn = false,
  columnWidths,
  wrapHeaders = false,
  renderScore,
}: {
  rows: ScoreboardDelegateRow[];
  /** Translated strings. Omitted by every organiser caller → English literals. */
  labels?: ScoreboardLabels;
  sortKey: SortKey;
  showCommitteeColumn: boolean;
  expanded: string | null;
  onExpand: (key: string | null) => void;
  emptyText?: string;
  /** Locale for delegation names. Conferences surfaces are English-only and omit it. */
  locale?: string;
  /** Show the activity strip at the top of an expanded row. */
  detailSummary?: boolean;
  /** Extra content under an expanded row's breakdown — the chair's manual
   *  award / deduct control. Omitted on the read-only organiser surfaces. */
  detailExtra?: (row: ScoreboardDelegateRow) => React.ReactNode;
  // ── Session-only, all defaulted off ───────────────────────────────────────
  // The organiser board passes none of these and renders exactly as before.
  /** Makes the column headers pressable. The chair's scoreboard sorts from the
   *  headers and has no sort control of its own; the organiser board keeps its
   *  SORT BY pills, so it leaves this undefined and the headers stay plain text. */
  onSortChange?: (key: SortKey, dir: SortDir) => void;
  /** Which way the active column currently reads. Only meaningful with `onSortChange`. */
  sortDir?: SortDir;
  /** Round flags (`SeatCircleFlag`) instead of the rectangular `SeatFlag`. */
  circleFlags?: boolean;
  /** Flag box in px. Defaults to the 20px the table has always drawn. */
  flagSize?: number;
  /** Replaces the whole expanded drill-in. The chair's scoreboard passes its
   *  icon-led delegate profile; omitted → `DelegateDetail`, unchanged. */
  renderDetail?: (row: ScoreboardDelegateRow) => React.ReactNode;
  /** Drops the NOTES column (header, cell and the phone line's note count). The
   *  chair's board does not count chair notes per delegation. */
  hideNotesColumn?: boolean;
  /** Wider figure columns, in px. Omitted → 70 / 78 / 62, as always. */
  columnWidths?: { speeches?: number; time?: number; score?: number };
  /** Header labels wrap onto a second line instead of being cut off with an
   *  ellipsis. Translated labels ("DISCURSOS", "المداخلات") do not fit a
   *  fixed 70px column on one line. */
  wrapHeaders?: boolean;
  /** Replaces the forest score badge on each row. */
  renderScore?: (row: ScoreboardDelegateRow) => React.ReactNode;
}) {
  const px = flagSize ?? 20;
  const wSpeeches = columnWidths?.speeches ?? 70;
  const wTime = columnWidths?.time ?? 78;
  const wScore = columnWidths?.score ?? 62;
  const sortable = !!onSortChange;
  const activeDir = sortDir ?? naturalSortDir(sortKey);

  /** A column header. Plain text without `onSortChange` — which is every organiser
   *  call site — and a real button with it, so the chair sorts by pressing the
   *  column instead of hunting for a dropdown. Pressing the active column again
   *  reverses it; pressing another column starts at that column's natural end
   *  (biggest first for a figure, A→Z for a name). */
  const header = (label: string, sortKeyFor: SortKey | undefined, style: React.CSSProperties) => {
    if (!sortable || !sortKeyFor) return <span style={{ ...HEADER_CELL, ...style }}>{label}</span>;
    const active = sortKey === sortKeyFor;
    const dir = active ? activeDir : naturalSortDir(sortKeyFor);
    const Arrow = dir === 'asc' ? ChevronUp : ChevronDown;
    const alignEnd = style.textAlign === 'end';
    // `aria-sort` belongs on a column header, not on the button, so the button sits
    // inside a `columnheader` cell (the strip is a `row` whenever it is sortable).
    const { width, flex, minWidth, textAlign } = style;
    return (
      <span
        role="columnheader"
        aria-sort={active ? (activeDir === 'asc' ? 'ascending' : 'descending') : 'none'}
        style={{ width, flex, minWidth, textAlign, display: 'flex', justifyContent: alignEnd ? 'flex-end' : 'flex-start' }}
      >
      <button
        type="button"
        onClick={() => onSortChange!(sortKeyFor, active ? (activeDir === 'asc' ? 'desc' : 'asc') : naturalSortDir(sortKeyFor))}
        title={active ? (activeDir === 'asc' ? labels.sortAscending : labels.sortDescending) : undefined}
        className="gv-sort-th focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded-md"
        style={{
          ...HEADER_CELL, maxWidth: '100%',
          display: 'inline-flex', alignItems: 'center', gap: 3,
          justifyContent: alignEnd ? 'flex-end' : 'flex-start',
          background: 'none', border: 'none', cursor: 'pointer',
          color: active ? NEU.forest : HEADER_CELL.color,
          // The header strip is 10px type in a 10px-tall row; a bare button would
          // be a 12px target. Padding pulls it out to a 28px band without moving
          // the label, which stays on the grid the data columns below sit on.
          paddingBlock: 6, marginBlock: -6, paddingInline: 4, marginInline: -4,
          transition: `color 140ms ${EASE}`,
          ...(wrapHeaders ? { letterSpacing: '0.06em', lineHeight: 1.2 } : {}),
        }}
      >
        {alignEnd && <Arrow size={11} strokeWidth={3} style={{ opacity: active ? 1 : 0, flexShrink: 0 }} aria-hidden />}
        <span
          style={wrapHeaders
            ? { whiteSpace: 'normal', overflowWrap: 'anywhere', textAlign: alignEnd ? 'end' : 'start', minWidth: 0 }
            : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {label}
        </span>
        {!alignEnd && <Arrow size={11} strokeWidth={3} style={{ opacity: active ? 1 : 0, flexShrink: 0 }} aria-hidden />}
      </button>
      </span>
    );
  };

  return (
    <div
      style={{
        backgroundColor: NEU.surface,
        border: `1px solid ${CARD_BORDER_COLOR}`,
        borderRadius: 16,
        boxShadow: NEU.outSm,
        overflow: 'hidden',
      }}
    >
      {/* Header row — hidden on narrow screens where the cards stack */}
      <div
        className="hidden md:flex"
        role={sortable ? 'row' : undefined}
        style={{
          alignItems: 'center', gap: 12, paddingInline: 18, paddingBlock: 10,
          borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}`, backgroundColor: 'rgba(27,56,40,0.04)',
        }}
      >
        <span style={{ ...HEADER_CELL, width: 28, textAlign: 'end' }}>{labels.colRank}</span>
        <span style={{ width: Math.max(22, px + 2) }} />
        {header(labels.colDelegation, 'name', { flex: 1, minWidth: 0 })}
        {showCommitteeColumn && <span style={{ ...HEADER_CELL, width: 120 }}>{labels.colCommittee}</span>}
        {header(labels.colSpeeches, 'speeches', { width: wSpeeches, textAlign: 'end' })}
        {header(labels.colTime, 'time', { width: wTime, textAlign: 'end' })}
        {!hideNotesColumn && header(labels.colNotes, 'comments', { width: 62, textAlign: 'end' })}
        {header(labels.colScore, 'score', { width: wScore, textAlign: 'end' })}
        <span style={{ width: 16 }} />
      </div>

      {rows.length === 0 && (
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: SOFT, textAlign: 'center', padding: '40px 0' }}>
          {emptyText}
        </p>
      )}

      {rows.map((r, i) => {
        const open = expanded === r.key;
        const noteCount = r.comments.filter((c) => c.content.trim()).length;
        return (
          <div key={r.key} style={{ borderBlockEnd: i < rows.length - 1 || open ? `1px solid ${CARD_BORDER_COLOR}` : 'none' }}>
            <button
              onClick={() => onExpand(open ? null : r.key)}
              aria-expanded={open}
              className="w-full focus:outline-none px-3 py-2.5 md:px-[18px] md:py-[11px]"
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                background: open ? 'rgba(27,56,40,0.05)' : 'transparent',
                border: 'none', cursor: 'pointer', textAlign: 'start',
                // NEVER `flex-wrap: wrap` again — see the block comment below.
                flexWrap: 'nowrap', minHeight: Math.max(52, px + 18),
                transition: `background 160ms ${EASE}`,
              }}
              onMouseEnter={(e) => { if (!open) (e.currentTarget as HTMLElement).style.background = 'rgba(27,56,40,0.03)'; }}
              onMouseLeave={(e) => { if (!open) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
            >
              <span className="hidden md:inline-block" style={{ width: 28, fontFamily: OUTFIT, fontSize: 11.5, color: SOFT, fontVariantNumeric: 'tabular-nums', textAlign: 'end', flexShrink: 0 }}>
                {sortKey === 'name' ? '' : i + 1}
              </span>
              {/* ROUND, AND BIG ENOUGH TO READ ACROSS THE DAIS. `SeatCircleFlag`
                  draws the circle-flag artwork (a flag drawn FOR a disc), so it
                  fills the circle edge to edge — never a `getFlagUrl` rectangle
                  inside a `rounded-full` box (CLAUDE.md §8). Crests resolve
                  through the page's `SeatArtProvider` exactly as `SeatFlag` does.
                  Off by default: the organiser board keeps its 20px rectangle. */}
              <span style={{ width: Math.max(22, px + 2), flexShrink: 0, display: 'inline-flex', ...(circleFlags ? { justifyContent: 'center' } : {}) }}>
                {circleFlags
                  ? <SeatCircleFlag country={r.country} size={px} decorative />
                  : <SeatFlag country={r.country} size={px} />}
              </span>
              <span style={{ flex: '1 1 0', minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: OUTFIT, fontWeight: 600, fontSize: 13.5, color: NEU.ink, lineHeight: 1.25, overflowWrap: 'anywhere' }}>
                  <span className="md:hidden" style={{ color: SOFT, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                    {sortKey === 'name' ? '' : `${i + 1}. `}
                  </span>
                  <SeatName name={displayCountry(r.country, locale)} max={24} style={{ verticalAlign: 'top' }} />
                </span>
                {(r.status === 'absent' || r.isObserver) && (
                  <span style={{ fontFamily: OUTFIT, fontSize: 10.5, color: SOFT }}>
                    {r.isObserver ? labels.observer : labels.absent}
                  </span>
                )}
                {/* The COMMITTEE column below is `hidden md:inline-block`, so on
                    the conference-wide scoreboard — the only caller that asks
                    for it — the room a delegation belongs to would simply
                    vanish on a phone. It reappears here instead. */}
                {showCommitteeColumn && (
                  <span
                    className="block md:hidden"
                    style={{ fontFamily: OUTFIT, fontSize: 10.5, color: SOFT, lineHeight: 1.25, overflowWrap: 'anywhere' }}
                    title={r.committeeName}
                  >
                    {committeeDisplayName(r.committeeName, r.committeeAbbrev)}
                  </span>
                )}
                {/* THE PHONE ROW, AND WHY IT EXISTS.
                    The column header above is `hidden md:flex`, so below 768px
                    nothing labelled these figures — and the row was
                    `flex-wrap: wrap`, so at 375px it broke into three lines and
                    rendered as `1 · flag · United States` / `4  10m 40s  1` /
                    `128 ›`: 110px tall, four bare numbers, and the score badge
                    orphaned on its own line under the rank. That is what "scores
                    seem broken" is.
                    Below `md` the three secondary figures move here as ONE
                    labelled line under the delegation, the score badge stays on
                    the right where a score belongs, and the row never wraps. */}
                <span
                  // `flex md:hidden`, NOT an inline `display: flex` — an inline
                  // style beats the utility class, so `md:hidden` could not turn
                  // it off and both the phone line and the desktop columns
                  // rendered at once above 768px.
                  className="flex md:hidden"
                  style={{
                    alignItems: 'center', gap: 5, marginBlockStart: 3,
                    fontFamily: OUTFIT, fontSize: 11, color: SOFT,
                    fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                    overflow: 'hidden', textOverflow: 'ellipsis',
                  }}
                >
                  {r.gslSpeeches + r.caucusSpeeches} {r.gslSpeeches + r.caucusSpeeches === 1 ? labels.speechOne : labels.speechMany}
                  <span aria-hidden style={{ opacity: 0.5 }}>·</span>
                  {formatSpeakingTime(r.speakingSeconds)}
                  {!hideNotesColumn && (<>
                  <span aria-hidden style={{ opacity: 0.5 }}>·</span>
                  <MessageSquareQuote size={11} strokeWidth={2.2} style={{ flexShrink: 0, color: noteCount ? NEU.forest : SOFT, opacity: noteCount ? 1 : 0.55 }} />
                  {noteCount}
                  </>)}
                </span>
              </span>
              {showCommitteeColumn && (
                <span
                  className="hidden md:inline-block"
                  style={{ width: 120, flexShrink: 0, fontFamily: OUTFIT, fontSize: 11.5, color: SOFT, lineHeight: 1.25, overflowWrap: 'anywhere' }}
                  title={r.committeeName}
                >
                  {committeeDisplayName(r.committeeName, r.committeeAbbrev)}
                </span>
              )}
              <span
                className="hidden md:inline-block"
                style={{ width: wSpeeches, flexShrink: 0, fontFamily: OUTFIT, fontSize: 12.5, color: SOFT, fontVariantNumeric: 'tabular-nums', textAlign: 'end' }}
                title={fmt(labels.titleRowSpeeches, { gsl: r.gslSpeeches, caucus: r.caucusSpeeches })}
              >
                {r.gslSpeeches + r.caucusSpeeches}
              </span>
              <span className="hidden md:inline-block" style={{ width: wTime, flexShrink: 0, fontFamily: OUTFIT, fontSize: 12.5, color: SOFT, fontVariantNumeric: 'tabular-nums', textAlign: 'end' }}>
                {formatSpeakingTime(r.speakingSeconds)}
              </span>
              {!hideNotesColumn && (
              <span className="hidden md:inline-flex" style={{ width: 62, flexShrink: 0, fontFamily: OUTFIT, fontSize: 12.5, color: noteCount ? NEU.forest : SOFT, opacity: noteCount ? 1 : 0.55, fontVariantNumeric: 'tabular-nums', textAlign: 'end', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                <MessageSquareQuote size={12} strokeWidth={2.2} />
                {noteCount}
              </span>
              )}
              {renderScore ? (
                <span className="w-auto md:w-[var(--sb-score-w)]" style={{ flexShrink: 0, textAlign: 'end', ['--sb-score-w' as string]: `${wScore}px` }}>
                  {renderScore(r)}
                </span>
              ) : (
              <span className="w-auto md:w-[62px]" style={{ flexShrink: 0, textAlign: 'end' }}>
                <span
                  style={{
                    fontFamily: OUTFIT, fontWeight: 800, fontSize: 12.5, fontVariantNumeric: 'tabular-nums',
                    backgroundColor: NEU.forest, color: NEU.gold, borderRadius: 999,
                    paddingInline: 9, paddingBlock: 2, display: 'inline-block',
                  }}
                  title={r.quality != null
                    ? fmt(labels.titleScoreBlended, { objective: r.objective, quality: r.quality })
                    : fmt(labels.titleScore, { objective: r.objective })}
                >
                  {r.headline}
                </span>
              </span>
              )}
              <span style={{ width: 16, flexShrink: 0, display: 'inline-flex', color: SOFT }}>
                <ChevronRight
                  size={14}
                  style={{ transform: open ? 'rotate(90deg)' : 'none', transition: `transform 160ms ${EASE}` }}
                />
              </span>
            </button>
            {open && (renderDetail
              ? renderDetail(r)
              : <DelegateDetail row={r} summary={detailSummary} extra={detailExtra?.(r)} locale={locale} labels={labels} />)}
          </div>
        );
      })}
    </div>
  );
}

// ── One committee's scoreboard, as a BODY ───────────────────────────────────
//
// TWO CALLERS, ONE IMPLEMENTATION — the same rule the table above follows.
//
//   • `CommitteeScoreboardModal`, the standalone Points view opened from a
//     card's footer;
//   • the recap modal's Scoreboard side-tab, which shows the identical view
//     without making the organiser close one dialog and open another.
//
// It lives HERE rather than in `CommitteeScoreboardModal` because `LiveModals`
// (which owns the recap) is already imported BY that file — reaching back the
// other way would make the pair circular. This module imports nothing from
// either, so both can use it.
//
// It computes nothing: `loadConferenceScoreboard` scores the whole conference
// with the same functions the chair's ScoreboardPanel uses, and this filters
// that result to one committee.

/** One figure tile. `title` rides on the text nodes rather than on a wrapper so
 *  that adding it changed nothing structural about the four tiles the organiser
 *  scoreboard already renders — with no `title` the attribute is simply absent. */
export function Stat({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <NeuInset className="text-center" style={{ padding: '10px 14px', borderRadius: 12, flex: '1 1 96px', minWidth: 0 }}>
      <p title={title} style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 20, color: NEU.ink, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </p>
      <p title={title} style={{ fontFamily: OUTFIT, fontSize: 9, fontWeight: 800, letterSpacing: '0.11em', color: SOFT, marginBlockStart: 5 }}>
        {label}
      </p>
    </NeuInset>
  );
}

export function CommitteeScoreboardBody({
  committeeId, scoreboard, loading, error, hasSession, delegationSize, conferenceSlug,
}: {
  /** `conference_committees.id` — exactly what a live card is keyed on, and what
   *  `ScoreboardDelegateRow.committeeId` carries. */
  committeeId: string;
  /** The whole-conference payload, loaded once by the page and filtered here.
   *  Loading it per committee would re-read the conference for every card the
   *  organiser opens. */
  scoreboard: ConferenceScoreboard | null;
  loading: boolean;
  error: string;
  /** False → the committee was never linked to a session, so there is nothing
   *  to score and the empty state says so instead of blaming the reader. */
  hasSession: boolean;
  delegationSize: number;
  conferenceSlug: string;
}) {
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [expanded, setExpanded] = useState<string | null>(null);

  const rows: ScoreboardDelegateRow[] = useMemo(() => {
    const mine = (scoreboard?.rows ?? []).filter((r) => r.committeeId === committeeId);
    return sortScoreboardRows(mine, sortKey);
  }, [scoreboard, committeeId, sortKey]);

  const totals = useMemo(() => ({
    delegations: rows.length,
    speeches: rows.reduce((s, r) => s + r.gslSpeeches + r.caucusSpeeches, 0),
    seconds: rows.reduce((s, r) => s + r.speakingSeconds, 0),
    comments: rows.reduce((s, r) => s + r.comments.filter((c) => c.content.trim()).length, 0),
  }), [rows]);

  return (
    <>
      <p className="text-[12.5px] mb-4" style={{ color: SOFT, fontFamily: OUTFIT, maxWidth: 620 }}>
        Exactly what the chairs of this committee see from the dais: objective points, speeches,
        factor ratings and written notes. Read-only: only chairs award points.
        {/* DOUBLE DELEGATION, STATED RATHER THAN SILENTLY MISCOUNTED.
            Every row below is one DELEGATION, because that is the only unit the
            live session has: `delegates` is UNIQUE on (committee_id, country),
            so two delegates sharing a seat produce one roll entry, one place in
            the speakers' list and one score. That is correct — they speak on one
            nameplate — but "12 delegations" in a double committee means 24
            people, and a reader who is not told that will read it as 12.
            Splitting the score between them would be inventing a number the
            chairs never recorded. */}
        {delegationSize >= 2 && (
          <>
            {' '}This is a <strong>double-delegation</strong> committee: each row is one delegation
            shared by two delegates, who are scored together because the chairs score the country.
            Open a delegation from its flag on the live card to see both names.
          </>
        )}
      </p>

      {error && (
        <p
          className="text-xs mb-4"
          style={{
            fontFamily: OUTFIT, color: RED, backgroundColor: 'rgba(139,32,32,0.06)',
            border: '1px solid rgba(139,32,32,0.2)', borderRadius: 10, padding: '8px 12px',
          }}
        >
          {error}
        </p>
      )}

      {loading && (
        <div className="flex justify-center py-14">
          <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: NEU.forest, borderTopColor: 'transparent' }} />
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="flex gap-2.5 flex-wrap mb-4">
            <Stat label="DELEGATIONS" value={String(totals.delegations)} />
            <Stat label="SPEECHES" value={String(totals.speeches)} />
            <Stat label="SPEAKING TIME" value={formatSpeakingTime(totals.seconds)} />
            <Stat label="CHAIR NOTES" value={String(totals.comments)} />
          </div>

          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 12, letterSpacing: '0.12em', color: SOFT }}>
              SORT BY
            </span>
            {SORTS.map((s) => (
              <NeuPill key={s.key} active={sortKey === s.key} onClick={() => setSortKey(s.key)}>
                {s.label}
              </NeuPill>
            ))}
          </div>

          <ScoreboardTable
            rows={rows}
            sortKey={sortKey}
            showCommitteeColumn={false}
            expanded={expanded}
            onExpand={setExpanded}
            emptyText={
              hasSession
                ? 'No delegations have been scored in this committee yet.'
                : 'This committee has no live session yet, so there is nothing to score.'
            }
          />

          {/* The one link out. The conference-wide scoreboard is no longer a
              dashboard tab, but it is still where cross-committee comparison
              and the CSV export live, so it stays reachable — pre-filtered to
              this committee. */}
          <Link
            href={`/manage/${conferenceSlug}/scoreboard?committee=${encodeURIComponent(committeeId)}`}
            className="inline-flex items-center gap-2 mt-4 text-xs font-bold"
            style={{
              color: NEU.forest, fontFamily: OUTFIT, textDecoration: 'none',
              border: `1px solid ${CARD_BORDER_COLOR}`, borderRadius: 999, padding: '8px 14px',
            }}
          >
            <Trophy size={13} />
            Compare across committees &amp; export CSV
            <ExternalLink size={12} />
          </Link>
        </>
      )}
    </>
  );
}
