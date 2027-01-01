'use client';

/**
 * The organiser dashboard as a launch track (Option C, Peter, 4 Dec 2026;
 * render: https://claude.ai/artifact/1NTkEmaKBvtqq6tDq5qVrM).
 *
 *   ┌ track: Page · Committees · Applications · Payments · Share · Chairs · Verified ┐
 *   ├ Step N of 6 (done right here, "Next step" moves on) ──┬ the live page on a phone ┤
 *   └ at the very end only: Applicants Against Target · Where Applicants Come From · Money Received
 *
 * The steps are always walked in order (owner, 17 Dec 2026): a conference
 * that has never walked the track opens at step 1 even where it is already
 * done, "Next step" moves on, a step that is done still shows its content
 * (add more committees, say), and the step the organiser is on is remembered
 * per conference on this browser. The numbers (applicants, sources, money and
 * the applications received) stay hidden while a step remains and rise in
 * from the bottom once every step is done or moved past. A verified
 * conference sees the ending instead: the road to its first day, "Fill Your N
 * Seats" and three moves, the phone and the three cards, bigger.
 *
 * There is no tour step any more: the first time a conference is opened, and
 * once the founders' welcome is closed, SidebarWalkthrough lights the left
 * menu (its "Got it" stamps the tour, so Communications and Store count as
 * visited and the checklist's `tour` key is done).
 *
 * The payments step runs Christian's PaymentFlow INSIDE its card (its `inline`
 * mode, no pop-up): while it runs the footer offers only "Set up payments later",
 * and once the flow is finished "Next step" appears.
 *
 * Until the track's own data has loaded, grey skeletons in the track's shape
 * show (LaunchSkeleton, also used by the page while the dashboard's reads are
 * in): never the old dashboard, never a step that looks undone for a second.
 *
 * Which steps are done is the dashboard's own checklist (the server's
 * conference_setup_status() and its client twins), passed in; this file adds
 * only what the database does not know yet: Share is done once the organiser
 * shares, and a step the organiser moved past ("Next step" on a step that is
 * not done) is remembered. Both live in the database since 17 Dec 2026
 * (conferences.shared_at and launch_skipped, written only by
 * mark_organiser_visit 'share' and 'skip:<key>') and are merged with this
 * browser's copy, which stays as the instant tick and the fallback.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Check, Wallet,
} from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useManage } from '@/app/manage/[slug]/manageContext';
import PaymentFlow from '@/app/manage/[slug]/financials/onboarding/PaymentFlow';
import { useConferencePublicUrl } from '@/components/conferences/ShareConferenceLink';
import { hasVisitedOrganiserPage, markOrganiserVisit } from '@/lib/organiserVisits';
import UntoldSeatsRow from '../UntoldSeatsRow';
import EmptyQuestionsRow from '../EmptyQuestionsRow';
import { LAUNCH_CSS, GoButton, NextStepButton, type Tone } from './launchKit';
import type { LaunchStepKey } from './launchTypes';
import { useLaunchData, type LaunchAppRow } from './useLaunchData';
import { PageStep, PAGE_CSS } from './PageStep';
import { CommitteesStep, COMMITTEES_CSS } from './CommitteesStep';
import { ApplicationsStep, APPS_CSS } from './ApplicationsStep';
import { ShareStep, SHARE_CSS } from './ShareStep';
import { ChairsStep, CHAIRS_CSS } from './ChairsStep';
import { SidebarWalkthrough } from './SidebarWalkthrough';
import { PagePhone, PhoneCard, PHONE_CSS } from './PhonePreview';
import ShareModal from '../ShareModal';
import OrganiserHome from '../_home/OrganiserHome';
import type { ActivityEvent } from '../_home/activity';
import { DAY_MS, dayStart, isComing, isDelegate, milestonesOf, parseDay, placesOf, seriesOf, type HomeCommittee } from '../_home/homeModel';
import { useHomeData } from '../_home/useHomeData';
import { committeeEmblemSrc } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { committeeShort } from '@/app/manage/[slug]/applications/delegations/kit';
import { activePhaseFee } from '@/lib/finance';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';

const STEPS: { k: LaunchStepKey; short: string; title: string; line: string; art: GavelIconName }[] = [
  { k: 'page', short: 'Page', title: 'Set Up Your Conference Page', line: 'This is what delegates see first. It saves as you go.', art: 'frame' },
  { k: 'committees', short: 'Committees', title: 'Add Your Committees', line: 'Press one below, or make your own. You can add more any time.', art: 'gavel' },
  { k: 'applications', short: 'Applications', title: 'Set Up Applications', line: 'Delegates first. Set the dates, the price and the questions right here.', art: 'clipboard' },
  { k: 'financials', short: 'Payments', title: 'Choose How You Get Paid', line: 'Your bank, your currency and how people pay you.', art: 'coins' },
  { k: 'share', short: 'Share', title: 'Share Your Conference Link', line: 'One link for your bio and group chats, plus a delegate badge, a WhatsApp message and a QR poster.', art: 'megaphone' },
  { k: 'chairs', short: 'Chairs', title: 'Your Chairs and Team', line: 'Invite the chairs you already have, or post the positions on the Job Board.', art: 'badges' },
];
const STEP_KEYS = STEPS.map(s => s.k);
/** The ways money reaches a conference, one coloured card each. */
const PAY_FACTS: { art: GavelIconName; t: string; s: string; tone: Tone }[] = [
  { art: 'card', t: 'By card', s: 'Straight to your bank, through Stripe', tone: 'sky' },
  { art: 'receipt', t: 'Their own way', s: 'People pay you directly and send proof', tone: 'clay' },
  { art: 'chart', t: 'All in one place', s: 'Every payment shows up in Financials', tone: 'sage' },
];
const isStepKey = (v: string | null): v is LaunchStepKey => !!v && (STEP_KEYS as string[]).includes(v);

const SHELL_CSS = `
.lt-track{padding:18px 22px 14px;margin-bottom:12px;display:flex;align-items:flex-start;flex:none}
.lt-cst{flex:1;display:flex;flex-direction:column;align-items:center;gap:7px;position:relative;font:600 14px var(--font-brand),sans-serif;color:#5C5248;text-align:center;background:none;border:0;padding:0;cursor:pointer}
.lt-cst:focus{outline:none}
.lt-cst:focus-visible .lt-dsc{outline:2px solid #B6871F;outline-offset:3px}
.lt-cst:before{content:"";position:absolute;top:18px;right:50%;width:100%;height:4px;background:#E5DCC8;border-radius:2px;z-index:0}
.lt-cst:first-child:before{display:none}
.lt-cst.lt-d:before,.lt-cst.lt-c:before{background:#EED98A}
.lt-dsc{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;position:relative;z-index:1;background:#F0EADB;box-shadow:0 0 0 5px #fff;color:#5C5248;font-weight:800;font-size:16px}
.lt-cst.lt-d .lt-dsc{background:#EED98A;color:#1C1410}
.lt-cst.lt-d{color:#1C1410}
.lt-cst.lt-d .lt-dsc svg{width:17px;height:17px;stroke-width:2.6}
.lt-cst.lt-c .lt-dsc{background:#1B3828;color:#EED98A}
.lt-cst.lt-c{color:#1C1410;font-weight:800}
.lt-cst.lt-p .lt-dsc{box-shadow:inset 0 0 0 2px #EED98A,0 0 0 5px #fff}
.lt-cst.lt-v{cursor:default}
.lt-cst.lt-v .lt-dsc{background:#fff}
.lt-grid{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 314px;grid-template-rows:minmax(0,1fr) auto;gap:12px;min-height:0}
/* The step stands on white; every section on it has a colour of its own (Peter, 29 Dec 2026: "still
   have the white background on there but make the different sections pop more"). */
.lt-card.lt-right{background:#F1E2B4}
.lt-hero{grid-column:1;grid-row:1;padding:26px 32px 22px;display:flex;flex-direction:column;min-height:0}
.lt-hd{margin-bottom:18px;flex:none;position:relative;padding-inline-end:140px}
.lt-hd .lt-art{position:absolute;inset-inline-end:6px;top:-44px}
.lt-box{background:#fff;border-radius:20px;padding:18px 22px 20px;box-shadow:0 1px 2px rgba(60,44,20,.12),0 14px 26px -16px rgba(60,44,20,.42);min-width:0}
.lt-box[data-tone=gold]{background:#FAE6A6}.lt-box[data-tone=sage]{background:#CFE6D2}.lt-box[data-tone=sky]{background:#CBE2F5}.lt-box[data-tone=clay]{background:#F9D5C0}.lt-box[data-tone=plum]{background:#E6D6EC}
.lt-box[data-tone] .lt-input{background:#fff}
.lt-box .lt-lab{font-size:14px;font-weight:700}
.lt-sech{display:flex;align-items:center;gap:12px;margin:0 0 14px}
.lt-sech h3{margin:0;flex:1;min-width:0;font-size:21px;font-weight:800;letter-spacing:-.02em;line-height:1.15;color:#1C1410}
.lt-sech img{margin:-4px 0 -4px -4px;flex:none}
.lt-duo{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,320px);gap:14px;align-items:start}
.lt-aside{display:grid;gap:14px}
.lt-fact{display:flex;gap:14px;align-items:center;font-size:15px;line-height:1.45;color:#3A2E24;padding:14px 16px}
.lt-payhead{display:flex;align-items:center;gap:22px;flex-wrap:wrap;padding:24px 28px}
.lt-payhead>span{flex:1 1 260px;font-size:17px;line-height:1.45;color:#3A2E24}
.lt-payhead>span b{display:block;margin-bottom:2px;font-size:26px;font-weight:800;letter-spacing:-.025em;line-height:1.15;color:#1C1410}
.lt-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:14px}
.lt-big{display:flex;flex-direction:column;align-items:flex-start;padding:22px 22px 24px;font-size:16px;line-height:1.45;color:#3A2E24}
.lt-big b{display:block;margin:14px 0 2px;font-size:20px;font-weight:800;letter-spacing:-.02em;color:#1C1410}
@media (max-width:899px){.lt-three{grid-template-columns:minmax(0,1fr)}.lt-big{flex-direction:row;align-items:center;gap:16px;padding:16px}.lt-big b{margin-top:0}.lt-big img{width:64px!important;height:64px!important}.lt-payhead{padding:18px 16px;gap:14px}}
.lt-fact b{display:block;font-size:16px;font-weight:800;color:#1C1410}
@media (max-width:1240px){.lt-duo{grid-template-columns:minmax(0,1fr)}.lt-aside{grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}}
.lt-stp{font-size:15px;font-weight:700;color:#8A6614;display:flex;align-items:center;gap:8px}
.lt-stp i{font-style:normal;color:#1d6b3c}
.lt-hero h2{margin:4px 0 0;font-size:clamp(28px,3vw,42px);font-weight:800;letter-spacing:-.035em;line-height:1.1}
.lt-hero .lt-sb{font-size:clamp(15px,1.25vw,17.5px);line-height:1.45;color:#5C5248;margin:8px 0 0;max-width:68ch;text-wrap:pretty}
.lt-body{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;margin:0 -8px;padding:2px 8px 0;display:flex;flex-direction:column}
.lt-body>*{flex-shrink:0}
.lt-body>.lt-go{align-self:flex-start}
.lt-foot{display:flex;align-items:center;gap:20px;padding:18px 8px 2px;margin:auto -8px 0;flex:none;flex-wrap:wrap;position:sticky;bottom:0;background:#fff;z-index:5}
.lt-rk{margin-left:auto;font-size:15.5px;color:#5C5248}
.lt-rk b{color:#1C1410;font-weight:700}
.lt-right{grid-column:2;grid-row:1/3;display:flex;flex-direction:column;min-height:0;padding:20px 22px}
.lt-left{margin:0;font-size:15px;line-height:1.5;color:#5C5248;flex:none}
.lt-left b{color:#1C1410;font-weight:800;margin-inline-end:4px}
@media (min-width:1101px){.lt-grid.lt-solo{grid-template-rows:minmax(0,1fr)}.lt-grid.lt-solo .lt-right{grid-row:1}}
.lt-rise{animation:lt-rise .3s var(--lt-ease) both}
@keyframes lt-rise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.lt-bone{border-radius:10px;background:linear-gradient(90deg,#EDE7D8 30%,#F6F1E6 50%,#EDE7D8 70%);background-size:300% 100%;animation:lt-shim 1.5s ease-in-out infinite}
@keyframes lt-shim{from{background-position:100% 0}to{background-position:0 0}}
.lt-skph{position:absolute;left:50%;top:60px;width:240px;bottom:80px;margin-left:-120px;border-radius:44px}
.lt-skcst{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px}
@media (max-width:1100px){
  .lt-grid{grid-template-columns:minmax(0,1fr);grid-template-rows:auto}
  .lt-hero,.lt-right,.lt-cards{grid-column:1;grid-row:auto}
  .lt-right{min-height:640px}
  .lt-track{overflow-x:auto}
  .lt-cst{min-width:88px}
  .lt-hero{padding:22px 20px 20px}
  .lt-hd{padding-inline-end:104px}.lt-hd .lt-art{width:92px!important;height:92px!important;top:-30px;inset-inline-end:-4px}
}
/* Phones: all seven circles fit, only the step you are on keeps its word. */
@media (max-width:699px){
  .lt-track{overflow:visible;padding:14px 8px 12px}
  .lt-cst{min-width:0;font-size:14px}
  .lt-dsc{width:34px;height:34px;font-size:14.5px;box-shadow:0 0 0 4px #fff}
  .lt-cst:before{top:15px}
  .lt-cl{white-space:nowrap}
  .lt-cst:not(.lt-c) .lt-cl{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .lt-cst.lt-v svg{width:34px;height:34px}
  .lt-hero{padding:20px 14px 16px}.lt-box{padding:16px 14px}
  .lt-hd .lt-sb{margin-inline-end:-96px}
  .lt-sech{flex-wrap:wrap}.lt-sech h3{flex:1 1 0}.lt-sech .lt-tbd{flex:1 1 100%}
}
@media (max-height:839px) and (min-width:1101px){
  .lt-track{padding:14px 22px 11px}.lt-hero{padding:18px 26px 14px}.lt-hero h2{font-size:30px}.lt-hd{margin-bottom:14px}.lt-hd .lt-art{width:108px!important;height:108px!important;top:-36px}.lt-box{padding:14px 18px 16px}.lt-sech{margin-bottom:10px}.lt-sech h3{font-size:19px}.lt-foot{padding-top:12px}.lt-go.big{height:48px;font-size:16.5px}
}
`;

/** The track's shape in grey: the step bar, the step card and the phone. Shown until the data is in. */
function TrackBones() {
  return (
    <nav className="lt-card lt-track" aria-hidden>
      {STEPS.map(s => (
        <span key={s.k} className="lt-skcst">
          <span className="lt-bone" style={{ width: 38, height: 38, borderRadius: '50%' }} />
          <span className="lt-bone" style={{ width: 58, height: 11 }} />
        </span>
      ))}
      <span className="lt-skcst">
        <span className="lt-bone" style={{ width: 38, height: 38, borderRadius: '50%' }} />
        <span className="lt-bone" style={{ width: 46, height: 11 }} />
      </span>
    </nav>
  );
}

function HeroBones() {
  return (
    <div aria-hidden style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0 }}>
      <span className="lt-bone" style={{ width: 96, height: 13 }} />
      <span className="lt-bone" style={{ width: 'min(380px,70%)', height: 28 }} />
      <span className="lt-bone" style={{ width: 'min(560px,90%)', height: 14 }} />
      <span className="lt-bone" style={{ width: 'min(480px,76%)', height: 14 }} />
      <span className="lt-bone" style={{ width: '100%', height: 150, marginTop: 14, borderRadius: 16 }} />
      <span className="lt-bone" style={{ width: 130, height: 42, marginTop: 6, borderRadius: 12 }} />
    </div>
  );
}

/** What shows while the launch track's data loads (the dashboard page uses it too). */
export function LaunchSkeleton() {
  return (
    <div className="lt-root" role="status" aria-label="Loading your launch steps">
      <style>{LAUNCH_CSS + SHELL_CSS + PHONE_CSS}</style>
      <TrackBones />
      <div className="lt-grid lt-solo">
        <section className="lt-card lt-hero"><HeroBones /></section>
        <div className="lt-card lt-right"><span className="lt-bone lt-skph" aria-hidden /></div>
      </div>
    </div>
  );
}

function readSet(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[]); } catch { return new Set(); }
}

export interface LaunchStepTruth {
  page: boolean;
  committees: boolean;
  applications: boolean;
  financials: boolean;
  chairs: boolean;
}

/** What the checkmark still waits for, in the words of the step bar (keys from verification_pending). */
const PENDING_WORDS: Record<string, string> = {
  page: 'your conference page',
  committees: 'a committee',
  applications: 'open applications',
  share: 'sharing your link',
  financials: 'a payment method',
  chairs: 'a chair or a chair position',
  tour: 'the menu tour',
};

export default function LaunchDashboard({
  conference, slug, apps, also, truth, statusKeys, statusLoaded, onChairsProgress, onFinishedChange, activity, now,
}: {
  conference: Conference;
  slug: string;
  apps: LaunchAppRow[];
  /** Accepted people who are not delegates, for the finished dashboard. */
  also: { chairs: number; advisors: number; observers: number };
  truth: LaunchStepTruth;
  /** The server's answer per checklist key, read once by the page (conference_setup_status). */
  statusKeys: Record<string, boolean>;
  statusLoaded: boolean;
  /** Chair invites were sent: the page re-reads its invite list so the step turns done. */
  onChairsProgress?: () => void | Promise<void>;
  /** True once every step is done or moved past: the page shows the money then. */
  onFinishedChange?: (finished: boolean) => void;
  /** The "Just Now" feed, null until read, and the page's clock. */
  activity: ActivityEvent[] | null;
  now: number;
}) {
  const { refreshConferenceQuiet, refreshVerification, financialsReadOnly, verification } = useManage();
  const publicUrl = useConferencePublicUrl(conference);
  const data = useLaunchData(conference, publicUrl, statusKeys, statusLoaded);
  const { server, reloadServer, serverLoaded } = data;

  // What the database does not know yet, kept on this browser.
  const passedKey = `gv-launch-passed:${conference.id}`;
  const stepStore = `gv-launch-step:${conference.id}`;
  const [passed, setPassed] = useState<Set<string>>(new Set());
  const [shared, setShared] = useState(false);
  const [toured, setToured] = useState(false);
  // The step this browser was last on: undefined until read, null = never walked the track.
  const [at, setAt] = useState<LaunchStepKey | null | undefined>(undefined);
  // The clock for "has this window closed", read after mount and each minute.
  const [nowMs, setNowMs] = useState(0);
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const t = window.setInterval(tick, 60_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    // localStorage is an external store; read after mount only.
    const read = () => {
      setPassed(readSet(passedKey));
      setShared(localStorage.getItem(`gv-launch-shared:${conference.id}`) === '1');
      setToured(hasVisitedOrganiserPage(conference.id, 'tour'));
      let v: string | null = null;
      try { v = localStorage.getItem(stepStore); } catch { /* private mode: step 1 */ }
      setAt(isStepKey(v) ? v : null);
    };
    read();
  }, [passedKey, stepStore, conference.id]);

  // Merged with the database: a step passed on any browser stays passed.
  const passedAll = useMemo(() => {
    if (server.skipped.length === 0) return passed;
    const all = new Set(passed);
    for (const k of server.skipped) all.add(k);
    return all;
  }, [passed, server.skipped]);

  const done = useMemo<Record<LaunchStepKey, boolean>>(() => ({
    page: truth.page,
    committees: truth.committees || data.committees.length > 0,
    // The server's rule (conference_setup_status): a role switched on whose
    // window has not closed, a window opening later included.
    applications: truth.applications || data.roles.some(r => r.is_enabled && r.role !== 'chair'
      && (!r.applications_close_at || new Date(r.applications_close_at).getTime() > nowMs)),
    // The server's own answer wins where it has the key (launch_track_keys on);
    // this browser's tick still counts so the step lights up at once.
    share: shared || server.shared || server.keys.share === true, // = shareDone below
    financials: truth.financials,
    chairs: truth.chairs,
  }), [truth, data.committees.length, data.roles, shared, nowMs, server]);

  // The walkthrough replaced the tour step: it is done from its stamp (the
  // server's key once the launch keys are on, else Communications and Store both visited).
  const tourDone = toured || !!server.keys.tour;

  // Every step done or moved past: the numbers appear and the track is finished.
  // (Never judged before the track's own data is in: a half-loaded dashboard must not look finished.)
  const allPassed = STEPS.every(s => done[s.k] || passedAll.has(s.k));

  // Ready once the track's own reads are in. The ending is shown from the start only
  // for a track that is already finished when it opens (decided once, not mid-work).
  // (A read that never answers must not leave the card empty: after 6 s it opens anyway.)
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), 6000);
    return () => window.clearTimeout(t);
  }, []);
  const ready = at !== undefined && ((data.loaded && serverLoaded) || waited);
  const finished = ready && allPassed;
  useEffect(() => { onFinishedChange?.(finished); }, [finished, onFinishedChange]);
  const [endInit, setEndInit] = useState<boolean | null>(null);
  if (ready && endInit === null) setEndInit(allPassed);
  const [endPick, setEndPick] = useState<boolean | null>(null);
  const showEnd = endPick ?? endInit ?? false;

  // The walkthrough is the tour: an organiser who has reached the end has been shown the
  // menu, so the tour is stamped here if it is not yet (once, never for a verified conference).
  const tourStamped = useRef(false);
  useEffect(() => {
    if (!ready || !showEnd || conference.is_verified || tourDone || tourStamped.current) return;
    tourStamped.current = true;
    void markOrganiserVisit(conference.id, 'tour').then(() => { setToured(true); reloadServer(); void refreshVerification(); });
  }, [ready, showEnd, conference.is_verified, conference.id, tourDone, reloadServer, refreshVerification]);

  // Never walked: step 1, even where it is already done.
  const current: LaunchStepKey | null = !ready || showEnd ? null : (at ?? 'page');

  const go = useCallback((k: LaunchStepKey) => {
    setAt(k);
    setEndPick(false);
    try { localStorage.setItem(stepStore, k); } catch { /* this visit only */ }
  }, [stepStore]);

  // A step that is not done and is moved past is remembered ("Next step").
  const markPassed = useCallback((k: LaunchStepKey) => {
    if (done[k]) return;
    setPassed(prev => {
      const next = new Set(prev); next.add(k);
      try { localStorage.setItem(passedKey, JSON.stringify([...next])); } catch { /* private mode: this visit only */ }
      return next;
    });
    void markOrganiserVisit(conference.id, `skip:${k}`).then(reloadServer);
    void refreshVerification();
  }, [passedKey, refreshVerification, done, conference.id, reloadServer]);

  // Share is done the moment the link is copied or shared (from the step, the
  // phone's heading or the WhatsApp message) AND when the organiser moves on
  // from the step with "Next step". The tick is local at once, the stamp goes
  // to the database once (mark_organiser_visit 'share'); already done = nothing sent.
  const shareDone = shared || server.shared || server.keys.share === true;
  const markShared = useCallback(() => {
    // A private page has nothing to share: never stamp it (the Share step offers Publish instead).
    if (shareDone || !conference.is_public) return;
    setShared(true);
    try { localStorage.setItem(`gv-launch-shared:${conference.id}`, '1'); } catch { /* this visit only */ }
    void markOrganiserVisit(conference.id, 'share').then(() => { reloadServer(); void refreshVerification(); });
  }, [shareDone, conference.id, conference.is_public, reloadServer, refreshVerification]);

  // "Next step": the next one in order; from the last, any step still open, else the end.
  const goNext = useCallback((k: LaunchStepKey) => {
    if (k === 'share' && conference.is_public) markShared(); else markPassed(k);
    const i = STEP_KEYS.indexOf(k);
    // The next step starts at its top, not where the last one's button was (Christian's test run, 26 Dec 2026).
    window.scrollTo({ top: 0 });
    if (i < STEPS.length - 1) { go(STEPS[i + 1].k); return; }
    const open = STEPS.find(s => s.k !== k && !done[s.k] && !passedAll.has(s.k));
    if (open) go(open.k);
    else setEndPick(true);
  }, [markShared, markPassed, go, done, passedAll, conference.is_public]);

  // The payments step runs Christian's PaymentFlow inside its card. The mode is decided ONCE when
  // the step is entered and kept until it is left: "done" flips in the middle of the flow (after
  // its fifth step is saved) and must neither change the mode nor take the flow away.
  // 'closed' = the flow has been finished (or never opened): the step shows its summary.
  const [payFlow, setPayFlow] = useState<'welcome' | 'payment' | 'closed' | null>(null);
  useEffect(() => {
    if (current !== 'financials') {
      if (payFlow !== null) setPayFlow(null); // eslint-disable-line react-hooks/set-state-in-effect
      return;
    }
    if (payFlow === null) setPayFlow(done.financials ? 'closed' : 'welcome');
  }, [current, payFlow, done.financials]);
  const payRunning = payFlow === 'welcome' || payFlow === 'payment';

  const css = <style>{LAUNCH_CSS + SHELL_CSS + PAGE_CSS + COMMITTEES_CSS + APPS_CSS + SHARE_CSS + CHAIRS_CSS + PHONE_CSS}</style>;
  const chairsProgress = useCallback(() => {
    void onChairsProgress?.();
    void refreshVerification();
  }, [onChairsProgress, refreshVerification]);

  // The finished dashboard (Round 4, 22 Dec 2026): for a verified conference, and for one whose
  // steps are all done or moved past. Its own reads run only when it shows.
  const homeOn = ready && (conference.is_verified || current === null);
  const home = useHomeData(conference.id, slug, homeOn);
  const [sharing, setSharing] = useState(false);
  const homeView = useMemo(() => {
    const today = dayStart(new Date(nowMs));
    const start = conference.dates_tbd ? null : parseDay(conference.start_date);
    const delegates = apps.filter(a => isDelegate(a.role));
    const role = data.roles.find(r => r.role === 'delegate');
    const committees: HomeCommittee[] = data.committees.map(c => ({
      id: c.id, name: c.name, short: committeeShort(c.name, c.abbreviation), emblem: committeeEmblemSrc(c.logo_url, c.name, c.abbreviation),
      given: home.given && home.given !== 'none' ? home.given[c.id] ?? 0 : 0, places: c.seats,
    }));
    const bills = home.bills === 'none' ? { paid: 0, open: 0 } : home.bills;
    const year = start ? ` ${start.getFullYear()}` : '';
    const acronym = conference.acronym || conference.full_name;
    return {
      committees,
      days: start ? Math.round((start.getTime() - today.getTime()) / DAY_MS) : null,
      marks: milestonesOf({
        roles: data.roles, start: conference.start_date, tbd: !!conference.dates_tbd, currency: conference.fee_currency, verified: conference.is_verified, today,
        name: year && !acronym.includes(year.trim()) ? `${acronym}${year}` : acronym,
      }),
      places: bills && placesOf({
        accepted: delegates.filter(a => isComing(a.status)).length,
        // The same people the menu's Allocations count shows.
        toAllocate: delegates.filter(a => a.status === 'accepted' && a.attending !== false).length,
        paid: bills.paid, open: bills.open, priced: !!role && activePhaseFee(role).amount > 0,
        committees: data.committees, expected: conference.expected_delegates ?? 0,
      }),
      series: seriesOf(delegates),
      week: delegates.filter(a => a.submitted_at && Date.parse(a.submitted_at) >= nowMs - 7 * DAY_MS).length,
    };
  }, [apps, data.roles, data.committees, conference, home.given, home.bills, nowMs]);
  const shareBox = sharing && <ShareModal conference={conference} onClose={() => { setSharing(false); reloadServer(); void refreshVerification(); }} />;
  const homeScreen = (lead?: ReactNode) => (
    <>
      <UntoldSeatsRow conferenceId={conference.id} slug={slug} />
      <EmptyQuestionsRow roles={data.roles} slug={slug} />
      <OrganiserHome
        slug={slug} name={conference.acronym || conference.full_name} logoUrl={conference.logo_url} isVerified={conference.is_verified}
        {...homeView} lead={lead} also={also} committeesReady={!!home.given && home.given !== 'none'}
        events={activity} now={now} traffic={home.traffic} offers={home.offers}
        phone={<PagePhone slug={slug} />} onShare={conference.is_public ? () => setSharing(true) : null}
      />
      {shareBox}
    </>
  );

  const phone = <PhoneCard data={data} ready={ready} onEdit={current === 'page' ? undefined : () => go('page')} onShare={conference.is_public ? () => setSharing(true) : null} />;

  // The first time a conference is opened (after the founders' welcome is closed).
  const walk = !conference.is_verified && ready && !tourDone && !payRunning && (
    <SidebarWalkthrough
      conferenceId={conference.id}
      slug={slug}
      onDone={() => { setToured(true); reloadServer(); void refreshVerification(); }}
    />
  );

  if (conference.is_verified) {
    // Nothing of the ending is drawn from half-loaded data (0 committees, no dates): grey bones until it is in.
    if (!ready) return <LaunchSkeleton />;
    return (
      <div className="lt-root">
        {css}
        {homeScreen()}
      </div>
    );
  }

  const idx = current ? STEP_KEYS.indexOf(current) : -1;
  const step = idx >= 0 ? STEPS[idx] : null;
  const nextUp = step ? STEPS[idx + 1] : null;

  const renderFooter = (primary: ReactNode, secondary?: ReactNode) => (
    <div className="lt-foot">
      {primary}
      {secondary}
      <span className="lt-rk">
        {nextUp ? <>Next: <b>{nextUp.short}</b></> : <>Then: <b>your blue checkmark</b></>}
      </span>
    </div>
  );
  const nextBtn = (k: LaunchStepKey) => <NextStepButton onClick={() => goNext(k)} />;

  const payFacts = (
    <div className="lt-aside">
      {PAY_FACTS.map(f => <div key={f.t} className="lt-box lt-fact" data-tone={f.tone}><GavelIcon name={f.art} size={58} /><span><b>{f.t}</b>{f.s}</span></div>)}
    </div>
  );

  let body: ReactNode = null;
  if (step) {
    const onNext = () => goNext(step.k);
    switch (step.k) {
      case 'page':
        body = <PageStep key="page" data={data} onDone={onNext} renderFooter={renderFooter} />;
        break;
      case 'committees':
        body = <CommitteesStep data={data} slug={slug} onDone={onNext} onSkip={onNext} renderFooter={renderFooter} />;
        break;
      case 'applications':
        body = <ApplicationsStep data={data} slug={slug} onDone={onNext} renderFooter={renderFooter} />;
        break;
      case 'share':
        body = (
          <>
            <ShareStep data={data} onShared={markShared} />
            {renderFooter(nextBtn('share'))}
          </>
        );
        break;
      case 'financials':
        body = payRunning ? (
          <>
            <div className="lt-duo"><div className="lt-box" data-tone="gold">
            <PaymentFlow
              key={payFlow}
              inline
              conference={conference}
              mode={payFlow === 'payment' ? 'payment' : 'welcome'}
              readOnly={financialsReadOnly}
              onClose={() => { setPayFlow('closed'); void refreshConferenceQuiet(); void refreshVerification(); }}
              onChanged={() => { void refreshConferenceQuiet(); }}
            />
            </div>{payFacts}</div>
            <div className="lt-foot">
              <button type="button" className="lt-link" onClick={onNext}>{done.financials ? 'Finish later' : 'Set up payments later'}</button>
              <span className="lt-rk">
                {nextUp ? <>Next: <b>{nextUp.short}</b></> : <>Then: <b>your blue checkmark</b></>}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="lt-box lt-payhead" data-tone="gold">
            <GavelIcon name={done.financials ? 'seal' : 'key'} size={88} />
            <span><b>{done.financials ? 'Payments Are Set Up' : 'Choose How People Pay'}</b>{done.financials ? 'People can pay you by the ways you chose.' : 'It takes a few short questions.'}</span>
            <GoButton className="big" onClick={() => setPayFlow(done.financials ? 'payment' : 'welcome')} disabled={financialsReadOnly} aria-disabled={financialsReadOnly}>
              <Wallet strokeWidth={1.8} />{done.financials ? 'Change payment method' : 'Get started'}
            </GoButton>
            </div>
            <div className="lt-three">
              {PAY_FACTS.map(f => <div key={f.t} className="lt-box lt-big" data-tone={f.tone}><GavelIcon name={f.art} size={104} /><span><b>{f.t}</b>{f.s}</span></div>)}
            </div>
            {renderFooter(nextBtn('financials'))}
          </>
        );
        break;
      case 'chairs':
        body = <ChairsStep data={data} slug={slug} onDone={onNext} onAddCommittee={() => go('committees')} renderFooter={renderFooter} onProgress={chairsProgress} />;
        break;
    }
  }

  // What the end screen says comes from the server's own count of what the checkmark waits for
  // (verification_pending), never from this browser's ticks: it names what is missing plainly.
  const pending = verification?.pending ?? null;
  const missing = pending ? pending.map(k => PENDING_WORDS[k]).filter((w): w is string => !!w) : [];
  const missingList = missing.length === 0 ? 'a few more steps'
    : missing.length === 1 ? missing[0]
      : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
  const endTitle = !pending
    ? { stp: 'Counting your steps', title: 'Checking Your Steps', line: 'We are counting your steps for the blue checkmark.' }
    : pending.length > 0
      ? { stp: 'Not quite finished', title: 'Almost There', line: `Still needed for your blue checkmark: ${missingList}.` }
      : { stp: 'Every step is done', title: 'Your Blue Checkmark Is on Its Way', line: 'The checkmark appears as soon as the last step is counted. Open any step in the bar above to change it.' };

  return (
    <div className="lt-root">
      {css}
      {!ready ? <TrackBones /> : <nav className="lt-card lt-track" aria-label="Your launch steps">
        {STEPS.map((s, i) => {
          const isDone = done[s.k];
          const isCur = s.k === current;
          const cls = `lt-cst${isDone ? ' lt-d' : ''}${isCur ? ' lt-c' : ''}${!isDone && !isCur && passedAll.has(s.k) ? ' lt-p' : ''}`;
          return (
            <button key={s.k} type="button" className={cls} aria-current={isCur ? 'step' : undefined} onClick={() => go(s.k)}>
              <span className="lt-dsc">{isDone ? <Check /> : i + 1}</span>
              <span className="lt-cl">{s.short}</span>
            </button>
          );
        })}
        <span className="lt-cst lt-v">
          <span className="lt-dsc"><Rosette /></span>
          <span className="lt-cl">Verified</span>
        </span>
      </nav>}

      {!homeOn && <UntoldSeatsRow conferenceId={conference.id} slug={slug} />}
      {!homeOn && <EmptyQuestionsRow roles={data.roles} slug={slug} />}
      {homeOn ? homeScreen(<p className="lt-left"><b>{endTitle.title}</b> {endTitle.line}</p>) : <div className="lt-grid lt-solo">
        <section className="lt-card lt-hero lt-newfill" key={current ?? (ready ? 'end' : 'wait')} aria-labelledby="lt-step-title">
          {!ready ? (
            <HeroBones />
          ) : step ? (
            <>
              <div className="lt-hd">
                <div className="lt-stp">Step {idx + 1} of {STEPS.length}{done[step.k] && <i>Done</i>}</div>
                <h2 id="lt-step-title">{step.title}</h2>
                <p className="lt-sb">{step.line}</p>
                <GavelIcon name={step.art} size={124} className="lt-art" />
              </div>
              <div className="lt-body">{body}</div>
            </>
          ) : null}
        </section>
        <div className="lt-card lt-right">{phone}</div>
      </div>}

      {walk}
      {!homeOn && shareBox}
    </div>
  );
}

/** The checkmark's rosette, grey: a verified conference sees the finished dashboard instead. */
function Rosette() {
  return (
    <svg width="40" height="40" viewBox="0.6 0 22.8 21.2" aria-hidden>
      <path fill="#CFC5B3" d="M12 1.5l2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.9.9 2.9-2.5 1.7-.9 2.9-3-.2L12 19.7l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.9-.9-2.9 2.5-1.7.9-2.9 3 .2z" />
      <path d="M8.2 10.6l2.6 2.6 5-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
