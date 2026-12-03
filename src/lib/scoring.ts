// Single source of truth for committee scoring. Reads the DB-backed scoring config
// (never localStorage) and produces an itemized ledger — one row per point-earning event.
import type { Committee } from './types';
import { DEFAULT_SCORING, DEFAULT_DOCUMENT_NAMES, withBuiltinSources, type ScoringConfig } from './settingsStore';
import { docName } from './docNames';
import { describeMotion, type MotionFields } from './motionLog';
import { getCountryDisplayName } from './countries';

// Parsed __log__ event (superset of the legacy speaking-log entry).
export interface LedgerEvent {
  country: string;
  type?: string;            // missing type === 'speech' (back-compat)
  sourceId?: string;
  seconds?: number;
  context?: string;
  topic?: string;
  value?: number;
  note?: string;
  timestamp?: string;
  /** Per-floor-turn idempotency key (src/lib/floorSpeech.ts). Duplicates are dropped on parse. */
  turnKey?: string;
  // Motion events (src/lib/motionLog.ts): motion-raised / -passed / -failed / -edited.
  motionId?: string;
  motionType?: MotionFields['motionType'];
  totalTime?: number;
  speakingTime?: number;
  tourOrder?: MotionFields['tourOrder'];
  /** motion-failed: 'rejected' | 'failed' | 'fell'. */
  outcome?: string;
  /** motion-edited: the id this motion had before the edit or Undo re-raised it. */
  prevMotionId?: string;
  /** manual-award / manual-deduct: the chair who made the adjustment (display only). */
  by?: string;
  /** yield: who received the time, and how ('next' = added to the next speaker's slot,
   *  'other' = timed for another delegation). Scores nothing. */
  to?: string;
  mode?: string;
  /** poi / poi-removed (Dec 2026, src/lib/floorSpeech.ts `logPoi`): a point of information
   *  scores the `poi` source for its RAISER (3 Dec 2026) unless a `poi-removed` names its
   *  `poiId`. `country` is the RAISER; `speaker` the
   *  delegation that held the floor; `speechKey` the floor turn key of that speech (the
   *  speech's own `turnKey`, deliberately NOT written as `turnKey`, which would make the
   *  dedupe above drop the speech or the poi); `poiId` the client id a `poi-removed` names. */
  speaker?: string;
  speechKey?: string;
  poiId?: string;
}

export interface LedgerRow {
  type: string;
  sourceId: string;
  label: string;
  country: string;
  pts: number;
  detail: string;
  timestamp: string;
  context?: string;   // speech rows: the speaking context (for matching feedback)
  seconds?: number;   // speech rows: seconds spoken (for matching feedback)
  // Speech rows only: how much of `pts` came from the speakingTimePer10s source
  // rather than the flat GSL/caucus speech value. The row itself stays whole — the
  // chair's itemized ledger is one line per speech and must not be split — but the
  // by-source fold below needs to attribute the time bonus to the source that
  // actually pays it. 0 when that source is disabled.
  timePts?: number;
  /** Motion rows: the motion itself, so a surface can describe it in its own language. */
  motion?: MotionFields;
  /** Point of information rows: the delegation that held the floor (stored name), so a surface
   *  can write it in its own language. `detail` carries the English name. */
  speaker?: string;
}

// committee.dbScoring merged over DEFAULT_SCORING — never reads localStorage.
export function getScoringConfig(committee: Pick<Committee, 'dbScoring'>): ScoringConfig {
  const db = committee.dbScoring;
  if (!db) return DEFAULT_SCORING;
  return {
    ...DEFAULT_SCORING,
    ...db,
    // A stored list REPLACES the defaults, so a built-in added later (motionPassed) is
    // appended at read time rather than never existing for that committee. No backfill.
    sources: Array.isArray(db.sources) && db.sources.length ? withBuiltinSources(db.sources) : DEFAULT_SCORING.sources,
    factors: Array.isArray(db.factors) && db.factors.length ? db.factors : DEFAULT_SCORING.factors,
  };
}

function srcOf(cfg: ScoringConfig, id: string) {
  return cfg.sources.find((s) => s.id === id);
}
// Returns the source value if enabled, else null (→ row omitted).
function val(cfg: ScoringConfig, id: string): number | null {
  const s = srcOf(cfg, id);
  return s && s.enabled ? s.value : null;
}
function name(cfg: ScoringConfig, id: string): string {
  return srcOf(cfg, id)?.name ?? id;
}

export function parseLedgerEvents(committee: Committee): LedgerEvent[] {
  return parseLogEvents(committee);
}

// Parsed speech/motion/RTR/manual events, memoised on the messages ARRAY IDENTITY.
//
// Every per-delegate fold (computeLedger, computeObjectiveScore, buildActivityRow) starts
// by parsing the whole log, so a scoreboard over D delegates ran D full passes and D x M
// JSON.parse calls over M messages — and buildActivityRow calls computeObjectiveScore,
// which parses again. A committee's log grows all session, so this is the one thing here
// that gets worse the longer a committee runs.
//
// A WeakMap keyed on `committee.messages` is safe because the array is REPLACED, never
// mutated: catchUpMessages goes through mergeMessagesById, which returns a new array. The
// length is stored alongside as a cheap guard so an in-place push cannot serve a stale
// parse, and the WeakMap lets the entry be collected with the committee object.
const logEventCache = new WeakMap<object, { len: number; events: LedgerEvent[] }>();

function parseLogEvents(committee: Committee): LedgerEvent[] {
  const msgs = committee.messages ?? [];
  const hit = logEventCache.get(msgs);
  if (hit && hit.len === msgs.length) return hit.events;

  const events = msgs
    .filter((m) => m.sender === '__system__' && m.recipient === '__log__' && m.content.startsWith('__log__:'))
    .map((m) => {
      try { return JSON.parse(m.content.slice('__log__:'.length)) as LedgerEvent; }
      catch { return null; }
    })
    .filter(Boolean) as LedgerEvent[];
  // One speech per floor turn, EXACTLY by key (S7): an event carrying a `turnKey`
  // (src/lib/floorSpeech.ts) that was already seen is a second trigger or a second device.
  // Keys are per seating (current_speaker.seated_at), so a second real speech by the same
  // delegation has a different key and needs no time window.
  //
  // The one exception is HISTORY: events logged before seat nonces existed carry a paused
  // `|p:N` key that legitimately recurs, so exact dedupe would erase real speeches already in
  // today's logs. Only those legacy keys are compared by timestamp (within 15 s). Nothing
  // new is written with such a key once a row has a seat nonce.
  const seenTurns = new Set<string>();
  const legacyPaused = new Map<string, number[]>();
  const deduped = events.filter((e) => {
    if (!e.turnKey) return true;
    if (e.turnKey.includes('|p:')) {
      const at = e.timestamp ? new Date(e.timestamp).getTime() : NaN;
      const prior = legacyPaused.get(e.turnKey) ?? [];
      if (prior.some((p) => !Number.isFinite(p) || !Number.isFinite(at) || Math.abs(at - p) < 15_000)) return false;
      legacyPaused.set(e.turnKey, [...prior, at]);
      return true;
    }
    if (seenTurns.has(e.turnKey)) return false;
    seenTurns.add(e.turnKey);
    return true;
  });
  events.length = 0;
  events.push(...deduped);

  logEventCache.set(msgs, { len: msgs.length, events });
  return events;
}

// ── Attendance across the whole session (owner, 23 Oct 2026) ────────────────
// A delegation earns the attendance point when it was in the room (Present or
// Present and voting) at ANY point of the session, not only when it is present at
// the moment the board is drawn: one that leaves before the end still attended.
// The roll-call history is `delegate_status_history(p_committee)`; this module
// stays pure, so a caller that has read it passes the set of delegations that were
// ever present (`everPresentFromHistory`). A caller without the history passes
// nothing and the current status decides, exactly as before.
export interface ScoringOptions {
  /** Delegations present at some point of the session, keyed by `attendanceKey`. */
  everPresent?: ReadonlySet<string> | null;
}

/** The key a delegation is matched by in `ScoringOptions.everPresent`. */
export function attendanceKey(country: string): string {
  return (country ?? '').trim().toLowerCase();
}

/** The delegations that were ever Present or Present and voting in a roll-call history. */
export function everPresentFromHistory(rows: ReadonlyArray<{ country?: string | null; status?: string | null }> | null | undefined): Set<string> | null {
  if (!rows) return null;
  const out = new Set<string>();
  for (const r of rows) {
    if (r.status === 'present' || r.status === 'present-voting') out.add(attendanceKey(r.country ?? ''));
  }
  return out;
}

// ── Who raised a motion, after Edit (owner, 23 Oct 2026) ───────────────────
// Editing a motion re-raises it under a new id and writes `motion-edited` with
// `prevMotionId` (motionLog.ts) instead of a second `motion-raised`. The edit may
// correct the PROPOSER, so the `motionRaised` point belongs to whoever the latest
// edit in the chain names, never to the delegation first typed in. Memoised on the
// parsed events array, which is itself memoised on the messages array.
interface RaiseCredit { country: string; motion: MotionFields }
const raiseCreditCache = new WeakMap<LedgerEvent[], Map<LedgerEvent, RaiseCredit | null>>();

function raiseCredits(events: LedgerEvent[]): Map<LedgerEvent, RaiseCredit | null> {
  const hit = raiseCreditCache.get(events);
  if (hit) return hit;
  // prev id -> the edit that replaced it (the latest one, should two ever name it).
  const nextEdit = new Map<string, LedgerEvent>();
  const editedTo = new Set<string>();
  for (const e of events) {
    if (e.type === 'motion-edited' && e.prevMotionId && e.motionId && e.prevMotionId !== e.motionId) {
      nextEdit.set(e.prevMotionId, e);
      editedTo.add(e.motionId);
    }
  }
  const raisedIds = new Set(events.filter((e) => e.type === 'motion-raised' && e.motionId).map((e) => e.motionId as string));
  // Walking BACK from an id: true when an earlier id in its chain already has a raise.
  const prevOf = new Map<string, string>();
  for (const [prev, e] of nextEdit) prevOf.set(e.motionId as string, prev);
  const hasEarlierRaise = (id: string): boolean => {
    const seen = new Set<string>([id]);
    let cur = prevOf.get(id);
    while (cur && !seen.has(cur)) {
      if (raisedIds.has(cur)) return true;
      seen.add(cur);
      cur = prevOf.get(cur);
    }
    return false;
  };
  const out = new Map<LedgerEvent, RaiseCredit | null>();
  for (const e of events) {
    if (e.type !== 'motion-raised') continue;
    const base: MotionFields = { motionId: e.motionId, motionType: e.motionType, topic: e.topic, totalTime: e.totalTime, speakingTime: e.speakingTime, tourOrder: e.tourOrder };
    if (!e.motionId) { out.set(e, { country: e.country, motion: base }); continue; }
    // A raise of an id that an edit produced, whose chain already scored: never twice.
    if (editedTo.has(e.motionId) && hasEarlierRaise(e.motionId)) { out.set(e, null); continue; }
    let country = e.country;
    let motion = base;
    const seen = new Set<string>([e.motionId]);
    let edit = nextEdit.get(e.motionId);
    while (edit && edit.motionId && !seen.has(edit.motionId)) {
      seen.add(edit.motionId);
      country = edit.country;
      motion = { motionId: edit.motionId, motionType: edit.motionType, topic: edit.topic, totalTime: edit.totalTime, speakingTime: edit.speakingTime, tourOrder: edit.tourOrder };
      edit = nextEdit.get(edit.motionId);
    }
    out.set(e, { country, motion });
  }
  raiseCreditCache.set(events, out);
  return out;
}

// ── Points of information (3 Dec 2026) ─────────────────────────────────────
// A `poi` row scores the `poi` source for its raiser. It is struck out by an append-only
// `poi-removed` naming the same `poiId` (src/lib/floorSpeech.ts `logPoiRemoved`), and a
// `poiId` counts once. Memoised on the parsed events array like the raise credits.
const poiRemovedCache = new WeakMap<LedgerEvent[], Set<string>>();
function removedPoiIds(events: LedgerEvent[]): Set<string> {
  const hit = poiRemovedCache.get(events);
  if (hit) return hit;
  const out = new Set<string>();
  for (const e of events) if (e.type === 'poi-removed' && e.poiId) out.add(e.poiId);
  poiRemovedCache.set(events, out);
  return out;
}

/** The `motion-raised` events that score for `country`, each with the motion as last edited. */
export function raisedMotionsFor(committee: Committee, country: string): { event: LedgerEvent; motion: MotionFields }[] {
  const events = parseLogEvents(committee);
  const credits = raiseCredits(events);
  const out: { event: LedgerEvent; motion: MotionFields }[] = [];
  for (const e of events) {
    if (e.type !== 'motion-raised') continue;
    const c = credits.get(e);
    if (c && c.country === country) out.push({ event: e, motion: c.motion });
  }
  return out;
}

// Itemized list: every speech / motion / RTR / document / manual adjustment as its own row.
// Each row's pts comes from the matching sources[].value and is omitted if that source is disabled.
export function computeLedger(committee: Committee, country: string, opts?: ScoringOptions): LedgerRow[] {
  const cfg = getScoringConfig(committee);
  const rows: LedgerRow[] = [];

  // Attendance: present now, or present at any point of the roll-call history.
  const delegate = committee.delegates.find((d) => d.country === country);
  const attVal = val(cfg, 'attendance');
  const presentNow = !!delegate && delegate.status !== 'absent';
  const presentEver = !!opts?.everPresent?.has(attendanceKey(country));
  if (delegate && (presentNow || presentEver) && attVal != null) {
    rows.push({ type: 'attendance', sourceId: 'attendance', label: name(cfg, 'attendance'), country, pts: attVal, detail: presentNow ? delegate.status : 'present', timestamp: '' });
  }

  const per10 = val(cfg, 'speakingTimePer10s');
  const allEvents = parseLogEvents(committee);
  const credits = raiseCredits(allEvents);
  const removedPois = removedPoiIds(allEvents);
  const seenPois = new Set<string>();
  // A motion-raised scores for whoever its latest edit names (see raiseCredits).
  const events = allEvents.filter((e) => {
    if (e.type === 'motion-raised') return credits.get(e)?.country === country;
    return e.country === country;
  });
  for (const e of events) {
    const type = e.type ?? 'speech';
    if (type === 'speech') {
      const isGsl = e.context === 'speakers-list';
      const sid = isGsl ? 'gslSpeech' : 'caucusSpeech';
      const base = val(cfg, sid);
      if (base == null) continue;
      const secs = e.seconds ?? 0;
      const timePts = per10 != null ? Math.floor(secs / 10) * per10 : 0;
      const detail = [e.topic, secs ? `${secs}s` : ''].filter(Boolean).join(' · ');
      rows.push({ type: 'speech', sourceId: sid, label: name(cfg, sid), country, pts: base + timePts, detail, timestamp: e.timestamp ?? '', context: e.context ?? 'speakers-list', seconds: secs, timePts });
    } else if (type === 'motion-raised' || type === 'motion-passed') {
      // motion-raised before 18 Sep 2026 was written on ACCEPT; it still scores motionRaised.
      const sid = type === 'motion-raised' ? 'motionRaised' : 'motionPassed';
      const v = val(cfg, sid); if (v == null) continue;
      const motion: MotionFields = (type === 'motion-raised' ? credits.get(e)?.motion : undefined)
        ?? { motionId: e.motionId, motionType: e.motionType, topic: e.topic, totalTime: e.totalTime, speakingTime: e.speakingTime, tourOrder: e.tourOrder };
      // The detail is in the committee's own motion names in English (the organiser board
      // is English by design); session surfaces re-describe `motion` in their language.
      rows.push({ type, sourceId: sid, label: name(cfg, sid), country, pts: v, detail: describeMotion(committee, motion, 'en') ?? '', timestamp: e.timestamp ?? '', motion });
    } else if (type === 'right-of-reply') {
      const v = val(cfg, 'rightOfReply'); if (v == null) continue;
      rows.push({ type, sourceId: 'rightOfReply', label: name(cfg, 'rightOfReply'), country, pts: v, detail: '', timestamp: e.timestamp ?? '' });
    } else if (type === 'poi') {
      const v = val(cfg, 'poi'); if (v == null) continue;
      // Only a row with an id can be struck out, and an id counts once.
      if (!e.poiId || removedPois.has(e.poiId) || seenPois.has(e.poiId)) continue;
      seenPois.add(e.poiId);
      rows.push({
        type, sourceId: 'poi', label: name(cfg, 'poi'), country, pts: v,
        detail: e.speaker ? getCountryDisplayName(e.speaker, 'en') : '', timestamp: e.timestamp ?? '',
        speaker: e.speaker || undefined,
      });
    } else if (type === 'manual-award') {
      rows.push({ type, sourceId: 'manual', label: e.note || 'Bonus', country, pts: Math.abs(e.value ?? 0), detail: e.note ?? '', timestamp: e.timestamp ?? '' });
    } else if (type === 'manual-deduct') {
      rows.push({ type, sourceId: 'manual', label: e.note || 'Deduction', country, pts: -Math.abs(e.value ?? 0), detail: e.note ?? '', timestamp: e.timestamp ?? '' });
    } else if (type === 'custom' && e.sourceId) {
      const v = val(cfg, e.sourceId); if (v == null) continue;
      rows.push({ type, sourceId: e.sourceId, label: name(cfg, e.sourceId), country, pts: v, detail: e.note ?? '', timestamp: e.timestamp ?? '' });
    }
  }

  // Documents — sponsorship + DR passed.
  // Ledger labels follow the committee's own names for the document types when the
  // chair has renamed them (Settings → Motions → Documents); the built-in scoring
  // source name stays the fallback.
  const wpLabel = docName(committee, 'working-paper', 'singular', name(cfg, 'wpSponsor'));
  const drLabel = docName(committee, 'draft-resolution', 'singular', name(cfg, 'drSponsor'));
  const drRenamed = docName(committee, 'draft-resolution', 'singular', DEFAULT_DOCUMENT_NAMES.draftResolution);
  const drPassedLabel = drRenamed === DEFAULT_DOCUMENT_NAMES.draftResolution
    ? name(cfg, 'drPassed')
    : `${drRenamed} passed`;
  // A paper the chair REJECTED earns nothing (owner, 23 Oct 2026).
  const myDocs = (committee.documents ?? []).filter((d) => d.sponsors.includes(country) && d.approval !== 'rejected');
  for (const d of myDocs) {
    if (d.type === 'working-paper') {
      const v = val(cfg, 'wpSponsor');
      if (v != null) rows.push({ type: 'wp', sourceId: 'wpSponsor', label: wpLabel, country, pts: v, detail: d.docCode || d.title, timestamp: d.submittedAt });
    } else if (d.type === 'draft-resolution') {
      const v = val(cfg, 'drSponsor');
      if (v != null) rows.push({ type: 'dr', sourceId: 'drSponsor', label: drLabel, country, pts: v, detail: d.docCode || d.title, timestamp: d.submittedAt });
      if (d.status === 'passed') {
        const pv = val(cfg, 'drPassed');
        if (pv != null) rows.push({ type: 'drPassed', sourceId: 'drPassed', label: drPassedLabel, country, pts: pv, detail: d.docCode || d.title, timestamp: d.submittedAt });
      }
    }
  }

  rows.sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
  return rows;
}

export function computeObjectiveScore(committee: Committee, country: string, opts?: ScoringOptions): { total: number; rows: LedgerRow[] } {
  const rows = computeLedger(committee, country, opts);
  const total = rows.reduce((s, r) => s + r.pts, 0);
  return { total, rows };
}

// One delegation's points broken down BY SCORE SOURCE — the same ledger, folded.
// Disabled sources never produce rows, so they never appear here either; that is
// what lets a caller (see ./delegateTips) reason about "which categories is this
// delegation short on" without ever re-implementing the scoring maths.
// The time bonus is banked against `speakingTimePer10s`, not against the speech
// source, so "you are short on speaking time" is answerable separately from
// "you are short on speeches". Row totals are untouched — summing this record
// still equals computeObjectiveScore().total.
export function computeSourceTotals(committee: Committee, country: string, opts?: ScoringOptions): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of computeLedger(committee, country, opts)) {
    const timePts = r.timePts ?? 0;
    out[r.sourceId] = (out[r.sourceId] ?? 0) + (r.pts - timePts);
    if (timePts) out.speakingTimePer10s = (out.speakingTimePer10s ?? 0) + timePts;
  }
  return out;
}

// ── Quality (subjective) scoring from chair recaps ──
export interface QualityFeedback { country?: string; level: string; factorScores: Record<string, number>; createdAt: string; }

// THE BOTTOM OF THE RATING SCALE IS 1, NOT 0.
//
// Every reader of `factor_scores` treats 0 as "this factor was never rated" — the
// three filters below (`v > 0`), `foldFactors` in conferenceScoreboard.ts, and the
// delegate's own recap. The rating slider used to offer 0 as the bottom of the
// scale anyway, so a chair could mark a delegation lowest on every factor, watch
// the slider move, and have the whole rating silently discarded on both write and
// read. The slider now starts here. If 0 is ever made meaningful, all four read
// sites have to change together — that is why this constant exists rather than a
// bare `1` in the panel.
export const RATING_MIN = 1;

// Quality 0–100 from chair factor scores. Prefers the latest conference recap, then the
// latest session recap; with neither (e.g. recap removed), falls back to averaging the
// per-speech criteria the chair entered in the comment bar. Null when there's no data.
export function computeQualityScore(feedback: QualityFeedback[], country: string, cfg: ScoringConfig): number | null {
  const mine = feedback.filter((f) => !f.country || f.country === country);
  const enabled = cfg.factors.filter((f) => f.enabled);
  const latestOf = (lvl: string) =>
    mine.filter((f) => f.level === lvl).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  const latest = latestOf('conference') ?? latestOf('session');

  let factorMeans: number[];
  if (latest) {
    // Recap path — the single latest recap's enabled factor scores.
    factorMeans = enabled
      .map((f) => latest.factorScores[f.id])
      .filter((v): v is number => typeof v === 'number' && v > 0);
  } else {
    // Speech fallback — mean of each factor across all per-speech entries.
    const speeches = mine.filter((f) => f.level === 'speech');
    if (!speeches.length) return null;
    factorMeans = [];
    for (const f of enabled) {
      const vals = speeches
        .map((s) => s.factorScores[f.id])
        .filter((v): v is number => typeof v === 'number' && v > 0);
      if (vals.length) factorMeans.push(vals.reduce((s, v) => s + v, 0) / vals.length);
    }
  }
  if (!factorMeans.length) return null;
  const mean = factorMeans.reduce((s, v) => s + v, 0) / factorMeans.length;
  return Math.round((mean / Math.max(1, cfg.factorScaleMax)) * 100);
}

// ── The blend, and why the two halves are NOT the same unit ─────────────────
//
// `objectiveTotal` is a RAW POINT TOTAL out of the ledger. A real committee runs
// somewhere between 100 and 400 by the end of a day. `computeQualityScore` above
// returns a 0–100 INDEX: a normalised mean of the chair's factor ratings, which
// says how well a delegation spoke and nothing at all about how much it did.
//
// The old blend interpolated straight between them:
//     objectiveTotal * (1 - b) + quality * b
// which adds metres to percent. A small committee (objective 40, quality 90,
// blend 50) came out at 65 — a SCORE higher than its own ledger sums to. That is
// exactly the "the final value seems inflated" report. A large committee got the
// mirror image: objective 300, quality 90, blend 50 came out at 195, so the board
// looked like ratings were punishing the hardest workers.
//
// The fix is to put quality into the committee's OWN point unit before blending.
// The conversion factor has to satisfy four things at once:
//
//   • it must not depend on the row being scored, or a blend of 100 would not be
//     a pure quality ordering (the objective would still be hiding inside it);
//   • it must not depend on the other delegations. Normalising the objective
//     against the committee's own maximum looks tempting and is wrong: it changes
//     the RELATIVE weight of the two halves every time anyone speaks, so one
//     delegate taking the floor reshuffles rows that did nothing;
//   • it must move with the chair's own point values, so a committee that scores
//     everything ten times higher keeps the same balance between the halves;
//   • it must be strictly positive, so the blend stays monotonic in both inputs.
//
// The sum of the ENABLED source values is the one figure in the config that meets
// all four. It is the committee's own statement of what a full sweep of
// everything a delegation can do is worth, so quality 100 buys one full sweep and
// quality 0 buys nothing. It is a pure function of the scoring config and moves
// only when a chair edits Settings → Points.
export function qualityPointScale(cfg: ScoringConfig): number {
  const sum = cfg.sources.reduce((s, x) => s + (x.enabled ? x.value : 0), 0);
  // Every source disabled or zeroed: there is no point unit to convert into, so
  // fall back to the index itself rather than collapsing every score to nothing.
  return sum > 0 ? sum : 100;
}

/**
 * Objective points blended with chair quality, in POINTS.
 *
 * Guarantees, all of which the units above are what make true:
 *   • blend 0 returns the objective total EXACTLY (not a rounded approximation);
 *   • no ratings (`quality == null`) returns the objective total;
 *   • blend 100 orders purely by quality;
 *   • monotonic: more points never lowers the score, and a better mean rating
 *     never lowers it either;
 *   • stable: nothing here reads another delegation, so adding a delegation or
 *     logging a speech cannot move a row that did not change.
 *
 * Takes the whole `ScoringConfig` rather than a bare blend number on purpose:
 * the scale and the blend must come from the same config, and the session and
 * conference scoreboards must never be able to pass one without the other.
 */
export function computeHeadline(objectiveTotal: number, quality: number | null, cfg: ScoringConfig): number {
  const b = Math.max(0, Math.min(100, cfg.scoreBlend ?? 0)) / 100;
  if (quality == null || b === 0) return objectiveTotal;
  const qualityPoints = (quality / 100) * qualityPointScale(cfg);
  return Math.round(objectiveTotal * (1 - b) + qualityPoints * b);
}
