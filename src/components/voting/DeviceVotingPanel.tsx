'use client';

/**
 * Device voting on the chair's voting screen (src/lib/deviceVoting.ts).
 *
 *  • `DeviceVoteGate`: wraps the roll call before a ballot and draws its Voting bookmark
 *    (owner, 22 Sep 2026: "a separate tab that says Voting with a phone icon; simply one
 *    setting, and it also shows which delegates are still missing to join"): the "Vote on
 *    devices" switch (settings.votingMethod, a key-level patch through the page's
 *    `applyRules`) and, while it is on, which delegations the ballot would freeze hold a live
 *    seat claim (`session_participants`, polled every 5 s), as two lists with round flags.
 *    When a ballot is about to start, Start is blocked while any of them is not joined: the
 *    chair asks them to join or marks them absent (which takes them out of the ballot). Render
 *    prop, so it owns its polling state and the roll call only receives the drawer content and
 *    two flags (blocked, warn).
 *  • `DeviceVotingPanel`: the ballot in progress. Flags of the frozen order with voted / not
 *    voted / not on a device only, never a direction, a big "N of M voted", and Reveal vote
 *    (a confirmation when not everyone has voted). When every delegation has voted it reveals
 *    by itself. Revealed votes go to the page (`onRevealed`), which writes them into vote_state
 *    through the existing ballot path and evaluates the result there.
 *
 *  • Chair-device votes (owner, 3 Dec 2026: "everyone needs to join however if someone can't
 *    vote it can still be done from chair device"): a delegation with no phone can be set to
 *    "Vote from this device" in the gate (and in the ballot). The gate then no longer blocks
 *    on it. Only the id list is persisted (`vote_state.chairVoterIds`); the Moderator's panel
 *    takes each choice and keeps it in localStorage until the reveal (src/lib/deviceVoting.ts,
 *    which also states the honest limit). Counting is phone votes + chair-entered votes.
 *
 * Polling only (the vote tables have no realtime and must not): the status every 2 s while
 * the tab is visible, the joined check every 5 s. No committee state, no updateLocal, no
 * localUpdateTime (AGENTS.md rules 3 to 5).
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Eye, Smartphone, WifiOff } from 'lucide-react';
import Portal from '@/components/Portal';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { useT, useLanguage } from '@/contexts/LanguageContext';
import { getCountryDisplayName } from '@/lib/countries';
import SeatName from '@/components/SeatName';
import { getSessionParticipants } from '@/lib/sessionParticipants';
import {
  getDeviceVoteStatus, revealDeviceVotes, joinedSeatsFrom, loadChairDeviceVotes, saveChairDeviceVotes, mayAbstainOnDevice,
  type DeviceVoteStatus, type VotingMethod,
} from '@/lib/deviceVoting';
import type { DelegateVote, FrozenSeat, VoteChoice } from '@/lib/voteState';
import type { Delegate } from '@/lib/types';

const FOREST = '#1B3828';
const GOLD = '#EED98A';
const INK = '#1C1410';
const INK_SOFT = '#6A5A4A';
const RED = '#8B2020';

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible');
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return visible;
}

// ── The gate before a device ballot ──────────────────────────────────────────
type JoinCheck = { state: 'checking' } | { state: 'error' } | { state: 'ready'; joined: Map<string, { active: boolean }> };

/** What the roll call's Voting bookmark needs from the gate. */
export interface DeviceVoteGateView {
  /** The drawer content: the one switch, then (on devices) who has joined and who is missing. */
  panel: ReactNode;
  /** Start voting is not allowed yet: a delegation of this ballot is neither joined on a device nor
   *  set to vote from the chair device. */
  blocked: boolean;
  /** Something needs the chair's eye (the ribbon's red dot): missing delegations or a failed check. */
  warn: boolean;
  /** The delegations (ids) the ballot should freeze as voted from the chair device: set to it AND
   *  still without a phone right now (one that joined meanwhile votes on its own phone). */
  chairVoters: string[];
}

export function DeviceVoteGate({ code, chairSuffix, method, onMethodChange, seats, starting, readOnly, chairVoterIds, onChairVoterChange, children }: {
  code: string;
  chairSuffix?: string | null;
  method: VotingMethod;
  onMethodChange: (next: VotingMethod) => void;
  /** The delegations the ballot would freeze right now (non-observer, not absent). */
  seats: Delegate[];
  /** A ballot is about to start (the roll call opened for a paper), not a roll call on its own.
   *  Only then does a missing delegation block; the list is shown either way. */
  starting: boolean;
  readOnly?: boolean;
  /** Delegations (ids) the Moderator will vote for from this device because they have no phone. */
  chairVoterIds: string[];
  onChairVoterChange: (id: string, on: boolean) => void;
  children: (view: DeviceVoteGateView) => ReactNode;
}) {
  const t = useT();
  const { language } = useLanguage();
  const visible = usePageVisible();
  const [check, setCheck] = useState<JoinCheck>({ state: 'checking' });
  const [tick, setTick] = useState(0);
  const device = method === 'device';

  useEffect(() => {
    if (!device || !visible) return;
    let cancelled = false;
    const run = async () => {
      const p = await getSessionParticipants(code, chairSuffix);
      if (cancelled) return;
      if (!p) { setCheck((prev) => (prev.state === 'ready' ? prev : { state: 'error' })); return; }
      setCheck({ state: 'ready', joined: joinedSeatsFrom(p.seats) });
    };
    void run();
    const timer = setInterval(run, 5000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [device, visible, code, chairSuffix, tick]);

  // Derived against the CURRENT seats on every render: a delegation marked absent (or made an
  // observer) leaves the list at once, and one marked present or no longer an observer is
  // checked against the last poll at once, never waved through until the next one.
  const keyOf = (d: Delegate) => d.country.trim().toLowerCase();
  const joinedSeats = check.state === 'ready' ? seats.filter((d) => check.joined.has(keyOf(d))) : [];
  const notJoined = check.state === 'ready' ? seats.filter((d) => !check.joined.has(keyOf(d))) : [];
  // A delegation set to vote from the chair device is no longer "missing": it is listed on its own.
  const chairSet = new Set(chairVoterIds);
  const missing = notJoined.filter((d) => !chairSet.has(d.id));
  const byChair = notJoined.filter((d) => chairSet.has(d.id));
  const idle = check.state === 'ready' ? seats.filter((d) => check.joined.get(keyOf(d))?.active === false) : [];
  const blocked = device && starting && (check.state !== 'ready' || missing.length > 0);
  const warn = device && (check.state === 'error' || missing.length > 0);
  const names = (list: Delegate[]) => list.map((d) => getCountryDisplayName(d.country, language)).join(language === 'ar' ? '، ' : ', ');

  const seatRow = (d: Delegate, state: 'joined' | 'idle' | 'missing' | 'chair') => (
    <li key={d.id} className="flex items-center gap-3 min-h-12 rounded-2xl ps-2 pe-3"
      style={{ backgroundColor: state === 'missing' ? 'rgba(139,32,32,0.07)' : 'rgba(27,56,40,0.05)' }}>
      <SeatCircleFlag country={d.country} size={34} decorative fallback="initials" />
      <SeatName name={getCountryDisplayName(d.country, language)} max={22} className="flex-1 min-w-0 leading-tight text-[15px] font-semibold" style={{ color: INK }} />
      {state === 'missing' && (
        <>
          {!readOnly && (
            <button type="button" onClick={() => onChairVoterChange(d.id, true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.96] transition-transform motion-reduce:transition-none"
              style={{ backgroundColor: FOREST, color: GOLD }}>
              {t('device_chair_vote_btn')}
            </button>
          )}
          <WifiOff size={17} strokeWidth={2.3} aria-hidden style={{ color: RED }} />
        </>
      )}
      {state === 'chair' && (
        <>
          {!readOnly && (
            <button type="button" onClick={() => onChairVoterChange(d.id, false)}
              className="text-[12.5px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded">
              {t('device_chair_undo')}
            </button>
          )}
          <Smartphone size={17} strokeWidth={2.3} aria-hidden style={{ color: '#2A5A3C' }} />
        </>
      )}
      {(state === 'joined' || state === 'idle') && <Check size={17} strokeWidth={2.6} aria-hidden style={{ color: state === 'idle' ? '#8A6A10' : '#2A5A3C' }} />}
    </li>
  );

  const panel = (
    <div>
      <div className="flex items-center gap-3 min-h-14">
        <span id="gv-device-vote-label" className="flex-1 min-w-0 text-[15px] font-semibold leading-snug" style={{ color: INK }}>
          {t('voting_method_label')}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={device}
          aria-labelledby="gv-device-vote-label"
          aria-describedby="gv-device-vote-hint"
          disabled={readOnly}
          onClick={() => onMethodChange(device ? 'rollcall' : 'device')}
          className="relative shrink-0 w-12 h-7 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] transition-[background-color] duration-200 motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ backgroundColor: device ? '#3D7A52' : 'rgba(27,56,40,0.18)' }}
        >
          <span
            className="absolute top-1 start-1 w-5 h-5 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none"
            style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.3)', transform: device ? `translateX(${language === 'ar' ? -20 : 20}px)` : 'translateX(0)' }}
          />
        </button>
      </div>
      <p id="gv-device-vote-hint" className="text-[13px] leading-snug [text-wrap:pretty]" style={{ color: INK_SOFT }}>{t('voting_method_hint')}</p>

      {device && (
        <div className="mt-5 pt-5" style={{ boxShadow: 'inset 0 1px 0 rgba(27,56,40,0.10)' }}>
          <div role="status" aria-live="polite"
            className="text-[14px] font-medium leading-snug rounded-2xl px-4 py-3 [text-wrap:pretty]"
            style={{
              backgroundColor: check.state === 'ready' && missing.length === 0 ? 'rgba(27,56,40,0.06)' : check.state === 'checking' ? 'rgba(27,56,40,0.04)' : 'rgba(139,32,32,0.08)',
              color: check.state === 'ready' && missing.length === 0 ? INK_SOFT : check.state === 'checking' ? INK_SOFT : RED,
            }}>
            {check.state === 'checking' && t('device_join_checking')}
            {check.state === 'error' && t('device_join_error')}
            {check.state === 'ready' && (missing.length > 0
              ? t('device_join_missing', { names: names(missing) })
              : byChair.length > 0
                ? t('device_chair_all', { names: names(byChair) })
                : t('device_join_all', { n: seats.length }))}
            {check.state === 'ready' && idle.length > 0 && (
              <span className="block mt-1" style={{ color: '#8A6A10' }}>{t('device_join_idle', { names: names(idle) })}</span>
            )}
            {check.state !== 'checking' && (check.state === 'error' || missing.length > 0) && (
              <button type="button" onClick={() => { setCheck({ state: 'checking' }); setTick((n) => n + 1); }}
                className="block mt-1.5 text-[13px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded">
                {t('device_join_retry')}
              </button>
            )}
          </div>
          {check.state === 'ready' && missing.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-[13px] font-bold" style={{ color: RED }}>{t('device_join_missing_heading', { n: missing.length })}</h3>
              <ul className="grid gap-1.5">{missing.map((d) => seatRow(d, 'missing'))}</ul>
            </>
          )}
          {check.state === 'ready' && byChair.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-[13px] font-bold" style={{ color: INK_SOFT }}>{t('device_chair_heading', { n: byChair.length })}</h3>
              <ul className="grid gap-1.5">{byChair.map((d) => seatRow(d, 'chair'))}</ul>
            </>
          )}
          {check.state === 'ready' && joinedSeats.length > 0 && (
            <>
              <h3 className="mt-5 mb-2 text-[13px] font-bold" style={{ color: INK_SOFT }}>{t('device_join_joined_heading', { n: joinedSeats.length })}</h3>
              <ul className="grid gap-1.5">{joinedSeats.map((d) => seatRow(d, idle.includes(d) ? 'idle' : 'joined'))}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
  return <>{children({ panel, blocked, warn, chairVoters: device ? byChair.map((d) => d.id) : [] })}</>;
}

// ── The ballot in progress ───────────────────────────────────────────────────
export function DeviceVotingPanel({ code, chairSuffix, documentId, ballotId, seats, order, isViewOnly, headName, chairVoterIds, allowRights, allowAbstentions, onChairVoterIdsChange, onCount, onRevealed }: {
  code: string;
  chairSuffix?: string | null;
  documentId: string;
  /** vote_state.startedAt: the ballot these counts belong to. */
  ballotId: string;
  /** The frozen order, resolved to live rows. */
  seats: Delegate[];
  /** The frozen order as stored (seat status when the ballot opened: who may abstain). */
  order: FrozenSeat[];
  isViewOnly: boolean;
  headName: string | null;
  /** vote_state.chairVoterIds: delegations the Moderator votes for from this device. */
  chairVoterIds: string[];
  allowRights: boolean;
  allowAbstentions: boolean;
  /** Moderator only: the next full list of chair-voted delegations (the page writes it with one updateVote). */
  onChairVoterIdsChange?: (ids: string[]) => void;
  onCount?: (cast: number, total: number) => void;
  /** Moderator only: every phone choice, once revealed, and the choices entered on this device
   *  for the delegations in `chairVoterIds`. The page merges them (a phone vote wins) and
   *  writes them into vote_state. */
  onRevealed: (votes: DelegateVote[], chairVotes: DelegateVote[]) => void;
}) {
  const t = useT();
  const { language } = useLanguage();
  const visible = usePageVisible();
  const [status, setStatus] = useState<DeviceVoteStatus | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealFailed, setRevealFailed] = useState(false);
  // Choices entered here for the chair-voted delegations. Local to the Moderator's device on
  // purpose (see src/lib/deviceVoting.ts): never in vote_state before the reveal.
  const [chairChoices, setChairChoices] = useState<Record<string, VoteChoice>>(() => (isViewOnly ? {} : loadChairDeviceVotes(code, documentId, ballotId)));
  const chairChoicesRef = useRef(chairChoices);
  // The gavel moved to or from this device mid-ballot: re-read what this device holds (a
  // Commenter holds nothing and never shows or counts any).
  // Adjusted during render (not in an effect) when the device's role or the ballot changes.
  const chairChoicesKey = `${isViewOnly ? 'c' : 'm'}|${code}|${documentId}|${ballotId}`;
  const [chairChoicesFor, setChairChoicesFor] = useState(chairChoicesKey);
  if (chairChoicesFor !== chairChoicesKey) {
    setChairChoicesFor(chairChoicesKey);
    setChairChoices(isViewOnly ? {} : loadChairDeviceVotes(code, documentId, ballotId));
  }
  useEffect(() => { chairChoicesRef.current = chairChoices; }, [chairChoices]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const revealedBallotRef = useRef<string | null>(null);
  const revealBtnRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const revealingRef = useRef(false);
  useEffect(() => { revealingRef.current = revealing; });
  const onRevealedRef = useRef(onRevealed);
  const onCountRef = useRef(onCount);
  useEffect(() => { onRevealedRef.current = onRevealed; onCountRef.current = onCount; });

  const chairSet = new Set(chairVoterIds);
  // Only entries of delegations still on the chair list count (a removed one is forgotten).
  const chairEntered = (id: string) => !isViewOnly && chairSet.has(id) && !!chairChoices[id];
  const chairVotesNow = (): DelegateVote[] => seats
    .filter((d) => chairEntered(d.id))
    .map((d) => ({ delegateId: d.id, country: d.country, choice: chairChoices[d.id] }));
  const chairVotesRef = useRef(chairVotesNow);
  useEffect(() => { chairVotesRef.current = chairVotesNow; });

  const setChairChoice = (id: string, choice: VoteChoice | null) => {
    if (isViewOnly) return;
    const next = { ...chairChoicesRef.current };
    if (choice) next[id] = choice; else delete next[id];
    chairChoicesRef.current = next;
    saveChairDeviceVotes(code, documentId, ballotId, next);
    setChairChoices(next);
    setEditingId(null);
  };
  const setChairVoter = (id: string, on: boolean) => {
    if (isViewOnly || !onChairVoterIdsChange) return;
    const next = on ? Array.from(new Set([...chairVoterIds, id])) : chairVoterIds.filter((x) => x !== id);
    if (!on) setChairChoice(id, null);
    onChairVoterIdsChange(next);
  };

  const reveal = async (force: boolean) => {
    if (isViewOnly || revealedBallotRef.current === ballotId) return;
    setRevealing(true);
    setRevealFailed(false);
    const r = await revealDeviceVotes(code, documentId, chairSuffix, force);
    setRevealing(false);
    if (r.ok) {
      if (r.ballot !== ballotId || revealedBallotRef.current === ballotId) return;
      revealedBallotRef.current = ballotId;
      setConfirmOpen(false);
      onRevealedRef.current(r.votes, chairVotesRef.current());
      return;
    }
    // 'incomplete' on an automatic reveal means a vote was withdrawn meanwhile: keep waiting.
    if (r.reason !== 'incomplete' || force) setRevealFailed(true);
  };
  const revealRef = useRef(reveal);
  useEffect(() => { revealRef.current = reveal; });

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let inFlight = false;
    const run = async () => {
      if (inFlight) return;
      inFlight = true;
      const s = await getDeviceVoteStatus(code, documentId, chairSuffix);
      inFlight = false;
      if (cancelled) return;
      if (!s || s.ballot !== ballotId) { setReadFailed(!s); return; }
      setReadFailed(false);
      setStatus(s);
    };
    void run();
    const timer = setInterval(run, 2000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [visible, code, documentId, chairSuffix, ballotId]);

  const byId = new Map((status?.seats ?? []).map((s) => [s.id, s]));
  const total = status?.total ?? seats.length;
  // Phone votes (the server's count) + the delegations voted for from this device that have
  // no phone vote (a phone vote wins at the reveal, so it is never counted twice).
  const chairOnly = seats.filter((d) => chairEntered(d.id) && byId.get(d.id)?.voted !== true).length;
  const phoneCast = status?.cast ?? 0;
  const cast = phoneCast + chairOnly;
  const notVoted = Math.max(0, total - cast);
  // The phone part alone is short only because of chair-voted delegations: the reveal is forced.
  const phoneShort = !!status && status.cast < status.total;

  // Header progress, and the automatic reveal: everyone has voted (phones + this device), or the
  // ballot was already revealed (a reload mid-reveal). Reveal is idempotent and the Moderator's
  // alone; it runs again on every status read until it lands.
  useEffect(() => {
    if (!status) return;
    onCountRef.current?.(cast, total);
    if (isViewOnly || revealedBallotRef.current === ballotId || revealingRef.current) return;
    if (status.revealed || (total > 0 && cast >= total)) void revealRef.current(status.revealed || phoneShort);
  }, [status, cast, total, phoneShort, isViewOnly, ballotId]);

  // The reveal confirmation is modal: Tab stays inside it, Escape closes it wherever focus is
  // (capture phase, so no page-level Escape handler sees it), and focus goes back to Reveal.
  useEffect(() => {
    if (!confirmOpen) return;
    const opener = revealBtnRef.current;
    const onKey = (e: KeyboardEvent) => {
      const root = confirmRef.current;
      if (!root) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!revealingRef.current) setConfirmOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'));
      const active = document.activeElement;
      if (focusables.length === 0) { e.preventDefault(); root.focus({ preventScroll: true }); return; }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!(active instanceof Node) || !root.contains(active)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
      if (e.shiftKey && (active === first || active === root)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (opener && opener.isConnected && !opener.disabled) opener.focus({ preventScroll: true });
    };
  }, [confirmOpen]);

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center px-8 pt-6 pb-8 gap-6">
      <div className="text-center shrink-0">
        <p className="text-[15px] font-semibold" style={{ color: INK_SOFT }}>{t('device_vote_waiting')}</p>
        <p className="mt-2 text-[56px] font-bold leading-none tabular-nums tracking-[-0.02em]" style={{ color: FOREST }} aria-live="polite">
          {t('device_vote_count', { cast, total })}
        </p>
        <div className="mt-4 mx-auto h-2.5 w-[min(520px,80vw)] rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(27,56,40,0.10)' }} aria-hidden>
          <div className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${total > 0 ? (cast / total) * 100 : 0}%`, backgroundColor: FOREST }} />
        </div>
        {readFailed && <p role="status" className="mt-3 text-[13px] font-semibold" style={{ color: RED }}>{t('device_vote_status_failed')}</p>}
      </div>

      {!isViewOnly && seats.some((d) => chairSet.has(d.id)) && (
        <section className="shrink-0 w-full max-w-5xl max-h-[34%] overflow-y-auto rounded-2xl p-3" style={{ backgroundColor: 'rgba(27,56,40,0.05)' }} aria-label={t('device_chair_section')}>
          <h3 className="px-1 pb-2 text-[13px] font-bold" style={{ color: INK_SOFT }}>{t('device_chair_section')}</h3>
          <ul className="grid gap-2">
            {seats.filter((d) => chairSet.has(d.id)).map((d) => {
              const phoneVoted = byId.get(d.id)?.voted === true;
              const entered = !!chairChoices[d.id];
              const frozen = order.find((o) => o.id === d.id);
              const options: { choice: VoteChoice; label: string }[] = [
                { choice: 'for', label: t('voting_choice_for') },
                ...(allowRights ? [{ choice: 'for-rights' as const, label: t('voting_choice_for_rights') }] : []),
                { choice: 'against', label: t('voting_choice_against') },
                ...(allowRights ? [{ choice: 'against-rights' as const, label: t('voting_choice_against_rights') }] : []),
                ...(mayAbstainOnDevice(allowAbstentions, frozen?.status, d.status) ? [{ choice: 'abstain' as const, label: t('voting_choice_abstain') }] : []),
              ];
              const choosing = !entered || editingId === d.id;
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2" style={{ backgroundColor: '#FAF8F3', boxShadow: '0 0 0 1px rgba(27,56,40,0.10)' }}>
                  <SeatCircleFlag seat={d} size={34} decorative />
                  <SeatName name={getCountryDisplayName(d.country, language)} max={22} className="flex-1 min-w-[120px] leading-tight text-[15px] font-semibold" style={{ color: INK }} />
                  {phoneVoted ? (
                    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: INK_SOFT }}>
                      <Check size={15} strokeWidth={2.6} aria-hidden style={{ color: '#2A5A3C' }} />{t('device_vote_voted')}
                    </span>
                  ) : choosing ? (
                    <div role="group" aria-label={t('device_chair_pick', { name: getCountryDisplayName(d.country, language) })} className="flex flex-wrap gap-1.5">
                      {options.map((o) => (
                        <button key={o.choice} type="button" onClick={() => setChairChoice(d.id, o.choice)}
                          className="h-9 px-3.5 rounded-full text-[13px] font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.96] transition-transform motion-reduce:transition-none"
                          style={{ backgroundColor: FOREST, color: GOLD }}>
                          {o.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: INK_SOFT }}>
                        <Check size={15} strokeWidth={2.6} aria-hidden style={{ color: '#2A5A3C' }} />{t('device_vote_voted')}
                      </span>
                      <button type="button" onClick={() => setEditingId(d.id)}
                        className="text-[13px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded">
                        {t('device_chair_change')}
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setChairVoter(d.id, false)}
                    className="text-[12.5px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded"
                    style={{ color: INK_SOFT }}>
                    {t('device_chair_undo')}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <ul className="flex-1 min-h-0 w-full max-w-5xl overflow-y-auto grid gap-3 content-start [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]" aria-label={t('device_vote_waiting')}>
        {seats.map((d) => {
          const s = byId.get(d.id);
          const byChair = chairSet.has(d.id);
          const voted = s?.voted === true || chairEntered(d.id);
          const offline = !!s && !s.joined && !byChair;
          const label = voted ? t('device_vote_voted')
            : byChair ? (isViewOnly ? t('device_chair_by_chair') : t('device_chair_needs'))
            : offline ? t('device_vote_not_joined') : t('device_vote_not_voted');
          return (
            <li key={d.id} className="flex flex-col items-center gap-2 rounded-2xl px-3 py-3 text-center"
              style={{ backgroundColor: voted ? 'rgba(27,56,40,0.08)' : '#FAF8F3', boxShadow: voted ? 'none' : '0 0 0 1px rgba(27,56,40,0.10)' }}>
              <span className="relative inline-flex" style={{ opacity: voted ? 1 : 0.8 }}>
                <SeatCircleFlag seat={d} size={52} decorative />
                <span aria-hidden className="absolute -bottom-1 -end-1 w-6 h-6 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: voted ? FOREST : offline ? RED : '#FAF8F3', color: voted ? GOLD : '#fff', boxShadow: voted || offline ? '0 0 0 2px #F6F1E9' : 'inset 0 0 0 1.5px rgba(27,56,40,0.35), 0 0 0 2px #F6F1E9' }}>
                  {voted ? <Check size={14} strokeWidth={3} /> : offline ? <WifiOff size={12} strokeWidth={2.5} /> : null}
                </span>
              </span>
              <SeatName name={getCountryDisplayName(d.country, language)} max={14} block align="center" className="text-[14px] font-semibold leading-tight" style={{ color: INK }} subScale={0.8} />
              <span className="text-[12px] font-medium" style={{ color: offline ? RED : INK_SOFT }}>{label}</span>
              {offline && !isViewOnly && onChairVoterIdsChange && (
                <button type="button" onClick={() => setChairVoter(d.id, true)}
                  className="mt-0.5 text-[12px] font-bold underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded">
                  {t('device_chair_vote_btn')}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {isViewOnly ? (
        <p className="shrink-0 text-[15px] font-medium" style={{ color: INK_SOFT }}>{t('device_vote_follower', { name: headName ?? '' })}</p>
      ) : (
        <div className="shrink-0 flex flex-col items-center gap-2">
          {revealFailed && <p role="alert" className="text-[13.5px] font-semibold" style={{ color: RED }}>{t('device_vote_reveal_failed')}</p>}
          <button
            ref={revealBtnRef}
            type="button"
            disabled={revealing}
            onClick={() => { if (notVoted > 0) setConfirmOpen(true); else void reveal(phoneShort); }}
            className="inline-flex items-center gap-2 h-12 px-8 rounded-full font-semibold text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 transition-transform duration-150 active:scale-[0.96] motion-reduce:transition-none disabled:opacity-60"
            style={{ backgroundColor: FOREST, color: GOLD, boxShadow: '0 2px 4px rgba(27,56,40,0.22), 0 12px 32px rgba(27,56,40,0.26)' }}
          >
            <Eye size={18} strokeWidth={2.5} aria-hidden />
            {revealing ? t('device_vote_revealing') : t('device_vote_reveal')}
          </button>
        </div>
      )}

      {confirmOpen && !isViewOnly && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: 'rgba(20,24,18,0.55)' }}
            onClick={() => { if (!revealing) setConfirmOpen(false); }}>
            <div ref={confirmRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="gv-reveal-title" aria-describedby="gv-reveal-body"
              className="rounded-[28px] w-full max-w-md flex flex-col overflow-hidden focus:outline-none"
              style={{ backgroundColor: '#FAF8F3', boxShadow: '0 0 0 1px rgba(27,56,40,0.08), 0 24px 64px rgba(20,24,18,0.35)' }}
              onClick={(e) => e.stopPropagation()}>
              <div className="px-7 pt-7 pb-2">
                <h2 id="gv-reveal-title" className="text-[22px] font-bold leading-tight" style={{ color: INK }}>{t('device_vote_reveal_title')}</h2>
                <p id="gv-reveal-body" className="text-[15px] leading-relaxed mt-2" style={{ color: INK_SOFT }}>{t('device_vote_reveal_body', { n: notVoted })}</p>
                {revealFailed && <p role="alert" className="text-sm font-semibold mt-3" style={{ color: RED }}>{t('device_vote_reveal_failed')}</p>}
              </div>
              <div className="px-7 pt-5 pb-7 flex gap-3">
                <button autoFocus type="button" disabled={revealing} onClick={() => setConfirmOpen(false)}
                  className="flex-1 h-12 rounded-2xl font-semibold text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.96] transition-transform disabled:opacity-50"
                  style={{ backgroundColor: '#EDE7D8', color: INK }}>
                  {t('device_vote_reveal_cancel')}
                </button>
                <button type="button" disabled={revealing} onClick={() => { void reveal(true); }}
                  className="flex-1 h-12 rounded-2xl font-semibold text-[15px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.96] transition-transform disabled:opacity-60"
                  style={{ backgroundColor: FOREST, color: GOLD }}>
                  {revealing ? t('device_vote_revealing') : t('device_vote_reveal')}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
}
