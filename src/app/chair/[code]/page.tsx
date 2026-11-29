'use client';
import Loader from '@/components/Loader';
import { openAuth } from '@/lib/authModal';
import { use, useEffect, useState, useRef, useCallback, useMemo, Suspense } from 'react';
import Portal from '@/components/Portal';
import { anchorBox } from '@/components/voting/anchorPosition';
import { useT, useLanguage } from '@/contexts/LanguageContext';
import FitToScreen from '@/components/FitToScreen';
import CommitteeIdentityBadge, { emblemMonogram } from '@/components/CommitteeIdentityBadge';
import SeatAddField from '@/components/SeatAddField';
import SeatAddPopout from '@/components/chairConsole/SeatAddPopout';
import { rememberRemovedSeat } from '@/lib/removedSeats';
import ModeratorCodeButton from '@/components/chairConsole/ModeratorCodeButton';
import CommenterGavelSwitch from '@/components/chairConsole/CommenterGavelSwitch';
import RollCallDialog from '@/components/chairConsole/RollCallDialog';
import { TopBarTab, TopBarDivider, TopBarIconButton, TOP_BAR_ROW_PX, useTopBarTwoRows } from '@/components/ChairTopBar';
import SpeakerControls, { SpeakerClock, FloorControlButton, POPOVER_TONES, SPEAKER_TONES, type ControlLock } from '@/components/SpeakerControls';
import { moderatorNameOf, notifyCommenterOnly } from '@/lib/commenterNotice';
import { notifyDelegationAbsent } from '@/lib/absentNotice';
import DraggablePopover from '@/components/DraggablePopover';
import SpeakerStrip, { type StripHeader } from '@/components/SpeakerStrip';
import FloorModeHeader from '@/components/FloorModeHeader';
import CommenterFloor from '@/components/CommenterFloor';
import CommenterClock from '@/components/CommenterClock';
import CaucusProposer from '@/components/CaucusProposer';
import { clampGavelSeconds } from '@/lib/gavelSound';
import SessionCodePresenter from '@/components/SessionCodePresenter';
import { RollCallWithJoin } from '@/components/RollCallJoinPanel';
import FloorEmblemBackdrop from '@/components/FloorEmblemBackdrop';
import ConferencePromoDialog from '@/components/ConferencePromoDialog';
import { AlertTriangle, Ban, Check, ClockPlus, DoorOpen, FileSpreadsheet, FileText, Gavel, ListOrdered, Maximize2, MessageCircle, MessageSquareReply, Pause, Play, RotateCcw, Settings, Square, Timer, Trophy, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CaucusState, Committee, Delegate, DelegateStatus } from '@/lib/types';
import RollCallPanel, { FlagCircle } from '@/components/RollCallPanel';
import MotionsModal from '@/components/MotionsModal';
import MotionFlightNotice from '@/components/MotionFlightNotice';
import { logFloorSpeech, logTimedSpeech, cowTurnKey, floorSpeechSeconds, creditRoomOrderTour, logYield, cowFloorStartOf, cowHolderSecondsOf, logCowHolder } from '@/lib/floorSpeech';
import YieldPopover from '@/components/YieldPopover';
import DocumentsModal from '@/components/DocumentsModal';
import { getCountryByName, getCountryDisplayName, matchesCountryQuery, startsWithCountryQuery } from '@/lib/countries';
import { SeatArtProvider } from '@/components/SeatFlag';
import { NEU } from '@/components/neu';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { getCommitteeDisplayName, committeeDisplayName, deriveCommitteeAcronym, matchPresetEmblem } from '@/lib/presetNames';
import { SettingsPanel } from '@/components/SettingsPanel';
import ScoreboardPanel from '@/components/ScoreboardPanel';
import FeedbackLogPanel, { liveCaucus } from '@/components/FeedbackLogPanel';
import CowDelegationBoard from '@/components/CowDelegationBoard';
import SeatName from '@/components/SeatName';
import { useSettingsStore, stripNonHydratedSettings } from '@/lib/settingsStore';
import { useAuth } from '@/components/AuthProvider';
import { useSessionAccess } from '@/lib/useSessionAccess';
import { SECRETARIAT_VIEW_PARAM } from '@/lib/secretariatView';
import type { ConferenceAccess } from '@/lib/conferenceAccess';
import { useChairAwards } from '@/lib/sessionAwardsLink';
import { supabase } from '@/lib/supabase';
import ChatPanel from '@/components/ChatPanel';
import ChatDialog from '@/components/chat/ChatDialog';
import ChatDisabledNotice from '@/components/ChatDisabledNotice';
import { getCommitteeFlags } from '@/lib/committeeFlags';
import { chatUnreadTotal, mergeMessagesById, chatConvKeyForMessage, buildChatConversations } from '@/lib/chatConversations';
import { isViewingChatConversation } from '@/lib/chatViewing';
import { loadChatReadCounts, saveChatReadCounts } from '@/lib/chatReadKey';
import { loadSeenBroadcasts, markBroadcastSeen, useBroadcastHistory } from '@/lib/broadcastHistory';
import { withBroadcastMessages, secretariatUnread, broadcastCardTitle, BROADCAST_MESSAGE_PREFIX, SECRETARIAT_READ_KEY } from '@/lib/broadcastMessages';
import ChairSidebarShell from '@/components/ChairSidebarShell';
import SidebarFlagRail from '@/components/SidebarFlagRail';
import FloorBarExtent from '@/components/FloorBarExtent';
import { loadSidebarWidth, saveSidebarWidth, loadSidebarCollapsed, saveSidebarCollapsed, consoleLayoutWidth } from '@/lib/sidebarWidth';
import { startSessionSync, rowFields, withCurrentSpeaker, withLists, ALL_SYNC_SLICES, COALESCE_MS, type ConnectionState, type SessionSync, type FetchMeta } from '@/lib/sessionSync';
import { OFFLINE_RESILIENCE, createPendingSliceGuard, PENDING_RECHECK_MS } from '@/lib/offlineResilience';
import { dropParkedWrites, hasOfflineWrites } from '@/lib/writeStatus';
import { endModeratedCaucusIfAnchorUnchanged } from '@/lib/caucusExpiryWrite';
import {
  interruptedGslSpeaker, returnSpeakerToGslFront, holdInterruptedGslSpeaker, heldFloorFor, releaseHeldFloor,
  settleHeldFloors, heldFloorsCheckKey, HELD_FLOOR_SETTLE_DELAY_MS,
} from '@/lib/gslFloorReturn';
import ConnectionPill from '@/components/ConnectionPill';
import TutorialOverlay from '@/components/TutorialOverlay';
import { useAgendaPicker } from '@/components/AgendaPicker';
import { useSettingsSync } from '@/lib/useSettingsSync';
import { loadVoteStates, isVoteOpen, setVotingPhase } from '@/lib/voteState';
import { roomKeptUntil, formatKeptUntil, canReopenEndedRoom, ENDED_KEEP_HOURS } from '@/lib/roomRetention';
import { useConferenceRoomEndsAt } from '@/lib/conferenceRoomWindow';
import { votingTabAliveRecently } from '@/lib/votingPhaseUnload';
import { VotingInProgressCard } from '@/components/VotingInProgressCard';
import { useGavelCue, type GavelCue } from '@/lib/useGavelCue';
import NotificationStack, { type NotificationExtra } from '@/components/notifications/NotificationStack';
import GlassToast from '@/components/notifications/GlassToast';
import GavelDeviceBanner from '@/components/GavelDeviceBanner';
import ChairDeviceKickModal from '@/components/ChairDeviceKickModal';
import { useChairDeviceLock } from '@/lib/useChairDeviceLock';
import { gslNudgeTopic, GSL_NUDGE_EVENT } from '@/lib/gslRequestNudge';
import { caucusIdentityKey } from '@/lib/caucusIdentity';
import { withRoomOrderQueue, isRoomOrderCaucus, roomOrderSize } from '@/lib/roomOrderQueue';
import { getGavelDeviceId, deriveGavelRole, markResumeClaim, clearResumeClaim, resumeClaimIsMine } from '@/lib/gavelDevice';
import {
  notify,
  dismiss as dismissNotification,
  hasNotification,
  setNotificationsSuppressed,
  notifyKey,
  NOTIFY_TTL,
} from '@/lib/sessionNotifications';
import {
  getCommitteeByCodeResult,
  getCommitteeByCodeWithRetry,
  logEvent,
  setPhase as setPhaseInDB,
  setDelegateStatus as setDelegateStatusInDB,
  setDelegateStatusesBulk as setDelegateStatusesBulkInDB,
  addToSpeakersList as addToSpeakersListInDB,
  removeFromSpeakersList as removeFromSpeakersListInDB,
  addToCaucusList as addToCaucusListInDB,
  removeFromCaucusList as removeFromCaucusListInDB,
  clearCaucusList as clearCaucusListInDB,
  reorderSpeakersList as reorderSpeakersListInDB,
  nextSpeaker as nextSpeakerInDB,
  syncSpeakerTime as syncSpeakerTimeInDB,
  startSpeakerTimer as startSpeakerTimerInDB,
  stopSpeakerTimer as stopSpeakerTimerInDB,
  updateCaucus as updateCaucusInDB,
  updateCaucusIfUnchanged as updateCaucusIfUnchangedInDB,
  stopSpeakerAtZeroIfUnchanged as stopSpeakerAtZeroIfUnchangedInDB,
  clearCurrentSpeakerIfUnchanged,
  caucusRemainingNow,
  speakerRemainingNow,
  anchorCaucusClock,
  moderatedCaucusRemainingNow,
  CAUCUS_PAUSED_SPENT_BELOW,
  caucusQueueCapacity,
  capSpeakerSlot,
  approveJoinRequest,
  denyJoinRequest,
  approveGslRequest,
  denyGslRequest,
  resumeSession as resumeSessionInDB,
  claimResumeSession as claimResumeSessionInDB,
  startResumeRollCall as startResumeRollCallInDB,
  releaseResumeClaim as releaseResumeClaimInDB,
  takeOverResumeClaim as takeOverResumeClaimInDB,
  removePendingMotion as removePendingMotionInDB,
  updateSpeakerTimeLimit,
  updateCommitteeTopicInDB,
  COMMITTEE_TOPIC_MAX,
  updateCommitteeHeadChairInDB,
  activeBroadcastsFrom,
  suspendDebate as suspendDebateInDB,
  endDebate as endDebateInDB,
  reopenEndedSession,
  setPhaseAndCaucus as setPhaseAndCaucusInDB,
  pauseSpeakerTimer as pauseSpeakerTimerInDB,
  grantSpeakerTime as grantSpeakerTimeInDB,
  phaseForCaucus,
  freezeCaucusForBreak,
  gslDedupeApplies,
  type SessionBroadcast,
  resumePendingRollCall,
  removeDelegate as removeDelegateInDB,
  takePendingRoomWrites,
  reissuePendingRoomWrites,
} from '@/lib/committeeService';
import { applyPendingRoomWrites, hasPendingRoomWrites, pendingRoomWriteCount } from '@/lib/pendingRoomWrites';
import { overlayPendingRollCall } from '@/lib/pendingRollCall';
import { serverNow, serverNowIso } from '@/lib/serverClock';
import SaveStatusToast from '@/components/notifications/SaveStatusToast';
import ClockSkewHint from '@/components/ClockSkewHint';

/** Below this console layout width (innerWidth x 820 / innerHeight) the sidebar starts folded. */
const SIDEBAR_AUTO_COLLAPSE_BELOW = 800;

/** Who holds the floor, as a stable key (delegate id, or the country for a Room-Order
 *  placeholder). Two different keys = the floor changed hands. */
const isChairAccessKind = (kind: ConferenceAccess['kind']) => kind === 'chair' || kind === 'organizer';

function speakerTurnKey(c: Committee | null | undefined): string | null {
  const s = c?.currentSpeaker;
  return s ? (s.delegateId || s.country || null) : null;
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function GavelLoader() {
  const t = useT();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ backgroundColor: '#EDE7D8' }}>
      <Loader size={72} label={t('session_loading_label')} />
      <p className="text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] text-sm font-medium" style={{ fontFamily: "var(--font-brand), sans-serif" }}>{t('session_loading')}</p>
    </div>
  );
}

function abbreviateCommitteeName(name: string): string {
  return name
    .replace(/\bUN\s+Security\s+Council\b/gi, 'UNSC')
    .replace(/\bUN\s+General\s+Assembly\b/gi, 'UNGA')
    .replace(/\bUN\s+Human\s+Rights\s+Council\b/gi, 'UNHRC')
    .replace(/United Nations Security Council/gi, 'UNSC')
    .replace(/Security Council/gi, 'UNSC')
    .replace(/United Nations General Assembly/gi, 'UNGA')
    .replace(/General Assembly/gi, 'UNGA')
    .replace(/United Nations Human Rights Council/gi, 'UNHRC')
    .replace(/Human Rights Council/gi, 'HRC')
    .replace(/^UN\s+/i, '');
}

/** The floor speaker's name (GSL and moderated caucus): a long seat, e.g. a crisis character,
 *  is the short form at the floor size with the full name smaller beneath, wrapping, never
 *  cut (src/components/SeatName.tsx). The split form eats the h1's own 8px margins (a tighter
 *  line height and -4px) so the floor still fits 1280x800 with no overflow. Presentation only. */
function FloorSeatName({ name }: { name: string }) {
  return <SeatName name={name} max={24} block align="center" subScale={0.5} splitStyle={{ lineHeight: 1.02, marginBlock: -4 }} subStyle={{ fontWeight: 600, opacity: 0.78, marginTop: 3, lineHeight: 1.12 }} />;
}

type CommitteeSetter = React.Dispatch<React.SetStateAction<Committee | null>>;
/** The floating floor panels. Independent: several may be open at once. `yield` (Oct 2026)
 *  is the GSL Yield panel (src/components/YieldPopover.tsx). */
type FloorPopover = 'extraTime' | 'rightToReply' | 'yield';
type FloorPopovers = Record<FloorPopover, boolean>;

const localUpdateTime = { current: 0 };
// R-1: bumped by EVERY optimistic local write (updateLocal, structural or not). Timer ticks
// never call updateLocal (RULE 3), so ticks never move it. The session sync stamps its value
// on each refetch; a refetch that returns after a local write it predates is a snapshot from
// BEFORE the click, so it is not applied over the chair's own state (it is fetched again).
// Before this, a delegate's event within ~1 s of Next brought the previous speaker back and
// a second Next logged their speech twice.
const localWriteSeq = { current: 0 };

// How long a locally-written delegate status stays pinned against an incoming refetch before
// we hand control back to the DB row. Deliberately the same number as OPTIMISTIC_TTL_MS in
// RollCallPanel.tsx — both are the backstop for a status write that never lands, and a chair
// should not see the two surfaces give up at different moments.
const STATUS_PIN_TTL_MS = 8000;
// Item 6: how long after a moderated caucus ends a GSL-row removal press is ignored (the
// sidebar and strip have just swapped from the caucus queue to the GSL under the pointer).
const LIST_SWAP_GUARD_MS = 1500;

// ── Organiser broadcasts: per-device dismissal memory ─────────────────────────
// loadSeenBroadcasts / markBroadcastSeen live in src/lib/broadcastHistory.ts (same
// localStorage key as before). Dealing with a card also counts its Secretariat message in the
// Everyone chat as read (markBroadcastReadInChat below).

// An actionable broadcast whose `action_at` is already well in the past must NOT fire. The
// effect has either already happened (the committee is suspended/ended, and the guards below
// catch that) or the committee has deliberately been resumed since — and re-suspending, or
// worse re-ending, a committee that a chair brought back is destructive and unrecoverable.
// Inside this window we do fire, so a chair who loads the page moments after the deadline
// still gets the effect the organiser scheduled.
const BROADCAST_LATE_FIRE_GRACE_MS = 5 * 60 * 1000;
// Broadcast actions this DEVICE has already carried out, kept per room code across reloads
// (owner, 23 Oct 2026). The in-memory set alone forgot them on a reload, so a Moderator who
// reloaded inside the grace window paused or ended the room a second time, after a chair
// had already resumed it. Ids only, capped, every read and write guarded.
const FIRED_BROADCASTS_PREFIX = 'gavelling-broadcast-fired:';
const FIRED_BROADCASTS_MAX = 50;
function loadFiredBroadcasts(code: string): Set<string> {
  try {
    const raw = localStorage.getItem(FIRED_BROADCASTS_PREFIX + code.toUpperCase());
    const ids = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}
function saveFiredBroadcast(code: string, id: string, fired: boolean): void {
  try {
    const ids = [...loadFiredBroadcasts(code)].filter((x) => x !== id);
    if (fired) ids.push(id);
    localStorage.setItem(FIRED_BROADCASTS_PREFIX + code.toUpperCase(), JSON.stringify(ids.slice(-FIRED_BROADCASTS_MAX)));
  } catch { /* storage blocked: the in-memory set still dedupes this page load */ }
}
// setTimeout clamps anything past 2^31-1 ms to fire immediately. A broadcast scheduled
// further out than ~24 days is simply not armed on this mount; a later reload will arm it.
const MAX_TIMEOUT_MS = 2_147_483_647;

/** A one-off full resync (gavel handover, resume) with the R-1 local-write guard the session
 *  sync applies to every slice: `stale` is true when an optimistic local write happened
 *  while the fetch was in flight, so the snapshot predates the chair's own click and must not
 *  be merged over it. Callers still read server FACTS from it (is it suspended, who holds the
 *  latch) but hand the state merge to a forced catch-up instead. */
async function fetchCommitteeGuarded(code: string): Promise<{ fresh: Committee | null; stale: boolean }> {
  const seqAtStart = localWriteSeq.current;
  // STRICT read (owner, 23 Oct 2026): the lenient getCommitteeByCode turns a failed sub-query
  // into an empty list, and the gavel handover replaces the whole committee with the
  // snapshot, which blanked the roster, the lists or the chat. A failed read ('error', or a
  // 'not_found' we cannot act on) is no fresh data: callers fall back as they do on null.
  const r = await getCommitteeByCodeResult(code);
  // A Room Order tour's floor is its caucus JSONB (src/lib/roomOrderQueue.ts).
  const fresh = r.status === 'ok' ? withRoomOrderQueue(r.committee, { floor: true }) : null;
  return { fresh, stale: localWriteSeq.current !== seqAtStart };
}

function updateLocal(setCommittee: CommitteeSetter, updater: (c: Committee) => Committee, structural = false) {
  if (structural) localUpdateTime.current = Date.now();
  localWriteSeq.current++;
  setCommittee((prev) => prev ? updater(prev) : prev);
}

const COUNTRY_ACRONYMS: Record<string, string> = {
  'uk':   'United Kingdom',
  'us':   'United States',
  'usa':  'United States',
  'uae':  'United Arab Emirates',
  'drc':  'DR Congo',
  'roc':  'Taiwan',
  'rok':  'South Korea',
  'dprk': 'North Korea',
  'car':  'Central African Republic',
  'png':  'Papua New Guinea',
};

function resolveQuery(raw: string): string {
  const lower = raw.trim().toLowerCase();
  return COUNTRY_ACRONYMS[lower] ?? raw.trim();
}

// ── Add Speaker Input ─────────────────────────────────────────────────────────
// `showAbsent` (optional): absent delegates are offered too, tagged, but picking one never
// adds them and never changes their attendance (owner, 13 Oct 2026: attendance changes only
// through Roll Call). It raises the "This delegation is Absent" notice and leaves the field
// as it was, exactly like tapping their row in the sidebar. Without it (below quorum, where
// the add itself is a no-op) absent delegates stay out of the list.
//
// 16 Sep 2026 (owner): the quick-add chips and the + disc that led the field were removed
// again ("remove the suggested speakers and the plus button"). It is the plain search field:
// typeahead, Enter shortcut and the absent notice.
function AddSpeakerInput({ committee, onAdd, showAbsent = false }: { committee: Committee; onAdd: (id: string) => void; showAbsent?: boolean }) {
  const { language } = useLanguage();
  const t = useT();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const onList = new Set([
    ...committee.speakersList.map((s) => s.delegateId),
    ...(committee.currentSpeaker ? [committee.currentSpeaker.delegateId] : []),
  ]);
  const eligible = committee.delegates.filter(
    (d) => (d.status !== 'absent' || showAbsent) && d.id !== committee.currentSpeaker?.delegateId
  );
  const q = resolveQuery(query).toLowerCase();
  const matches = q
    ? eligible.filter((d) => startsWithCountryQuery(d.country, q, language))
        .concat(eligible.filter((d) => !startsWithCountryQuery(d.country, q, language) && matchesCountryQuery(d.country, q, language)))
    : [];
  const topNotOnList = matches.find((d) => !onList.has(d.id)) ?? null;
  const commit = (d: typeof topNotOnList) => {
    if (!d || onList.has(d.id)) return;
    // Absent: never added, attendance untouched, the field stays as it was.
    if (d.status === 'absent') { notifyDelegationAbsent(t, d.id); return; }
    onAdd(d.id); setQuery('');
  };
  return (
    <div className="relative" data-tutorial="speakers-input">
      <div className="flex items-center bg-[#FAF8F3] border border-[#DDD4C0] focus-within:border-[#1B3828] rounded-xl transition-colors">
        <input ref={inputRef} type="text" value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(topNotOnList); } if (e.key === 'Escape') setQuery(''); }}
          placeholder={t('gsl_add_to_list')} autoFocus
          className="flex-1 min-w-[7rem] bg-transparent px-4 py-2.5 text-[#1C1410] placeholder-[#9A8A78] focus:outline-none text-sm" />
        {topNotOnList && query && <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] px-2 max-w-[140px] leading-tight [overflow-wrap:anywhere] inline-flex items-start gap-1"><span aria-hidden>↵</span><SeatName name={getCountryDisplayName(topNotOnList.country, language)} max={16} /></span>}
      </div>
      {query && matches.length > 0 && (
        <div data-tutorial="speakers-autocomplete" className="absolute bottom-full left-0 right-0 mb-1 bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl overflow-hidden shadow-xl z-10 max-h-48 overflow-y-auto">
          {matches.slice(0, 6).map((d, i) => {
            const alreadyOnList = onList.has(d.id);
            if (alreadyOnList) {
              return (
                <div key={d.id} className="w-full flex items-center gap-3 px-4 py-2.5 opacity-40">
                  <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center">
                  <SeatCircleFlag country={d.country} size={20} decorative fallback="initials" />
                </span>
                  <SeatName name={getCountryDisplayName(d.country, language)} max={26} className="text-sm flex-1 text-[#9A8A78]" />
                  <span className="text-xs text-[#9A8A78]">{t('gsl_already_on_list')}</span>
                </div>
              );
            }
            const isFirst = d === topNotOnList;
            return (
              <button key={d.id} onMouseDown={(e) => { e.preventDefault(); commit(d); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-start transition-colors ${isFirst ? 'bg-[#1B3828]/20 text-[#1C1410]' : 'text-[#1C1410] hover:bg-[#DDD4C0]'}`}>
                <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center">
                  <SeatCircleFlag country={d.country} size={20} decorative fallback="initials" />
                </span>
                <SeatName name={getCountryDisplayName(d.country, language)} max={26} className="text-sm" />
                {d.status === 'absent' && <span className="text-[10px] text-[#B6871F] shrink-0">{t('rollcall_absent')}</span>}
                {isFirst && <span className="ms-auto text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))]">{t('gsl_enter_hint')}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Right of Reply country input — type-ahead, no dropdown ───────────────────
function RtrCountryInput({
  committee,
  value,
  onChange,
}: {
  committee: Committee;
  value: string;
  onChange: (v: string) => void;
}) {
  const { language } = useLanguage();
  const t = useT();
  const [query, setQuery] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const eligible = committee.delegates.filter((d) => d.status !== 'absent');
  const q = resolveQuery(query).toLowerCase();
  const matches = q
    ? eligible.filter((d) => startsWithCountryQuery(d.country, q, language))
        .concat(eligible.filter((d) => !startsWithCountryQuery(d.country, q, language) && matchesCountryQuery(d.country, q, language)))
    : [];
  const topMatch = matches[0] ?? null;
  const shown = matches.slice(0, 5);
  const listShown = !!query && shown.length > 0 && !value;

  // The suggestions render through Portal at fixed coordinates (UI RULE: never clipped). The
  // Right of Reply panel is `overflow-hidden`, so the old `absolute bottom-full` list was cut
  // off. Above the field by default (the panel usually sits low on the floor), flipped below
  // when there is no room, clamped inside #fit-root. z 48: over the floor panels (40 / 41),
  // under every dialog (50+). The panel can be dragged while the list is open, so the list
  // follows it on a rAF loop that runs ONLY while it is shown and sets state only on a change.
  const listRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  useEffect(() => {
    if (!listShown) return;
    let raf = 0;
    const tick = () => {
      const el = inputRef.current?.parentElement;
      if (el) {
        const box = anchorBox(el);
        const width = box.right - box.left;
        const h = listRef.current?.offsetHeight ?? shown.length * 34;
        const M = 8;
        const above = box.top - 4 - h;
        const top = above >= M ? above : Math.min(box.bottom + 4, box.viewH - h - M);
        const left = Math.min(Math.max(M, box.left), Math.max(M, box.viewW - width - M));
        setPos((p) => (p && p.left === left && p.top === top && p.width === width ? p : { left, top, width }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [listShown, shown.length]);

  return (
    <div className="relative flex-1">
      <div className="flex items-center bg-[#FAF8F3] border border-[#DDD4C0] focus-within:border-[#1B3828] rounded-xl transition-colors">
        <input
          ref={inputRef}
          type="text"
          value={query}
          autoFocus
          onChange={(e) => { setQuery(e.target.value); onChange(''); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (topMatch) { setQuery(topMatch.country); onChange(topMatch.country); }
            }
            if (e.key === 'Escape') { setQuery(''); onChange(''); }
          }}
          placeholder={language === 'ar' ? 'أدخل اسم الدولة...' : language === 'fr' ? 'Ajouter un pays...' : language === 'pt' ? 'Adicionar país...' : language === 'es' ? 'Agregar país...' : 'Type country...'}
          className="flex-1 bg-transparent px-3 py-1.5 text-[#1C1410] text-xs placeholder-[#9A8A78] focus:outline-none"
        />
        {topMatch && query && !value && query.toLowerCase() !== topMatch.country.toLowerCase() && (
          <span className="text-[10px] text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] px-2 max-w-[110px] leading-tight [overflow-wrap:anywhere] inline-flex items-start gap-1"><span aria-hidden>↵</span><SeatName name={getCountryDisplayName(topMatch.country, language)} max={14} /></span>
        )}
      </div>
      {listShown && (
        <Portal>
          <div
            ref={listRef}
            data-rtr-suggestions=""
            style={{ position: 'fixed', left: pos?.left ?? 0, top: pos?.top ?? 0, width: pos?.width ?? 240, zIndex: 48, visibility: pos ? 'visible' : 'hidden' }}
            className="bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl overflow-hidden shadow-xl"
          >
            {shown.map((d, i) => {
              return (
                <button
                  key={d.id}
                  onMouseDown={(e) => { e.preventDefault(); setQuery(d.country); onChange(d.country); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-start text-xs transition-colors focus:outline-none ${i === 0 ? 'bg-[#1B3828]/20 text-[#1C1410]' : 'text-[#1C1410] hover:bg-[#DDD4C0]'}`}
                >
                  <span className="shrink-0 w-5 h-5 inline-flex items-center justify-center">
                    <SeatCircleFlag country={d.country} size={16} decorative fallback="initials" />
                  </span>
                  <SeatName name={getCountryDisplayName(d.country, language)} max={26} className="flex-1" />
                  {i === 0 && <span className="text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] shrink-0">{t('gsl_enter_hint')}</span>}
                </button>
              );
            })}
          </div>
        </Portal>
      )}
    </div>
  );
}

// ── Draggable GSL Speakers Queue ──────────────────────────────────────────────
/** The speaker holding the floor (GSL, moderated caucus, Tour de Table): a round seat flag
 *  (crest, then flag, then monogram) with a soft forest-tinted lift. */
// 17 Sep 2026 (owner: "increase the size of the current speaker by another 20%, don't move
// anything else"): 164 -> 197 and the name 1.8rem -> 2.16rem. ONLY the flag and the name grow;
// the clock, the progress bar, the strip and the buttons are untouched, and zone 2 still
// centres inside `flex-1 min-h-0`, so nothing else on the floor moves.
const FLOOR_FLAG_PX = 236;
/** The name under the floor flag, grown with it. */
const FLOOR_NAME_REM = '2.875rem';
/** The Room Order Tour de Table number disc, the floor "flag" of a numbered turn. */
const FLOOR_DISC_PX = 206;
const FLOOR_FLAG_SHADOW = '0 0 0 6px #F0EBDD, 0 2px 6px rgba(27,56,40,0.12), 0 14px 32px rgba(27,56,40,0.22)';
// The floor's centre (zone 2) is a size container (FLOOR_ZONE_STYLE, 22 Oct 2026). At the
// fixed 820px FitToScreen height a moderated caucus (two-line topic, strip, total bar, add
// bar) left zone 2 about 150px shorter than its content; `flex-1 min-h-0` + `justify-center`
// let the flag, clock and progress bar spill out both ways, and zone 2 being `relative`
// painted the spill-over ON TOP of the Start / Next row: the gold progress bar and its RTR
// button sat over the buttons and took their clicks. Now the flag gives way first (down to
// 96px), then the clock (down to 3rem), so the content always fits; full size whenever there
// is room. 246px / 214px are the rest of zone 2 (name, on-deck line, clock, progress + RTR)
// with a little slack. Pure CSS: no state, no measuring, nothing per second.
const FLOOR_ZONE_STYLE = { containerType: 'size' } as const;
// R5 (Nov 2026): the progress bar moved down into the controls, so zone 2 is the flag, the
// name and the clock only; 196px is the name, the on-deck line and the clock with slack.
// 29 Nov 2026 (owner): the speaker bigger again, the queue strip above smaller to make room.
// 200px = the name (2.875rem at line-height 1.1, plus margins) and the 6.25rem clock, plus
// room for the flag's 6px ring, so the ring is never clipped at the top of the zone.
const FLOOR_FLAG_CSS = `clamp(96px, calc(100cqh - 200px), ${FLOOR_FLAG_PX}px)`;
const FLOOR_DISC_CSS = `clamp(96px, calc(100cqh - 200px), ${FLOOR_DISC_PX}px)`;
const FLOOR_CLOCK_FONT = 'clamp(3rem, calc(87cqh - 170px), 6.25rem)';
const FLOOR_FLAG_FIT = { width: FLOOR_FLAG_CSS, height: FLOOR_FLAG_CSS, minWidth: FLOOR_FLAG_CSS } as const;
// The unmoderated caucus and the Consultation of the Whole (28 Oct 2026): the same guarantee.
// Their middle (clock, progress bar, delegation board) is a FLOOR_ZONE_STYLE container between
// the header and the button row, which sits BELOW it in normal flow, so nothing in the middle
// can reach the buttons. The board gives way first (it is a flex column that shrinks, down to
// one row of tiles, see CowDelegationBoard), then the clock steps down to 2.5rem; the gaps
// shrink with the zone too. 191px = the rest of a Consultation's middle (bar 40, gaps 48, the
// board's smallest 123) and 60px = the plain caucus's (bar 40, gap 24) with a little slack, so
// a plain caucus keeps the full 5rem clock in every case. Pure CSS: nothing measured, no state.
const UNMOD_CLOCK_FONT = 'clamp(2.5rem, calc(87cqh - 60px), 5rem)';
const UNMOD_CLOCK_FONT_COW = 'clamp(2.5rem, calc(87cqh - 191px), 5rem)';
const UNMOD_GAP_CLOCK = 'clamp(8px, 4cqh, 24px)';
const UNMOD_GAP_BAR = 'clamp(8px, 5.4cqh, 32px)';
const UNMOD_GAP_BOARD = 'clamp(4px, 4cqh, 24px)';

function DraggableSpeakersQueue({ list, onReorder, onRemove, onRemoveCurrent, lastSpeakerDelegateId, currentSpeakerDelegateId, onDeckDelegateId, header, isRoomOrderTdT }: {
  list: { delegateId: string; country: string }[];
  onReorder?: (newList: { delegateId: string; country: string }[]) => void;
  onRemove?: (delegateId: string) => void;
  /** X on the speaker holding the floor: log the speech, pause, clear the floor. */
  onRemoveCurrent?: () => void;
  lastSpeakerDelegateId?: string | null;
  currentSpeakerDelegateId?: string | null;
  onDeckDelegateId?: string | null;
  header?: StripHeader | null;
  isRoomOrderTdT?: boolean;
}) {
  // Pointer-driven drag (mouse, pen, touch), drop bar, the X on the floor speaker:
  // src/components/SpeakerStrip.tsx.
  const { language } = useLanguage();
  return (
    <SpeakerStrip
      list={list}
      onReorder={onReorder}
      onRemove={onRemove}
      onRemoveCurrent={onRemoveCurrent}
      lastSpeakerDelegateId={lastSpeakerDelegateId}
      currentSpeakerDelegateId={currentSpeakerDelegateId}
      onDeckDelegateId={onDeckDelegateId}
      header={header}
      isRoomOrderTdT={isRoomOrderTdT}
      formatName={(country) => getCountryDisplayName(country, language)}
    />
  );
}

// ── Caucus Queue Sidebar (numbered list view for sidebar) ─────────────────────
function CaucusQueueSidebar({ committee, onRemove, onReorder, lastSpeakerDelegateId }: {
  committee: Committee;
  onRemove: (delegateId: string) => void;
  onReorder: (newList: { delegateId: string; country: string }[]) => void;
  lastSpeakerDelegateId?: string | null;
}) {
  const { language } = useLanguage();
  const t = useT();
  const dragIndexRef = useRef<number | null>(null);
  const queue = committee.caucusQueue ?? [];
  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 pt-4 pb-3 border-b border-[#DDD4C0] shrink-0">
        <span className="text-sm font-bold text-[#1C1410]">{t('gsl_speaker_queue')}</span>
        <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] ms-2 font-mono">{queue.length} speakers</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {queue.length === 0 ? (
          <div className="px-4 py-8 text-center text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] text-sm">{t('gsl_no_speakers_queued')}</div>
        ) : (
          queue.map((s, i) => {
            return (
              <div
                key={s.delegateId}
                draggable
                onDragStart={() => { dragIndexRef.current = i; }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  const from = dragIndexRef.current;
                  if (from === null || from === i) return;
                  const newList = [...queue];
                  const [moved] = newList.splice(from, 1);
                  newList.splice(i, 0, moved);
                  onReorder(newList);
                  dragIndexRef.current = null;
                }}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-all bg-[#FAF8F3] border border-[#DDD4C0] hover:border-[#1B3828]/40 cursor-grab group"
              >
                <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] font-mono w-5 text-end shrink-0">{i + 1}</span>
                <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center">
                  <SeatCircleFlag country={s.country} size={20} decorative fallback="initials" />
              </span>
                <SeatName name={getCountryDisplayName(s.country, language)} max={20} className="flex-1 text-sm text-[#1C1410] whitespace-normal leading-tight" />
                {lastSpeakerDelegateId && s.delegateId === lastSpeakerDelegateId && (
                  <span className="text-xs font-bold text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] bg-[#DDD4C0] px-1.5 py-0.5 rounded shrink-0">Last</span>
                )}
                <button
                  onClick={() => onRemove(s.delegateId)}
                  className="text-[#9A8A78] hover:text-[#8B2020] transition-colors text-xs opacity-0 group-hover:opacity-100 shrink-0"
                >✕</button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** "Queue full": a short glass card in the top-right NotificationStack (owner, 15 Sep 2026),
 *  not a flash in the sidebar or a message over the add bar. One key, so repeated refusals
 *  restart the same card instead of stacking; urgent so it shows during a running speech
 *  (a refusal the chair cannot see reads as a dead click). */
function notifyCaucusQueueFull(t: ReturnType<typeof useT>) {
  notify({
    key: 'caucus-queue-full',
    kind: 'info',
    title: t('caucus_queue_full_title'),
    body: t('caucus_queue_full_body'),
    ttlMs: NOTIFY_TTL.notice,   // under 5 s of unattended time (owner, 17 Sep 2026)
    urgent: true,
  });
}

// ── Caucus Add Speaker Input ──────────────────────────────────────────────────
function CaucusAddSpeakerInput({ committee, spokenCountries, onAdd, onAddFirst, onAddLast, maxSpeakers, currentQueueLength, currentSpeakerCountry, onEndCaucus, showAbsent = false }: {
  committee: Committee; spokenCountries: string[]; onAdd: (id: string) => void;
  /** Same as AddSpeakerInput: absent delegates are listed, tagged, and picking one raises the
   *  "This delegation is Absent" notice (after the queue-full check) and adds nobody. */
  showAbsent?: boolean;
  onAddFirst?: (id: string) => void; onAddLast?: (id: string) => void;
  maxSpeakers?: number; currentQueueLength?: number;
  currentSpeakerCountry?: string | null;
  onEndCaucus?: () => void;
}) {
  const { language } = useLanguage();
  const t = useT();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const onList = new Set((committee.caucusQueue ?? committee.speakersList).map((s) => s.delegateId));
  const eligible = committee.delegates.filter((d) => d.status !== 'absent' || showAbsent);
  const isFull = maxSpeakers !== undefined && currentQueueLength !== undefined && currentQueueLength >= maxSpeakers;
  const cq = resolveQuery(query).toLowerCase();
  const matches = cq
    ? eligible.filter((d) => startsWithCountryQuery(d.country, cq, language))
        .concat(eligible.filter((d) => !startsWithCountryQuery(d.country, cq, language) && matchesCountryQuery(d.country, cq, language)))
    : [];
  const isCurrentSpeaker = (d: { country: string }) => !!currentSpeakerCountry && d.country === currentSpeakerCountry;
  const topNotOnList = matches.find((d) => !onList.has(d.id) && !isCurrentSpeaker(d)) ?? null;
  // Absent delegates are never added and their attendance never changes here (13 Oct 2026):
  // the notice says to use Roll Call. False = stop.
  const refuseIfAbsent = (d: { id: string; status: DelegateStatus }) => {
    if (d.status !== 'absent') return false;
    notifyDelegationAbsent(t, d.id);
    return true;
  };
  // Full: the bar stays in place and the refusal is a short top-right notification
  // (notifyCaucusQueueFull), never a message that replaces the bar.
  const refuseIfFull = () => { if (isFull) notifyCaucusQueueFull(t); return isFull; };
  const commit = (d: typeof topNotOnList) => {
    if (!d || onList.has(d.id) || isCurrentSpeaker(d)) return;
    if (refuseIfFull()) return;
    if (refuseIfAbsent(d)) return;
    onAdd(d.id); setQuery('');
  };
  // Full (owner, 17 Sep 2026): the field cannot even be typed in. It is disabled (so it is
  // not focusable), whatever was half typed is dropped, and the bar itself says "Queue full".
  // It re-enables on its own the moment room appears (a removal, Next, an extension).
  // Adjusted during render (React's derived-state pattern), not in an effect.
  if (isFull && query) setQuery('');
  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
      <>
      <div
        className={`flex items-center border rounded-xl transition-colors ${isFull ? 'bg-[#EFE9DC] border-[#DDD4C0] cursor-not-allowed' : 'bg-[#FAF8F3] border-[#DDD4C0] focus-within:border-[#1B3828]'}`}
        title={isFull ? t('caucus_queue_full_body') : undefined}
      >
        <input ref={inputRef} type="text" value={isFull ? '' : query} onChange={(e) => setQuery(e.target.value)}
          disabled={isFull}
          aria-describedby={isFull ? 'caucus-queue-full-note' : undefined}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(topNotOnList); } if (e.key === 'Escape') setQuery(''); }}
          placeholder={isFull ? t('caucus_queue_full_body') : t('gsl_add_to_list')}
          className="flex-1 min-w-0 bg-transparent px-4 py-3 text-[#1C1410] placeholder-[#9A8A78] focus:outline-none text-sm disabled:cursor-not-allowed" />
        {isFull && (
          <span id="caucus-queue-full-note" role="status"
            className="shrink-0 me-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
            style={{ background: 'rgba(139,32,32,0.08)', color: '#8B2020', boxShadow: 'inset 0 0 0 1px rgba(139,32,32,0.18)' }}>
            <Ban size={12} strokeWidth={2.6} aria-hidden />
            {t('caucus_queue_full_title')}
          </span>
        )}
        {!isFull && topNotOnList && query && <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] px-3 max-w-[140px] leading-tight [overflow-wrap:anywhere] inline-flex items-start gap-1"><span aria-hidden>↵</span><SeatName name={getCountryDisplayName(topNotOnList.country, language)} max={16} /></span>}
      </div>
      {!isFull && query && matches.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 mb-1 bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl overflow-hidden shadow-xl z-10 max-h-48 overflow-y-auto">
          {matches.slice(0, 6).map((d) => {
            const alreadyOnList = onList.has(d.id);
            const spoke = spokenCountries.includes(d.country);
            const isCurrent = isCurrentSpeaker(d);
            if (isCurrent || alreadyOnList) {
              return (
                <div key={d.id} className="w-full flex items-center gap-3 px-4 py-2.5 opacity-40">
                  <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center">
                    <SeatCircleFlag country={d.country} size={20} decorative fallback="initials" />
                </span>
                  <SeatName name={getCountryDisplayName(d.country, language)} max={26} className="text-sm flex-1 text-[#9A8A78]" />
                  <span className="text-xs text-[#9A8A78]">{isCurrent ? t('caucus_currently_speaking') : t('gsl_already_on_list')}</span>
                </div>
              );
            }
            const isFirst = d === topNotOnList;
            return (
              // A div, not a <button>: it holds the add first / add last buttons (a button in
              // a button is invalid HTML). Keyboard picks go through the input's Enter.
              <div key={d.id} role="option" aria-selected={isFirst} onMouseDown={(e) => { e.preventDefault(); commit(d); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-start transition-colors cursor-pointer ${isFirst ? 'bg-[#1B3828]/20 text-[#1C1410]' : 'text-[#1C1410] hover:bg-[#DDD4C0]'}`}>
                <span className="shrink-0 w-6 h-6 inline-flex items-center justify-center">
                  <SeatCircleFlag country={d.country} size={20} decorative fallback="initials" />
                </span>
                <SeatName name={getCountryDisplayName(d.country, language)} max={26} className="text-sm flex-1" />
                {d.status === 'absent' && <span className="text-[10px] text-[#B6871F] shrink-0">{t('rollcall_absent')}</span>}
                {spoke && <span className="text-[10px] text-[#B6871F] shrink-0">{t('caucus_already_spoke')}</span>}
                {isFirst && !spoke && (
                  <div className="flex items-center gap-1 shrink-0">
                    {onAddFirst && (
                      <button onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); if (refuseIfFull() || refuseIfAbsent(d)) return; onAddFirst(d.id); setQuery(''); }}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[#DDD4C0] hover:bg-[#C8BAA8] text-[#B6871F] font-bold border border-[#C8BAA8] transition-colors gv-lift">
                        {t('caucus_add_first')}
                      </button>
                    )}
                    {onAddLast && (
                      <button onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); if (refuseIfFull() || refuseIfAbsent(d)) return; onAddLast(d.id); setQuery(''); }}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[#DDD4C0] hover:bg-[#C8BAA8] text-[#B6871F] font-bold border border-[#C8BAA8] transition-colors gv-lift">
                        {t('caucus_add_last')}
                      </button>
                    )}
                    <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))]">{t('gsl_enter_hint')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </>
      </div>
      {onEndCaucus && (
        <button onClick={onEndCaucus}
          className="shrink-0 px-5 py-3 rounded-xl font-black text-sm bg-[#8B2020] hover:bg-[#7A1C1C] text-white transition-colors gv-lift">
          {t('caucus_end')}
        </button>
      )}
    </div>
  );
}

// ── Unmoderated Caucus View ───────────────────────────────────────────────────
// A Consultation of the Whole caucus also carries `floorRemaining` (CaucusState): the live
// caucus total stamped when the floor holder was tapped (item 11).
function UnmoderatedCaucusView({ committee, setCommittee, isViewOnly = false, gavelCue }: { committee: Committee; setCommittee: CommitteeSetter; isViewOnly?: boolean; gavelCue?: GavelCue }) {
  const t = useT();
  const { language } = useLanguage();
  const unmoderatedName = language === 'ar' ? 'حوار حر' : language === 'fr' ? 'Caucus non modéré' : language === 'pt' ? 'Debate Não Moderado' : language === 'es' ? 'Cáucus No Moderado' : 'Unmoderated Caucus';
  // Resume the countdown on mount when the stored caucus carries a live anchor — i.e. the
  // clock was running when this chair refreshed or rejoined (H2). Lazy initial state, so it
  // reads the anchor before the chair-level resolver effect consumes it. No anchor (paused
  // clock, or a pre-anchor caucus) → false, exactly the old behaviour.
  const [running, setRunning] = useState(() => !isViewOnly && !!committee.caucus?.totalStartedAt);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const caucus = committee.caucus!;
  // The LIVE remaining seconds, re-derived from the anchor on every tick — never a local
  // decrement. `caucus.remainingTime` is only the value AT `caucus.totalStartedAt`; treating
  // it as a live counter here is what let this clock part company with the delegate board
  // (measured: chair frozen at 9:27 while delegates and the DB read 8:07) with nothing to
  // pull the two back together.
  const [liveTotal, setLiveTotal] = useState(() => caucusRemainingNow(caucus));
  const [showExtendUnmod, setShowExtendUnmod] = useState(false);
  const [extendMinsUnmod, setExtendMinsUnmod] = useState(5);

  // CoW standalone timer — behaves like Right of Reply: own state, own interval, no DB writes
  const { getSettings } = useSettingsStore();
  const cowSettings = getSettings(committee.code);
  const cowEnabled = caucus.isConsultation === true && cowSettings.cowTimerEnabled === true;
  const cowDefaultSecs = cowSettings.cowTimerSeconds || 60;
  const [cowOpen, setCowOpen] = useState(false);
  const [cowActive, setCowActive] = useState(false);
  const [cowRemaining, setCowRemaining] = useState(cowDefaultSecs);
  // The duration the CoW timer was last set to (preset or custom). Used as the progress-bar
  // denominator so the bar reads correctly for any value, not only the default.
  const [cowSetSecs, setCowSetSecs] = useState(cowDefaultSecs);
  const [cowCustom, setCowCustom] = useState('');
  const cowIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (cowActive) {
      cowIntervalRef.current = setInterval(() => {
        setCowRemaining((prev) => {
          if (prev <= 1) { setCowActive(false); return 0; }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (cowIntervalRef.current) { clearInterval(cowIntervalRef.current); cowIntervalRef.current = null; }
    }
    return () => { if (cowIntervalRef.current) { clearInterval(cowIntervalRef.current); cowIntervalRef.current = null; } };
  }, [cowActive]);
  // Gavel knock for the CoW timer: a read-only side effect of its own state (RULES 3 and 4).
  useGavelCue(cowRemaining, cowActive, gavelCue, cowSetSecs);

  // CoW open-floor speaker tracking — set who holds the floor by tapping a flag.
  // Database clock (T-1), and the start doubles as the turn key: one log per floor holder
  // even if a tap and End Caucus race (src/lib/floorSpeech.ts).
  //
  // The floor holder's start is PERSISTED as `caucus.floorSince` (written with the tap), so a
  // reload or a gavel handover keeps the real start instead of restarting the holder's time
  // at mount. A caucus from before that field falls back to the last CoW speech logged in
  // this caucus (a tap logs the previous holder at the instant the floor changed hands), and
  // only then to this device's mount time.
  const cowSpeakerStartRef = useRef<number | null>(null);
  const [cowMountedAt] = useState(() => serverNow());
  // The rule itself is shared with Suspend / End / a caucus passed over the consultation
  // (`logCowHolder`, src/lib/floorSpeech.ts), so every trigger builds the SAME turn key.
  const cowFloorStart = (): number => cowFloorStartOf(committee, cowSpeakerStartRef.current, cowMountedAt);
  // Item 11: the seconds a Consultation floor holder is credited with: the CAUCUS CLOCK time
  // that ran since the tap, never more than the wall time (cowHolderSecondsOf). It used to be
  // the WALL time since the floor changed hands, so a holder left selected while the clock was
  // paused was credited with minutes nobody spoke.
  const cowHolderSeconds = (since: number, now: number): number => cowHolderSecondsOf(committee, since, now);
  // A plain unmoderated caucus has NO floor: nothing here may ever run for one. And only the
  // Moderator sets the floor holder (item 11): every chair device used to be able to tap, and
  // each tap wrote the whole caucus object from that device's copy (a Commenter's could rewind
  // the clock anchor) and logged the previous holder from its own idea of when the floor
  // changed. Commenters see the board read only.
  const cowCanTap = caucus.isConsultation === true && !isViewOnly;
  const handleCowTap = (countryName: string) => {
    if (!cowCanTap) return;
    const prev = caucus.currentSpeaker;
    if (prev === countryName) return;
    const now = serverNow();
    if (prev) {
      const since = cowFloorStart();
      const secs = cowHolderSeconds(since, now);
      void logTimedSpeech(committee, { country: prev, seconds: secs, context: 'unmoderated-caucus', topic: caucus.purpose ?? committee.topic, turnKey: cowTurnKey(committee.id, prev, since) });
    }
    cowSpeakerStartRef.current = now;
    const spoken = prev && !(caucus.spokenCountries ?? []).includes(prev)
      ? [...(caucus.spokenCountries ?? []), prev]
      : (caucus.spokenCountries ?? []);
    const updated: CaucusState = {
      ...caucus, currentSpeaker: countryName, spokenCountries: spoken,
      floorSince: new Date(now).toISOString(), floorRemaining: caucusRemainingNow(caucus, now),
    };
    updateLocal(setCommittee, (c) => (c.caucus ? { ...c, caucus: updated } : c), true);
    updateCaucusInDB(committee.id, updated, committee.code, committee.dbChairJoinSuffix ?? undefined);
    if (cowEnabled) { setCowRemaining(cowDefaultSecs); setCowActive(true); }
  };

  // Pure READER (RULE 3 / RULE 4): re-derives from the persisted anchor and touches nothing
  // but its own state — no setCommittee, no updateLocal, no localUpdateTime. The interval is
  // a repaint trigger, not the clock, so a throttled or blocked tab loses repaints rather
  // than seconds and lands on the right number as soon as it runs again.
  const unmodAnchor = committee.caucus?.totalStartedAt ?? null;
  const unmodBase = committee.caucus?.remainingTime ?? null;
  useEffect(() => {
    const read = () => caucusRemainingNow(
      unmodBase === null ? null : ({ remainingTime: unmodBase, totalStartedAt: unmodAnchor } as CaucusState),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the anchor just changed (a press on any chair device, via realtime); the clock must re-derive from it at once, not a second later on the first tick.
    setLiveTotal(read());
    if (!unmodAnchor) return;   // null anchor IS the paused signal
    const tick = () => {
      const next = read();
      setLiveTotal(next);
      if (next <= 0) setRunning(false);
    };
    intervalRef.current = setInterval(tick, 1000);
    return () => { if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; } };
  }, [unmodAnchor, unmodBase]);

  // Keep the button in step with the persisted anchor, so a Commenter pressing play/pause (or
  // this chair reloading) is reflected here rather than leaving a PAUSE label over a stopped
  // clock.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- `running` is also flipped locally by the press itself (before the write echoes), so it cannot simply be derived from the anchor during render.
  useEffect(() => { setRunning(!isViewOnly && !!unmodAnchor); }, [unmodAnchor, isViewOnly]);

  // ── H2 — ANCHOR the total clock ────────────────────────────────────────────
  // Nothing writes remainingTime per second (that is the H1 bug), so on its own the value
  // in the DB is frozen at whatever it was when the caucus started: delegates and advisors
  // rendered a dead clock for the whole caucus, and a chair refresh restored the FULL
  // original time. Instead we persist a start timestamp once per play/pause and let every
  // device compute `remaining = remainingTime - (now - totalStartedAt)` locally. Same
  // proven shape as current_speaker.started_at.
  //
  // ONE write per press. Not structural — no localUpdateTime (RULE 4): arming the debounce
  // here would blind the chair to speakers_list events for 3s. It does not need to be:
  // the write IS the clock now, so there is no local-only value for an echo to clobber.
  const handleToggleUnmodClock = () => {
    const nowRunning = !running;
    setRunning(nowRunning);
    if (!committee.caucus) return;
    const anchored = anchorCaucusClock(committee.caucus, caucusRemainingNow(committee.caucus), nowRunning);   // live, read at the press
    updateLocal(setCommittee, (c) => (c.caucus ? { ...c, caucus: anchored } : c), false);
    updateCaucusInDB(committee.id, anchored, committee.code, committee.dbChairJoinSuffix ?? undefined);
  };

  // Extending RE-ANCHORS: the added seconds go onto the live remaining, and the anchor is
  // restamped to now so the elapsed time already burnt is not charged twice.
  const handleExtendUnmod = (addSecs: number) => {
    if (addSecs <= 0 || !committee.caucus) return;
    // caucusRemainingNow is the LIVE derived value, so the elapsed time is already subtracted:
    // never use committee.caucus.remainingTime here, which is the value at the anchor and
    // would hand back every second the caucus had already burnt.
    const prevStamp = committee.caucus.floorRemaining;
    const extended: CaucusState = {
      ...committee.caucus, totalTime: committee.caucus.totalTime + addSecs,
      // The Consultation floor holder's stamp moves with the clock, or the extension would be
      // read as time the holder did not speak (item 11).
      ...(typeof prevStamp === 'number' ? { floorRemaining: prevStamp + addSecs } : {}),
    };
    const anchored = anchorCaucusClock(extended, caucusRemainingNow(committee.caucus) + addSecs, running);
    updateLocal(setCommittee, (c) => (c.caucus ? { ...c, caucus: anchored } : c), true);
    updateCaucusInDB(committee.id, anchored, committee.code, committee.dbChairJoinSuffix ?? undefined);
    setShowExtendUnmod(false);
  };

  const handleEndCaucus = () => {
    setRunning(false);
    // Consultation of the Whole: whoever held the floor when the caucus ended spoke too.
    // Only a flag tap used to log, so the last holder's time was dropped. Same clock
    // handleCowTap uses (time since the floor last changed on this device).
    if (caucus.isConsultation === true && caucus.currentSpeaker) {
      const since = cowFloorStart();
      const secs = cowHolderSeconds(since, serverNow());
      void logTimedSpeech(committee, { country: caucus.currentSpeaker, seconds: secs, context: 'unmoderated-caucus', topic: caucus.purpose ?? committee.topic, turnKey: cowTurnKey(committee.id, caucus.currentSpeaker, since) });
    }
    // H4 — clear the current_speaker DB ROW, not just local state. getCommitteeByCode loads
    // current_speaker unconditionally, so a stale row resurrects the caucus speaker as the
    // GSL current speaker on the next refresh — someone who was never on the GSL — and the
    // next "Next" logs speaking time for them all over again. Conditional + serialised
    // against nextSpeaker(), so it is not the blind clear MUST NEVER HAPPEN #5 forbids.
    if (committee.currentSpeaker) {
      clearCurrentSpeakerIfUnchanged(
        committee.id, committee.currentSpeaker.delegateId, committee.currentSpeaker.country,
        committee.code, committee.dbChairJoinSuffix ?? undefined,
      );
    }
    // Phase and caucus in ONE update (R-7): no reader sees the GSL with a caucus clock.
    setPhaseAndCaucusInDB(committee.id, 'speakers-list', null, committee.code, committee.dbChairJoinSuffix ?? undefined);
    updateLocal(setCommittee, (c) => {
      // Ending a caucus never touches the GSL — the speakers list is returned exactly as it
      // was before the caucus. (Previously prepended currentSpeaker into the GSL; harmless in
      // an unmoderated caucus, which has no currentSpeaker, but removed so a future refactor
      // cannot resurrect the GSL/caucus-mixing bug.)
      return {
        ...c,
        caucus: null,
        phase: 'speakers-list' as const,
        caucusQueue: [],
        currentSpeaker: null,
        speakersList: c.speakersList,
        speakerTimeRemaining: c.speakerTimeLimit,
      };
    }, true);
  };

  // Shared by the Consultation timer's presets, the custom field and its ✓ press: the same
  // three state writes the inline handlers made before (no DB write, RULES 3 to 5).
  const setCowTo = (s: number) => { setCowActive(false); setCowRemaining(s); setCowSetSecs(s); };
  const commitCowCustom = () => { const s = parseInt(cowCustom, 10); if (s > 0) { setCowTo(s); setCowCustom(''); } };
  const cowTone = POPOVER_TONES.consult;
  const plainLabel = (label: string) => label.replace(/[▶►⏸→←‖]/g, '').replace(/\s+/g, ' ').trim();

  return (
    <div className="relative flex-1 min-h-0 flex flex-col items-center px-8 pb-6">
      {/* The motion's name, who raised it and the topic: the SAME header, in the same place,
          as the moderated caucus and the Tour de Table (FloorModeHeader, Oct 2026, owner). */}
      <div className="w-full flex justify-center pt-2 shrink-0">
        <FloorModeHeader header={{
          icon: <Users size={18} strokeWidth={2.4} aria-hidden />,
          label: caucus.motionLabel ?? unmoderatedName,
          detail: caucus.purpose || null,
          trailing: caucus.proposedBy ? <CaucusProposer proposedBy={caucus.proposedBy} size={24} fontSize={14} hideName /> : null,
        }} />
      </div>
      {/* The middle: a size container between the header and the button row (UNMOD_* sizes
          above). overflow-hidden is a backstop only; the board and the clock shrink first. */}
      <div className="flex-1 min-h-0 w-full overflow-hidden flex flex-col items-center justify-center pt-4" style={FLOOR_ZONE_STYLE}>
      {/* liveTotal, not caucus.remainingTime — the stored field is the value at the anchor,
          so rendering it raw is a clock that only moves when the chair writes. */}
      {/* A Commenter's gavel cue (Oct 2026): below the committee's gavel mark the running
          countdown pulses gently (no pulse under reduced motion). No audio on this device. */}
      <style>{`@keyframes uc-gavel-pulse{0%,100%{opacity:1}50%{opacity:.6}}.uc-pulse{animation:uc-gavel-pulse 1s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.uc-pulse{animation:none}}`}</style>
      {/* The same clock as the GSL and the moderated caucus (SpeakerClock, brand font, the
          floor clock size, palette red under 30 s). No onToggle: it stays plain text here, so
          nothing about who can start or pause the caucus changes (25 Oct 2026). */}
      <SpeakerClock
        running={running}
        className={`floor-emblem-anchor shrink-0 font-black font-mono tabular-nums ${
          isViewOnly && !!unmodAnchor && liveTotal > 0 && liveTotal <= clampGavelSeconds(committee.dbSettings?.gavelSoundAtSeconds) ? 'uc-pulse' : ''}`}
        style={{ fontSize: caucus.isConsultation ? UNMOD_CLOCK_FONT_COW : UNMOD_CLOCK_FONT, lineHeight: 1.15, marginBottom: UNMOD_GAP_CLOCK, color: liveTotal <= 30 ? '#8B2020' : '#1C1410' }}
      >
        {formatTime(liveTotal)}
      </SpeakerClock>
      <div className="w-full max-w-sm shrink-0 h-2 bg-[#DDD4C0] rounded-full overflow-hidden" style={{ marginBottom: UNMOD_GAP_BAR }}>
        <div className="h-full bg-[#B6871F] rounded-full transition-all" style={{ width: `${caucus.totalTime > 0 ? (liveTotal / caucus.totalTime) * 100 : 0}%` }} />
      </div>
      {/* Consultation of the Whole — live open-floor delegation board (tap to set speaker; Commenters too) */}
      {caucus.isConsultation && (
        <div className="w-full max-w-xl min-h-0 flex flex-col" style={{ marginBottom: UNMOD_GAP_BOARD }}>
          <CowDelegationBoard committee={committee} onTap={cowCanTap ? handleCowTap : undefined} />
        </div>
      )}
      </div>
      {/* The floor's button row, in SpeakerControls' pieces (25 Oct 2026): Start / Pause as the
          primary, Extend and the Consultation timer as icon tiles with their word beneath, End
          caucus in the palette red. Same handlers as before. */}
      {!isViewOnly && <div className="relative z-[1] shrink-0 flex flex-nowrap items-center justify-center gap-2 w-full max-w-3xl px-4 pb-3 pt-1 mx-auto">
        <FloorControlButton
          tone={running ? SPEAKER_TONES.pause : SPEAKER_TONES.start}
          label={plainLabel(running ? t('gsl_pause') : t('gsl_start'))}
          onClick={handleToggleUnmodClock}
          variant="grow"
        >
          {running ? <Pause size={18} strokeWidth={2.6} aria-hidden className="shrink-0" /> : <Play size={18} strokeWidth={2.6} aria-hidden className="shrink-0" />}
        </FloorControlButton>
        <FloorControlButton
          tone={SPEAKER_TONES.time}
          label={t('caucus_extend')}
          onClick={() => setShowExtendUnmod((v) => !v)}
          active={showExtendUnmod}
          variant="tile"
          stacked={t('caucus_extend')}
        >
          <ClockPlus size={18} strokeWidth={2.4} aria-hidden />
        </FloorControlButton>
        {cowEnabled && (
          <FloorControlButton
            tone={SPEAKER_TONES.consult}
            label={t('cow_timer')}
            onClick={() => { setCowOpen((v) => !v); }}
            active={cowOpen}
            variant="tile"
            stacked={t('cow_timer')}
            anchor="cow-timer"
          >
            <Timer size={18} strokeWidth={2.4} aria-hidden />
          </FloorControlButton>
        )}
        <FloorControlButton
          tone={SPEAKER_TONES.end}
          label={plainLabel(t('caucus_end'))}
          onClick={handleEndCaucus}
        >
          <Square size={15} strokeWidth={2.6} aria-hidden className="shrink-0" />
        </FloorControlButton>
      </div>}
      {/* CoW standalone timer: a movable floor panel like Add time and Right of Reply
          (DraggablePopover: Portal, fixed, below every dialog), independent of the caucus
          countdown, no DB writes. */}
      {cowEnabled && cowOpen && !isViewOnly && (
        <DraggablePopover
          id="cow-timer"
          slot="upper"
          anchor="cow-timer"
          accent={cowTone.accent}
          tone={cowTone}
          className="w-72"
          handleLabel={t('popover_drag_handle')}
          closeLabel={t('popover_close')}
          onClose={() => { setCowOpen(false); setCowActive(false); }}
          title={
            <span className="inline-flex items-center gap-2 text-sm font-bold">
              <Timer size={16} strokeWidth={2.6} aria-hidden className="shrink-0" />
              {t('cow_timer')}
            </span>
          }
        >
          <div className="flex gap-2 mb-2">
            {[30, 60, 90].map((s) => {
              const on = cowRemaining === s && !cowActive;
              return (
                <button key={s} onClick={() => setCowTo(s)} aria-pressed={on}
                  style={on ? { backgroundColor: cowTone.chipOn, color: cowTone.headerFg } : { backgroundColor: cowTone.chip, color: cowTone.ink }}
                  className="gv-lift flex-1 py-2 rounded-lg text-xs font-black tabular-nums transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]">
                  {s}s
                </button>
              );
            })}
          </div>
          {/* Custom seconds — set the CoW timer to any value, alongside the presets */}
          <div className="flex gap-2 items-center mb-3">
            <input
              type="number" min={1}
              value={cowCustom}
              onChange={(e) => setCowCustom(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') commitCowCustom(); }}
              placeholder={String(cowDefaultSecs)}
              style={{ MozAppearance: 'textfield', color: cowTone.ink } as React.CSSProperties}
              className="flex-1 min-w-0 bg-white/70 border border-[#1B3828]/25 rounded-lg px-2 py-2 text-xs font-semibold text-center focus:outline-none focus:border-[#1B3828] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-xs font-bold shrink-0" style={{ color: cowTone.ink }}>s</span>
            <button
              onClick={commitCowCustom}
              style={{ backgroundColor: cowTone.btn, color: cowTone.btnFg }}
              className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-lg transition-transform gv-lift hover:brightness-110 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
              aria-label={t('cow_timer_set_custom')}
              title={t('cow_timer_set_custom')}
            >
              <Check size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </div>
          <div className="font-black font-mono text-center mb-3 tabular-nums" style={{ fontSize: '3rem', lineHeight: 1.1, color: cowRemaining <= 5 ? '#8B2020' : cowRemaining <= 10 ? '#8A6A1F' : cowTone.ink }}>
            {Math.floor(cowRemaining / 60)}:{String(cowRemaining % 60).padStart(2, '0')}
          </div>
          <div className="w-full h-1.5 bg-[#DDD4C0] rounded-full overflow-hidden mb-3">
            <div className={`h-full rounded-full transition-all ${cowRemaining / cowSetSecs > 0.5 ? 'bg-[#1B3828]' : cowRemaining / cowSetSecs > 0.2 ? 'bg-[#B6871F]' : 'bg-[#8B2020]'}`}
              style={{ width: `${Math.min(100, (cowRemaining / cowSetSecs) * 100)}%` }} />
          </div>
          <div className="flex gap-2">
            <button onClick={() => setCowActive((r) => !r)}
              style={{ backgroundColor: cowActive ? SPEAKER_TONES.pause.bg : SPEAKER_TONES.start.bg, color: cowActive ? SPEAKER_TONES.pause.fg : SPEAKER_TONES.start.fg }}
              className="gv-lift flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-black text-xs transition-transform hover:brightness-95 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2">
              {cowActive ? <Pause size={14} strokeWidth={2.6} aria-hidden className="shrink-0" /> : <Play size={14} strokeWidth={2.6} aria-hidden className="shrink-0" />}
              {plainLabel(cowActive ? t('rtr_pause') : t('rtr_start'))}
            </button>
            <button onClick={() => { setCowTo(cowDefaultSecs); setCowCustom(''); }}
              aria-label={t('speaker_ctl_restart')} title={t('speaker_ctl_restart')}
              style={{ backgroundColor: SPEAKER_TONES.neutral.bg, color: SPEAKER_TONES.neutral.fg }}
              className="gv-lift inline-flex items-center justify-center w-9 rounded-lg transition-transform hover:brightness-95 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2">
              <RotateCcw size={15} strokeWidth={2.4} aria-hidden className="rtl:-scale-x-100" />
            </button>
          </div>
        </DraggablePopover>
      )}
      {showExtendUnmod && (
        <div className="mt-4 shrink-0 rounded-xl px-4 py-3" style={{ minWidth: '180px', backgroundColor: POPOVER_TONES.time.surface, boxShadow: `0 0 0 1px ${POPOVER_TONES.time.accent}, 0 2px 6px rgba(27,56,40,0.10), 0 14px 34px rgba(27,56,40,0.22)` }}>
          <div className="flex gap-1.5 mb-2 justify-center">
            {(() => {
              const halfMins = caucus.totalTime / 120;
              const rawSuggestions = [5, 10, halfMins];
              const suggestions = [...new Set(
                rawSuggestions
                  .filter((m) => m > 0)
                  .map((m) => Math.round(m * 2) / 2)
              )].sort((a, b) => a - b);
              return suggestions.map((m) => (
                <button key={m} onClick={() => handleExtendUnmod(m * 60)}
                  style={{ backgroundColor: POPOVER_TONES.time.chip, color: POPOVER_TONES.time.ink }}
                  className="gv-lift flex-1 px-2.5 py-2 rounded-lg text-xs font-black tabular-nums transition-transform hover:brightness-95 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57]">
                  {m % 1 === 0 ? `${m}m` : `${m}m`}
                </button>
              ));
            })()}
          </div>
          <div className="flex items-center gap-2 mb-2">
            <input type="number" min={1} value={extendMinsUnmod === 0 ? '' : extendMinsUnmod} onChange={(e) => setExtendMinsUnmod(e.target.value === '' ? 0 : parseInt(e.target.value) || 0)}
              style={{ MozAppearance: 'textfield', color: POPOVER_TONES.time.ink } as React.CSSProperties}
              className="flex-1 min-w-0 bg-white/70 border border-[#0E3A57]/25 rounded-lg px-2 py-2 text-xs font-semibold text-center focus:outline-none focus:border-[#0E3A57] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
            <span className="text-xs font-bold shrink-0" style={{ color: POPOVER_TONES.time.ink }}>m</span>
          </div>
          <button onClick={() => handleExtendUnmod(extendMinsUnmod * 60)}
            style={{ backgroundColor: POPOVER_TONES.time.btn, color: POPOVER_TONES.time.btnFg }}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-black transition-transform gv-lift hover:brightness-110 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57] focus-visible:ring-offset-2">
            <ClockPlus size={15} strokeWidth={2.6} aria-hidden className="shrink-0" />
            {plainLabel(t('gsl_add_time_extended')).replace(/^\+\s*/, '')}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Moderated Caucus Main ─────────────────────────────────────────────────────
function ModeratedCaucusMain({
  committee, setCommittee,
  speakerTimeRemaining, timerRunning, caucusSeconds,
  openPopovers, setPopover, extraTimeAdded,
  handleToggleTimer, handleRestartTime, handleNextCaucusSpeaker, handleEndCaucus, handleStartOnDeck,
  sessionEnded, isViewOnly = false, showAbsent = false, commenterLock = null, onRemoveFloorSpeaker,
  speakerAnchor = null,
}: {
  committee: Committee; setCommittee: CommitteeSetter;
  /** The seated speaker's persisted clock anchor (current_speaker.time_remaining +
   *  started_at), for the Commenter's floor clock (CommenterClock). */
  speakerAnchor?: { base: number; startedAt: string | null } | null;
  /** Take the delegation holding the caucus floor off it (the page's
   *  `handleRemoveCurrentSpeaker`: pause at the live value, log the speech, conditional clear,
   *  the total re-anchored paused with nobody on its floor). Omitted = no removal here. */
  onRemoveFloorSpeaker?: () => void;
  /** A real Commenter: the Moderator's controls drawn disabled, a press raises the notice. */
  commenterLock?: ControlLock | null;
  /** Start with a delegation on deck: seat the head of the queue AND start both clocks in one
   *  press (the page's `handleStartCaucusOnDeck`). */
  handleStartOnDeck: () => Promise<void>;
  /** Marks an absent delegate Present before the typed bar queues them (see AddSpeakerInput). */
  /** List absent delegations in the caucus add bar (tagged; picking one only raises the notice). */
  showAbsent?: boolean;
  /** Live seconds on the TOTAL caucus clock, derived from the anchor by the page. */
  caucusSeconds: number;
  speakerTimeRemaining: number; timerRunning: boolean;
  /** Add time and Right of Reply are independent: both may be open at once. */
  openPopovers: FloorPopovers;
  setPopover: (which: FloorPopover, open: boolean | 'toggle') => void;
  extraTimeAdded: boolean;
  handleToggleTimer: () => void;
  handleRestartTime: () => void;
  handleNextCaucusSpeaker: () => Promise<void>;
  handleEndCaucus: () => void;
  sessionEnded: boolean;
  isViewOnly?: boolean;
}) {
  const t = useT();
  const { language } = useLanguage();
  const caucus = committee.caucus!;
  const queue = committee.caucusQueue ?? [];
  const speakerTime = caucus.speakingTime;
  const isTdT = caucus.purpose?.startsWith('Tour de Table') ?? false;
  const isRoomOrderTdT = isTdT && (caucus.purpose?.includes('Room Order') ?? false);
  const caucusTitle = isTdT ? (language === 'ar' ? 'جولة المتحدثين' : 'TOUR DE TABLE') : (language === 'ar' ? 'حوار منهجي' : language === 'fr' ? 'CAUCUS MODÉRÉ' : language === 'pt' ? 'DEBATE MODERADO' : language === 'es' ? 'CÁUCUS MODERADO' : 'MODERATED CAUCUS');
  const spokenCountries = caucus.spokenCountries ?? [];

  // Extend-time UI state
  const [showExtendMod, setShowExtendMod] = useState(false);
  const [extendMinsMod, setExtendMinsMod] = useState<number>(1);
  const extendRef = useRef<HTMLDivElement>(null);

  // The Extend popover renders through Portal at fixed coordinates (UI RULE: never clipped).
  // The old `absolute bottom-full right-0` box ran off the left edge in Arabic and FitToScreen
  // cut it off. Above the button, its logical END on the button's end (right in LTR, left in
  // RTL), flipped below when there is no room above, clamped inside #fit-root (`anchorBox`
  // converts into its scaled space). Measured on open, resize and scroll only; state is set
  // only when the answer changes.
  const extendPopRef = useRef<HTMLDivElement>(null);
  const [extendPos, setExtendPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!showExtendMod) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const anchor = extendRef.current;
      if (!anchor) return;
      const box = anchorBox(anchor);
      const pop = extendPopRef.current;
      // The Portal mounts a tick after the open: measure again once it is there.
      if (!pop) { raf = requestAnimationFrame(measure); return; }
      const w = pop.offsetWidth || 200;
      const h = pop.offsetHeight || 140;
      const M = 8;
      const rtl = getComputedStyle(anchor).direction === 'rtl';
      const rawLeft = rtl ? box.left : box.right - w;
      const left = Math.min(Math.max(M, rawLeft), Math.max(M, box.viewW - w - M));
      const above = box.top - 8 - h;
      const top = above >= M ? above : Math.min(box.bottom + 8, Math.max(M, box.viewH - h - M));
      setExtendPos((p) => (p && p.left === left && p.top === top ? p : { left, top }));
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      // Closed: the next open is measured afresh (hidden until then).
      setExtendPos(null);
    };
  }, [showExtendMod]);

  useEffect(() => {
    if (!showExtendMod) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (extendRef.current?.contains(target) || extendPopRef.current?.contains(target)) return;
      setShowExtendMod(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showExtendMod]);

  // The total clock is `caucusSeconds`, derived from the anchor by the page and passed in.
  // This component used to keep a THIRD copy of it (`liveRemaining`), decremented by the
  // per-tick delta of the speaker atom — so the chair's own two clocks could disagree with
  // each other as well as with the delegates. One derivation, one number, everywhere.
  const liveRemaining = caucusSeconds;

  // Extending RE-ANCHORS the total clock (H2). `caucusSeconds` is the LIVE derived value, so
  // the elapsed time is already subtracted — never use `caucus.remainingTime` here, which is
  // the value at the anchor and would refund every second the caucus had already burnt. In a
  // moderated caucus the total clock only advances while the speaker timer runs, so the
  // anchor is armed iff timerRunning: the two stay in lockstep.
  const handleExtendMod = (addSecs: number) => {
    if (addSecs <= 0 || !committee.caucus) return;
    const extended = { ...committee.caucus, totalTime: committee.caucus.totalTime + addSecs };
    const anchored = anchorCaucusClock(extended, caucusSeconds + addSecs, timerRunning);
    updateLocal(setCommittee, (c) => (c.caucus ? { ...c, caucus: anchored } : c), true);
    updateCaucusInDB(committee.id, anchored, committee.code, committee.dbChairJoinSuffix ?? undefined);
    setShowExtendMod(false);
  };

  // Capacity: one more delegate fits whenever ANY time is left beyond what the current
  // speaker and the queue already commit (caucusQueueCapacity). The old
  // floor(remaining / speakingTime) ignored the queue and said "full" with time left.
  const maxByTime = caucusQueueCapacity(
    liveRemaining, speakerTime, queue.length,
    committee.currentSpeaker ? speakerTimeRemaining : 0,
  );
  const totalProgress = caucus.totalTime > 0 ? (liveRemaining / caucus.totalTime) * 100 : 0;
  const caucusProgress = speakerTime > 0 ? (speakerTimeRemaining / speakerTime) * 100 : 0;

  const handleCaucusAddToQueue = (delegateId: string) => {
    const delegate = committee.delegates.find((d) => d.id === delegateId);
    if (!delegate) return;
    if (committee.caucus?.currentSpeaker === delegate.country) return;
    if (queue.some((s) => s.delegateId === delegateId)) return;
    if (queue.length >= maxByTime) return;
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: [...(c.caucusQueue ?? []), { delegateId, country: delegate.country }] }), true);
    // Position is assigned by the database (max + 1 under a lock). Never `queue.length + 1`:
    // after a Next or a removal that collides with an existing row and the queue reshuffles.
    addToCaucusListInDB(committee.id, delegateId, delegate.country, committee.code, committee.dbChairJoinSuffix ?? undefined, 'end');
  };

  const handleCaucusAddFirst = (delegateId: string) => {
    const delegate = committee.delegates.find((d) => d.id === delegateId);
    if (!delegate) return;
    if (queue.some((s) => s.delegateId === delegateId)) return;
    if (queue.length >= maxByTime) return;
    const newList = [{ delegateId, country: delegate.country }, ...queue];
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: newList }), true);
    // One write: min - 1 under the list lock. The old insert-at-0 plus a separate
    // fire-and-forget reorder could land in either order.
    addToCaucusListInDB(committee.id, delegateId, delegate.country, committee.code, committee.dbChairJoinSuffix ?? undefined, 'start');
  };

  const handleCaucusAddLast = (delegateId: string) => {
    const delegate = committee.delegates.find((d) => d.id === delegateId);
    if (!delegate) return;
    if (queue.some((s) => s.delegateId === delegateId)) return;
    if (queue.length >= maxByTime) return;
    const newList = [...queue, { delegateId, country: delegate.country }];
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: newList }), true);
    addToCaucusListInDB(committee.id, delegateId, delegate.country, committee.code, committee.dbChairJoinSuffix ?? undefined, 'end');
  };

  const handleCaucusRemoveFromQueue = (delegateId: string) => {
    // A Room Order placeholder is a turn counter, not a stored row: removing one is one turn
    // fewer, written as `caucus.roomOrderSize - 1`, and every device derives the shorter
    // queue from it (src/lib/roomOrderQueue.ts). Placeholders are fungible (the strip numbers
    // them by position), so the last number is the one that goes.
    if (isRoomOrderTdT && delegateId.startsWith('room-order-') && committee.caucus) {
      const size = roomOrderSize(committee.caucus);
      if (size === null || size <= 0) return;
      const updated: CaucusState = { ...committee.caucus, roomOrderSize: size - 1 };
      updateLocal(setCommittee, (c) => (c.caucus && c.phase === 'moderated-caucus'
        ? withRoomOrderQueue({ ...c, caucus: { ...c.caucus, roomOrderSize: size - 1 } })
        : c), true);
      updateCaucusInDB(committee.id, updated, committee.code, committee.dbChairJoinSuffix ?? undefined);
      return;
    }
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: (c.caucusQueue ?? []).filter((s) => s.delegateId !== delegateId) }), true);
    removeFromCaucusListInDB(committee.id, delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
  };

  const handleCaucusReorderQueue = (newList: { delegateId: string; country: string }[]) => {
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: newList }), true);
    reorderSpeakersListInDB(committee.id, newList, committee.code, committee.dbChairJoinSuffix ?? undefined, 'caucus');
  };

  // One row of speaker buttons for both branches (speaker on the floor or not), so the
  // controls never vanish when the floor empties. Next with nobody on the floor calls the
  // first delegate in the queue (handleNextCaucusSpeaker already does exactly that).
  const caucusHasSpeaker = !!committee.caucus?.currentSpeaker;
  // ON DECK (owner, 17 Sep 2026: "there is always a delegate in the middle"). With nobody
  // seated, the head of the queue is drawn on the floor exactly like the GSL's on deck:
  // nothing is written, they stay an ordinary caucus queue row (movable, removable, counted
  // by the capacity check), no clock starts and no speech is logged. Start seats them and
  // starts the clock in one press. So a removed or absent floor speaker is replaced in the
  // middle by the next delegation at once, and the empty hint shows only for an empty queue.
  const onDeck = !caucusHasSpeaker ? (queue[0] ?? null) : null;
  const floorCountry = committee.caucus?.currentSpeaker ?? onDeck?.country ?? null;
  // The seated caucus speaker as a strip entry. `caucus.currentSpeaker` is a country STRING,
  // so the delegate row is looked up by country; a Room Order placeholder ("Speaker 3") matches
  // nothing, which is exactly right — it is not a delegation.
  const caucusFloorEntry = (() => {
    const country = committee.caucus?.currentSpeaker;
    if (!country || isRoomOrderTdT) return null;
    const d = committee.delegates.find((x) => x.country === country);
    return d ? { delegateId: d.id, country } : null;
  })();
  // #1 is the floor holder, then the queue. Deduped, because a stale realtime row could leave
  // the seated delegation in the queue for a moment and two chips with one id break the drag.
  const caucusStripList = caucusFloorEntry
    ? [caucusFloorEntry, ...queue.filter((s) => s.delegateId !== caucusFloorEntry.delegateId)]
    : queue;
  // The slot Start will give them: the speaking time, capped to what the caucus has left.
  const onDeckSlot = capSpeakerSlot(speakerTime, liveRemaining);
  const toggleRtr = () => setPopover('rightToReply', 'toggle');
  // The mode marker above the flags (FloorModeHeader, the SAME header as the unmoderated
  // caucus and the Consultation): a bare icon, the motion's name and who raised it, then the
  // topic large beneath. A Tour de Table's purpose is an internal marker ("Tour de Table
  // (A→Z)"), never a topic: its topic rides in `caucus.topic`.
  const caucusTopic = (isTdT ? (caucus.topic ?? '') : (caucus.purpose ?? '')).trim();
  const caucusStripHeader: StripHeader = {
    icon: <Users size={18} strokeWidth={2.4} aria-hidden />,
    label: committee.caucus?.motionLabel ?? caucusTitle,
    detail: caucusTopic || null,
    // Who raised it: "Raised by" and the round flag only, the name as its tooltip (22 Oct 2026, owner).
    trailing: caucus.proposedBy ? <CaucusProposer proposedBy={caucus.proposedBy} size={24} fontSize={14} hideName /> : null,
  };
  // Not drawn for a Commenter (see gslControls): the dock leaves no room for the row.
  const caucusControls = !sessionEnded && !isViewOnly ? (
    <SpeakerControls
      hasSpeaker={caucusHasSpeaker}
      floorReady={caucusHasSpeaker || !!onDeck}
      timerRunning={timerRunning}
      onToggleTimer={caucusHasSpeaker ? handleToggleTimer : () => { void handleStartOnDeck(); }}
      onRestart={handleRestartTime}
      next={{
        // Never "Call first speaker" (owner, 16 Sep 2026). On deck, Start gives them the
        // floor, so Next is unavailable and says so (the GSL's rule): it never skips them.
        label: t('gsl_next'),
        title: t('speaker_ctl_next_title'),
        blockedReason: onDeck
          ? t('speaker_ctl_on_deck_start').replace('{country}', getCountryDisplayName(onDeck.country, language))
          : queue.length === 0 ? t('speaker_ctl_queue_empty') : null,
        onClick: () => { void handleNextCaucusSpeaker(); },
      }}
      onAddTime={() => setPopover('extraTime', 'toggle')}
      addTimeActive={openPopovers.extraTime}
      // R5: the progress bar above the row, Right of Reply a pill under it (never on a Tour
      // de Table), the same values the floor drew before.
      progress={floorCountry ? { percent: caucusHasSpeaker ? caucusProgress : 100, barClassName: !caucusHasSpeaker || caucusProgress > 20 ? 'bg-[#B6871F]' : 'bg-red-500' } : null}
      rtr={isTdT ? null : { onClick: toggleRtr, active: openPopovers.rightToReply }}
    />
  ) : null;

  // A Commenter reads the caucus floor the same way as the GSL: the delegation on the floor
  // big on the inline-start side, the queue beside it (owner, 17 Sep 2026). The total-time bar
  // below is unchanged, so they still see how much of the caucus is left.
  const roomOrderNumber = isRoomOrderTdT && floorCountry ? (floorCountry.match(/(\d+)$/)?.[1] ?? '1') : null;
  if (isViewOnly) {
    return (
      <>
        <CommenterFloor
          header={caucusStripHeader}
          floorCountry={floorCountry}
          floorNumber={roomOrderNumber}
          floorLabel={floorCountry ? (caucusHasSpeaker ? t('view_is_speaking') : t('gsl_on_deck')) : null}
          upcoming={queue.filter((s) => s.delegateId !== onDeck?.delegateId && s.country !== committee.caucus?.currentSpeaker)}
          formatName={(c) => (isRoomOrderTdT ? c : getCountryDisplayName(c, language))}
          // The speaker's time, derived from the persisted anchor against the database clock
          // (CommenterClock). On deck nothing runs: the slot Start will give them.
          clock={floorCountry && !sessionEnded ? (
            <CommenterClock
              base={caucusHasSpeaker ? (speakerAnchor?.base ?? speakerTimeRemaining) : onDeckSlot}
              startedAt={caucusHasSpeaker ? (speakerAnchor?.startedAt ?? null) : null}
              showPaused={caucusHasSpeaker}
              gavelAt={clampGavelSeconds(committee.dbSettings?.gavelSoundAtSeconds)}
              onPress={commenterLock?.onAttempt}
              pressTitle={commenterLock?.reason}
            />
          ) : null}
          emptyHint={<p className="text-center text-sm font-semibold" style={{ color: '#6A5A4A' }}>{t('gsl_no_speakers_queued')}</p>}
        />
        {!sessionEnded && !isTdT && (
          // How much of the caucus is left, nothing else: Extend, End and the add bar are the
          // Moderator's and a disabled copy of each only takes room from the comment dock.
          <div className="shrink-0 border-t border-[#DDD4C0] px-6 py-2 flex items-center gap-3" style={{ backgroundColor: '#F6F1E9' }}>
            <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] font-mono shrink-0">{t('gsl_total')}</span>
            <p className={`text-lg font-black font-mono shrink-0 ${liveRemaining <= 30 ? 'text-red-500' : 'text-[#1C1410]'}`}>{formatTime(liveRemaining)}</p>
            <div className="flex-1 h-2 bg-[#DDD4C0] rounded-full overflow-hidden">
              <div className="h-full bg-[#B6871F]/60 rounded-full transition-all" style={{ width: `${totalProgress}%` }} />
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {floorCountry ? (
        <>
          {/* ZONE 1 — mode marker + queue locked at top.
              The delegation HOLDING the caucus floor is drawn at #1 here (17 Sep 2026, owner:
              "move the current speaker away even if they have already started their speech").
              Before this the caucus strip showed the queue only, so the only way off the floor
              was their sidebar row — unreachable with the sidebar collapsed or the Roll Call
              tab open, and invisible mid-speech. This is NOT an X beside the caucus speaker's
              name (owner, 15 Sep 2026, still respected): it is the same #1 chip, gold ring and
              always-visible X the GSL already has. Room Order tours are excluded — their
              "Speaker N" placeholders are not delegations and the strip numbers from 2. */}
          <div className="shrink-0">
            <DraggableSpeakersQueue
              list={caucusStripList}
              header={caucusStripHeader}
              currentSpeakerDelegateId={caucusFloorEntry?.delegateId ?? null}
              onDeckDelegateId={onDeck?.delegateId ?? null}
              // The floor holder is not a queue row: strip them back out before the write, the
              // same way the GSL does, or the reorder would insert them into `caucusQueue`.
              // A Room Order tour's numbered turns have no order to keep (they are derived and
              // numbered by position), so its strip is not reorderable.
              onReorder={isViewOnly || isRoomOrderTdT ? undefined
                : (newList) => handleCaucusReorderQueue(newList.filter((s) => s.delegateId !== caucusFloorEntry?.delegateId))}
              onRemove={isViewOnly ? undefined : handleCaucusRemoveFromQueue}
              onRemoveCurrent={isViewOnly || sessionEnded || !caucusFloorEntry || !onRemoveFloorSpeaker ? undefined : onRemoveFloorSpeaker}
              isRoomOrderTdT={isRoomOrderTdT}
            />
          </div>
          {/* ZONE 2 — Flag + name + timer + progress: compresses as viewport shrinks */}
          {/* overflow-hidden: a backstop only; FLOOR_ZONE_STYLE sizes the content to fit. */}
          <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center px-4 py-2" style={FLOOR_ZONE_STYLE}>
            {isRoomOrderTdT ? (
              <div className="floor-emblem-anchor relative rounded-full bg-[#DDD4C0] shrink-0 flex items-center justify-center" style={{ width: FLOOR_DISC_CSS, height: FLOOR_DISC_CSS }}>
                <span className="font-black leading-none" style={{ color: '#1B3828', fontSize: `calc(${FLOOR_DISC_CSS} * 0.42)` }}>{(() => {
                  const match = floorCountry.match(/(\d+)$/);
                  return match ? match[1] : '1';
                })()}</span>
              </div>
            ) : (
              <SeatCircleFlag
                country={floorCountry}
                size={FLOOR_FLAG_PX}
                decorative
                loading="eager"
                className="floor-emblem-anchor"
                style={{ boxShadow: FLOOR_FLAG_SHADOW, ...FLOOR_FLAG_FIT }}
              />
            )}
            {/* No X beside the caucus speaker's name (owner, 15 Sep 2026): taking a delegation
                off the caucus floor stays on its sidebar row. */}
            <h1 className="font-black text-[#1C1410] text-center" style={{ fontSize: FLOOR_NAME_REM, margin: '8px 0', lineHeight: 1.1 }}>
              <FloorSeatName name={getCountryDisplayName(floorCountry, language)} />
            </h1>
            {onDeck && (
              <p className="text-center text-sm font-semibold" style={{ color: '#8A6A1F', marginTop: -4 }}>{t('gsl_on_deck')}</p>
            )}
            <SpeakerClock
              running={caucusHasSpeaker && timerRunning}
              locked={commenterLock}
              onToggle={!sessionEnded && !isViewOnly
                ? (caucusHasSpeaker ? handleToggleTimer : () => { void handleStartOnDeck(); })
                : undefined}
              className={`font-black font-mono tabular-nums ${caucusHasSpeaker && speakerTimeRemaining <= 10 ? 'text-[#B8844A]' : 'text-[#1C1410]'}`}
              style={{ fontSize: FLOOR_CLOCK_FONT, margin: '4px 0', lineHeight: 1.15 }}
            >
              {/* On deck nothing is seated: show the slot Start will give them. */}
              {formatTime(caucusHasSpeaker ? speakerTimeRemaining : onDeckSlot)}
              {caucusHasSpeaker && extraTimeAdded && <span className="text-base ms-2 font-normal text-[#1C1410]">{t('gsl_plus_time')}</span>}
            </SpeakerClock>
          </div>
          {/* ZONE 3 — Action buttons locked just above bottom bar */}
          {caucusControls}
        </>
      ) : (
        /* Nobody seated AND nobody queued (on deck covers every other case). */
        <div className="relative flex-1 flex flex-col items-center justify-center px-4 py-3 overflow-hidden">
          <div className="shrink-0 w-full">
            <DraggableSpeakersQueue list={[]} header={caucusStripHeader} isRoomOrderTdT={isRoomOrderTdT} />
          </div>
          {/* The shouty "No Current Speaker" heading is gone (owner, 16 Sep 2026); the marker
              above already says where the room is, so this is just the next step to take. */}
          <div className="flex-1 flex flex-col items-center justify-center w-full text-center">
            {!isViewOnly && <p className="text-center text-sm font-semibold" style={{ color: '#6A5A4A' }}>{t('gsl_add_call_first')}</p>}
          </div>
          {/* The speaker buttons stay in place with nobody on the floor: Next calls the
              first delegate in the queue, the rest say why they are waiting. */}
          {caucusControls}
        </div>
      )}

      {!sessionEnded && (
        // Same full-width treatment as the GSL add bar (FloorBarExtent). Not for a Commenter:
        // their comment dock sits under this bar, so it is not flush with the page bottom.
        <FloorBarExtent active={!isViewOnly} className="border-t border-[#DDD4C0] px-6 py-2" style={{ backgroundColor: '#F6F1E9' }}>
          {/* Total timer bar — hidden for Tour de Table */}
          {!isTdT && (
            <div className="flex items-center gap-3 mb-2">
              <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] font-mono shrink-0">{t('gsl_total')}</span>
              <p className={`text-lg font-black font-mono shrink-0 ${liveRemaining <= 30 ? 'text-red-500' : 'text-[#1C1410]'}`}>{formatTime(liveRemaining)}</p>
              <div className="flex-1 h-2 bg-[#DDD4C0] rounded-full overflow-hidden">
                <div className="h-full bg-[#B6871F]/60 rounded-full transition-all" style={{ width: `${totalProgress}%` }} />
              </div>
              {!isViewOnly && <div className="relative" ref={extendRef}>
                <button onClick={() => setShowExtendMod((v) => !v)}
                  className="px-3 py-2 rounded-lg font-bold text-xs bg-[#1B3828] hover:bg-[#2A5A3C] text-[#EDE7D8] transition-colors focus:outline-none gv-lift">
                  {t('caucus_extend')}
                </button>
                {showExtendMod && (
                  <Portal>
                  <div
                    ref={extendPopRef}
                    className="fixed bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl px-4 py-3 shadow-xl"
                    // z 48: over the floor panels (40 / 41), under every dialog (50+).
                    style={{ minWidth: '180px', zIndex: 48, left: extendPos?.left ?? 0, top: extendPos?.top ?? 0, visibility: extendPos ? 'visible' : 'hidden' }}
                  >
                    <div className="flex gap-1.5 mb-2 justify-center">
                      {(() => {
                        const halfMins = caucus.totalTime / 120;
                        const rawSuggestions = [5, 10, halfMins];
                        const suggestions = [...new Set(
                          rawSuggestions
                            .filter((m) => m > 0)
                            .map((m) => Math.round(m * 2) / 2)
                        )].sort((a, b) => a - b);
                        return suggestions.map((m) => (
                          <button key={m} onClick={() => handleExtendMod(m * 60)}
                            className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-transparent border border-[#DDD4C0] text-[#1B3828] hover:border-[#1B3828] transition-colors focus:outline-none">
                            {m % 1 === 0 ? `${m}m` : `${m}m`}
                          </button>
                        ));
                      })()}
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <input type="number" min={1} value={extendMinsMod === 0 ? '' : extendMinsMod} onChange={(e) => setExtendMinsMod(e.target.value === '' ? 0 : parseInt(e.target.value) || 0)}
                        className="flex-1 bg-[#FAF8F3] border border-[#DDD4C0] rounded-lg px-2 py-1.5 text-[#1C1410] text-xs text-center focus:outline-none focus:border-[#1B3828]" />
                      <span className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] shrink-0">m</span>
                    </div>
                    <button onClick={() => handleExtendMod(extendMinsMod * 60)}
                      className="w-full py-1.5 rounded-lg text-xs font-black bg-[#1B3828] hover:bg-[#2A5A3C] text-[#EDE7D8] transition-colors focus:outline-none gv-lift">
                      {t('gsl_add_time_extended')}
                    </button>
                  </div>
                  </Portal>
                )}
              </div>}
              {!isViewOnly && <button onClick={handleEndCaucus}
                className="px-8 py-3 rounded-lg font-black text-sm bg-[#8B2020] hover:bg-[#7A1C1C] text-white transition-colors gv-lift">
                {t('caucus_end')}
              </button>}
              {isViewOnly && commenterLock && (
                // A Commenter sees Extend and End disabled; a press explains the gavel.
                <>
                  <button type="button" aria-disabled title={commenterLock.reason} onClick={commenterLock.onAttempt}
                    className="px-3 py-2 rounded-lg font-bold text-xs bg-[#1B3828] text-[#EDE7D8] opacity-45 cursor-not-allowed focus:outline-none">
                    {t('caucus_extend')}
                  </button>
                  <button type="button" aria-disabled title={commenterLock.reason} onClick={commenterLock.onAttempt}
                    className="px-8 py-3 rounded-lg font-black text-sm bg-[#8B2020] text-white opacity-45 cursor-not-allowed focus:outline-none">
                    {t('caucus_end')}
                  </button>
                </>
              )}
            </div>
          )}
          {!isViewOnly && <CaucusAddSpeakerInput
            committee={committee}
            spokenCountries={spokenCountries}
            onAdd={handleCaucusAddToQueue}
            onAddFirst={handleCaucusAddFirst}
            onAddLast={handleCaucusAddLast}
            maxSpeakers={maxByTime}
            currentQueueLength={queue.length}
            currentSpeakerCountry={committee.currentSpeaker?.country ?? null}
            onEndCaucus={isTdT ? handleEndCaucus : undefined}
            showAbsent={showAbsent}
          />}
        </FloorBarExtent>
      )}
    </>
  );
}

// ── Session Ended Content ─────────────────────────────────────────────────────
// ── Awards signpost (conference-linked sessions ONLY) ─────────────────────────
// Awards are a CONFERENCE feature: the slate is decided on the chair's conference page
// and announced by the secretariat. The session never hosts award UI — it only points
// there, and only when `committee.sessionOrigin === 'conference'`. An anonymous
// standalone session must render NOTHING award-related (PRD hard gate), so every
// caller of this CTA checks the origin first. Both the Moderator and a Commenter may
// open it — it is deliberately NOT gated on isViewOnly.
//
// Rendered as a real anchor with a prefetched href (not a click-then-resolve
// `window.open`) so opening in a new tab never trips a popup blocker; until the
// lookup lands, or when the conference is private to anon, it points at the chair's
// conference hub, which lists every committee they chair.
//
// Since 11 Oct 2026 it renders NOTHING unless the conference set awards up and
// this committee gives at least one (`useChairAwards(...).offered`): a
// conference that never set awards up is never offered them.
function ChairAwardsCta({ code, label, className, style }: {
  code: string; label: string; className?: string; style?: React.CSSProperties;
}) {
  const target = useChairAwards(code, true);
  if (!target?.offered) return null;
  const href = target.href;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
      {label}
    </a>
  );
}

// ── Download the record (End View; 23 Sep 2026) ───────────────────────────────
// The whole session as one Excel workbook, built on this device from the committee in
// memory (src/lib/sessionRecordExport.ts). Loaded lazily: the workbook library is only
// fetched when a chair asks for the file.
function DownloadRecordButton({ committee }: { committee: Committee }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const run = async () => {
    if (state === 'busy') return;
    setState('busy');
    try {
      const { downloadSessionRecord } = await import('@/lib/sessionRecordExport');
      await downloadSessionRecord(committee);
      setState('idle');
    } catch (e) {
      console.error('Record export failed:', e);
      setState('failed');
    }
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => { void run(); }}
        disabled={state === 'busy'}
        className="inline-flex items-center gap-3 px-7 py-4 rounded-2xl font-black text-lg focus:outline-none gv-lift-dark disabled:opacity-70 disabled:cursor-wait"
        style={{ backgroundColor: '#1B3828', color: '#EED98A', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.02em' }}
      >
        <FileSpreadsheet size={24} strokeWidth={2.2} aria-hidden="true" />
        {state === 'busy' ? t('session_record_busy') : t('session_record_download')}
      </button>
      <p className="text-sm" style={{ color: state === 'failed' ? '#8B2020' : '#6A5A4A' }} role={state === 'failed' ? 'alert' : undefined}>
        {state === 'failed' ? t('session_record_failed') : t('session_record_hint')}
      </p>
    </div>
  );
}

/**
 * "Restart the session" on the End View (owner, 7 Oct 2026: committees ended by accident).
 *
 * Offered to ANY chair device, not only the Moderator: the join page forces every chair
 * on an ended room down the Commenter path, so the person who has to undo the accident
 * arrives view-only. `isViewOnly` is never a permission (AGENTS.md rule 15) and the chair
 * suffix is the real credential.
 *
 * Asks first, in the page's own inline idiom (no new modal): a restart is a write that
 * throws the room back to roll call, and pressing it by accident is the same accident
 * again. Presentation only; the write belongs to the page (`onRestart`).
 */
function RestartSessionControl({ onRestart, error }: { onRestart: () => void; error: string | null }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <div className="flex flex-col items-center gap-2 mt-6">
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl text-base font-black focus:outline-none gv-lift-dark"
          style={{ backgroundColor: '#1B3828', color: '#EED98A', fontFamily: 'var(--font-brand), sans-serif' }}
        >
          <RotateCcw size={20} strokeWidth={2.3} aria-hidden="true" />
          {t('session_restart_btn')}
        </button>
        {error && <p className="text-sm max-w-md" role="alert" style={{ color: '#8B2020' }}>{error}</p>}
      </div>
    );
  }
  return (
    <div className="mt-6 w-full max-w-md rounded-2xl px-5 py-4"
      style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0', boxShadow: '0 6px 18px rgba(28,20,16,0.06)' }}>
      <p className="text-sm mb-3" style={{ color: '#1C1410' }}>{t('session_restart_ask')}</p>
      <div className="flex items-center justify-center gap-2.5">
        <button
          type="button"
          autoFocus
          onClick={() => { setAsking(false); onRestart(); }}
          className="px-5 py-2.5 rounded-xl text-sm font-black focus:outline-none gv-lift-dark"
          style={{ backgroundColor: '#1B3828', color: '#EED98A', fontFamily: 'var(--font-brand), sans-serif' }}
        >
          {t('session_restart_yes')}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="px-4 py-2.5 rounded-xl text-sm font-bold focus:outline-none"
          style={{ backgroundColor: 'transparent', color: '#6A5A4A', border: '1px solid #DDD4C0' }}
        >
          {t('session_restart_no')}
        </button>
      </div>
      {error && <p className="text-sm mt-3" role="alert" style={{ color: '#8B2020' }}>{error}</p>}
    </div>
  );
}

function SessionEndedContent({ committee, hoursRemaining, canRestart, onRestart, restartError }: {
  committee: Committee;
  hoursRemaining: number | null;
  canRestart: boolean;
  onRestart: () => void;
  restartError: string | null;
}) {
  const { language } = useLanguage();
  const t = useT();
  const isConferenceSession = committee.sessionOrigin === 'conference';
  const awardsOffered = useChairAwards(committee.code, isConferenceSession)?.offered === true;
  const keptUntil = roomKeptUntil(committee);
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
      <h1 className="text-5xl font-black mb-4" style={{ color: '#1B3828' }}>{t('session_ended_title')}</h1>
      <p className="text-xl mb-2" style={{ color: '#1C1410' }}>{getCommitteeDisplayName(committee.name, language)}</p>
      <p className="text-lg mb-8" style={{ color: NEU.inkSoft }}>{committee.topic}</p>
      {/* The record, before the room is deleted (src/lib/sessionRecordExport.ts). */}
      <DownloadRecordButton committee={committee} />
      {/* Within REOPEN_WINDOW_HOURS of the gavel, the end can be undone. Past the window
          nothing is drawn here: a dead button would be a promise the write cannot keep. */}
      {canRestart && <RestartSessionControl onRestart={onRestart} error={restartError} />}
      {/* A conference room is never deleted; a standalone one goes at expires_at. */}
      {!isConferenceSession && keptUntil && (
        <p className="text-base mt-5" style={{ color: '#6A5A4A' }}>
          {t('session_kept_until', { when: formatKeptUntil(keptUntil, language) })}
          {hoursRemaining !== null && (
            <span style={{ color: NEU.inkSoft }}> · {t('session_hours_until_delete', { n: hoursRemaining ?? 0, s: hoursRemaining !== 1 ? 's' : '' })}</span>
          )}
        </p>
      )}
      {/* Conference-linked sessions whose conference set awards up only (see ChairAwardsCta). */}
      {isConferenceSession && awardsOffered && (
        <div className="mt-8 w-full max-w-md rounded-2xl px-6 py-5 text-start"
          style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0', boxShadow: '0 6px 18px rgba(28,20,16,0.06)' }}>
          <div className="flex items-center gap-2 mb-1.5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B6871F" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
              <path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
            </svg>
            <span className="text-sm font-black" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('chair_ended_awards_title')}</span>
          </div>
          <p className="text-sm leading-relaxed mb-4" style={{ color: '#6A5A4A' }}>{t('chair_ended_awards_body')}</p>
          <ChairAwardsCta
            code={committee.code}
            label={t('chair_ended_awards_cta')}
            className="inline-flex items-center px-5 py-2.5 rounded-xl text-sm font-black transition-colors focus:outline-none gv-lift-dark"
            style={{ backgroundColor: '#1B3828', color: '#EED98A', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.04em' }}
          />
        </div>
      )}
      <p className="text-xs mt-8" style={{ color: NEU.inkSoft }}>{t('session_adjourned_hint')}</p>
    </div>
  );
}

// ── Main Chair Session ────────────────────────────────────────────────────────
function ChairSessionInner({ params }: { params: Promise<{ code: string }> }) {
  const t = useT();
  const { language } = useLanguage();
  const { code } = use(params);
  const router = useRouter();
  const { updateSetting, getSettings, hydrateSettings } = useSettingsStore();
  const searchParams = useSearchParams();
  // A chair's identity is ONLY ?chairName=. Some navigations back into the session drop it
  // (the voting page's "Back to Session" still does — see report), and an empty chairName
  // makes isViewOnly unreachable: this device then believes it holds the gavel forever.
  // Fall back to the rejoin blob we wrote for THIS committee before defaulting to ''.
  // Read in an effect, never during render — localStorage does not exist on the server.
  const urlChairName = searchParams.get('chairName') ?? '';
  // The secretariat's silent view (owner, 23 Oct 2026): an organiser opens any chair room
  // of their conference from the live wall (`secretariatRoomHref`, src/lib/secretariatView.ts)
  // with no password, no warning and no trace. It has NO chair name, so it never joins
  // chair_names, the presence channel or the chat's chair list; it is forced to a
  // Commenter below (never the gavel, never a claim), takes no device lock, writes no rejoin
  // blob and draws no write affordance a Commenter would get (chat is read only, no resume,
  // no waiting-room answers, no restart). Access is the ordinary 'organizer' verdict of
  // useSessionAccess; an open dais needs nothing. A UI gate like isViewOnly (rule 15).
  const silentViewer = searchParams.get(SECRETARIAT_VIEW_PARAM) === '1';
  const [rejoinChairName, setRejoinChairName] = useState('');
  useEffect(() => {
    if (urlChairName || silentViewer) { setRejoinChairName(''); return; }
    try {
      const raw = localStorage.getItem('gavelling-rejoin');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { code?: string; chairName?: string };
      if (typeof parsed?.chairName !== 'string' || !parsed.chairName) return;
      if ((parsed.code ?? '').toUpperCase() !== code.toUpperCase()) return;
      setRejoinChairName(parsed.chairName);
    } catch { /* malformed blob — stay anonymous */ }
  }, [urlChairName, code, silentViewer]);
  const myChairName = silentViewer ? '' : (urlChairName || rejoinChairName);
  const { user, session, loading: authLoading } = useAuth();
  const [committee, setCommittee] = useState<Committee | null>(null);
  const [loading, setLoading] = useState(true);
  // The initial room read failed (after its retries): an inline Retry, never "not found".
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Conference-session access guard (Phase 2 #8). Standalone sessions stay anonymous
  // ('allowed'); a conference session requires a signed-in user who is a chair of THIS
  // committee, so a crafted /chair/CODE url can't drop a non-chair into the chair view.
  // useSessionAccess: keyed on the user id (an hourly token refresh used to flash the
  // loader over the live room), keeps a settled page on screen during a re-check, and turns
  // a failed check into an inline retry instead of a verdict.
  const chairAccess = useSessionAccess({ code, gate: 'dais', allow: isChairAccessKind });
  const accessState = chairAccess.state === 'standalone' ? 'allowed' : chairAccess.state;

  // Committee emblem for the sidebar. The sessions `committees` table has no logo column,
  // so the artwork is resolved in this order:
  //   1. conference_committees.logo_url, then the CONFERENCE's logo_url: a conference-created
  //      session (session_origin = 'conference'). Both tables have an anon `true` SELECT
  //      policy ("Anyone can read ... by link"), so a chair who joined an open dais with the
  //      code, signed out, gets the artwork too. Standalone sessions never run the query.
  //   2. matchPresetEmblem(name): the committee's OWN emblem, derived from the name the
  //      chair typed ("UN Security Council" wears the real UN mark).
  //   3. null → CommitteeIdentityBadge's default, the UN emblem, then gold initials.
  const [committeeEmblem, setCommitteeEmblem] = useState<{ logoUrl: string | null; abbreviation: string | null }>({ logoUrl: null, abbreviation: null });
  const isConferenceRoom = committee?.sessionOrigin === 'conference';
  useEffect(() => {
    let cancelled = false;
    if (!isConferenceRoom) { setCommitteeEmblem({ logoUrl: null, abbreviation: null }); return; }
    (async () => {
      try {
        const { data } = await supabase
          .from('conference_committees')
          .select('logo_url, abbreviation, conferences(logo_url)')
          .eq('session_code', code.toUpperCase())
          .limit(1)
          .maybeSingle();
        if (cancelled || !data) return;
        const row = data as unknown as {
          logo_url: string | null;
          abbreviation: string | null;
          conferences: { logo_url: string | null } | { logo_url: string | null }[] | null;
        };
        const conf = Array.isArray(row.conferences) ? row.conferences[0] : row.conferences;
        setCommitteeEmblem({ logoUrl: row.logo_url || conf?.logo_url || null, abbreviation: row.abbreviation ?? null });
      } catch { /* no row or no read access: preset match, then the UN emblem */ }
    })();
    return () => { cancelled = true; };
  }, [code, isConferenceRoom]);
  const [sessionSuspended, setSessionSuspended] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  // Unexpired organiser broadcasts for THIS committee. Refetched on load and on every
  // `session_broadcasts` realtime event; the notification cards and the scheduled effects
  // are both derived from it, never from the realtime payload directly.
  const [broadcasts, setBroadcasts] = useState<SessionBroadcast[]>([]);
  const [suspendTab, setSuspendTab] = useState<'suspend' | 'session'>('suspend');
  const [endedTab, setEndedTab] = useState<'ended' | 'session'>('ended');
  const [hoursRemaining, setHoursRemaining] = useState<number | null>(null);
  // The End View's restart affordance (owner, 7 Oct 2026). `canRestart` is re-derived on the
  // same one-minute cadence as `hoursRemaining`, never per second, so the button leaves by
  // itself when the 24 h window closes. RULES 3 and 4 are untouched: no committee state, no
  // updateLocal, no write.
  const [canRestart, setCanRestart] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showRollCall, setShowRollCall] = useState(true);
  /**
   * Draggable roster-sidebar width. Starts at the historical w-[22rem] so the
   * server-rendered markup matches; the stored preference is adopted in an
   * effect below, because localStorage cannot be read during render.
   *
   * AGENTS.md RULE 3/4: this is its own isolated atom, exactly like
   * speakerTimeRemaining. It never enters the committee object, so it can
   * never call updateLocal and can never move `localUpdateTime`. The drag
   * itself does not even come through here — ChairSidebarShell paints the slot and
   * panel straight onto the DOM per frame and commits once on release.
   */
  // null = no stored preference: ChairSidebarShell then uses a proportion of the screen.
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(null);
  /** The sidebar folded to its floating flag column (per reader, localStorage). Same isolation as the width. */
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  // The mid-session Roll Call is a pop-up now (RollCallDialog, chair console R5, Nov 2026);
  // the sidebar no longer switches into status mode, so `showSliders` stays false.
  const [showRollCallDialog, setShowRollCallDialog] = useState(false);
  const [showMotions, setShowMotions] = useState(false);
  const [showDocuments, setShowDocuments] = useState(false);
  /** A document introduction (order of proceedings or a timed stage) is on screen. It sits
   *  under the top bar, and the bar is lifted over it so its Gavel, code, Chat, Scoreboard
   *  and Settings keep working (17 Sep 2026). Set by DocumentsModal. */
  const [docIntroActive, setDocIntroActive] = useState(false);
  // Top bar in two rows when the tabs have no room beside the icon cluster (18 Sep 2026).
  // Refs + one measurement hook; nothing here runs per second.
  const topBarRef = useRef<HTMLElement | null>(null);
  const topBarNavRef = useRef<HTMLElement | null>(null);
  const topBarClusterRef = useRef<HTMLDivElement | null>(null);
  const topBarTwoRows = useTopBarTwoRows(topBarRef, topBarNavRef, topBarClusterRef, [
    language,
    committee && committee.phase !== 'pre-session' && !sessionEnded && !docIntroActive ? 'tabs' : 'none',
    (committee?.pendingMotions ?? []).filter((m) => m.type !== ('join-request' as string) && (m.type as string) !== 'gsl-request').length,
    (committee?.documents ?? []).filter((d) => d.status === 'submitted').length,
  ].join('|'));
  // The session-code presenter: the rect of the button it grows from, null = closed.
  const [codePresenterOrigin, setCodePresenterOrigin] = useState<DOMRect | null>(null);
  const closeCodePresenter = useCallback(() => setCodePresenterOrigin(null), []);
  const [speakerTimeLimit, setSpeakerTimeLimitLocal] = useState(90);
  const [speakerTimeLimitInput, setSpeakerTimeLimitInput] = useState<string>('90');
  const [showSettings, setShowSettings] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  // Bumped by every realtime `feedback` event. Passed to the comment dock and the
  // scoreboard as a refetch key so both stay live while open.
  const [feedbackVersion, setFeedbackVersion] = useState(0);
  // Bumped by every `session_broadcasts` realtime event and every successful catch-up: the
  // broadcast list behind the Secretariat messages in the chat (src/lib/broadcastHistory.ts)
  // re-reads on it. Never per second.
  const [broadcastVersion, setBroadcastVersion] = useState(0);
  const [showChat, setShowChat] = useState(false);
  const [chatReadCounts, setChatReadCounts] = useState<Record<string, number>>({});
  // Resume-from-suspend UI state. `resumeBusy` also double-taps the button, so one chair
  // cannot fire two claims at once. `resumeError` surfaces a failure the chair can act on
  // instead of a console.error nobody sees. `resumeStuckSince` starts ticking the moment we
  // observe ANOTHER chair holding the latch, so a latch abandoned mid-resume can be taken
  // over rather than bricking the committee.
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [resumeStale, setResumeStale] = useState(false);
  // Only one of these can be open at a time
  // Add time and Right of Reply are INDEPENDENT floating panels (owner, 15 Sep 2026): the
  // chair may keep both open at once. Each has its own flag; nothing else closes one when
  // the other opens.
  const [openPopovers, setOpenPopovers] = useState<FloorPopovers>({ extraTime: false, rightToReply: false, yield: false });
  const setPopover = useCallback((which: FloorPopover, open: boolean | 'toggle') => {
    setOpenPopovers((p) => {
      const next = open === 'toggle' ? !p[which] : open;
      return p[which] === next ? p : { ...p, [which]: next };
    });
  }, []);
  // A Commenter who tries a Moderator-only control gets ONE notice explaining the gavel
  // (src/lib/commenterNotice.ts). Stable identity (refs), so memoised panels do not
  // re-render on every page render. UI only (rule 15): nothing is written.
  const moderatorNameRef = useRef('');
  const notifyCommenter = useCallback(() => { notifyCommenterOnly(t, moderatorNameRef.current); }, [t]);
  const [extraTimeSecs, setExtraTimeSecs] = useState('');
  const [extraTimeAdded, setExtraTimeAdded] = useState(false);
  const [caucusLoading, setCaucusLoading] = useState(false);
  const [caucusPanelLocked, setCaucusPanelLocked] = useState(false);
  const [unmodLoading, setUnmodLoading] = useState(false);

  // RTR overlay — completely independent of GSL
  const [rtrOpen, setRtrOpen] = useState(false);
  const [rtrCountry, setRtrCountry] = useState('');
  const [rtrSeconds, setRtrSeconds] = useState(30);
  const [rtrTimerActive, setRtrTimerActive] = useState(false);
  const [rtrTimeRemaining, setRtrTimeRemaining] = useState(30);
  const rtrIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Isolated timer atom — ticks never touch the `committee` object, preventing
  // whole-tree re-renders every second.
  const [speakerTimeRemaining, setSpeakerTimeRemaining] = useState(90);
  // Bumped on every seat of the speaker clock (never by a tick): the gavel knock's anchor
  // identity, so a value that JUMPED below the mark is never read as a countdown step.
  const [speakerClockEpoch, setSpeakerClockEpoch] = useState(0);
  // ── The speaker clock's ANCHOR, and the only thing the tick reads ────────────
  // This pair mirrors current_speaker.{time_remaining, started_at} exactly, so the
  // chair renders the SAME function of the SAME two numbers that every other surface
  // renders (speakerRemainingNow). Before this existed the tick did `prev - 1`, which
  // is a different clock: it counts INTERVAL FIRINGS, not seconds. A browser coalesces
  // the firings of a background/throttled/blocked tab into one, so the chair's clock
  // silently ran slow and never reconverged — measured at 15s lost to a single 12s
  // stall, permanently. Deriving from the anchor makes a missed tick cost nothing: the
  // next one lands on the right number.
  const speakerAnchorRef = useRef<{ base: number; startedAt: string | null }>({ base: 90, startedAt: null });
  /* The single writer for the speaker clock. `startedAt` null = paused, and `base` is
     then the literal truth. ALWAYS seat both together — a base without its anchor (or
     vice versa) is the desync. Reader only: never touches `committee`, never sets
     localUpdateTime (RULE 3 / RULE 4). */
  // The same anchor as STATE, for the Commenter's floor clock (CommenterClock), which
  // re-derives from it against the database clock on its own repaint interval. Set only here,
  // i.e. only when the anchor is seated (a press or a current_speaker event), never per tick.
  const [speakerAnchor, setSpeakerAnchor] = useState<{ base: number; startedAt: string | null }>({ base: 90, startedAt: null });
  const seatSpeakerClock = useCallback((base: number, startedAt: string | null) => {
    const safeBase = Number.isFinite(base) ? Math.max(0, Math.round(base)) : 0;
    speakerAnchorRef.current = { base: safeBase, startedAt: startedAt ?? null };
    setSpeakerAnchor({ base: safeBase, startedAt: startedAt ?? null });
    setSpeakerTimeRemaining(speakerRemainingNow(safeBase, startedAt ?? null));
    setSpeakerClockEpoch((n) => n + 1);
  }, []);
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [headChairName, setHeadChairName] = useState<string | null>(null);
  // One device per name holds the gavel (src/lib/gavelDevice.ts). `gavelElsewhere` = this
  // chair's name holds it but another device is the Moderator: the take-back banner shows.
  const [gavelElsewhere, setGavelElsewhere] = useState(false);
  const gavelDeviceId = useMemo(() => getGavelDeviceId(code), [code]);
  // A device that just claimed pins its own id for 4s, so a refetch that was already in
  // flight before its write landed cannot bounce the role. `gavelPinTick` re-derives once
  // when the pin expires. Cost: if two same-name devices claim within the same 4s, the
  // loser keeps acting as Moderator until its pin expires, then converges on the DB value.
  const gavelPinRef = useRef<{ device: string; until: number } | null>(null);
  const [gavelPinTick, setGavelPinTick] = useState(0);
  const gavelPinNow = () => {
    const pin = gavelPinRef.current;
    return pin && Date.now() < pin.until ? pin.device : null;
  };
  // One device per signed-in ACCOUNT (src/lib/useChairDeviceLock.ts). Supersedes the
  // same-name rule for accounts: the older device is kicked out, not demoted. While kicked
  // it derives Commenter (so every Moderator-only effect and write stops), never claims
  // the gavel, and renders only ChairDeviceKickModal. Anonymous chairs: inert.
  const deviceLock = useChairDeviceLock({
    code,
    committeeId: committee?.id,
    userId: user?.id,
    accessToken: session?.access_token,
    enabled: accessState === 'allowed' && !!committee?.id && !committee?.endedAt && !silentViewer,
  });
  const gavelRoleOf = (c: Committee | null | undefined) => {
    const role = deriveGavelRole(c, myChairName, gavelDeviceId, gavelPinNow());
    // The secretariat's silent view is always a Commenter: with no chair name and no device
    // recorded, deriveGavelRole would otherwise make it the Moderator of an empty dais.
    if (silentViewer) return { ...role, nameHolds: false, heldElsewhere: false, isModerator: false };
    return deviceLock.kicked ? { ...role, heldElsewhere: false, isModerator: false } : role;
  };
  // Gavel chip: live presence dots + the transient handover toast.
  const [onlineChairs, setOnlineChairs] = useState<Set<string>>(new Set());
  const [headOffline, setHeadOffline] = useState(false);
  const [gavelToast, setGavelToast] = useState<{ tone: 'lost' | 'gained'; text: string } | null>(null);
  const lastSeenRef = useRef<Map<string, number>>(new Map());

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  // Set by the speaker tick when the clock reaches zero on its own (not a pause). Holds the
  // TURN KEY of the speaker whose clock ran out, so the one re-anchor below is skipped if
  // the floor has changed hands since (a fast Next).
  const speakerExpiredRef = useRef<{ turn: string | null } | null>(null);
  const speakerTurnKeyRef = useRef<string | null>(null);
  const [extraTimeCapMsg, setExtraTimeCapMsg] = useState<number | null>(null);
  const timerRunningRef = useRef(false);
  const isViewOnlyRef = useRef(false);
  // The realtime → state pipeline (src/lib/sessionSync.ts): per-slice fetches, one counter
  // PER SLICE, coalesced, catch-up on wake / reconnect / online. Held in a ref so automatic
  // Moderator writes can ask whether local state is fresh first (R-6).
  const syncRef = useRef<SessionSync | null>(null);
  // When this device last saw a moderated caucus end (item 6, see handleRemoveFromSpeakersList).
  const modCaucusEndedAtRef = useRef(0);
  const [connection, setConnection] = useState<ConnectionState>('reconnecting');
  // Bumped when a catch-up's fetches have all returned, so the automatic-write effects that
  // stood down while it ran get to run again against the fresh state (R-6).
  const [catchUpTick, setCatchUpTick] = useState(0);
  // Delegate statuses this chair has written but not yet seen confirmed by a DB refetch.
  // A refetch whose snapshot predates our write would otherwise repaint the roll-call
  // slider with the pre-click status. Pinned until DB truth agrees, or the TTL expires
  // (backstop for a write that failed outright).
  const pendingStatusWrites = useRef<Record<string, { value: DelegateStatus; at: number }>>({});
  // Offline resilience: the newest status press per delegate on this device, so the result of
  // an older (parked, then superseded) write never re-pins or rolls back a newer press.
  const statusTapRef = useRef<Record<string, number>>({});
  // Set by the loader when it reconstructs the speaker clock from current_speaker.started_at
  // / time_remaining, so the caucus seeding effect knows not to overwrite it (H5).
  const speakerClockHydratedRef = useRef(false);
  const committeeIdRef = useRef('');
  const committeeCodeRef = useRef('');
  const chairSuffixRef = useRef<string | undefined>(undefined);
  const committeePhaseRef = useRef('');
  const speakerTimeLimitRef = useRef(speakerTimeLimit);
  // Accumulates seconds granted via +time to the CURRENT speaker so speaking-time logging
  // counts against the extended limit, not the base — otherwise a speaker given extra time
  // who yields early underflows to a negative value and their speech is silently dropped.
  // Reset on every speaker transition (Next / Call First / Restart).
  const extraTimeAddedSecsRef = useRef(0);
  // Add time pressed for the delegation ON DECK (owner, 16 Sep 2026: "add more time even if
  // it is the first speaker"). Nobody is seated, so there is no current_speaker row to grant
  // to: the seconds are held here, keyed by the on-deck delegate, shown on the floor clock,
  // and folded into the slot when Start seats them (`handleStartOnDeck`). Nothing is written,
  // logged or started by the grant. A different delegation coming on deck ignores it.
  const [onDeckGrant, setOnDeckGrant] = useState<{ id: string; secs: number } | null>(null);
  // Mutable map of delegateId → current status — updated immediately on each cycle
  // so rapid clicks read the post-click status, not the pre-re-render (stale) status.
  const delegateStatusRef = useRef<Map<string, DelegateStatus>>(new Map());
  // ── Notification plumbing ────────────────────────────────────────────────
  // The GSL card's buttons must call the SAME approve/deny handlers as the banner,
  // but those are declared after the loading early-return while the effect that
  // raises the card must live before it. A ref assigned during render (same pattern
  // as timerRunningRef above) bridges the two and keeps the closures fresh, so a
  // card raised minutes ago never fires a stale-committee write.
  const gslActionsRef = useRef<{
    approve: (motionId: string, delegateId: string, country: string) => void | Promise<void>;
    deny: (motionId: string) => void | Promise<void>;
  }>({ approve: () => {}, deny: () => {} });
  // Motion ids we have already raised a card for. Presence here means "raised at some
  // point", NOT "still on screen" — a card that timed out must not be re-raised by the
  // next render of the same still-pending motion (rule 1: notify() restarts the TTL).
  const raisedGslKeysRef = useRef<Set<string>>(new Set());
  // What each raised GSL request card was raised FOR (23 Oct 2026): the request's topic (a
  // phone's "Request again" touches it) and the newest Realtime nudge for it. A card whose x
  // was pressed is still in `raisedGslKeysRef` (raised once, so a refetch never re-raises it
  // unasked) but no longer on the stack: it is DISMISSED, and comes back only when the phone
  // nudges again (a new topic or a new nudge), never on its own.
  const raisedGslForRef = useRef<Map<string, { topic: string; nudge: number }>>(new Map());
  const [gslNudges, setGslNudges] = useState<Record<string, number>>({});
  // Broadcast ids this device has already raised a card for, and ids whose action this
  // device has already executed. Both mean "already handled at some point", not "still on
  // screen" — a dismissed card must not be re-raised by the next refetch, and a fired
  // suspend must not fire twice if the row is re-delivered.
  const raisedBroadcastKeysRef = useRef<Set<string>>(new Set());
  const firedBroadcastsRef = useRef<Set<string>>(new Set());
  // Same bridge pattern as gslActionsRef: reassigned every render so a timer armed minutes
  // ago fires against the CURRENT committee row, gavel state and chair suffix — never a
  // stale closure that would write to a committee this device has since stopped chairing.
  const broadcastEffectRef = useRef<(b: SessionBroadcast) => void>(() => {});
  // Chat message ids already accounted for. Seeded with the whole backlog on first load
  // so a refresh does not burst a card for every historical message.
  const seenChatIdsRef = useRef<Set<string> | null>(null);
  const seenChatCommitteeRef = useRef<string | null>(null);
  // The committee as of the last render, for timers that must judge the CURRENT state (the
  // held-floor orphan check, src/lib/gslFloorReturn.ts). Assigned during render below.
  const committeeNowRef = useRef<Committee | null>(null);
  timerRunningRef.current = timerRunning;
  speakerTurnKeyRef.current = speakerTurnKey(committee);
  isViewOnlyRef.current = isViewOnly;
  speakerTimeLimitRef.current = speakerTimeLimit;
  committeePhaseRef.current = committee?.phase ?? '';
  committeeCodeRef.current = committee?.code ?? '';
  chairSuffixRef.current = committee?.dbChairJoinSuffix ?? undefined;
  committeeNowRef.current = committee;

  // Merge a freshly fetched delegates array over this chair's still-unconfirmed status writes.
  // Only rows this device just wrote are pinned; every other row is taken from the DB, so a
  // delegate's own status change or a co-chair's roll call still lands. Each pin releases the
  // moment DB truth agrees with it — or after the TTL, if the write never landed at all.
  // Pins for ids missing from `fresh` (a deleted delegate) simply age out on the TTL.
  // Offline resilience: every press this device has not managed to save yet (parked, backing
  // off, queued, or re-issued after a reload: src/lib/pendingRollCall.ts) is laid over the
  // fetched rows FIRST, for as long as it is pending, not for a fixed time. The pins below
  // then cover the short gap between a write landing and a refetch that predates it.
  const applyPinnedStatuses = (incoming: Delegate[]): Delegate[] => {
    const fresh = OFFLINE_RESILIENCE ? overlayPendingRollCall(committeeCodeRef.current || code, incoming) : incoming;
    const pins = pendingStatusWrites.current;
    if (Object.keys(pins).length === 0) return fresh;
    const now = Date.now();
    return fresh.map((d) => {
      const pin = pins[d.id];
      if (!pin) return d;
      // DB agrees, or the pin is stale — hand control back to the authoritative row.
      if (d.status === pin.value || now - pin.at >= STATUS_PIN_TTL_MS) {
        delete pins[d.id];
        return d;
      }
      return { ...d, status: pin.value };
    });
  };


  useEffect(() => {
    if (committee) document.title = `${abbreviateCommitteeName(committee.name)} - Gavelling Session`;
    return () => { document.title = 'Gavelling'; };
  }, [committee?.name]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    // S6: an unmount (or a code / seatSpeakerClock change) while the load is in flight must
    // start nothing: no state writes, no sync, no heartbeat, no listeners, no channel.
    let cancelled = false;
    async function load() {
      // A failed read is not "not found": retried with backoff, then an inline Retry.
      const result = await getCommitteeByCodeWithRetry(code, { isCancelled: () => cancelled });
      if (cancelled) return;
      if (result.status === 'error') { setLoadFailed(true); setLoading(false); return; }
      setLoadFailed(false);
      // A Room Order tour's queue AND floor come from its caucus JSONB: the placeholders can
      // never be stored in speakers_list or current_speaker (src/lib/roomOrderQueue.ts).
      const found = result.status === 'ok' ? withRoomOrderQueue(result.committee, { floor: true }) : null;
      if (found) {
        // Set-only on purpose, and both flags start false: a row whose `ended_at` is null
        // (a room restarted within the 24 h window, owner 7 Oct 2026) renders no overlay at
        // all and opens straight on its `pre-session` roll call.
        if (found.suspendedAt) {
          setSessionSuspended(true);
        } else if (found.endedAt) {
          setSessionEnded(true);
        }
      }
      if (found) {
        // Clean up orphaned suspend/end-debate motions left from cycles where the delete silently failed
        const staleMotions = (found.pendingMotions ?? []).filter(
          (m) => m.type === 'suspend-debate' || m.type === 'end-debate'
        );
        if (staleMotions.length > 0 && !silentViewer) {
          staleMotions.forEach((m) => removePendingMotionInDB(m.id, found.code, found.dbChairJoinSuffix ?? undefined));
          found.pendingMotions = (found.pendingMotions ?? []).filter(
            (m) => m.type !== 'suspend-debate' && m.type !== 'end-debate'
          );
        }
      }
      // Offline resilience: roll-call presses left unsaved by a reload while offline (or by
      // another tab that closed) are re-issued now and shown over the loaded roster.
      let detachRollCall: (() => void) | undefined;
      if (found && OFFLINE_RESILIENCE) {
        detachRollCall = resumePendingRollCall(found.code, found.dbChairJoinSuffix ?? undefined, {
          onAdopted: () => setCommittee((prev) => prev ? { ...prev, delegates: overlayPendingRollCall(prev.code, prev.delegates) } : prev),
          onRefused: () => syncRef.current?.mark('delegates', 0),
        });
        found.delegates = overlayPendingRollCall(found.code, found.delegates);
        unsubscribe = detachRollCall;
      }
      // Offline resilience (29 Nov 2026, the Philippines conference): phase, caucus and list
      // writes this browser left unsent (a reload or a closed tab on a dropped connection) are
      // sent again and shown at once, but ONLY while this device is still the Moderator, the
      // gavel was not moved to another device meanwhile, and the room is live. Otherwise they
      // are discarded and the chair is told, so nothing old lands on a room someone else ran.
      if (found && OFFLINE_RESILIENCE && !silentViewer) {
        const pendingRoom = takePendingRoomWrites(found.code, found.id);
        if (pendingRoom) {
          const role = deriveGavelRole(found, myChairName, getGavelDeviceId(found.code), null);
          const live = !found.endedAt && !found.suspendedAt;
          // A pre-session roll call, a vote or a break started after these writes: the row part is stale.
          if (found.phase === 'pre-session' || found.phase === 'voting' || found.phase === 'adjourned') {
            delete pendingRoom.row.phase;
            delete pendingRoom.row.caucus;
          }
          if (live && myChairName && role.isModerator && pendingRoomWriteCount(pendingRoom) > 0) {
            const overlaid = withRoomOrderQueue(applyPendingRoomWrites(found, pendingRoom), { floor: true });
            found.phase = overlaid.phase;
            found.caucus = overlaid.caucus;
            found.speakersList = overlaid.speakersList;
            found.caucusQueue = overlaid.caucusQueue;
            reissuePendingRoomWrites(found.id, found.code, found.dbChairJoinSuffix ?? undefined, pendingRoom);
            notify({ key: 'room-writes-restored', kind: 'info', title: t('cc_unsaved_restored_title'), body: t('cc_unsaved_restored_body'), ttlMs: NOTIFY_TTL.notice, urgent: true });
          } else if (live && pendingRoomWriteCount(pendingRoom) > 0) {
            const holder = found.dbHeadChair || found.chairNames?.[0] || '';
            notify({
              key: 'room-writes-lost', kind: 'info', level: 'error', title: t('cc_unsaved_lost_title'),
              body: role.heldElsewhere || !holder || holder === myChairName ? t('cc_unsaved_lost_device') : t('cc_unsaved_lost_gavel', { name: holder }),
              ttlMs: null, urgent: true,
            });
          }
        }
      }
      setCommittee(found ?? null);
      if (found) {
        setSpeakerTimeLimitLocal(found.speakerTimeLimit);
        if (found.speakerStartedAt) {
          // Timer was running when the chair left — compute real elapsed time and resume.
          // The base is current_speaker.time_remaining (the value AT the anchor), NOT the
          // committee speaker limit: nextSpeaker() writes the limit into time_remaining
          // when it seats someone, a pause syncs the true remainder, and a moderated caucus
          // seats speakers with the CAUCUS speaking time. Using speakerTimeLimit therefore
          // rewound a paused-then-resumed GSL speaker and reset every caucus speaker to the
          // committee default (H5).
          seatSpeakerClock(found.speakerTimeRemaining, found.speakerStartedAt);
          if (speakerRemainingNow(found.speakerTimeRemaining, found.speakerStartedAt) > 0) setTimerRunning(true);
        } else {
          seatSpeakerClock(found.speakerTimeRemaining, null);
        }
        // The load has authoritatively reconstructed the speaker clock from the DB anchor.
        // Tell the caucus seeding effect below not to clobber it on its first pass (H5).
        speakerClockHydratedRef.current = true;
        committeeIdRef.current = found.id;
        if (found.dbSettings) {
          // DB is the source of truth for committee settings (thresholds, veto, motions, etc.).
          // `headChair` is stripped on the way IN (MUST NEVER HAPPEN #12): it is not a
          // CommitteeSettings field, it goes stale the instant another chair takes the gavel,
          // and SettingsPanel's `upd` posts the whole store blob back — a hydrated copy would
          // silently revert the gavel to whoever held it at page load.
          // `agendaTopicIndex` likewise: only the agenda picker writes it, and a hydrated copy
          // would revert a later choice made on another device.
          // `headChairDevice` is the gavel's device half (src/lib/gavelDevice.ts): same reason.
          // `votingReturnPhase` too. The one list of these keys is NON_HYDRATED_SETTING_KEYS.
          hydrateSettings(found.code, stripNonHydratedSettings(found.dbSettings));
        }
        if (found.dbChairJoinSuffix) {
          updateSetting(found.code, 'chairJoinSuffix', found.dbChairJoinSuffix);
        }
        // Written while the room is live AND while an ended room can still be restarted
        // (owner, 7 Oct 2026): the blob is what brings a chair who ended the committee by
        // accident back to it. Past the window the canRestart effect forgets it.
        // A conference room's window is read after load (useConferenceRoomEndsAt), so its
        // blob is kept here and the canRestart effect forgets it once that window has passed.
        // A silent secretariat viewer never writes it: it would name another chair.
        if (!silentViewer && (!found.endedAt || found.sessionOrigin === 'conference' || canReopenEndedRoom(found, serverNow()))) {
          const foundSettings = getSettings(found.code);
          localStorage.setItem('gavelling-rejoin', JSON.stringify({
            code: found.code,
            chairName: myChairName || (found.chairNames[0] ?? 'Chair'),
            committeeTitle: found.name ?? found.topic ?? found.code,
            savedAt: Date.now(),
            chairSuffix: foundSettings.chairJoinSuffix || null,
          }));
        }
      }
      setLoading(false);
      if (cancelled) return;
      if (found) {
        // A chair who joins late, or reloads mid-session, still gets any live organiser
        // broadcast — realtime only ever delivers what arrives AFTER the socket opens. The
        // active list is derived from the broadcast history read (`useBroadcastHistory`, which
        // reads once the committee id is set), so there is no second read of the table here.
        const cid = found.id;
        // Milliseconds left in RULE 4's debounce window. A Commenter owns no session state and
        // writes none, so it never debounces: doing so would silently drop phase/caucus changes
        // it can only learn remotely, leaving it (and its feedback dock) on a caucus the
        // committee has already left.
        const debounceLeft = () => (isViewOnlyRef.current ? 0 : Math.max(0, 3000 - (Date.now() - localUpdateTime.current)));
        // R-1: an optimistic local write happened AFTER this fetch started, so the snapshot
        // predates the chair's own click. Never apply it over that click; fetch again.
        const wroteSince = (meta: FetchMeta) => localWriteSeq.current !== meta.localWriteSeqAtStart;
        // R-3: what the window swallows is fetched once more when the window closes.
        const afterWindow = () => Math.max(250, debounceLeft() + 50);
        const STALE_RETRY_MS = 250;
        // Item 6 (Oct 2026): the sync helpers drop the floor holder from the GSL as a
        // transient duplicate. That is right only when the floor holder IS a GSL speaker. In a
        // moderated caucus / Tour de Table it is the caucus speaker, who may also hold a GSL
        // place (RULE 1), so the GSL is taken exactly as stored there.
        const listsApplied = (prev: Committee, lists: Parameters<typeof withLists>[1]): Committee => {
          const next = withLists(prev, lists);
          return gslDedupeApplies(prev) ? next : { ...next, speakersList: lists.speakersList };
        };
        // A Room Order tour's floor is `caucus.currentSpeaker` (the current_speaker row can
        // never hold a placeholder), so a fetched row never empties it (roomOrderQueue.ts).
        const currentSpeakerApplied = (prev: Committee, cs: Parameters<typeof withCurrentSpeaker>[1], includeRemaining: boolean): Committee => {
          const next = withRoomOrderQueue(withCurrentSpeaker(prev, cs, { includeRemaining }), { floor: true });
          return gslDedupeApplies(prev) ? next : { ...next, speakersList: prev.speakersList };
        };
        // Offline resilience (phase 1): while THIS Moderator device has a write for a slice in
        // flight, queued or parked, a fetched copy of that slice predates it: treat it like the
        // debounce window, and fetch it once more (as a catch-up read) when the write lands.
        // Commenters are never held. Null with the kill switch off.
        const pendingGuard = OFFLINE_RESILIENCE ? createPendingSliceGuard(cid, (slice) => sync.refetch(slice)) : null;
        const heldFor = (slice: 'row' | 'lists' | 'currentSpeaker') => pendingGuard?.holds(slice, isViewOnlyRef.current) ?? false;
        const heldRetry = () => Math.max(afterWindow(), PENDING_RECHECK_MS);

        const sync = startSessionSync({
          committeeId: cid,
          tables: ['committees', 'delegates', 'speakers_list', 'current_speaker', 'motions', 'documents', 'messages', 'feedback', 'session_broadcasts'],
          slices: ALL_SYNC_SLICES,
          getLocalWriteSeq: () => localWriteSeq.current,
          onConnection: setConnection,
          // Only a Commenter is passive (jittered, rationed catch-ups); the Moderator behaves as always.
          passive: () => isViewOnlyRef.current,
          skipQuickReturn: true,
          onCatchUp: (phase) => {
            if (phase !== 'done') return;
            setCatchUpTick((n) => n + 1);
            // Broadcasts are never fetched by the sync's slices: an organiser broadcast sent
            // while this device was offline would raise no card and miss the chat until a
            // reload. Re-read (organiser-owned, outside RULE 4's debounce like the event): ONE
            // history read, which also refreshes the active list.
            setBroadcastVersion((v) => v + 1);
            // feedback rows are never refetched by the sync itself (its events only bump this
            // counter), so a note written by another chair while this device was offline would
            // stay unseen: after a successful catch-up, ask the dock and the scoreboard to re-read.
            setFeedbackVersion((v) => v + 1);
          },
          onEvent: (table) => {
            // Broadcasts first, and outside the debounce entirely. They are organiser-owned:
            // this device never writes the table, so there is no optimistic state to protect,
            // and swallowing one because the chair happened to press Next three seconds ago
            // would drop the message that pauses the committee.
            if (table === 'session_broadcasts') {
              setBroadcastVersion((v) => v + 1);
              return true;
            }
            // Chair notes + factor ratings, also outside the debounce. `feedback` is not
            // optimistic speaker/timer/caucus state, so RULE 4 does not apply and swallowing
            // the echo would only make a second chair's note invisible until a remount. We bump
            // a counter rather than refetch: the two readers (the comment dock and the
            // scoreboard) each own their own query and neither is always mounted.
            if (table === 'feedback') {
              setFeedbackVersion((v) => v + 1);
              return true;
            }
            return false;
          },
          // RULE 6: the Moderator owns current_speaker (writes it on start/pause/next) and
          // ignores its echoes. A Commenter does not own it and needs every change.
          wants: (table) => table !== 'current_speaker' || isViewOnlyRef.current,
          // Inside the window a speakers_list event cannot be applied anyway (the chair just
          // wrote the list and its optimistic state is truth), so do not even fetch it until
          // the window closes. Every other slice is fetched promptly.
          delayFor: (slice) => (slice === 'lists' && debounceLeft() > 0 ? afterWindow() : COALESCE_MS),
          // Chat + speech-log rows are append-only and belong to no optimistic state: merge
          // the realtime row by id, no refetch.
          onMessage: (m) => setCommittee((prev) => {
            if (!prev) return prev;
            const merged = mergeMessagesById(prev.messages, [m]);
            return merged === prev.messages ? prev : { ...prev, messages: merged };
          }),
          apply: (slice, data, meta) => {
            const stale = wroteSince(meta);
            const inWindow = debounceLeft() > 0;
            switch (slice) {
              case 'row': {
                const updated = data as Committee;
                if (stale) {
                  // Only what no click on this device can have changed: the roster of chair
                  // names, and the end of the session. The gavel, the resume latch, phase
                  // and caucus all wait for the fresh fetch.
                  // `endedAt` is NO LONGER permanent (owner, 7 Oct 2026: an ended room can
                  // be restarted for 24 h), but an UN-END still must not cross in THIS
                  // branch. Stale means a click on this device landed after the fetch
                  // started, and ending the session is exactly such a click: a fetch issued
                  // before it answers `ended_at: null`, which as a "transition" would clear
                  // the stamp, drop the End View through prevLifecycleRef, and flash the live
                  // room back at the chair who just ended it until the retry below. So the
                  // rule here is the branch's own rule, unchanged: only what no click on
                  // this device can have caused. A real un-end reaches this device through
                  // the fresh branch after STALE_RETRY_MS, or through the in-window branch,
                  // which knows whether a lifecycle write of ours is in flight.
                  setCommittee((prev) => {
                    if (!prev) return prev;
                    let next: Committee = { ...prev, chairNames: updated.chairNames };
                    if (updated.endedAt && updated.endedAt !== prev.endedAt) {
                      next = { ...next, endedAt: updated.endedAt, expiresAt: updated.expiresAt };
                    }
                    return next;
                  });
                  // The overlay follows `committee.endedAt` through the prevLifecycleRef
                  // effect, which drops it when the stamp goes back to null, so the clearing
                  // needs no flag write here (and a stale "not ended" cannot flash the live
                  // room over this device's own End Debate before the retry below).
                  if (updated.endedAt) { setSessionEnded(true); setSessionSuspended(false); }
                  return STALE_RETRY_MS;
                }
                const rowHeld = heldFor('row');
                if (inWindow || rowHeld) {
                  setCommittee((prev) => {
                    if (!prev) return prev;
                    // The gavel arrives as exactly ONE `committees` event and is never
                    // re-delivered. Dropping it inside the debounce meant a handover made
                    // within 3 s of this chair's last write was silently discarded. Neither
                    // it nor the resume latch is optimistic speaker/timer/caucus state, so
                    // merging them here does not weaken RULE 4.
                    let next: Committee = {
                      ...prev,
                      dbHeadChair: updated.dbHeadChair,
                      dbHeadChairDevice: updated.dbHeadChairDevice,
                      chairNames: updated.chairNames,
                      resumingChair: updated.resumingChair,
                    };
                    // `endedAt` is not permanent any more (owner, 7 Oct 2026: 24 h to
                    // restart), so a restart on another device has to reach this co-chair's
                    // End View without waiting for a full fetch. An end always crosses. An
                    // un-end crosses only while NO lifecycle write of ours is in flight
                    // (`rowHeld`): our own End Debate bumps localWriteSeq before its write is
                    // issued, so a fetch that starts in between is not stale and still reads
                    // `ended_at: null` from a row the write has not reached yet — carrying
                    // that would clear the stamp and flash the live room back at the chair
                    // who just ended the session. While the write is pending the slice is
                    // held and refetched the moment it settles, by which time the row agrees.
                    // An un-end carries the phase with it, since the restart writes
                    // `pre-session` in the same statement.
                    const endedChanged = (updated.endedAt ?? null) !== (prev.endedAt ?? null);
                    if (endedChanged && (updated.endedAt || !rowHeld)) {
                      next = { ...next, endedAt: updated.endedAt, expiresAt: updated.expiresAt };
                      if (!updated.endedAt) next = { ...next, phase: updated.phase };
                    }
                    if (updated.suspendedAt !== prev.suspendedAt) next = { ...next, suspendedAt: updated.suspendedAt, resumingChair: updated.resumingChair, phase: updated.phase };
                    return next;
                  });
                  // As in the stale branch: an un-end drops the overlay through the
                  // prevLifecycleRef effect (which watches `committee.endedAt`), so no flag
                  // is cleared here. Doing it from the event would let a row read taken
                  // while this device's own End Debate was still in flight flash the live
                  // room back for a moment.
                  if (updated.endedAt) { setSessionEnded(true); setSessionSuspended(false); }
                  else if (updated.suspendedAt) { setSessionSuspended(true); }
                  else { setSessionSuspended(false); }
                  // phase / caucus / topic / settings: once more when the window closes (R-3).
                  return rowHeld ? heldRetry() : afterWindow();
                }
                if (updated.endedAt) {
                  setSessionEnded(true);
                } else if (updated.suspendedAt) {
                  setSessionSuspended(true);
                } else {
                  setSessionEnded(false);
                  setSessionSuspended(false);
                }
                // A foreign event must never disturb the live speaker/caucus state owned by
                // the running chair: while this Moderator's speaker clock runs, keep phase,
                // caucus and the speaker limit. A Commenter always takes the fresh row.
                // (The unmoderated countdown needs no pin: its clock IS the persisted anchor.)
                // A Room Order tour's queue and floor follow the caucus that just landed
                // (src/lib/roomOrderQueue.ts): its placeholders are never in speakers_list.
                if (timerRunningRef.current && !isViewOnlyRef.current) {
                  setCommittee((prev) => prev ? withRoomOrderQueue({
                    ...prev, ...rowFields(updated),
                    caucus: prev.caucus, phase: prev.phase, speakerTimeLimit: prev.speakerTimeLimit,
                  }, { floor: true }) : prev);
                } else {
                  setCommittee((prev) => prev ? withRoomOrderQueue({ ...prev, ...rowFields(updated) }, { floor: true }) : prev);
                }
                return;
              }
              case 'lists': {
                // RULE 4: within the window the chair's optimistic queue is truth.
                if (stale || inWindow) return afterWindow();
                if (heldFor('lists')) return heldRetry();
                setCommittee((prev) => prev ? listsApplied(prev, data as Parameters<typeof withLists>[1]) : prev);
                return;
              }
              case 'currentSpeaker': {
                const cs = data as Parameters<typeof withCurrentSpeaker>[1];
                if (isViewOnlyRef.current) {
                  if (stale) return STALE_RETRY_MS;
                  setCommittee((prev) => {
                    if (!prev) return prev;
                    // The floor changed hands: re-read the GSL, so a place this device's
                    // copy no longer shows (dropped as a "duplicate" of a speaker who has
                    // since left the floor) comes back (item 6). One fetch per change; `mark`
                    // is idempotent (earliest request wins), so a double-run updater is harmless.
                    if ((prev.currentSpeaker?.delegateId ?? null) !== (cs.currentSpeaker?.delegateId ?? null)) {
                      syncRef.current?.mark('lists', COALESCE_MS);
                    }
                    return currentSpeakerApplied(prev, cs, false);
                  });
                  // Anchor base is the row's own time_remaining, NOT the committee speaker
                  // limit: a moderated-caucus speaker is seated with the CAUCUS speaking time,
                  // and a paused-then-resumed speaker carries their true remainder (H5).
                  seatSpeakerClock(cs.speakerTimeRemaining, cs.speakerStartedAt);
                  return;
                }
                // The Moderator owns this row (RULE 6). It only reads it back on a catch-up
                // (wake / reconnect), never over its own window or a running clock.
                if (!meta.catchUp) return;
                if (stale || inWindow) return afterWindow();
                if (heldFor('currentSpeaker')) return heldRetry();
                if (timerRunningRef.current) return;
                setCommittee((prev) => prev ? currentSpeakerApplied(prev, cs, true) : prev);
                seatSpeakerClock(cs.speakerTimeRemaining, cs.speakerStartedAt);
                return;
              }
              case 'delegates': {
                // Not held for the window: delegates and Commenters write this table too, and
                // it feeds the present count and the quorum gate. Every status this chair has
                // just written stays pinned until DB truth confirms it.
                if (stale) return STALE_RETRY_MS;
                setCommittee((prev) => prev ? { ...prev, delegates: applyPinnedStatuses(data as Committee['delegates']) } : prev);
                return;
              }
              case 'motions': {
                if (stale) return STALE_RETRY_MS;
                setCommittee((prev) => prev ? { ...prev, pendingMotions: data as Committee['pendingMotions'] } : prev);
                return;
              }
              case 'documents': {
                // Merged inside the window too (R-3): a delegate's new paper is not this
                // chair's optimistic state.
                if (stale) return STALE_RETRY_MS;
                setCommittee((prev) => prev ? { ...prev, documents: data as Committee['documents'] } : prev);
                return;
              }
              case 'messages': {
                setCommittee((prev) => {
                  if (!prev) return prev;
                  const merged = mergeMessagesById(prev.messages, data as Committee['messages']);
                  return merged === prev.messages ? prev : { ...prev, messages: merged };
                });
                return;
              }
            }
          },
        });
        syncRef.current = sync;
        unsubscribe = () => { detachRollCall?.(); pendingGuard?.stop(); sync.stop(); if (syncRef.current === sync) syncRef.current = null; };
      }
    }
    load();
    return () => { cancelled = true; unsubscribe?.(); };
  }, [code, seatSpeakerClock, loadAttempt]);

  useEffect(() => {
    if (!committee?.id || !myChairName) return;
    const channel = supabase.channel(`chair-presence-${committee.id}`, {
      config: { presence: { key: myChairName } },
    });
    // Presence tells the join page which chairs are active, and feeds the GavelChip's
    // live dots. Head-chair status is NOT decided here — it's a persisted, claim-at-will
    // setting derived from committee.dbHeadChair (see the effect below). Presence must
    // NEVER auto-transfer the gavel: a 5s network blip would hand the session away
    // mid-speech. It only surfaces "this chair looks offline" so a human decides.
    const syncPresence = () => {
      const state = channel.presenceState() as Record<string, unknown[]>;
      const names = new Set(Object.keys(state));
      names.add(myChairName);
      const now = Date.now();
      names.forEach((n) => { lastSeenRef.current.set(n, now); });
      setOnlineChairs(names);
    };
    channel.on('presence', { event: 'sync' }, syncPresence);
    channel.on('presence', { event: 'join' }, syncPresence);
    channel.on('presence', { event: 'leave' }, syncPresence);
    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') { await channel.track({ joinedAt: Date.now() }); syncPresence(); }
    });
    return () => { supabase.removeChannel(channel); };
  }, [committee?.id, myChairName]);

  // "Holder looks offline" — informational only, never an auto-handover. 20s of grace so a
  // brief disconnect is invisible; past that the chip turns amber and offers a take-over.
  useEffect(() => {
    const evaluate = () => {
      const head = headChairName;
      if (!head || head === myChairName) { setHeadOffline(false); return; }
      if (onlineChairs.has(head)) { setHeadOffline(false); return; }
      const last = lastSeenRef.current.get(head);
      setHeadOffline(last !== undefined && Date.now() - last > 20_000);
    };
    evaluate();
    const id = setInterval(evaluate, 5_000);
    return () => clearInterval(id);
  }, [headChairName, myChairName, onlineChairs]);

  // Moderator (the gavel) is a persisted, claim-at-will setting — derive view-only status
  // from it, never from presence join-order. Unset → the committee creator (chairNames[0])
  // holds it. Any chair can claim it (Settings or at join), flipping the previous head to
  // view-only via the realtime committees refetch.
  // The role flip is detected HERE, synchronously, in the same pass that computes it —
  // not by diffing the isViewOnly state in a later effect. isViewOnly starts false and only
  // settles once the committee loads, so a state-diff would read that initial settle as a
  // handover and make every already-Commenter refetch on mount. roleRef records the
  // baseline the first time a loaded committee is available; only real changes after that
  // raise a flip.
  const roleRef = useRef<boolean | null>(null);
  const [roleFlip, setRoleFlip] = useState<{ lost: boolean; at: number; device?: boolean } | null>(null);

  // Claim the gavel for THIS device (one device per name). Declared BEFORE the derivation
  // effect on purpose: both run in the same flush, so the pin is already set when the role
  // is first derived and a newly opened device settles straight into Moderator, with no
  // phantom "you lost / you gained" flip. Claims only (a) once per page load when this name
  // holds the gavel and another device is recorded (newest wins), and (b) whenever the
  // gavel reaches this name with no device recorded. A re-check never steals it back: after
  // the first load, a foreign device id is left alone until the explicit "Use this device".
  const gavelLoadClaimDoneRef = useRef(false);
  const gavelPinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (gavelPinTimerRef.current) clearTimeout(gavelPinTimerRef.current); }, []);
  const claimGavelForThisDevice = useCallback((c: Committee, name: string) => {
    // A page opened without ?chairName= has no identity to claim with (src/lib/gavelDevice.ts).
    if (!gavelDeviceId || !name || !myChairName) return;
    gavelPinRef.current = { device: gavelDeviceId, until: Date.now() + 4000 };
    if (gavelPinTimerRef.current) clearTimeout(gavelPinTimerRef.current);
    gavelPinTimerRef.current = setTimeout(() => { gavelPinTimerRef.current = null; setGavelPinTick((n) => n + 1); }, 4100);
    updateLocal(setCommittee, (prev) => ({ ...prev, dbHeadChair: name, dbHeadChairDevice: gavelDeviceId }));
    updateCommitteeHeadChairInDB(c.id, name, c.code, c.dbChairJoinSuffix ?? undefined, gavelDeviceId);
  }, [gavelDeviceId, myChairName]);
  useEffect(() => {
    if (!committee?.id || accessState !== 'allowed' || !myChairName) return;
    if (committee.endedAt) return;                    // read-only: never write
    if (deviceLock.kicked) return;                    // this account is chairing on another device
    // Already ours. The pin is NOT cleared here: this value may be our own optimistic write,
    // and the stale refetch the pin exists for can still arrive. It expires on its own.
    if (committee.dbHeadChairDevice === gavelDeviceId) { gavelLoadClaimDoneRef.current = true; return; }
    const role = deriveGavelRole(committee, myChairName, gavelDeviceId, null);
    const firstLoad = !gavelLoadClaimDoneRef.current;
    gavelLoadClaimDoneRef.current = true;
    if (!role.nameHolds) return;
    if (committee.dbHeadChairDevice && !firstLoad) return;   // held elsewhere: only the tap takes it
    if (gavelPinNow() === gavelDeviceId) return;             // our claim is already in flight
    claimGavelForThisDevice(committee, role.head ?? myChairName);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.dbHeadChair, committee?.dbHeadChairDevice, committee?.chairNames, committee?.endedAt, accessState, myChairName, gavelDeviceId, deviceLock.kicked]);

  useEffect(() => {
    const role = gavelRoleOf(committee);
    setHeadChairName(role.head);
    setGavelElsewhere(role.heldElsewhere);
    const next = !role.isModerator;
    setIsViewOnly(next);
    // Not loaded yet, or access not settled (the load claim waits for it) — no baseline.
    if (!committee?.id || accessState !== 'allowed') return;
    const prev = roleRef.current;
    roleRef.current = next;
    if (prev === null || prev === next) return;       // first settle, or nothing changed
    setRoleFlip({ lost: next, at: Date.now(), device: next && role.heldElsewhere });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.dbHeadChair, committee?.dbHeadChairDevice, committee?.chairNames, committee?.id, myChairName, accessState, gavelPinTick, deviceLock.kicked]);

  // ── "Who is moderating now": one glass card on EVERY chair device ───────────
  // (17 Sep 2026, owner: "add some sort of notification in the top right when a chair takes
  // control over the session or they get the gavel".)
  //
  // The handover toast below only reaches the two devices whose OWN role flipped. A third
  // chair on the dais stays a Commenter through a handover and used to be told nothing at
  // all, so "who has control" was something you had to open Settings to find out. This fires
  // on the MODERATOR'S NAME changing, so all three devices report the same event, and says
  // whether it is you.
  //
  // Keyed on the holder (`notifyKey.gavel`), so a realtime re-delivery, a device claim under
  // the same name and two same-second claims collapse onto one card (store rule 1). `urgent`,
  // because the stack is suppressed while a speech runs and a chair still pressing Next on a
  // session they no longer drive needs this now, not after the speech. The first loaded value
  // is only a baseline: opening the page announces nothing.
  //
  // Read-only, like every other notification producer: no setCommittee, no updateLocal, no
  // localUpdateTime, no DB write (RULES 3 to 5).
  const gavelHolderRef = useRef<string | null>(null);
  /** When the last name-change card fired, so the ROLE TRANSITION toast below does not say
   *  the same thing a second time on the two devices whose role flipped. */
  const gavelCardAtRef = useRef(0);
  useEffect(() => {
    if (!committee?.id || accessState !== 'allowed' || !myChairName) return;
    const holder = (committee.dbHeadChair || committee.chairNames?.[0] || '').trim();
    if (!holder) return;
    const prev = gavelHolderRef.current;
    gavelHolderRef.current = holder;
    if (prev === null || prev === holder) return;       // baseline, or nothing moved
    if (sessionEnded || deviceLock.kicked) return;      // the overlay / modal owns the screen
    const mine = holder === myChairName;
    gavelCardAtRef.current = Date.now();
    notify({
      key: notifyKey.gavel(holder),
      kind: 'info',
      title: mine ? t('gavel_notify_mine_title') : t('gavel_notify_taken_title', { name: holder }),
      body: mine ? t('gavel_notify_mine_body') : t('gavel_notify_taken_body'),
      ttlMs: NOTIFY_TTL.notice,
      urgent: true,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.dbHeadChair, committee?.chairNames, accessState, myChairName, sessionEnded, deviceLock.kicked, t]);

  // Agenda: a conference committee with 2+ topics opens on the topic the Moderator picks
  // (src/components/AgendaPicker.tsx). Inert for standalone sessions and 0/1 topics.
  const applyAgendaLocal = useCallback((u: (c: Committee) => Committee) => updateLocal(setCommittee, u), []);
  const agenda = useAgendaPicker({ committee, isViewOnly, sessionEnded, sessionSuspended, applyLocal: applyAgendaLocal });
  // D-1: re-hydrate the settings store whenever ANOTHER chair's write changes
  // committee.dbSettings (the loader above hydrates only once), and say so on screen.
  const settingsSync = useSettingsSync(committee);

  // ── ROLE TRANSITION (A1) ────────────────────────────────────────────────────
  // Flipping isViewOnly changes what this device OWNS, so it must also drop what it was
  // holding on to as the acting chair. Without this the demoted chair's chrome went
  // view-only while its session state froze: the local timer kept ticking, the debounce
  // stayed armed, and the subscription's timerRunning pin kept re-applying the stale
  // phase/caucus/currentSpeaker — the Commenter watched a session that had moved on.
  // Symmetrically, the promoted chair must pick up the RUNNING timer, not a dead one.
  useEffect(() => {
    if (!roleFlip) return;
    const lost = roleFlip.lost;
    // Offline resilience: whatever this device still had parked, backing off or queued for
    // the room is no longer its to write (the gavel moved, or it was kicked). Log rows exempt.
    // Unsent work is never thrown away in silence (29 Nov 2026): a co-chair who takes the
    // gavel while this laptop is offline makes its unsent changes moot, and the chair is told.
    if (lost && OFFLINE_RESILIENCE && committee?.id) {
      // Offline only: a write merely in flight on a live connection (a hand-over pressed right
      // after an add) is not reported as lost.
      const hadUnsent = hasOfflineWrites() || (hasPendingRoomWrites(committee.code) && connection !== 'live');
      dropParkedWrites(committee.id, committee.code);
      if (hadUnsent && !deviceLock.kicked) {
        const holder = committee.dbHeadChair || committee.chairNames?.[0] || '';
        notify({
          key: 'room-writes-lost', kind: 'info', level: 'error', title: t('cc_unsaved_lost_title'),
          body: roleFlip.device || !holder || holder === myChairName ? t('cc_unsaved_lost_device') : t('cc_unsaved_lost_gavel', { name: holder }),
          ttlMs: null, urgent: true,
        });
      }
    }

    // Stop owning the clock, and close anything that only makes sense while acting.
    setTimerRunning(false);
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    setOpenPopovers({ extraTime: false, rightToReply: false, yield: false });
    setRtrOpen(false);
    setRtrTimerActive(false);
    setCaucusLoading(false);
    setUnmodLoading(false);
    // Release the debounce immediately — whatever this device wrote is no longer the truth.
    localUpdateTime.current = 0;

    const newHead = committee?.dbHeadChair || committee?.chairNames?.[0] || '';
    // Kicked by the account rule: the modal says it, a toast under it would only linger.
    // A NAME change is already announced by the "who is moderating" card (every device, top
    // right), so the toast is kept only for a same-name DEVICE move, which that card cannot
    // see (the holder's name did not change).
    const cardJustFired = Date.now() - gavelCardAtRef.current < 3000;
    if (!deviceLock.kicked && !cardJustFired) setGavelToast({
      tone: lost ? 'lost' : 'gained',
      // Routed through translations: this fires at the exact moment control changes
      // hands, so it is the worst possible place to fall back to English.
      text: lost
        ? (roleFlip.device ? t('gavel_device_elsewhere') : t('gavel_toast_lost', { name: newHead || t('gavel_another_chair') }))
        : t('gavel_toast_gained'),
    });

    // ONE clean resync, then recompute the timer from current_speaker.started_at exactly
    // the way the initial load path does — so the new chair inherits a live countdown.
    let cancelled = false;
    (async () => {
      const { fresh, stale } = await fetchCommitteeGuarded(code);
      if (cancelled) return;
      // The read failed: no snapshot to merge, so the guarded session sync refetches every
      // slice (and the Moderator's catch-up reads current_speaker back) instead.
      if (!fresh) { syncRef.current?.catchUp(undefined, { force: true }); return; }
      // R-1: this device wrote something while the resync was in flight (a Start pressed the
      // moment the gavel arrived). The snapshot predates it: let the guarded session sync
      // land the fresh slices instead of replacing the committee wholesale.
      if (stale) { syncRef.current?.catchUp(undefined, { force: true }); return; }
      // Keep the gavel value we already hold. On the GAINING side it is our optimistic
      // claim, and this fetch can easily outrun the settings write — taking fresh here would
      // bounce the role back and re-fire the whole transition. On the LOSING side prev
      // already carries the incoming value that caused this flip, so it is identical.
      setCommittee((prev) => prev ? { ...fresh, dbHeadChair: prev.dbHeadChair, dbHeadChairDevice: prev.dbHeadChairDevice } : fresh);
      setSpeakerTimeLimitLocal(fresh.speakerTimeLimit);
      // Anchor base is current_speaker.time_remaining, not the committee limit — see H5.
      const remaining = speakerRemainingNow(fresh.speakerTimeRemaining, fresh.speakerStartedAt);
      seatSpeakerClock(fresh.speakerTimeRemaining, fresh.speakerStartedAt);
      if (fresh.speakerStartedAt && !lost && remaining > 0) setTimerRunning(true);
      // Gained the gavel on a speaker whose clock already ran out with nobody watching: do
      // the one stop-at-zero re-anchor now, or the total stays armed and drains uncapped.
      // Role from the gavel values we hold (see the setCommittee above), not fresh's.
      if (fresh.speakerStartedAt && !lost && remaining === 0) {
        reanchorCaucusAtSpeakerZero(
          committee ? { ...fresh, dbHeadChair: committee.dbHeadChair, dbHeadChairDevice: committee.dbHeadChairDevice } : fresh,
          fresh.speakerTimeRemaining, fresh.speakerStartedAt,
        );
      }
    })();
    return () => { cancelled = true; };
  // committee/code are read, not tracked: this must run on the ROLE flip only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFlip]);

  // Extra-time cap notice — transient, 6s.
  useEffect(() => {
    if (extraTimeCapMsg === null) return;
    const id = setTimeout(() => setExtraTimeCapMsg(null), 6000);
    return () => clearTimeout(id);
  }, [extraTimeCapMsg]);

  // Handover toast — transient, 6s flash.
  useEffect(() => {
    if (!gavelToast) return;
    const t = setTimeout(() => setGavelToast(null), 6000);
    return () => clearTimeout(t);
  }, [gavelToast]);

  // The ONLY gavel write: settings.headChair, read-merged so chairJoinSuffix survives.
  // Nothing else is touched — not current_speaker, not speakers_list, not caucus, not
  // phase. The session keeps running and delegates see nothing at all. Last writer wins
  // on simultaneous claims; every client converges on the realtime `committees` event.
  // Taking it for yourself records THIS device (claimGavelForThisDevice); handing it to
  // another name clears the device, and that chair's device claims it on arrival.
  const handleSetHeadChair = useCallback((name: string) => {
    if (!committee || !name) return;
    if (name === myChairName) { claimGavelForThisDevice(committee, name); return; }
    updateLocal(setCommittee, (c) => ({ ...c, dbHeadChair: name, dbHeadChairDevice: null }));
    updateCommitteeHeadChairInDB(committee.id, name, committee.code, committee.dbChairJoinSuffix ?? undefined, null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.code, committee?.dbChairJoinSuffix, myChairName, claimGavelForThisDevice]);

  // Timer — isolated: only updates the speakerTimeRemaining atom, never the committee object.
  // This prevents whole-tree re-renders every second (S1).
  // tickSpeakerTimerInDB removed — DB is synced only at pause/next/expire (S2).
  //
  // The tick RE-DERIVES from speakerAnchorRef every time; it does NOT decrement. That is
  // the whole fix: the interval is now only a repaint trigger, so losing firings (hidden
  // tab, blocked main thread, sleeping laptop) costs accuracy nothing. Still a pure
  // reader — no setCommittee, no updateLocal, no localUpdateTime (RULE 3 / RULE 4).
  useEffect(() => {
    if (timerRunning) {
      const tick = () => {
        const { base, startedAt } = speakerAnchorRef.current;
        const next = speakerRemainingNow(base, startedAt);
        setSpeakerTimeRemaining(next);
        // A ref flag, not a write: the effect keyed on `timerRunning` below does the one
        // re-anchor of the moderated-caucus total (RULE 3, nothing structural in here).
        if (next === 0) { speakerExpiredRef.current = { turn: speakerTurnKeyRef.current }; setTimerRunning(false); }
      };
      // Fire once immediately (fixes 1-second delay), then every 1000ms
      tick();
      intervalRef.current = setInterval(tick, 1000);
    } else {
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    }
    return () => { if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; } };
  }, [timerRunning]);

  // Seed the speaker timer atom to the caucus speaking time when ENTERING a caucus.
  //
  // H5 — this used to fire on the initial load too (phase goes undefined → moderated-caucus,
  // which is indistinguishable from a real transition), overwriting the value the load path
  // had just reconstructed from current_speaker.started_at. A chair refreshing mid-speech in
  // a moderated caucus therefore watched the clock jump back to the full speaking time.
  // Now the first pass after a load is skipped whenever the load reconstructed a clock.
  // Also on a NEW caucus in the same phase (23 Oct 2026): a caucus accepted over a running
  // moderated caucus is a new identity (`caucusIdentityKey`), so it starts from its own
  // speaking time with no clock running, never from the old caucus's speaker clock.
  const caucusSeedPhaseRef = useRef<string | null>(null);
  const seedCaucusIdentity = caucusIdentityKey(committee?.phase, committee?.caucus);
  useEffect(() => {
    const phase = committee?.phase ?? null;
    const prev = caucusSeedPhaseRef.current;
    caucusSeedPhaseRef.current = phase;
    if (phase !== 'moderated-caucus' || !committee?.caucus) return;
    if (prev === null && speakerClockHydratedRef.current) {
      // First render after a load — the DB anchor already won. Do not reseed.
      speakerClockHydratedRef.current = false;
      return;
    }
    seatSpeakerClock(committee.caucus.speakingTime, null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.phase, committee?.caucus?.speakingTime, seedCaucusIdentity]);

  // ── The TOTAL caucus clock, derived — never decremented ─────────────────────
  // `caucus.remainingTime` is the value AT `caucus.totalStartedAt`, and the two together
  // are an ANCHOR, not a live countdown. Everything that renders this clock — the
  // delegate board, the advisor view, the organiser live wall — reads it that way via
  // caucusRemainingNow.
  //
  // The chair used to be the exception: it collapsed the anchor into a "live" local
  // remainingTime and then decremented that copy once per second. So the same field meant
  // two different things on two surfaces, and the moment anything disturbed the chair's
  // decrement (a hidden tab, a blocked main thread, a refetch pinning the old value) the
  // two readings parted company with nothing to pull them back. Measured on a real
  // session: chair 9:27, delegate 8:09, DB anchor 8:07 — and the chair was frozen while
  // the delegates kept draining.
  //
  // Now the chair is just another reader of the anchor it wrote. `remainingTime` in local
  // state is only ever changed by an explicit chair action that also writes the DB, so the
  // local pair and the persisted pair stay identical by construction.
  const [caucusSeconds, setCaucusSeconds] = useState(0);
  const caucusSecondsRef = useRef(0);
  caucusSecondsRef.current = caucusSeconds;
  const caucusAnchor = committee?.caucus?.totalStartedAt ?? null;
  const caucusAnchoredRemaining = committee?.caucus?.remainingTime ?? null;
  useEffect(() => {
    // In a moderated caucus (and Tour de Table) the total is speaking time: read it capped
    // at the instant the running speaker clock reaches zero, so it stops WITH the speaker
    // even before the one re-anchor write below lands. Refs only, still a pure reader.
    const read = () => {
      const pair = caucusAnchoredRemaining === null
        ? null
        : ({ remainingTime: caucusAnchoredRemaining, totalStartedAt: caucusAnchor } as CaucusState);
      return committeePhaseRef.current === 'moderated-caucus'
        ? moderatedCaucusRemainingNow(pair, speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt)
        : caucusRemainingNow(pair);
    };
    setCaucusSeconds(read());
    // A null anchor IS the paused signal — the stored value is the literal truth and there
    // is nothing to tick.
    if (!caucusAnchor) return;
    const id = setInterval(() => setCaucusSeconds(read()), 1000);
    return () => clearInterval(id);
  }, [caucusAnchor, caucusAnchoredRemaining]);

  // H3 (local half) — entering ANY caucus stops the GSL clock on this device.
  // MotionsModal can only null `currentSpeaker` in the committee object; `timerRunning` is
  // a chair-page atom it cannot reach, so the GSL countdown kept running straight into the
  // caucus and drained the caucus total clock during the 3.5s loading screen. The DB half
  // (clearing the current_speaker row) is done in MotionsModal.
  // A caucus accepted OVER another caucus (23 Oct 2026) is a new caucus too: its identity
  // changed while the phase stayed a caucus phase, and the old caucus's speaker clock must not
  // run on (or knock) into it. Extending a caucus changes no identity, so it stops nothing.
  const prevCaucusPhaseRef = useRef<string | null>(null);
  const prevCaucusIdentityRef = useRef<string | null>(null);
  useEffect(() => {
    const phase = committee?.phase ?? null;
    const prev = prevCaucusPhaseRef.current;
    prevCaucusPhaseRef.current = phase;
    const prevIdentity = prevCaucusIdentityRef.current;
    prevCaucusIdentityRef.current = seedCaucusIdentity;
    const isCaucus = phase === 'moderated-caucus' || phase === 'unmoderated-caucus';
    const wasCaucus = prev === 'moderated-caucus' || prev === 'unmoderated-caucus';
    if (prev !== null && isCaucus && !wasCaucus) setTimerRunning(false);
    if (prev !== null && isCaucus && wasCaucus && !!prevIdentity && prevIdentity !== seedCaucusIdentity) setTimerRunning(false);
    // Item 6: a moderated caucus just ended (any path: End, expiry, Next past the total,
    // another caucus accepted, a suspension, another chair's device). Re-read the GSL once,
    // so a GSL place any copy of this device hid while its delegation held the caucus floor
    // is back on screen. Read only; the lists apply still respects the debounce window and
    // the pending-slice guard (it is simply fetched again when they allow).
    if (prev === 'moderated-caucus' && phase !== 'moderated-caucus') {
      syncRef.current?.mark('lists', COALESCE_MS);
      modCaucusEndedAtRef.current = Date.now();
    }
  }, [committee?.phase, seedCaucusIdentity]);

  // ── Moderated-caucus EXPIRY — the one-shot, not a countdown ─────────────────
  // The countdown itself is the derived `caucusSeconds` above; this effect only fires the
  // single structural write that ends the caucus when the derived clock reaches zero.
  // Because it is driven by a derived value rather than by a decrement, a chair whose tab
  // was asleep past the deadline ends the caucus on wake instead of sitting on a clock
  // that stopped — and it fires exactly once (expiredRef), not once per tick.
  //
  // Only the acting (head) chair runs this. A Commenter must not: it would write
  // the caucus/phase it does not own, and arming the debounce would blind it to the head
  // chair's caucus-end broadcast.
  // Log the speech of whoever holds the floor when a moderated caucus ENDS (auto-expiry or
  // the End button). Only Next used to log, so the last speaker of every caucus that ran
  // out, or was ended by hand, was silently missing from stats and scoring. That is now
  // the usual ending: the last speaker's clock is capped to the caucus's remaining time,
  // so the caucus expires the moment they finish. Room-Order placeholders are never logged
  // per turn; a Room Order Tour de Table credits every delegation on its roster snapshot with
  // ONE speech here instead (creditRoomOrderTour, idempotent per tour + country).
  const logFloorSpeechOnCaucusEnd = (c: Committee | null) => {
    if (c?.caucus && c.phase === 'moderated-caucus') void creditRoomOrderTour(c);
    if (!c?.caucus || c.phase !== 'moderated-caucus' || !c.currentSpeaker) return;
    // The one speech logger (src/lib/floorSpeech.ts): persisted anchor first (T-3), local
    // slot + extra time as the fallback, idempotent per turn, Room Order skipped. Called
    // synchronously BEFORE the caller's conditional clear, so the anchor read is queued
    // ahead of it on the current_speaker chain.
    void logFloorSpeech(c, {
      base: speakerAnchorRef.current.base,
      startedAt: speakerAnchorRef.current.startedAt,
      extraSecs: extraTimeAddedSecsRef.current,
    });
    extraTimeAddedSecsRef.current = 0;
  };
  const caucusExpiredRef = useRef(false);
  useEffect(() => {
    // Re-arm whenever a caucus with time on the clock is in play.
    if (caucusSeconds > 0) caucusExpiredRef.current = false;
  }, [caucusSeconds]);
  useEffect(() => {
    // READ THE CLOCK, DO NOT TRUST THE STATE.
    //
    // `caucusSeconds` starts at useState(0) and is only raised by the derived-clock effect
    // ABOVE — which schedules its setState inside the same passive-effect flush this one
    // runs in. So on the first commit where `committee` is non-null, this closure still
    // sees 0 and every guard below passes: a chair page that MOUNTS during a running
    // moderated caucus ended that caucus instantly, for the whole committee, with nobody
    // touching anything. A reload, a tab restore, a second device opening the chair link,
    // or a deploy-driven refresh was enough. There is no undo — the caucus JSONB is
    // overwritten with null and the queue is dropped — so a committee lost its caucus and
    // its speaker queue and had to re-raise the motion from scratch.
    //
    // Deriving the remaining time from the caucus object itself is immune: it is a pure
    // function of the persisted anchor and the wall clock, correct on the very first render.
    // Derive the role here too, for the same reason. `isViewOnly` is useState(false) set by
    // an effect, and `isViewOnlyRef` is assigned during RENDER from that same state — so on
    // the first loaded commit BOTH still say "I am the Moderator" even on a Commenter's
    // device. This is the documented derivation (AGENTS.md, Role derivation), evaluated
    // against the row we are holding right now.
    const amCommenter = !gavelRoleOf(committee).isModerator;   // name AND device
    if (amCommenter || caucusExpiredRef.current) return;
    if (committee?.phase !== 'moderated-caucus' || !committee.caucus) return;
    // A PAUSED total with time left never expires. A paused total that is SPENT (a Pause
    // pressed as the last speaker hit zero, or the floor holder removed at 0:00) used to sit
    // at 0:00 forever: nothing re-armed this effect and Start on deck stood down for it. It
    // now ends through the same conditional write, matched on "still paused and spent"
    // (25 Oct 2026).
    const pausedAnchor = !committee.caucus.totalStartedAt;
    if (pausedAnchor) {
      if (!(Number(committee.caucus.remainingTime) < CAUCUS_PAUSED_SPENT_BELOW)) return;
    // Capped at the speaker clock's zero: a laptop that slept past BOTH the speaker's end
    // and the uncapped total must not end a caucus that really stopped with time left.
    } else if (moderatedCaucusRemainingNow(committee.caucus, speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt) > 0) return;
    // R-6: a laptop that just woke (or is mid catch-up) holds a row that may be minutes
    // old. Refetch first; this effect runs again on `catchUpTick` against the fresh row.
    if (syncRef.current && !syncRef.current.isFresh()) return;
    caucusExpiredRef.current = true;
    setTimerRunning(false);
    logFloorSpeechOnCaucusEnd(committee);
    // This IS a structural write (unlike the tick that used to live here), so it arms the
    // debounce itself: the DB updates below must not flicker back in.
    localUpdateTime.current = Date.now();
    // The DB writes are issued HERE, once, from the row this effect checked. They used to
    // sit inside the setCommittee updater, which React may run twice (StrictMode), so every
    // expiry could issue its clear and its phase write twice.
    // H4 — clear the current_speaker DB ROW as well as local state. Without this the row
    // still holds the caucus speaker (with started_at set), so the next chair refresh
    // resurrects them as the GSL current speaker, and the following "Next" logs their
    // speaking time a second time. Conditional and serialised against nextSpeaker(), so it
    // is not the blind clear MUST NEVER HAPPEN #5 forbids.
    if (committee.currentSpeaker) {
      clearCurrentSpeakerIfUnchanged(
        committee.id, committee.currentSpeaker.delegateId, committee.currentSpeaker.country,
        committee.code, committee.dbChairJoinSuffix ?? undefined,
      );
    }
    // One update (R-7), and CONDITIONAL (R-6): it lands only while the stored row is still
    // this caucus (same phase, same total-clock anchor; the guard above guarantees there is
    // one). If another device has meanwhile started a new caucus, paused, extended or ended
    // this one, nothing is written (a skip, not reported). A real failure is retried and
    // reported by writeStatus. Either way a non-landing drops the window and refetches, so
    // the local optimistic end is replaced by the truth.
    // The caucus queue rows go with the caucus (RULE 1: ONLY the caucus queue, never the GSL),
    // and only once the end LANDED: a skipped end means the caucus is still running elsewhere
    // (extended, paused, a new caucus) and its queue must stay. A superseded end never lands.
    const expiredId = committee.id;
    const expiredCode = committee.code;
    const expiredSuffix = committee.dbChairJoinSuffix ?? undefined;
    void endModeratedCaucusIfAnchorUnchanged(committee.id, committee.caucus.totalStartedAt ?? null, committee.code, committee.dbChairJoinSuffix ?? undefined)
      .then((landed) => {
        if (landed) {
          // A late landing (parked offline) may arrive after a NEW caucus started: its
          // queue must stay. Clear only while the room is still back on the GSL.
          const now = committeeNowRef.current;
          if (now && now.id === expiredId && now.phase === 'speakers-list' && !now.caucus) {
            clearCaucusListInDB(expiredId, expiredCode, expiredSuffix);
          }
          return;
        }
        // Not landed: re-arm, so the effect judges the refetched row again (a total paused
        // at 0:00 has no `caucusSeconds > 0` moment to re-arm it). A caucus that really has
        // time left stops at the guards above; one still spent is ended from the fresh row.
        caucusExpiredRef.current = false;
        localUpdateTime.current = 0; syncRef.current?.catchUp(undefined, { force: true });
      });
    updateLocal(setCommittee, (prev) => {
      if (!prev?.caucus || prev.phase !== 'moderated-caucus') return prev;
      // Auto-expiry must mirror the manual End button: clear the caucus and its speaker but
      // NEVER prepend the current caucus speaker (or a Room-Order "Speaker N" placeholder)
      // into the permanent GSL. The GSL is returned exactly as it was before the caucus.
      return { ...prev, caucus: null, phase: 'speakers-list' as const, caucusQueue: [], currentSpeaker: null, speakersList: prev.speakersList };
    }, false);
  // The anchor and the stored remaining time are deps too, so a total paused at 0:00
  // (whose `caucusSeconds` never moves again) is seen the moment it is stored.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caucusSeconds, committee?.phase, isViewOnly, catchUpTick, committee?.caucus?.totalStartedAt, committee?.caucus?.remainingTime]);

  // ── A speaker's clock ran out → the moderated-caucus TOTAL stops with it ─────
  // The total is time spent speaking. Before this, the speaker tick stopped only its own
  // clock, so `caucus.totalStartedAt` stayed armed and the total kept draining on every
  // device while nobody held the floor, until the chair pressed Next. Now, once, when the
  // speaker clock reaches zero by itself: stamp `remainingTime` with the total read AT the
  // speaker's zero and null the anchor (the same re-anchor a Pause does). One write, keyed
  // on the `timerRunning` boolean, never per second, never structural (RULE 3 / RULE 4).
  // When the total is itself used up, nothing is written here: the expiry effect above
  // ends the caucus cleanly. Moderator only, derived from the row like the expiry effect.
  //
  // Both writes are CONDITIONAL, because they are fire-and-forget and a fast Next can
  // overtake them: the caucus write applies only while the stored caucus still names this
  // speaker AND still carries the anchor we read (Next, pause, restart and end all change
  // one of those), and the current_speaker write applies only while the row still holds
  // this speaker and rides the same per-committee chain as nextSpeaker, so it can never land
  // after a Next issued later.
  const reanchorCaucusAtSpeakerZero = (c: Committee, base: number, startedAt: string | null) => {
    if (c.phase !== 'moderated-caucus' || !c.caucus?.totalStartedAt) return;
    if (c.endedAt || c.suspendedAt) return;
    if (!gavelRoleOf(c).isModerator) return;   // name AND device
    const liveTotal = moderatedCaucusRemainingNow(c.caucus, base, startedAt);
    if (liveTotal <= 0) return;   // the expiry effect ends the caucus
    const expected = { currentSpeaker: c.caucus.currentSpeaker ?? null, totalStartedAt: c.caucus.totalStartedAt };
    const anchored = anchorCaucusClock(c.caucus, liveTotal, false);
    const turn = speakerTurnKey(c);
    updateLocal(setCommittee, (x) => (
      x.caucus && x.phase === 'moderated-caucus'
        && x.caucus.totalStartedAt === expected.totalStartedAt && speakerTurnKey(x) === turn
        ? { ...x, caucus: anchored } : x
    ), false);
    updateCaucusIfUnchangedInDB(c.id, anchored, expected, c.code, c.dbChairJoinSuffix ?? undefined);
    // Park the speaker clock at a literal zero too, so no reader keeps an armed anchor.
    seatSpeakerClock(0, null);
    stopSpeakerAtZeroIfUnchangedInDB(
      c.id, c.currentSpeaker?.delegateId ?? null, c.currentSpeaker?.country ?? null,
      c.code, c.dbChairJoinSuffix ?? undefined,
    );
  };
  useEffect(() => {
    if (timerRunning) { speakerExpiredRef.current = null; return; }
    const expired = speakerExpiredRef.current;
    if (!expired) return;
    // R-6: the zero may be the first tick after a wake. Keep the flag and refetch first;
    // this effect runs again on `catchUpTick`, where the turn check below sees the fresh row.
    if (syncRef.current && !syncRef.current.isFresh()) return;
    speakerExpiredRef.current = null;
    if (!committee || sessionEnded || sessionSuspended) return;
    // The floor changed hands between the zero and this effect: nothing to re-anchor.
    if (speakerTurnKey(committee) !== expired.turn) return;
    const { base, startedAt } = speakerAnchorRef.current;
    reanchorCaucusAtSpeakerZero(committee, base, startedAt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, catchUpTick]);

  // A HELD GSL part is never lost (src/lib/gslFloorReturn.ts): when the held delegation is no
  // longer on the GSL and not on the floor (the chair removed it, it went absent, Begin Session
  // dropped it), the Moderator logs the held part once (same turn key, logTimedSpeech) and
  // drops the hold. Only on the GSL, never in a caucus, a break or roll call; only on fresh
  // state and outside this device's debounce window; judged on the CURRENT committee a few
  // seconds after the state that armed it. Idempotent by turn key, so a double fire is harmless.
  const heldCheckKey = heldFloorsCheckKey(committee);
  useEffect(() => {
    if (!heldCheckKey) return;
    let timer = 0;
    const check = () => {
      const c = committeeNowRef.current;
      if (!c || isViewOnlyRef.current || !gavelRoleOf(c).isModerator) return;
      if (c.phase !== 'speakers-list' || c.caucus || c.endedAt || c.suspendedAt) return;
      if (syncRef.current && !syncRef.current.isFresh()) return;   // runs again on catchUpTick
      const left = 3000 - (Date.now() - localUpdateTime.current);
      if (left > 0) { timer = window.setTimeout(check, left + 250); return; }
      settleHeldFloors(c, 'orphaned');
    };
    timer = window.setTimeout(check, HELD_FLOOR_SETTLE_DELAY_MS);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldCheckKey, catchUpTick]);

  // The same re-anchor when NO Moderator was watching the zero: the speaker's clock ran
  // out during a reload or while the gavel was changing hands, so the tick above never
  // fired and `caucus.totalStartedAt` is still armed in the DB. Checked once per load
  // (here) and once on gaining the gavel (the ROLE TRANSITION effect). Reads the anchor the
  // loader seated; declared after the load-claim effect so a newly opened same-name device
  // already carries its pin and derives Moderator.
  const zeroReanchorCheckedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!committee?.id || accessState !== 'allowed') return;
    if (zeroReanchorCheckedRef.current === committee.id) return;
    zeroReanchorCheckedRef.current = committee.id;
    if (timerRunningRef.current) return;
    const { base, startedAt } = speakerAnchorRef.current;
    if (!startedAt) {
      // LEGACY: a moderated total left armed with NO speaker clock running (written before
      // the total stopped with its speaker). It drained on every device while nobody spoke.
      // Pause it once, at its live value capped to the caucus's own total, conditional on
      // the anchor and floor we read, so a newer press on another device wins.
      const c = committee;
      if (c.phase !== 'moderated-caucus' || !c.caucus?.totalStartedAt || c.endedAt || c.suspendedAt) return;
      if (!gavelRoleOf(c).isModerator) return;
      const total = Number.isFinite(c.caucus.totalTime) && c.caucus.totalTime > 0 ? c.caucus.totalTime : Infinity;
      const live = Math.min(caucusRemainingNow(c.caucus), total);
      if (live <= 0) return;   // out of time: the expiry effect ends it
      const expected = { currentSpeaker: c.caucus.currentSpeaker ?? null, totalStartedAt: c.caucus.totalStartedAt };
      const anchored = anchorCaucusClock(c.caucus, live, false);
      updateLocal(setCommittee, (x) => (
        x.caucus && x.phase === 'moderated-caucus' && x.caucus.totalStartedAt === expected.totalStartedAt
          ? { ...x, caucus: anchored } : x
      ), false);
      updateCaucusIfUnchangedInDB(c.id, anchored, expected, c.code, c.dbChairJoinSuffix ?? undefined);
      return;
    }
    if (speakerRemainingNow(base, startedAt) > 0) return;
    reanchorCaucusAtSpeakerZero(committee, base, startedAt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, accessState]);

  // RTR overlay countdown — fully independent of speakersList/DB
  useEffect(() => {
    if (rtrTimerActive) {
      rtrIntervalRef.current = setInterval(() => {
        setRtrTimeRemaining((prev) => {
          if (prev <= 1) { setRtrTimerActive(false); return 0; }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (rtrIntervalRef.current) { clearInterval(rtrIntervalRef.current); rtrIntervalRef.current = null; }
    }
    return () => { if (rtrIntervalRef.current) { clearInterval(rtrIntervalRef.current); rtrIntervalRef.current = null; } };
  }, [rtrTimerActive]);

  // Right of Reply and Add time STICK (owner, 17 Sep 2026: "make them stick no matter what,
  // except when going into a different motion"). Starting or pausing a clock, Next, Finish,
  // a removed speaker, a grant and Restart leave both panels open. They close only when the
  // MOTION CONTEXT changes: any phase change (a caucus starting or ending, voting, adjourned),
  // Suspend, End, or another caucus accepted over a running one (type / proposer / purpose /
  // tour instance change). Press-driven values only, never a per-second value, and no
  // setCommittee / updateLocal / localUpdateTime (RULES 3 and 4). Nothing is logged here: a
  // reply was logged when it was granted.
  const floorCloseKey = `${committee?.phase ?? ''}|${committee?.suspendedAt ?? ''}|${committee?.endedAt ?? ''}|${sessionSuspended ? 's' : ''}${sessionEnded ? 'e' : ''}|${committee?.caucus?.type ?? ''}|${committee?.caucus?.proposedBy ?? ''}|${committee?.caucus?.purpose ?? ''}|${committee?.caucus?.tourStartedAt ?? ''}`;
  const prevFloorCloseRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevFloorCloseRef.current;
    prevFloorCloseRef.current = floorCloseKey;
    if (prev === null || prev === floorCloseKey) return;
    setPopover('extraTime', false);
    // Yield closes with the motion too; unmounting drops its local recipient timer.
    setPopover('yield', false);
    if (!rtrOpen && !openPopovers.rightToReply) return;
    setPopover('rightToReply', false);
    setRtrOpen(false);
    setRtrTimerActive(false);
    setRtrCountry('');
    setRtrTimeRemaining(rtrSeconds);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorCloseKey]);

  // ── Gavel knock when time is nearly up ──────────────────────────────────────
  // A pure READ of the timer values above (RULES 3 and 4): no setCommittee, no
  // updateLocal, no localUpdateTime, no DB write. Moderator's device only, so one laptop
  // knocks per room. The role and the ended/suspended state are derived from the row
  // itself as well as from state, because both states lag the first loaded commit.
  // The store is hydrated from the DB once, at load, so a change made on ANOTHER chair's
  // laptop (then a gavel handover) would otherwise leave this device knocking at the old
  // mark. Copy the two gavel keys across whenever the realtime row carries new values.
  // A change made HERE lands in the store first and the echo writes the same value back.
  const dbGavelOn = committee?.dbSettings?.gavelSoundEnabled;
  const dbGavelAt = committee?.dbSettings?.gavelSoundAtSeconds;
  // Auto start (Oct 2026) follows the ROW the same way: another chair's switch reaches this
  // device's store, and the press-time read below (`autoStartOn`) sees it.
  const dbAutoStart = committee?.dbSettings?.autoStartSpeakerTimer;
  const gavelCode = committee?.code;
  useEffect(() => {
    if (!gavelCode) return;
    if (typeof dbGavelOn === 'boolean') updateSetting(gavelCode, 'gavelSoundEnabled', dbGavelOn);
    if (typeof dbGavelAt === 'number') updateSetting(gavelCode, 'gavelSoundAtSeconds', dbGavelAt);
    if (typeof dbAutoStart === 'boolean') updateSetting(gavelCode, 'autoStartSpeakerTimer', dbAutoStart);
  }, [gavelCode, dbGavelOn, dbGavelAt, dbAutoStart, updateSetting]);
  const gavelSettings = committee ? getSettings(committee.code) : null;
  // Name AND device (src/lib/gavelDevice.ts): a same-name phone must never knock too.
  const gavelCue: GavelCue = {
    armed: !!committee && gavelSettings?.gavelSoundEnabled !== false
      && !isViewOnly && gavelRoleOf(committee).isModerator
      && !sessionEnded && !sessionSuspended && !committee.endedAt && committee.phase !== 'adjourned',
    atSeconds: gavelSettings?.gavelSoundAtSeconds ?? 15,
    scope: committee?.code,
  };
  // One speaker clock serves the GSL, the moderated caucus and Tour de Table.
  // Each clock passes its anchor identity: the knock needs a continuous countdown step on
  // one anchor (src/lib/useGavelCue.ts), never a reseat, a catch-up or a woken tab's jump.
  useGavelCue(speakerTimeRemaining, timerRunning, gavelCue, speakerClockEpoch);
  // The unmoderated / Consultation total. The moderated caucus total is left out on
  // purpose: its speakers already knock, and two knocks at once would say nothing.
  useGavelCue(caucusSeconds, committee?.caucus?.type === 'unmoderated' && !!caucusAnchor, gavelCue, `${caucusAnchor}|${caucusAnchoredRemaining}`);
  useGavelCue(rtrTimeRemaining, rtrTimerActive, gavelCue, rtrCountry);

  // ── A speech starts → leave the Roll Call tab for the queue ─────────────────
  // The Roll Call tab (showSliders) sorts A-Z; the owner's rule is that any speech start
  // (GSL Start / Next / call first, moderated-caucus Next, Tour de Table advance) goes back
  // to the queue, and RollCallPanel then scrolls to the top. One effect over press-driven
  // values covers every path: the floor speaker, the caucus speaker and the clock's
  // running BOOLEAN (false → true only). Nothing per second, no setCommittee, no
  // updateLocal, no localUpdateTime (RULES 3 and 4). Right of Reply touches none of them.
  const speechStartKey = `${committee?.currentSpeaker?.delegateId ?? ''}|${committee?.caucus?.currentSpeaker ?? ''}`;
  const prevSpeechStartRef = useRef<{ key: string; running: boolean } | null>(null);
  useEffect(() => {
    const prev = prevSpeechStartRef.current;
    prevSpeechStartRef.current = { key: speechStartKey, running: timerRunning };
    if (!prev) return;                                         // first pass: baseline only
    const newSpeaker = speechStartKey !== prev.key && speechStartKey !== '|';
    const clockStarted = timerRunning && !prev.running;
    if (newSpeaker || clockStarted) setShowSliders(false);
  }, [speechStartKey, timerRunning]);

  // Keep delegateStatusRef in sync with DB truth (realtime events, initial load).
  // Cycles update the ref immediately; this effect reconciles external changes.
  useEffect(() => {
    if (!committee?.delegates) return;
    const incoming = new Map(committee.delegates.map((d) => [d.id, d.status]));
    // Only overwrite entries that have NOT been dirtied by a pending cycle
    // (i.e. entries not currently "in flight"). Simplest safe approach: full replace.
    delegateStatusRef.current = incoming;
  }, [committee?.delegates]);

  const prevPhaseRef = useRef<string | null>(null);

  // Tutorial — fires once on first pre-session → speakers-list transition
  useEffect(() => {
    if (!committee) return;
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = committee.phase;
    if (committee.phase === 'speakers-list' && prev === 'pre-session') {
      const key = 'gavelling_tutorial_seen_' + committee.id;
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, '1');
        setShowTutorial(true);
      }
    }
  }, [committee?.phase, committee?.id]);

  // Stable Set references — prevents RollCallPanel re-renders when only timer ticks
  const gslListIds = useMemo(
    () => {
      const ids = new Set((committee?.speakersList ?? []).map((s) => s.delegateId));
      if (committee?.currentSpeaker?.delegateId) ids.add(committee.currentSpeaker.delegateId);
      return ids;
    },
    [committee?.speakersList, committee?.currentSpeaker]
  );
  const caucusQueueIds = useMemo(
    () => new Set((committee?.caucusQueue ?? []).map((s) => s.delegateId)),
    [committee?.caucusQueue]
  );

  const caucusRollCallCommittee = useMemo(
    () => committee ? { ...committee, speakersList: committee.caucusQueue ?? [], currentSpeaker: null } : null,
    // caucus / pendingMotions / endedAt too: RollCallPanel's memo compares all three, and a
    // snapshot missing them kept the OLD caucus speaker at #1 of the sidebar queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [committee?.caucusQueue, committee?.delegates, committee?.phase, committee?.caucus, committee?.pendingMotions, committee?.endedAt]
  );

  // ── Stable callbacks (must be before early returns — Rules of Hooks) ──────────

  // Offline resilience: one status write with its pin. The pin holds while the write is
  // pending (the overlay in applyPinnedStatuses), is refreshed when it lands (a refetch that
  // started before the landing must not flash the old value), and only a REAL refusal (the
  // write resolves false; a network failure parks instead) unpins and reads the roster back.
  // The result of a press that a newer press superseded is ignored.
  const writeDelegateStatusPinned = useCallback((delegateId: string, status: DelegateStatus) => {
    const tap = (statusTapRef.current[delegateId] ?? 0) + 1;
    statusTapRef.current[delegateId] = tap;
    pendingStatusWrites.current[delegateId] = { value: status, at: Date.now() };
    void setDelegateStatusInDB(delegateId, status, committeeCodeRef.current, chairSuffixRef.current).then((ok) => {
      if (statusTapRef.current[delegateId] !== tap) return;
      if (ok) { pendingStatusWrites.current[delegateId] = { value: status, at: Date.now() }; return; }
      if (pendingStatusWrites.current[delegateId]?.value === status) delete pendingStatusWrites.current[delegateId];
      syncRef.current?.mark('delegates', 0);
    });
  }, []);

  // Cycle a delegate's roll-call status using a mutable ref so rapid clicks always
  // read the post-previous-click status, not a stale render closure.
  const handleCycleStatus = useCallback((delegateId: string) => {
    const current = delegateStatusRef.current.get(delegateId);
    if (current === undefined) return;
    const next: DelegateStatus =
      current === 'absent' ? 'present' : current === 'present' ? 'present-voting' : 'absent';
    delegateStatusRef.current.set(delegateId, next); // Update ref immediately before re-render
    updateLocal(setCommittee, (c) => ({
      ...c,
      delegates: c.delegates.map((d) => d.id === delegateId ? { ...d, status: next } : d),
      ...(next === 'absent' && c.phase !== 'pre-session' ? {
        speakersList: c.speakersList.filter((s) => s.delegateId !== delegateId),
        caucusQueue: (c.caucusQueue ?? []).filter((s) => s.delegateId !== delegateId),
      } : {}),
    }), true);
    if (OFFLINE_RESILIENCE) writeDelegateStatusPinned(delegateId, next);
    else setDelegateStatusInDB(delegateId, next, committeeCodeRef.current, chairSuffixRef.current);
    if (next === 'absent' && committeePhaseRef.current !== 'pre-session') {
      removeFromSpeakersListInDB(committeeIdRef.current, delegateId, committeeCodeRef.current, chairSuffixRef.current);
      removeFromCaucusListInDB(committeeIdRef.current, delegateId, committeeCodeRef.current, chairSuffixRef.current);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddToSpeakersList = useCallback((delegateId: string) => {
    if (!committee) return;
    const delegate = committee.delegates.find((d) => d.id === delegateId);
    if (!delegate) return;
    const alreadyOn = committee.speakersList.some((s) => s.delegateId === delegateId);
    if (alreadyOn) return;
    if (committee.currentSpeaker?.delegateId === delegateId) return;
    updateLocal(setCommittee, (c) => ({ ...c, speakersList: [...c.speakersList, { delegateId, country: delegate.country }] }), true);
    addToSpeakersListInDB(committee.id, delegateId, delegate.country, committee.code, committee.dbChairJoinSuffix ?? undefined);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.delegates, committee?.speakersList, committee?.currentSpeaker]);

  const handleRemoveFromSpeakersList = useCallback((delegateId: string) => {
    if (!committee) return;
    // Item 6: when a moderated caucus ends (often by EXPIRY, with nobody pressing anything)
    // the sidebar and the top strip swap from the caucus queue to the GSL under the chair's
    // pointer. A press meant for a caucus row then landed on the same delegation's GSL row
    // and deleted its GSL place. Presses in the first moments after the swap are ignored.
    if (Date.now() - modCaucusEndedAtRef.current < LIST_SWAP_GUARD_MS) return;
    updateLocal(setCommittee, (c) => ({ ...c, speakersList: c.speakersList.filter((s) => s.delegateId !== delegateId) }), true);
    removeFromSpeakersListInDB(committee.id, delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id]);

  const handleReorderSpeakersList = useCallback((newList: { delegateId: string; country: string }[]) => {
    if (!committee) return;
    updateLocal(setCommittee, (c) => ({ ...c, speakersList: newList }), true);
    reorderSpeakersListInDB(committee.id, newList, committee.code, committee.dbChairJoinSuffix ?? undefined, 'gsl');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id]);

  // The caucus queue's reorder, stable across renders (it used to be an inline arrow, which
  // defeated RollCallPanel's memo on every page render, timer ticks included).
  const handleReorderCaucusQueue = useCallback((newList: { delegateId: string; country: string }[]) => {
    updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: newList }), true);
    reorderSpeakersListInDB(committeeIdRef.current, newList, committeeCodeRef.current, chairSuffixRef.current, 'caucus');
  }, []);

  const handleStatusChange = useCallback((delegateId: string, status: DelegateStatus) => {
    if (!committee) return;
    // Pin this row against any refetch whose snapshot predates the write below.
    if (!OFFLINE_RESILIENCE) pendingStatusWrites.current[delegateId] = { value: status, at: Date.now() };
    updateLocal(setCommittee, (c) => ({
      ...c,
      delegates: c.delegates.map((d) => d.id === delegateId ? { ...d, status } : d),
      ...(status === 'absent' && c.phase !== 'pre-session' ? {
        speakersList: c.speakersList.filter((s) => s.delegateId !== delegateId),
        caucusQueue: (c.caucusQueue ?? []).filter((s) => s.delegateId !== delegateId),
      } : {}),
    }), true);
    if (OFFLINE_RESILIENCE) writeDelegateStatusPinned(delegateId, status);
    else void setDelegateStatusInDB(delegateId, status, committee.code, committee.dbChairJoinSuffix ?? undefined).then((ok) => {
      if (ok) return;
      // Refused (or failed): unpin and read the roster back, so the slider shows the truth.
      if (pendingStatusWrites.current[delegateId]?.value === status) delete pendingStatusWrites.current[delegateId];
      syncRef.current?.mark('delegates', 0);
    });
    if (status === 'absent' && committee.phase !== 'pre-session') {
      removeFromSpeakersListInDB(committee.id, delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
      removeFromCaucusListInDB(committee.id, delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.phase]);

  // Roll call "All present / All present+voting / Clear" (PERF-2): ONE optimistic update and
  // ONE statement (set_delegate_statuses) instead of one UPDATE, one realtime event and one
  // refetch per delegate. Every row is pinned exactly like a single status change. The bulk
  // buttons exist only in pre-session, so no list removal is needed; if one is ever offered
  // mid-session, going absent still drops the delegates from both lists. Only when the RPC
  // does not exist (PGRST202) does it fall back to per-row writes; a refusal unpins the rows
  // and reads the roster back.
  const handleBulkStatusChange = useCallback((status: DelegateStatus, ids: string[]) => {
    if (!committee || ids.length === 0) return;
    const at = Date.now();
    const idSet = new Set(ids);
    ids.forEach((id) => { pendingStatusWrites.current[id] = { value: status, at }; });
    const taps = new Map<string, number>();
    if (OFFLINE_RESILIENCE) ids.forEach((id) => { const n = (statusTapRef.current[id] ?? 0) + 1; statusTapRef.current[id] = n; taps.set(id, n); });
    const dropFromLists = status === 'absent' && committee.phase !== 'pre-session';
    updateLocal(setCommittee, (c) => ({
      ...c,
      delegates: c.delegates.map((d) => idSet.has(d.id) ? { ...d, status } : d),
      ...(dropFromLists ? {
        speakersList: c.speakersList.filter((s) => !idSet.has(s.delegateId)),
        caucusQueue: (c.caucusQueue ?? []).filter((s) => !idSet.has(s.delegateId)),
      } : {}),
    }), true);
    const suffix = committee.dbChairJoinSuffix ?? undefined;
    const allIds = committee.delegates.length === ids.length && committee.delegates.every((d) => idSet.has(d.id));
    // Offline resilience: the ids are always sent, so every row is claimed in the pending
    // ledger and the bulk can be parked (src/lib/committeeService.ts, setDelegateStatusesBulk).
    void setDelegateStatusesBulkInDB(committee.id, status, allIds && !OFFLINE_RESILIENCE ? null : ids, committee.code, suffix).then((n) => {
      // Rows a newer press has taken over since are that press's business.
      const current = OFFLINE_RESILIENCE ? ids.filter((id) => statusTapRef.current[id] === taps.get(id)) : ids;
      if (typeof n === 'number') {
        if (OFFLINE_RESILIENCE) { const now = Date.now(); current.forEach((id) => { pendingStatusWrites.current[id] = { value: status, at: now }; }); }
        return;
      }
      if (n === 'unavailable') {
        ids.forEach((id) => setDelegateStatusInDB(id, status, committee.code, suffix));
        return;
      }
      // Refused or failed: unpin and read the roster back rather than showing a roll call
      // that never landed.
      current.forEach((id) => { if (pendingStatusWrites.current[id]?.at === at) delete pendingStatusWrites.current[id]; });
      syncRef.current?.mark('delegates', 0);
    });
    if (dropFromLists) {
      ids.forEach((id) => {
        removeFromSpeakersListInDB(committee.id, id, committee.code, suffix);
        removeFromCaucusListInDB(committee.id, id, committee.code, suffix);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.phase, committee?.delegates, committee?.code, committee?.dbChairJoinSuffix]);

  // ── Taking the speaker holding the floor off it ─────────────────────────────
  // `handleRemoveCurrentSpeaker` (defined with the other action handlers, below the early
  // returns) is published through this ref, so the memoised sidebar gets ONE stable
  // callback and the absent effect below always calls the handler of the latest render.
  const removeCurrentSpeakerRef = useRef<((delegateId?: string) => void) | null>(null);
  const stableRemoveCurrentSpeaker = useCallback((delegateId: string) => {
    removeCurrentSpeakerRef.current?.(delegateId);
  }, []);
  /** "Whoever holds the floor right now", for the strip X (no delegate id to check against). */
  const stableRemoveFloorSpeaker = useCallback(() => {
    removeCurrentSpeakerRef.current?.();
  }, []);
  // The speaker holding the floor was marked ABSENT (sidebar status, the Roll Call tab, the
  // delegate's own phone, another chair device): they leave the floor too. Their speech is
  // logged first; both lists already drop an absent delegate. Never in pre-session roll call
  // (RULE 7) and never during a break. The handler itself checks Moderator, ended and
  // suspended, and derives who holds the floor from the row it is handed.
  const floorAbsentId = (() => {
    if (!committee) return '';
    let id = committee.currentSpeaker?.delegateId ?? '';
    if (!id && committee.phase === 'moderated-caucus' && committee.caucus?.currentSpeaker) {
      id = committee.delegates.find((d) => d.country === committee.caucus!.currentSpeaker)?.id ?? '';
    }
    if (!id) return '';
    return committee.delegates.find((d) => d.id === id)?.status === 'absent' ? id : '';
  })();
  // Whether THIS render may take a speaker off the floor. Evaluated from this render's live
  // values (not the handler's closure, which can predate a kick or a handover), and part of
  // the deps, so the effect re-runs when this device becomes the Moderator later. A re-run
  // after a removal finds `floorAbsentId` empty; a racing repeat is deduped by the turnKey.
  const floorRemovalAllowed = !!committee && !deviceLock.kicked && !sessionEnded && !sessionSuspended
    && !isViewOnly && gavelRoleOf(committee).isModerator;
  useEffect(() => {
    if (!floorAbsentId || !committee || !floorRemovalAllowed) return;
    if (committee.phase === 'pre-session' || committee.phase === 'adjourned' || (committee.phase as string) === 'roll-call') return;
    // A laptop that just woke holds an old row: refetch first, re-run on catchUpTick.
    if (syncRef.current && !syncRef.current.isFresh()) return;
    removeCurrentSpeakerRef.current?.(floorAbsentId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorAbsentId, catchUpTick, floorRemovalAllowed]);

  // No ghost speaker (owner, 23 Oct 2026). The organiser removed the seat holding the floor
  // (Manage → Committees deletes its `delegates` row; `current_speaker.delegate_id` is then
  // SET NULL with the country left behind, and the Moderator never reads current_speaker
  // events, RULE 6). The floor holder is no longer on the roster, so the floor is empty: it
  // is cleared ONCE, on the Moderator's device, through the same handler as the strip X
  // (pause, log the speech, conditional clear). Keyed on who it was, so a re-render never
  // repeats it. Never a Room Order placeholder (not a delegation), never in a roll call or
  // a break, never from a stale snapshot. Pressing nothing; writing nothing per second.
  const floorGoneKey = (() => {
    if (!committee || isRoomOrderCaucus(committee.caucus)) return '';
    const byName = (name: string) => committee.delegates.some((d) => d.country.toLowerCase() === name.toLowerCase());
    const floor = committee.currentSpeaker;
    if (floor?.country) {
      const known = floor.delegateId ? committee.delegates.some((d) => d.id === floor.delegateId) : byName(floor.country);
      return known ? '' : `${floor.delegateId || ''}:${floor.country}`;
    }
    const caucusFloor = committee.phase === 'moderated-caucus' ? committee.caucus?.currentSpeaker : null;
    return caucusFloor && !byName(caucusFloor) ? `caucus:${caucusFloor}` : '';
  })();
  const floorGoneDoneRef = useRef('');
  useEffect(() => {
    if (!floorGoneKey) { floorGoneDoneRef.current = ''; return; }
    if (!committee || !floorRemovalAllowed || floorGoneDoneRef.current === floorGoneKey) return;
    if (committee.phase === 'pre-session' || committee.phase === 'adjourned' || (committee.phase as string) === 'roll-call') return;
    if (syncRef.current && !syncRef.current.isFresh()) return;
    floorGoneDoneRef.current = floorGoneKey;
    removeCurrentSpeakerRef.current?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floorGoneKey, catchUpTick, floorRemovalAllowed]);

  // Roll Call (RollCallPanel's status slider) made an absent delegation with a waiting-room
  // request present: drop that country's request from local state. The panel deletes the
  // motion row itself, after the status write lands. Functional updater, so no stale
  // committee is captured.
  const handleJoinRequestResolved = useCallback((country: string) => {
    updateLocal(setCommittee, (c) => {
      const pm = c.pendingMotions ?? [];
      const next = pm.filter((m) => !((m.type as string) === 'join-request' && m.proposedBy === country));
      return next.length === pm.length ? c : { ...c, pendingMotions: next };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // Can the moderated-caucus queue take this delegate right now? The sidebar asks BEFORE it
  // marks an absent delegate Present, so a full queue never leaves someone Present but not
  // queued; on "no" it raises the queue-full notification (top right). Read through a ref, assigned every
  // render, so the memoised RollCallPanel always gets the live caucus and speaker clock
  // behind one stable callback. Same capacity rule as the main caucus view, read LIVE.
  const caucusRoomRef = useRef<(delegateId: string) => boolean>(() => true);
  caucusRoomRef.current = (delegateId: string) => {
    const c = committee;
    if (!c?.caucus || c.caucus.type !== 'moderated') return true;
    const queue = c.caucusQueue ?? [];
    const d = c.delegates.find((x) => x.id === delegateId);
    if (queue.some((s) => s.delegateId === delegateId) || (d && c.caucus.currentSpeaker === d.country)) return true;
    const cap = caucusQueueCapacity(
      moderatedCaucusRemainingNow(c.caucus, speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt),
      c.caucus.speakingTime,
      queue.length,
      c.currentSpeaker ? speakerRemainingNow(speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt) : 0,
    );
    if (queue.length < cap) return true;
    notifyCaucusQueueFull(t);
    return false;
  };
  const canAddToCaucusQueue = useCallback((delegateId: string) => caucusRoomRef.current(delegateId), []);

  // A seat added from the inline seat field (SeatAddField, beside the quorum tabs) is created PRESENT, in
  // roll call and mid-session alike: a chair adds a seat because that delegation is in the
  // room right now, and having to add it and then answer roll for it was two steps for one
  // fact. The observer flag rides along in the same INSERT, so a seat never flashes as a
  // voting delegation before a second write makes it an observer.
  const handleDelegateAdd = useCallback(async (country: string, options?: { observer?: boolean }) => {
    if (!committee) return;
    const observer = options?.observer === true;
    const { addDelegate: addDelegateInDB } = await import('@/lib/committeeService');
    const realId = await addDelegateInDB(committee.id, country, committee.code, committee.dbChairJoinSuffix ?? undefined, 'present', observer);
    if (realId) {
      updateLocal(setCommittee, (c) => ({
        ...c,
        delegates: [...c.delegates, { id: realId, country, status: 'present', isObserver: observer }],
      }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id]);

  // Remove a seat from the room (Roll Call's hover X on the flag, owner 29 Nov 2026).
  // Optimistic first: the seat leaves the roster and both lists at once (structural, like any
  // list change), then ONE checked delete (removeDelegate: speakers_list rows cascade, seat
  // claims are forgotten). A refused delete reads the roster and the lists back. Never the
  // delegation holding the floor (RollCallPanel draws no X there, and this refuses it too),
  // never during a vote, never on an ended room. The name is remembered on this device, so
  // typing it again in Add a seat suggests it like any other name; the ledger is keyed by
  // name, so its speeches and points come back with it.
  const floorDelegateId = committee?.currentSpeaker?.delegateId ?? null;
  const floorCaucusCountry = committee?.caucus?.currentSpeaker ?? null;
  const handleDelegateRemove = useCallback((delegateId: string, country: string) => {
    if (!committeeIdRef.current || sessionEnded || committee?.phase === 'voting') return;
    if (delegateId === floorDelegateId || (floorCaucusCountry && floorCaucusCountry === country)) return;
    const removed = committee?.delegates.find((d) => d.id === delegateId);
    updateLocal(setCommittee, (c) => ({
      ...c,
      delegates: c.delegates.filter((d) => d.id !== delegateId),
      speakersList: c.speakersList.filter((s) => s.delegateId !== delegateId),
      caucusQueue: (c.caucusQueue ?? []).filter((s) => s.delegateId !== delegateId),
    }), true);
    rememberRemovedSeat(committeeCodeRef.current, { name: country, observer: removed?.isObserver === true });
    void removeDelegateInDB(delegateId, committeeCodeRef.current, chairSuffixRef.current).then((ok) => {
      if (ok) return;
      syncRef.current?.mark('delegates', 0);
      syncRef.current?.mark('lists', 0);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionEnded, committee?.phase, floorDelegateId, floorCaucusCountry, committee?.delegates]);

  // Prevent browser back button from leaving an active session.
  // When sessionEnded or sessionSuspended become true the effect re-runs,
  // the cleanup removes the listener, and the early return skips re-adding it.
  useEffect(() => {
    if (sessionEnded || sessionSuspended) return;
    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [sessionEnded, sessionSuspended]);

  useEffect(() => {
    if (!sessionEnded && !sessionSuspended) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') router.push('/sessions'); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sessionEnded, sessionSuspended, router]);

  // Previous lifecycle stamps, so a stamp that goes BACK to null (MotionsModal rolling back a
  // Suspend / End whose write failed, R-5) also drops the overlay. Only that transition
  // clears it: a legacy 'adjourned' row that never carried suspended_at is left alone.
  const prevLifecycleRef = useRef<{ endedAt: string | null; suspendedAt: string | null }>({ endedAt: null, suspendedAt: null });
  useEffect(() => {
    const prev = prevLifecycleRef.current;
    const endedAt = committee?.endedAt ?? null;
    const suspendedAt = committee?.suspendedAt ?? null;
    prevLifecycleRef.current = { endedAt, suspendedAt };
    if (endedAt) {
      setSessionEnded(true);
      setSessionSuspended(false);
      // The rejoin blob is NOT forgotten here any more (owner, 7 Oct 2026). It is the one
      // thing that brings a chair who ended the room by accident back to it, and the room
      // can be restarted for 24 hours. The canRestart effect below forgets it once the
      // window has passed.
    } else if (suspendedAt) {
      setSessionSuspended(true);
      setSessionEnded(false);
    } else {
      if (prev.endedAt) setSessionEnded(false);
      if (prev.suspendedAt) setSessionSuspended(false);
    }
  }, [committee?.endedAt, committee?.suspendedAt]);

  useEffect(() => {
    if (sessionSuspended) setSuspendTab('suspend');
  }, [sessionSuspended]);

  // C-1 / G-4 (local half): a suspended or ended session owns no running clock. suspendDebate
  // and endDebate freeze the DB anchors; this stops this device's tick at the live value so
  // it cannot run on under the overlay and fire a stop-at-zero write mid-break. A read-only
  // side effect (RULES 3 and 4): no setCommittee, no debounce, no DB write.
  useEffect(() => {
    if (!sessionSuspended && !sessionEnded) return;
    setTimerRunning(false);
    const { base, startedAt } = speakerAnchorRef.current;
    if (startedAt) seatSpeakerClock(speakerRemainingNow(base, startedAt), null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionSuspended, sessionEnded]);

  // The caucus loading screens (moderated / Tour de Table 3.5 s, unmoderated / Consultation
  // 3 s) show once per caucus INSTANCE, keyed on its identity (who raised it, what it is, when
  // it passed: `caucusIdentityKey`), never on its clock (owner, 23 Oct 2026: extending "should
  // not be a loading screen, but simply add the timer"). Keyed on totalTime, an extension
  // replayed the splash and unmounted the floor, losing the Consultation's own timer. A RELOAD
  // mid-caucus never replays it either: the first committee this page holds records the caucus
  // it is already in as seen, so only a caucus that becomes current afterwards shows it.
  const caucusLoadingFiredRef = useRef(false);
  const prevCaucusKeyRef = useRef<string | null>(null);
  const unmodLoadingFiredRef = useRef(false);
  const prevUnmodKeyRef = useRef<string | null>(null);
  const caucusSplashSeenRef = useRef<string | null>(null);   // committee id whose load was recorded
  const caucusIdentity = caucusIdentityKey(committee?.phase, committee?.caucus);
  useEffect(() => {
    if (!committee) return;
    // The first committee this page holds (a load or a reload): whatever caucus it is in
    // already started before this page existed, so it is recorded as seen.
    const firstLook = caucusSplashSeenRef.current !== committee.id;
    if (firstLook) caucusSplashSeenRef.current = committee.id;
    const mod = committee.phase === 'moderated-caucus' && !!caucusIdentity;
    const unmod = committee.phase === 'unmoderated-caucus' && !!caucusIdentity;
    if (!mod) {
      prevCaucusKeyRef.current = null;
      caucusLoadingFiredRef.current = false;
      setCaucusPanelLocked(false);
    }
    if (!unmod) {
      prevUnmodKeyRef.current = null;
      unmodLoadingFiredRef.current = false;
    }
    if (!mod && !unmod) return;
    const keyRef = mod ? prevCaucusKeyRef : prevUnmodKeyRef;
    const firedRef = mod ? caucusLoadingFiredRef : unmodLoadingFiredRef;
    const setLoadingFlag = mod ? setCaucusLoading : setUnmodLoading;
    if (keyRef.current !== caucusIdentity) {
      keyRef.current = caucusIdentity;
      firedRef.current = firstLook;
    }
    if (mod) setCaucusPanelLocked(true);
    if (firedRef.current) return;
    firedRef.current = true;
    setLoadingFlag(true);
    let done = false;
    const t = setTimeout(() => { done = true; setLoadingFlag(false); }, mod ? 3500 : 3000);
    return () => {
      clearTimeout(t);
      // Cut short (the caucus changed or left): never leave the splash up, and let the same
      // caucus show it again only if it never finished (a remount).
      if (!done) { setLoadingFlag(false); firedRef.current = false; }
    };
  // Only the room and the caucus identity decide; never the clock or any other field.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.phase, caucusIdentity]);

  // ── A room stuck in `voting` with no ballot (src/lib/votingPhaseUnload.ts) ────
  // /voting/[code] puts the room into `voting`; a Moderator who closed that tab without
  // "Back to Session" left every delegate phone on "Vote in progress" for good. On load the
  // Moderator's device checks, once: row said `voting` at first load and still does, no document has an open vote_state,
  // and no voting tab on THIS device is alive, then the room goes back to its remembered
  // phase through the same RPC ("Back to Session"). The new phase arrives by realtime.
  // Only a room that was ALREADY `voting` when this page first loaded is a candidate: a
  // later transition into `voting` is a voting tab opening right now (its alive stamp may
  // not have landed yet, and its roll call has not started), never a stale room.
  const votingReleaseRef = useRef(false);
  const firstPhaseRef = useRef<{ id: string; phase: string } | null>(null);
  useEffect(() => {
    // Declared before the release effect, so it has recorded the first phase by the time that runs.
    if (committee && firstPhaseRef.current?.id !== committee.id) firstPhaseRef.current = { id: committee.id, phase: committee.phase };
  }, [committee?.id, committee?.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (votingReleaseRef.current || !committee || accessState !== 'allowed') return;
    if (firstPhaseRef.current?.phase !== 'voting') return;
    if (committee.phase !== 'voting' || committee.endedAt || committee.suspendedAt) return;
    if (deviceLock.kicked || !gavelRoleOf(committee).isModerator) return;
    if (votingTabAliveRecently(committee.code)) return;
    votingReleaseRef.current = true;
    const { id, code: c } = committee;
    const suffix = committee.dbChairJoinSuffix ?? undefined;
    void loadVoteStates(id).then((states) => {
      if (!states) { votingReleaseRef.current = false; return; }   // unreadable: try on a later render
      if (Object.values(states).some(isVoteOpen)) return;
      void setVotingPhase(id, false, c, suffix).then((r) => {
        if (r.ok && r.phase) { const phase = r.phase; updateLocal(setCommittee, (prev) => (prev.id === id && prev.phase === 'voting' ? { ...prev, phase } : prev)); }
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.phase, accessState, committee?.dbHeadChair, committee?.dbHeadChairDevice, deviceLock.kicked]);

  useEffect(() => {
    if (!committee?.expiresAt) { setHoursRemaining(null); return; }
    function calc() {
      const ms = new Date(committee!.expiresAt!).getTime() - serverNow();
      setHoursRemaining(Math.max(1, Math.ceil(ms / (1000 * 60 * 60))));
    }
    calc();
    const id = setInterval(calc, 60_000);
    return () => clearInterval(id);
  }, [committee?.expiresAt]);

  /**
   * Is the end still undoable? `canReopenEndedRoom` compares `ended_at` against the
   * DATABASE clock (RULE 6b), re-checked once a minute like the hours above, so the
   * Restart button leaves on its own when the window closes and is never a dead control.
   *
   * It is also where the rejoin blob is forgotten: while the room can still be restarted,
   * that blob is exactly how the chair gets back to it, so it is kept until the window has
   * passed (`gavelling-rejoin`, read by LiveRoomsGate on /sessions).
   */
  const committeeEndedAt = committee?.endedAt ?? null;
  const committeeOrigin = committee?.sessionOrigin;
  // A conference room stays restartable until its conference's last day is over (owner,
  // 23 Oct 2026; src/lib/conferenceRoomWindow.ts). Null until read, or for a standalone room:
  // the 24-hour window then applies.
  const conferenceEndsAt = useConferenceRoomEndsAt(committee?.id, committeeOrigin === 'conference');
  useEffect(() => {
    if (!committeeEndedAt) { setCanRestart(false); setRestartError(null); return; }
    // `canReopenEndedRoom` reads only `endedAt` and the origin, so those are all this needs;
    // keying the effect on them rather than the committee object keeps it off every refetch.
    const row = { endedAt: committeeEndedAt, sessionOrigin: committeeOrigin } as Committee;
    function check() {
      const ok = canReopenEndedRoom(row, serverNow(), conferenceEndsAt);
      setCanRestart(ok);
      if (!ok) { try { localStorage.removeItem('gavelling-rejoin'); } catch { /* ignore */ } }
    }
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [committeeEndedAt, committeeOrigin, conferenceEndsAt]);

  /**
   * Undo an End Debate (owner, 7 Oct 2026: "when someone ends debate, going onto the same
   * session within 24 hours, it still allows them back in to restart it").
   *
   * Optimistic first, then checked (RULE 5): the overlay drops at once, and if the write
   * did not land BOTH the row fields and the two overlay flags go back exactly as the
   * organiser-broadcast path rolls a failed break back, with a translated sentence (never a
   * raw error). The room lands in `pre-session`, where a resumed suspension lands too, so
   * Begin Session restores a paused caucus through `beginSessionAfterRollCall` (C-1).
   *
   * Offered to any chair device, Commenter included (AGENTS.md rule 15): the join page
   * forces every chair on an ended room down the Commenter path, so a view-only gate would
   * hide the control from the only person who can undo the accident. After it lands, this
   * device takes the gavel when the gavel is free or already names this chair, so the chair
   * who restarted is not stranded as a Commenter in a live room. One attempt, silent on
   * failure: "Take the gavel" is still in the top bar.
   */
  const handleRestartSession = useCallback(() => {
    if (!committee || !committee.endedAt) return;
    const id = committee.id;
    const suffix = committee.dbChairJoinSuffix ?? undefined;
    const before = {
      phase: committee.phase,
      endedAt: committee.endedAt ?? null,
      expiresAt: committee.expiresAt ?? null,
      suspendedAt: committee.suspendedAt ?? null,
      resumingChair: committee.resumingChair ?? null,
    };
    // Decided at PRESS time, not inside a setCommittee updater (React may run one twice,
    // and a write from inside one is forbidden): while the room is ended nothing can move
    // the gavel, so the row as it stands now is the row the claim would see.
    const takeGavel = !!myChairName && (!committee.dbHeadChair || committee.dbHeadChair === myChairName);
    const forGavel = committee;
    setRestartError(null);
    updateLocal(setCommittee, (c) => ({
      ...c, endedAt: null, expiresAt: null, suspendedAt: null, resumingChair: null, phase: 'pre-session' as const,
    }), true);
    setSessionEnded(false);
    setSessionSuspended(false);
    void reopenEndedSession(id, committee.code, suffix, conferenceEndsAt).then((ok) => {
      if (!ok) {
        updateLocal(setCommittee, (c) => (c.id === id ? { ...c, ...before } : c), true);
        setSessionEnded(!!before.endedAt);
        setSessionSuspended(!!before.suspendedAt && !before.endedAt);
        setRestartError(t('session_restart_failed'));
        return;
      }
      if (takeGavel) claimGavelForThisDevice(forGavel, myChairName);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, committee?.code, committee?.dbChairJoinSuffix, committee?.endedAt, committee?.expiresAt, committee?.suspendedAt, committee?.resumingChair, committee?.phase, committee?.dbHeadChair, myChairName, claimGavelForThisDevice, t, conferenceEndsAt]);

  // Read-state (per conversation) is owned here and mutated by ChatPanel via
  // onReadCountsChange while the panel is open; the header badge below reads the same
  // map. Persist it across reloads (mirrors the delegate view) so the badge reflects
  // genuinely new messages, not the whole backlog, after every refresh.
  // Keyed by READER, not just by committee: two chairs on one dais laptop (or a chair who
  // also opens the delegate view) used to share `chat-read-${code}` and overwrite each
  // other, resurrecting badges on threads they had already read. See src/lib/chatReadKey.ts.
  useEffect(() => {
    if (!committee?.code) return;
    const stored = loadChatReadCounts(committee.code, { role: 'chair', identity: myChairName });
    if (stored) setChatReadCounts(stored);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.code, myChairName]);

  useEffect(() => {
    if (!committee?.code) return;
    saveChatReadCounts(committee.code, { role: 'chair', identity: myChairName }, chatReadCounts);
  }, [chatReadCounts, committee?.code, myChairName]);

  // ── Organiser broadcasts in the chat (messages from the Secretariat) ──────
  // Every broadcast this committee received, expired or not, shown in the Everyone thread
  // (src/lib/broadcastHistory.ts, src/lib/broadcastMessages.ts). One read on mount and one per
  // `broadcastVersion` bump; never written. Counted like any received Everyone message.
  // The same read also refreshes `broadcasts` (the unexpired, non-press subset that drives the
  // cards and the scheduled Pause / End), as a NEW array on every read like the dedicated
  // read it replaced.
  const broadcastHistory = useBroadcastHistory(committee?.id, broadcastVersion, true, (rows) => setBroadcasts(activeBroadcastsFrom(rows, serverNow())));
  // Chat off: a chair still reads the Secretariat messages, in a conference room (organisers
  // can broadcast to it) or any room that has received one.
  const secretariatChatShown = committee?.sessionOrigin === 'conference' || broadcastHistory.length > 0;

  // The chat icon's unread total. Memoised on its real inputs (owner, 23 Oct 2026): the page
  // re-renders every second while a clock runs (RULE 3's tick atoms), and each render used to
  // rebuild the whole chat directory over every message. Same numbers, computed only when a
  // message, a broadcast, the roster, the dais or a read mark changes. 0 while chat is open.
  const chatMessages = committee?.messages;
  const chatChairNames = committee?.chairNames;
  const chatDelegates = committee?.delegates;
  const chatIconUnread = useMemo(() => {
    if (showChat || !chatMessages) return 0;
    return chatUnreadTotal(
      withBroadcastMessages(chatMessages, broadcastHistory), myChairName || 'Chair', true,
      chatChairNames ?? [], chatReadCounts, (chatDelegates ?? []).map((d) => d.country),
    );
  }, [showChat, chatMessages, broadcastHistory, myChairName, chatChairNames, chatReadCounts, chatDelegates]);

  // Dealing with a broadcast card (acknowledge or dismiss) counts its Secretariat message as
  // read, so it does not linger as a phantom unread on the chat icon. Read counts are a
  // high-water count of received messages, so this moves the Everyone mark up by one only
  // while that message is still among the unread ones (never past it, never down). Refs keep
  // it callable from the card's `run`, which outlives renders.
  const chatReadSourceRef = useRef({ committee, broadcastHistory, myChairName });
  chatReadSourceRef.current = { committee, broadcastHistory, myChairName };
  const markBroadcastReadInChat = useCallback((broadcastId: string) => {
    const { committee: c, broadcastHistory: bcs, myChairName: me } = chatReadSourceRef.current;
    if (!c) return;
    const chatOff = getCommitteeFlags(c).disableChat;
    setChatReadCounts((prev) => {
      if (chatOff) {
        const k = SECRETARIAT_READ_KEY;
        const read = prev[k] ?? 0;
        const idx = bcs.findIndex((b) => b.id === broadcastId);
        return idx < 0 || idx < read ? prev : { ...prev, [k]: read + 1 };
      }
      const reader = me || 'Chair';
      const everyone = buildChatConversations(
        withBroadcastMessages(c.messages, bcs), reader, true, c.chairNames ?? [], c.delegates.map((d) => d.country),
      ).find((conv) => conv.key === 'everyone');
      const incoming = (everyone?.messages ?? []).filter((m) => m.sender !== reader);
      const idx = incoming.findIndex((m) => m.id === `${BROADCAST_MESSAGE_PREFIX}${broadcastId}`);
      const read = prev.everyone ?? 0;
      return idx < 0 || idx < read ? prev : { ...prev, everyone: read + 1 };
    });
  }, []);

  // ── Sidebar width ─────────────────────────────────────────────────────────
  // Adopted after mount (localStorage is an external store; reading it during
  // render would desync the server markup). Keyed by READER for the same
  // reason the chat read-state is — two chairs on one dais laptop must not
  // resize the roster for each other. See src/lib/sidebarWidth.ts.
  useEffect(() => {
    const stored = loadSidebarWidth({ role: 'chair', identity: myChairName });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored !== null) setSidebarWidth(stored);
  }, [myChairName]);

  // One commit per gesture (pointer release, or one keypress on the focused
  // separator) — never per frame. Writes localStorage and nothing else: no DB
  // write, no committee mutation, so `localUpdateTime` stays where it was.
  const handleSidebarResize = useCallback((next: number) => {
    setSidebarWidth(next);
    saveSidebarWidth({ role: 'chair', identity: myChairName }, next);
  }, [myChairName]);

  // Collapsed sidebar: adopted after mount like the width, one write per toggle. Mod+\
  // toggles it (never while typing in a field).
  useEffect(() => {
    const stored = loadSidebarCollapsed({ role: 'chair', identity: myChairName });
    if (stored !== null) setSidebarCollapsed(stored);
    // A narrow console (an iPad in portrait: layout width under 800) starts folded to the
    // flag rail, because the sidebar at its minimum left the floor cramped (25 Oct 2026).
    // Only when this chair has no stored choice, and nothing is written: a stored choice
    // always wins, and the chair's first toggle stores one.
    else if (consoleLayoutWidth() < SIDEBAR_AUTO_COLLAPSE_BELOW) setSidebarCollapsed(true);
  }, [myChairName]);
  const toggleSidebarCollapsed = useCallback((next?: boolean) => {
    setSidebarCollapsed((prev) => {
      const value = typeof next === 'boolean' ? next : !prev;
      saveSidebarCollapsed({ role: 'chair', identity: myChairName }, value);
      return value;
    });
  }, [myChairName]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '\\' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      toggleSidebarCollapsed();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSidebarCollapsed]);

  // ── Notifications ─────────────────────────────────────────────────────────
  // See src/lib/sessionNotifications.ts for the four rules this obeys. The store is
  // headless and module-level, so everything below is a pure producer: it never
  // touches committee state, never arms the structural debounce, and never awaits a
  // DB write (the actions delegate straight to the existing optimistic handlers).

  // Suppress while a delegate is actually speaking. Keyed on the `timerRunning`
  // BOOLEAN, never on the per-second `speakerTimeRemaining` atom (RULE 3/4) — this
  // effect must not re-run once a second. `timerRunning` drives both the GSL clock and
  // the moderated-caucus speaker clock (they share this atom), so one effect covers
  // both. Suppression only HIDES: TTLs pause and nothing is dropped (rule 2), so a
  // request raised mid-speech is still waiting when the gavel comes down.
  //
  // Every exit from a running clock lands back here because they all go through
  // `setTimerRunning(false)`: pause (`handleToggleTimer`), Next on the GSL
  // (`handleNextSpeaker`) and in caucus (`handleNextCaucusSpeaker`), restart
  // (`handleRestartTime`), and the tick itself when it reaches zero. Unmount is covered
  // by the cleanup — the store is module-level, so leaving `suppressed` armed on the way
  // out would hide the stack for good on the next mount.
  useEffect(() => {
    setNotificationsSuppressed(timerRunning);
    return () => setNotificationsSuppressed(false);
  }, [timerRunning]);

  // GSL speak requests → one card per pending `gsl-request` motion.
  const pendingMotions = committee?.pendingMotions;
  useEffect(() => {
    const requests = (pendingMotions ?? []).filter((m) => (m.type as string) === 'gsl-request');
    const liveKeys = new Set<string>();

    for (const m of requests) {
      // Optimistic temp ids are replaced by the real UUID a moment later (AGENTS.md,
      // MOTIONS MODAL). Keying on a temp id would mint a SECOND card the instant the
      // UUID lands, and the reject write would fire against an id the DB never had.
      if (m.id.startsWith('temp-')) continue;
      const key = notifyKey.gsl(m.id);
      liveKeys.add(key);
      const nudge = gslNudges[m.id] ?? 0;
      const raisedFor = raisedGslForRef.current.get(key);
      if (raisedGslKeysRef.current.has(key)) {
        // Raised before. Still on the stack: nothing to do. Dismissed (its x): only a NEW
        // nudge from the phone brings it back (a touched topic or a Realtime nudge).
        // A change seen while the card is showing is already on it: record it, or the
        // dismissed card would come back for a nudge the chair has already seen.
        if (hasNotification(key)) { raisedGslForRef.current.set(key, { topic: m.topic ?? '', nudge }); continue; }
        if (raisedFor && raisedFor.topic === (m.topic ?? '') && raisedFor.nudge === nudge) continue;
      }

      let delegateId = '';
      try { delegateId = JSON.parse(m.topic).delegateId; } catch {}
      if (!delegateId) continue;

      const motionId = m.id;
      const country = m.proposedBy;
      const found = getCountryByName(country);
      raisedGslKeysRef.current.add(key);
      raisedGslForRef.current.set(key, { topic: m.topic ?? '', nudge });
      notify({
        key,
        kind: 'gsl-request',
        flagCode: found?.code,
        title: getCountryDisplayName(country, language),
        body: t('notif_gsl_requests_addition'),
        // STICKY, and it has to be. This card is now the ONLY chair-side affordance for a
        // GSL request: the full-width banner below the header is gone, and MotionsModal
        // filters `gsl-request` out of every list it draws. The chair clears it deliberately:
        // Accept, Reject, or the card's x. The x does not decide: a phone's "Request again"
        // nudges the same request (`requestGslSpot`, src/lib/gslRequestNudge.ts) and the
        // dismissed card comes back (above).
        ttlMs: null,
        actions: [
          {
            id: 'accept',
            label: t('notif_accept'),
            tone: 'accept',
            run: () => gslActionsRef.current.approve(motionId, delegateId, country),
          },
          {
            id: 'reject',
            label: t('notif_reject'),
            tone: 'reject',
            run: () => gslActionsRef.current.deny(motionId),
          },
        ],
        // Unreachable while `ttlMs` is null, and kept as the explicit statement of what
        // must happen if anyone ever puts a TTL back: the CARD leaves, the MOTION does
        // not. Deleting the row here would silently deny a delegate who is still waiting
        // for an answer. The same rule governs the card's x — dismissing is not deciding.
        onExpire: () => {},
      });
    }

    // Anything that left the pending list was approved or denied elsewhere — in
    // MotionsModal on this device, in the banner, or by a Commenter over realtime.
    // Pull its card immediately so the stack cannot offer a dead action.
    for (const key of Array.from(raisedGslKeysRef.current)) {
      if (liveKeys.has(key)) continue;
      raisedGslKeysRef.current.delete(key);
      raisedGslForRef.current.delete(key);
      dismissNotification(key);
    }
  }, [pendingMotions, language, t, gslNudges]);

  // The phone's Realtime nudge for a request already waiting (src/lib/gslRequestNudge.ts).
  // It only re-raises a DISMISSED card for a request that is still pending (the effect above
  // checks both); it decides nothing and writes nothing.
  const gslNudgeCommitteeId = committee?.id ?? null;
  useEffect(() => {
    if (!gslNudgeCommitteeId) return;
    const ch = supabase.channel(gslNudgeTopic(gslNudgeCommitteeId));
    ch.on('broadcast', { event: GSL_NUDGE_EVENT }, ({ payload }) => {
      const id = (payload as { id?: unknown } | undefined)?.id;
      if (typeof id !== 'string' || !id) return;
      setGslNudges((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
    });
    ch.subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [gslNudgeCommitteeId]);

  // Chat → CO-CHAIR ONLY, and never with message content. (`chatMessages` = committee?.messages,
  // declared with the chat icon's unread memo above.)
  useEffect(() => {
    const committeeId = committee?.id ?? null;
    if (!committeeId) return;
    // Fresh committee (or first load) — adopt the whole backlog as already seen.
    if (seenChatCommitteeRef.current !== committeeId) {
      seenChatCommitteeRef.current = committeeId;
      seenChatIdsRef.current = new Set((chatMessages ?? []).map((m) => m.id));
      return;
    }
    const seen = seenChatIdsRef.current ?? new Set<string>();
    seenChatIdsRef.current = seen;

    for (const m of chatMessages ?? []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      // Consumed either way — marking before the guards means closing the chat panel
      // cannot burst cards for messages the chair already had on screen.
      if (!isViewOnly) continue;                       // head chair gets no chat cards
      if (m.sender === '__system__' || m.content.startsWith('__log__:')) continue;
      if (!myChairName || m.sender === myChairName) continue;   // never our own
      // Addressed to this dais: public, to the chairs thread, or a DM to this chair.
      // A group message (`group:<id>`) is resolved below: null unless this chair is a member.
      const forMe = !m.isPrivate || m.recipient === 'Chairs' || m.recipient === myChairName || !!m.recipient?.startsWith('group:');
      if (!forMe) continue;
      // The thread this message lands in. Suppress ONLY when that exact thread is on screen
      // (published by ChatPanel, src/lib/chatViewing.ts). This used to be `if (showChat)`,
      // which silenced a DM while the chair was reading Everyone and still let a card raised
      // a moment before opening the chat sit over the thread it was about.
      const convKey = chatConvKeyForMessage(m, myChairName, true, committee?.chairNames ?? [], chatMessages, committee?.delegates.map((d) => d.country));
      if (convKey == null) continue;                   // lands in no thread this chair can open
      if (isViewingChatConversation(committeeId, convKey)) continue;

      const found = getCountryByName(m.sender);
      notify({
        key: notifyKey.chat(String(convKey), m.sender),   // one card per sender per thread — a burst collapses
        kind: 'chat',
        flagCode: found?.code,
        title: getCountryDisplayName(m.sender, language),
        // HARD REQUIREMENT: never the message text. The stack is visible to anyone
        // looking at the dais screen; chat is private.
        body: t('notif_chat_sent_message'),
        ttlMs: NOTIFY_TTL.chat,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatMessages, committee?.id, isViewOnly, myChairName, language, t]);

  // ── Organiser broadcasts ──────────────────────────────────────────────────
  // Delivery, rendering and effect. Three separate concerns, deliberately not fused:
  //
  //   1. `runBroadcastEffect` — the ONLY place a broadcast writes to the committee.
  //   2. the card effect      — what the chair SEES. Every chair sees every broadcast.
  //   3. the schedule effect  — WHEN the action runs. Armed on every device; gated to one.
  //
  // Splitting 2 from 3 is what makes a dismissed card still take effect: acknowledging an
  // announcement is not the same as cancelling the pause the organiser scheduled.

  // SINGLE EXECUTION. Every chair on the dais receives this identical row over realtime; if
  // each one called endDebateInDB we would get a write storm and a double state change on a
  // committee that is, by definition, about to become unrecoverable. The gate is the gavel:
  // `isViewOnly` is false on exactly one chair identity (the head chair — see AGENTS.md
  // FEATURE: CHAIR ROLES), so only that device writes. Every other chair still gets the card
  // and learns what is happening; it just does not perform it. This is NOT a security claim
  // (isViewOnly never is, MUST NEVER HAPPEN #15) — it is a de-duplication rule, and the
  // idempotence guards below are what make it safe even when it is wrong.
  const runBroadcastEffect = (b: SessionBroadcast) => {
    if (b.kind !== 'actionable' || !b.action) return;
    if (firedBroadcastsRef.current.has(b.id)) return;     // this device, already done
    if (isViewOnlyRef.current) return;                    // a Commenter only watches
    if (!committee) return;
    // Done on this device before a reload (persisted per room code, see loadFiredBroadcasts).
    if (loadFiredBroadcasts(committee.code).has(b.id)) { firedBroadcastsRef.current.add(b.id); return; }
    // Expired between arming and firing — the organiser's window has closed.
    if (b.expiresAt && new Date(b.expiresAt).getTime() <= serverNow()) return;
    // Too late, checked HERE and not only when arming: a timer armed on a laptop that then
    // slept fires on wake, possibly long after `action_at`, and must not pause or end a room
    // that has carried on since (the same grace the arming pass applies).
    if (b.actionAt && serverNow() - new Date(b.actionAt).getTime() > BROADCAST_LATE_FIRE_GRACE_MS) return;
    // AGENTS.md FEATURE: END DEBATE — `ended_at` is permanent and starts the 1h deletion
    // clock. Never re-write it, and never suspend a committee that has already ended.
    if (committee.endedAt) return;
    if (b.action === 'pause' && committee.suspendedAt) return;   // already suspended
    firedBroadcastsRef.current.add(b.id);
    saveFiredBroadcast(committee.code, b.id, true);

    const code = committee.code;
    const suffix = committee.dbChairJoinSuffix ?? undefined;
    // Optimistic first, DB write fire-and-forget (RULE 5) — exactly the shape MotionsModal
    // uses for the same two transitions, so the two paths cannot drift.
    // The speaker holding the floor spoke too (G-1): log it before the clocks freeze.
    const pauseClock = {
      base: speakerAnchorRef.current.base,
      startedAt: speakerAnchorRef.current.startedAt,
      extraSecs: extraTimeAddedSecsRef.current,
    };
    // A pause keeps an interrupted GSL speaker's place AND time (src/lib/gslFloorReturn.ts),
    // like the Suspend motion: held, not logged. Read before the clear below.
    const backToGsl = b.action === 'pause' ? interruptedGslSpeaker(committee, pauseClock) : null;
    const held = !!backToGsl && holdInterruptedGslSpeaker(committee, backToGsl, pauseClock);
    if (!held) void logFloorSpeech(committee, pauseClock);
    extraTimeAddedSecsRef.current = 0;
    // An organiser END finishes a Room Order Tour de Table for good (a pause only freezes it),
    // and logs every held GSL part once.
    if (b.action !== 'pause') { void creditRoomOrderTour(committee); settleHeldFloors(committee, 'all'); }
    // A Consultation of the Whole floor holder spoke up to now (pause or end): logged once with
    // the flag tap's turn key, before the break freezes the caucus and drops the holder.
    void logCowHolder(committee);
    // ...and then LEAVES the floor, exactly like the Suspend / End motion path. Without this
    // the current_speaker row kept them through the break, and the first Next after a resume
    // logged the same turn again (hours later, so no duplicate window could catch it).
    // Issued after the log so its anchor read is queued ahead of the clear. Conditional and
    // chained: not the blind clear MUST NEVER HAPPEN #5 forbids. Not rolled back with the
    // lifecycle below: the speech is logged and the turn is over either way.
    const floor = committee.currentSpeaker;
    if (floor) {
      updateLocal(setCommittee, (c) => ({ ...c, currentSpeaker: null }), true);
      clearCurrentSpeakerIfUnchanged(committee.id, floor.delegateId, floor.country, code, suffix);
      if (backToGsl) returnSpeakerToGslFront(committee, backToGsl, (u) => updateLocal(setCommittee, u, true));
    }
    // Remembered, so a write that still fails after its retries can be rolled back (R-5):
    // otherwise this laptop sits on a suspended / ended screen while the room carries on.
    const before = {
      phase: committee.phase, suspendedAt: committee.suspendedAt ?? null,
      endedAt: committee.endedAt ?? null, expiresAt: committee.expiresAt ?? null,
    };
    const rollback = () => {
      updateLocal(setCommittee, (c) => ({ ...c, ...before }), true);
      setSessionEnded(!!before.endedAt);
      setSessionSuspended(!!before.suspendedAt && !before.endedAt);
      firedBroadcastsRef.current.delete(b.id);
      saveFiredBroadcast(code, b.id, false);
    };
    if (b.action === 'pause') {
      // S4: the caucus keeps its queue but nobody is on its floor (the speaker just left it).
      updateLocal(setCommittee, (c) => ({
        ...c, suspendedAt: serverNowIso(), phase: 'adjourned' as const,
        caucus: c.caucus?.currentSpeaker ? { ...c.caucus, currentSpeaker: null } : c.caucus,
      }), true);
      setSessionSuspended(true);
      // suspendDebate freezes the caucus total and the speaker clock at live values (C-1)
      // and resolves false when it could not suspend (write failed, or already ended).
      void suspendDebateInDB(committee.id, code, suffix).then((ok) => { if (!ok) rollback(); });
    } else {
      const nowMs = serverNow();   // database clock (T-1)
      // Mirrors endDebate()'s own keep window (ENDED_KEEP_HOURS, src/lib/roomRetention.ts),
      // read from there rather than typed, so the three mirrors cannot drift.
      const expires = new Date(nowMs + ENDED_KEEP_HOURS * 60 * 60 * 1000);
      updateLocal(setCommittee, (c) => ({ ...c, endedAt: new Date(nowMs).toISOString(), expiresAt: expires.toISOString(), phase: 'adjourned' as const }), true);
      setSessionEnded(true);
      setSessionSuspended(false);
      void endDebateInDB(committee.id, code, suffix).then((ok) => { if (!ok) rollback(); });
    }
    markBroadcastSeen(code, b.id);
    markBroadcastReadInChat(b.id);
    dismissNotification(notifyKey.broadcast(b.id));
  };
  broadcastEffectRef.current = runBroadcastEffect;

  // Card per broadcast. `urgent: true` on purpose: rule 2 holds ordinary notifications back
  // while a speaker's clock runs, which is right for a GSL request and wrong for a message
  // that is about to pause or end the debate — the chair needs it BEFORE the speech it
  // interrupts. Sticky (`ttlMs: null`) for the same reason: an organiser announcement is not
  // clutter that should age off unread, and every card carries its own dismiss control.
  const committeeCode = committee?.code;
  useEffect(() => {
    if (!committeeCode) return;
    const seen = loadSeenBroadcasts(committeeCode);
    const now = serverNow();   // compared with DB timestamps (T-1)
    const liveKeys = new Set<string>();

    for (const b of broadcasts) {
      // Re-checked on the client: a row fetched while live can expire with the page open.
      if (b.expiresAt && new Date(b.expiresAt).getTime() <= now) continue;
      const key = notifyKey.broadcast(b.id);
      liveKeys.add(key);
      if (seen.has(b.id)) continue;                              // dismissed on this device
      if (raisedBroadcastKeysRef.current.has(key)) continue;     // already shown this session
      raisedBroadcastKeysRef.current.add(key);

      const actionable = b.kind === 'actionable' && !!b.action;
      const broadcast = b;
      notify({
        key,
        kind: 'broadcast',
        urgent: true,
        title: broadcastCardTitle(b, t),
        body: b.message,
        ttlMs: null,
        actions: [{
          id: actionable ? 'ack' : 'dismiss',
          label: actionable ? t('notif_broadcast_acknowledge') : t('notif_broadcast_dismiss'),
          tone: actionable ? 'accept' : 'neutral',
          run: () => {
            markBroadcastSeen(committeeCode, broadcast.id);
            markBroadcastReadInChat(broadcast.id);
            // With no `action_at` the organiser left the timing to the dais, so the
            // acknowledgement IS the trigger. With one, the schedule effect owns it and
            // acknowledging only clears the card — the pause still lands when promised.
            if (actionable && !broadcast.actionAt) broadcastEffectRef.current(broadcast);
          },
        }],
      });
    }

    // Withdrawn or expired upstream — pull the card so the stack cannot offer an action for
    // a broadcast that no longer exists.
    for (const key of Array.from(raisedBroadcastKeysRef.current)) {
      if (liveKeys.has(key)) continue;
      raisedBroadcastKeysRef.current.delete(key);
      dismissNotification(key);
    }
  }, [broadcasts, committeeCode, t]);

  // Arm the scheduled actions. Runs on every chair device — `runBroadcastEffect` is what
  // decides whether this one is the device that actually writes — so a gavel handover
  // between arming and firing still leaves exactly one executor.
  useEffect(() => {
    const timers: NodeJS.Timeout[] = [];
    // `action_at` is a database timestamp: measure the delay on the database clock (T-1), or
    // a laptop 40 s fast pauses the room 40 s early.
    const now = serverNow();
    for (const b of broadcasts) {
      if (b.kind !== 'actionable' || !b.action) continue;
      if (!b.actionAt) continue;                  // fires on acknowledgement instead
      if (b.expiresAt && new Date(b.expiresAt).getTime() <= now) continue;
      const delay = new Date(b.actionAt).getTime() - now;
      if (delay <= 0) {
        if (-delay > BROADCAST_LATE_FIRE_GRACE_MS) continue;   // stale — never re-suspend
        broadcastEffectRef.current(b);
        continue;
      }
      if (delay > MAX_TIMEOUT_MS) continue;
      timers.push(setTimeout(() => broadcastEffectRef.current(b), delay));
    }
    return () => timers.forEach(clearTimeout);
  }, [broadcasts]);

  // Presentation extras for the stack — the attached image, and the live countdown target.
  // The countdown is passed as a TARGET INSTANT plus a template, never as pre-rendered text:
  // re-notifying once a second to advance a clock would restart the notification's own TTL
  // and re-emit to every subscriber. NotificationStack renders it off the interval it
  // already owns, and falls back to `note` once the moment passes.
  const broadcastExtras = useMemo(() => {
    const map: Record<string, NotificationExtra> = {};
    for (const b of broadcasts) {
      const extra: NotificationExtra = {};
      if (b.imageUrl) extra.imageUrl = b.imageUrl;
      if (b.kind === 'actionable' && b.action) {
        const pausing = b.action === 'pause';
        extra.note = pausing ? t('notif_broadcast_pause_now') : t('notif_broadcast_end_now');
        if (b.actionAt) {
          extra.countdownTo = b.actionAt;
          extra.countdownTemplate = pausing ? t('notif_broadcast_pause_in') : t('notif_broadcast_end_in');
        }
      }
      map[notifyKey.broadcast(b.id)] = extra;
    }
    return map;
  }, [broadcasts, t]);

  // A resume latch held by ANOTHER chair is normally a sub-second blink: they claim it and
  // immediately clear it by starting the roll call. If it is still there ~12s later that
  // chair died between the two writes, so offer a take-over rather than leaving every other
  // chair staring at a permanently disabled Resume button.
  // "Another chair" includes a same-name chair on ANOTHER device: the latch stores only a
  // name, so ownership is this device's own claim marker (src/lib/gavelDevice.ts).
  const foreignResumeLatch = !!committee?.suspendedAt && !committee?.endedAt && !!committee?.resumingChair
    && !(committee.resumingChair === (myChairName || committee?.chairNames?.[0] || 'Chair')
      && resumeClaimIsMine(committee.code, committee.suspendedAt));
  useEffect(() => {
    if (!foreignResumeLatch) { setResumeStale(false); return; }
    const id = setTimeout(() => setResumeStale(true), 12_000);
    return () => clearTimeout(id);
  }, [foreignResumeLatch]);

  // Every early return below renders no controls, so no remove-speaker handler may survive
  // from an earlier render (a kicked device kept the pre-kick one). Re-published below the
  // returns, once this render reaches `handleRemoveCurrentSpeaker`.
  removeCurrentSpeakerRef.current = null;

  if (loading || authLoading || accessState === 'checking') return <GavelLoader />;

  if (accessState === 'signin') {
    return (
      <div className="min-h-screen bg-[#EDE7D8] flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <h1 className="text-2xl font-black mb-2" style={{ color: '#1B3828' }}>{t('session_signin_title')}</h1>
          <p className="mb-6" style={{ color: '#6A5A4A' }}>{t('session_signin_chair_body')}</p>
          <button
            onClick={() => openAuth()}
            className="font-black text-white px-6 py-3 rounded-xl transition-colors focus:outline-none gv-lift"
            style={{ backgroundColor: '#1B3828' }}
          >
            {t('session_signin_btn')}
          </button>
        </div>
      </div>
    );
  }

  if (accessState === 'denied') {
    return (
      <div className="min-h-screen bg-[#EDE7D8] flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <h1 className="text-2xl font-black mb-2" style={{ color: '#1B3828' }}>{t('session_denied_title')}</h1>
          <p className="mb-6" style={{ color: '#6A5A4A' }}>{t('session_denied_chair_body')}</p>
          <Link href="/sessions" className="inline-block font-black text-white px-6 py-3 rounded-xl transition-colors focus:outline-none" style={{ backgroundColor: '#1B3828' }}>{t('session_back_home')}</Link>
        </div>
      </div>
    );
  }

  // The access check could not be answered (connection dropped, token expired mid-sleep).
  // Only reachable on a first load: a settled room stays on screen (src/lib/useSessionAccess.ts).
  if (accessState === 'error') {
    return (
      <div className="min-h-screen bg-[#EDE7D8] flex items-center justify-center px-6">
        <div className="text-center max-w-sm" role="alert">
          <h1 className="text-2xl font-black mb-2" style={{ color: '#1B3828' }}>{t('session_access_error_title')}</h1>
          <p className="mb-6" style={{ color: '#6A5A4A' }}>{t('session_access_error_body')}</p>
          <button
            onClick={chairAccess.retry}
            className="font-black text-white px-6 py-3 rounded-xl transition-colors focus:outline-none gv-lift"
            style={{ backgroundColor: '#1B3828' }}
          >
            {t('delegate_seat_retry')}
          </button>
        </div>
      </div>
    );
  }

  if (!committee && loadFailed) {
    return (
      <div className="min-h-screen bg-[#EDE7D8] flex items-center justify-center px-6">
        <div className="text-center max-w-sm" role="alert">
          <p className="text-[#1C1410] text-xl font-bold mb-6">{t('session_load_failed')}</p>
          <button
            onClick={() => { setLoadFailed(false); setLoading(true); setLoadAttempt((n) => n + 1); }}
            className="font-black text-white px-6 py-3 rounded-xl transition-colors focus:outline-none gv-lift"
            style={{ backgroundColor: '#1B3828' }}
          >
            {t('delegate_seat_retry')}
          </button>
        </div>
      </div>
    );
  }

  if (!committee) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#EDE7D8' }}>
        <div className="text-center">
          <p className="text-[#1C1410] text-xl font-bold mb-4">{t('session_not_found')}</p>
          <Link href="/create" className="bg-[#1B3828] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[#2A5A3C] transition-colors">{t('session_create_committee')}</Link>
        </div>
      </div>
    );
  }

  // This account took the committee on another device. Nothing interactive renders, so no
  // panel, autosave or control can write from here. "Use this device instead" moves the
  // account back and, when this chair's name holds the gavel, the gavel with it.
  if (deviceLock.kicked) {
    const takeBackDevice = async () => {
      const ok = await deviceLock.takeBack();
      if (ok && !committee.endedAt && myChairName) {
        const role = deriveGavelRole(committee, myChairName, gavelDeviceId, null);
        if (role.nameHolds && committee.dbHeadChairDevice !== gavelDeviceId) claimGavelForThisDevice(committee, role.head ?? myChairName);
      }
      return ok;
    };
    return (
      <div className="min-h-screen" style={{ backgroundColor: '#EDE7D8' }}>
        <ChairDeviceKickModal
          onUseThisDevice={takeBackDevice}
          onLeave={() => router.push(committee.sessionOrigin === 'conference' ? '/account/conferences' : '/join')}
        />
      </div>
    );
  }

  // A REAL Commenter (another chair's NAME holds the gavel): the Moderator's controls are drawn
  // disabled and a press explains why (commenterLock). A device that is view-only only because
  // the same name holds the gavel elsewhere keeps the old hidden controls and its own banner.
  moderatorNameRef.current = moderatorNameOf(committee);
  const isCommenter = isViewOnly && !sessionEnded && !!myChairName && !deriveGavelRole(committee, myChairName, gavelDeviceId, null).nameHolds;
  const commenterLock: ControlLock | null = isCommenter ? { reason: t('commenter_only_hint'), onAttempt: notifyCommenter } : null;

  const present = committee.delegates.filter((d) => d.status !== 'absent' && !d.isObserver).length;
  const progress = committee.currentSpeaker ? (speakerTimeRemaining / committee.speakerTimeLimit) * 100 : 0;
  const isPreSession = committee.phase === 'pre-session';

  // ── Quorum enforcement ──────────────────────────────────────────────────────
  // OBSERVERS COUNT HERE (16 Sep 2026). Quorum is the question "is the room full enough to
  // do business", and an observer is in the room: they take the floor, they are on the
  // speakers list, and a chair counting heads counts them. So the sidebar's quorum rings,
  // the quorum pill and the `belowQuorum` gate all read the WHOLE roster, and they read the
  // same numbers as each other by construction (one pair of counts, three readers).
  // Observers stop counting at exactly one place: the final substantive vote on
  // /voting/[code], whose denominators (`liveVotable`, `livePresentAndPv`, the veto roster)
  // still exclude them, because that is where a vote is actually cast. Motion voting counts
  // them too (MotionsModal).
  const settings = getSettings(committee.code);
  const presentCount = committee.delegates.filter((d) => d.status !== 'absent').length;
  const totalCount = committee.delegates.length;
  const quorumMap: Record<string, number> = { 'none': 0, '1-4': 1 / 4, '1-3': 1 / 3, '1-2': 1 / 2 };
  const quorumFraction = quorumMap[settings.quorumThreshold ?? 'none'] ?? 0;
  const belowQuorum = quorumFraction > 0 && totalCount > 0 && (presentCount / totalCount) < quorumFraction;
  /** Delegations the quorum rule needs, for the sidebar masthead. Null = no rule. */
  const quorumNeeded = quorumFraction > 0 && totalCount > 0 ? Math.ceil(quorumFraction * totalCount) : null;
  // Where the full-height roster sidebar shows: the same states it showed in before it moved
  // out of the floor row. Hidden in pre-session (roll call is the centred card) and on the
  // End View / Suspend View tabs. (Chat used to cover the floor; it is a dialog now.)
  const sidebarVisible = showRollCall
    && committee.phase !== 'pre-session'
    && !(sessionEnded && endedTab === 'ended')
    && !(!sessionEnded && sessionSuspended && suspendTab === 'suspend');

  // The committee's identity, stated ONCE at the top of the roster column: emblem, name,
  // topic and the quorum rings (CommitteeIdentityBadge). Used by the full-height sidebar
  // and by the pre-session roll-call card, so RollCallPanel gets `hideIdentity` in both.
  // Match and derive against the RAW stored name: the preset aliases are English, so a
  // localised display name would never match them. A standalone session has no
  // `abbreviation`, so the acronym is derived, or the acronym-plus-full-name UI RULE could
  // never fire outside conferences.
  // Inline topic edit (Moderator, not ended). Optimistic first, then the checked write; a
  // refused write puts the previous topic back (unless something newer replaced it) and the
  // badge says so. `settings.agendaTopicIndex` is never touched (see updateCommitteeTopicInDB).
  const handleTopicSave = async (raw: string): Promise<boolean> => {
    const next = raw.replace(/\s+/g, ' ').trim().slice(0, COMMITTEE_TOPIC_MAX);
    const prev = committee.topic;
    if (!next || next === (prev ?? '').trim()) return true;
    updateLocal(setCommittee, (c) => ({ ...c, topic: next }));
    const ok = await updateCommitteeTopicInDB(committee.id, next, committee.code, committee.dbChairJoinSuffix ?? undefined);
    if (!ok) updateLocal(setCommittee, (c) => (c.topic === next ? { ...c, topic: prev } : c));
    return ok;
  };
  const renderIdentityBadge = (inSidebar: boolean) => {
    const rawName = committee.name;
    const fullName = getCommitteeDisplayName(rawName, language);
    const acronym = deriveCommitteeAcronym(rawName, committeeEmblem.abbreviation);
    const primary = committeeDisplayName(fullName, acronym);
    const secondary = primary !== fullName ? fullName : null;
    const logoSrc = committeeEmblem.logoUrl ?? matchPresetEmblem(rawName, committeeEmblem.abbreviation);
    return (
      <CommitteeIdentityBadge
        logoSrc={logoSrc}
        primary={primary}
        secondary={secondary}
        topic={committee.topic}
        topicLabel={t('rollcall_topic')}
        onTopicSave={!isViewOnly && !sessionEnded ? handleTopicSave : undefined}
        topicMaxLength={COMMITTEE_TOPIC_MAX}
        onSwitchAgenda={agenda.canSwitch ? agenda.openPicker : undefined}
        switchAgendaLabel={t('identity_topic_switch')}
        labels={{ edit: t('identity_topic_edit'), add: t('identity_topic_add'), field: t('identity_topic_field'), failed: t('identity_topic_failed') }}
        onCollapse={inSidebar ? () => toggleSidebarCollapsed(true) : undefined}
        collapseLabel={t('sidebar_collapse')}
        present={presentCount}
        total={totalCount}
        quorumNeeded={quorumNeeded}
        // The inline seat field beside the quorum tabs (replaces the + button and its
        // picker). A write, so never for a Commenter or an ended session.
        seatField={!sessionEnded && (!isViewOnly || commenterLock)
          ? (inSidebar
            // The floating sidebar (R5): a gold "Add a seat" button opening the same search
            // as a pop-out beside the sidebar. Same add (handleDelegateAdd).
            ? <SeatAddPopout delegates={committee.delegates} onAdd={handleDelegateAdd} locked={commenterLock} chairNames={committee.chairNames ?? []} sessionCode={committee.code} />
            : <SeatAddField delegates={committee.delegates} onAdd={handleDelegateAdd} large locked={commenterLock} chairNames={committee.chairNames ?? []} sessionCode={committee.code} />)
          : undefined}
        floating={inSidebar}
      />
    );
  };
  const identityBadge = renderIdentityBadge(false);
  // `gslRequireNextSpeaker` no longer does anything on the floor (owner, 17 Sep 2026): the GSL
  // may always run dry, Start is never blocked on the last name and Finish is always offered.
  // The field stays on CommitteeSettings and in old rows' settings JSONB so they still load.

  // ── Optimistic action handlers ──────────────────────────────────────────────

  // Auto start (Oct 2026, Settings → Access → Speaker clock): read at PRESS time, from the
  // store, which follows the row (`dbAutoStart` above). Never below quorum, suspended or
  // ended: the clock then stays paused exactly as before.
  const autoStartOn = () => getSettings(committee.code).autoStartSpeakerTimer === true
    && !belowQuorum && !sessionEnded && !sessionSuspended && !committee.endedAt && !committee.suspendedAt;

  // `yieldBonus` (Yield to the next speaker, Oct 2026): the yielding speaker's remaining
  // seconds are added to the next speaker's slot (time_granted = limit + bonus, T-3), and the
  // clock runs on if it was running. `run` forces the clock to start (auto start / yield).
  const handleNextSpeaker = async (opts?: { yieldBonus?: number; run?: boolean }) => {
    setTimerRunning(false);
    // G-3: pause in ONE write, at the live value, so the anchor read below sees where the
    // clock really stopped.
    const liveAtNext = speakerRemainingNow(speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt);
    pauseSpeakerTimerInDB(committeeIdRef.current, liveAtNext, committeeCodeRef.current, chairSuffixRef.current);
    setExtraTimeAdded(false);

    if (committee.currentSpeaker) {
      // T-3: the one speech logger (src/lib/floorSpeech.ts), from the persisted anchor
      // (time_granted - live), which survives a reload and a gavel handover; the extended
      // limit is only the fallback for legacy rows. The clock passed is the anchor BEFORE the
      // pause above (it names this turn); the read is queued between the pause and the Next.
      void logFloorSpeech(committee, {
        base: speakerAnchorRef.current.base,
        startedAt: speakerAnchorRef.current.startedAt,
        extraSecs: extraTimeAddedSecsRef.current,
      });
    }
    const bonus = Math.max(0, Math.round(opts?.yieldBonus ?? 0));

    const removeDelegateId = committee.speakersList[0]?.delegateId ?? null;
    const [next, ...rest] = committee.speakersList;
    // A delegation HELD from an interruption resumes its own turn (src/lib/gslFloorReturn.ts):
    // the seconds it had left, its grant and its ORIGINAL seat nonce, so the whole speech is
    // one turn key and logFloorSpeech's `time_granted - live` counts both parts. A yielded
    // bonus adds to what they had left.
    const hold = next ? heldFloorFor(committee, next.delegateId) : null;
    const timeToUse = (hold ? hold.remaining : speakerTimeLimit) + bonus;
    const grantToUse = hold ? hold.granted + bonus : timeToUse;
    // The legacy local fallback (`slot + extraSecs - live`) counts a yielded bonus (and a
    // resumed turn's grant above the limit) like +time.
    extraTimeAddedSecsRef.current = Math.max(0, grantToUse - speakerTimeLimit);
    setExtraTimeAdded(grantToUse > speakerTimeLimit);

    // S7: the seat nonce, identical in local state and in the row, names this floor turn.
    const stamp = serverNowIso();
    const seatedAt = hold ? hold.seatedAt : stamp;
    // Auto start: seat AND start in the SAME current_speaker update, with one stamp (the seat
    // nonce doubles as the clock anchor, like handleStartOnDeck), so nothing can land between.
    const run = !!next && timeToUse > 0 && (opts?.run === true || autoStartOn());
    const startedAt = run ? stamp : null;

    // nextSpeakerInDB writes { time_remaining: timeToUse, started_at } — seat the local anchor
    // to exactly that so this device and every reader agree immediately. A fresh seat bumps
    // the gavel knock's anchor epoch, so an auto-started clock never knocks on the jump.
    seatSpeakerClock(timeToUse, startedAt);
    if (run) setTimerRunning(true);

    localUpdateTime.current = Date.now();

    updateLocal(setCommittee, (c) => ({
      ...c,
      currentSpeaker: next ?? null,
      speakerSeatedAt: next ? seatedAt : null,
      speakersList: rest,
      speakerTimeRemaining: timeToUse,
    }));

    const seated = nextSpeakerInDB(
      committee.id,
      timeToUse,
      next?.delegateId ?? null,
      next?.country ?? null,
      removeDelegateId,
      committee.code,
      committee.dbChairJoinSuffix ?? undefined,
      seatedAt,
      startedAt,
      hold ? grantToUse : undefined,
    );
    if (hold) releaseHeldFloor(committee, hold.delegateId);
    await seated;
    localUpdateTime.current = Date.now();
  };

  // Remove the speaker holding the floor, leaving NOBODY on it (the X on the top strip, a
  // click on their sidebar row, or them going
  // absent). GSL and moderated caucus / Tour de Table alike. Moderator only, never ended or
  // suspended. Order on the current_speaker chain, like Next: pause at the live value in ONE
  // write (G-3), log the speech from the persisted anchor (floorSpeech.ts skips a 0 s turn and
  // Room Order placeholders), then the CONDITIONAL clear (not the blind clear MUST NEVER
  // HAPPEN #5 forbids). In a caucus the TOTAL is re-anchored paused at its live value with
  // nobody on its floor, so it neither drains nor expires while the floor is empty.
  // `onlyDelegateId`: act only if that delegate still holds the floor (the absent path).
  const handleRemoveCurrentSpeaker = (onlyDelegateId?: string) => {
    const c = committee;
    if (!c || c.endedAt || c.suspendedAt || sessionEnded || sessionSuspended) return;
    if (isViewOnly || !gavelRoleOf(c).isModerator) return;
    const inModCaucus = c.phase === 'moderated-caucus' && !!c.caucus;
    const floor = c.currentSpeaker;
    const caucusCountry = inModCaucus ? (c.caucus!.currentSpeaker ?? null) : null;
    if (!floor && !caucusCountry) return;
    if (onlyDelegateId && floor?.delegateId !== onlyDelegateId) {
      const d = c.delegates.find((x) => x.id === onlyDelegateId);
      if (!(inModCaucus && d && d.country === caucusCountry)) return;
    }
    const code = c.code;
    const suffix = c.dbChairJoinSuffix ?? undefined;
    const { base, startedAt } = speakerAnchorRef.current;
    const live = speakerRemainingNow(base, startedAt);
    const clock = { base, startedAt, extraSecs: extraTimeAddedSecsRef.current };
    const spoke = floorSpeechSeconds(c, clock) > 0;
    const totalLeft = inModCaucus ? moderatedCaucusRemainingNow(c.caucus!, base, startedAt) : 0;
    setTimerRunning(false);
    setExtraTimeAdded(false);
    if (floor) {
      pauseSpeakerTimerInDB(c.id, live, code, suffix);
      void logFloorSpeech(c, clock);
      clearCurrentSpeakerIfUnchanged(c.id, floor.delegateId, floor.country, code, suffix);
    }
    extraTimeAddedSecsRef.current = 0;
    if (inModCaucus && c.caucus) {
      const prevSpoken = c.caucus.spokenCountries ?? [];
      const spokenCountries = spoke && caucusCountry && !prevSpoken.includes(caucusCountry)
        ? [...prevSpoken, caucusCountry] : prevSpoken;
      const anchored: CaucusState = { ...anchorCaucusClock(c.caucus, totalLeft, false), currentSpeaker: null, spokenCountries };
      seatSpeakerClock(capSpeakerSlot(c.caucus.speakingTime, totalLeft), null);
      // A Room Order placeholder taken off the floor before it spoke goes back to the queue,
      // as every device derives it from the caucus (src/lib/roomOrderQueue.ts).
      updateLocal(setCommittee, (x) => withRoomOrderQueue({
        ...x,
        caucus: x.caucus && x.phase === 'moderated-caucus' ? anchored : x.caucus,
        currentSpeaker: null,
        speakerSeatedAt: null,
      }), true);
      updateCaucusInDB(c.id, anchored, code, suffix);
    } else {
      seatSpeakerClock(speakerTimeLimit, null);
      updateLocal(setCommittee, (x) => ({ ...x, currentSpeaker: null, speakerSeatedAt: null, speakerTimeRemaining: speakerTimeLimit }), true);
    }
  };
  removeCurrentSpeakerRef.current = handleRemoveCurrentSpeaker;

  // G-1: "Finish" for the last GSL speaker. Next is disabled on an empty list, so the last
  // speech of a GSL that runs dry was never logged. This logs it from the anchor (shared,
  // idempotent helper in src/lib/floorSpeech.ts) and leaves the floor empty, exactly like
  // Next with nobody behind them. The log read joins the current_speaker chain before the
  // Next write, so it sees this speaker's clock, not the cleared row.
  const handleYieldFloor = async () => {
    if (!committee?.currentSpeaker) return;
    setTimerRunning(false);
    setExtraTimeAdded(false);
    void logFloorSpeech(committee, {
      base: speakerAnchorRef.current.base,
      startedAt: speakerAnchorRef.current.startedAt,
      extraSecs: extraTimeAddedSecsRef.current,
    });
    extraTimeAddedSecsRef.current = 0;
    const timeToUse = speakerTimeLimit;
    seatSpeakerClock(timeToUse, null);
    localUpdateTime.current = Date.now();
    updateLocal(setCommittee, (c) => ({ ...c, currentSpeaker: null, speakerSeatedAt: null, speakerTimeRemaining: timeToUse }));
    await nextSpeakerInDB(committee.id, timeToUse, null, null, null, committee.code, committee.dbChairJoinSuffix ?? undefined);
    localUpdateTime.current = Date.now();
  };

  // ── Yield (Oct 2026, Asia WorldMUN item 18) ──────────────────────────────────
  // The GSL speaker on the floor gives their REMAINING time away (never more). Moderator,
  // GSL, a seated speaker with time left, not ended or suspended. Both ways log the
  // yielder's speech once (logFloorSpeech, their own seconds, turnKey) and ONE `yield`
  // ledger row (logYield: scores nothing, History reads "France yielded 0:42 to Brazil").
  const yieldLive = () => speakerRemainingNow(speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt);
  const canYieldNow = (): boolean => !!committee && !isViewOnly && gavelRoleOf(committee).isModerator
    && committee.phase === 'speakers-list' && !!committee.currentSpeaker
    && !sessionEnded && !sessionSuspended && !committee.endedAt && !committee.suspendedAt
    && yieldLive() > 0;
  // To the next GSL delegation: their slot is the speaker time limit PLUS the remaining
  // seconds, seated in ONE current_speaker write (handleNextSpeaker: pause at the live value,
  // log, then nextSpeaker with time_granted = the extended slot, T-3), running on if the clock
  // was running (or by auto start), never below quorum.
  const handleYieldToNext = () => {
    if (!canYieldNow() || !committee.currentSpeaker) return;
    const next = committee.speakersList[0];
    if (!next) return;
    const live = Math.round(yieldLive());
    const clock = { base: speakerAnchorRef.current.base, startedAt: speakerAnchorRef.current.startedAt, extraSecs: extraTimeAddedSecsRef.current };
    void logYield(committee, { to: next.country, seconds: live, mode: 'next', clock });
    setPopover('yield', false);
    void handleNextSpeaker({ yieldBonus: live, run: timerRunning && !belowQuorum });
  };
  // To another delegation: the yielder's turn ends exactly like Finish (pause at the live
  // value, log, clear the floor; the next GSL delegation goes on deck), and the Yield panel
  // times the recipient locally for exactly the remaining seconds (like Right of Reply).
  // Answers those seconds, or null when nothing was yielded.
  const handleYieldToOther = (country: string): number | null => {
    if (!canYieldNow() || !committee.currentSpeaker) return null;
    if (!country || country === committee.currentSpeaker.country) return null;
    const live = Math.round(yieldLive());
    if (live <= 0) return null;
    const clock = { base: speakerAnchorRef.current.base, startedAt: speakerAnchorRef.current.startedAt, extraSecs: extraTimeAddedSecsRef.current };
    setTimerRunning(false);
    // G-3: pause in ONE write at the live value, so the speech read sees where it stopped.
    pauseSpeakerTimerInDB(committeeIdRef.current, live, committeeCodeRef.current, chairSuffixRef.current);
    void logYield(committee, { to: country, seconds: live, mode: 'other', clock });
    void handleYieldFloor();
    return live;
  };

  // Extra time RE-ANCHORS, and is now PERSISTED.
  //
  // This used to add the seconds to the local atom and nothing else, so no other device
  // ever learned about them: a co-chair's clock, the organiser wall and a chair who simply
  // reloaded all kept counting to the un-extended zero. That was survivable only while the
  // chair's own clock was a private local counter. Now that every surface — including this
  // one — derives from current_speaker.{time_remaining, started_at}, an unpersisted grant
  // would be erased by this device's very next tick, so persisting it is what makes the
  // button work at all. No schema change: the existing two columns carry it.
  const addTimeHasTarget = committee?.phase === 'moderated-caucus'
    ? !!committee.caucus?.currentSpeaker
    : !!committee?.currentSpeaker || (committee?.phase === 'speakers-list' && (committee.speakersList?.length ?? 0) > 0);
  const handleAddExtraTime = (secs: number) => {
    if (secs <= 0) return;
    // GSL with a delegation on deck and nobody seated: hold the grant locally for their
    // slot. No write, no log, no clock (see `onDeckGrant`).
    const deck = committee?.phase === 'speakers-list' && !committee.currentSpeaker ? committee.speakersList[0] ?? null : null;
    if (deck) {
      // The panel stays open after a grant (owner, 17 Sep 2026): only a motion change closes it.
      setExtraTimeSecs('');
      setOnDeckGrant((g) => ({ id: deck.delegateId, secs: (g?.id === deck.delegateId ? g.secs : 0) + secs }));
      return;
    }
    // The panel now stays open when the floor empties (a removed or finished speaker), so a
    // grant with nobody seated and nobody on deck must write nothing.
    if (!addTimeHasTarget) return;
    const running = timerRunning;
    const { base: anchorBase, startedAt: anchorStarted } = speakerAnchorRef.current;
    const live = speakerRemainingNow(anchorBase, anchorStarted);
    setExtraTimeSecs('');
    // In a moderated caucus (and Tour de Table) the total is speaking time, so a speaker can
    // never be given more than the caucus has left: the grant is capped to the room between
    // the live speaker clock and the live total, and the total is never extended. Read both
    // BEFORE the speaker anchor is reseated below.
    const modCaucus = committee?.phase === 'moderated-caucus' && committee.caucus ? committee.caucus : null;
    const totalLeft = modCaucus ? moderatedCaucusRemainingNow(modCaucus, anchorBase, anchorStarted) : 0;
    let grant = secs;
    if (modCaucus) {
      const room = Math.max(0, totalLeft - live);
      if (grant > room) {
        grant = room;
        setExtraTimeCapMsg(totalLeft);
      }
    }
    if (grant <= 0) return;
    if (modCaucus && committee) {
      // Re-anchor the TOTAL first, at the live value read above. If this speaker's clock had
      // already run out, the total may still carry an armed anchor from before the zero
      // (a reload or a gavel handover skipped the stop-at-zero write); reseating only the
      // speaker would then read the total uncapped and drained, and could end the caucus.
      const anchored = anchorCaucusClock(modCaucus, totalLeft, running);
      updateLocal(setCommittee, (c) => (c.caucus && c.phase === 'moderated-caucus' ? { ...c, caucus: anchored } : c), false);
      updateCaucusInDB(committee.id, anchored, committee.code, committee.dbChairJoinSuffix ?? undefined);
    }
    const base = live + grant;
    const startedAt = running ? serverNowIso() : null;   // database clock (T-1)
    seatSpeakerClock(base, startedAt);
    extraTimeAddedSecsRef.current += grant;
    setExtraTimeAdded(true);
    // Optimistic-first, fire-and-forget (RULE 5). One write per press, never per second.
    // The grant is persisted with the anchor (current_speaker.time_granted), so the speech
    // is logged with its extra time even after a reload (T-3).
    grantSpeakerTimeInDB(committeeIdRef.current, grant, base, startedAt, committeeCodeRef.current, chairSuffixRef.current);
  };

  const handleToggleTimer = () => {
    if (belowQuorum) return;
    const starting = !timerRunning;
    // The live remainder at the instant of the press — derived, so it is right even if the
    // last repaint was a while ago.
    let live = speakerRemainingNow(speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt);
    // Starting a clock that is already at zero would arm both anchors only for the tick to
    // stop them again a moment later. Add time or press Next instead.
    if (starting && live <= 0) return;
    // In a moderated caucus a speaker can never be given more than the caucus has left:
    // the last speaker's clock is capped to the remaining total when they start.
    // Read BEFORE the speaker anchor is reseated below, and derived rather than taken from
    // caucusSecondsRef, which is 0 for the first flush after a mount.
    const totalLeft = committee.phase === 'moderated-caucus' && committee.caucus
      ? moderatedCaucusRemainingNow(committee.caucus, speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt)
      : 0;
    if (starting && committee.phase === 'moderated-caucus' && totalLeft > 0 && live > totalLeft) live = totalLeft;
    setTimerRunning(starting);
    if (starting) {
      // ONE anchor, written to the DB and seated locally as the SAME string, and the base
      // is written alongside it. Stamping only `started_at` (as this used to) left the base
      // at whatever a previous sync happened to store, so the chair and its readers started
      // from two different numbers.
      const startedAt = serverNowIso();   // database clock (T-1)
      seatSpeakerClock(live, startedAt);
      startSpeakerTimerInDB(committeeIdRef.current, committeeCodeRef.current, chairSuffixRef.current, startedAt, live);
    } else {
      // Pause = ONE write of { started_at: null, time_remaining: live } (G-3). As two writes
      // phones briefly saw the old base, and a failed second write refunded the speaker.
      seatSpeakerClock(live, null);
      pauseSpeakerTimerInDB(committeeIdRef.current, live, committeeCodeRef.current, chairSuffixRef.current);
    }
    // H2 — in a moderated caucus the TOTAL clock advances in lockstep with the speaker
    // clock, so play/pause is also the total clock's anchor point. One write per press,
    // never per second: `remainingTime` is stamped with the live derived value and
    // `totalStartedAt` with now (or null on pause), so delegates and advisors can render a
    // real countdown and a refresh cannot rewind it.
    if (committee.phase === 'moderated-caucus' && committee.caucus) {
      const anchored = anchorCaucusClock(committee.caucus, totalLeft, starting);
      // structural=false: this is the clock the local tick already owns and the timerRunning
      // pin already protects from the realtime echo. Arming the debounce (RULE 4 / MUST
      // NEVER HAPPEN #4) would make this device drop speakers_list events for 3s.
      updateLocal(setCommittee, (c) => (c.caucus ? { ...c, caucus: anchored } : c), false);
      updateCaucusInDB(committee.id, anchored, committee.code, committee.dbChairJoinSuffix ?? undefined);
    }
  };

  const handleRestartTime = () => {
    setTimerRunning(false);
    // ONE current_speaker write per restart: the syncs below carry started_at null with the
    // fresh base and grant (`stop`), instead of a stop followed by a separate sync.
    setExtraTimeAdded(false);
    const extraBeforeRestart = extraTimeAddedSecsRef.current;
    extraTimeAddedSecsRef.current = 0;
    if (committee?.phase === 'moderated-caucus' && committee.caucus) {
      // The current speaker's slot is what they were given when called (capped to the
      // caucus's remaining time for a last speaker), persisted as caucus.speakerTimeRemaining.
      // Refunding against the motion's full speaking time over-credited a capped speaker.
      const slot = committee.caucus.speakerTimeRemaining > 0 ? committee.caucus.speakerTimeRemaining : committee.caucus.speakingTime;
      const extra = extraBeforeRestart;
      const { base: anchorBase, startedAt: anchorStarted } = speakerAnchorRef.current;
      const live = speakerRemainingNow(anchorBase, anchorStarted);
      const spentSeconds = Math.max(0, (slot + extra) - live);
      // Derived total, not caucus.remainingTime (the value AT the anchor, which would refund
      // seconds already burnt) and not caucusSecondsRef (0 for the first flush after mount).
      const newRemainingTime = moderatedCaucusRemainingNow(committee.caucus, anchorBase, anchorStarted) + spentSeconds;
      const speakTime = capSpeakerSlot(committee.caucus.speakingTime, newRemainingTime);
      seatSpeakerClock(speakTime, null);
      syncSpeakerTimeInDB(committee.id, speakTime, committee.code, committee.dbChairJoinSuffix ?? undefined, speakTime, true);   // fresh slot = fresh grant (T-3), clock stopped, one write
      // Ensure current speaker is in spokenCountries so a realtime echo cannot re-add them to the queue
      const currentCountry = committee.currentSpeaker?.country ?? null;
      const prevSpoken = committee.caucus.spokenCountries ?? [];
      const newSpoken = currentCountry && !prevSpoken.includes(currentCountry)
        ? [...prevSpoken, currentCountry]
        : prevSpoken;
      // Restart stops the clock (setTimerRunning(false) above), so the total-clock anchor is
      // released and newRemainingTime becomes the literal truth for every reader.
      const updated = { ...committee.caucus, speakerTimeRemaining: speakTime, remainingTime: newRemainingTime, spokenCountries: newSpoken, totalStartedAt: null };
      updateLocal(setCommittee, (c) => ({ ...c, caucus: updated }), true);
      updateCaucusInDB(committee.id, updated, committee.code, committee.dbChairJoinSuffix ?? undefined);
    } else {
      seatSpeakerClock(speakerTimeLimit, null);
      syncSpeakerTimeInDB(committee.id, speakerTimeLimit, committee.code, committee.dbChairJoinSuffix ?? undefined, speakerTimeLimit, true);   // fresh grant (T-3), clock stopped, one write
    }
  };

  const handleNextCaucusSpeaker = async () => {
    if (!committee.caucus) return;
    setTimerRunning(false);
    // G-3 / T-3: pause at the live value in one write, so the anchor read that logs this
    // speech (queued next on the same chain) sees where the clock stopped.
    pauseSpeakerTimerInDB(
      committeeIdRef.current,
      speakerRemainingNow(speakerAnchorRef.current.base, speakerAnchorRef.current.startedAt),
      committeeCodeRef.current, chairSuffixRef.current,
    );
    setExtraTimeAdded(false);

    // Compute everything from current snapshot BEFORE any state updates
    const queue = committee.caucusQueue ?? [];
    const [next, ...rest] = queue;
    const prevCountry = committee.currentSpeaker?.country ?? null;
    // Count against the EXTENDED slot the current speaker was actually given (caucus.
    // speakerTimeRemaining, capped for a last speaker) plus any +time, so extra time never
    // underflows the log and a capped speaker is not credited the motion's full time.
    const { base: anchorBase, startedAt: anchorStarted } = speakerAnchorRef.current;
    // The LIVE total, derived from the anchor — `caucus.remainingTime` is only the value at
    // the anchor instant, so re-anchoring off it here would silently refund the whole
    // speech to the caucus.
    // Derived, not read off `caucusSecondsRef`. That ref mirrors `caucusSeconds`, which is
    // useState(0) raised by an effect — so for the window between mount and the first clock
    // flush it reads 0, and the `newRemaining <= 0` branch below would END THE CAUCUS
    // instead of advancing the speaker. Same root cause as the expiry effect above.
    // Capped at the speaker clock's zero: once the speaker ran out the total stopped too.
    const newRemaining = moderatedCaucusRemainingNow(committee.caucus, anchorBase, anchorStarted);
    // The next speaker gets the motion's speaking time, or what is left if that is less.
    const speakTime = capSpeakerSlot(committee.caucus.speakingTime, newRemaining);
    // A Room Order turn is named by the caucus itself (its placeholder can never be the
    // current_speaker row), so the turn on the floor counts as called even when local state
    // lost the floor entry: the derived queue (src/lib/roomOrderQueue.ts) must not offer it again.
    const prevFloor = prevCountry ?? (isRoomOrderCaucus(committee.caucus) ? (committee.caucus.currentSpeaker ?? null) : null);
    const newSpoken = prevFloor && !(committee.caucus.spokenCountries ?? []).includes(prevFloor)
      ? [...(committee.caucus.spokenCountries ?? []), prevFloor]
      : (committee.caucus.spokenCountries ?? []);

    // Room-Order Tour de Table speakers are anonymous "Speaker N" placeholders, not real
    // delegations — logging their time would credit a nonexistent country, so no per-turn
    // log for Room Order; the tour credits its roster once when it ends (below).
    // T-3: the one speech logger (src/lib/floorSpeech.ts) skips Room Order itself, reads the
    // persisted anchor, and falls back to the extended slot (caucus.speakerTimeRemaining, capped
    // for a last speaker, plus any +time) only for legacy rows.
    if (prevCountry) {
      void logFloorSpeech(committee, { base: anchorBase, startedAt: anchorStarted, extraSecs: extraTimeAddedSecsRef.current });
    }
    extraTimeAddedSecsRef.current = 0;
    // A Room Order tour ends here when Next runs past the total or past the last placeholder:
    // one speech per delegation on its roster snapshot (idempotent, no-op for other caucuses).
    if (newRemaining <= 0 || (!next && !!prevFloor)) void creditRoomOrderTour(committee);

    // S7: one seat nonce for local state and the row. Also the clock anchor when auto start
    // is on (Oct 2026): the next speaker is seated with BOTH clocks running from this stamp,
    // in the same current_speaker update and the same caucus write (like
    // handleStartCaucusOnDeck). A Room Order placeholder's current_speaker write fails as it
    // always has (uuid column); its clocks still run locally and in the caucus JSONB, which is
    // exactly what pressing Start does for one.
    const seatedAt = serverNowIso();
    const run = !!next && newRemaining > 0 && speakTime > 0 && autoStartOn();
    const startedAt = run ? seatedAt : null;

    // nextSpeakerInDB below writes { time_remaining: speakTime, started_at }.
    seatSpeakerClock(speakTime, newRemaining > 0 ? startedAt : null);
    if (run) setTimerRunning(true);
    localUpdateTime.current = Date.now();

    if (newRemaining <= 0) {
      updateLocal(setCommittee, (c) => ({
        ...c,
        caucus: null,
        phase: 'speakers-list' as const,
        caucusQueue: [],
        currentSpeaker: null,
        speakerTimeRemaining: speakTime,
      }), true);
      setPhaseAndCaucusInDB(committee.id, 'speakers-list', null, committee.code, committee.dbChairJoinSuffix ?? undefined);   // one update (R-7)
      // The caucus queue rows go with the caucus (RULE 1: only the caucus queue, never the GSL).
      clearCaucusListInDB(committee.id, committee.code, committee.dbChairJoinSuffix ?? undefined);
      await nextSpeakerInDB(committee.id, speakTime, null, null, null, committee.code, committee.dbChairJoinSuffix ?? undefined);
      localUpdateTime.current = Date.now();
      return;
    }

    const updatedCaucus = {
      ...committee.caucus,
      currentSpeaker: next?.country ?? null,
      speakerTimeRemaining: speakTime,
      remainingTime: newRemaining,
      spokenCountries: newSpoken,
      // Advancing stops the clock (setTimerRunning(false) at the top of this handler), so the
      // total-clock anchor is released and newRemaining is the literal truth for every reader
      // until the chair presses play again. This is the per-speaker re-anchor point (H2).
      // With auto start the total is re-anchored RUNNING from the same stamp as the speaker.
      totalStartedAt: startedAt,
    };

    // Pure state update — no DB calls inside
    updateLocal(setCommittee, (c) => ({
      ...c,
      caucusQueue: rest,
      caucus: updatedCaucus,
      currentSpeaker: next ?? null,
      speakerSeatedAt: next ? seatedAt : null,
      speakerTimeRemaining: speakTime,
    }), true);

    // DB calls outside setState
    updateCaucusInDB(committee.id, updatedCaucus, committee.code, committee.dbChairJoinSuffix ?? undefined);
    // Remove the newly-active speaker from the DB caucus queue —
    // nextSpeakerInDB only removes from the GSL, so we must do this separately.
    if (next?.delegateId) {
      removeFromCaucusListInDB(committee.id, next.delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
    }
    await nextSpeakerInDB(
      committee.id,
      speakTime,
      next?.delegateId ?? null,
      next?.country ?? null,
      null,
      committee.code,
      committee.dbChairJoinSuffix ?? undefined,
      seatedAt,
      startedAt,
    );
    localUpdateTime.current = Date.now();
  };

  // Start with a delegation ON DECK in a moderated caucus / Tour de Table (the head of the
  // queue drawn on the floor with nobody seated, see ModeratedCaucusMain). One press seats
  // them and starts BOTH clocks, with one anchor string: the caucus JSONB (currentSpeaker,
  // the capped slot, the total re-anchored running at its live value) and ONE current_speaker
  // update that seats and starts together (`nextSpeakerInDB(..., seatedAt, startedAt)`, like
  // the GSL's `handleStartOnDeck`), so a Pause pressed while the seat is in flight can never
  // land between a seat and a separate start. Nobody was on the floor, so nothing is logged.
  const handleStartCaucusOnDeck = async () => {
    const c = committee;
    if (!c || isViewOnly || !gavelRoleOf(c).isModerator) return;
    if (c.phase !== 'moderated-caucus' || !c.caucus || c.caucus.currentSpeaker) return;
    if (belowQuorum || sessionEnded || sessionSuspended || c.endedAt || c.suspendedAt) return;
    const next = (c.caucusQueue ?? [])[0];
    if (!next) return;
    const { base: anchorBase, startedAt: anchorStarted } = speakerAnchorRef.current;
    const totalLeft = moderatedCaucusRemainingNow(c.caucus, anchorBase, anchorStarted);
    if (totalLeft <= 0) return;   // out of time: the expiry effect ends the caucus
    const speakTime = capSpeakerSlot(c.caucus.speakingTime, totalLeft);
    if (speakTime <= 0) return;
    const startedAt = serverNowIso();   // database clock (RULE 6b); also the seat nonce (S7)
    const code = c.code;
    const suffix = c.dbChairJoinSuffix ?? undefined;
    setTimerRunning(true);
    setExtraTimeAdded(false);
    extraTimeAddedSecsRef.current = 0;
    seatSpeakerClock(speakTime, startedAt);
    const updatedCaucus: CaucusState = {
      ...c.caucus,
      currentSpeaker: next.country,
      speakerTimeRemaining: speakTime,
      remainingTime: Math.max(0, Math.round(totalLeft)),
      totalStartedAt: startedAt,
    };
    localUpdateTime.current = Date.now();
    updateLocal(setCommittee, (x) => ({
      ...x,
      caucusQueue: (x.caucusQueue ?? []).filter((s) => s.delegateId !== next.delegateId),
      caucus: updatedCaucus,
      currentSpeaker: next,
      speakerSeatedAt: startedAt,
      speakerTimeRemaining: speakTime,
    }), true);
    updateCaucusInDB(c.id, updatedCaucus, code, suffix);
    removeFromCaucusListInDB(c.id, next.delegateId, code, suffix);
    await nextSpeakerInDB(c.id, speakTime, next.delegateId, next.country, null, code, suffix, startedAt, startedAt);
    localUpdateTime.current = Date.now();
  };

  const handleEndCaucus = () => {
    setTimerRunning(false);
    // The speaker holding the floor when the chair ends the caucus spoke too: log it.
    logFloorSpeechOnCaucusEnd(committee);
    // H4 — clear the current_speaker DB ROW, not just local state. getCommitteeByCode loads
    // current_speaker unconditionally, so leaving it populated resurrects the caucus speaker
    // as the GSL current speaker on the next refresh — someone who was never on the GSL —
    // and the next "Next" logs speaking time for them again. The conditional clear also
    // nulls started_at, so it subsumes stopSpeakerTimer for this row. Conditional +
    // serialised against nextSpeaker(): not the blind clear MUST NEVER HAPPEN #5 forbids.
    if (committee.currentSpeaker) {
      clearCurrentSpeakerIfUnchanged(
        committee.id, committee.currentSpeaker.delegateId, committee.currentSpeaker.country,
        committee.code, committee.dbChairJoinSuffix ?? undefined,
      );
    } else {
      stopSpeakerTimerInDB(committeeIdRef.current, committeeCodeRef.current, chairSuffixRef.current);
    }
    setPhaseAndCaucusInDB(committee.id, 'speakers-list', null, committee.code, committee.dbChairJoinSuffix ?? undefined);   // one update (R-7)
    // The caucus queue rows go with the caucus, as Begin Session does (RULE 1: only the caucus
    // queue, never the GSL). Never re-run from the toast (clearCaucusList is rerunnable: false).
    clearCaucusListInDB(committee.id, committee.code, committee.dbChairJoinSuffix ?? undefined);
    updateLocal(setCommittee, (c) => ({
      ...c,
      caucus: null,
      phase: 'speakers-list' as const,
      caucusQueue: [],
      currentSpeaker: null,
      speakerTimeRemaining: c.speakerTimeLimit,
    }), true);
    seatSpeakerClock(committee.speakerTimeLimit, null);
  };

  // The GSL speaking time (owner, 23 Oct 2026: a change applies to the current speaker too:
  // their time resets to the new limit and the clock STOPS, like Restart with the new slot).
  // Re-seating the clock used to leave `timerRunning` true, freezing a clock that still showed
  // Pause; the custom box's blur re-applied the same value and reset the speaker again, so an
  // unchanged value now does nothing. One current_speaker write (`stop`: time_remaining,
  // time_granted and started_at null together). In a caucus only the limit is stored.
  const handleSetSpeakerTimeLimit = (seconds: number) => {
    setSpeakerTimeLimitInput(String(seconds));
    if (seconds === speakerTimeLimit) return;
    setSpeakerTimeLimitLocal(seconds);
    const onGsl = !committee.caucus;
    if (onGsl) {
      setTimerRunning(false);
      setExtraTimeAdded(false);
      extraTimeAddedSecsRef.current = 0;
      seatSpeakerClock(seconds, null);
      syncSpeakerTimeInDB(committee.id, seconds, committee.code, committee.dbChairJoinSuffix ?? undefined, seconds, true);   // fresh grant (T-3), clock stopped, one write
    }
    updateLocal(setCommittee, (c) => (onGsl
      ? { ...c, speakerTimeLimit: seconds, speakerTimeRemaining: seconds }
      : { ...c, speakerTimeLimit: seconds }));
    updateSpeakerTimeLimit(committee.id, seconds, committee.code, committee.dbChairJoinSuffix ?? undefined);
  };

  const handleResumeSession = () => {
    try { localStorage.setItem('gavelling_tutorial_seen_' + committee.id, '1'); } catch {}
    updateLocal(setCommittee, (c) => ({ ...c, phase: 'speakers-list' }));
    setPhaseInDB(committee.id, 'speakers-list', committee.code, committee.dbChairJoinSuffix ?? undefined);
  };

  // Resuming is TWO writes against the one-shot `resuming_chair` latch: claim it, then clear
  // it by starting the roll call. If the second write fails and the latch is left set, the
  // committee can NEVER be resumed again — `claimResumeSession` only writes when the column
  // is null — so delegates sit on the waiting screen forever. Every exit path below therefore
  // either clears the latch or leaves it in a state some chair can still act on.
  const runResumeRollCall = async (claimedName: string) => {
    const prevPhase = committee.phase;
    const prevSuspendedAt = committee.suspendedAt ?? null;
    // Optimistic (RULE 5) — but remembered, so a failed write can put the overlay back
    // instead of leaving the chair on a phantom roll call for a still-suspended committee.
    updateLocal(setCommittee, (c) => ({ ...c, phase: 'pre-session', suspendedAt: null, resumingChair: null }));
    setSessionSuspended(false);
    // S-1: conditional on the committee still being suspended AND the latch still naming us.
    const started = await startResumeRollCallInDB(committee.id, committee.code, committee.dbChairJoinSuffix ?? undefined, claimedName);
    if (started) { clearResumeClaim(committee.code); setResumeError(null); return true; }
    // False can mean "another device already resumed" (or took the latch over). Look before
    // rolling back: a committee that is no longer suspended must not be thrown back into
    // the suspended overlay, and must not be told its resume failed.
    const { fresh, stale } = await fetchCommitteeGuarded(committee.code);
    const resync = () => syncRef.current?.catchUp(undefined, { force: true });
    if (fresh && !fresh.suspendedAt) {
      clearResumeClaim(committee.code);
      if (stale) resync();
      else setCommittee((prev) => prev ? { ...prev, phase: fresh.phase, suspendedAt: null, resumingChair: fresh.resumingChair, caucus: fresh.caucus } : prev);
      setSessionSuspended(false);
      setResumeError(null);
      return true;
    }
    if (fresh && fresh.resumingChair && fresh.resumingChair !== claimedName) {
      // Someone took the latch over: show "{name} is resuming…" off the real row.
      clearResumeClaim(committee.code);
      if (stale) resync();
      else updateLocal(setCommittee, (c) => ({ ...c, phase: fresh.phase, suspendedAt: fresh.suspendedAt, resumingChair: fresh.resumingChair }));
      setSessionSuspended(true);
      setResumeError(t('session_resume_lost'));
      return false;
    }
    // Roll the optimistic state back and hand the latch back so this chair (or another) can
    // retry. releaseResumeClaim is a compare-and-swap on our own name, so it cannot stomp a
    // claim someone else has since taken.
    updateLocal(setCommittee, (c) => ({ ...c, phase: prevPhase, suspendedAt: prevSuspendedAt, resumingChair: claimedName }));
    setSessionSuspended(true);
    const released = await releaseResumeClaimInDB(committee.id, claimedName, committee.code, committee.dbChairJoinSuffix ?? undefined);
    if (released) { clearResumeClaim(committee.code); updateLocal(setCommittee, (c) => ({ ...c, resumingChair: null })); }
    setResumeError(released
      ? t('session_resume_failed')
      : t('session_resume_failed_locked'));
    return false;
  };

  const handleResumeClick = async () => {
    if (!committee || resumeBusy || silentViewer) return;
    setResumeBusy(true);
    setResumeError(null);
    try {
      try { localStorage.setItem('gavelling_tutorial_seen_' + committee.id, '1'); } catch {}
      const claimedName = myChairName || committee.chairNames[0] || 'Chair';
      // Self-heal: if this device already holds the latch (it claimed, then the roll-call
      // write failed or the page reloaded in between), re-claiming is impossible — the
      // column is no longer null — so go straight to the second write. This does not weaken
      // the latch: only the chair NAMED in it takes this path, and only on the DEVICE that
      // claimed it (a same-name chair on another device has no marker for this suspension).
      const alreadyMine = committee.resumingChair === claimedName && resumeClaimIsMine(committee.code, committee.suspendedAt);
      const claimed = alreadyMine
        || await claimResumeSessionInDB(committee.id, claimedName, committee.code, committee.dbChairJoinSuffix ?? undefined);
      if (claimed) markResumeClaim(committee.code, committee.suspendedAt);
      if (!claimed) {
        // Lost the race (or the latch is stale). Pull the real row so the button stops being
        // a silent no-op and the chair actually sees who is resuming.
        const { fresh, stale } = await fetchCommitteeGuarded(committee.code);
        if (!fresh) {
          setResumeError(t('session_resume_retry'));
          return;
        }
        // R-1: never merge a snapshot that predates a local write; the forced catch-up lands it.
        if (stale) syncRef.current?.catchUp(undefined, { force: true });
        else setCommittee((prev) => prev ? { ...prev, resumingChair: fresh.resumingChair, suspendedAt: fresh.suspendedAt, phase: fresh.phase } : prev);
        // The winner already finished: the committee is out of suspension, nothing to report.
        if (!fresh.suspendedAt) { setSessionSuspended(false); return; }
        // The latch turns out to be ours after all (our own claim landed but the response was
        // lost). Finish the job rather than reporting a failure.
        // Only with this device's marker: a same-name device elsewhere may hold it instead,
        // and then the take-over after 12s is the safe route.
        if (fresh.resumingChair === claimedName && resumeClaimIsMine(committee.code, fresh.suspendedAt)) { await runResumeRollCall(claimedName); return; }
        // Someone else holds it — the "{name} is resuming…" line now renders off the refetched
        // row, so the button is no longer a silent no-op. No extra error needed.
        if (!fresh.resumingChair) setResumeError(t('session_resume_retry'));
        return;
      }
      await runResumeRollCall(claimedName);
    } finally {
      setResumeBusy(false);
    }
  };

  // Offered only after a foreign latch has sat unresolved for ~12s. Compare-and-swap from
  // the stale holder's name to ours, so two chairs racing to take over still produce exactly
  // one winner.
  const handleTakeOverResume = async () => {
    if (!committee || resumeBusy) return;
    const stale = committee.resumingChair;
    if (!stale) return;
    setResumeBusy(true);
    setResumeError(null);
    try {
      const claimedName = myChairName || committee.chairNames[0] || 'Chair';
      const took = await takeOverResumeClaimInDB(committee.id, stale, claimedName, committee.code, committee.dbChairJoinSuffix ?? undefined);
      if (!took) {
        const { fresh, stale } = await fetchCommitteeGuarded(committee.code);
        if (fresh && stale) syncRef.current?.catchUp(undefined, { force: true });
        else if (fresh) setCommittee((prev) => prev ? { ...prev, resumingChair: fresh.resumingChair, suspendedAt: fresh.suspendedAt, phase: fresh.phase } : prev);
        if (fresh && !fresh.suspendedAt) { setSessionSuspended(false); return; }
        setResumeError(t('session_resume_lost'));
        return;
      }
      markResumeClaim(committee.code, committee.suspendedAt);
      await runResumeRollCall(claimedName);
    } finally {
      setResumeBusy(false);
    }
  };

  const handlePhaseChange = (phase: string) => {
    updateLocal(setCommittee, (c) => {
      let updated = { ...c, phase: phase as Committee['phase'] };
      // Begin Session after a resume: a caucus the suspension paused comes back as its own
      // phase, still paused; with none the GSL opens and no caucus data survives into it.
      // Mirrors beginSessionAfterRollCall (committeeService), which RollCallPanel writes.
      if (phase === 'speakers-list' && c.phase === 'pre-session') {
        const kept = c.caucus ? freezeCaucusForBreak(c.caucus, 0, null) : c.caucus;
        if (kept && kept.remainingTime > 0) {
          updated = { ...updated, phase: phaseForCaucus(kept), caucus: kept };
        } else {
          updated = { ...updated, caucus: null, caucusQueue: [] };
        }
      }
      if (phase === 'speakers-list' && c.phase === 'pre-session') {
        const absentIds = new Set(c.delegates.filter((d) => d.status === 'absent').map((d) => d.id));
        const toRemove = c.speakersList.filter((s) => absentIds.has(s.delegateId));
        updated.speakersList = c.speakersList.filter((s) => !absentIds.has(s.delegateId));
        toRemove.forEach((s) => removeFromSpeakersListInDB(c.id, s.delegateId, c.code, c.dbChairJoinSuffix ?? undefined));
      }
      return updated;
    }, true);
  };

  const handleApproveJoinRequest = async (motionId: string, delegateId: string, desiredStatus: 'present' | 'present-voting') => {
    // Offline resilience: the status write may now wait (parked) until the connection is
    // back, so the seat turns present at once instead of after the await; the request card
    // goes once the write has landed and the request is deleted, as before.
    if (OFFLINE_RESILIENCE) {
      updateLocal(setCommittee, (c) => ({
        ...c,
        delegates: c.delegates.map((d) => d.id === delegateId ? { ...d, status: desiredStatus } : d),
      }));
    }
    await approveJoinRequest(committee.id, motionId, delegateId, desiredStatus, committee.code, committee.dbChairJoinSuffix ?? undefined);
    updateLocal(setCommittee, (c) => ({
      ...c,
      delegates: c.delegates.map((d) => d.id === delegateId ? { ...d, status: desiredStatus } : d),
      pendingMotions: c.pendingMotions.filter((m) => m.id !== motionId),
    }));
  };

  const handleDenyJoinRequest = async (motionId: string) => {
    await denyJoinRequest(motionId, committee.code, committee.dbChairJoinSuffix ?? undefined);
    updateLocal(setCommittee, (c) => ({
      ...c,
      pendingMotions: c.pendingMotions.filter((m) => m.id !== motionId),
    }));
  };

  const handleApproveGslRequest = async (motionId: string, delegateId: string, country: string) => {
    const delegate = committee.delegates.find((d) => d.id === delegateId);
    if (!delegate) return;
    /* Never seat the same delegation twice. Approve was an unconditional append,
       so a double-click, two Commenters acting on the same card, or an approve
       racing a chair who had already added them by hand put one delegation on
       the GSL more than once — and RULE 2 (currentSpeaker is popped OFF the
       list) assumes each delegateId appears at most once, so the duplicate
       desynced the queue for the whole committee. Clear the motion either way:
       the request HAS been answered, they are on the list. */
    const alreadyQueued = committee.speakersList.some((s) => s.delegateId === delegateId)
      || committee.currentSpeaker?.delegateId === delegateId;
    if (alreadyQueued) {
      updateLocal(setCommittee, (c) => ({
        ...c,
        pendingMotions: c.pendingMotions.filter((m) => m.id !== motionId),
      }), true);
      void removePendingMotionInDB(motionId, committee.code, committee.dbChairJoinSuffix ?? undefined);
      localUpdateTime.current = Date.now();
      return;
    }
    updateLocal(setCommittee, (c) => ({
      ...c,
      speakersList: [...c.speakersList, { delegateId, country }],
      pendingMotions: c.pendingMotions.filter((m) => m.id !== motionId),
    }), true);
    await approveGslRequest(committee.id, motionId, delegateId, country, committee.code, committee.dbChairJoinSuffix ?? undefined);
    localUpdateTime.current = Date.now();
  };

  const handleDenyGslRequest = async (motionId: string) => {
    updateLocal(setCommittee, (c) => ({
      ...c,
      pendingMotions: c.pendingMotions.filter((m) => m.id !== motionId),
    }), true);
    await denyGslRequest(motionId, committee.code, committee.dbChairJoinSuffix ?? undefined);
    localUpdateTime.current = Date.now();
  };

  // The notification card reuses these EXACT handlers — no second DB path.
  gslActionsRef.current = { approve: handleApproveGslRequest, deny: handleDenyGslRequest };

  // ── ON DECK (owner, 16 Sep 2026) ──────────────────────────────────────────
  // "Remove the 'no current speaker'. When a delegate gets added, they will automatically be
  // put as speaking first."
  //
  // The FIRST delegate on a GSL with nobody seated is drawn on the floor with their clock
  // ready but not running. Nothing is written for this: they remain an ordinary
  // `speakers_list` row, which is exactly why they cannot be lost. A caucus never touches
  // the GSL (RULE 1), suspend/resume preserves it, and a reload or a catch-up re-derives
  // this from the list, so there is no state a motion, an expiry or another device can drop
  // or duplicate. Nothing is seated, so `logFloorSpeech` has no turn to log and no phantom
  // speech can be written for someone who never spoke.
  //
  // They also stay fully movable and removable while on deck, because they are just the
  // head of the list — the strip's normal drag, the grip keys and the X all apply.
  //
  // Start seats them (`handleStartOnDeck`) and starts the clock in ONE press. From the moment
  // they are seated this is an ordinary `current_speaker` turn with its own `seated_at` nonce.
  //
  // There is no "Call first speaker" any more (owner, 16 Sep 2026: "they are already
  // added"). While a delegation is on deck, Next is shown but unavailable, with a tooltip
  // that says Start gives them the floor. It does NOT skip them: passing over the head of
  // the list would silently drop or reorder a delegation, and the strip already has the X
  // and the drag for that. Add time works on deck (`onDeckGrant`).
  const onDeck = !committee.currentSpeaker ? (committee.speakersList[0] ?? null) : null;
  const onDeckGrantSecs = onDeck && onDeckGrant?.id === onDeck.delegateId ? onDeckGrant.secs : 0;
  // A delegation held from an interruption is on deck with the time it had left, not a fresh
  // slot (src/lib/gslFloorReturn.ts); on-deck Add time adds on top.
  const onDeckHold = onDeck ? heldFloorFor(committee, onDeck.delegateId) : null;
  const onDeckBase = onDeckHold ? onDeckHold.remaining : speakerTimeLimit;

  // The GSL speaker buttons, rendered with AND without a speaker on the floor (the owner's
  // rule: they never disappear). With nobody seated, Start calls the delegation on deck and
  // Next is unavailable; with a speaker and nobody queued it becomes Finish (G-1).
  const gslHasSpeaker = !!committee.currentSpeaker;
  const toggleGslRtr = () => setPopover('rightToReply', 'toggle');
  // The same reasons the Start button cannot start; the clickable countdown obeys them too.
  const gslStartBlockedReason = belowQuorum ? t('speaker_ctl_below_quorum') : null;
  const gslListLen = committee.speakersList.length;
  // A bare icon and "General Speaker's List" (owner, 16 Sep 2026): no count, no topic.
  const gslStripHeader: StripHeader = {
    icon: <ListOrdered size={18} strokeWidth={2.4} aria-hidden />,
    label: t('gsl_full_name'),
  };
  // Start with a delegation on deck: seat them AND start the clock in ONE current_speaker
  // update (`nextSpeakerInDB(..., seatedAt, startedAt)`). It used to be the seat, an await,
  // then a separate start: a Pause or Next pressed while the seat was in flight queued its
  // write between the two, so the start landed last and the database ran a clock the
  // Moderator's screen showed paused (RULE 6: the Moderator never reads its own row back).
  // `seated_at` is stamped exactly as any other seating, so the turn key (S7) is ordinary
  // and `logFloorSpeech` dedupes it the usual way.
  const handleStartOnDeck = async () => {
    if (isViewOnly || committee.phase !== 'speakers-list') return;
    if (belowQuorum || sessionEnded || sessionSuspended) return;
    const next = committee.speakersList[0];
    if (!next || committee.currentSpeaker) return;
    // Time granted while on deck is part of their slot: `time_granted` starts at it, so the
    // speech is logged against the extended slot (T-3). The local fallback accounting
    // (`startBase` = the time limit + extraSecs) gets the same number.
    const grant = onDeckGrant?.id === next.delegateId ? onDeckGrant.secs : 0;
    // A HELD delegation resumes its own turn (src/lib/gslFloorReturn.ts): what it had left
    // plus any on-deck grant, its grant, and its ORIGINAL seat nonce (one turn key, one speech).
    const hold = heldFloorFor(committee, next.delegateId);
    const timeToUse = (hold ? hold.remaining : speakerTimeLimit) + grant;
    const grantToUse = hold ? hold.granted + grant : timeToUse;
    if (timeToUse <= 0) return;
    const startedAt = serverNowIso();          // database clock (RULE 6b)
    const seatedAt = hold ? hold.seatedAt : startedAt;
    setTimerRunning(true);
    setExtraTimeAdded(grantToUse > speakerTimeLimit);
    extraTimeAddedSecsRef.current = Math.max(0, grantToUse - speakerTimeLimit);
    setOnDeckGrant(null);
    seatSpeakerClock(timeToUse, startedAt);
    localUpdateTime.current = Date.now();
    updateLocal(setCommittee, (c) => ({
      ...c,
      currentSpeaker: next,
      speakerSeatedAt: seatedAt,
      speakersList: c.speakersList.filter((s) => s.delegateId !== next.delegateId),
      speakerTimeRemaining: timeToUse,
    }));
    const seated = nextSpeakerInDB(
      committee.id, timeToUse, next.delegateId, next.country, next.delegateId,
      committee.code, committee.dbChairJoinSuffix ?? undefined, seatedAt, startedAt,
      hold ? grantToUse : undefined,
    );
    if (hold) releaseHeldFloor(committee, hold.delegateId);
    await seated;
    localUpdateTime.current = Date.now();
  };
  const handleGslToggleTimer = () => {
    if (!committee.currentSpeaker && onDeck) { void handleStartOnDeck(); return; }
    handleToggleTimer();
  };
  // Who the floor is drawn around: the seated speaker, else the delegation on deck.
  const gslFloor = committee.currentSpeaker ?? onDeck;
  // ── Which delegation the comment dock writes about ─────────────────────────
  //
  // 17 Sep 2026 (owner: "currently there is always a speaker on the floor, so always have a
  // chat to type in open"). The dock's writing bubble follows whoever holds the floor, and it
  // used to be handed `caucus.currentSpeaker ?? currentSpeaker?.country` only — both null
  // while a delegation is ON DECK. On deck is now the normal state between speeches, so the
  // Commenter was routinely left with no open note field at all, exactly when the delegation
  // in the middle of their screen is the one they want to write about.
  //
  // So the on-deck delegation counts as the floor here. A note written on them carries no
  // `speech_seconds` (nothing has been spoken), which is the same shape as a note written
  // while a delegate holds the floor, so the orphan repair and the reconcile pass adopt it
  // onto the speech when it is logged. Room Order placeholders are excluded: "Speaker 3" is
  // not a delegation and nothing can ever be filed against it.
  const dockFloorCountry = (() => {
    const lc = liveCaucus(committee);
    if (lc) {
      if (lc.currentSpeaker) return lc.currentSpeaker;
      if (committee.phase !== 'moderated-caucus') return null;
      if (lc.purpose?.includes('Room Order')) return null;
      return committee.caucusQueue?.[0]?.country ?? null;
    }
    return committee.currentSpeaker?.country
      ?? (committee.phase === 'speakers-list' ? committee.speakersList[0]?.country ?? null : null);
  })();
  // The strip shows the floor holder first. With a seated speaker they are prepended (they
  // are not a `speakers_list` row); on deck they already ARE the head of the list.
  const gslDisplayList = committee.currentSpeaker
    ? [{ delegateId: committee.currentSpeaker.delegateId, country: committee.currentSpeaker.country }, ...committee.speakersList]
    : committee.speakersList;
  const gslNext = gslHasSpeaker
    ? (gslListLen === 0
      ? { label: t('gsl_yield'), title: t('gsl_yield_title'), onClick: () => { void handleYieldFloor(); }, finish: true, blockedReason: null }
      : { label: t('gsl_next'), title: t('speaker_ctl_next_title'), onClick: () => { void handleNextSpeaker(); }, blockedReason: gslListLen === 0 ? t('speaker_ctl_list_empty') : null })
    : {
        // Nobody seated: the head of the list is on deck and Start calls them, so Next has
        // nothing to do (see ON DECK above). Kept in place, unavailable, saying why.
        label: t('gsl_next'),
        title: t('speaker_ctl_next_title'),
        onClick: () => {},
        blockedReason: onDeck
          ? t('speaker_ctl_on_deck_start').replace('{country}', getCountryDisplayName(onDeck.country, language))
          : t('speaker_ctl_list_empty'),
      };
  // Not drawn for a Commenter: their comment dock takes the floor's lower half, and a locked
  // button row overlapped the clock. Their attempts are caught on the clock, the strip flags
  // and the add bar instead (commenterLock).
  const gslControls = !sessionEnded && !isViewOnly ? (
    <SpeakerControls
      hasSpeaker={gslHasSpeaker}
      floorReady={gslHasSpeaker || !!onDeck}
      addTimeReady={gslHasSpeaker || !!onDeck}
      timerRunning={timerRunning}
      onToggleTimer={handleGslToggleTimer}
      startBlockedReason={gslStartBlockedReason}
      startTutorial={!gslHasSpeaker && onDeck ? 'call-first-speaker' : undefined}
      onRestart={handleRestartTime}
      next={gslNext}
      onAddTime={() => setPopover('extraTime', 'toggle')}
      addTimeActive={openPopovers.extraTime}
      // R5: the progress bar and Right of Reply ride with the controls (bar above the row,
      // RTR a pill beside Yield), the same values the floor drew before.
      progress={gslFloor ? { percent: committee.currentSpeaker ? progress : 100, barClassName: !committee.currentSpeaker || progress > 20 ? 'bg-[#B6871F]' : 'bg-[#B8844A]' } : null}
      rtr={{ onClick: toggleGslRtr, active: openPopovers.rightToReply, tutorial: 'rtr-button' }}
      yieldControl={{
        onClick: () => setPopover('yield', 'toggle'),
        active: openPopovers.yield,
        // Opening is never blocked while the panel is open (it may be timing a recipient).
        blockedReason: openPopovers.yield ? null
          : !gslHasSpeaker ? t('speaker_ctl_need_speaker')
          : speakerTimeRemaining <= 0 ? t('speaker_ctl_yield_no_time') : null,
      }}
      tutorialTargets
    />
  ) : null;

  // Defensive: a caucus phase with a null caucus object is an inconsistent state
  // (e.g. a legacy session where the caucus ended but the phase change never
  // reached the DB). The caucus <main> branches require a truthy caucus, so this
  // would otherwise blank the whole panel. Treat it as the speakers-list view so
  // the GSL never disappears.
  const caucusPhaseWithoutCaucus =
    (committee.phase === 'moderated-caucus' || committee.phase === 'unmoderated-caucus') && !committee.caucus;
  // An ended room is phase 'adjourned', which no floor branch rendered, so the End screen's
  // Session View tab showed a blank floor. Show the speakers' list there; every control on
  // it is already hidden once sessionEnded is true, so it is read-only.
  const showSpeakersListView = committee.phase === 'speakers-list' || caucusPhaseWithoutCaucus
    || (committee.phase === 'adjourned' && sessionEnded);
  // The delegation the GSL floor draws as "Ready to speak", mirrored in the sidebar at #1
  // (expanded list and collapsed rail). Presentation only: they stay in speakersList.
  const gslReadyDelegateId = showSpeakersListView && onDeck ? onDeck.delegateId : null;
  // The moderated caucus / Tour de Table equivalent: the head of the caucus queue while nobody
  // holds the caucus floor (ModeratedCaucusMain draws them on deck). Presentation only.
  const caucusReadyDelegateId = committee.phase === 'moderated-caucus' && committee.caucus && !committee.caucus.currentSpeaker
    ? (committee.caucusQueue?.[0]?.delegateId ?? null) : null;

  // Blocked modal handler — only allow after roll call
  const handleMotionsClick = () => {
    if (isPreSession) return;
    setShowMotions((v) => !v);
    setShowChat(false);
    setShowRollCall(true);
  };
  const handleDocumentsClick = () => {
    if (isPreSession) return;
    setShowDocuments((v) => !v);
    setShowChat(false);
    setShowRollCall(true);
  };
  // Chat is a dialog over the cockpit now, so opening it no longer hides the roster.
  const handleToggleChat = () => setShowChat((v) => !v);

  return (
    <FitToScreen>
    <SeatArtProvider delegates={committee.delegates}>
    <div data-chair-root className="h-full w-full flex overflow-hidden relative" style={{ backgroundColor: '#EDE7D8' }}>
      <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
      {/* The roster sidebar runs the FULL height of the screen, from the very top, with
          the top bar starting at its edge. ChairSidebarShell owns the slot, the forest panel,
          the collapsed flag column (SidebarFlagRail) and the divider, and animates between
          them with transforms only. Width and collapsed state are per reader (localStorage).
          It shows exactly where it did before: not in pre-session, not while chat covers the
          floor, and not on the End View or Suspend View tabs (sidebarVisible). The floor
          column below MUST stay the shell's next sibling: the shell animates it. */}
      {sidebarVisible && (
        <ChairSidebarShell
          width={sidebarWidth}
          collapsed={sidebarCollapsed}
          onWidthChange={handleSidebarResize}
          onCollapsedChange={toggleSidebarCollapsed}
          resizeLabel={t('rollcall_resize_sidebar')}
          rail={(() => {
            const rawName = committee.name;
            const acronym = deriveCommitteeAcronym(rawName, committeeEmblem.abbreviation);
            const primary = committeeDisplayName(getCommitteeDisplayName(rawName, language), acronym);
            return (
              <SidebarFlagRail
                committee={(caucusPanelLocked || committee.caucus?.type === 'moderated')
                  ? (caucusRollCallCommittee ?? { ...committee, speakersList: committee.caucusQueue ?? [], currentSpeaker: null })
                  : committee}
                emblem={{ src: committeeEmblem.logoUrl ?? matchPresetEmblem(rawName, committeeEmblem.abbreviation), monogram: emblemMonogram(primary), alt: primary }}
                onExpand={() => toggleSidebarCollapsed(false)}
                // Reorder from the collapsed column: the same handler the expanded list uses
                // (none in an unmoderated caucus, whose panel has none either). Moderator only.
                onReorderList={isViewOnly || sessionEnded ? undefined
                  : (caucusPanelLocked || committee.caucus?.type === 'moderated') ? handleReorderCaucusQueue
                  : (committee.phase === 'unmoderated-caucus' && committee.caucus) ? undefined
                  : handleReorderSpeakersList}
                readyDelegateId={(caucusPanelLocked || committee.caucus?.type === 'moderated') ? caucusReadyDelegateId : gslReadyDelegateId}
                label={primary}
                present={presentCount}
              />
            );
          })()}
        >
          {renderIdentityBadge(true)}
          {extraTimeCapMsg !== null && (
            <div role="status" className="shrink-0 px-3 py-2 bg-amber-900/20 border-b border-amber-700/40 text-amber-300 text-xs text-center font-semibold">
              {t('caucus_extra_time_capped', { n: extraTimeCapMsg })}
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-hidden">
          {(caucusPanelLocked || committee.caucus?.type === 'moderated') ? (
            <RollCallPanel committee={caucusRollCallCommittee ?? { ...committee, speakersList: committee.caucusQueue ?? [], currentSpeaker: null }}
              isTdT={committee.caucus?.purpose?.startsWith('Tour de Table') ?? false}
              isRoomOrderTdT={committee.caucus?.purpose?.includes('Room Order') ?? false}
              onAddToList={(delegateId) => {
                const delegate = committee.delegates.find((d) => d.id === delegateId);
                if (!delegate) return;
                if (committee.caucus?.currentSpeaker === delegate.country) return;
                // Same capacity rule as the main caucus view, read LIVE at the click
                // (derived total and speaker clock), not off the stale anchor value.
                // One check shared with the absent-row path (canAddToList below).
                if (!canAddToCaucusQueue(delegateId)) return;
                updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: [...(c.caucusQueue ?? []), { delegateId, country: delegate.country }] }), true);
                addToCaucusListInDB(committee.id, delegateId, delegate.country, committee.code, committee.dbChairJoinSuffix ?? undefined, 'end');
              }}
              hideIdentity
              speechRunning={timerRunning}
              onJoinRequestResolved={handleJoinRequestResolved}
              canAddToList={canAddToCaucusQueue}
              onListIds={caucusQueueIds}
              onRemoveFromList={(delegateId) => {
                updateLocal(setCommittee, (c) => ({ ...c, caucusQueue: (c.caucusQueue ?? []).filter((s) => s.delegateId !== delegateId) }), true);
                removeFromCaucusListInDB(committee.id, delegateId, committee.code, committee.dbChairJoinSuffix ?? undefined);
              }}
              onReorderList={handleReorderCaucusQueue}
              readyDelegateId={caucusReadyDelegateId}
              onRemoveCurrentSpeaker={stableRemoveCurrentSpeaker}
              onCycleStatus={handleCycleStatus}
              onStatusChange={handleStatusChange}
              showStatusSliders={showSliders}
              isReadOnly={sessionEnded}
              isViewOnly={isViewOnly} onCommenterAttempt={isCommenter ? notifyCommenter : undefined} />
          ) : (committee.phase === 'unmoderated-caucus' && committee.caucus) ? (
            <RollCallPanel committee={committee}
              hideIdentity
              onCycleStatus={handleCycleStatus}
              onStatusChange={handleStatusChange}
              showStatusSliders={showSliders}
              onJoinRequestResolved={handleJoinRequestResolved}
              isReadOnly={sessionEnded}
              isViewOnly={isViewOnly} onCommenterAttempt={isCommenter ? notifyCommenter : undefined} />
          ) : (
            <RollCallPanel committee={committee}
              hideIdentity
              onAddToList={handleAddToSpeakersList}
              onListIds={gslListIds}
              onRemoveFromList={handleRemoveFromSpeakersList}
              onRemoveCurrentSpeaker={stableRemoveCurrentSpeaker}
              onCycleStatus={handleCycleStatus}
              onStatusChange={handleStatusChange}
              onPhaseChange={handlePhaseChange}
              onReorderList={handleReorderSpeakersList}
              showStatusSliders={showSliders}
              speechRunning={timerRunning}
              readyDelegateId={gslReadyDelegateId}
              onJoinRequestResolved={handleJoinRequestResolved}
              isReadOnly={sessionEnded}
              isViewOnly={isViewOnly} onCommenterAttempt={isCommenter ? notifyCommenter : undefined} />
          )}
          </div>
        </ChairSidebarShell>
      )}
      {/* Everything right of the sidebar: the top bar, the banners and the floor. The
          sidebar runs the full height of the screen, so this column starts at its edge. */}
      {/* Floating (chair console, owner 29 Nov 2026): the top bar and the floor are ONE card in
          one colour, no division between them, inset from the window like the sidebar card,
          with a fine border and a soft forest shadow. It still widens when the sidebar folds.
          In pre-session the top bar floats over the field (absolute, no ground of its own), so
          the roll call card rises to just under it and shows more delegations. */}
      <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden rounded-[24px]"
        style={{ margin: 14, backgroundColor: '#EFE9DB', boxShadow: '0 0 0 1px rgba(27,56,40,0.12), 0 18px 40px rgba(27,56,40,0.16), 0 4px 12px rgba(27,56,40,0.10)' }}>
      {/* The top bar keeps its white ground across the top of the card (owner, 29 Nov 2026), with
          a soft shade under it instead of a line; the field below stays one colour. */}
      <header ref={topBarRef} className={`ps-2.5 pe-2.5 flex flex-wrap items-center content-start gap-x-1.5 shrink-0${isPreSession && !docIntroActive ? ' absolute top-0 inset-x-0 z-[46] pointer-events-none' : ` bg-[#FAF8F3]${docIntroActive ? ' relative z-[46]' : ' relative z-[2]'}`}`}
        style={{ height: topBarTwoRows ? TOP_BAR_ROW_PX * 2 : TOP_BAR_ROW_PX, boxShadow: isPreSession && !docIntroActive ? undefined : '0 1px 0 rgba(27,56,40,0.07), 0 4px 12px rgba(27,56,40,0.06)' }} data-tutorial="topbar">
        {docIntroActive ? (
          // During a document introduction the tabs step aside (the screen below is the
          // Documents flow); the right-hand cluster stays exactly as it is.
          <div className="flex-1 min-w-0" />
        ) : committee.phase !== 'pre-session' && !sessionEnded ? (
          // Two rows when short of room (useTopBarTwoRows): the tabs drop to a full-width
          // second row under the icon cluster (order-last + basis-full).
          <nav ref={topBarNavRef} aria-label={t('chair_hdr_controls')}
            className={`flex min-w-0 items-center gap-1 py-[5px] ${topBarTwoRows ? 'order-last basis-full w-full' : 'flex-1'}`}
            style={{ height: TOP_BAR_ROW_PX, boxShadow: topBarTwoRows ? 'inset 0 1px 0 rgba(28,20,16,0.06)' : undefined }}>
            <TopBarTab
              tutorial="tab-rollcall"
              label={t('tab_roll_call')}
              icon={<Users size={19} strokeWidth={2.1} />}
              active={showRollCallDialog}
              // Roll Call opens its pop-up (R5): every delegation with its status, in place of
              // switching the sidebar into status mode.
              onClick={() => { setShowChat(false); setShowRollCall(true); setShowRollCallDialog(true); }}
            />
            <TopBarDivider />
            {(() => {
              const n = (committee.pendingMotions ?? []).filter((m) => m.type !== ('join-request' as string) && (m.type as string) !== 'gsl-request').length;
              return (
                <TopBarTab tutorial="tab-motions" label={t('tab_motions')} icon={<Gavel size={19} strokeWidth={2.1} />} active={showMotions} onClick={handleMotionsClick}
                  count={n} countLabel={t('chair_hdr_tab_count', { label: t('tab_motions'), n })} />
              );
            })()}
            <TopBarDivider />
            {(() => {
              const n = (committee.documents ?? []).filter((d) => d.status === 'submitted').length;
              return (
                <TopBarTab tutorial="tab-documents" label={t('tab_documents')} icon={<FileText size={19} strokeWidth={2.1} />} active={showDocuments} onClick={handleDocumentsClick}
                  count={n} countLabel={t('chair_hdr_tab_count', { label: t('tab_documents'), n })} />
              );
            })()}
          </nav>
        ) : isPreSession ? (
          // Pre-session: the roll call card below already names the committee and its topic.
          <div className="flex-1 min-w-0" />
        ) : agenda.canSwitch ? (
          <button type="button" onClick={agenda.openPicker} title={t('agenda_change_title')}
            className="text-[#6A5A4A] text-sm hidden sm:flex items-center gap-1 flex-1 min-w-0 px-2 text-start rounded cursor-pointer transition-colors hover:text-[#1B3828] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]/60">
            <span className="shrink min-w-[6rem] max-w-[55%] leading-[1.15] [overflow-wrap:anywhere]">{getCommitteeDisplayName(committee.name, language)}:</span>
            <span className="min-w-0 flex-1 truncate underline decoration-dotted underline-offset-2" title={committee.topic}>{committee.topic}</span>
          </button>
        ) : (
          <span className="text-[#6A5A4A] text-sm hidden sm:flex items-center gap-1 flex-1 min-w-0 px-2">
            <span className="shrink min-w-[6rem] max-w-[55%] leading-[1.15] [overflow-wrap:anywhere]">{getCommitteeDisplayName(committee.name, language)}:</span>
            <span className="min-w-0 flex-1 truncate" title={committee.topic}>{committee.topic}</span>
          </span>
        )}

        {/* The icon cluster: always in row one, at the inline end. */}
        <div ref={topBarClusterRef} className={`ms-auto flex min-w-0 items-center gap-1.5 pointer-events-auto${isPreSession && !docIntroActive ? ' bg-[#FAF8F3] rounded-[14px] ps-2.5 pe-1.5 mt-2' : ''}`}
          // Pre-session: the bar floats over the roll call, so the cluster carries its own white pill.
          style={{ height: isPreSession && !docIntroActive ? TOP_BAR_ROW_PX - 8 : TOP_BAR_ROW_PX, boxShadow: isPreSession && !docIntroActive ? '0 1px 2px rgba(27,56,40,0.08), 0 6px 16px rgba(27,56,40,0.10)' : undefined }}>
        {/* The gavel lives here, on the front page (chair console R5, Nov 2026). The Moderator
            gets the session code with a small "Moderator" tag on its top edge; the tag opens
            the gavel menu (hand the gavel to another chair). A Commenter gets no session code:
            in its place the take-the-gavel switch (CommenterGavelSwitch, option 1 of R5Switch,
            its own file so it can be swapped). Both call the SAME handleSetHeadChair the
            GavelChip called. The secretariat's silent view and an ended session keep the plain
            code button. */}
        {!sessionEnded && !silentViewer && !isViewOnly ? (
          <ModeratorCodeButton
            code={committee.code}
            onShowCode={(rect) => setCodePresenterOrigin(rect)}
            codeExpanded={!!codePresenterOrigin}
            chairNames={committee.chairNames ?? []}
            myChairName={myChairName}
            onlineChairs={onlineChairs}
            onHandOver={(name) => handleSetHeadChair(name)}
          />
        ) : !sessionEnded && !silentViewer ? (
          <CommenterGavelSwitch
            holderName={headChairName}
            holderOffline={headOffline}
            heldElsewhere={gavelElsewhere}
            onTake={() => handleSetHeadChair(myChairName)}
          />
        ) : (
        /* The SESSION code only (never the chair code). A click presents it to the room,
            full screen, growing out of this button; Copy lives inside the presenter. */
        <button type="button"
          onClick={(e) => setCodePresenterOrigin(e.currentTarget.getBoundingClientRect())}
          data-tutorial="join-code"
          aria-haspopup="dialog"
          aria-expanded={!!codePresenterOrigin}
          aria-label={t('chair_hdr_show_code', { code: committee.code })}
          title={t('chair_hdr_show_code', { code: committee.code })}
          // Never wider than 9.5rem: a long custom code (up to 20 characters) or wide glyphs
          // (WWMMWW) truncate with an ellipsis instead of pushing the icons off the bar. The
          // full code is in the title and aria-label, and on the presenter.
          className="shrink min-w-0 max-w-[9.5rem] inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#EDE7D8] hover:bg-[#E2DAC8] text-[#1C1410] transition-[background-color,transform] duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.96] ms-1 me-1"
          style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: 14, fontWeight: 800, letterSpacing: '0.08em' }}>
          <Maximize2 size={13} strokeWidth={2.4} aria-hidden className="shrink-0" style={{ opacity: 0.6 }} />
          <span className="tabular-nums truncate min-w-0">{committee.code}</span>
        </button>
        )}
        {codePresenterOrigin && (
          <SessionCodePresenter code={committee.code} origin={codePresenterOrigin} onClose={closeCodePresenter} />
        )}
        {!sessionEnded && (() => {
          // Organiser broadcasts are Secretariat messages in Everyone, counted like any other
          // received message. Chat off: only those, under their own read key.
          const totalUnread = showChat ? 0
            : getCommitteeFlags(committee).disableChat ? (secretariatChatShown ? secretariatUnread(broadcastHistory, chatReadCounts) : 0)
            : chatIconUnread;
          return (
            <TopBarIconButton tutorial="tab-chat" onClick={handleToggleChat} active={showChat}
              count={totalUnread}
              label={totalUnread > 0 ? t('chair_hdr_chat_unread', { n: totalUnread }) : t('tab_chat')}>
              <MessageCircle size={20} strokeWidth={2.1} aria-hidden />
            </TopBarIconButton>
          );
        })()}
        <TopBarIconButton tutorial="tab-scoreboard" onClick={() => setShowScoreboard(true)} label={t('chair_hdr_scoreboard')}>
          <Trophy size={20} strokeWidth={2.1} aria-hidden />
        </TopBarIconButton>
        {/* Once the gavel has fallen, a conference chair's next job is the award slate: a
            subtle second affordance beside the scoreboard trophy. Conference sessions ONLY;
            never rendered for a standalone session. */}
        {sessionEnded && committee.sessionOrigin === 'conference' && (
          <ChairAwardsCta
            code={committee.code}
            label={t('chair_ended_awards_cta')}
            className="text-[11px] font-bold px-2.5 py-1 rounded-lg shrink-0 gv-lift transition-colors"
            style={{ backgroundColor: 'rgba(182,135,31,0.12)', color: '#8B5A20', border: '1px solid rgba(182,135,31,0.35)', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.03em' }}
          />
        )}
        <TopBarIconButton tutorial="tab-settings" onClick={() => setShowSettings(true)} label={t('chair_hdr_settings')}>
          <Settings size={20} strokeWidth={2.1} aria-hidden />
        </TopBarIconButton>
        </div>
      </header>
      {!sessionEnded && gavelElsewhere && (
        <GavelDeviceBanner onUseThisDevice={() => committee && claimGavelForThisDevice(committee, headChairName || myChairName)} />
      )}
      {/* R-5: one deduplicated "Not saved" notice for every session write on this device.
          T-1: a hint when this device's clock is more than 5 s off the database. */}
      <SaveStatusToast />
      <ClockSkewHint />
      {/* R-4: Live / Reconnecting / Offline for this device's realtime connection. */}
      <ConnectionPill state={connection} placement="bottom-end" />
      {gavelToast && (
        <GlassToast
          tone={gavelToast.tone}
          text={gavelToast.text}
          // NotificationStack owns the slot directly under the header now and publishes
          // its measured height as `--dgn-stack-shift` on <html> (0 / absent when the
          // stack is empty or suppressed). The toast and the GavelChip both add it, so
          // they slide down out of the way together and keep their spacing.
          style={{ top: 'calc(6.6rem + var(--dgn-stack-shift, 0px))', insetInlineEnd: '0.85rem' }}
        />
      )}
      {/* Ended tab bar */}
      {sessionEnded && (
        <div className="flex border-b border-[#DDD4C0] bg-[#FAF8F3] shrink-0">
          <button onClick={() => setEndedTab('ended')}
            className="flex-1 py-2.5 text-sm font-black transition-colors border-b-2 focus:outline-none"
            style={{ color: endedTab === 'ended' ? '#1B3828' : NEU.inkSoft, borderBottomColor: endedTab === 'ended' ? '#1B3828' : 'transparent', fontFamily: "var(--font-brand), sans-serif" }}>
            {t('session_end_view')}
          </button>
          <button onClick={() => setEndedTab('session')}
            className="flex-1 py-2.5 text-sm font-black transition-colors border-b-2 focus:outline-none"
            style={{ color: endedTab === 'session' ? '#1B3828' : NEU.inkSoft, borderBottomColor: endedTab === 'session' ? '#1B3828' : 'transparent', fontFamily: "var(--font-brand), sans-serif" }}>
            {t('session_view')}
          </button>
        </div>
      )}
      {/* Suspend tab bar */}
      {!sessionEnded && sessionSuspended && (
        <div className="flex border-b border-[#DDD4C0] bg-[#FAF8F3] shrink-0">
          <button onClick={() => setSuspendTab('suspend')}
            className={`flex-1 py-2.5 text-sm font-black transition-colors border-b-2 focus:outline-none`}
            style={{ color: suspendTab === 'suspend' ? '#1B3828' : NEU.inkSoft, borderBottomColor: suspendTab === 'suspend' ? '#1B3828' : 'transparent', fontFamily: "var(--font-brand), sans-serif" }}>
            {t('session_suspend_view')}
          </button>
          <button onClick={() => setSuspendTab('session')}
            className={`flex-1 py-2.5 text-sm font-black transition-colors border-b-2 focus:outline-none`}
            style={{ color: suspendTab === 'session' ? '#1B3828' : NEU.inkSoft, borderBottomColor: suspendTab === 'session' ? '#1B3828' : 'transparent', fontFamily: "var(--font-brand), sans-serif" }}>
            {t('session_session_view')}
          </button>
        </div>
      )}
      {sessionEnded && endedTab === 'session' && (
        <div className="shrink-0 px-4 py-2 text-center text-sm font-bold" style={{ backgroundColor: '#1B3828', borderBottom: '1px solid #3D7A52', color: '#EED98A', fontFamily: "var(--font-brand), sans-serif" }}>
          {t('session_ended_banner')}
        </div>
      )}
      {!sessionEnded && sessionSuspended && suspendTab === 'session' && (
        <div className="shrink-0 px-4 py-2 text-center text-sm font-bold" style={{ backgroundColor: '#1B3828', borderBottom: '1px solid #3D7A52', color: '#EED98A', fontFamily: "var(--font-brand), sans-serif" }}>
          {t('session_suspended_banner')}
        </div>
      )}
      {/* Waiting Room — delegates awaiting chair admission (chair-approval gate) */}
      {(() => {
        const joinReqs = (committee.pendingMotions ?? []).filter((m) => m.type === ('join-request' as string));
        if (joinReqs.length === 0 || silentViewer) return null;
        return (
          <div className="shrink-0 rounded-2xl mx-3 mb-2 px-4 py-2 flex flex-wrap items-center gap-3" style={{ backgroundColor: '#F3EEE2', boxShadow: 'inset 0 0 0 1px rgba(27,56,40,0.18)' }}>
            {/* Style A: a fine-line door, then the count as a number with the word beside it
                (CLAUDE.md §8 rules 8 and 9). */}
            <span className="shrink-0 inline-flex items-center gap-2" style={{ color: '#1B3828' }}>
              <DoorOpen size={20} strokeWidth={1.5} aria-hidden className="shrink-0" />
              <span className="tabular-nums leading-none" style={{ fontSize: 20, fontWeight: 800, color: '#1C1410' }}>{joinReqs.length}</span>
              <span className="text-sm font-semibold leading-none" style={{ color: '#5C4A36' }}>{t('waiting_room_word')}</span>
            </span>
            {joinReqs.map((m) => {
              let delegateId = '';
              let desiredStatus: 'present' | 'present-voting' = 'present';
              try { const parsed = JSON.parse(m.topic); delegateId = parsed.delegateId; desiredStatus = parsed.desiredStatus; } catch {}
              const flagEl = <SeatCircleFlag country={m.proposedBy} size={20} decorative fallback="initials" />;
              return (
                <div key={m.id} className="flex items-center gap-2.5 text-sm rounded-xl px-2.5 py-1" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0' }}>
                  <span className="inline-flex">{flagEl}</span>
                  <SeatName name={getCountryDisplayName(m.proposedBy, language)} max={24} className="text-[#1C1410] font-semibold" />
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${desiredStatus === 'present-voting' ? 'bg-[#1B3828] text-[#EED98A]' : 'bg-[#1B3828]/15 text-[#1B3828]'}`}>
                    {desiredStatus === 'present-voting' ? 'P+V' : 'P'}
                  </span>
                  <button onClick={() => handleApproveJoinRequest(m.id, delegateId, desiredStatus)}
                    className="ms-1 px-3 py-1 bg-[#1B3828] hover:bg-[#2A5A3C] text-[#EED98A] text-xs rounded-lg font-black transition-colors gv-lift">{t('session_approve')}</button>
                  <button onClick={() => handleDenyJoinRequest(m.id)}
                    className="px-2.5 py-1 bg-transparent hover:bg-[#8B2020]/10 border border-[#8B2020]/40 text-[#8B2020] text-xs rounded-lg font-bold transition-colors">{t('session_deny')}</button>
                </div>
              );
            })}
          </div>
        );
      })()}
      {/* The full-width "GSL REQUEST … ADD TO GSL / DENY" bar used to live here. It was a
          second, redundant presentation of the very same pending `gsl-request` motions the
          NotificationStack already raises a card for, with the same two buttons calling the
          same two handlers. Only the notification remains.

          NOTHING about the motion itself changed: `handleApproveGslRequest` /
          `handleDenyGslRequest` are untouched and are what the card's Accept / Reject run,
          via `gslActionsRef` (see the effect that raises the card). The join-request
          "Waiting Room" bar directly above is a DIFFERENT motion type and stays. */}
      {sessionEnded && endedTab === 'ended' ? (
        <SessionEndedContent
          committee={committee}
          hoursRemaining={hoursRemaining}
          canRestart={canRestart && !silentViewer}
          onRestart={handleRestartSession}
          restartError={restartError}
        />
      ) : (!sessionEnded && sessionSuspended && suspendTab === 'suspend') ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
          {(() => {
            // Same identity expression as claimedName in handleResumeClick — they must agree,
            // or a chair holding the latch under the 'Chair' fallback sees a disabled button
            // and cannot finish their own resume.
            // Mirrors foreignResumeLatch: same name on another device counts as another chair.
            const suspendKeptUntil = roomKeptUntil(committee, serverNow());
            const anotherChairResuming = committee.resumingChair && !(committee.resumingChair === (myChairName || committee.chairNames[0] || 'Chair')
              && resumeClaimIsMine(committee.code, committee.suspendedAt));
            return (
              <>
                <h1 className="text-6xl font-black mb-4" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('session_suspended_title')}</h1>
                <p className={`text-xl ${suspendKeptUntil ? 'mb-3' : 'mb-12'}`} style={{ color: '#6A5A4A' }}>{t('session_suspended_desc')}</p>
                {/* A standalone room nobody resumes is deleted (src/lib/roomRetention.ts). */}
                {suspendKeptUntil && (
                  <p className="text-base mb-12 max-w-lg" style={{ color: NEU.inkSoft }}>
                    {t('session_suspended_kept_until', { when: formatKeptUntil(suspendKeptUntil, language) })}
                  </p>
                )}
                {silentViewer ? null : anotherChairResuming ? (
                  <>
                    <button disabled className="px-12 py-5 rounded-2xl cursor-not-allowed font-black text-xl gv-lift-dark" style={{ backgroundColor: '#DDD4C0', color: '#9A8A78' }}>
                      {t('session_resume_btn')}
                    </button>
                    <p className="text-sm mt-4" style={{ color: '#B8844A' }}>{t('session_resuming_other').replace('{name}', committee.resumingChair ?? '')}</p>
                    {/* The latch normally clears in well under a second. Still held after 12s
                        means that chair never finished — offer a take-over so the committee is
                        not stranded suspended forever. */}
                    {resumeStale && (
                      <button
                        onClick={handleTakeOverResume}
                        disabled={resumeBusy}
                        className="mt-5 px-6 py-3 rounded-xl font-black text-sm transition-colors focus:outline-none disabled:opacity-60 gv-lift-dark"
                        style={{ backgroundColor: '#8B5A20', color: '#EDE7D8', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.04em' }}>
                        {resumeBusy ? '…' : t('session_resume_takeover')}
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    onClick={handleResumeClick}
                    disabled={resumeBusy}
                    className="px-12 py-5 text-white text-xl font-black rounded-2xl transition-colors focus:outline-none disabled:opacity-70 disabled:cursor-wait gv-lift-dark" style={{ backgroundColor: '#1B3828', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.05em' }}
                    onMouseEnter={(e) => { if (!resumeBusy) (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}>
                    {t('session_resume_btn')}
                  </button>
                )}
                {resumeError && (
                  <p className="text-sm mt-5 max-w-md" role="alert" style={{ color: '#8B2020' }}>{resumeError}</p>
                )}
                <p className="text-xs mt-8" style={{ color: NEU.inkSoft }}>{t('session_adjourned_hint')}</p>
              </>
            );
          })()}
        </div>
      ) : (
      <div className="relative flex-1 flex overflow-hidden min-h-0">
        {/* Chat is a dialog that grows out of the chat icon (src/components/chat/ChatDialog.tsx);
            it portals, so where it sits in this tree does not matter. */}
        {showChat && !sessionEnded && (
          <ChatDialog onClose={() => setShowChat(false)}>
            {(requestClose) => getCommitteeFlags(committee).disableChat ? (
              // Chat off: the same icon still opens the Everyone thread, read only, holding
              // only the Secretariat's messages (when this room can receive any).
              secretariatChatShown ? (
                <ChatPanel
                  key="secretariat-only"
                  committee={committee}
                  senderName={myChairName || 'Chair'}
                  isChair={true}
                  readOnly
                  secretariatOnly
                  broadcasts={broadcastHistory}
                  readCounts={chatReadCounts}
                  onReadCountsChange={setChatReadCounts}
                />
              ) : (
                <ChatDisabledNotice onClose={requestClose} />
              )
            ) : (
              <ChatPanel
                committee={committee}
                senderName={myChairName || 'Chair'}
                isChair={true}
                /* No onClose: ChatDialog draws the close button outside the panel's corner.
                   The secretariat's silent view reads only: it has no name to send under. */
                readOnly={sessionEnded || silentViewer}
                readCounts={chatReadCounts}
                onReadCountsChange={setChatReadCounts}
                broadcasts={broadcastHistory}
              />
            )}
          </ChatDialog>
        )}
        {committee.phase === 'pre-session' && (
          // "Will delegates join on their phones?" sits on the LEFT of the roll call (the
          // compact strip above it when there is no room), with the session code and a QR
          // (src/components/RollCallJoinPanel.tsx). Pre-session only, so Begin Session removes it.
          <RollCallWithJoin code={committee.code} onPresent={setCodePresenterOrigin}>
            {/* The full-screen roll call: wide and tall enough for projector-sized rows
                (RollCallPanel isRollCallPhase). max-height is 100% of this box, never vh:
                FitToScreen scales the page, so vh would overshoot the scaled layout. */}
            <div className="w-full max-w-2xl min-w-0 rounded-3xl overflow-hidden relative" style={{ maxHeight: '100%', height: '100%', display: 'flex', flexDirection: 'column', backgroundColor: '#1B3828', border: '1.5px solid #3D7A52', boxShadow: '0 32px 80px rgba(27,56,40,0.40)' }}>
              <div className="pointer-events-none absolute inset-0 z-[1]" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'overlay', opacity: 0.07 }} />
              <div className="relative z-[2] shrink-0">{identityBadge}</div>
              <div className="flex-1 min-h-0">
              <RollCallPanel committee={committee}
                hideIdentity
                onListIds={gslListIds}
                onCycleStatus={handleCycleStatus}
                onStatusChange={handleStatusChange}
                onBulkStatusChange={handleBulkStatusChange}
                onPhaseChange={handlePhaseChange}
                onRemoveDelegate={isViewOnly || sessionEnded ? undefined : handleDelegateRemove}
                isRollCallPhase={true}
                showBulkActions={true}
                onJoinRequestResolved={handleJoinRequestResolved}
                isReadOnly={sessionEnded}
                isViewOnly={isViewOnly} onCommenterAttempt={isCommenter ? notifyCommenter : undefined} />
              </div>
            </div>
          </RollCallWithJoin>
        )}
        {committee.phase !== 'pre-session' && (
          <>
            {/* relative + isolate: FloorEmblemBackdrop sits at z-index -1 inside this stacking
                context, above the page ground and below every piece of floor content. */}
            <main className="relative isolate flex-1 overflow-hidden flex flex-col min-w-0 min-h-0">
              <FloorEmblemBackdrop />
              {committee.phase === 'moderated-caucus' && committee.caucus && (
                caucusLoading ? (() => {
                  const isTdTParent = committee.caucus?.purpose?.startsWith('Tour de Table') ?? false;
                  return (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
                    <div className="bg-[#EDE7D8] border border-[#1B3828]/40 rounded-3xl px-12 py-10 max-w-lg w-full shadow-2xl">
                      {isTdTParent ? (
                        <>
                          <p className="text-sm mb-3 font-bold" style={{ color: '#1B3828' }}>{t('caucus_starting_tdt')}</p>
                          <h1 className="text-5xl font-black mb-2" style={{ color: '#1B3828' }}>{t('caucus_tdt_title')}</h1>
                          <p className={`text-[#6A5A4A] text-sm ${committee.caucus.proposedBy ? 'mb-3' : 'mb-6'}`}>
                            {committee.caucus.purpose?.includes('Room Order')
                              ? t('caucus_tdt_room_order')
                              : committee.caucus.purpose?.includes('Z→A') ? t('caucus_tdt_z_to_a') : t('caucus_tdt_a_to_z')}
                          </p>
                          {committee.caucus.proposedBy && (
                            <div className="flex justify-center mb-6"><CaucusProposer proposedBy={committee.caucus.proposedBy} size={26} fontSize={15} /></div>
                          )}
                          <div className="flex justify-center gap-8 mb-8">
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">
                                {committee.caucusQueue?.length ?? caucusQueueCapacity(committee.caucus.totalTime, committee.caucus.speakingTime, 0, 0)}
                              </div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_delegates')}</div>
                            </div>
                            <div className="w-px bg-[#DDD4C0]" />
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">{committee.caucus.speakingTime}s</div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_per_speaker')}</div>
                            </div>
                            <div className="w-px bg-[#DDD4C0]" />
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">{formatTime(committee.caucus.totalTime)}</div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_total_time')}</div>
                            </div>
                          </div>
                          <div className="flex items-center justify-center gap-2 text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] text-sm">
                            <div className="w-4 h-4 border-2 border-[#1B3828] border-t-transparent rounded-full animate-spin" />
                            <span>{t('caucus_setting_up')}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-sm mb-3 font-bold" style={{ color: '#1B3828' }}>{t('caucus_starting_moderated')}</p>
                          <h1 className="text-5xl font-black mb-2" style={{ color: '#1B3828' }}>{committee.caucus.purpose || t('caucus_moderated_title')}</h1>
                          <p className={`text-[#6A5A4A] text-sm ${committee.caucus.proposedBy ? 'mb-3' : 'mb-6'}`}>{committee.topic}</p>
                          {committee.caucus.proposedBy && (
                            <div className="flex justify-center mb-6"><CaucusProposer proposedBy={committee.caucus.proposedBy} size={26} fontSize={15} /></div>
                          )}
                          <div className="flex justify-center gap-8 mb-8">
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">{formatTime(committee.caucus.totalTime)}</div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_total_time')}</div>
                            </div>
                            <div className="w-px bg-[#DDD4C0]" />
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">{committee.caucus.speakingTime}s</div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_per_speaker')}</div>
                            </div>
                            <div className="w-px bg-[#DDD4C0]" />
                            <div className="text-center">
                              <div className="text-2xl font-black text-[#1C1410]">{caucusQueueCapacity(committee.caucus.totalTime, committee.caucus.speakingTime, 0, 0)}</div>
                              <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_max_speakers')}</div>
                            </div>
                          </div>
                          <div className="flex items-center justify-center gap-2 text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] text-sm">
                            <div className="w-4 h-4 border-2 border-[#1B3828] border-t-transparent rounded-full animate-spin" />
                            <span>{t('caucus_loading_caucus')}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  );
                })() : (
                  <ModeratedCaucusMain
                    committee={committee}
                    setCommittee={setCommittee}
                    speakerTimeRemaining={speakerTimeRemaining}
                    timerRunning={timerRunning}
                    caucusSeconds={caucusSeconds}
                    openPopovers={openPopovers}
                    setPopover={setPopover}
                    extraTimeAdded={extraTimeAdded}
                    handleToggleTimer={handleToggleTimer}
                    handleRestartTime={handleRestartTime}
                    handleNextCaucusSpeaker={handleNextCaucusSpeaker}
                    handleStartOnDeck={handleStartCaucusOnDeck}
                    handleEndCaucus={handleEndCaucus}
                    sessionEnded={sessionEnded}
                    isViewOnly={isViewOnly}
                    commenterLock={commenterLock}
                    showAbsent
                    onRemoveFloorSpeaker={stableRemoveFloorSpeaker}
                    speakerAnchor={speakerAnchor}
                  />
                )
              )}
              {committee.phase === 'unmoderated-caucus' && committee.caucus && (
                unmodLoading ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
                    <div className="bg-[#EDE7D8] border border-[#DDD4C0]/40 rounded-3xl px-12 py-10 max-w-lg w-full shadow-2xl">
                      <p className="text-sm mb-3 font-bold" style={{ color: '#1B3828' }}>
                        {t('caucus_unmod_starting').replace('{name}', committee.caucus.motionLabel ?? (language === 'ar' ? 'حوار حر' : language === 'fr' ? 'Caucus non modéré' : language === 'pt' ? 'Debate não moderado' : language === 'es' ? 'Cáucus no moderado' : 'Unmoderated caucus'))}
                      </p>
                      <h1 className="text-5xl font-black mb-2" style={{ color: '#1B3828' }}>
                        {committee.caucus.motionLabel ?? (language === 'ar' ? 'حوار حر' : language === 'fr' ? 'Caucus non modéré' : language === 'pt' ? 'Debate Não Moderado' : language === 'es' ? 'Cáucus No Moderado' : 'Unmoderated Caucus')}
                      </h1>
                      {committee.caucus.purpose && (
                        <p className="text-[#6A5A4A] text-sm mb-6">{committee.caucus.purpose}</p>
                      )}
                      <div className="flex justify-center gap-8 mb-8">
                        <div className="text-center">
                          <div className="text-2xl font-black text-[#1C1410]">{formatTime(committee.caucus.totalTime)}</div>
                          <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_total_time')}</div>
                        </div>
                        <div className="w-px bg-[#DDD4C0]" />
                        <div className="text-center">
                          {/* Round flag + localized name, never the raw stored string (Oct 2026). */}
                          <div className="flex justify-center min-h-8 items-center">
                            {committee.caucus.proposedBy
                              ? <CaucusProposer proposedBy={committee.caucus.proposedBy} size={28} fontSize={20} hideLabel />
                              : <span className="text-2xl font-black text-[#1C1410]">-</span>}
                          </div>
                          <div className="text-xs text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] mt-1">{t('caucus_proposed_by')}</div>
                        </div>
                      </div>
                      <div className="flex items-center justify-center gap-2 text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] text-sm">
                        <div className="w-4 h-4 border-2 border-[#1B3828] border-t-transparent rounded-full animate-spin" />
                        <span>{t('caucus_loading')}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <UnmoderatedCaucusView committee={committee} setCommittee={setCommittee} isViewOnly={isViewOnly} gavelCue={gavelCue} />
                )
              )}

{committee.phase === 'voting' && (
                <VotingInProgressCard committee={committee} isViewOnly={isViewOnly} chairName={myChairName} />
              )}

{showSpeakersListView && (
                <>
                {/* Three-zone flex column: queue locked top, centre shrinks, buttons locked above bottom bar */}
                <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
                  {/* The floating "GSL" caption is gone: the strip's marker says
                      "General Speaker's List" in full, with the topic beneath (owner). */}
                  {isViewOnly ? (
                    /* A Commenter reads the floor as one ROW: the delegation on the floor big
                       on the inline-start side, the queue beside it (owner, 17 Sep 2026). No
                       strip, no clock, no controls — half the height, so the comment dock
                       underneath gets the room it needs. See CommenterFloor.tsx. */
                    <CommenterFloor
                      header={gslStripHeader}
                      floorCountry={gslFloor?.country ?? null}
                      floorLabel={gslFloor ? (committee.currentSpeaker ? t('view_is_speaking') : t('gsl_on_deck')) : null}
                      upcoming={committee.speakersList.filter((s) => s.delegateId !== gslFloor?.delegateId)}
                      formatName={(c) => getCountryDisplayName(c, language)}
                      // The speaker's time from the persisted anchor (CommenterClock). On deck:
                      // the speaking time Start will give them, not running.
                      clock={gslFloor && !sessionEnded ? (
                        <CommenterClock
                          base={committee.currentSpeaker ? speakerAnchor.base : onDeckBase}
                          startedAt={committee.currentSpeaker ? speakerAnchor.startedAt : null}
                          showPaused={!!committee.currentSpeaker}
                          gavelAt={clampGavelSeconds(committee.dbSettings?.gavelSoundAtSeconds)}
                          onPress={commenterLock?.onAttempt}
                          pressTitle={commenterLock?.reason}
                        />
                      ) : null}
                      emptyHint={<p className="text-center text-sm font-semibold" style={{ color: '#6A5A4A' }}>{t('gsl_no_speakers_queued')}</p>}
                    />
                  ) : gslFloor ? (
                    <>
                      {/* ZONE 1 — mode marker + queue locked at top */}
                      <div className="shrink-0">
                        <DraggableSpeakersQueue
                          list={gslDisplayList}
                          header={gslStripHeader}
                          currentSpeakerDelegateId={committee.currentSpeaker?.delegateId ?? null}
                          onDeckDelegateId={onDeck?.delegateId ?? null}
                          onReorder={isViewOnly ? undefined : (newList) => handleReorderSpeakersList(newList.filter((s) => s.delegateId !== committee.currentSpeaker?.delegateId))}
                          onRemove={isViewOnly ? undefined : handleRemoveFromSpeakersList}
                          onRemoveCurrent={isViewOnly || sessionEnded || !committee.currentSpeaker ? undefined : () => handleRemoveCurrentSpeaker()}
                        />
                      </div>
                      {/* ZONE 2 — Flag + name + timer + progress: compresses as viewport shrinks */}
                      {/* Sized to fit like the caucus floor (FLOOR_ZONE_STYLE); full size when there is room. */}
                      <div className="flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center px-4 py-1" style={FLOOR_ZONE_STYLE}>
                        <SeatCircleFlag
                          country={gslFloor.country}
                          size={FLOOR_FLAG_PX}
                          decorative
                          loading="eager"
                          className="floor-emblem-anchor"
                          style={{ boxShadow: FLOOR_FLAG_SHADOW, ...FLOOR_FLAG_FIT }}
                        />
                        <h1 className="font-black text-[#1C1410] text-center" style={{ fontSize: FLOOR_NAME_REM, margin: '8px 0', lineHeight: 1.1 }}><FloorSeatName name={getCountryDisplayName(gslFloor.country, language)} /></h1>
                        {isViewOnly ? (
                          <div className="font-bold text-[#6A5A4A] text-center" style={{ fontSize: '1.5rem', marginBottom: '8px' }}>
                            {committee.currentSpeaker ? t('view_is_speaking') : t('gsl_on_deck')}
                          </div>
                        ) : (
                          <>
                            <SpeakerClock
                              tutorial="timer"
                              running={timerRunning}
                              onToggle={!sessionEnded ? handleGslToggleTimer : undefined}
                              blockedReason={gslStartBlockedReason}
                              className={`font-black font-mono tabular-nums ${committee.currentSpeaker && speakerTimeRemaining <= 10 ? 'text-[#B8844A]' : 'text-[#1C1410]'}`}
                              style={{ fontSize: FLOOR_CLOCK_FONT, marginBottom: '4px', lineHeight: 1.15 }}
                            >
                              {/* On deck nothing is seated, so the clock the row still holds may
                                  belong to the last turn: show the slot Start will give them. */}
                              {formatTime(committee.currentSpeaker ? speakerTimeRemaining : onDeckBase + onDeckGrantSecs)}
                              {(committee.currentSpeaker ? extraTimeAdded : onDeckGrantSecs > 0) && <span className="text-base ms-2 font-normal text-[#1C1410]">{t('gsl_plus_time')}</span>}
                            </SpeakerClock>
                          </>
                        )}
                      </div>
                      {/* ZONE 3 — Action buttons locked just above bottom bar */}
                      {gslControls}
                    </>
                  ) : (
                    /* Nobody on the list at all. The shouty "No Current Speaker" heading is
                       gone (owner): the marker says where the room is, and the bar below says
                       what to do. The speaker buttons stay put so nothing jumps. */
                    <>
                    <div className="shrink-0">
                      <DraggableSpeakersQueue list={[]} header={gslStripHeader} />
                    </div>
                    <div className="flex-1 flex flex-col items-center justify-center w-full text-center px-4">
                      <p className="text-center text-sm font-semibold" style={{ color: '#6A5A4A' }}>{t('gsl_add_call_first')}</p>
                    </div>
                    {/* Nobody on the list: Start, Next and Add time wait here, unavailable,
                        each saying why. The first delegation added goes straight on deck. */}
                    {gslControls}
                    </>
                  )}
                </div>
                {!sessionEnded && !isViewOnly && (
                // FloorBarExtent publishes this bar's height: the collapsed sidebar column
                // continues its ground under itself so the bar runs the full page width.
                <FloorBarExtent className="border-t border-[#DDD4C0] px-[22px] py-3 shrink-0" style={{ backgroundColor: 'rgba(246,241,233,0.9)' }}>
                  {belowQuorum && (
                    <p className="text-xs text-[#8B2020] text-center pb-2 inline-flex w-full items-center justify-center gap-1.5">
                      <AlertTriangle size={14} strokeWidth={1.5} aria-hidden className="shrink-0" />
                      <span>{t('gsl_below_quorum_line', { n: Math.ceil(quorumFraction * totalCount) })}</span>
                    </p>
                  )}
                  {/* ONE row under the Start / Next controls (owner, 16 Sep 2026): the add
                      control runs the width of the floor, the speaking-time presets sit
                      beside it instead of on their own line above. */}
                  {!isViewOnly && (
                  <div className="flex items-center gap-3" data-tutorial="speakers-bottom-bar">
                    <div className="flex-1 min-w-0">
                      <AddSpeakerInput committee={committee} onAdd={belowQuorum ? () => {} : handleAddToSpeakersList} showAbsent={!belowQuorum} />
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[color:color-mix(in_srgb,var(--gv-on-surface)_72%,var(--gv-surface))] shrink-0 me-0.5">{t('gsl_time')}</span>
                      {[45, 60, 75, 90].map((preset) => (
                        <button key={preset} onClick={() => handleSetSpeakerTimeLimit(preset)} title={t('gsl_time_preset_title').replace('{n}', String(preset))}
                          className={`gv-lift h-10 min-w-[3.125rem] px-2 rounded-[10px] text-[13px] font-black tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] ${speakerTimeLimit === preset ? 'bg-[#1B3828] text-[#EED98A]' : 'bg-[#E4DCC8] text-[#5A4E3E] hover:bg-[#D8CDB4] hover:text-[#1B3828]'}`}>
                          {preset}s
                        </button>
                      ))}
                      <input type="number" value={speakerTimeLimitInput}
                        aria-label={t('gsl_time_custom')}
                        onChange={(e) => setSpeakerTimeLimitInput(e.target.value)}
                        onBlur={() => {
                          const val = parseInt(speakerTimeLimitInput);
                          if (!isNaN(val) && val > 0) handleSetSpeakerTimeLimit(val);
                          else setSpeakerTimeLimitInput(String(speakerTimeLimit));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = parseInt(speakerTimeLimitInput);
                            if (!isNaN(val) && val > 0) handleSetSpeakerTimeLimit(val);
                            else setSpeakerTimeLimitInput(String(speakerTimeLimit));
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        style={{ MozAppearance: 'textfield' } as React.CSSProperties}
                        className="w-16 h-10 bg-[#FAF8F3] border border-[#DDD4C0] focus:border-[#1B3828] rounded-[10px] px-2 text-[#1C1410] text-[13px] font-bold tabular-nums text-center transition-colors focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                    </div>
                  </div>
                  )}
                </FloorBarExtent>
                )}
                </>
              )}
              {/* Commenter live comment dock — docked under the timer, beside (never over) the
                  roll-call sidebar. Commenters ONLY: the Moderator is running the room and does
                  not comment. Do not add a Moderator affordance for this without being asked. */}
              {/* currentCountry uses liveCaucus, NOT committee.caucus: a leftover caucus JSONB
                  (suspend/end-debate never nulls it, and the two writes that end a caucus land as
                  separate realtime rows) would otherwise name the old caucus speaker as the one
                  holding the floor while the committee is already back on the GSL. */}
              {/* A REAL Commenter only: another chair's name holds the gavel. A device that is
                  view-only because the SAME name holds the gavel on another device (or a page
                  with no ?chairName=) is not a Commenter, and would write notes under the
                  Moderator's own name. */}
              {isViewOnly && !!myChairName && !gavelRoleOf(committee).nameHolds && (
                <FeedbackLogPanel
                  committee={committee}
                  chairName={myChairName || committee.chairNames[0] || 'Chair'}
                  currentCountry={dockFloorCountry}
                  feedbackVersion={feedbackVersion}
                />
              )}
            </main>
          </>
        )}
      </div>
      )}
      {showRollCallDialog && !isPreSession && !sessionEnded && (
        <RollCallDialog
          committee={committee}
          onClose={() => setShowRollCallDialog(false)}
          onStatusChange={handleStatusChange}
          onCycleStatus={handleCycleStatus}
          onJoinRequestResolved={handleJoinRequestResolved}
          onRemoveDelegate={isViewOnly || sessionEnded ? undefined : handleDelegateRemove}
          isViewOnly={isViewOnly}
          isReadOnly={sessionEnded}
          onCommenterAttempt={isCommenter ? notifyCommenter : undefined}
        />
      )}
      {showMotions && !isPreSession && !sessionEnded && (
        <MotionsModal
          committee={committee}
          onClose={() => setShowMotions(false)}
          onCommitteeUpdate={(updater) => updateLocal(setCommittee, updater, true)}
          belowQuorum={belowQuorum}
          isViewOnly={isViewOnly}
          onCommenterAttempt={isCommenter ? notifyCommenter : undefined}
          floorClock={() => ({
            base: speakerAnchorRef.current.base,
            startedAt: speakerAnchorRef.current.startedAt,
            extraSecs: extraTimeAddedSecsRef.current,
          })}
        />
      )}
      {/* "N other motions fell" + Undo, a failed motion save, a blocked proposer. Lives
          outside MotionsModal so it survives the modal closing (M-1, M-2). */}
      {committee && !isViewOnly && <MotionFlightNotice committeeId={committee.id} closed={!!committee.suspendedAt || !!committee.endedAt} />}
      {showDocuments && !isPreSession && !sessionEnded && (
        <DocumentsModal
          committee={committee}
          onClose={() => setShowDocuments(false)}
          onIntroChange={setDocIntroActive}
          feedbackVersion={feedbackVersion}
          onCommitteeUpdate={(updater) => updateLocal(setCommittee, updater, true)}
          isViewOnly={isViewOnly}
          // Carried into /voting/[code] so its "Back to Session" can hand the identity
          // back here — ?chairName= is the only thing that identifies a chair.
          chairName={myChairName}
        />
      )}
      {showSettings && (
        <SettingsPanel
          committee={committee}
          myChairName={myChairName}
          isViewOnly={isViewOnly}
          onlineChairs={onlineChairs}
          onClose={() => setShowSettings(false)}
        />
      )}
      {showScoreboard && (
        <ScoreboardPanel
          committee={committee}
          onClose={() => setShowScoreboard(false)}
          feedbackVersion={feedbackVersion}
          isViewOnly={isViewOnly}
          chairName={myChairName}
        />
      )}
      {/* EXTRA TIME OVERLAY: a movable panel (src/components/DraggablePopover.tsx), Portal +
          fixed, dragged by its handle, position remembered for this tab.
          16 Sep 2026 (owner): deep blue, the clock icon in the header AND on the button that
          grants the time, and it opens ABOVE the Add time button instead of over it. It sits
          BELOW every dialog (DraggablePopover's z-40 vs the dialogs' z-50 and up) and never
          moves when one opens. */}
      {!sessionEnded && !isViewOnly && openPopovers.extraTime && (
        <DraggablePopover
          id="add-time"
          slot="upper"
          anchor="add-time"
          accent={POPOVER_TONES.time.accent}
          tone={POPOVER_TONES.time}
          className="w-72"
          handleLabel={t('popover_drag_handle')}
          closeLabel={t('popover_close')}
          onClose={() => setPopover('extraTime', false)}
          title={
            <span className="inline-flex items-center gap-2 text-sm font-bold">
              <ClockPlus size={16} strokeWidth={2.6} aria-hidden className="shrink-0" />
              {t('gsl_add_time_title')}
            </span>
          }
        >
            <div className="flex gap-2 mb-2">
              {[15, 30, 60].map((s) => (
                <button key={s} onClick={() => { handleAddExtraTime(s); }} disabled={!addTimeHasTarget}
                  style={{ backgroundColor: POPOVER_TONES.time.chip, color: POPOVER_TONES.time.ink }}
                  className="flex-1 py-2 text-xs rounded-lg font-black transition-transform gv-lift disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-95 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57]">
                  +{s}s
                </button>
              ))}
            </div>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                value={extraTimeSecs}
                onChange={(e) => setExtraTimeSecs(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { const n = parseInt(extraTimeSecs); if (n > 0) { handleAddExtraTime(n); } } }}
                placeholder={language === 'ar' ? 'ثوانٍ مخصصة...' : language === 'fr' ? 'Sec. personnalisées...' : language === 'pt' ? 'Segundos personalizados...' : language === 'es' ? 'Tiempo personalizado...' : 'Custom sec...'}
                style={{ MozAppearance: 'textfield', color: POPOVER_TONES.time.ink } as React.CSSProperties}
                className="flex-1 min-w-0 bg-white/70 border border-[#0E3A57]/25 rounded-lg px-2 py-2 text-xs font-semibold placeholder-[#0A3350]/55 focus:outline-none focus:border-[#0E3A57] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                onClick={() => { const n = parseInt(extraTimeSecs); if (n > 0) { handleAddExtraTime(n); } }}
                disabled={!addTimeHasTarget || !extraTimeSecs || parseInt(extraTimeSecs) <= 0}
                style={{ backgroundColor: POPOVER_TONES.time.btn, color: POPOVER_TONES.time.btnFg }}
                className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 text-xs rounded-lg font-black transition-transform gv-lift disabled:opacity-40 hover:brightness-110 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57] focus-visible:ring-offset-2">
                <ClockPlus size={15} strokeWidth={2.6} aria-hidden className="shrink-0" />
                {t('gsl_add_time_btn')}
              </button>
            </div>
        </DraggablePopover>
      )}
      {/* Exactly ONE per surface — this host owns the interval that advances every
          notification's TTL, so a second mount would halve every countdown. */}
      {agenda.picker}
      {/* One-time Gavelling Conferences invitation: standalone rooms, Moderator only, a plain
          unmoderated caucus that has run 3 minutes (ConferencePromoDialog.tsx). */}
      <ConferencePromoDialog
        code={committee.code}
        caucus={committee.caucus}
        eligible={!isViewOnly && committee.sessionOrigin !== 'conference'
          && committee.phase === 'unmoderated-caucus' && !!committee.caucus && !committee.caucus.isConsultation
          && !unmodLoading && !sessionSuspended && !sessionEnded && !committee.suspendedAt && !committee.endedAt}
        blocked={showMotions || showDocuments || showSettings || showScoreboard || showChat || showTutorial || !!codePresenterOrigin}
      />
      {settingsSync.notice}
      <NotificationStack extras={broadcastExtras} topPx={(topBarTwoRows ? TOP_BAR_ROW_PX * 2 : TOP_BAR_ROW_PX) + 14 + 8} />
      {showTutorial && committee && (
        <TutorialOverlay
          committee={committee}
          onEnd={() => setShowTutorial(false)}
        />
      )}
      {/* YIELD (Oct 2026): GSL only, Moderator only. src/components/YieldPopover.tsx. */}
      {!isViewOnly && !sessionEnded && openPopovers.yield && (
        <YieldPopover
          yielder={committee.phase === 'speakers-list' ? (committee.currentSpeaker?.country ?? null) : null}
          remaining={speakerTimeRemaining}
          nextCountry={committee.speakersList[0]?.country ?? null}
          canYield={canYieldNow()}
          onYieldToNext={handleYieldToNext}
          onYieldToOther={handleYieldToOther}
          renderCountryInput={(value, onChange) => (
            <RtrCountryInput
              committee={{ ...committee, delegates: committee.delegates.filter((d) => d.country !== committee.currentSpeaker?.country) }}
              value={value}
              onChange={onChange}
            />
          )}
          gavelCue={gavelCue}
          onClose={() => setPopover('yield', false)}
        />
      )}
      {/* RTR OVERLAY: a movable panel through Portal (DraggablePopover), completely outside
          document flow, so it never affects the layout of the floor.
          16 Sep 2026 (owner): a soft warm orange, the reply icon in the header AND on Grant,
          opens above its button, and sits BELOW every dialog (Settings, Motions, Documents,
          Chat, Scoreboard...) without moving. */}
      {!isViewOnly && openPopovers.rightToReply && (
        <DraggablePopover
          id="right-of-reply"
          slot="lower"
          anchor="rtr"
          accent={POPOVER_TONES.reply.accent}
          tone={POPOVER_TONES.reply}
          className="w-72"
          handleLabel={t('popover_drag_handle')}
          closeLabel={t('popover_close')}
          onClose={() => {
            setPopover('rightToReply', false);
            setRtrOpen(false);
            setRtrTimerActive(false);
            setRtrCountry('');
            setRtrTimeRemaining(rtrSeconds);
          }}
          title={
            <span className="inline-flex items-center gap-2 text-sm font-bold">
              <MessageSquareReply size={16} strokeWidth={2.6} aria-hidden className="shrink-0" />
              {t('gsl_right_to_reply_popover')}
            </span>
          }
        >
            {!rtrOpen ? (
              // ── Setup view ────────────────────────────────────
              <>
                <RtrCountryInput
                  committee={committee}
                  value={rtrCountry}
                  onChange={(v) => setRtrCountry(v)}
                />
                <div className="flex gap-2 mt-2 mb-2">
                  {[15, 30, 60].map((s) => (
                    <button
                      key={s}
                      onClick={() => setRtrSeconds(s)}
                      aria-pressed={rtrSeconds === s}
                      style={rtrSeconds === s
                        ? { backgroundColor: POPOVER_TONES.reply.chipOn, color: POPOVER_TONES.reply.headerFg }
                        : { backgroundColor: POPOVER_TONES.reply.chip, color: POPOVER_TONES.reply.ink }}
                      className="gv-lift flex-1 py-2 rounded-lg text-xs font-black tabular-nums transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AD4F18]"
                    >
                      {s}s
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    if (!rtrCountry) return;
                    logEvent(committee.id, { country: rtrCountry, type: 'right-of-reply', sourceId: 'rightOfReply' }, committee.code, committee.dbChairJoinSuffix ?? undefined);
                    setRtrTimeRemaining(rtrSeconds);
                    setRtrTimerActive(false);
                    setRtrOpen(true);
                  }}
                  disabled={!rtrCountry}
                  style={{ backgroundColor: POPOVER_TONES.reply.btn, color: POPOVER_TONES.reply.btnFg }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 disabled:opacity-40 disabled:cursor-not-allowed text-xs rounded-lg font-black transition-transform gv-lift hover:brightness-95 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AD4F18] focus-visible:ring-offset-2"
                >
                  <MessageSquareReply size={15} strokeWidth={2.6} aria-hidden className="shrink-0" />
                  {t('gsl_grant')}
                </button>
              </>
            ) : (
              // ── Active timer view ──────────────────────────────
              <>
                <div className="flex items-center gap-2 mb-3 px-1">
                  <SeatCircleFlag country={rtrCountry} size={24} decorative fallback="initials" />
                  <SeatName name={getCountryDisplayName(rtrCountry, language)} max={22} className="text-sm font-bold flex-1" style={{ color: POPOVER_TONES.reply.ink }} />
                </div>
                <div className={`text-5xl font-black font-mono text-center mb-3 tabular-nums ${
                  rtrTimeRemaining <= 5 ? 'text-[#8B2020]' : rtrTimeRemaining <= 10 ? 'text-[#964313]' : 'text-[#5A2A08]'
                }`}>
                  {Math.floor(rtrTimeRemaining / 60)}:{String(rtrTimeRemaining % 60).padStart(2, '0')}
                </div>
                <div className="w-full h-1.5 bg-[#F7CFA2] rounded-full overflow-hidden mb-3">
                  <div
                    className={`h-full rounded-full transition-all ${rtrTimeRemaining / rtrSeconds > 0.5 ? 'bg-[#AD4F18]' : rtrTimeRemaining / rtrSeconds > 0.2 ? 'bg-[#B6871F]' : 'bg-[#B84A3A]'}`}
                    style={{ width: `${(rtrTimeRemaining / rtrSeconds) * 100}%` }}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setRtrTimerActive((r) => !r)}
                    className={`gv-lift flex-1 py-2 rounded-lg font-bold text-xs transition-colors ${
                      rtrTimerActive ? 'bg-[#F2C230] hover:bg-[#E5B21C] text-[#1C1410]' : 'bg-[#2A5A3C] hover:bg-[#3D7A52] text-white'
                    }`}
                  >
                    {rtrTimerActive ? t('rtr_pause') : t('rtr_start')}
                  </button>
                  <button
                    onClick={() => {
                      setRtrTimerActive(false);
                      setRtrOpen(false);
                      setRtrCountry('');
                      setRtrTimeRemaining(rtrSeconds);
                      setPopover('rightToReply', false);
                    }}
                    style={{ backgroundColor: POPOVER_TONES.reply.chip, color: POPOVER_TONES.reply.ink }}
                    className="px-3 py-2 rounded-lg font-bold text-xs transition-transform gv-lift hover:brightness-95 active:scale-[0.97]"
                  >
                    {t('rtr_done')}
                  </button>
                </div>
              </>
            )}
        </DraggablePopover>
      )}
      </div>
    </div>
    </SeatArtProvider>
    </FitToScreen>
  );
}

export default function ChairSession({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<GavelLoader />}>
      <ChairSessionInner params={params} />
    </Suspense>
  );
}
