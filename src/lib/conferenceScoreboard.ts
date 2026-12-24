// ============================================================
// src/lib/conferenceScoreboard.ts
//
// Conference-wide (secretariat) view of the SESSIONS scoreboard.
//
// The scoring maths is NOT re-implemented here. Every point in this module
// comes out of src/lib/scoring.ts — the same pure functions the chair's
// ScoreboardPanel calls (`computeObjectiveScore`, `computeLedger`,
// `computeQualityScore`, `computeHeadline`, `getScoringConfig`). This file only
// does two things scoring.ts cannot:
//
//   1. LOADS the session rows for every committee of a conference and assembles
//      them into the `Committee` shape those functions already accept.
//   2. FOLDS per-delegate activity counts (speeches / speaking time / motions /
//      docs) — `buildActivityRow` below is a straight extraction of
//      ScoreboardPanel's private `buildMatrix`, so the chair panel can adopt it
//      later with a one-line import swap. Its `total` still comes from
//      computeObjectiveScore; nothing about the arithmetic is duplicated.
//
// THE CONFERENCE ↔ SESSION LINK
// `committees` (sessions) carries NO conference foreign key. The link lives on
// the conferences side: `conference_committees.session_id` → `committees.id`,
// with `conference_committees.session_code` mirroring `committees.code`.
// (`committees.session_origin` is only a 'conference' | 'standalone' flag — it
// names no conference and cannot be joined on.)
//
// ACCESS
// Read-only. Every sessions table (`committees`, `delegates`, `messages`,
// `documents`, `feedback`) has an RLS SELECT policy of `USING (true)` for role
// `public`, so an authenticated organiser can already read all of it — no
// migration is needed for this surface. See scratch-scoreboard-rls.sql for the
// tightening that WOULD be required if those SELECT policies are ever narrowed.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Committee,
  Delegate,
  DelegateStatus,
  CommitteeDocument,
  DocumentStatus,
  SessionPhase,
  ChatMessage,
} from './types';
import type { RankingFactor, ScoringConfig } from './settingsStore';
import {
  computeObjectiveScore,
  computeLedger,
  raisedMotionsFor,
  type ScoringOptions,
  everPresentFromHistory,
  computeQualityScore,
  computeHeadline,
  getScoringConfig,
  parseLedgerEvents,
  type LedgerRow,
} from './scoring';
import type { FeedbackEntry, FeedbackLevel } from './committeeService';
import { readStatusHistory } from './attendanceHistory';
import { fetchAllRows } from './fetchAllRows';

type DbRow = Record<string, unknown>;

// ── Public shapes ────────────────────────────────────────────────────────────

/** One chair note attached to a delegation. `content` is the chair's free text. */
export interface ScoreboardComment {
  id: string;
  chairName: string;
  content: string;
  level: FeedbackLevel;
  factorScores: Record<string, number>;
  speechContext: string | null;
  speechSeconds: number | null;
  /** The caucus topic or motion label the speech was given under. Null on the GSL
   *  when the committee has no topic, and on rows written before it was stored. */
  speechTopic: string | null;
  /** When the SPEECH happened, which is not `createdAt` — that is when the chair
   *  typed. Null until the speech is logged, and on pre-existing rows. */
  spokenAt: string | null;
  createdAt: string;
}

/** One factor (Diplomacy, Public Speaking, …) averaged over a delegation's ratings. */
export interface ScoreboardFactor {
  id: string;
  name: string;
  average: number;
  scaleMax: number;
  ratings: number;
}

/** Everything the secretariat sees for one delegation in one committee. */
export interface ScoreboardDelegateRow {
  key: string;                       // `${sessionCommitteeId}|${country}`
  committeeId: string;               // conference_committees.id
  committeeName: string;
  committeeAbbrev: string | null;
  sessionCode: string;
  country: string;
  status: DelegateStatus;
  isObserver: boolean;

  headline: number;                  // objective blended with quality per config
  objective: number;
  quality: number | null;            // 0–100, null when no chair ratings exist

  gslSpeeches: number;
  caucusSpeeches: number;
  speakingSeconds: number;
  motions: number;
  rightsOfReply: number;
  workingPapers: number;
  draftResolutions: number;
  manual: number;

  ledger: LedgerRow[];
  comments: ScoreboardComment[];
  factors: ScoreboardFactor[];
}

export interface ScoreboardCommitteeSummary {
  id: string;                        // conference_committees.id
  name: string;
  abbreviation: string | null;
  sessionCode: string;
  sessionCommitteeId: string;
  delegates: number;
  speeches: number;
  speakingSeconds: number;
  comments: number;
  /** true when the chair blends subjective quality into the headline score. */
  blended: boolean;
}

export interface ConferenceScoreboard {
  committees: ScoreboardCommitteeSummary[];
  rows: ScoreboardDelegateRow[];
  /** The assembled session and its feedback, keyed by session committee id (the
   *  part of `ScoreboardDelegateRow.key` before the `|`). The organiser board
   *  hands these to the chair's `DelegateProfile` (point slices + speech history),
   *  so an opened delegation reads exactly as it does on the dais. Log-only
   *  messages and no live-floor state: enough for scoring and History. */
  sessions: Record<string, { committee: Committee; feedback: FeedbackEntry[] }>;
  /** Conference committees with no linked live session yet — nothing to score. */
  unlinked: { id: string; name: string; abbreviation: string | null }[];
}

// ── Loading helpers ──────────────────────────────────────────────────────────

/** Every row matching `committee_id IN (ids)`, paging past the 1000-row cap, sorted by
 *  `orderBy` then id so pages never overlap. A failed page throws: partial totals are wrong. */
async function fetchAllByCommittee(
  supabase: SupabaseClient,
  table: string,
  columns: string,
  ids: string[],
  orderBy: string,
  equals: Record<string, string> = {},
): Promise<DbRow[]> {
  if (ids.length === 0) return [];
  const out: DbRow[] = [];
  // Chunk the IN list too — a very large conference can blow the URL length.
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const { data, error } = await fetchAllRows<DbRow>((from, to) => {
      let q = supabase.from(table).select(columns).in('committee_id', chunk);
      for (const [col, value] of Object.entries(equals)) q = q.eq(col, value);
      return q.order(orderBy).order('id').range(from, to) as unknown as PromiseLike<{ data: DbRow[] | null; error: unknown }>;
    });
    if (error) {
      console.error(`[conferenceScoreboard] ${table} load failed:`, error);
      throw error;
    }
    out.push(...data);
  }
  return out;
}

function groupBy(rows: DbRow[], key = 'committee_id'): Map<string, DbRow[]> {
  const map = new Map<string, DbRow[]>();
  for (const r of rows) {
    const k = r[key] as string;
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return map;
}

/**
 * A session `committees` row plus the four child tables scoring.ts reads,
 * assembled into the `Committee` shape. Live-session fields the scoreboard has
 * no use for (speakers list, caucus queue, current speaker, motions) are left
 * empty on purpose — nothing in scoring.ts touches them.
 */
function assembleScoringCommittee(
  row: DbRow,
  delegateRows: DbRow[],
  messageRows: DbRow[],
  documentRows: DbRow[],
): Committee {
  const settings = (row.settings as Record<string, unknown>) ?? null;

  const delegates: Delegate[] = delegateRows.map((d) => ({
    id: d.id as string,
    country: d.country as string,
    status: d.status as DelegateStatus,
    isObserver: (d.is_observer as boolean) ?? false,
  }));

  const messages: ChatMessage[] = messageRows.map((m) => ({
    id: m.id as string,
    sender: m.sender as string,
    content: (m.content as string) ?? '',
    timestamp: new Date(m.created_at as string),
    isPrivate: false,
    recipient: (m.recipient as string) ?? undefined,
  }));

  const documents: CommitteeDocument[] = documentRows.map((d) => ({
    id: d.id as string,
    type: d.type as CommitteeDocument['type'],
    docCode: (d.doc_code as string) ?? '',
    title: (d.title as string) ?? '',
    sponsors: (d.sponsors as string[]) ?? [],
    content: '',
    status: d.status as DocumentStatus,
    submittedAt: d.created_at as string,
    // A rejected paper earns no points; rows read without the column count as before.
    approval: (d.approval as CommitteeDocument['approval']) ?? undefined,
  }));

  return {
    id: row.id as string,
    code: row.code as string,
    name: row.name as string,
    topic: (row.topic as string) ?? '',
    chairName: ((row.chair_names as string[]) ?? [])[0] ?? 'Chair',
    chairNames: (row.chair_names as string[]) ?? [],
    delegates,
    phase: row.phase as SessionPhase,
    speakersList: [],
    caucusQueue: [],
    currentSpeaker: null,
    speakerTimeLimit: (row.speaker_time_limit as number) ?? 0,
    speakerTimeRemaining: 0,
    speakerStartedAt: null,
    motions: [],
    pendingMotions: [],
    resolutions: [],
    documents,
    // Read when the loader selected it (the History tab's live segment); the
    // live wall's `sessionHeadlineScores` passes rows without it and gets null.
    caucus: (row.caucus as Committee['caucus']) ?? null,
    messages,
    createdAt: new Date(row.created_at as string),
    suspendedAt: (row.suspended_at as string | null | undefined) ?? null,
    endedAt: (row.ended_at as string | null | undefined) ?? null,
    dbSettings: settings,
    dbScoring: (settings?.scoring as ScoringConfig | undefined) ?? null,
  };
}

/**
 * The HEADLINE score of every delegation in one session, from raw rows, with exactly the
 * arithmetic the chair's scoreboard and the organiser scoreboard use (`computeObjectiveScore`
 * over the committee's own `getScoringConfig`, so motionRaised / motionPassed / right of
 * reply / documents / manual rows all count, then `computeQualityScore` + `computeHeadline`
 * for the blend). The organiser live wall calls this (18 Sep 2026): it used to carry its own
 * hardcoded formula with no motion or right-of-reply points, so its "top / quietest" never
 * matched the chair's board. `messageRows` must carry `sender`, `recipient` and `content`;
 * `feedbackRows` `country`, `level`, `factor_scores`, `created_at`.
 */
export function sessionHeadlineScores(
  row: DbRow,
  delegateRows: DbRow[],
  messageRows: DbRow[],
  documentRows: DbRow[],
  feedbackRows: DbRow[],
  // The roll-call history as a set (`everPresentFromHistory`) when the caller has it;
  // without it attendance follows the current status.
  opts?: ScoringOptions,
): { country: string; objective: number; headline: number }[] {
  const committee = assembleScoringCommittee(row, delegateRows, messageRows, documentRows);
  const cfg = getScoringConfig(committee);
  const feedback = feedbackRows.map((f) => ({
    country: (f.country as string) ?? '',
    level: ((f.level as string) ?? 'speech'),
    factorScores: (f.factor_scores as Record<string, number>) ?? {},
    createdAt: (f.created_at as string) ?? '',
  }));
  return committee.delegates.map((d) => {
    const objective = computeObjectiveScore(committee, d.country, opts).total;
    const quality = computeQualityScore(feedback, d.country, cfg);
    return { country: d.country, objective, headline: computeHeadline(objective, quality, cfg) };
  });
}

// ── Per-delegate folds ───────────────────────────────────────────────────────

/**
 * Activity counts for ONE delegation. Extracted verbatim from
 * ScoreboardPanel's private `buildMatrix` so the two surfaces can never drift;
 * `total` still comes from computeObjectiveScore, so the arithmetic lives in
 * exactly one place.
 */
export function buildActivityRow(committee: Committee, country: string, opts?: ScoringOptions) {
  const mine = parseLedgerEvents(committee).filter((e) => e.country === country);
  const speeches = mine.filter((e) => (e.type ?? 'speech') === 'speech');
  // Rejected papers earn nothing and are not counted (scoring.ts, owner 23 Oct 2026).
  const docs = (committee.documents ?? []).filter((doc) => doc.sponsors.includes(country) && doc.approval !== 'rejected');
  return {
    gsl: speeches.filter((e) => e.context === 'speakers-list').length,
    caucus: speeches.filter((e) => e.context !== 'speakers-list').length,
    seconds: speeches.reduce((s, e) => s + (e.seconds ?? 0), 0),
    // Credited to the proposer as last edited (scoring.ts `raisedMotionsFor`).
    motions: raisedMotionsFor(committee, country).length,
    rtr: mine.filter((e) => e.type === 'right-of-reply').length,
    wp: docs.filter((doc) => doc.type === 'working-paper').length,
    dr: docs.filter((doc) => doc.type === 'draft-resolution').length,
    manual: mine
      .filter((e) => e.type === 'manual-award' || e.type === 'manual-deduct')
      .reduce((s, e) => s + (e.type === 'manual-deduct' ? -Math.abs(e.value ?? 0) : Math.abs(e.value ?? 0)), 0),
    total: computeObjectiveScore(committee, country, opts).total,
  };
}

/** Mean of each ENABLED factor across every rating a delegation actually received.
 *
 *  Exported so the chair's own scoreboard (`src/lib/sessionScoreboard.ts`) folds
 *  factors the identical way rather than growing a second copy of this loop.
 *  NOTE: it deliberately ignores `ScoringConfig.factorRatingsEnabled` — that flag
 *  gates the chair's rating INPUT, never the display of ratings already given. */
export function foldFactors(
  feedback: FeedbackEntry[],
  country: string,
  factors: RankingFactor[],
  scaleMax: number,
): ScoreboardFactor[] {
  const mine = feedback.filter((f) => f.country === country);
  const out: ScoreboardFactor[] = [];
  for (const f of factors) {
    if (!f.enabled) continue;
    const vals = mine
      .map((m) => m.factorScores?.[f.id])
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (!vals.length) continue;
    out.push({
      id: f.id,
      name: f.name,
      average: Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 10) / 10,
      scaleMax,
      ratings: vals.length,
    });
  }
  return out;
}

// ── Entry point ──────────────────────────────────────────────────────────────

export async function loadConferenceScoreboard(
  supabase: SupabaseClient,
  conferenceId: string,
  /** Restrict to these conference_committees ids (a chair's own committee for the awards slate). */
  onlyCommitteeIds?: string[],
): Promise<ConferenceScoreboard> {
  let ccQuery = supabase
    .from('conference_committees')
    .select('id, name, abbreviation, session_id, session_code')
    .eq('conference_id', conferenceId)
    .order('name');
  if (onlyCommitteeIds && onlyCommitteeIds.length > 0) ccQuery = ccQuery.in('id', onlyCommitteeIds);
  const { data: ccData, error: ccError } = await ccQuery;

  if (ccError) {
    console.error('[conferenceScoreboard] conference_committees load failed:', ccError);
    return { committees: [], rows: [], unlinked: [], sessions: {} };
  }

  const confCommittees = (ccData ?? []) as unknown as {
    id: string; name: string; abbreviation: string | null;
    session_id: string | null; session_code: string | null;
  }[];

  const linked = confCommittees.filter((c) => !!c.session_id);
  const unlinked = confCommittees
    .filter((c) => !c.session_id)
    .map((c) => ({ id: c.id, name: c.name, abbreviation: c.abbreviation }));

  const sessionIds = linked.map((c) => c.session_id as string);
  if (sessionIds.length === 0) return { committees: [], rows: [], unlinked, sessions: {} };

  // The session committee rows themselves (id is the PK here, not committee_id).
  const sessionRows: DbRow[] = [];
  for (let i = 0; i < sessionIds.length; i += 40) {
    const { data, error } = await supabase
      .from('committees')
      .select('id, code, name, topic, chair_names, phase, caucus, suspended_at, ended_at, speaker_time_limit, settings, created_at')
      .in('id', sessionIds.slice(i, i + 40));
    if (error) {
      console.error('[conferenceScoreboard] committees load failed:', error);
      continue;
    }
    sessionRows.push(...((data ?? []) as unknown as DbRow[]));
  }
  const sessionById = new Map(sessionRows.map((r) => [r.id as string, r]));

  const [delegateRows, messageRows, documentRows, feedbackRows] = await Promise.all([
    fetchAllByCommittee(supabase, 'delegates', 'id, committee_id, country, status, is_observer', sessionIds, 'country'),
    // Only the scoring ledger — never chat. `sender='__system__'` +
    // `recipient='__log__'` is exactly what parseLedgerEvents keeps, so this
    // filter changes nothing about the result and keeps the payload small.
    fetchAllByCommittee(
      supabase, 'messages', 'id, committee_id, sender, recipient, content, created_at', sessionIds,
      'created_at', { sender: '__system__', recipient: '__log__' },
    ),
    fetchAllByCommittee(supabase, 'documents', 'id, committee_id, type, doc_code, title, sponsors, status, approval, created_at', sessionIds, 'created_at'),
    fetchAllByCommittee(
      supabase, 'feedback',
      'id, committee_id, country, chair_name, content, level, factor_scores, speech_context, speech_seconds, speech_topic, spoken_at, created_at',
      sessionIds, 'created_at',
    ),
  ]);

  // The roll-call history per session, so attendance scores "present at any point"
  // like the chair's board (attendanceHistory.ts). A refused or failed read is null and
  // that room's attendance follows the current status.
  const histories = await Promise.all(sessionIds.map((id) => readStatusHistory(supabase, id)));
  const everPresentBy = new Map(sessionIds.map((id, i) => [id, everPresentFromHistory(histories[i])] as const));

  const delegatesBy = groupBy(delegateRows);
  const messagesBy = groupBy(messageRows);
  const documentsBy = groupBy(documentRows);
  const feedbackBy = groupBy(feedbackRows);

  const committees: ScoreboardCommitteeSummary[] = [];
  const rows: ScoreboardDelegateRow[] = [];
  const sessions: ConferenceScoreboard['sessions'] = {};

  for (const cc of linked) {
    const sessionId = cc.session_id as string;
    const sessionRow = sessionById.get(sessionId);
    if (!sessionRow) continue; // link points at a deleted/expired session

    const committee = assembleScoringCommittee(
      sessionRow,
      delegatesBy.get(sessionId) ?? [],
      messagesBy.get(sessionId) ?? [],
      documentsBy.get(sessionId) ?? [],
    );

    const feedback: FeedbackEntry[] = (feedbackBy.get(sessionId) ?? []).map((f) => ({
      id: f.id as string,
      country: (f.country as string) ?? '',
      chairName: (f.chair_name as string) ?? '',
      content: (f.content as string) ?? '',
      level: ((f.level as FeedbackLevel) ?? 'speech'),
      factorScores: (f.factor_scores as Record<string, number>) ?? {},
      speechContext: (f.speech_context as string | null) ?? null,
      speechSeconds: (f.speech_seconds as number | null) ?? null,
      speechTopic: (f.speech_topic as string | null) ?? null,
      spokenAt: (f.spoken_at as string | null) ?? null,
      createdAt: f.created_at as string,
    }));

    const cfg = getScoringConfig(committee);
    sessions[sessionId] = { committee, feedback };

    let speeches = 0;
    let seconds = 0;
    const scoringOpts: ScoringOptions = { everPresent: everPresentBy.get(sessionId) ?? null };

    for (const d of committee.delegates) {
      const activity = buildActivityRow(committee, d.country, scoringOpts);
      const quality = computeQualityScore(feedback, d.country, cfg);
      const comments = feedback
        .filter((f) => f.country === d.country)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .map((f) => ({
          id: f.id,
          chairName: f.chairName,
          content: f.content,
          level: f.level,
          factorScores: f.factorScores,
          speechContext: f.speechContext,
          speechSeconds: f.speechSeconds,
          speechTopic: f.speechTopic,
          spokenAt: f.spokenAt,
          createdAt: f.createdAt,
        }));

      speeches += activity.gsl + activity.caucus;
      seconds += activity.seconds;

      rows.push({
        key: `${sessionId}|${d.country}`,
        committeeId: cc.id,
        committeeName: cc.name,
        committeeAbbrev: cc.abbreviation,
        sessionCode: cc.session_code ?? committee.code,
        country: d.country,
        status: d.status,
        isObserver: d.isObserver ?? false,

        // Blend in POINTS, never index-against-points. `computeHeadline` takes the
        // whole config so the blend and the unit scale can never come from
        // different places. `sessionScoreboard.ts` calls it identically; the two
        // must not drift.
        headline: computeHeadline(activity.total, quality, cfg),
        objective: activity.total,
        quality,

        gslSpeeches: activity.gsl,
        caucusSpeeches: activity.caucus,
        speakingSeconds: activity.seconds,
        motions: activity.motions,
        rightsOfReply: activity.rtr,
        workingPapers: activity.wp,
        draftResolutions: activity.dr,
        manual: activity.manual,

        ledger: computeLedger(committee, d.country, scoringOpts),
        comments,
        factors: foldFactors(feedback, d.country, cfg.factors, cfg.factorScaleMax),
      });
    }

    committees.push({
      id: cc.id,
      name: cc.name,
      abbreviation: cc.abbreviation,
      sessionCode: cc.session_code ?? committee.code,
      sessionCommitteeId: sessionId,
      delegates: committee.delegates.length,
      speeches,
      speakingSeconds: seconds,
      comments: feedback.filter((f) => !!f.content).length,
      blended: cfg.scoreBlend > 0,
    });
  }

  return { committees, rows, unlinked, sessions };
}

// ── Presentation helpers (shared by the page and its CSV export) ─────────────

export function formatSpeakingTime(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0s';
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (!m) return `${s}s`;
  return s ? `${m}m ${s}s` : `${m}m`;
}

/** ENGLISH DEFAULTS ONLY — the organiser surfaces (`/manage/**`) are English by
 *  design and read this directly. The session console is translated into four
 *  locales, so it must NOT use this: `ScoreboardTable` takes the same three
 *  strings through its `labels` prop, which the chair's `ScoreboardPanel` fills
 *  from `useT()`. Same escape hatch as every other label in that component. */
export const COMMENT_LEVEL_LABEL: Record<FeedbackLevel, string> = {
  speech: 'Speech note',
  session: 'Session recap',
  conference: 'Conference recap',
  document: 'Document note',
  caucus: 'Caucus note',
};

/** The label a note's speaking context reads as. English defaults, for the same
 *  reason as above; the session console passes translated ones. Kept
 *  byte-identical to `contextLabel` on the organiser live wall
 *  (`manage/[slug]/live/LiveModals.tsx`) so the two never invent rival words. */
export const COMMENT_CONTEXT_LABEL: Record<string, string> = {
  'speakers-list': 'GSL',
  'moderated-caucus': 'CAUCUS',
  'unmoderated-caucus': 'UNMOD',
  'tour-de-table': 'TOUR',
};
