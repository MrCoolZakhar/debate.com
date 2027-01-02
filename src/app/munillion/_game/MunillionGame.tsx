'use client';

// MUNillion: seven MUN questions a day, 30 seconds each, the rarer the answer
// the more points (owner, 26 Nov 2026). The database keeps the clock and the
// score (munillion_open / _answer / _skip); this page only draws them, so a
// reload never resets a question's time and nobody can see the answers before
// they finish. Scores: 100 The Gavel, 85 Best Delegate, 60 Outstanding Delegate,
// 30 Honourable Mention, 10 Participation Certificate, 0 Absent.
//
// The stage fits one screen on every device. A pixel UN General Assembly hall
// sits behind it; a delegate's hand stands behind the panels, dimmed, holding a
// placard that shows what you type, and after every answer it GROWS with the
// score: fast, then slowing, swaying and twisting (a full spin for The Gavel).
// Sounds are synthesised chiptune (sound.ts). A near miss is autocorrected:
// the box fills with the answer the game means and submitting again confirms.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { RotateCcw, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { useBasicsGateBlocking } from '@/lib/basicsGateState';
import { clearDeferredQuestionnaire, deferQuestionnaire, questionnaireDeferred, questionnaireUnanswered } from '@/lib/deferredQuestionnaire';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { ArmSprite, TierIcon } from '@/components/munillion/PixelArt';
import CountryFlag from './Flag';
import {
  ADD_CONFERENCE_HREF,
  MAX_POINTS,
  conferenceHref,
  munAnswer,
  munConfAdd,
  munOpen,
  munMyPlace,
  rememberSaveAfterAuth,
  takeSaveAfterAuth,
  munReplayStart,
  munResetPreview,
  munReveal,
  munSkip,
  munToday,
  shareText,
  tierMeta,
  type MunAnswerResult,
  type MunPlayAnswer,
  type MunQuestion,
  type MunReveal,
  type MunToday,
} from '@/lib/munillion';
import { isBlockedText } from '@/lib/munillionProfanity';
import RevealList from './RevealList';
import Leaderboard, { SideBoard } from './Leaderboard';
import { RUNG_TIERS, buildClimb, climbAt, rungFor } from './suspense';
import AddConferenceButton from './AddConferenceButton';
import ForYouConferences, { useForYou } from './ForYouConferences';
import CompetitiveBanner from './CompetitiveBanner';
import CompetitiveSignupPopup, { rememberCompStartAfterAuth, takeCompStartAfterAuth, hasCompStartAfterAuth } from './CompetitiveSignupPopup';
import {
  playBuzz, playClimbTick, playDing, playReveal, playStart, playSuggest, playThud, playTick, setSoundMuted, soundMuted, startDrumroll, unlockSound,
} from './sound';

type Phase = 'loading' | 'error' | 'nogame' | 'intro' | 'question' | 'growing' | 'result' | 'summary';

interface ResultView {
  position: number;
  tier: number;
  label: string | null;
  sub: string | null;
  slug: string | null;
  typed: string | null;
  reason: 'correct' | 'late' | 'skipped';
  country: string | null;
  /** A trick answer: shoots past The Gavel, falls back, says Too smart. */
  trick?: boolean;
}

interface Bit { bx: string; by: string; br: string; c: string; delay: string }

// Fixed motes so the server and the browser draw the same thing.
const MOTES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  d: 11 + ((i * 7) % 9),
  delay: -((i * 13) % 17),
  x: (i % 2 ? 1 : -1) * (10 + ((i * 5) % 24)),
  paper: i % 3 === 0,
}));

const BURST_COLOURS = ['#EED98A', '#FF8FA3', '#7BC9A0', '#F3EEDF', '#5AC8FF'];

/** How big the hand stands for a score: 0.85 at zero, about 4 at a perfect 700 (it fills the hall behind the panels). */
function scaleFor(total: number): number {
  return 0.85 + Math.min(1, Math.max(0, total) / MAX_POINTS) * 3.2;
}

function formatDate(iso: string | undefined): string {
  if (!iso) return '';
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// A new game opens at 06:00 UTC (owner, 27 Nov 2026: later than midnight so more time zones get a full day).
// The database twin is _munillion_game_day().
const SWITCH_HOUR_UTC = 6;

function msToNextGame(now: number): number {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), SWITCH_HOUR_UTC);
  if (next <= now) next += 24 * 3600 * 1000;
  return Math.max(0, next - now);
}

function hms(ms: number): string {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function Countdown({ prefix }: { prefix: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <p className="mn-countdown mn-px">{prefix} {hms(msToNextGame(now))}</p>;
}

/** Points that count up when a result lands. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}

function firstOpenPosition(questions: MunQuestion[], answers: Record<number, MunPlayAnswer>): number {
  for (const q of questions) {
    const a = answers[q.position];
    if (!a || a.tier === null) return q.position;
  }
  return questions.length + 1;
}

function makeBurst(tier: number): Bit[] {
  const n = tier >= 100 ? 70 : tier >= 85 ? 44 : tier >= 60 ? 26 : tier >= 30 ? 14 : tier > 0 ? 6 : 0;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const r = 120 + Math.random() * (tier >= 85 ? 380 : 220);
    return {
      bx: `${Math.round(Math.cos(a) * r)}px`,
      by: `${Math.round(Math.sin(a) * r - 60)}px`,
      br: `${Math.round(Math.random() * 540 - 270)}deg`,
      c: BURST_COLOURS[i % BURST_COLOURS.length],
      delay: `${Math.round(Math.random() * 120)}ms`,
    };
  });
}

const REPLAY_AFTER_AUTH = 'gv-munillion-replay-after-auth';
// The side scoreboard only exists on wide screens (the same width the CSS shows .mn-side at), so phones never read it twice.
const WIDE_QUERY = '(min-width: 1340px)';
function subscribeWide(cb: () => void) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** The intro's seconds word, from the questions themselves (game 8 has 20). */
function secondsWord(n: number): string {
  return n === 30 ? 'Thirty' : n === 20 ? 'Twenty' : n === 15 ? 'Fifteen' : String(n);
}

export default function MunillionGame({ header }: { header?: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const [preview, setPreview] = useState<boolean | null>(null);
  const [today, setToday] = useState<MunToday | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [answers, setAnswers] = useState<Record<number, MunPlayAnswer>>({});
  const [total, setTotal] = useState(0);
  const [pos, setPos] = useState(1);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<{ typed: string; to: string } | null>(null);
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  // A request that hangs (a slow database) shows "Still connecting" instead of a frozen page.
  const waiting = busy || phase === 'loading';
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) { setSlow(false); return; }
    const id = window.setTimeout(() => setSlow(true), 2500);
    return () => window.clearTimeout(id);
  }, [waiting]);
  const [result, setResult] = useState<ResultView | null>(null);
  const [reveal, setReveal] = useState<MunReveal | null>(null);
  const [muted, setMuted] = useState(false);
  const [growKey, setGrowKey] = useState(0);
  const [burst, setBurst] = useState<{ key: number; bits: Bit[]; flash: boolean; quake: boolean } | null>(null);
  const [confMisses, setConfMisses] = useState<string[]>([]);
  // The conference the player just named that isn't on Gavelling: offered for adding right
  // under the answer box, at once (owner, 4 Dec 2026), not only after the question ends.
  const [missedConf, setMissedConf] = useState<string | null>(null);
  const [addPrompt, setAddPrompt] = useState<string | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const [replayAsk, setReplayAsk] = useState(false);
  // Competitive day, signed out: the Stakes First pop-up (owner, 4 Dec 2026), shown once per visit and on Start.
  const [compAsk, setCompAsk] = useState(false);
  const compAutoShown = useRef(false);
  // Play again waits on this page until Start is pressed, so leaving or refreshing before that shows the first play again.
  const [pendingReplay, setPendingReplay] = useState<{ run: number; boardTotal: number | null } | null>(null);
  const [placePopup, setPlacePopup] = useState<{ place: number | null; players: number; total: number } | null>(null);
  const [savedPopup, setSavedPopup] = useState<{ place: number | null; players: number; total: number } | null>(null);
  const wide = useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false);
  const pendingRef = useRef<{ total: number; tier: number } | null>(null);
  const climbRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const finishGrowRef = useRef<() => void>(() => {});
  const revealedAtRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const growRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(1);
  const growTargetRef = useRef<{ total: number; tier: number; trick?: boolean }>({ total: 0, tier: 0 });
  const expiringRef = useRef(false);
  const tickRef = useRef(0);

  const questions = useMemo(() => today?.questions ?? [], [today]);
  const count = questions.length || 7;
  const q = questions.find((x) => x.position === pos) ?? null;
  const game = today?.game ?? null;
  // Competitive MUNillion (game 8, owners 3 Dec 2026): signed in only, one play, no replays, answers hidden.
  const competitive = !!game?.competitive;
  const questionSeconds = questions[0]?.seconds ?? 30;

  // ?preview=1 plays the newest game, published or not (read here, not through useSearchParams, so the page renders on the server).
  useEffect(() => {
    setPreview(new URLSearchParams(window.location.search).get('preview') === '1');
    setMuted(soundMuted());
  }, []);

  // The hand stands at the size of the score already earned when the page loads (no animation).
  useEffect(() => {
    if (growKey !== 0 || !growRef.current) return;
    scaleRef.current = scaleFor(total);
    growRef.current.style.transform = `scale(${scaleRef.current})`;
  }, [total, growKey]);

  // After each answer a marker climbs the ladder of awards while the hand grows with it (owner, 27 Nov 2026:
  // more suspense). It speeds through the low rungs with a ding at each award, creeps up under the next
  // one, trembles to a drumroll and either pushes over or falls back; then a beat of silence, then the
  // score. A stall happens on good and bad answers alike, so it never gives the result away.
  useEffect(() => {
    const el = growRef.current;
    if (!growKey || !el) return;
    const { total: target, tier, trick } = growTargetRef.current;
    const a = scaleRef.current;
    const b = scaleFor(target);
    scaleRef.current = b;
    const segs = buildClimb(tier, Math.random, !!trick);
    const top = rungFor(tier);
    const ladder = climbRef.current;
    const marker = markerRef.current;
    const fill = fillRef.current;
    const fig = el.querySelector('.mn-hand-fig');
    ladder?.querySelectorAll('.mn-climb-rung').forEach((r) => r.classList.remove('is-lit', 'is-pop'));
    fig?.classList.remove('mn-spin-once');
    const place = (pos: number) => {
      const pct = `${Math.max(0, pos) / 5.6 * 100}%`;
      if (marker) marker.style.bottom = pct;
      if (fill) fill.style.height = pct;
    };
    place(0);
    let done = false;
    let stopRoll: (() => void) | null = null;
    const finish = () => {
      if (done) return;
      done = true;
      stopRoll?.();
      stopRoll = null;
      el.style.transform = `scale(${b})`;
      finishGrowRef.current();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let r = 1; r <= top; r++) ladder?.querySelector(`[data-rung="${r}"]`)?.classList.add('is-lit');
      place(top);
      const id = window.setTimeout(finish, 700);
      return () => window.clearTimeout(id);
    }
    let raf = 0;
    let lit = 0;
    let lastTick = 0;
    let thudded = false;
    const t0 = performance.now();
    const frame = (now: number) => {
      const ms = now - t0;
      const f = climbAt(segs, ms);
      const tremble = f.stalling ? Math.sin(ms / 26) * 0.04 : 0;
      place(f.pos + tremble);
      // every award passed lights up with a ding (rising pitch)
      const reached = Math.floor(f.pos + 1e-6);
      while (lit < reached && lit < 5) {
        lit++;
        const rung = ladder?.querySelector(`[data-rung="${lit}"]`);
        rung?.classList.add('is-lit', 'is-pop');
        window.setTimeout(() => rung?.classList.remove('is-pop'), 380);
        playDing(lit);
        if (lit === 5) fig?.classList.add('mn-spin-once');
      }
      // falling back below an award it passed (a trick answer) turns that award off again
      while (lit > Math.max(0, reached) && f.kind === 'drop') {
        ladder?.querySelector(`[data-rung="${lit}"]`)?.classList.remove('is-lit');
        lit--;
      }
      // ticks come faster the faster it climbs; a drumroll under a stall; a thud when it falls back
      if (f.kind === 'move' && Math.abs(f.pos - lastTick) >= 0.2) { playClimbTick(f.pos); lastTick = f.pos; }
      if (f.stalling && !stopRoll) stopRoll = startDrumroll();
      if (!f.stalling && stopRoll) { stopRoll(); stopRoll = null; }
      if (f.kind === 'drop' && !thudded) { playThud(); thudded = true; }
      // the hand grows with the climb, trembling while it stalls
      const prog = top > 0 ? Math.max(0, Math.min(1.12, f.pos / top)) : 0;
      const scale = top > 0 ? a + (b - a) * prog : a * (1 - 0.12 * Math.min(1, f.pos / 0.72));
      const sway = Math.sin(ms / 240) * (f.hush ? 1 : 4) + (f.stalling ? Math.sin(ms / 24) * 1.8 : 0);
      el.style.transform = `scale(${scale}) rotate(${sway}deg)`;
      if (f.done) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); stopRoll?.(); };
  }, [growKey]);

  // On phones the site's top bar, bottom tab bar and sale bar step aside while a game is in play (owner, 27 Nov 2026).
  useEffect(() => {
    const playing = phase === 'question' || phase === 'growing' || phase === 'result';
    const root = document.documentElement;
    root.classList.toggle('mn-playing', playing);
    return () => root.classList.remove('mn-playing');
  }, [phase]);

  // Phones (owner, 30 Nov 2026: typing "very awkwardly moves"): when the keyboard opens, the browser scrolls the
  // page to keep the answer box in view, so the whole hall slides up and nudges again while typing. While the
  // keyboard is up, the stage is pinned to exactly the part of the screen above it (the visual viewport), so
  // nothing scrolls and the answer bar sits just above the keys. Written straight to the node, no React state.
  useEffect(() => {
    const el = stageRef.current;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (phase !== 'question' || !el || !vv || !window.matchMedia('(pointer: coarse)').matches) return;
    let raf = 0;
    const apply = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const keyboard = window.innerHeight - vv.height > 120;
        if (keyboard) {
          el.style.setProperty('--mn-kb-top', `${Math.round(vv.offsetTop)}px`);
          el.style.setProperty('--mn-kb-h', `${Math.round(vv.height)}px`);
        }
        el.classList.toggle('is-keyboard', keyboard);
      });
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      el.classList.remove('is-keyboard');
    };
  }, [phase]);

  // A big score shakes the hall for half a second (a class toggle, so nothing remounts).
  useEffect(() => {
    const el = stageRef.current;
    if (!burst?.quake || !el) return;
    el.classList.remove('mn-shakeit');
    void el.offsetWidth;
    el.classList.add('mn-shakeit');
    const id = window.setTimeout(() => el.classList.remove('mn-shakeit'), 600);
    return () => window.clearTimeout(id);
  }, [burst]);

  const startQuestion = useCallback((position: number, secondsLeft: number) => {
    expiringRef.current = false;
    tickRef.current = 0;
    setPos(position);
    setInput('');
    setMsg(null);
    setSuggestion(null);
    setResult(null);
    setConfMisses([]);
    setMissedConf(null);
    setAddPrompt(null);
    setDeadline(Date.now() + Math.max(0, secondsLeft) * 1000);
    setNow(Date.now());
    setPhase('question');
  }, []);

  const loadReveal = useCallback(async (pv: boolean) => {
    setReveal(null);
    try {
      setReveal(await munReveal(pv));
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't load today's answers"));
    }
  }, []);

  const load = useCallback(async () => {
    if (preview === null) return;
    try {
      const t = await munToday(preview);
      setToday(t);
      setPendingReplay(null);
      if (!t.game) { setPhase('nogame'); return; }
      const map: Record<number, MunPlayAnswer> = {};
      for (const a of t.play?.answers ?? []) map[a.position] = a;
      setAnswers(map);
      setTotal(t.play?.total ?? 0);
      if (t.play?.finished) { setPhase('summary'); void loadReveal(preview); return; }
      const open = (t.play?.answers ?? []).find((a) => a.tier === null);
      if (open) { startQuestion(open.position, open.seconds_left ?? 0); return; }
      setPos(firstOpenPosition(t.questions ?? [], map));
      setPhase('intro');
    } catch (e) {
      setPhase('error');
      notifyErr(friendlyError(e, "Couldn't load today's game"));
    }
  }, [preview, startQuestion, loadReveal]);

  // Keyed on the user id: signing in re-reads (and the database moves this browser's games onto the account).
  useEffect(() => {
    if (authLoading || preview === null) return;
    void load();
  }, [authLoading, userId, preview, load]);

  const openQuestion = useCallback(async (position: number) => {
    if (preview === null) return;
    unlockSound();
    setBusy(true);
    try {
      const r = await munOpen(position, preview);
      if (!r.ok && r.reason === 'signin_competitive') { setCompAsk(true); return; }
      if (!r.ok && r.reason === 'competitive_one_play') { notifyErr("Today's game is one play only"); await load(); return; }
      if (!r.ok || r.answered) { await load(); return; }
      const fallback = questions.find((x) => x.position === position)?.seconds ?? 30;
      startQuestion(position, r.seconds_left ?? fallback);
      playStart();
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't open the next question"));
    } finally {
      setBusy(false);
    }
  }, [preview, load, questions, startQuestion]);

  const applyResult = useCallback((position: number, r: MunAnswerResult, reason: ResultView['reason'], typed: string | null) => {
    const tier = r.tier ?? 0;
    const newTotal = typeof r.total === 'number' ? r.total : total + tier;
    setAnswers((m) => ({
      ...m,
      [position]: { position, tier, typed, label: r.label ?? null, sub: r.sub ?? null, slug: r.slug ?? null, seconds_left: null },
    }));
    setSuggestion(null);
    setMsg(null);
    setResult({ position, tier, label: r.label ?? null, sub: r.sub ?? null, slug: r.slug ?? null, typed, reason, country: r.country ?? null, trick: !!r.trick });
    pendingRef.current = { total: newTotal, tier };
    growTargetRef.current = { total: newTotal, tier, trick: !!r.trick };
    setGrowKey((k) => k + 1);
    setPhase('growing');
  }, [total]);

  // The placard stopped growing: now the score shows, with the burst, the sound and (on the conference
  // question) the offer to add a conference that isn't on Gavelling.
  finishGrowRef.current = () => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    setTotal(p.total);
    setBurst({ key: Date.now(), bits: makeBurst(p.tier), flash: p.tier >= 100, quake: p.tier >= 85 });
    playReveal(p.tier);
    revealedAtRef.current = Date.now();
    setPhase('result');
    const kind = questions.find((x) => x.position === result?.position)?.kind;
    if (kind === 'conference' && confMisses.length) setAddPrompt(confMisses[confMisses.length - 1]);
  };

  const giveUp = useCallback(async (reason: 'late' | 'skipped') => {
    if (!q || preview === null) return;
    setBusy(true);
    try {
      const r = await munSkip(q.position, preview);
      if (!r.ok) { await load(); return; }
      applyResult(q.position, r, reason, null);
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't save that"));
    } finally {
      setBusy(false);
    }
  }, [q, preview, load, applyResult]);

  const submit = useCallback(async () => {
    const text = input.trim();
    if (!text || busy || !q || preview === null) return;
    unlockSound();
    setBusy(true);
    try {
      const r = await munAnswer(q.position, text, preview);
      if (!r.ok) { await load(); return; }
      if (r.status === 'suggest' && r.suggestion) {
        setSuggestion({ typed: text, to: r.suggestion });
        setInput(r.suggestion);
        setMsg(null);
        playSuggest();
        window.setTimeout(() => inputRef.current?.focus(), 0);
        return;
      }
      if (r.status === 'unknown') {
        setShake((s) => s + 1);
        setSuggestion(null);
        playBuzz();
        const notListed = !!r.not_listed && !isBlockedText(text);
        if (notListed) setConfMisses((m) => (m.some((x) => x.toLowerCase() === text.toLowerCase()) ? m : [...m, text]));
        setMissedConf(notListed && q.kind === 'conference' && r.reason !== 'blocked' ? text : null);
        if (r.reason === 'blocked') setMsg("Let's keep it clean. Try another answer");
        else if (r.reason === 'explained' && r.message) setMsg(r.message);
        else if (r.reason === 'wrong_country' && r.conference) setMsg(`${r.conference.label} is ${r.conference.country ? `in ${r.conference.country}` : 'online'}, which doesn't count here`);
        else if ((r.attempts_left ?? 1) <= 0) setMsg("That's every try for this one");
        else if (q.kind === 'conference') setMsg(notListed ? null : 'Not on Gavelling yet. Try another, or add yours with the plus');
        else if (q.kind === 'number') setMsg('Type a resolution number, like 242');
        else setMsg('Not on the list. Try another before the clock runs out');
        window.setTimeout(() => inputRef.current?.select(), 0);
        return;
      }
      applyResult(q.position, r, r.status === 'late' ? 'late' : 'correct', text);
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't send that answer"));
    } finally {
      setBusy(false);
    }
  }, [input, busy, q, preview, load, applyResult]);

  const goNext = useCallback(async () => {
    if (!result || preview === null) return;
    const after = result.position + 1;
    if (after > count) {
      setPhase('summary');
      void loadReveal(preview);
      // a guest who just finished sees their place among everyone and is asked to save it
      if (!today?.signed_in && !today?.game?.preview) {
        munMyPlace(preview)
          .then((r) => { if (r.ok && typeof r.players === 'number') setPlacePopup({ place: r.place ?? null, players: r.players, total: r.total ?? total }); })
          .catch(() => { /* the pop-up is a bonus; the end screen is already there */ });
      }
      try { setToday(await munToday(preview)); } catch { /* the streak shows once the page is read again */ }
      return;
    }
    await openQuestion(after);
  }, [result, count, loadReveal, preview, openQuestion, today, total]);

  // The question clock (local drawing only; the database decides what counts).
  useEffect(() => {
    if (phase !== 'question') return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [phase]);

  const remainingMs = phase === 'question' ? Math.max(0, deadline - now) : 0;
  const remaining = Math.ceil(remainingMs / 1000);

  useEffect(() => {
    if (phase !== 'question' || remaining > 5 || remaining <= 0 || tickRef.current === remaining) return;
    tickRef.current = remaining;
    playTick(remaining > 2);
  }, [phase, remaining]);

  useEffect(() => {
    // Never while an answer is on its way (busy): the database allows it a few seconds more.
    if (phase !== 'question' || busy || !deadline || remainingMs > 0 || expiringRef.current) return;
    expiringRef.current = true;
    void giveUp('late');
  }, [phase, busy, deadline, remainingMs, giveUp]);

  useEffect(() => {
    if (phase === 'question') inputRef.current?.focus();
  }, [phase, pos]);

  // Enter moves on from a result.
  useEffect(() => {
    if (phase !== 'result' || addPrompt) return;
    const onKey = (e: KeyboardEvent) => {
      // a beat after the reveal first, so an Enter meant for the answer box never skips the result
      if (e.key === 'Enter' && !busy && Date.now() - revealedAtRef.current > 900) { e.preventDefault(); void goNext(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, busy, goNext, addPrompt]);

  // Conferences for You: only once today's game is finished, never before or during play.
  const forYou = useForYou(phase === 'summary' && !!game, userId);

  const tiersInOrder = useMemo(() => questions.map((x) => answers[x.position]?.tier ?? null), [questions, answers]);

  const share = useCallback(async () => {
    if (!game) return;
    const text = shareText(game.number, total, tiersInOrder);
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text);
      notifyOk('Copied. Paste it anywhere');
    } catch (e) {
      if ((e as { name?: string } | null)?.name !== 'AbortError') notifyErr("Couldn't copy your score"); // AbortError: the share sheet was closed
    }
  }, [game, total, tiersInOrder]);

  const resetMyPlay = useCallback(async () => {
    try {
      // Anyone may clear their own play of an unpublished game (the preview is not behind a staff account).
      const r = await munResetPreview();
      if (!r?.ok) { notifyErr("Couldn't reset your play"); return; }
      setReveal(null);
      setResult(null);
      setGrowKey(0);
      await load();
      notifyOk('Your play was reset');
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't reset your play"));
    }
  }, [load]);

  // Play again (owner, 30 Nov 2026): the round only begins in the database when Start is pressed, so a player
  // who presses Play again and leaves (or refreshes) is back on their results and today's answers. Only the
  // first play places on the board. A signed-out player is asked to sign in first and lands on this same
  // Play again screen once back signed in (the flag lives 30 minutes in this tab).
  const enterReplay = useCallback(() => {
    if (today?.game?.competitive) return;
    const boardTotal = today?.replay ? (today.board_total ?? null) : (today?.play?.total ?? total);
    setPendingReplay({ run: (today?.replay ?? 0) + 1, boardTotal });
    setAnswers({});
    setTotal(0);
    setPos(1);
    setReveal(null);
    setResult(null);
    setBurst(null);
    setGrowKey(0);
    setPlacePopup(null);
    setPhase('intro');
  }, [today, total]);

  const beginReplay = useCallback(async () => {
    if (!pendingReplay) return;
    setBusy(true);
    let started = false;
    try {
      const r = await munReplayStart();
      if (!r.ok) {
        if (r.reason === 'signin') { setReplayAsk(true); return; }
        notifyErr(r.reason === 'limit' ? "That's every replay for today" : "Couldn't start a new round");
        if (r.reason !== 'limit') void load();
        return;
      }
      setToday((t) => (t ? { ...t, replay: r.run ?? pendingReplay.run, board_total: pendingReplay.boardTotal, play: null } : t));
      setPendingReplay(null);
      started = true;
    } catch (e) {
      // The sign-in ran out between Play again and Start: the call went out signed out and the database refuses it
      // (42501). Ask them to sign in; this screen stays, so Start works once they are back (Christian, 2 Jan 2027).
      if ((e as { code?: string } | null)?.code === '42501') { setReplayAsk(true); return; }
      notifyErr(friendlyError(e, "Couldn't start a new round"));
    } finally {
      setBusy(false);
    }
    if (started) await openQuestion(1);
  }, [pendingReplay, load, openQuestion]);

  const askToSignInForReplay = useCallback(() => {
    if (game) {
      try { sessionStorage.setItem(REPLAY_AFTER_AUTH, `${game.number}:${Date.now()}`); } catch { /* storage blocked: they press Play again once more */ }
    }
    setReplayAsk(false);
    openAuth({ title: 'Sign In to Play Again' });
  }, [game]);

  const compEmail = useCallback(() => {
    setCompAsk(false);
    rememberSaveAfterAuth();
    rememberCompStartAfterAuth();
    deferQuestionnaire();
    openAuth({ step: 'signup', title: 'Join Competitive MUNillion', next: '/munillion' });
  }, []);
  const compLogIn = useCallback(() => {
    setCompAsk(false);
    rememberSaveAfterAuth();
    rememberCompStartAfterAuth();
    deferQuestionnaire();
    openAuth({ title: 'Log In to Play Competitive MUNillion', next: '/munillion' });
  }, []);
  const compClose = useCallback(() => setCompAsk(false), []);

  const signedInNow = !!today?.signed_in;
  useEffect(() => {
    if (!signedInNow || !game || phase === 'loading') return;
    let pending: string | null = null;
    try { pending = sessionStorage.getItem(REPLAY_AFTER_AUTH); } catch { return; }
    if (!pending) return;
    try { sessionStorage.removeItem(REPLAY_AFTER_AUTH); } catch { /* ignore */ }
    const [num, at] = pending.split(':').map(Number);
    if (phase === 'summary' && !game.competitive && num === game.number && Date.now() - at < 30 * 60 * 1000) enterReplay();
  }, [signedInNow, game, phase, enterReplay]);

  // Signed in from the game: their score is on the account now, so say so and show their place (owner, 30 Nov 2026).
  // Waits for the end screen of a first play; a sign-in for Play again starts the replay instead.
  // It waits for the sign-up pop-up, its questions and the name and basics gates to close, so it never stacks on them.
  const gatesBlocking = useBasicsGateBlocking();
  // The Stakes First pop-up opens by itself once per visit, on the intro, when nothing else is open.
  useEffect(() => {
    if (compAutoShown.current || !competitive || signedInNow || phase !== 'intro' || gatesBlocking || preview !== false) return;
    compAutoShown.current = true;
    setCompAsk(true);
  }, [competitive, signedInNow, phase, gatesBlocking, preview]);
  // Back from a sign-up or log-in begun in that pop-up: question 1 opens by itself once every gate has closed,
  // so nobody has to find Start a second time (owner, 4 Dec 2026). Only on a fresh competitive play.
  const compStartedRef = useRef(false);
  useEffect(() => {
    if (compStartedRef.current || !competitive || !signedInNow || phase !== 'intro' || gatesBlocking || preview !== false || busy) return;
    if (Object.values(answers).some((a) => a && a.tier !== null) || pendingReplay || today?.replay) return;
    if (!hasCompStartAfterAuth()) return;
    compStartedRef.current = true;
    if (takeCompStartAfterAuth()) void openQuestion(pos);
  }, [competitive, signedInNow, phase, gatesBlocking, preview, busy, answers, pendingReplay, today?.replay, openQuestion, pos]);
  useEffect(() => {
    if (gatesBlocking || !signedInNow || !game || game.preview || phase !== 'summary' || today?.replay || preview === null) return;
    if (!takeSaveAfterAuth()) return;
    munMyPlace(preview)
      .then((r) => { if (r.ok && typeof r.players === 'number') setSavedPopup({ place: r.place ?? null, players: r.players, total: r.total ?? 0 }); })
      .catch(() => { /* the end screen already shows the score */ });
  }, [gatesBlocking, signedInNow, game, phase, today?.replay, preview]);

  // Competitive sign-ups answer the questionnaire here, after the game (owner, 15 Dec 2026): the end screen opens it
  // once the "your score is saved" pop-up, the leaderboard and every gate are closed. src/lib/deferredQuestionnaire.ts.
  const [questionsDue, setQuestionsDue] = useState(false);
  useEffect(() => {
    if (!competitive || !signedInNow || phase !== 'summary' || !questionnaireDeferred()) return;
    let cancelled = false;
    questionnaireUnanswered()
      .then((need) => {
        if (cancelled) return;
        if (need) setQuestionsDue(true);
        else clearDeferredQuestionnaire();
      })
      .catch(() => { /* asked another day by nothing; the account works without it */ });
    return () => { cancelled = true; };
  }, [competitive, signedInNow, phase]);
  useEffect(() => {
    if (!questionsDue || savedPopup || boardOpen || gatesBlocking) return;
    const t = window.setTimeout(() => {
      setQuestionsDue(false);
      clearDeferredQuestionnaire();
      openAuth({ step: 'questions' });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [questionsDue, savedPopup, boardOpen, gatesBlocking]);

  const toggleSound = useCallback(() => {
    unlockSound();
    setMuted((m) => { setSoundMuted(!m); return !m; });
  }, []);

  const signedIn = !!today?.signed_in;
  const streak = today?.streak ?? 0;
  const answeredCount = questions.filter((x) => answers[x.position] && answers[x.position].tier !== null).length;

  // ── the hand (behind everything) ──────────────────────────────────────────

  const placardText = (phase === 'result' || phase === 'growing') && result
    ? (result.tier > 0 || phase === 'growing' ? (result.label || result.typed || '...') : 'Absent')
    : phase === 'question' ? (isBlockedText(input) ? '****' : input.trim())
    : phase === 'intro' ? 'Ready?'
    : phase === 'summary' ? `${total} points`
    : phase === 'nogame' ? 'Soon' : '';
  const placardSmall = phase === 'result' && result ? tierMeta(result.tier).name : phase === 'growing' ? 'Raising' : phase === 'question' ? `Question ${pos}` : 'Delegate';

  const handLayer = (
    <>
      <div className={`mn-halo${phase === 'result' && (result?.tier ?? 0) >= 85 ? ' is-on' : ''}`} aria-hidden />
      <div className="mn-handlayer" aria-hidden>
        <div ref={growRef} className="mn-grower">
          <div className="mn-bob">
            <div className="mn-hand-fig">
              <div className={`mn-placard mn-tx${placardText ? '' : ' is-empty'}`}>
                <small className="mn-px">{placardSmall}</small>
                {placardText || 'Your answer'}
              </div>
              <div className="mn-arm"><ArmSprite size={84} /></div>
            </div>
          </div>
        </div>
      </div>
      <div className="mn-dim" aria-hidden />
    </>
  );

  // ── the panels ────────────────────────────────────────────────────────────

  const hud = (
    <div className="mn-hud">
      <div className="mn-panel mn-box">
        <div className="mn-box-label mn-px">Points</div>
        <div className="mn-box-value mn-px">{total}</div>
      </div>
      <div className="mn-progress">
        <div className="mn-dots" aria-hidden>
          {Array.from({ length: count }, (_, i) => {
            const p = i + 1;
            const a = answers[p];
            const done = a && a.tier !== null;
            const cls = done ? (a.tier === 0 ? 'is-zero' : 'is-done') : (phase === 'question' || phase === 'result') && p === pos ? 'is-now' : '';
            return <span key={p} className={`mn-dot ${cls}`} />;
          })}
        </div>
        <div className="mn-progress-label mn-px">
          {phase === 'summary' ? 'Done for today' : `Question ${Math.min(pos, count)} of ${count}`}
          {preview && game?.preview ? <em>Preview</em> : null}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div className="mn-panel mn-box" style={{ textAlign: 'right' }}>
          <div className="mn-box-label mn-px">Streak</div>
          <div className="mn-box-value mn-px">{streak}</div>
        </div>
        <button type="button" className="mn-btn mn-px is-ghost is-icon focus:outline-none" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Turn sound off'} aria-pressed={!muted}>
          {muted ? <VolumeX size={16} strokeWidth={1.5} aria-hidden /> : <Volume2 size={16} strokeWidth={1.5} aria-hidden />}
        </button>
      </div>
    </div>
  );

  const playing = phase === 'question' || phase === 'growing' || phase === 'result';
  const boardKey = `${phase === 'summary' ? 'done' : 'open'}-${userId ?? ''}-${game?.number ?? 0}-${today?.replay ?? 0}`;
  const side = wide && phase !== 'loading' && phase !== 'error' ? (
    <SideBoard signedIn={signedIn} preview={!!(preview && game?.preview)} playing={playing} refreshKey={boardKey} />
  ) : null;

  const fmt = (n: number) => n.toLocaleString('en-US');
  const placeModal = placePopup ? (
    <div className="mn-modal-back" role="presentation" onClick={() => setPlacePopup(null)}>
      <div className="mn-panel mn-modal" role="dialog" aria-modal="true" aria-labelledby="mn-place-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={() => setPlacePopup(null)}>X</button>
        <div className="mn-modal-trophy" aria-hidden><Trophy size={30} strokeWidth={1.5} /></div>
        <h2 id="mn-place-title" className="mn-h2 mn-px">
          {placePopup.place ? `You Placed #${fmt(placePopup.place)}` : `You Scored ${placePopup.total}`}
        </h2>
        {placePopup.place ? <p className="mn-place-of mn-px">Out of {fmt(placePopup.players)} players today</p> : null}
        <p className="mn-p mn-tx">Save your score and streak by creating an account</p>
        <div className="mn-row is-center" style={{ marginTop: 16 }}>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={() => { setPlacePopup(null); rememberSaveAfterAuth(); openAuth({ step: 'signup', title: 'Save Your Score and Streak' }); }}>Create an account</button>
          <button type="button" className="mn-btn mn-px is-ghost focus:outline-none" onClick={() => setPlacePopup(null)}>Not now</button>
        </div>
      </div>
    </div>
  ) : null;

  const savedModal = savedPopup ? (
    <div className="mn-modal-back" role="presentation" onClick={() => setSavedPopup(null)}>
      <div className="mn-panel mn-modal" role="dialog" aria-modal="true" aria-labelledby="mn-saved-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={() => setSavedPopup(null)}>X</button>
        <div className="mn-modal-trophy" aria-hidden><Trophy size={30} strokeWidth={1.5} /></div>
        <h2 id="mn-saved-title" className="mn-h2 mn-px">Score Saved</h2>
        <p className="mn-place-of mn-px">
          {savedPopup.place
            ? `You're #${fmt(savedPopup.place)} on today's leaderboard, out of ${fmt(savedPopup.players)} players`
            : `Your ${savedPopup.total} points are on your account`}
        </p>
        <p className="mn-p mn-tx">
          {streak > 0
            ? `Your streak is ${streak} day${streak === 1 ? '' : 's'} and now follows you on every device. Play tomorrow to keep it going`
            : 'Your streak now follows you on every device. Play tomorrow to keep it going'}
        </p>
        <Countdown prefix="Next game in" />
        <div className="mn-row is-center" style={{ marginTop: 16 }}>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={() => { setSavedPopup(null); setBoardOpen(true); }}><Trophy size={15} strokeWidth={1.5} aria-hidden />See the leaderboard</button>
          <button type="button" className="mn-btn mn-px is-ghost focus:outline-none" onClick={() => setSavedPopup(null)}>Done</button>
        </div>
      </div>
    </div>
  ) : null;

  const replayPopup = replayAsk ? (
    <div className="mn-modal-back" role="presentation" onClick={() => setReplayAsk(false)}>
      <div className="mn-panel mn-modal" role="dialog" aria-modal="true" aria-labelledby="mn-replay-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={() => setReplayAsk(false)}>X</button>
        <h2 id="mn-replay-title" className="mn-h2 mn-px">Sign In to Play Today&apos;s Game Again</h2>
        <p className="mn-p mn-tx">Make a free account or sign in to play today&apos;s questions again. Your first score is the one on the leaderboard</p>
        <div className="mn-row is-center" style={{ marginTop: 16 }}>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={askToSignInForReplay}>Sign in or sign up</button>
          <button type="button" className="mn-btn mn-px is-ghost focus:outline-none" onClick={() => setReplayAsk(false)}>Not now</button>
        </div>
      </div>
    </div>
  ) : null;

  const openAddConference = (name: string, choice: 'now' | 'later') => {
    // the tab opens inside the click, before anything is awaited (pop-up blockers)
    window.open(ADD_CONFERENCE_HREF, '_blank', 'noopener');
    void munConfAdd(name, choice).catch(() => {});
    setAddPrompt(null);
  };

  const addPopup = addPrompt ? (
    <div className="mn-modal-back" role="presentation" onClick={() => { void munConfAdd(addPrompt, 'dismiss').catch(() => {}); setAddPrompt(null); }}>
      <div className="mn-panel mn-modal" role="dialog" aria-modal="true" aria-labelledby="mn-add-title" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="mn-modal-x mn-px focus:outline-none"
          aria-label="Close"
          onClick={() => { void munConfAdd(addPrompt, 'dismiss').catch(() => {}); setAddPrompt(null); }}
        >
          X
        </button>
        <div className="mn-modal-plus" aria-hidden>+</div>
        <h2 id="mn-add-title" className="mn-h2 mn-px">Add It to Gavelling?</h2>
        <p className="mn-p mn-tx">
          You named <b className="mn-gold">{addPrompt}</b>, and it isn&apos;t on Gavelling yet. List it and every MUNillion player can name it tomorrow
        </p>
        <div className="mn-row is-center" style={{ marginTop: 16 }}>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={() => openAddConference(addPrompt, 'now')}>Add now</button>
          <button type="button" className="mn-btn mn-px is-ghost focus:outline-none" onClick={() => openAddConference(addPrompt, 'later')}>Add later</button>
        </div>
      </div>
    </div>
  ) : null;

  let centre: ReactNode = null;
  let bar: ReactNode = null;

  if (phase === 'loading') {
    centre = (
      <div className="mn-panel mn-card" style={{ minHeight: 120, display: 'grid', placeItems: 'center' }}>
        <p className="mn-p mn-px mn-loading" role="status">Loading Today&apos;s Game</p>
      </div>
    );
  } else if (phase === 'error') {
    centre = (
      <div className="mn-panel mn-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets/Otter/3D/otter_3d.png" alt="" aria-hidden width={72} height={72} className="mn-bob" style={{ display: 'block', margin: '0 auto 10px' }} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <h2 className="mn-h2 mn-px">We&apos;re Doing Some Maintenance</h2>
        <p className="mn-p mn-tx">We&apos;ll be back shortly</p>
      </div>
    );
    bar = <button type="button" className="mn-btn mn-px is-wide focus:outline-none" onClick={() => { setPhase('loading'); void load(); }}>Try again</button>;
  } else if (phase === 'nogame') {
    centre = (
      <div className="mn-panel mn-card">
        <h2 className="mn-h2 mn-px">No Game Yet Today</h2>
        <p className="mn-p mn-tx">7 questions go live at 06:00 UTC. Come back and grow your placard</p>
        <Countdown prefix="Next check in" />
      </div>
    );
  } else if (phase === 'intro' && game) {
    const started = answeredCount > 0;
    const replay = pendingReplay?.run ?? today?.replay ?? null;
    const boardTotal = pendingReplay ? pendingReplay.boardTotal : today?.board_total;
    centre = (
      <div className="mn-panel mn-card">
        <div className="mn-kicker mn-px mn-intro-kicker">MUNillion #{game.number} · {replay ? `Replay ${replay}` : formatDate(game.date)}</div>
        <h2 className="mn-h2 mn-px" style={{ marginTop: '1vh' }}>{started ? 'Pick Up Where You Left Off' : replay ? 'Play Again' : "Today's 7 Questions"}</h2>
        {replay ? (
          <p className="mn-p mn-tx">Just for fun this time. Your first score{typeof boardTotal === 'number' ? ` of ${boardTotal}` : ''} keeps your place on the leaderboard</p>
        ) : (
          <p className="mn-p mn-tx">
            <span className="mn-wide-only">{secondsWord(questionSeconds)} seconds each, one answer per question. Rare answers make your placard grow, and one answer on every list wins The Gavel</span>
            <span className="mn-phone-only">{secondsWord(questionSeconds)} seconds each. One answer on every list wins The Gavel</span>
          </p>
        )}
        {!signedIn ? (
          <p className="mn-p mn-tx mn-intro-sign">
            <button type="button" className="mn-link mn-tx focus:outline-none" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', fontSize: 'inherit' }} onClick={() => { if (competitive) { setCompAsk(true); return; } rememberSaveAfterAuth(); openAuth({ next: '/munillion' }); }}>
              Sign in
            </button>{' '}{competitive ? "to play today's competitive game" : <>to keep your streak<span className="mn-wide-only"> on every device</span></>}
          </p>
        ) : streak > 0 ? <p className="mn-p mn-tx mn-intro-sign mn-phone-only">{streak} day streak</p> : null}
        {!started ? (
          <div className="mn-row is-center">
            <button type="button" className="mn-btn mn-px is-gold is-small mn-board-btn focus:outline-none" onClick={() => setBoardOpen(true)}><Trophy size={14} strokeWidth={1.5} aria-hidden />Leaderboard</button>
          </div>
        ) : null}
      </div>
    );
    bar = (
      <button type="button" className="mn-btn mn-px is-wide focus:outline-none" disabled={busy} onClick={() => {
        if (competitive && !signedIn) { setCompAsk(true); return; }
        void (pendingReplay ? beginReplay() : openQuestion(pos));
      }}>
        {started ? `Continue with question ${pos}` : replay ? 'Start again' : "Start today's game"}
      </button>
    );
  } else if (phase === 'question' && q) {
    const pct = q.seconds > 0 ? Math.max(0, Math.min(1, remainingMs / (q.seconds * 1000))) : 0;
    centre = (
      <div className="mn-panel mn-card">
        <div className="mn-kicker mn-px">Question {q.position} of {count}</div>
        <h2 className="mn-prompt mn-tx">{q.prompt}</h2>
        {q.hint ? <p className="mn-hint mn-tx">{q.hint}</p> : null}
      </div>
    );
    bar = (
      <>
        {suggestion ? (
          <div className="mn-panel mn-bubble" role="status">
            <div className="mn-tx">Did you mean <b>&ldquo;{suggestion.to}&rdquo;</b>?</div>
            <div className="mn-px">Submit again to confirm, or edit</div>
          </div>
        ) : msg ? (
          <p className="mn-msg mn-tx" role="status" aria-live="polite">{msg}</p>
        ) : missedConf && q.kind === 'conference' ? (
          <div className="mn-panel mn-bubble" role="status" aria-live="polite">
            <div className="mn-tx"><b className="mn-gold">{missedConf}</b> isn&apos;t on Gavelling yet, so it couldn&apos;t count. Add it and it counts for every player, and if you run it, list it yourself</div>
            <div className="mn-row is-center" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="mn-btn mn-px is-gold is-small focus:outline-none"
                onClick={() => {
                  // the tab opens inside the click, before anything is awaited (pop-up blockers)
                  window.open(ADD_CONFERENCE_HREF, '_blank', 'noopener');
                  void munConfAdd(missedConf, 'now').catch(() => {});
                  setConfMisses((m) => m.filter((x) => x.toLowerCase() !== missedConf.toLowerCase()));
                  setMissedConf(null);
                  inputRef.current?.focus();
                }}
              >
                Add it to Gavelling
              </button>
            </div>
          </div>
        ) : null}
        <form key={shake} className={`mn-answer-row${shake ? ' mn-shake' : ''}`} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className={`mn-timer mn-px${remaining <= 5 ? ' is-low' : ''}`} aria-label={`${remaining} seconds left`}>
            <svg viewBox="0 0 60 60" aria-hidden>
              <circle cx="30" cy="30" r="28.33" fill="none" stroke={remaining <= 5 ? '#FF8FA3' : '#EED98A'} strokeWidth="3.34" pathLength={100} strokeDasharray={`${pct * 100} 100`} />
            </svg>
            {remaining}
          </div>
          <input
            ref={inputRef}
            className="mn-input mn-tx"
            value={input}
            onChange={(e) => { setInput(e.target.value); if (msg) setMsg(null); if (suggestion) setSuggestion(null); }}
            placeholder={q.kind === 'number' ? 'A number' : 'Type one answer'}
            inputMode={q.kind === 'number' ? 'numeric' : 'text'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={120}
            aria-label="Your answer"
          />
          <button type="submit" className="mn-btn mn-px focus:outline-none" disabled={busy || !input.trim()}>Raise</button>
        </form>
        <div className="mn-row is-center">
          <button type="button" className="mn-btn mn-px is-ghost is-small focus:outline-none" disabled={busy} onClick={() => void giveUp('skipped')}>Pass</button>
          {q.kind === 'conference' ? <AddConferenceButton /> : null}
        </div>
      </>
    );
  } else if (phase === 'growing' && result) {
    centre = (
      <div className="mn-panel mn-card mn-result mn-growing">
        <div className="mn-kicker mn-px">Question {result.position} of {count}</div>
        <p className="mn-grow-answer mn-tx">{result.reason === 'correct' ? (result.label || result.typed) : result.reason === 'late' ? 'Out of time' : 'Passed'}</p>
        <div className="mn-grow-dots mn-px" aria-label="Raising your placard"><span>.</span><span>.</span><span>.</span></div>
      </div>
    );
    bar = <div className="mn-btn mn-px is-wide is-waiting" aria-hidden>Raising your placard</div>;
  } else if (phase === 'result' && result) {
    const meta = tierMeta(result.tier);
    const resQ = questions.find((x) => x.position === result.position);
    const last = result.position >= count;
    centre = (
      <div key={`r-${result.position}`} className="mn-panel mn-card mn-result">
        <div className="mn-kicker mn-px">Question {result.position} of {count}</div>
        <div className="mn-result-icon" style={{ marginTop: '1vh' }}><TierIcon tier={result.tier} size={72} label={meta.name} /></div>
        <div className="mn-tier-name mn-px">{result.trick ? 'Too Smart' : meta.name}</div>
        <div className={`mn-points mn-px${result.tier === 0 ? ' is-zero' : ''}`}>+<CountUp to={result.tier} /></div>
        <p className="mn-line mn-tx">
          {result.reason === 'late' ? 'Out of time' : result.reason === 'skipped' ? 'You passed on this one' : (
            <>
              <CountryFlag country={result.country} />
              {result.slug ? <><a href={conferenceHref(result.slug)} target="_blank" rel="noopener noreferrer">{result.label}</a>{result.sub ? ` · ${result.sub}` : ''}</> : null}
              {!result.slug ? `${result.label ?? ''}${result.sub ? ` · ${result.sub}` : ''}` : null}
              {result.slug && result.country ? ` · ${result.country}` : null}
              <br />{result.trick ? 'Nice try. That is the game, not a word' : meta.line}
            </>
          )}
        </p>

      </div>
    );
    bar = (
      <div className="mn-row is-center" style={{ marginTop: 0 }}>
        <button type="button" className="mn-btn mn-px is-wide focus:outline-none" style={{ flex: 1 }} disabled={busy} onClick={() => void goNext()}>
          {last ? 'See your results' : 'Next question'}
        </button>
        {resQ?.kind === 'conference' ? <AddConferenceButton small={false} /> : null}
      </div>
    );
  } else if (phase === 'summary' && game) {
    centre = (
      <div className="mn-panel mn-summary">
        <div className="mn-kicker mn-px">MUNillion #{game.number} · {today?.replay ? `Replay ${today.replay}` : formatDate(game.date)}</div>
        <div className="mn-total mn-px">{total}<small> / {MAX_POINTS}</small></div>
        <p className="mn-p mn-tx" style={{ marginTop: 6 }}>
          {today?.replay && typeof today.board_total === 'number'
            ? `Your leaderboard score stays ${today.board_total}`
            : `${streak} day${streak === 1 ? '' : 's'} in a row`}
        </p>
        <div className="mn-icons">
          {questions.map((x) => {
            const t = answers[x.position]?.tier ?? 0;
            return (
              <figure key={x.position}>
                <TierIcon tier={t} size={34} label={`Question ${x.position}: ${tierMeta(t).name}`} />
                <figcaption className="mn-px">{t}</figcaption>
              </figure>
            );
          })}
        </div>
        <div className="mn-row is-center">
          {!today?.replay ? <button type="button" className="mn-btn mn-px focus:outline-none" onClick={() => void share()}>Share your score</button> : null}
          {!game.preview && !competitive ? (
            <button type="button" className={`mn-btn mn-px focus:outline-none${today?.replay ? '' : ' is-ghost'}`} disabled={busy} onClick={() => (signedIn ? enterReplay() : setReplayAsk(true))}><RotateCcw size={15} strokeWidth={1.5} aria-hidden />Play again</button>
          ) : null}
          <button type="button" className="mn-btn mn-px is-gold mn-board-btn focus:outline-none" onClick={() => setBoardOpen(true)}><Trophy size={16} strokeWidth={1.5} aria-hidden />Leaderboard</button>
          {!signedIn ? (
            <button type="button" className="mn-btn mn-px is-ghost focus:outline-none" onClick={() => { rememberSaveAfterAuth(); openAuth({ next: '/munillion' }); }}>Sign in to save your streak</button>
          ) : (
            <Link className="mn-btn mn-px is-ghost focus:outline-none" href="/account/games">Your past games</Link>
          )}
          {preview && game.preview ? (
            <button type="button" className="mn-btn mn-px is-gold is-small focus:outline-none" onClick={() => void resetMyPlay()}>Reset my play</button>
          ) : null}
        </div>
        <Countdown prefix="Next game in" />
        {wide ? null : <ForYouConferences rows={forYou} side={false} />}
        <RevealList reveal={reveal} />
      </div>
    );
  }

  return (
    // phones: before the first answer the empty Points and Streak boxes step aside to give the card room
    <div className={`mn-stage${phase === 'intro' || phase === 'loading' || phase === 'error' || phase === 'nogame' ? ' is-door' : ''}${phase === 'intro' && streak === 0 && answeredCount === 0 ? ' is-quiet-hud' : ''}${phase === 'summary' ? ' is-done' : ''}`} ref={stageRef}>
      <div className="mn-bg" aria-hidden />
      <div className="mn-shade" aria-hidden />
      <div className="mn-motes" aria-hidden>
        {MOTES.map((m, i) => (
          <span
            key={i}
            className={`mn-mote${m.paper ? ' is-paper' : ''}`}
            style={{ left: `${m.left}%`, '--d': `${m.d}s`, '--delay': `${m.delay}s`, '--x': `${m.x}px` } as CSSProperties}
          />
        ))}
      </div>
      {handLayer}
      {phase === 'growing' || phase === 'result' ? (
        <div className="mn-climb" ref={climbRef} aria-hidden>
          <div className="mn-climb-rail"><div className="mn-climb-fill" ref={fillRef} /></div>
          {RUNG_TIERS.map((t, i) => (
            <div key={t} className="mn-climb-rung" data-rung={i + 1} style={{ bottom: `${((i + 1) / 5.6) * 100}%` }}>
              <span className="mn-climb-icon"><TierIcon tier={t} size={20} /></span>
              <span className="mn-climb-name mn-px">{tierMeta(t).name}</span>
            </div>
          ))}
          <div className="mn-climb-marker" ref={markerRef}><span /></div>
        </div>
      ) : null}
      {burst && burst.bits.length ? (
        <div className="mn-burst" key={burst.key} aria-hidden>
          {burst.bits.map((b, i) => (
            <span key={i} className="mn-bit" style={{ '--bx': b.bx, '--by': b.by, '--br': b.br, '--c': b.c, animationDelay: b.delay } as CSSProperties} />
          ))}
        </div>
      ) : null}
      {burst?.flash ? <div className="mn-flash" key={`f-${burst.key}`} aria-hidden /> : null}
      <div className="mn-scan" aria-hidden />

      <div>
        {phase === 'intro' || phase === 'nogame' || phase === 'loading' || phase === 'error' ? header : null}
        {competitive && (phase === 'intro' || phase === 'summary') ? <CompetitiveBanner seconds={questionSeconds} /> : null}
      </div>
      {phase !== 'loading' ? hud : <div />}
      <div className="mn-main">
        <section className="mn-centre" aria-label="MUNillion">{centre}</section>
        {side}
        {wide && phase === 'summary' && game ? <ForYouConferences rows={forYou} side /> : null}
      </div>
      <div className="mn-bar-zone">{bar}</div>
      {addPopup}
      {competitive ? null : replayPopup}
      {compAsk && competitive && !signedIn && !gatesBlocking ? (
        <CompetitiveSignupPopup seconds={questionSeconds} onEmail={compEmail} onLogIn={compLogIn} onClose={compClose} />
      ) : null}
      {placeModal}
      {gatesBlocking ? null : savedModal}
      {boardOpen && (phase === 'intro' || phase === 'summary') ? (
        <Leaderboard signedIn={signedIn} preview={!!(preview && game?.preview)} refreshKey={boardKey} onClose={() => setBoardOpen(false)} />
      ) : null}
      {slow && phase !== 'loading' ? <div className="mn-wait mn-px" role="status">Still connecting<span className="mn-wait-dots" aria-hidden /></div> : null}
    </div>
  );
}
