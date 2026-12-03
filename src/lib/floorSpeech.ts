/**
 * THE speech logger. Every path that ends a floor turn logs through this module, so there
 * is one seconds source and one idempotency rule:
 *
 *   Next (GSL), Next (caucus), Finish/Yield, a caucus accepted over a speaker, a caucus
 *   ended by hand or by expiry, Suspend / End Debate (motion or organiser broadcast), and
 *   the Consultation of the Whole floor holder (flag tap, caucus end).
 *
 * Only Next used to log a GSL speech, so speeches were silently missing from stats and
 * scoring (audit G-1): the last speaker on a GSL that ran dry, a speaker interrupted by an
 * accepted caucus motion, and a speaker on the floor when Suspend or End Debate passed.
 *
 * SECONDS (audit T-3). `logFloorSpeech` reads them from the PERSISTED anchor:
 * `readSpokenSeconds` = current_speaker.time_granted minus the live remaining, which
 * survives a reload and a gavel handover. The read joins the current_speaker write chain
 * SYNCHRONOUSLY when `logFloorSpeech` is called, so call it AFTER issuing a pause (it then
 * sees where the clock stopped) and BEFORE issuing the Next or the floor clear (it then
 * still sees this speaker). Only when the row predates time_granted or names someone else
 * does it fall back to local accounting, `startBase + extraSecs - liveRemaining`:
 *   - startBase     = the slot the turn started with (GSL: the speaker time limit;
 *                     moderated caucus: the caucus slot),
 *   - extraSecs     = +time granted to this turn on this device,
 *   - liveRemaining = speakerRemainingNow(base, startedAt), on the database clock.
 *
 * IDEMPOTENT per turn, EXACTLY by key (S7). The turn key is the speaker plus the seat
 * nonce `current_speaker.seated_at`, which `nextSpeaker` stamps every time it seats a
 * delegation and every clear nulls. It is stable through pauses, restarts and +time, and
 * different for every seating, so two triggers on the same turn (a double click, an accept
 * that races a suspend, a second chair device) share a key and a second real speech by the
 * same delegation never does. There is no time window any more: the old paused `p:N` key
 * recurred legitimately, which is what the 15 s window papered over. The key rides in the
 * payload as `turnKey`; this device, the committee's own log and `parseLogEvents` all drop a
 * repeated key, so even two devices that both wrote cannot double-score.
 *
 * A row seated before the column existed has no nonce; it falls back to the old anchor key
 * (`s:` started_at, or `p:` the paused remaining), still deduped exactly.
 *
 * Room Order "Speaker N" placeholders are never logged per turn (they are not delegations,
 * and their queue and speaker clock cannot be persisted: the id columns are uuids), and a
 * zero-second turn is never logged. Instead the whole Room Order Tour de Table is credited
 * ONCE when it ends, by `creditRoomOrderTour`: one `tour-de-table` speech for every
 * delegation on the roster snapshot taken when the motion passed (`caucus.roomOrderCountries`),
 * keyed per tour instance (`caucus.tourStartedAt`) + country.
 */
import type { Committee } from '@/lib/types';
import { speakerRemainingNow, readSpokenSeconds, insertLogRows, caucusRemainingNow } from '@/lib/committeeService';
import { roomOrderSize, roomOrderTurnsCalled } from '@/lib/roomOrderQueue';
import { sessionClient } from '@/lib/sessionClient';
import { serverNow } from '@/lib/serverClock';
import { OFFLINE_RESILIENCE } from '@/lib/offlineResilience';
import { speakerWriteTrouble } from '@/lib/writeStatus';

/** The chair page's live speaker clock. When omitted the helper reads the committee row's
 *  own anchor (`speakerTimeRemaining` + `speakerStartedAt`) and assumes no extra time. */
export interface FloorClock {
  base: number;
  startedAt: string | null;
  extraSecs?: number;
}

export type SpeechContext = 'speakers-list' | 'moderated-caucus' | 'unmoderated-caucus' | 'tour-de-table';

/** Stable identity of one floor turn: the speaker plus the seat nonce (S7). The nonce is
 *  normalised to epoch ms, because the Moderator holds the ISO string it wrote ("...Z") and
 *  every other device reads Postgres's rendering of the same instant ("...+00:00"). */
export function floorTurnKey(
  committeeId: string,
  country: string,
  anchor: { base: number; startedAt: string | null; seatedAt?: string | null },
): string {
  const seatedMs = anchor.seatedAt ? new Date(anchor.seatedAt).getTime() : NaN;
  if (Number.isFinite(seatedMs)) return `${committeeId}|${country}|seat:${seatedMs}`;
  // Legacy row (seated before current_speaker.seated_at existed).
  const at = anchor.startedAt ? `s:${anchor.startedAt}` : `p:${Math.max(0, Math.round(anchor.base))}`;
  return `${committeeId}|${country}|${at}`;
}

/** Turn key for a Consultation of the Whole floor holder, whose turn is timed on this
 *  device from the moment the chair tapped their flag (epoch ms, database clock). */
export function cowTurnKey(committeeId: string, country: string, floorSinceMs: number): string {
  return `${committeeId}|${country}|cow:${Math.round(floorSinceMs)}`;
}

// Turn keys this device has logged (or is logging).
const loggedTurnKeys = new Set<string>();

function isRoomOrderSpeaker(committee: Committee): boolean {
  if (committee.currentSpeaker?.delegateId?.startsWith('room-order-')) return true;
  return committee.phase === 'moderated-caucus' && (committee.caucus?.purpose?.includes('Room Order') ?? false);
}

/** Seconds spoken so far in the current floor turn, or 0, from local accounting. Pure. */
export function floorSpeechSeconds(committee: Committee, clock?: FloorClock, now: number = serverNow()): number {
  if (!committee.currentSpeaker) return 0;
  const base = clock ? clock.base : committee.speakerTimeRemaining;
  const startedAt = clock ? clock.startedAt : committee.speakerStartedAt;
  const live = speakerRemainingNow(base, startedAt, now);
  const extra = Math.max(0, clock?.extraSecs ?? 0);
  const inCaucus = committee.phase === 'moderated-caucus' && !!committee.caucus;
  const startBase = inCaucus
    ? (committee.caucus!.speakerTimeRemaining > 0 ? committee.caucus!.speakerTimeRemaining : committee.caucus!.speakingTime)
    : committee.speakerTimeLimit;
  const spent = Math.round((Number.isFinite(startBase) ? startBase : 0) + extra - live);
  return Math.max(0, spent);
}

/** Has this turn already been logged, here or (as far as this device knows) by another
 *  device? Exact by key. Synchronous, so a caller can claim the key before any await. */
function alreadyLogged(committee: Committee, turnKey: string): boolean {
  if (loggedTurnKeys.has(turnKey)) return true;
  const needle = `"turnKey":${JSON.stringify(turnKey)}`;
  return (committee.messages ?? []).some((m) =>
    m.sender === '__system__' && m.recipient === '__log__' && m.content.includes(needle));
}

async function insertSpeech(
  committee: Committee,
  e: { country: string; seconds: number; context: SpeechContext; topic: string; turnKey: string; at: number },
): Promise<boolean> {
  const payload = JSON.stringify({
    country: e.country,
    type: 'speech',
    seconds: e.seconds,
    context: e.context,
    topic: e.topic,
    turnKey: e.turnKey,
    timestamp: new Date(e.at).toISOString(),
  });
  const row = { committee_id: committee.id, sender: '__system__', content: `__log__:${payload}`, is_private: true, recipient: '__log__' };
  if (OFFLINE_RESILIENCE) {
    // A client-id insert, retried and parked while offline (insertLogRows). The turn key stays
    // claimed while it waits, so a second trigger cannot log the turn twice meanwhile.
    const ok = await insertLogRows(committee.id, [row], committee.code, committee.dbChairJoinSuffix ?? undefined, 'logging speech');
    if (!ok) loggedTurnKeys.delete(e.turnKey);   // let a retry through
    return ok;
  }
  const { error } = await sessionClient(committee.code, committee.dbChairJoinSuffix ?? undefined)
    .from('messages')
    .insert(row);
  if (error) {
    console.error('Error logging speech:', error);
    loggedTurnKeys.delete(e.turnKey);   // let a retry through
    return false;
  }
  return true;
}

/**
 * Log a speech whose seconds the caller already knows (the Consultation of the Whole floor
 * holder), with the same per-turn idempotency as `logFloorSpeech`. Fire-and-forget safe.
 */
export async function logTimedSpeech(
  committee: Committee,
  e: { country: string; seconds: number; context: SpeechContext; topic: string; turnKey: string },
): Promise<boolean> {
  const seconds = Math.max(0, Math.round(e.seconds));
  if (!e.country || seconds <= 0) return false;
  // The only timed speech in an unmoderated caucus is a Consultation of the Whole floor holder
  // (item 11): a plain unmoderated caucus has no floor and must never credit anyone.
  if (e.context === 'unmoderated-caucus'
    && (committee.caucus?.isConsultation !== true || !e.turnKey.includes('|cow:'))) return false;
  const now = serverNow();
  if (alreadyLogged(committee, e.turnKey)) return true;
  loggedTurnKeys.add(e.turnKey);
  return insertSpeech(committee, { ...e, seconds, at: now });
}

/**
 * When the Consultation of the Whole floor holder took the floor (epoch ms, database clock).
 * `caucus.floorSince` (written with every flag tap) when present; otherwise `localStart` (the
 * tapping device's own memory, chair page only); otherwise the newest speech of THIS
 * consultation (a tap logs the previous holder at the instant the floor changed hands),
 * bounded below by the newest consultation that passed; otherwise `fallback`. Pure.
 */
export function cowFloorStartOf(committee: Committee, localStart: number | null, fallback: number): number {
  const caucus = committee.caucus;
  const persisted = caucus?.floorSince ? new Date(caucus.floorSince).getTime() : NaN;
  if (Number.isFinite(persisted)) return persisted;
  if (localStart !== null) return localStart;
  // Item 11: only speeches of THIS consultation. The topic alone matched an earlier
  // consultation with the same (often empty) purpose, so the first holder after a reload
  // could be timed from a speech logged an hour before.
  let since = -Infinity;
  let last = NaN;
  for (const m of committee.messages ?? []) {
    if (m.sender !== '__system__' || m.recipient !== '__log__') continue;
    if (!m.content.includes('|cow:') && !m.content.includes('"motion-passed"')) continue;
    try {
      const e = JSON.parse(m.content.slice('__log__:'.length)) as { type?: string; context?: string; topic?: string; timestamp?: string; motionType?: string };
      const at = e.timestamp ? new Date(e.timestamp).getTime() : NaN;
      if (e.type === 'motion-passed') {
        if (e.motionType === 'consultation' && Number.isFinite(at) && at > since) since = at;
        continue;
      }
      if (e.type !== 'speech' || e.context !== 'unmoderated-caucus' || e.topic !== (caucus?.purpose ?? committee.topic)) continue;
      if (Number.isFinite(at) && !(at <= last)) last = at;
    } catch { /* not a log row */ }
  }
  return Number.isFinite(last) && last >= since ? last : fallback;
}

/**
 * Item 11: the seconds a Consultation floor holder is credited with: the CAUCUS CLOCK time
 * that ran since the tap (`floorRemaining`, the live total stamped with the tap, minus the
 * live total now), never more than the wall time since `since`. A tap from a bundle that did
 * not stamp it falls back to the caucus time elapsed overall. Pure.
 */
export function cowHolderSecondsOf(committee: Committee, since: number, now: number): number {
  const caucus = committee.caucus;
  if (!caucus) return 0;
  const wall = Math.max(0, Math.round((now - since) / 1000));
  const live = caucusRemainingNow(caucus, now);
  const stamped = caucus.floorRemaining;
  const ran = typeof stamped === 'number' && Number.isFinite(stamped)
    ? stamped - live
    : (caucus.totalTime ?? 0) - live;
  return Math.max(0, Math.min(wall, Math.round(ran)));
}

/**
 * The Consultation of the Whole floor holder's turn ended without a flag tap or End Caucus:
 * Suspend Yes, End Yes, an organiser pause or end, or another caucus passed over the
 * consultation (23 Oct 2026). Log their speech exactly as `handleCowTap` does (same seconds
 * rule, same `cowTurnKey`), so the turn is written once whichever trigger runs first. Call
 * BEFORE the caucus is replaced or frozen for the break (`freezeCaucusForBreak` nulls
 * `floorSince` and the holder). No-op outside a Consultation or with nobody on its floor.
 * Moderator's device only. Fire-and-forget safe.
 */
export async function logCowHolder(
  committee: Committee | null | undefined,
  /** `localStart`: the tapping device's own start (chair page). `at`: database-clock ms of the
   *  chair's press when the caller awaited something since (Suspend / End Yes). */
  opts: { localStart?: number | null; at?: number } = {},
): Promise<boolean> {
  const caucus = committee?.caucus;
  if (!committee || committee.phase !== 'unmoderated-caucus' || !caucus || caucus.isConsultation !== true) return false;
  const holder = caucus.currentSpeaker;
  if (!holder) return false;
  const now = opts.at ?? serverNow();
  const since = cowFloorStartOf(committee, opts.localStart ?? null, NaN);
  // No start known anywhere: the turn key cannot match the tap's, and wall time would be a
  // guess, so nothing is credited rather than something wrong.
  if (!Number.isFinite(since)) return false;
  const seconds = cowHolderSecondsOf(committee, since, now);
  return logTimedSpeech(committee, {
    country: holder, seconds, context: 'unmoderated-caucus',
    topic: caucus.purpose ?? committee.topic, turnKey: cowTurnKey(committee.id, holder, since),
  });
}

/**
 * Write one `speech` log row for the current floor speaker. Fire-and-forget safe: resolves
 * to true when a row was written (or already existed), false when there was nothing to
 * log or the insert failed.
 */
export async function logFloorSpeech(committee: Committee, clock?: FloorClock, pressedAt?: number): Promise<boolean> {
  const speaker = committee.currentSpeaker;
  if (!speaker?.country) return false;
  if (isRoomOrderSpeaker(committee)) return false;
  // An unmoderated caucus / Consultation of the Whole has NO current_speaker floor (item 11).
  // The GSL speaker it interrupted was logged at accept, from the committee as it was BEFORE
  // the accept (phase speakers-list). A current speaker seen while the room is in an
  // unmoderated caucus is a stale row (a clear that had not landed yet, read back by a
  // catch-up), and logging it would credit wall time nobody spoke. The Consultation floor
  // holder is logged by `logTimedSpeech` (cowTurnKey), never here.
  if (committee.phase === 'unmoderated-caucus') return false;
  // Offline resilience: was (or becomes, while the read waits) a current_speaker write of this
  // room stalled? Then the persisted anchor may not hold what the Moderator pressed: a Start
  // parked offline lands a minute later and a read-back behind it would log the whole slot.
  // The press-time seconds (local accounting from the clock the caller passed, taken NOW)
  // are used instead. Nothing stalled (every healthy online path): the read-back, unchanged.
  const troubleAtCall = OFFLINE_RESILIENCE ? speakerWriteTrouble(committee.id) : null;
  // Joins the current_speaker chain NOW: after any pause the caller already issued, before
  // any Next or clear it issues next.
  const persisted = readSpokenSeconds(committee.id).catch(() => null);
  // `pressedAt` (database-clock ms): when the caller awaited something between the chair's
  // press and this call (Suspend / End Yes awaits the motion delete, up to the write timeout
  // offline), the local seconds are counted up to the press, not up to now.
  const fallbackSeconds = floorSpeechSeconds(committee, clock, pressedAt ?? serverNow());

  const anchor = clock
    ? { base: clock.base, startedAt: clock.startedAt, seatedAt: committee.speakerSeatedAt ?? null }
    : { base: committee.speakerTimeRemaining, startedAt: committee.speakerStartedAt, seatedAt: committee.speakerSeatedAt ?? null };
  const turnKey = floorTurnKey(committee.id, speaker.country, anchor);
  const now = serverNow();
  if (alreadyLogged(committee, turnKey)) return true;
  loggedTurnKeys.add(turnKey);   // claimed before the await: a second trigger stops here

  const anchorRead = await persisted;
  const troubled = !!troubleAtCall
    && (troubleAtCall.stalledNow || speakerWriteTrouble(committee.id).mark !== troubleAtCall.mark);
  const seconds = !troubled && anchorRead && anchorRead.country === speaker.country ? anchorRead.seconds : fallbackSeconds;
  if (seconds <= 0) { loggedTurnKeys.delete(turnKey); return false; }

  const inCaucus = committee.phase === 'moderated-caucus' && !!committee.caucus;
  return insertSpeech(committee, {
    country: speaker.country,
    seconds,
    context: inCaucus ? 'moderated-caucus' : 'speakers-list',
    topic: inCaucus ? (committee.caucus?.purpose || committee.topic) : committee.topic,
    turnKey,
    at: now,
  });
}

/** Turn key for the one credited speech per delegation in a Room Order Tour de Table:
 *  the tour instance (database-clock instant the motion passed, epoch ms) plus the country. */
export function roomOrderTourTurnKey(committeeId: string, country: string, tourStartedAtMs: number): string {
  return `${committeeId}|${country}|tour:${Math.round(tourStartedAtMs)}`;
}

/**
 * A Room Order Tour de Table has ENDED (End button, expiry, Next past the total or past the
 * last placeholder, another caucus accepted over it, End Debate): credit every delegation
 * that was in the room when the tour started with exactly ONE speech, context
 * `tour-de-table`.
 *
 * - Who: `caucus.roomOrderCountries`, the snapshot MotionsModal takes at accept with the
 *   tour's own eligibility rule (every delegate not absent, observers included). A tour
 *   accepted before the snapshot existed has none and credits nobody.
 * - Seconds: the tour's per-speaker time (`caucus.speakingTime`). Placeholders cannot be
 *   mapped to seats, so no per-delegation elapsed time exists; the owner asked for one
 *   speech each, not seconds precision.
 * - Only a tour that ran to its END (23 Oct 2026): every numbered turn was called (the turns
 *   called, spoken or on the floor, reached the roster size `caucus.roomOrderSize`). A tour
 *   ended early, interrupted by another caucus or by End Debate part way, credits nobody: the
 *   placeholders cannot say who spoke, and crediting the whole room with a full speech for a
 *   tour that stopped after two turns over-credited everyone.
 * - Idempotent: `roomOrderTourTurnKey` per country, checked against this device's claims and
 *   the loaded log before the insert, and deduped exactly in `parseLogEvents`, so a second
 *   trigger, a reload or a second device can never double-credit.
 *
 * Call from the Moderator's device only. One insert for the whole batch. Fire-and-forget safe.
 */
export async function creditRoomOrderTour(committee: Committee | null | undefined): Promise<boolean> {
  const caucus = committee?.caucus;
  if (!committee || !caucus || !(caucus.purpose?.includes('Room Order') ?? false)) return false;
  const countries = Array.from(new Set((caucus.roomOrderCountries ?? []).filter((c) => typeof c === 'string' && c)));
  const startedMs = caucus.tourStartedAt ? new Date(caucus.tourStartedAt).getTime() : NaN;
  if (countries.length === 0 || !Number.isFinite(startedMs)) return false;
  const size = roomOrderSize(caucus);
  const finished = size !== null && size > 0 && roomOrderTurnsCalled(caucus) >= size;
  if (!finished) return false;
  const seconds = Math.max(1, Math.round(caucus.speakingTime || 0));
  const at = new Date(serverNow()).toISOString();
  const topic = caucus.purpose || committee.topic;
  const todo = countries
    .map((country) => ({ country, turnKey: roomOrderTourTurnKey(committee.id, country, startedMs) }))
    .filter((e) => !alreadyLogged(committee, e.turnKey));
  if (todo.length === 0) return true;
  todo.forEach((e) => loggedTurnKeys.add(e.turnKey));   // claimed before the await
  const rows = todo.map((e) => ({
    committee_id: committee.id,
    sender: '__system__',
    is_private: true,
    recipient: '__log__',
    content: `__log__:${JSON.stringify({
      country: e.country, type: 'speech', seconds, context: 'tour-de-table' as SpeechContext,
      topic, turnKey: e.turnKey, timestamp: at,
    })}`,
  }));
  if (OFFLINE_RESILIENCE) {
    // One statement with client ids: all rows land or none (insertLogRows).
    const ok = await insertLogRows(committee.id, rows, committee.code, committee.dbChairJoinSuffix ?? undefined, 'crediting Room Order tour');
    if (!ok) todo.forEach((e) => loggedTurnKeys.delete(e.turnKey));
    return ok;
  }
  const { error } = await sessionClient(committee.code, committee.dbChairJoinSuffix ?? undefined)
    .from('messages').insert(rows);
  if (error) {
    console.error('Error crediting Room Order tour:', error);
    todo.forEach((e) => loggedTurnKeys.delete(e.turnKey));
    return false;
  }
  return true;
}

/**
 * Turn key of a YIELD (Oct 2026): the yielding speaker's own turn key with a `|yield`
 * suffix. Never equal to the speech's key (the speech is still logged once, under its own
 * key), and the same for every trigger of one yield, so it is written once.
 */
export function yieldTurnKey(
  committeeId: string,
  country: string,
  anchor: { base: number; startedAt: string | null; seatedAt?: string | null },
): string {
  return `${floorTurnKey(committeeId, country, anchor)}|yield`;
}

/**
 * Log a GSL speaker yielding their remaining time (Oct 2026): ONE `yield` ledger row,
 * `{ country: from, to, seconds, mode }`. It scores nothing (scoring ignores the type), so
 * neither side earns or loses points for it; the yielder's own speech is logged separately
 * by `logFloorSpeech` with the seconds they actually spoke. History reads it as
 * "France yielded 0:42 to Brazil". `mode`: 'next' = added to the next GSL speaker's slot,
 * 'other' = timed for another delegation in the Yield panel. Idempotent by `yieldTurnKey`.
 * Call BEFORE the floor is cleared or advanced (it names the yielder's turn).
 */
export async function logYield(
  committee: Committee,
  e: { to: string; seconds: number; mode: 'next' | 'other'; clock: FloorClock },
): Promise<boolean> {
  const from = committee.currentSpeaker?.country;
  const seconds = Math.max(0, Math.round(e.seconds));
  if (!from || !e.to || seconds <= 0) return false;
  const turnKey = yieldTurnKey(committee.id, from, {
    base: e.clock.base, startedAt: e.clock.startedAt, seatedAt: committee.speakerSeatedAt ?? null,
  });
  if (alreadyLogged(committee, turnKey)) return true;
  loggedTurnKeys.add(turnKey);
  const row = {
    committee_id: committee.id, sender: '__system__', is_private: true, recipient: '__log__',
    content: `__log__:${JSON.stringify({
      country: from, type: 'yield', to: e.to, seconds, mode: e.mode,
      context: 'speakers-list', topic: committee.topic, turnKey,
      timestamp: new Date(serverNow()).toISOString(),
    })}`,
  };
  if (OFFLINE_RESILIENCE) {
    const ok = await insertLogRows(committee.id, [row], committee.code, committee.dbChairJoinSuffix ?? undefined, 'logging yield');
    if (!ok) loggedTurnKeys.delete(turnKey);
    return ok;
  }
  const { error } = await sessionClient(committee.code, committee.dbChairJoinSuffix ?? undefined).from('messages').insert(row);
  if (error) {
    console.error('Error logging yield:', error);
    loggedTurnKeys.delete(turnKey);
    return false;
  }
  return true;
}

// ── Points of information (Dec 2026, owner: "record who raised a POI"; points 3 Dec 2026) ───────
//
// A POI is two kinds of ledger row on the same `__log__` channel, written through the same
// parkable `insertLogRows` as every other row (client uuid, 23505 = landed):
//
//   poi          { country: RAISER, type: 'poi', speaker, speechKey, poiId, context, topic,
//                  turnKey: `${speechKey}|poi:${poiId}`, timestamp }
//   poi-removed  { country: RAISER, type: 'poi-removed', poiId, turnKey: `${poiId}|removed`,
//                  timestamp }   (append-only: a POI is never deleted, only struck out)
//
// `speechKey` is the floor turn key of the speech the POI was raised on (`seatedSpeechKey`, or
// the logged speech's own `turnKey`), so History files the POI on that speech exactly. It is
// NOT written as `turnKey`, which `parseLogEvents` uses to drop duplicate speeches. Since
// 3 Dec 2026 `computeLedger` (scoring.ts) credits each live `poi` to its raiser under the `poi`
// score source (default 1 point, Settings > Points), unless a `poi-removed` names the same id.

/** The turn key of the speech on the floor right now, or null when there is no seated speaker
 *  (on deck, no floor, a legacy row without `seated_at`). Same shape as `floorTurnKey`. */
export function seatedSpeechKey(committee: Committee): string | null {
  const country = committee.currentSpeaker?.country;
  const seatedMs = committee.speakerSeatedAt ? new Date(committee.speakerSeatedAt).getTime() : NaN;
  if (!country || !Number.isFinite(seatedMs)) return null;
  return `${committee.id}|${country}|seat:${seatedMs}`;
}

/** Write one `poi` row. Returns whether it landed (retried and parked offline by `insertLogRows`). */
export async function logPoi(
  committee: Committee,
  e: { poiId: string; raiser: string; speaker: string; speechKey: string | null; context: string; topic: string },
): Promise<boolean> {
  const row = {
    committee_id: committee.id, sender: '__system__', is_private: true, recipient: '__log__',
    content: `__log__:${JSON.stringify({
      country: e.raiser, type: 'poi', speaker: e.speaker, speechKey: e.speechKey, poiId: e.poiId,
      context: e.context, topic: e.topic,
      turnKey: `${e.speechKey ?? e.speaker}|poi:${e.poiId}`,
      timestamp: new Date(serverNow()).toISOString(),
    })}`,
  };
  return insertLogRows(committee.id, [row], committee.code, committee.dbChairJoinSuffix ?? undefined, 'logging POI');
}

/** Strike a POI out: one append-only `poi-removed` row naming its id. */
export async function logPoiRemoved(committee: Committee, e: { poiId: string; raiser: string }): Promise<boolean> {
  const row = {
    committee_id: committee.id, sender: '__system__', is_private: true, recipient: '__log__',
    content: `__log__:${JSON.stringify({
      country: e.raiser, type: 'poi-removed', poiId: e.poiId,
      turnKey: `${e.poiId}|removed`,
      timestamp: new Date(serverNow()).toISOString(),
    })}`,
  };
  return insertLogRows(committee.id, [row], committee.code, committee.dbChairJoinSuffix ?? undefined, 'removing POI');
}
