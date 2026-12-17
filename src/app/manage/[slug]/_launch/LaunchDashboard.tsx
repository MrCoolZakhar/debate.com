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
 *
 * LAUNCH_TRACK_LIVE = false restores the previous dashboard grid.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRight, Briefcase, Building2, Check, Palette, Share2, Vote, Wallet,
} from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useManage } from '@/app/manage/[slug]/layout';
import PaymentFlow from '@/app/manage/[slug]/financials/onboarding/PaymentFlow';
import { useConferencePublicUrl } from '@/components/conferences/ShareConferenceLink';
import type { ConferenceMoney } from '@/lib/conferenceMoney';
import { hasVisitedOrganiserPage, markOrganiserVisit } from '@/lib/organiserVisits';
import { LAUNCH_CSS, GoButton, NextStepButton } from './launchKit';
import type { LaunchStepKey } from './launchTypes';
import { useLaunchData, type LaunchAppRow, type LaunchReceived } from './useLaunchData';
import { PageStep, PAGE_CSS } from './PageStep';
import { CommitteesStep, COMMITTEES_CSS } from './CommitteesStep';
import { ApplicationsStep, APPS_CSS } from './ApplicationsStep';
import { ShareStep, SHARE_CSS } from './ShareStep';
import { ChairsStep, CHAIRS_CSS } from './ChairsStep';
import { SidebarWalkthrough } from './SidebarWalkthrough';
import { PhoneCard, PHONE_CSS } from './PhonePreview';
import { LaunchCards, CARDS_CSS } from './LaunchCards';
import { LaunchEnding, ENDING_CSS } from './LaunchEnding';

/** The kill switch: false shows the dashboard as it was before 4 Dec 2026. */
export const LAUNCH_TRACK_LIVE = true;

const STEPS: { k: LaunchStepKey; short: string; title: string; line: string; icon: typeof Palette }[] = [
  { k: 'page', short: 'Page', title: 'Set Up Your Conference Page', line: 'This is what delegates see first. It saves as you go.', icon: Palette },
  { k: 'committees', short: 'Committees', title: 'Add Your Committees', line: 'Press the plus to add one. You can add more any time.', icon: Building2 },
  { k: 'applications', short: 'Applications', title: 'Set Up Applications', line: 'Delegates first. Set the dates, the price and the questions right here.', icon: Vote },
  { k: 'financials', short: 'Payments', title: 'Choose How You Get Paid', line: 'Your bank, your currency and how people pay you.', icon: Wallet },
  { k: 'share', short: 'Share', title: 'Share Your Conference Link', line: 'One link for your bio and group chats, plus a delegate badge, a WhatsApp message and a QR poster.', icon: Share2 },
  { k: 'chairs', short: 'Chairs', title: 'Your Chairs and Team', line: 'Invite the chairs you already have, or post the positions on the Job Board.', icon: Briefcase },
];
const STEP_KEYS = STEPS.map(s => s.k);
const isStepKey = (v: string | null): v is LaunchStepKey => !!v && (STEP_KEYS as string[]).includes(v);

const SHELL_CSS = `
.lt-track{padding:14px 22px 12px;margin-bottom:14px;display:flex;align-items:flex-start;flex:none}
.lt-cst{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;position:relative;font:600 12px var(--font-brand),sans-serif;color:#7A6E5E;text-align:center;background:none;border:0;padding:0;cursor:pointer}
.lt-cst:focus{outline:none}
.lt-cst:focus-visible .lt-dsc{outline:2px solid #B6871F;outline-offset:3px}
.lt-cst:before{content:"";position:absolute;top:18px;right:50%;width:100%;height:4px;background:#E2DACA;border-radius:2px;z-index:0}
.lt-cst:first-child:before{display:none}
.lt-cst.lt-d:before,.lt-cst.lt-c:before{background:linear-gradient(90deg,#EED98A,#B6871F)}
.lt-dsc{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;position:relative;z-index:1;background:#EDE7D8;box-shadow:var(--lt-inSm),0 0 0 4px #FAF8F3;color:#9A8A78;font-weight:800;font-size:13px}
.lt-cst.lt-d .lt-dsc{background:linear-gradient(135deg,#EED98A,#B6871F);color:#1C1410;box-shadow:0 0 0 4px #FAF8F3}
.lt-cst.lt-d .lt-dsc svg{width:17px;height:17px;stroke-width:2.6}
.lt-cst.lt-c .lt-dsc{background:#1B3828;color:#EED98A;animation:lt-pulse 2.4s infinite}
.lt-cst.lt-c{color:#1C1410;font-weight:700}
.lt-cst.lt-p .lt-dsc{box-shadow:var(--lt-inSm),0 0 0 4px #FAF8F3,0 0 0 6px #EED98A}
.lt-cst.lt-v{cursor:default}
.lt-cst.lt-v .lt-dsc{background:#FAF8F3}
.lt-rcv{display:flex;align-items:center;gap:18px;padding:10px 22px;margin-bottom:14px;flex:none;text-decoration:none;color:#1C1410;transition:transform .15s}
.lt-rcv:active{transform:scale(.99)}
.lt-rcv:focus{outline:none}
.lt-rcv:focus-visible{outline:3px solid #B6871F;outline-offset:2px}
.lt-rcv .big{font-size:30px;font-weight:800;color:#1B3828;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.lt-rcv .wd{font-size:14.5px;font-weight:700}
.lt-rcv .wk{font-size:12.5px;font-weight:600;color:var(--lt-soft);font-variant-numeric:tabular-nums}
.lt-rcv .go{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:#1B3828;text-decoration:underline;text-underline-offset:3px}
.lt-rcv .go svg{width:14px;height:14px}
.lt-grid{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 380px;grid-template-rows:minmax(0,1fr) auto;gap:14px;min-height:0}
.lt-hero{grid-column:1;grid-row:1;padding:22px 26px 16px;display:flex;flex-direction:column;min-height:0}
.lt-hd{padding-bottom:14px;margin-bottom:16px;border-bottom:1px solid rgba(27,56,40,.09);flex:none}
.lt-stp{font-size:13px;font-weight:700;color:#8A6614;display:flex;align-items:center;gap:8px}
.lt-stp i{font-style:normal;color:#1d6b3c}
.lt-hero h2{margin:6px 0 0;font-size:clamp(26px,2.4vw,32px);font-weight:800;letter-spacing:-.015em;line-height:1.15;display:flex;align-items:center;gap:12px}
.lt-hero h2 svg{width:26px;height:26px;stroke-width:1.5;color:#1B3828;flex:none}
.lt-hero .lt-sb{font-size:clamp(14.5px,1.15vw,16px);line-height:1.55;color:color-mix(in srgb,#1C1410 80%,#FAF8F3);margin:10px 0 0;max-width:68ch;text-wrap:pretty}
.lt-body{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;margin:0 -8px;padding:2px 8px 6px}
.lt-foot{display:flex;align-items:center;gap:16px;padding-top:12px;flex:none;flex-wrap:wrap}
.lt-rk{margin-left:auto;font-size:12px;color:var(--lt-soft);display:flex;gap:6px;align-items:center}
.lt-rk svg{width:14px;height:14px}
.lt-right{grid-column:2;grid-row:1/3;display:flex;flex-direction:column;min-height:0}
.lt-cards{grid-column:1;grid-row:2}
@media (min-width:1101px){.lt-grid.lt-solo{grid-template-rows:minmax(0,1fr)}.lt-grid.lt-solo .lt-right{grid-row:1}}
.lt-rise{animation:lt-rise .3s var(--lt-ease) both}
@keyframes lt-rise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
.lt-bone{border-radius:10px;background:linear-gradient(90deg,#EDE7D8 30%,#F6F1E6 50%,#EDE7D8 70%);background-size:300% 100%;animation:lt-shim 1.5s ease-in-out infinite}
@keyframes lt-shim{from{background-position:100% 0}to{background-position:0 0}}
.lt-skph{position:absolute;left:50%;top:44px;width:268px;height:620px;margin-left:-134px;border-radius:48px}
.lt-skcst{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px}
@media (max-width:1100px){
  .lt-grid{grid-template-columns:1fr;grid-template-rows:auto}
  .lt-hero,.lt-right,.lt-cards{grid-column:1;grid-row:auto}
  .lt-right{min-height:640px}
  .lt-track{overflow-x:auto}
  .lt-cst{min-width:72px}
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
export function LaunchSkeleton({ withHeader = false }: { withHeader?: boolean }) {
  return (
    <div className="lt-root" role="status" aria-label="Loading your launch steps">
      <style>{LAUNCH_CSS + SHELL_CSS + PHONE_CSS}</style>
      {withHeader && <span className="lt-bone" aria-hidden style={{ width: 280, height: 38, marginBottom: 12, flex: 'none' }} />}
      <TrackBones />
      <div className="lt-grid lt-solo">
        <section className="lt-card lt-hero"><HeroBones /></section>
        <div className="lt-right"><span className="lt-bone lt-skph" aria-hidden /></div>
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
  communications: boolean;
  store: boolean;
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
  communications: 'a visit to Communications',
};

export default function LaunchDashboard({
  conference, slug, apps, acceptedChairs, money, truth, statusKeys, statusLoaded, onChairsProgress, onFinishedChange,
}: {
  conference: Conference;
  slug: string;
  apps: LaunchAppRow[];
  acceptedChairs: number;
  money: ConferenceMoney | null;
  truth: LaunchStepTruth;
  /** The server's answer per checklist key, read once by the page (conference_setup_status). */
  statusKeys: Record<string, boolean>;
  statusLoaded: boolean;
  /** Chair invites were sent: the page re-reads its invite list so the step turns done. */
  onChairsProgress?: () => void | Promise<void>;
  /** True once every step is done or moved past: the page shows the money then. */
  onFinishedChange?: (finished: boolean) => void;
}) {
  const { refreshConferenceQuiet, refreshVerification, financialsReadOnly, verification } = useManage();
  const publicUrl = useConferencePublicUrl(conference);
  const data = useLaunchData(conference, apps, acceptedChairs, money, publicUrl, statusKeys, statusLoaded);
  const { server, reloadServer, received, serverLoaded } = data;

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
  const tourDone = toured || ('tour' in server.keys ? server.keys.tour : truth.communications && truth.store);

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

  const css = <style>{LAUNCH_CSS + SHELL_CSS + PAGE_CSS + COMMITTEES_CSS + APPS_CSS + SHARE_CSS + CHAIRS_CSS + PHONE_CSS + CARDS_CSS + ENDING_CSS}</style>;
  const chairsProgress = useCallback(() => {
    void onChairsProgress?.();
    void refreshVerification();
  }, [onChairsProgress, refreshVerification]);

  // The Share step has its own Copy, and a private page has nothing to share: the phone's pill has none then.
  const phone = <PhoneCard data={data} ready={ready} onCopied={markShared} hideCopy={!conference.is_public || current === 'share'} />;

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
        <ReceivedStrip received={received} slug={slug} />
        <LaunchEnding data={data} slug={slug} phone={phone} />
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
        {nextUp ? <>Next up: {nextUp.short}<ArrowRight strokeWidth={1.5} /></> : 'Then: your blue checkmark'}
      </span>
    </div>
  );
  const nextBtn = (k: LaunchStepKey) => <NextStepButton onClick={() => goNext(k)} />;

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
            <PaymentFlow
              key={payFlow}
              inline
              conference={conference}
              mode={payFlow === 'payment' ? 'payment' : 'welcome'}
              readOnly={financialsReadOnly}
              onClose={() => { setPayFlow('closed'); void refreshConferenceQuiet(); void refreshVerification(); }}
              onChanged={() => { void refreshConferenceQuiet(); }}
            />
            <div className="lt-foot">
              <button type="button" className="lt-link" onClick={onNext}>{done.financials ? 'Finish later' : 'Set up payments later'}</button>
              <span className="lt-rk">
                {nextUp ? <>Next up: {nextUp.short}<ArrowRight strokeWidth={1.5} /></> : 'Then: your blue checkmark'}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="lt-stat" style={{ maxWidth: 640, marginBottom: 16 }}>
              <Wallet size={16} strokeWidth={1.5} color="#B6871F" />
              <span>{done.financials
                ? <>Payments are set up. People can pay you <b>by the ways you chose</b>, and every payment shows up here.</>
                : <>Card payments go <b>straight to your bank</b> through Stripe, or people pay you their own way and send proof.</>}
              </span>
            </div>
            <GoButton onClick={() => setPayFlow(done.financials ? 'payment' : 'welcome')} disabled={financialsReadOnly} aria-disabled={financialsReadOnly}>
              <Wallet strokeWidth={1.8} />{done.financials ? 'Change payment method' : 'Get started'}
            </GoButton>
            {renderFooter(nextBtn('financials'))}
          </>
        );
        break;
      case 'chairs':
        body = <ChairsStep data={data} slug={slug} onDone={onNext} renderFooter={renderFooter} onProgress={chairsProgress} />;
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
      ? { stp: 'Not quite finished', title: 'Almost There', line: `Still needed for your blue checkmark: ${missingList}. Open a step in the bar above to finish it.` }
      : { stp: 'Every step is done', title: 'Your Blue Checkmark Is on Its Way', line: 'The checkmark appears as soon as the last step is counted. Open any step in the bar above to change it.' };
  const StepIcon = step?.icon;

  return (
    <div className="lt-root">
      {css}
      {finished && <div className="lt-rise"><ReceivedStrip received={received} slug={slug} /></div>}
      {!ready ? <TrackBones /> : <nav className="lt-card lt-track" aria-label="Your launch steps">
        {STEPS.map((s, i) => {
          const isDone = done[s.k];
          const isCur = s.k === current;
          const cls = `lt-cst${isDone ? ' lt-d' : ''}${isCur ? ' lt-c' : ''}${!isDone && !isCur && passedAll.has(s.k) ? ' lt-p' : ''}`;
          return (
            <button key={s.k} type="button" className={cls} aria-current={isCur ? 'step' : undefined} onClick={() => go(s.k)}>
              <span className="lt-dsc">{isDone ? <Check /> : i + 1}</span>
              {s.short}
            </button>
          );
        })}
        <span className="lt-cst lt-v">
          <span className="lt-dsc"><Rosette verified={false} /></span>
          Verified
        </span>
      </nav>}

      <div className={`lt-grid${finished ? '' : ' lt-solo'}`}>
        <section className="lt-card lt-hero lt-newfill" key={current ?? (ready ? 'end' : 'wait')} aria-labelledby="lt-step-title">
          {!ready ? (
            <HeroBones />
          ) : step ? (
            <>
              <div className="lt-hd">
                <div className="lt-stp">Step {idx + 1} of {STEPS.length}{done[step.k] && <i>Done</i>}</div>
                <h2 id="lt-step-title">{StepIcon && <StepIcon aria-hidden />}{step.title}</h2>
                <p className="lt-sb">{step.line}</p>
              </div>
              <div className="lt-body">{body}</div>
            </>
          ) : (
            <div className="lt-hd" style={{ borderBottom: 0 }}>
              <div className="lt-stp">{endTitle.stp}</div>
              <h2 id="lt-step-title">{endTitle.title}</h2>
              <p className="lt-sb">{endTitle.line}</p>
            </div>
          )}
        </section>
        <div className="lt-right">{phone}</div>
        {finished && <div className="lt-cards lt-rise"><LaunchCards data={data} big={false} slug={slug} /></div>}
      </div>

      {walk}

    </div>
  );
}

/** How many applications have come in: a big number with the word beside it. */
function ReceivedStrip({ received, slug }: { received: LaunchReceived | null; slug: string }) {
  if (!received || received.total <= 0) return null;
  return (
    <Link href={`/manage/${slug}/applications`} className="lt-card lt-rcv" aria-label="Open your applications">
      <span className="big">{received.total}</span>
      <span className="wd">{received.total === 1 ? 'application' : 'applications'}</span>
      {received.week > 0 && <span className="wk">{received.week} this week</span>}
      <span className="go">See them<ArrowRight strokeWidth={1.8} /></span>
    </Link>
  );
}

/** The checkmark's rosette, grey until verified. */
function Rosette({ verified }: { verified: boolean }) {
  const fill = verified ? '#2F63B0' : '#CFC5B3';
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden>
      <path fill={fill} d="M12 1.5l2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.9.9 2.9-2.5 1.7-.9 2.9-3-.2L12 19.7l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.9-.9-2.9 2.5-1.7.9-2.9 3 .2z" />
      <path d="M8.2 10.6l2.6 2.6 5-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
