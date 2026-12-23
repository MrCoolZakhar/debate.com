'use client';

// Phase-specific bodies for the live committee card.
//
// The card used to render one layout no matter what the room was doing, so an
// unmoderated caucus (which has no speaker and no queue) still showed an empty
// queue strip, and a vote in progress still showed whoever last held the floor.
// Each variant below replaces the middle of the card; the header, chips and
// footer stay shared so the card remains one component to extend.
//
// CLOCKS: every countdown here is derived, never counted down. `useNowTick`
// re-reads `Date.now()` each second and `liveCaucusSeconds` recomputes
// `remaining = remainingTime - (now - totalStartedAt)` from the persisted
// anchor via the sanctioned `caucusRemainingNow` helper. A backgrounded tab
// therefore catches up on its next tick instead of drifting, and NOTHING here
// writes to the database (a per-second write would re-arm the realtime
// debounce — AGENTS.md RULE 4).

import { useSyncExternalStore } from 'react';
import { caucusRemainingNow } from '@/lib/committeeService';
import type { CaucusState } from '@/lib/types';
import { NEU, OUTFIT } from '@/components/neu';
import { type LiveCommittee, type CaucusJson, fmtClock, votingBody } from './LiveModals';
import { SOFT, AMBER_INK, GREEN_INK, RED } from './tokens';

// ── Clock plumbing ──────────────────────────────────────────────────────────

/* ── Shared wall clock ──────────────────────────────────────────────────────
   ONE interval for the whole page, not one per card. A conference with twenty
   running committees would otherwise hold twenty timers all firing on their own
   phase, waking the tab twenty times a second between them.

   Written as an external store rather than useState + useEffect on purpose: a
   clock that seeds itself with `setNow(Date.now())` inside an effect is setting
   state synchronously during commit, which cascades a second render on every
   card the moment it goes active — and lints as such. Here the value lives
   outside React, and components subscribe. */
let clockNow = Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(cb: () => void): () => void {
  /* Refresh on first subscribe. Between all cards going idle and one waking
     again, `clockNow` is as stale as that gap — without this a returning card
     would render a minutes-old countdown for up to a second. */
  if (clockListeners.size === 0) clockNow = Date.now();
  clockListeners.add(cb);
  if (!clockTimer) {
    clockTimer = setInterval(() => {
      clockNow = Date.now();
      for (const l of clockListeners) l();
    }, 1000);
  }
  return () => {
    clockListeners.delete(cb);
    /* Last card idle → stop the timer. Idle cards cost nothing. */
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

const noopSubscribe = () => () => {};
const readClock = () => clockNow;

/** Client-side wall clock. `active` false → this card subscribes to nothing. */
export function useNowTick(active: boolean): number {
  return useSyncExternalStore(active ? subscribeClock : noopSubscribe, readClock, readClock);
}

/** Live seconds left on the total caucus clock, re-derived from the stored anchor.
 *  Only the two fields `caucusRemainingNow` actually reads are handed over. */
export function liveCaucusSeconds(caucus: CaucusJson | null | undefined, now: number): number {
  if (!caucus) return 0;
  return caucusRemainingNow(
    { remainingTime: caucus.remainingTime ?? 0, totalStartedAt: caucus.totalStartedAt ?? null } as unknown as CaucusState,
    now,
  );
}

// ── Variant selection ───────────────────────────────────────────────────────

export type CardVariant = 'default' | 'unmoderated' | 'moderated' | 'voting';

/** THE CAUCUS BLOB IS CORROBORATION, THE PHASE IS THE TRUTH.
 *
 *  `committees.caucus` is never cleared to `active: false` by anything in the
 *  app — all 10 caucus blobs in production carry `active: true`, none carries
 *  anything else — so a room that has long since returned to its speakers list
 *  still has a full caucus object hanging off it. Selecting the card body from
 *  `caucus.active` therefore made `dc082142-2f05-4430-8b31-ba745cbe7f1a`
 *  (code OA3M60, `phase='speakers-list'`, blob `purpose:'motion 3'`) render as a
 *  live moderated caucus. It is the one row of the ten where phase and blob
 *  disagree, and the `?? true` fallback was doing all the work.
 *
 *  The phase column IS actively written on every transition (MotionsModal calls
 *  `setPhaseInDB` when a caucus starts, and the chair page writes it back when
 *  one ends), so it is the authoritative signal. The blob is only read once the
 *  phase agrees a caucus is running. */
export function activeCaucus(session: LiveCommittee['session']): CaucusJson | null {
  if (!session?.caucus) return null;
  // Honoured if anything ever starts writing it; today nothing does.
  if (session.caucus.active === false) return null;
  if (session.phase !== 'moderated-caucus' && session.phase !== 'unmoderated-caucus') return null;
  return session.caucus;
}

/** A Consultation of the Whole is stored as an UNMODERATED caucus carrying
 *  `isConsultation: true` (MotionsModal.tsx:1263) — that flag is the only thing
 *  separating it from a real unmod, and the chair console keys off exactly this
 *  (`chair/[code]/page.tsx:626, 785`). A CoW is a FORMAL proceeding, so it must
 *  never inherit the unmod's "the floor is informal" copy. */
export function isConsultation(caucus: CaucusJson | null | undefined): boolean {
  return caucus?.isConsultation === true;
}

/** Tour de Table is identified by `caucus.purpose`, NOT `motionLabel`.
 *  `motionLabel` is the renameable, translatable display label — production rows
 *  carry "Round Robin" and "Cáucus No Moderado" — whereas `purpose` is written as
 *  the stable English "Tour de Table (…)" string (MotionsModal.tsx:1308, 1344)
 *  and is what the chair console matches on (`chair/[code]/page.tsx:934`). */
export function isTourDeTable(caucus: CaucusJson | null | undefined): boolean {
  return caucus?.purpose?.startsWith('Tour de Table') ?? false;
}

/** The Room Order tour fills the queue with literal "Speaker 1".."Speaker N"
 *  placeholders instead of delegations (MotionsModal.tsx:1315-1318), which is why
 *  the chair console refuses to log speaking time for them
 *  (`chair/[code]/page.tsx:2804-2807`). They are not countries, so they must never
 *  be rendered as flags — `flagCodeFor("Speaker 1")` resolves to nothing and the
 *  strip becomes a row of identical globes. */
export function isRoomOrderTour(caucus: CaucusJson | null | undefined): boolean {
  return caucus?.purpose?.includes('Room Order') ?? false;
}

/** Phases the chair console actively owns and rewrites. If the row says the room
 *  is in one of these, it is not balloting, whatever a stale document says. */
const DEBATE_PHASES = new Set(['speakers-list', 'moderated-caucus', 'unmoderated-caucus']);

/** How long a room may show no sign of life before we stop believing it is
 *  mid-vote. `documents` has NO introduced-at timestamp — only `created_at`,
 *  which is SUBMISSION time — so document age cannot answer "is this vote live".
 *  The room's own activity can.
 *
 *  6 hours, chosen off the data: the 95th-percentile gap between consecutive
 *  ledger events inside a committee is 103 minutes, so 6h is >3x the realistic
 *  quiet stretch during a live sitting (reading time, presentation and Q&A are
 *  not logged at all, so the window has to absorb them). Every genuinely dormant
 *  room in production is 24h+ stale, so nothing real sits near the boundary. */
const VOTING_STALE_MS = 6 * 60 * 60 * 1000;

/** Is this room plausibly balloting RIGHT NOW?
 *
 *  Nothing ever clears `documents.status = 'introduced'` except the chair
 *  resolving the vote, and nothing ever clears `phase = 'voting'` either. Both
 *  are therefore one-way doors: without a staleness guard a committee that
 *  introduced a resolution once is pinned to the voting body forever, with its
 *  motion inset, floor speaker and queue all suppressed. */
function votingLooksLive(data: LiveCommittee, now: number): boolean {
  if (!data.lastActivityAt) return false;
  const t = Date.parse(data.lastActivityAt);
  return Number.isFinite(t) && now - t < VOTING_STALE_MS;
}

/** Which body this committee's card should render.
 *
 *  Order of authority: a caucus the PHASE confirms > a live vote > the default
 *  speaker-and-queue layout. Voting is still detected from an introduced draft
 *  resolution — the standalone /voting/[code] screen never writes phase='voting',
 *  so that document status is the only signal that reaches this surface — but it
 *  now has to survive both the phase check and the staleness check. */
export function cardVariant(data: LiveCommittee, now: number = Date.now()): CardVariant {
  const session = data.session;
  if (!session) return 'default';

  // A caucus the phase agrees with wins outright: the room is demonstrably in debate.
  const caucus = activeCaucus(session);
  if (caucus) return caucus.type === 'unmoderated' ? 'unmoderated' : 'moderated';

  if (session.phase === 'voting') return votingLooksLive(data, now) ? 'voting' : 'default';

  // Fallback: an introduced draft resolution. Believable only while the room is
  // in an active debate phase (a pre-session, roll-call or adjourned room is not
  // balloting) and only while the room still shows signs of life.
  const introducedDR = data.documents.some((d) => d.type === 'draft-resolution' && d.status === 'introduced');
  if (!introducedDR) return 'default';
  if (!DEBATE_PHASES.has(session.phase)) return 'default';
  return votingLooksLive(data, now) ? 'voting' : 'default';
}

// ── Shared bits ─────────────────────────────────────────────────────────────

const LINE: React.CSSProperties = { margin: '6px 0 0', fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.45, color: SOFT, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' };

function BodyTitle({ children }: { children: React.ReactNode }) {
  return <h3 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', color: NEU.ink, overflowWrap: 'anywhere' }}>{children}</h3>;
}

/** How much of the time is used, growing from the reading-start edge. */
function Track({ pct }: { pct: number }) {
  return (
    <div aria-hidden className="w-full overflow-hidden" style={{ height: 8, borderRadius: 8, backgroundColor: '#E9E1D1', marginTop: 12 }}>
      <div style={{ inlineSize: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', borderRadius: 8, backgroundColor: NEU.forest, transition: 'inline-size 900ms linear' }} />
    </div>
  );
}

/** "4:12 left of 10:00". Smaller than the pop-up's one large number on purpose. */
function ClockLine({ seconds, total, expired, running }: { seconds: number; total: number; expired: boolean; running: boolean }) {
  return (
    <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: 16, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
      <b style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', color: expired ? AMBER_INK : NEU.forest }}>{fmtClock(seconds)}</b>
      {' '}left of {fmtClock(total)}{expired ? ', time is up' : running ? '' : ', clock paused'}
    </p>
  );
}

// ── Unmoderated caucus ──────────────────────────────────────────────────────

/** An unmod is a block of time and nothing else: no speaker, no queue. */
export function UnmoderatedBody({ caucus }: { caucus: CaucusJson }) {
  const total = Math.max(0, caucus.totalTime ?? 0);
  const running = !!caucus.totalStartedAt;
  const now = useNowTick(running);
  const remaining = liveCaucusSeconds(caucus, now);
  const pct = total > 0 ? (Math.max(0, total - remaining) / total) * 100 : 0;

  // A Consultation of the Whole is stored as an unmod but is a FORMAL sitting,
  // so it keeps its own name and its own words.
  const cow = isConsultation(caucus);

  return (
    <div>
      <BodyTitle>{cow ? 'Consultation of the Whole' : 'Unmoderated Caucus'}</BodyTitle>
      <ClockLine seconds={remaining} total={total} expired={total > 0 && remaining <= 0} running={running} />
      <Track pct={pct} />
      {caucus.purpose ? <p style={{ ...LINE, marginTop: 10, color: NEU.ink }}>{caucus.purpose}</p> : null}
      <p style={LINE}>
        {cow
          ? 'A formal sitting of the whole committee. The chair keeps the floor, but no speakers list runs.'
          : 'The floor is informal, so no speakers list runs.'}
      </p>
    </div>
  );
}

// ── Moderated caucus ────────────────────────────────────────────────────────

/** How much of the caucus is left, and how many speaking slots it has spent. */
export function ModeratedBody({ caucus }: { caucus: CaucusJson }) {
  const total = Math.max(0, caucus.totalTime ?? 0);
  const running = !!caucus.totalStartedAt;
  const now = useNowTick(running);
  const remaining = liveCaucusSeconds(caucus, now);
  const pct = total > 0 ? (Math.max(0, total - remaining) / total) * 100 : 0;

  const speakingTime = Math.max(0, caucus.speakingTime ?? 0);
  // From the caucus's own totals, not the live tick: a number that reshuffles
  // every second is unreadable. Matches the chair console.
  const capacity = speakingTime > 0 ? Math.floor(total / speakingTime) : 0;
  const spoken = caucus.spokenCountries?.length ?? 0;

  // In a Tour de Table every present delegation speaks once, so the count is
  // progress through the room, never spare slots.
  const tour = isTourDeTable(caucus);

  return (
    <div>
      <BodyTitle>{tour ? 'Tour de Table' : 'Moderated Caucus'}</BodyTitle>
      <ClockLine seconds={remaining} total={total} expired={total > 0 && remaining <= 0} running={running} />
      <Track pct={pct} />
      {speakingTime > 0 && (
        <p style={{ ...LINE, marginTop: 10 }}>
          {fmtClock(speakingTime)} per speaker
          {capacity > 0 && (tour ? <>, {spoken} of {capacity} have spoken</> : <>, {spoken} of {capacity} slots used</>)}
        </p>
      )}
    </div>
  );
}

// ── Voting procedure ────────────────────────────────────────────────────────

/** WHAT IS ACTUALLY READABLE HERE.
 *
 *  Individual ballots are NOT persisted: /voting/[code] holds the roll in React
 *  state and writes only the finished verdict (documents.status). So this never
 *  invents a "14 of 30 voted" number. It shows who can vote (the roll call,
 *  live in `delegates.status`) and the verdict once it is saved. */
export function VotingBody({ data }: { data: LiveCommittee }) {
  const drs = data.documents.filter((d) => d.type === 'draft-resolution');
  const onFloor = drs.find((d) => d.status === 'introduced') ?? null;
  // Documents come back in insert order, so the last resolved DR is the one the
  // room just finished with.
  const resolved = [...drs].reverse().find((d) => d.status === 'passed' || d.status === 'failed') ?? null;
  const subject = onFloor ?? resolved;

  // Observers can never cast a ballot, so they must not pad the total.
  const body = votingBody(data);
  const total = body.length;
  const voting = body.filter((d) => d.status === 'present-voting').length;
  const present = body.filter((d) => d.status === 'present').length;
  const absent = total - voting - present;

  const verdict = onFloor ? null : resolved?.status ?? null;
  const verdictColor = verdict === 'passed' ? GREEN_INK : verdict === 'failed' ? RED : AMBER_INK;
  const about = subject?.docCode && subject.title ? subject.title
    : subject?.sponsors.length ? `Sponsored by ${subject.sponsors.join(', ')}` : null;

  return (
    <div>
      <BodyTitle>{subject ? (subject.docCode || subject.title || 'Draft Resolution') : 'Vote in Progress'}</BodyTitle>
      {about && <p style={{ ...LINE, marginTop: 3, color: NEU.ink }}>{about}</p>}
      <p style={LINE}>
        <b style={{ color: verdictColor }}>{verdict === 'passed' ? 'Passed' : verdict === 'failed' ? 'Failed' : 'Voting now'}</b>
        , {voting + present} of {total} delegations can vote: {voting} present and voting, {present} present, {absent} absent
      </p>
      {drs.length > 1 && (
        <p style={LINE}>
          {drs.filter((d) => d.status === 'passed' || d.status === 'failed').length} of {drs.length} draft resolutions voted on
        </p>
      )}
      <p style={LINE}>Votes are counted on the chair&apos;s screen. Only the result reaches this page.</p>
    </div>
  );
}

// ── Floor detail ────────────────────────────────────────────────────────────

/** The phase-specific body, for the RECAP MODAL rather than the card.
 *
 *  These three bodies used to sit on the card itself, which is what forced four
 *  different card shapes and, with them, the height chaos the grid suffered
 *  from. They are detail — a caucus clock only matters once you have chosen a
 *  room — so they live in the detail view now. The components and the
 *  `activeCaucus` phase-confirmation are unchanged; only the location moved.
 *
 *  It is exported from HERE, not from LiveModals, because this module already
 *  imports LiveModals and importing back the other way would make the pair
 *  circular. `RecapModal` takes it as a `floorDetail` node instead. */
export function FloorDetail({ data }: { data: LiveCommittee }) {
  const session = data.session;
  if (!session || session.endedAt) return null;
  const variant = cardVariant(data);
  const caucus = activeCaucus(session);
  if (variant === 'unmoderated' && caucus) return <div className="mb-7"><UnmoderatedBody caucus={caucus} /></div>;
  if (variant === 'moderated' && caucus) return <div className="mb-7"><ModeratedBody caucus={caucus} /></div>;
  if (variant === 'voting') return <div className="mb-7"><VotingBody data={data} /></div>;
  return null;
}
