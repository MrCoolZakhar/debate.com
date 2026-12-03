'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { RefreshCw, Radio, PauseCircle, Megaphone, Newspaper } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient, refreshSessionNow } from '@/lib/supabase-auth';
import { supabase as anonSupabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/fetchAllRows';
import {
  NeuCard, NeuInset, NeuIconDisc, Emoji3D,
  NEU, NEU_GRADIENTS, OUTFIT, EASE,
} from '@/components/neu';
import { getScoringConfig, everPresentFromHistory } from '@/lib/scoring';
import { readStatusHistory } from '@/lib/attendanceHistory';
import type { ScoringConfig } from '@/lib/settingsStore';
import { customFloorName } from '@/lib/floorName';
import { loadConferenceScoreboard, sessionHeadlineScores, type ConferenceScoreboard } from '@/lib/conferenceScoreboard';
import { getAwardsConfig } from '@/lib/awards';
import {
  type LiveCommittee, type ChairPerson, type PendingChairPerson, type CaucusJson,
  presence, RecapModal, RosterModal, type DocFilter,
} from './LiveModals';
import { fetchPendingChairInvites, pendingInviteName } from '@/lib/chairInvites';
import {
  BroadcastComposer, RecentBroadcasts, broadcastTargets, groupBroadcasts,
  mapBroadcastRow, deleteBroadcastGroup, applyDueBroadcast,
  type BroadcastRow, type BroadcastGroup, type BroadcastRoomState,
} from './BroadcastComposer';
import { CommitteeCard, GridFootnote } from './CommitteeCard';
import { FloorDetail, useNowTick } from './PhaseVariants';
import { SeatArtProvider } from '@/components/SeatFlag';
import { mergedSeatRoster } from './CommitteeCard';
import { CommitteeScoreboardModal } from './CommitteeScoreboardModal';
import { DelegateCardModal } from './DelegateCardModal';
import { loadAllocationIndex, type AllocationIndex } from './allocations';
import { loadSlotArtIndex, type SlotArtIndex } from '@/lib/slotGroups';
import {
  type RoomStatus, roomStatus, sortByUrgency, cardWarnings,
  committeeIdentities,
} from './cardModel';
import { SOFT, AMBER_INK, RED } from './tokens';
import { GoldWord } from '@/components/BrandHeading';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, clearErr } from '@/lib/appNotify';
import { seatGroupFromRow } from '@/lib/committeeService';

/** Deadline on the in-flight load guard. Longer than any healthy load (the
 *  batch is eight indexed `in` queries) but short enough that a hung request
 *  costs at most a couple of poll cycles rather than the whole session. */
const LOAD_TIMEOUT_MS = 30_000;

// ── Small shared bits ───────────────────────────────────────────────────────

function Eyebrow({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p
      className="text-[13px] font-bold uppercase"
      style={{ color: SOFT, fontFamily: OUTFIT, letterSpacing: '0.06em', ...style }}
    >
      {children}
    </p>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function LiveStatusPage() {
  const { conference } = useManage();
  const { session: authSession } = useAuth();
  // Every read and write below gets its client from getFreshAuthedClient() at
  // call time (27 Sep 2026): a token held in state went stale on a page left
  // open overnight, and the organiser was told their session had expired about
  // once an hour. The callbacks key on the USER, never the token, so a token
  // refresh does not tear down and restart the poll.
  const authUserId = authSession?.user?.id ?? null;

  const [rows, setRows] = useState<LiveCommittee[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<number | null>(null);
  const [recapFor, setRecapFor] = useState<string | null>(null);
  const [rosterFor, setRosterFor] = useState<string | null>(null);
  // Which documents section the recap should open on. Set by the WP / DR chips
  // on a card, reset to 'all' whenever the recap is opened from the card body,
  // so the previous chip's choice never leaks into the next room.
  const [recapDocFilter, setRecapDocFilter] = useState<DocFilter>('all');
  const [scoreboardFor, setScoreboardFor] = useState<string | null>(null);
  /** Set the first time a reader opens the recap's Scoreboard side-tab, which
   *  shares the conference-wide payload with the standalone Points view. */
  /** The committee a SCOPED broadcast is being written to, or null for the
   *  floor-wide composer. Same component either way — see `composerTargets`. */
  const [broadcastFor, setBroadcastFor] = useState<string | null>(null);
  /** One delegation's card, opened from a flag in a live card's queue strip. */
  const [delegateFor, setDelegateFor] = useState<{ confId: string; country: string } | null>(null);
  // The conference-wide scoreboard, loaded ONCE and lazily — only when an
  // organiser first opens a Points view. Loading it on mount would put a second
  // multi-table read behind every visit to a page that polls every ten seconds.
  const [scoreboard, setScoreboard] = useState<ConferenceScoreboard | null>(null);
  /** Who holds each delegation, on the same lazy-once contract as the
   *  scoreboard. Allocations move when an organiser assigns a delegate, which is
   *  not a live-floor event, so this is deliberately kept out of the 10s poll. */
  const [allocations, setAllocations] = useState<AllocationIndex | null>(null);
  const [scoreboardLoading, setScoreboardLoading] = useState(false);
  const [scoreboardError, setScoreboardError] = useState('');
  const [refreshHover, setRefreshHover] = useState(false);
  const [broadcastHover, setBroadcastHover] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>([]);
  const [broadcastBusyKey, setBroadcastBusyKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Custom seat / group crests for every committee, keyed by committee + seat
  // (`src/lib/slotGroups.ts`). Loaded beside the committee list on each pass
  // and handed to every card; a failed read keeps the last index.
  const [seatArt, setSeatArt] = useState<SlotArtIndex>(() => new Map());
  // True when the conference has a press committee: the header then offers
  // the Press Desk (/conferences/<slug>/press), the same read-only desk the
  // press seats use. Read from the committee list this page already loads.
  const [hasPress, setHasPress] = useState(false);
  const [pressHover, setPressHover] = useState(false);
  const loadingRef = useRef(false);
  const loadStartedRef = useRef(0);

  const loadAll = useCallback(async () => {
    if (!conference || !authUserId) return;
    // In-flight guard WITH a deadline. Without one, a single request that never
    // settles (a dropped socket mid-flight leaves the promise pending forever)
    // pinned `loadingRef` true and silently killed the 10s poll for the rest of
    // the session, while the page kept showing a stale floor.
    if (loadingRef.current && Date.now() - loadStartedRef.current < LOAD_TIMEOUT_MS) return;
    loadingRef.current = true;
    loadStartedRef.current = Date.now();
    setRefreshing(true);
    // Every read that failed this pass, so a silent failure can't render as a
    // calm, empty floor stamped "Refreshed 2s ago".
    const failures: string[] = [];
    try {
      const authed = await getFreshAuthedClient();
      if (!authed) {
        setLoadError('Your session has expired. Please sign in again.');
        return;
      }
      const { data: confCommittees, error: confErr } = await authed
        .from('conference_committees')
        // `delegation_size` is the double-delegation flag, read only. The chairs'
        // release stamp is no longer read: there is no organiser release date
        // any more (owner, 23 Oct 2026).
        .select('id, name, abbreviation, logo_url, topics, difficulty, committee_type, total_slots, session_id, session_code, chair_user_ids, display_chairs, delegation_size')
        .eq('conference_id', conference.id)
        .order('name', { ascending: true });

      // The committee list is the spine of this page. If it fails there is
      // nothing honest to draw, so bail out loudly and leave whatever was last
      // known on screen rather than blanking the floor.
      if (confErr) {
        setLoadError(friendlyError(confErr, "Couldn't load the committee list. Please refresh the page."));
        return;
      }

      const confRows = confCommittees ?? [];
      setHasPress(confRows.some((c) => c.committee_type === 'press'));
      void loadSlotArtIndex(authed, confRows.map((c) => c.id)).then(setSeatArt).catch(() => {});
      const sessionIds = confRows.map((c) => c.session_id).filter((id): id is string => !!id);

      // Chair profile pictures. `display_chairs` is a trigger-maintained mirror
      // index-aligned with chair_user_ids and already carries {name, avatar_url},
      // so it is the fallback whenever a chair's profile row is not readable
      // under the organiser's RLS (a chair who never applied to this conference).
      const chairIds = Array.from(new Set(confRows.flatMap((c) => (c.chair_user_ids as string[] | null) ?? [])));

      // Chairs who were INVITED and have not accepted. They are not in
      // `chair_user_ids` and never reach `display_chairs`, so without this read
      // a committee whose invite is out reads as "No chair assigned" — the
      // thing this page exists to make an organiser act on.
      //
      // Kept in its own list all the way to the card (`conf.pendingChairs`),
      // never merged into `conf.chairs`: `nowPlaying` says "Chairs have the
      // code" off that length, and an invitee does not have the code.
      //
      // Not in the `failures` roll-call above, because it cannot produce a
      // WRONG floor: `fetchPendingChairInvites` logs and returns [] on a failed
      // read, which degrades this card to exactly what it printed before today.
      // Every read in that roll-call can instead render a live room as empty.
      //
      // Issued ALONGSIDE the chair-profiles read, not after it. This page polls
      // every 10 seconds; a second serialised round trip on that clock is a real
      // cost, and the two reads have nothing to say to each other.
      const [chairInvites, profsRes] = await Promise.all([
        fetchPendingChairInvites(authed, conference.id),
        chairIds.length > 0
          ? authed.from('profiles').select('id, display_name, avatar_url').in('id', chairIds)
          : Promise.resolve({ data: [] as { id: string; display_name: string; avatar_url: string | null }[] }),
      ]);

      const invitesByCommittee = new Map<string, PendingChairPerson[]>();
      for (const inv of chairInvites) {
        const list = invitesByCommittee.get(inv.committee_id) ?? [];
        list.push({ id: inv.id, name: pendingInviteName(inv), avatarUrl: inv.profiles?.avatar_url ?? null });
        invitesByCommittee.set(inv.committee_id, list);
      }

      const chairProfiles = new Map<string, { display_name: string; avatar_url: string | null }>();
      for (const p of ((profsRes.data ?? []) as { id: string; display_name: string; avatar_url: string | null }[])) {
        chairProfiles.set(p.id, { display_name: p.display_name, avatar_url: p.avatar_url });
      }

      // Batched anon reads, live session tables carry public RLS.
      let sessions: Record<string, unknown>[] = [];
      let speakers: Record<string, unknown>[] = [];
      let delegates: Record<string, unknown>[] = [];
      let queues: Record<string, unknown>[] = [];
      let documents: Record<string, unknown>[] = [];
      let sysMessages: Record<string, unknown>[] = [];
      let feedback: Record<string, unknown>[] = [];
      // Delegations ever present per session (the roll-call history), so attendance
      // scores "present at any point" like the chair's board. A failed read is null:
      // that room's attendance follows the current status.
      const everPresentBy = new Map<string, Set<string> | null>();

      if (sessionIds.length > 0) {
        // The `motions` table is NOT read here. The cards state the stage a room
        // is in, not what is sitting on the chair's desk, and the recap's
        // "Motions raised" tile counts `motion-raised` ledger events out of
        // `messages`. Nothing else consumed the rows, so the whole query came
        // out — one fewer table scan on a poll that runs every 10 seconds.
        const [sRes, csRes, dRes, qRes, docRes, msgRes, fbRes] = await Promise.all([
          // `updated_at` and `resuming_chair` are the STATUS axis. Without
          // `updated_at` this page had no way to tell a room that is running
          // from a room whose chair walked out three hours ago — "In session"
          // meant nothing more than `phase !== 'pre-session'`.
          anonSupabase.from('committees')
            .select('id, code, name, phase, caucus, chair_names, suspended_at, ended_at, settings, updated_at, resuming_chair')
            .in('id', sessionIds),
          anonSupabase.from('current_speaker')
            .select('committee_id, country, time_remaining, started_at')
            .in('committee_id', sessionIds),
          anonSupabase.from('delegates')
            // logo_url is the seat's own crest, flattened from the conference
            // side at seed time — see `src/lib/sessionFlags.ts`. It lets a card
            // draw a delegation's real mark without the slot index having to
            // resolve it by name.
            // group_color / group_short: a custom committee seat's party
            // (live since 23 Oct 2026), drawn as the chair draws it.
            .select('committee_id, country, status, is_observer, logo_url, group_color, group_short')
            .in('committee_id', sessionIds),
          anonSupabase.from('speakers_list')
            .select('committee_id, country, position, list_type')
            .in('committee_id', sessionIds)
            .order('position', { ascending: true }),
          // file_url / file_name / content are what make a document readable
          // rather than just countable. The chair console already renders the
          // same `file_url` in its inline viewer (DocumentsModal.tsx:877), and
          // `documents` carries a public SELECT policy, so no new RLS is needed.
          anonSupabase.from('documents')
            .select('committee_id, type, status, approval, doc_code, title, sponsors, file_url, file_name, content, created_at')
            .in('committee_id', sessionIds),
          // The `sender = '__system__'` filter is deliberately GONE. The ledger
          // still only ever comes from `__system__` rows (filtered below), but
          // `max(created_at)` over EVERY message is the second half of the
          // activity clock, and delegates chatting is the one kind of life that
          // touches neither the `committees` row nor the ledger.
          //
          // Cost, measured: 483 message rows across the whole platform, 459 of
          // them already `__system__`, so this widens the read by 24 rows today.
          // At a busy conference chat becomes the bulk of this table, and this
          // query — like the ledger read it replaces — is unbounded. If that
          // ever bites, the fix is a per-committee `max(created_at)` view, not
          // narrowing the clock back to `updated_at`.
          // `recipient` is what marks a ledger row (`__log__`) for scoring.ts, which scores
          // this committee exactly as the chair's board does (`sessionHeadlineScores`).
          // Paged (fetchAllRows): one request stops at 1,000 rows across EVERY room here,
          // silently, so a conference past that scored its rooms from a cut ledger.
          fetchAllRows((from, to) => anonSupabase.from('messages')
            .select('id, committee_id, sender, recipient, content, created_at')
            .in('committee_id', sessionIds)
            .order('created_at', { ascending: true }).order('id', { ascending: true })
            .range(from, to)),
          // Chair feedback: ratings AND private notes. In practice almost every
          // row is a factor rating with no prose, so factor_scores is as much
          // the payload as `content` is.
          authed.from('feedback')
            .select('committee_id, country, chair_name, content, created_at, level, factor_scores, speech_context, speech_seconds, speech_topic, spoken_at')
            .in('committee_id', sessionIds)
            .order('created_at', { ascending: true }),
        ]);
        // Name each read so a partial outage can say WHICH slice is missing
        // instead of quietly rendering zeroes for it.
        for (const [label, res] of [
          ['sessions', sRes], ['current speaker', csRes], ['delegates', dRes],
          ['queues', qRes], ['documents', docRes],
          ['speaking log', msgRes], ['feedback', fbRes],
        ] as const) {
          if (res.error) failures.push(label);
        }

        sessions = sRes.data ?? [];
        speakers = csRes.data ?? [];
        delegates = dRes.data ?? [];
        queues = qRes.data ?? [];
        documents = docRes.data ?? [];
        sysMessages = msgRes.data ?? [];
        feedback = fbRes.data ?? [];

        const histories = await Promise.all(sessionIds.map((id) => readStatusHistory(authed, id)));
        sessionIds.forEach((id, i) => everPresentBy.set(id, everPresentFromHistory(histories[i])));

        // Everything failed: the floor is unknown, not empty. Do not draw it and
        // do not stamp a refresh time over it.
        if (failures.length === 7) {
          setLoadError('Live session data is unreachable. Showing the last known floor.');
          return;
        }
      }

      const bySession = <T extends Record<string, unknown>>(list: T[], sid: string) =>
        list.filter((r) => r.committee_id === sid);

      const assembled: LiveCommittee[] = confRows.map((c) => {
        const sid = c.session_id as string | null;
        const sRow = sid ? sessions.find((s) => s.id === sid) ?? null : null;
        const speakerRow = sid ? speakers.find((s) => s.committee_id === sid) ?? null : null;

        // ── Ledger parsing ──
        // `logEvent` (committeeService.ts:899-914) writes SIX event types onto
        // this one `__log__:` channel — speech, motion-raised, right-of-reply,
        // manual-award, manual-deduct, custom. Measured in production: 454 rows,
        // of which 333 speech, 95 motion-raised, 13 manual-award, 12
        // right-of-reply, 1 manual-deduct — 121 of 454 (27%) are not speeches,
        // so treating the whole feed as speeches over-reported every speech
        // count on this page by 36% (454/333).
        // The messages read is no longer pre-filtered to `__system__`, so the
        // ledger filter now states both halves of what a ledger row is.
        const allLogs = sid
          ? bySession(sysMessages, sid)
              .filter((m) => m.sender === '__system__'
                && typeof m.content === 'string' && (m.content as string).startsWith('__log__:'))
              .map((m) => {
                try {
                  const p = JSON.parse((m.content as string).slice('__log__:'.length)) as Record<string, unknown>;
                  if (!p || typeof p !== 'object') return null;
                  return {
                    country: typeof p.country === 'string' ? p.country : '',
                    type: typeof p.type === 'string' ? p.type : 'speech',
                    seconds: typeof p.seconds === 'number' ? p.seconds : 0,
                    context: typeof p.context === 'string' ? p.context : '',
                    topic: typeof p.topic === 'string' ? p.topic : '',
                    // The payload carries its own timestamp; `messages.created_at`
                    // is the fallback so every row has a usable clock.
                    at: (typeof p.timestamp === 'string' ? p.timestamp : (m.created_at as string | null)) ?? null,
                  };
                } catch { return null; }
              })
              .filter((e): e is NonNullable<typeof e> => e !== null)
          : [];

        // `__chair__` is a sentinel country, not a delegation (17 production rows,
        // all on motion-raised). It must never reach a per-delegation aggregate.
        const speechLogs = allLogs
          .filter((e) => e.type === 'speech' && e.country !== '__chair__')
          .map(({ country, seconds, context, topic, at }) => ({ country, seconds, context, topic, at }));
        const eventLogs = allLogs.map(({ country, type, at }) => ({ country, type, at }));

        const chairUserIds = (c.chair_user_ids as string[] | null) ?? [];
        const displayChairs = (c.display_chairs as { name: string; avatar_url: string | null }[] | null) ?? [];
        const chairs: ChairPerson[] = chairUserIds.map((uid, i) => {
          const prof = chairProfiles.get(uid);
          const fallback = displayChairs[i];
          return {
            id: uid,
            name: prof?.display_name ?? fallback?.name ?? 'Chair',
            avatarUrl: prof?.avatar_url ?? fallback?.avatar_url ?? null,
          };
        });
        // A dais seeded straight into display_chairs (no linked account) still
        // deserves a face in the stack.
        if (chairs.length === 0 && displayChairs.length > 0) {
          for (const d of displayChairs) chairs.push({ id: null, name: d.name, avatarUrl: d.avatar_url ?? null });
        }

        // committees.settings.scoring → the chair's own ranking factors, so the
        // feedback recap labels ratings the way the dais named them. Read as a
        // pure function of the row; the settings store is never touched here.
        const scoring = getScoringConfig({ dbScoring: (sRow?.settings as { scoring?: ScoringConfig } | null)?.scoring ?? null });

        const sessionDocs = sid ? bySession(documents, sid) : [];
        const sessionQueues = sid ? bySession(queues, sid) : [];
        const sessionFeedback = sid ? bySession(feedback, sid) : [];

        // Most recent sign of life in the room, across every timestamp we can
        // see. Used to decide whether an "introduced" resolution or a lingering
        // phase='voting' still describes something happening now.
        const activityTimes = [
          ...allLogs.map((e) => e.at),
          (speakerRow?.started_at as string | null) ?? null,
          ...sessionDocs.map((d) => (d.created_at as string | null) ?? null),
          ...sessionFeedback.map((f) => (f.created_at as string | null) ?? null),
        ]
          .filter((t): t is string => !!t)
          .map((t) => Date.parse(t))
          .filter((n) => Number.isFinite(n));
        const lastActivityAt = activityTimes.length > 0
          ? new Date(Math.max(...activityTimes)).toISOString()
          : null;

        // `max(messages.created_at)` over every message in the room, chat rows
        // included — the second term of the activity clock the STATUS axis runs
        // on (`lastActiveAt` in cardModel.ts).
        const messageTimes = (sid ? bySession(sysMessages, sid) : [])
          .map((m) => Date.parse((m.created_at as string | null) ?? ''))
          .filter((n) => Number.isFinite(n));
        const lastMessageAt = messageTimes.length > 0
          ? new Date(Math.max(...messageTimes)).toISOString()
          : null;

        // Has this room ever actually SAT? A resume roll call and a session that
        // was never opened both sit at phase='pre-session'
        // (committeeService.ts:1097-1105), so only accumulated proceedings
        // separate them: a preserved GSL or caucus queue, documents, ledger
        // rows, chair feedback, a speaker row, or a suspension on file.
        //
        // `chairNames` is DELIBERATELY not in this list. A chair joining is what
        // opens the room for its FIRST roll call, so folding it in here made
        // every first sitting claim to be resuming and left `cardStatus`'s
        // 'roll-call' branch unreachable. `cardStatus` reads the two signals
        // separately: proceedings ⇒ resumed, chairs-only ⇒ first roll call.
        const hasHistory = !!sRow && (
          sessionQueues.length > 0
          || sessionDocs.length > 0
          || allLogs.length > 0
          || sessionFeedback.length > 0
          || !!speakerRow?.country
          || !!(sRow.suspended_at as string | null)
        );

        return {
          conf: {
            id: c.id as string,
            name: c.name as string,
            abbreviation: (c.abbreviation as string | null) ?? null,
            logoUrl: (c.logo_url as string | null) ?? null,
            topics: (c.topics as string[] | null) ?? null,
            totalSlots: (c.total_slots as number) ?? 0,
            sessionId: sid,
            sessionCode: (c.session_code as string | null) ?? null,
            // NOT NULL DEFAULT 1 in the schema; the coalesce is for the type.
            delegationSize: (c.delegation_size as number | null) ?? 1,
            chairUserIds,
            chairs,
            pendingChairs: invitesByCommittee.get(c.id as string) ?? [],
          },
          session: sRow
            ? {
                id: sRow.id as string,
                code: sRow.code as string,
                name: sRow.name as string,
                phase: sRow.phase as string,
                caucus: (sRow.caucus as CaucusJson | null) ?? null,
                chairNames: (sRow.chair_names as string[] | null) ?? [],
                headChair: (((sRow.settings as { headChair?: unknown } | null)?.headChair) as string | undefined)
                  || ((sRow.chair_names as string[] | null) ?? [])[0]
                  || null,
                suspendedAt: (sRow.suspended_at as string | null) ?? null,
                endedAt: (sRow.ended_at as string | null) ?? null,
                updatedAt: (sRow.updated_at as string | null) ?? null,
                resumingChair: (sRow.resuming_chair as string | null) ?? null,
                // Straight off the row. AGENTS.md rule 14: never `getSettings(code)`
                // outside the chair page — the store is not hydrated here.
                quorumThreshold:
                  ((sRow.settings as { quorumThreshold?: string } | null)?.quorumThreshold) ?? 'none',
                // The chair's own name for the main floor (settings.motionNames.gsl), null when
                // never renamed. Straight off the row, like the line above.
                floorName: customFloorName({ dbSettings: (sRow.settings as Record<string, unknown> | null) ?? null }),
                scoringFactors: scoring.factors.filter((f) => f.enabled).map((f) => ({ id: f.id, name: f.name })),
                factorScaleMax: scoring.factorScaleMax,
              }
            : null,
          currentSpeaker: speakerRow
            ? {
                country: (speakerRow.country as string | null) ?? null,
                timeRemaining: (speakerRow.time_remaining as number) ?? 0,
                startedAt: (speakerRow.started_at as string | null) ?? null,
              }
            : null,
          delegates: sid
            ? bySession(delegates, sid).map((d) => ({
                country: d.country as string,
                status: d.status as string,
                isObserver: (d.is_observer as boolean | null) ?? false,
                logoUrl: (d.logo_url as string | null) ?? null,
                ...seatGroupFromRow(d),
              }))
            : [],
          gslQueue: sid ? bySession(queues, sid).filter((q) => q.list_type === 'gsl').map((q) => q.country as string) : [],
          caucusQueue: sid ? bySession(queues, sid).filter((q) => q.list_type === 'caucus').map((q) => q.country as string) : [],
          documents: sid
            ? bySession(documents, sid).map((d) => ({
                type: d.type as string,
                status: d.status as string,
                docCode: (d.doc_code as string) ?? '',
                title: (d.title as string) ?? '',
                sponsors: (d.sponsors as string[] | null) ?? [],
                fileUrl: (d.file_url as string | null) ?? null,
                fileName: (d.file_name as string | null) ?? null,
                content: (d.content as string | null) ?? null,
                createdAt: (d.created_at as string | null) ?? null,
              }))
            : [],
          speechLogs,
          eventLogs,
          // The chair's own arithmetic (scoring.ts over this committee's config, blend
          // included), so the live wall, the organiser scoreboard and the chair's board agree.
          scores: sid && sRow
            ? sessionHeadlineScores(sRow, bySession(delegates, sid), bySession(sysMessages, sid), bySession(documents, sid), bySession(feedback, sid), { everPresent: everPresentBy.get(sid) ?? null })
                .map((x) => ({ country: x.country, total: x.headline }))
            : [],
          lastActivityAt,
          lastMessageAt,
          hasHistory,
          feedback: sid
            ? bySession(feedback, sid).map((f) => ({
                country: f.country as string,
                chairName: (f.chair_name as string) ?? '',
                content: (f.content as string) ?? '',
                createdAt: (f.created_at as string) ?? '',
                level: (f.level as string) ?? 'speech',
                factorScores: (f.factor_scores as Record<string, number> | null) ?? {},
                speechContext: (f.speech_context as string | null) ?? null,
                speechSeconds: (f.speech_seconds as number | null) ?? null,
                // Which caucus and when the speech was actually given, as opposed to
                // when the chair typed. LiveModals renders both when present.
                speechTopic: (f.speech_topic as string | null) ?? null,
                spokenAt: (f.spoken_at as string | null) ?? null,
              }))
            : [],
        };
      });

      setRows(assembled);
      setLoadError(failures.length > 0
        ? `Partly loaded: ${failures.join(', ')} could not be read. Those figures may be wrong.`
        : null);
      setLastRefreshed(Date.now());
    } catch (e) {
      // A thrown request (network down, aborted fetch) is a failed load, not an
      // empty floor. Same rule: say so, and don't stamp a fresh timestamp.
      setLoadError(friendlyError(e, "Couldn't refresh the floor. Please refresh the page."));
    } finally {
      loadingRef.current = false;
      setRefreshing(false);
    }
  }, [conference?.id, authUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Broadcasts this conference has sent. Kept out of loadAll so a broadcast
  // send/withdraw can refresh just this slice without re-fetching every
  // session table. `expires_at` is the natural horizon: a broadcast past it is
  // no longer on any dais, so the log stops at the ones that still matter plus
  // a short tail of history.
  const loadBroadcasts = useCallback(async () => {
    if (!conference || !authUserId) return;
    const authed = await getFreshAuthedClient();
    if (!authed) return;
    // Press releases (source 'press') share the table and are not the organisers' sends:
    // they are left out IN THE QUERY, so a busy press corps can never push the organisers'
    // own broadcasts past the 120-row limit. '*' because an older database had no `source`
    // column; that answer (42703) is read again without the filter.
    const base = () => authed
      .from('session_broadcasts')
      .select('*')
      .eq('conference_id', conference.id);
    let { data, error } = await base()
      .or('source.is.null,source.eq.organiser')
      .order('created_at', { ascending: false })
      .limit(120);
    if (error && (error.code === '42703' || /source/i.test(error.message ?? ''))) {
      ({ data, error } = await base().order('created_at', { ascending: false }).limit(120));
    }
    if (error) return;
    setBroadcasts(((data ?? []) as Record<string, unknown>[]).filter((r) => r.source !== 'press').map(mapBroadcastRow));
  }, [conference?.id, authUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Initial load + 10s polling (kept simple + robust for N committees, no per-committee channels).
  // Paused while the tab is hidden: a background tab's timers (the token
  // refresh included) are throttled, so a hidden poll is what ran into an
  // expired token. Back on screen, the session is refreshed FIRST and the floor
  // is read straight away.
  useEffect(() => {
    let alive = true;
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    const tick = () => { if (visible()) { void loadAll(); void loadBroadcasts(); } };
    tick();
    const poll = setInterval(tick, 10_000);
    const onVis = () => {
      if (!visible()) return;
      void refreshSessionNow().then(() => { if (alive) tick(); });
    };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
  }, [loadAll, loadBroadcasts]);


  // Lazy, once-per-visit load of the conference scoreboard, triggered the first
  // time an organiser opens a Points view.
  const conferenceId = conference?.id;
  //
  // THE IN-FLIGHT LATCH IS A REF, AND THAT IS NOT A STYLE CHOICE.
  //
  // This effect used to guard on `scoreboardLoading` and ALSO list it as a
  // dependency, which deadlocked the modal on its spinner every single time it
  // was opened — verified on the real page, not reasoned about:
  //
  //   1. the effect passes its guard and calls `setScoreboardLoading(true)`;
  //   2. that state IS a dependency, so React tears the effect down and runs it
  //      again — and the teardown sets `cancelled = true` on the fetch that was
  //      started one line earlier;
  //   3. the new pass bails on the very flag it just set;
  //   4. the fetch resolves into the cancelled closure, so neither
  //      `setScoreboard` nor `setScoreboardLoading(false)` ever runs.
  //
  // A ref cannot re-trigger the effect, so the latch and the render state stop
  // fighting. `scoreboardFor` is no longer cancellable either: the payload is
  // the WHOLE conference, so switching committees mid-load must keep the same
  // request rather than abandon it and re-latch.
  const scoreboardReq = useRef(false);
  // BOTH doors open the same payload. A committee's Points view and a single
  // delegation's card are two views of one `ConferenceScoreboard`, so whichever
  // is opened first pays for the load and the other is instant. The allocation
  // index rides along on the same latch for the same reason — the delegate card
  // needs both halves, and two latches would mean two ways to be half-loaded.
  // ONE door now (23 Sep 2026): the committee scoreboard and the recap's
  // Scoreboard / History / Documents tabs read the session itself through
  // `useSessionCommittee`, like the chair's console. Only the delegate card still
  // needs the whole-conference payload (it resolves the people behind a seat).
  const wantsScoreboard = !!delegateFor;
  useEffect(() => {
    if (scoreboardReq.current || !wantsScoreboard || !conferenceId || !authUserId) return;
    scoreboardReq.current = true;
    setScoreboardLoading(true);
    void (async () => {
      const authed = await getFreshAuthedClient();
      if (!authed) {
        scoreboardReq.current = false;
        setScoreboardError('Your session has expired. Please sign in again.');
        setScoreboardLoading(false);
        return;
      }
      try {
        // `loadAllocationIndex` never throws — it logs and returns an empty
        // index — so a failure to resolve WHO holds a delegation can never take
        // the performance figures down with it.
        const [result, allocIndex] = await Promise.all([
          loadConferenceScoreboard(authed, conferenceId),
          loadAllocationIndex(authed, conferenceId),
        ]);
        setScoreboard(result);
        setAllocations(allocIndex);
        setScoreboardError('');
      } catch (err) {
        console.error('[LiveStatusPage] scoreboard load failed:', err);
        // Unlatch, so the next Points click retries instead of being stuck with
        // a permanent error message.
        scoreboardReq.current = false;
        setScoreboardError("Couldn't load the scoreboard for this committee.");
      } finally {
        setScoreboardLoading(false);
      }
    })();
  }, [wantsScoreboard, conferenceId, authUserId]);

  // ── Derived ──
  const recapData = recapFor ? rows?.find((r) => r.conf.id === recapFor) ?? null : null;
  const rosterData = rosterFor ? rows?.find((r) => r.conf.id === rosterFor) ?? null : null;
  const scoreboardData = scoreboardFor ? rows?.find((r) => r.conf.id === scoreboardFor) ?? null : null;
  const delegateData = delegateFor ? rows?.find((r) => r.conf.id === delegateFor.confId) ?? null : null;
  const broadcastData = broadcastFor ? rows?.find((r) => r.conf.id === broadcastFor) ?? null : null;

  // Stable identity: `rows ?? []` minted a fresh array on every tick while the
  // page was still loading, which would re-run every memo hanging off it.
  const allRows = useMemo(() => rows ?? [], [rows]);

  // ── The STATUS axis, floor-wide ──
  //
  // ONE wall clock for the whole page, from the shared external store in
  // PhaseVariants. It replaces the page's own `setInterval(setTick)` (one timer
  // saved) and, more importantly, it is the SAME instant every card, every
  // count, the filter and the sort order are computed from — so a room can
  // never be sorted as stalled while its card still says idle.
  const now = useNowTick(true);
  const statusOf = useMemo(() => {
    const m = new Map<string, RoomStatus>();
    for (const r of allRows) m.set(r.conf.id, roomStatus(r, now));
    return m;
  }, [allRows, now]);

  const counts = useMemo(() => {
    const c: Record<RoomStatus, number> = {
      live: 0, idle: 0, stalled: 0, suspended: 0, 'not-started': 0, ended: 0,
    };
    for (const r of allRows) c[statusOf.get(r.conf.id) ?? 'not-started'] += 1;
    return c;
  }, [allRows, statusOf]);

  const needsAttention = useMemo(
    () => allRows.filter((r) => {
      const st = statusOf.get(r.conf.id);
      return st === 'stalled' || st === 'suspended' || cardWarnings(r, now).length > 0;
    }).length,
    [allRows, statusOf, now],
  );

  // Acronym-over-full-name, resolved for the whole conference in one pass:
  // an acronym two committees would share is dropped for both, so this cannot
  // be done a card at a time.
  const identities = useMemo(() => committeeIdentities(allRows), [allRows]);

  const onFloor = counts.live + counts.idle + counts.stalled;
  const presentTotal = allRows.reduce((sum, r) => sum + presence(r).present, 0);

  // EVERY COMMITTEE, ALWAYS — re-ordered, never reduced.
  //
  // There is no filter left to hide one behind. The status filter bar that used
  // to sit above the floor overview is gone on the owner's instruction, and with
  // it the only way this grid could ever omit a room: picking "Live" off it hid
  // every never-opened committee, which is exactly the disappearance the owner
  // asked to be fixed. The query itself has never filtered — it is
  // `conference_committees` where `conference_id` matches, with no other
  // predicate — so with the bar gone `visibleRows` is provably `allRows`.
  //
  // `.order('name')` is still what the query asks the database for, because it
  // is the only stable base ordering, but the grid is re-sorted here so the
  // rooms that need feet are the ones at the top.
  const visibleRows = useMemo(() => sortByUrgency(allRows, now), [allRows, now]);

  const secondsAgo = lastRefreshed ? Math.max(0, Math.floor((now - lastRefreshed) / 1000)) : null;

  // Only a committee with a linked session (and not already adjourned for good)
  // has a `committees.id` to address, so those are the only broadcast targets.
  // Memoised: the composer diffs this list to fold in committees that come
  // online while it is open, so a fresh array on every 1s tick would churn.
  const targets = useMemo(() => broadcastTargets(allRows), [allRows]);

  // A SCOPED broadcast is the same composer with a one-entry target list — not a
  // second composer. `broadcastTargets` already drops committees with no session
  // and committees that have been gavelled out, so a scoped list can legitimately
  // come back empty; the composer is then not opened at all (see `canBroadcast`
  // on the card's modal).
  const composerTargets = useMemo(
    () => (broadcastData ? targets.filter((t) => t.confCommitteeId === broadcastData.conf.id) : targets),
    [targets, broadcastData],
  );
  const broadcastGroups = useMemo(() => groupBroadcasts(broadcasts).slice(0, 5), [broadcasts]);

  // Each room by session id, so a due Pause / End can say whether it took (owner,
  // 23 Oct 2026: it only happens on the Moderator's device if one is open).
  const broadcastRooms = useMemo(() => {
    const map = new Map<string, BroadcastRoomState>();
    for (const r of rows ?? []) {
      if (!r.session) continue;
      map.set(r.session.id, {
        label: r.conf.abbreviation?.trim() || r.conf.name,
        suspendedAt: r.session.suspendedAt,
        endedAt: r.session.endedAt,
        updatedAt: r.session.updatedAt,
      });
    }
    return map;
  }, [rows]);

  async function handleApplyNow(g: BroadcastGroup, ids: string[]) {
    setBroadcastBusyKey(g.key);
    clearErr('live');
    const err = await applyDueBroadcast(ids);
    setBroadcastBusyKey(null);
    if (err) { notifyErr(err, 'live'); return; }
    await loadAll();
  }

  async function handleWithdraw(g: BroadcastGroup) {
    setBroadcastBusyKey(g.key);
    clearErr('live');
    const err = await deleteBroadcastGroup(g.ids);
    setBroadcastBusyKey(null);
    if (err) { notifyErr(err, 'live'); return; }
    await loadBroadcasts();
  }

  return (
    <div className="px-6 md:px-10 py-8 max-w-6xl" style={{ fontFamily: OUTFIT }}>
      {/* Header */}
      <div className="flex items-end justify-between gap-4 mb-6 flex-wrap">
        <div>
          <Eyebrow>Live status</Eyebrow>
          <h1 className="font-black" style={{ color: NEU.ink, fontFamily: OUTFIT, fontSize: 'clamp(32px, 3.4vw, 42px)', letterSpacing: '-0.025em', lineHeight: 1.05, marginTop: 4 }}>
            Committee <GoldWord>Floor</GoldWord>
          </h1>
        </div>
        <div className="flex items-center gap-x-3 gap-y-2 flex-wrap min-w-0">
          {secondsAgo !== null && (
            <span style={{ color: SOFT, fontFamily: OUTFIT, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
              {loadError ? `Last good refresh ${secondsAgo}s ago` : `Refreshed ${secondsAgo}s ago`}
            </span>
          )}
          <button
            onClick={loadAll}
            disabled={refreshing}
            onMouseEnter={() => setRefreshHover(true)}
            onMouseLeave={() => setRefreshHover(false)}
            className="inline-flex items-center gap-2 rounded-full px-5 text-[15px] font-bold focus:outline-none"
            style={{
              minHeight: 46,
              border: 'none', color: NEU.forest, backgroundColor: NEU.surface,
              fontFamily: OUTFIT,
              boxShadow: refreshHover && !refreshing ? NEU.outSmHover : NEU.outSm,
              opacity: refreshing ? 0.6 : 1, cursor: refreshing ? 'default' : 'pointer',
              transition: `box-shadow 200ms ${EASE}`,
            }}
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
          {hasPress && conference && (
            <a
              href={`/conferences/${conference.slug}/press`}
              target="_blank"
              rel="noopener noreferrer"
              onMouseEnter={() => setPressHover(true)}
              onMouseLeave={() => setPressHover(false)}
              className="inline-flex items-center gap-2 rounded-full px-5 text-[15px] font-bold focus:outline-none"
              style={{
                minHeight: 46,
                color: NEU.forest, backgroundColor: NEU.surface, textDecoration: 'none',
                fontFamily: OUTFIT,
                boxShadow: pressHover ? NEU.outSmHover : NEU.outSm,
                transition: `box-shadow 200ms ${EASE}`,
              }}
              title="Open the Press Desk in a new tab"
            >
              <Newspaper size={17} strokeWidth={1.75} aria-hidden />
              Press Desk
            </a>
          )}
          {/* Broadcast — writes session_broadcasts rows, one per targeted
              committee. Nothing here suspends or ends a session itself. */}
          <button
            onClick={() => setComposerOpen(true)}
            onMouseEnter={() => setBroadcastHover(true)}
            onMouseLeave={() => setBroadcastHover(false)}
            className="inline-flex items-center gap-2 rounded-full px-5 text-[15px] font-bold focus:outline-none"
            style={{
              minHeight: 46,
              border: 'none', color: NEU.gold,
              background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
              fontFamily: OUTFIT,
              boxShadow: broadcastHover
                ? `0 6px 16px color-mix(in srgb, ${NEU_GRADIENTS.forest[0]} 40%, transparent), ${NEU.outSmHover}`
                : `0 4px 10px color-mix(in srgb, ${NEU_GRADIENTS.forest[0]} 30%, transparent), ${NEU.outSm}`,
              transform: broadcastHover ? 'translateY(-2px)' : 'translateY(0)',
              cursor: 'pointer',
              transition: `box-shadow 220ms ${EASE}, transform 200ms ${EASE}`,
            }}
            title="Send a message to every committee on the floor"
          >
            <Megaphone size={17} />
            Broadcast
          </button>
        </div>
      </div>

      {/* Load failure — stated plainly. A live-ops surface must never present a
          failed read as a quiet, empty floor. */}
      {loadError && (
        <NeuInset className="flex items-start gap-2.5 mb-4" style={{ padding: '12px 14px', borderRadius: 14 }}>
          <PauseCircle size={15} style={{ color: AMBER_INK, flexShrink: 0, marginBlockStart: 1 }} />
          <div className="min-w-0">
            <p className="text-sm font-bold" style={{ color: NEU.ink, fontFamily: OUTFIT }}>{loadError}</p>
            <p className="text-[13px] mt-0.5" style={{ color: SOFT, fontFamily: OUTFIT }}>
              Retrying automatically every 10 seconds.
            </p>
          </div>
        </NeuInset>
      )}

      {/* THE FLOOR-WIDE TOTALS STRIP THAT SAT HERE IS GONE, on the owner's
          instruction: "remove the floor-wide totals strip at the top (all rooms
          / stalled / suspended counts) — the floor overview alone is enough".
          Those were the first three pills of `StatusFilterBar`, in that order.

          The floor overview below keeps the three counts worth keeping
          (committees, live now, need attention), and every room now appears in
          the grid unconditionally — see `visibleRows`. */}

      {/* Summary strip — floor overview + live counts */}
      <NeuCard
        className="mb-7 flex items-center justify-between gap-6 flex-wrap relative overflow-hidden"
        style={{ padding: '20px 24px' }}
      >
        {/* Gold accent rail — a small hit of colour on the left edge */}
        <span
          className="absolute left-0 top-0 bottom-0"
          style={{ width: 5, background: `linear-gradient(180deg, ${NEU.gold}, ${NEU.deepGold})`, boxShadow: `2px 0 6px color-mix(in srgb, ${NEU.deepGold} 27%, transparent)` }}
        />
        <div className="flex items-center gap-4 min-w-0" style={{ paddingLeft: 8 }}>
          <span className="relative inline-flex flex-shrink-0">
            <NeuIconDisc gradient={NEU_GRADIENTS.forest} emoji="Satellite antenna" icon={Radio} size={58} />
            {counts.live > 0 && (
              <span
                className="absolute rounded-full animate-pulse"
                style={{ top: 0, right: 0, width: 13, height: 13, backgroundColor: NEU.green, boxShadow: `0 0 0 3px ${NEU.surface}, 0 0 0 5px color-mix(in srgb, ${NEU.green} 20%, transparent)` }}
              />
            )}
          </span>
          <div className="min-w-0">
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, letterSpacing: '0.1em', color: NEU.forest }}>
              {conference?.acronym ?? '…'} · FLOOR OVERVIEW
            </p>
            {/* The headline now reports the STATUS axis. "Committees are in
                session" used to be true of any room whose phase had ever left
                pre-session, including one abandoned three hours earlier. */}
            <p className="font-black" style={{ color: needsAttention > 0 ? RED : counts.live > 0 ? NEU.forest : NEU.ink, fontFamily: OUTFIT, fontSize: 26, lineHeight: 1.12, marginTop: 3 }}>
              {needsAttention > 0
                ? `${needsAttention} room${needsAttention === 1 ? '' : 's'} need${needsAttention === 1 ? 's' : ''} attention`
                : counts.live > 0
                  ? `${counts.live} committee${counts.live === 1 ? '' : 's'} running normally`
                  : 'All quiet on the floor'}
            </p>
            <p style={{ color: SOFT, fontFamily: OUTFIT, fontSize: 14.5, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
              {onFloor > 0
                ? `${onFloor} room${onFloor === 1 ? '' : 's'} open${presentTotal > 0 ? ` · ${presentTotal} delegate${presentTotal === 1 ? '' : 's'} present` : ''}`
                : 'No committee has been opened yet'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6 flex-wrap">
          {/* "Chairs joined" is gone. It summed `chair_names` across the whole
              conference — a number that names no room and moves for reasons an
              organiser cannot act on. Attention needed replaces it. */}
          {[
            { value: rows?.length ?? 0, label: 'COMMITTEES', color: NEU.ink },
            { value: counts.live, label: 'LIVE NOW', color: counts.live > 0 ? NEU.green : SOFT },
            { value: needsAttention, label: 'NEED ATTENTION', color: needsAttention > 0 ? RED : SOFT },
          ].map((s) => (
            <NeuInset key={s.label} className="text-center" style={{ padding: '12px 20px', borderRadius: 16, minWidth: 112 }}>
              <p style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 36, color: s.color, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{s.value}</p>
              <p style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', color: SOFT, marginTop: 6 }}>{s.label}</p>
            </NeuInset>
          ))}
        </div>
      </NeuCard>

      {/* What the secretariat has already sent to the floor */}
      <RecentBroadcasts
        groups={broadcastGroups}
        rooms={broadcastRooms}
        onApplyNow={(g, ids) => { void handleApplyNow(g, ids); }}
        onDelete={(g) => { void handleWithdraw(g); }}
        busyKey={broadcastBusyKey}
      />

      {/* Grid */}
      {rows === null && loadError ? (
        /* First load failed outright: there is no floor to draw. A shimmering
           skeleton here would read as "still loading" forever, which is the same
           lie as an empty floor stamped with a fresh refresh time. */
        <NeuCard style={{ padding: 40, textAlign: 'center' }}>
          <Emoji3D name="Satellite antenna" size={34} fallback={Radio} fallbackColor={SOFT} style={{ opacity: 0.9 }} />
          <p className="text-sm font-bold mt-3 mb-1" style={{ color: NEU.ink, fontFamily: OUTFIT }}>
            The floor could not be loaded
          </p>
          <p className="text-xs" style={{ color: SOFT, fontFamily: OUTFIT }}>
            Nothing is being hidden. This page has never had a successful read this session.
          </p>
        </NeuCard>
      ) : rows === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="rounded-[22px] animate-pulse" style={{ height: 320, backgroundColor: NEU.surface, boxShadow: NEU.out }} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <NeuCard style={{ padding: 40, textAlign: 'center' }}>
          <p className="text-sm font-bold mb-1" style={{ color: NEU.ink, fontFamily: OUTFIT }}>No committees yet</p>
          <Link
            href={conference ? `/manage/${conference.slug}/committees` : '#'}
            className="text-sm font-bold transition-colors"
            style={{ color: NEU.forest, fontFamily: OUTFIT, textDecoration: 'underline', textUnderlineOffset: 3 }}
          >
            Create them in Committees
          </Link>
        </NeuCard>
      ) : (
        // There is no "nothing matches your filter" state any more, because
        // there is no filter. `rows.length === 0` above is now the only empty
        // case, and it means the conference genuinely has no committees.
        <>
          {/* ONE card for every state.
              `items-stretch` + a `flex-1` band inside the card is the pattern
              from `committees/page.tsx:1568, 1587`. Without the `flex-1` the
              grid still stretches every card to the tallest in its row, but no
              child claims the surplus and it all pools at the bottom as a dead
              band — which is exactly what this page was doing. */}
          {/* The row gap and the top padding are BOTH sized past the emblem's
              overhang (22px, `CommitteeCard`'s LOGO_OVERHANG). The emblem sits
              outside its card's top edge, so without the top padding the first
              row's marks would be cut by the page, and without the wider row
              gap a mark would land on the card above it in the same column. */}
          <div
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 items-stretch"
            style={{ columnGap: 20, rowGap: 40, paddingBlockStart: 26 }}
          >
            {visibleRows.map((r) => (
              <CommitteeCard
                key={r.conf.id}
                data={r}
                identity={identities.get(r.conf.id)!}
                now={now}
                onOpen={(d) => { setRecapDocFilter('all'); setRecapFor(d.conf.id); }}
                onOpenRoster={(d) => setRosterFor(d.conf.id)}
                onOpenScoreboard={(d) => setScoreboardFor(d.conf.id)}
                onOpenDocuments={(d, type) => { setRecapDocFilter(type); setRecapFor(d.conf.id); }}
                onOpenDelegate={(d, country) => setDelegateFor({ confId: d.conf.id, country })}
                seatArt={seatArt}
              />
            ))}
          </div>
          <GridFootnote />
        </>
      )}

      {/* Modals */}
      {recapData && conference && (
        <RecapModal
          // Keyed on the committee AND on the section it was asked to open,
          // because the jump-to-documents scroll is a mount effect: without the
          // key, clicking a DR chip while the same room's recap is already open
          // would set the filter but leave the reader at the top.
          key={`${recapData.conf.id}:${recapDocFilter}`}
          data={recapData}
          initialDocFilter={recapDocFilter}
          conferenceSlug={conference.slug}
          // The Awards tab names the slate's state from the conference's config
          // and ceremony stamp; it loads the committee's own rows on open.
          awardsConfig={getAwardsConfig(conference.awards_config)}
          awardsPublishedAt={conference.awards_published_at}
          conferenceEndDate={conference.end_date}
          // The recap's Scoreboard, History and Documents tabs read the session
          // itself (useSessionCommittee), exactly the way the chair's console does.
          onClose={() => setRecapFor(null)}
          // The caucus clock, ballot breakdown and unmod countdown moved OFF the
          // card (four card shapes were the cause of the height chaos) and into
          // the detail view, where a caller has already chosen one room.
          floorDetail={<FloorDetail data={recapData} />}
          onOpenScoreboard={(d) => { setRecapFor(null); setScoreboardFor(d.conf.id); }}
          // A room with no session (or one already gavelled out) has nothing to
          // address, so the affordance is absent rather than dead.
          onBroadcast={targets.some((t) => t.confCommitteeId === recapData.conf.id)
            ? (d) => { setRecapFor(null); setBroadcastFor(d.conf.id); }
            : null}
        />
      )}
      {rosterData && <RosterModal data={rosterData} onClose={() => setRosterFor(null)} />}
      {/* Both modals are siblings of the card grid, so they sit outside the
          provider each card mounts. Without their own they would resolve a
          seat's art differently from the room it is reporting on, which
          sessionFlags.ts forbids. Same roster, same merge, one answer. */}
      {scoreboardData && conference && (
        <SeatArtProvider delegates={mergedSeatRoster(scoreboardData.delegates, seatArt, scoreboardData.conf.id)}>
          <CommitteeScoreboardModal
            data={scoreboardData}
            onClose={() => setScoreboardFor(null)}
          />
        </SeatArtProvider>
      )}
      {/* ONE delegation, opened from a flag in a card's queue strip. Shares the
          scoreboard payload the committee Points view uses, plus the allocation
          index that resolves the delegation to the person (or, under double
          delegation, the two people) actually representing it. */}
      {delegateData && (
        <SeatArtProvider delegates={mergedSeatRoster(delegateData.delegates, seatArt, delegateData.conf.id)}>
          <DelegateCardModal
            data={delegateData}
            country={delegateFor!.country}
            scoreboard={scoreboard}
            allocations={allocations}
            loading={scoreboardLoading}
            error={scoreboardError}
            onClose={() => setDelegateFor(null)}
          />
        </SeatArtProvider>
      )}
      {/* SCOPED broadcast — the same composer, handed a one-committee target
          list. `session_broadcasts` has zero production rows, so this path was
          exercised end to end rather than assumed to work. */}
      {broadcastData && conference && (
        <BroadcastComposer
          conferenceId={conference.id}
          conferenceLabel={conference.acronym ?? conference.full_name}
          createdBy={authSession?.user?.id ?? null}
          targets={composerTargets}
          onClose={() => setBroadcastFor(null)}
          onSent={() => { void loadBroadcasts(); }}
        />
      )}
      {composerOpen && conference && (
        <BroadcastComposer
          conferenceId={conference.id}
          conferenceLabel={conference.acronym ?? conference.full_name}
          createdBy={authSession?.user?.id ?? null}
          targets={targets}
          onClose={() => setComposerOpen(false)}
          onSent={() => { void loadBroadcasts(); }}
        />
      )}
    </div>
  );
}
