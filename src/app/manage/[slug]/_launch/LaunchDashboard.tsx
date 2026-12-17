'use client';

/**
 * The organiser dashboard as a launch track (Option C, Peter, 4 Dec 2026;
 * render: https://claude.ai/artifact/1NTkEmaKBvtqq6tDq5qVrM).
 *
 *   ┌ track: Page · Committees · Applications · Share · Payments · Chairs · Tour · Verified ┐
 *   ├ YOUR NEXT MOVE (the step, done right here) ─────────────┬ the page on a phone ┤
 *   ├ Applicants Against Target · Where Applicants Come From · Money Received        │
 *   └──────────────────────────────────────────────────────────┴───────────────────┘
 *
 * A verified conference sees the ending instead: the road to its first day,
 * "Fill Your N Seats" and three moves, the phone and the three cards, bigger.
 *
 * Which steps are done is the dashboard's own checklist (the server's
 * conference_setup_status() and its client twins), passed in; this file adds
 * only what the database does not know yet (scratch-launch-track.sql, not
 * applied): Share is done once the organiser shares, and a step the organiser
 * moved past ("Add them later", a page saved with dates to be decided) is
 * remembered so the next move moves on. Both live in the database since
 * 17 Dec 2026 (conferences.shared_at and launch_skipped, written only by
 * mark_organiser_visit 'share' and 'skip:<key>') and are merged with this
 * browser's copy, which stays as the instant tick and the fallback. Passed
 * steps come back once everything else is done.
 *
 * LAUNCH_TRACK_LIVE = false restores the previous dashboard grid.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowRight, Briefcase, Building2, Check, Compass, Copy, Palette, Share2, Vote, Wallet,
} from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useManage } from '@/app/manage/[slug]/layout';
import PaymentFlow from '@/app/manage/[slug]/financials/onboarding/PaymentFlow';
import { useConferencePublicUrl } from '@/components/conferences/ShareConferenceLink';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import type { ConferenceMoney } from '@/lib/conferenceMoney';
import { markOrganiserVisit } from '@/lib/organiserVisits';
import { LAUNCH_CSS, GoButton } from './launchKit';
import type { LaunchStepKey } from './launchTypes';
import { useLaunchData, type LaunchAppRow, type LaunchReceived } from './useLaunchData';
import { PageStep, PAGE_CSS } from './PageStep';
import { CommitteesStep, COMMITTEES_CSS } from './CommitteesStep';
import { ApplicationsStep, APPS_CSS } from './ApplicationsStep';
import { ShareStep, SHARE_CSS } from './ShareStep';
import { ChairsStep, CHAIRS_CSS } from './ChairsStep';
import { TourStep, TOUR_CSS } from './TourStep';
import { PhoneCard, PHONE_CSS } from './PhonePreview';
import { LaunchCards, CARDS_CSS } from './LaunchCards';
import { LaunchEnding, ENDING_CSS } from './LaunchEnding';

/** The kill switch: false shows the dashboard as it was before 4 Dec 2026. */
export const LAUNCH_TRACK_LIVE = true;

const STEPS: { k: LaunchStepKey; short: string; title: string; line: string; icon: typeof Palette }[] = [
  { k: 'page', short: 'Page', title: 'Set Up Your Conference Page', line: 'Your banner, colours, dates, where it is and a description. Everything can change later.', icon: Palette },
  { k: 'committees', short: 'Committees', title: 'Add Your Committees', line: 'Add them one at a time with the plus. Not decided yet? Add them later.', icon: Building2 },
  { k: 'applications', short: 'Applications', title: 'Set Up Applications', line: 'Who can apply, the fee, the questions, and when applications open. Opening them on a later date counts too.', icon: Vote },
  { k: 'share', short: 'Share', title: 'Share Your Conference Link', line: 'One link for your bio and group chats, plus a delegate badge, a WhatsApp message and a QR poster.', icon: Share2 },
  { k: 'financials', short: 'Payments', title: 'Choose How You Get Paid', line: 'The same set-up as Financials: your bank, your currency, how people pay you, the fee and any add-ons.', icon: Wallet },
  { k: 'chairs', short: 'Chairs', title: 'Your Chairs and Team', line: 'Do you already have all your chairs, or do you still need to find some?', icon: Briefcase },
  { k: 'tour', short: 'Tour', title: 'Take the One-Minute Tour', line: 'The emails applicants get, and what the Store can do.', icon: Compass },
];

const FLOW_STEPS = ['Bank account', 'Currency', 'How it works', 'How people pay', 'Set-up', 'Registration fee', 'Add-ons', 'Done'];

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
.lt-hero{grid-column:1;grid-row:1;padding:20px 24px 16px;display:flex;flex-direction:column;min-height:0}
.lt-hero h2{margin:4px 0 2px;font-size:26px;font-weight:800;letter-spacing:-.01em}
.lt-hero .lt-sb{font-size:13.5px;color:var(--lt-soft);margin:0 0 14px}
.lt-body{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;margin:0 -8px;padding:2px 8px 6px}
.lt-foot{display:flex;align-items:center;gap:16px;padding-top:12px;flex:none;flex-wrap:wrap}
.lt-rk{margin-left:auto;font-size:12px;color:var(--lt-soft);display:flex;gap:6px;align-items:center}
.lt-rk svg{width:14px;height:14px}
.lt-right{grid-column:2;grid-row:1/3;display:flex;flex-direction:column;min-height:0}
.lt-cards{grid-column:1;grid-row:2}
.lt-flw{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px}
.lt-flw span{height:30px;padding:0 11px 0 5px;border-radius:99px;background:#EDE7D8;box-shadow:var(--lt-inSm);display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:600;color:#4A4238}
.lt-flw b{width:20px;height:20px;border-radius:50%;background:#FAF8F3;display:grid;place-items:center;font-size:10.5px;font-weight:800;color:#1B3828}
.lt-flw span.lt-done{background:#1B3828;color:#EED98A;box-shadow:none}
.lt-flw span.lt-done b{background:#EED98A;color:#1B3828}
@media (max-width:1100px){
  .lt-grid{grid-template-columns:1fr;grid-template-rows:auto}
  .lt-hero,.lt-right,.lt-cards{grid-column:1;grid-row:auto}
  .lt-right{min-height:640px}
  .lt-track{overflow-x:auto}
  .lt-cst{min-width:72px}
}
`;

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

export default function LaunchDashboard({ conference, slug, apps, acceptedChairs, money, truth }: {
  conference: Conference;
  slug: string;
  apps: LaunchAppRow[];
  acceptedChairs: number;
  money: ConferenceMoney | null;
  truth: LaunchStepTruth;
}) {
  const { refreshConferenceQuiet, refreshVerification, financialsReadOnly } = useManage();
  const publicUrl = useConferencePublicUrl(conference);
  const data = useLaunchData(conference, apps, acceptedChairs, money, publicUrl);
  const { server, reloadServer, received } = data;

  // What the database does not know yet, kept on this browser.
  const passedKey = `gv-launch-passed:${conference.id}`;
  const [passed, setPassed] = useState<Set<string>>(new Set());
  const [shared, setShared] = useState(false);
  const [toured, setToured] = useState(false);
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
    };
    read();
  }, [passedKey, conference.id]);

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
    share: shared || server.shared || server.keys.share === true,
    financials: truth.financials,
    chairs: truth.chairs,
    tour: toured || ('tour' in server.keys ? server.keys.tour : truth.communications && truth.store),
  }), [truth, data.committees.length, data.roles, shared, toured, nowMs, server]);

  // The next move: the first step neither done nor moved past; once only
  // moved-past steps are left, they come back in order.
  const autoStep = useMemo<LaunchStepKey | null>(() => {
    const open = STEPS.find(s => !done[s.k] && !passedAll.has(s.k));
    if (open) return open.k;
    return STEPS.find(s => !done[s.k])?.k ?? null;
  }, [done, passedAll]);
  const [picked, setPicked] = useState<LaunchStepKey | null>(null);
  const current = picked ?? autoStep;

  // `stamp` false: the step finished for real (the tour), so it is not "moved past".
  const pass = useCallback((k: LaunchStepKey, stamp = true) => {
    setPassed(prev => {
      const next = new Set(prev); next.add(k);
      try { localStorage.setItem(passedKey, JSON.stringify([...next])); } catch { /* private mode: this visit only */ }
      return next;
    });
    setPicked(null);
    // A step that is already done is not recorded as skipped.
    if (stamp && !done[k]) void markOrganiserVisit(conference.id, `skip:${k}`).then(reloadServer);
    void refreshVerification();
  }, [passedKey, refreshVerification, done, conference.id, reloadServer]);

  const markShared = useCallback(() => {
    setShared(true);
    try { localStorage.setItem(`gv-launch-shared:${conference.id}`, '1'); } catch { /* this visit only */ }
    void markOrganiserVisit(conference.id, 'share').then(() => { reloadServer(); void refreshVerification(); });
  }, [conference.id, reloadServer, refreshVerification]);

  const [payOpen, setPayOpen] = useState(false);

  const css = <style>{LAUNCH_CSS + SHELL_CSS + PAGE_CSS + COMMITTEES_CSS + APPS_CSS + SHARE_CSS + CHAIRS_CSS + TOUR_CSS + PHONE_CSS + CARDS_CSS + ENDING_CSS}</style>;
  const phone = <PhoneCard data={data} />;
  const receivedStrip = <ReceivedStrip received={received} slug={slug} />;

  if (conference.is_verified) {
    return (
      <div className="lt-root">
        {css}
        {receivedStrip}
        <LaunchEnding data={data} slug={slug} phone={phone} />
      </div>
    );
  }

  const idx = current ? STEPS.findIndex(s => s.k === current) : -1;
  const step = idx >= 0 ? STEPS[idx] : null;
  const nextUp = step ? STEPS.slice(idx + 1).find(s => !done[s.k]) ?? STEPS.find(s => !done[s.k] && s.k !== step.k) : null;

  const renderFooter = (primary: ReactNode, secondary?: ReactNode) => (
    <div className="lt-foot">
      {primary}
      {secondary}
      <span className="lt-rk">
        {nextUp ? <>Next up: {nextUp.short}<ArrowRight strokeWidth={1.5} /></> : 'Then: your blue checkmark'}
      </span>
    </div>
  );

  async function copyAndContinue() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      notifyOk('Link copied', 'launch-share');
      markShared();
      setPicked(null);
    } catch (err) {
      notifyErr('Could not copy the link. Select it and copy it yourself.', 'launch-share');
      void err;
    }
  }

  let body: ReactNode = null;
  if (step) {
    const onDone = () => pass(step.k);
    switch (step.k) {
      case 'page':
        body = <PageStep key="page" data={data} onDone={onDone} renderFooter={renderFooter} />;
        break;
      case 'committees':
        body = <CommitteesStep data={data} slug={slug} onDone={onDone} onSkip={onDone} renderFooter={renderFooter} />;
        break;
      case 'applications':
        body = <ApplicationsStep data={data} slug={slug} onDone={onDone} renderFooter={renderFooter} />;
        break;
      case 'share':
        body = (
          <>
            <ShareStep data={data} onShared={markShared} />
            {renderFooter(
              <GoButton onClick={() => void copyAndContinue()}><Copy strokeWidth={1.8} />Copy link and continue</GoButton>,
              done.share ? undefined : <button type="button" className="lt-link" onClick={onDone}>Share it later</button>,
            )}
          </>
        );
        break;
      case 'financials':
        body = (
          <>
            <div className="lt-flw" aria-label="The steps of the payment set-up">
              {FLOW_STEPS.map((t, i) => (
                <span key={t} className={done.financials ? 'lt-done' : ''}><b>{done.financials ? <Check size={11} strokeWidth={3} /> : i + 1}</b>{t}</span>
              ))}
            </div>
            <div className="lt-stat" style={{ maxWidth: 640 }}>
              <Wallet size={16} strokeWidth={1.5} color="#B6871F" />
              <span>{done.financials
                ? <>Payments are set up. People can pay you <b>by the ways you chose</b>, and every payment shows up here.</>
                : <>The same set-up as Financials. Card payments go <b>straight to your bank</b> through Stripe, or people pay you their own way and send proof.</>}
              </span>
            </div>
            {renderFooter(
              <GoButton onClick={() => setPayOpen(true)} disabled={financialsReadOnly} aria-disabled={financialsReadOnly}>
                <Wallet strokeWidth={1.8} />{done.financials ? 'Change how you get paid' : 'Set up payments'}
              </GoButton>,
              done.financials
                ? <button type="button" className="lt-link" onClick={onDone}>Continue</button>
                : <button type="button" className="lt-link" onClick={onDone}>Do it later</button>,
            )}
          </>
        );
        break;
      case 'chairs':
        body = <ChairsStep data={data} slug={slug} onDone={onDone} renderFooter={renderFooter} />;
        break;
      case 'tour':
        body = <TourStep data={data} slug={slug} onDone={() => { setToured(true); pass('tour', false); }} renderFooter={renderFooter} />;
        break;
    }
  }

  const allDone = STEPS.every(s => done[s.k]);

  return (
    <div className="lt-root">
      {css}
      {receivedStrip}
      <nav className="lt-card lt-track" aria-label="Your launch steps">
        {STEPS.map((s, i) => {
          const isDone = done[s.k];
          const isCur = s.k === current;
          const cls = `lt-cst${isDone ? ' lt-d' : ''}${isCur ? ' lt-c' : ''}${!isDone && !isCur && passedAll.has(s.k) ? ' lt-p' : ''}`;
          return (
            <button key={s.k} type="button" className={cls} aria-current={isCur ? 'step' : undefined} onClick={() => setPicked(s.k)}>
              <span className="lt-dsc">{isDone ? <Check /> : i + 1}</span>
              {s.short}
            </button>
          );
        })}
        <span className="lt-cst lt-v">
          <span className="lt-dsc"><Rosette verified={false} /></span>
          Verified
        </span>
      </nav>

      <div className="lt-grid">
        <section className="lt-card lt-hero lt-newfill" key={current ?? 'none'} aria-labelledby="lt-step-title">
          {step ? (
            <>
              <div className="lt-eb">{done[step.k] ? `STEP ${idx + 1} OF 7 · DONE` : `YOUR NEXT MOVE · STEP ${idx + 1} OF 7`}</div>
              <h2 id="lt-step-title">{step.title}</h2>
              <p className="lt-sb">{step.line}</p>
              <div className="lt-body">{body}</div>
            </>
          ) : (
            <>
              <div className="lt-eb">{allDone ? 'ALMOST THERE' : 'YOUR NEXT MOVE'}</div>
              <h2 id="lt-step-title">Your Blue Checkmark Is on Its Way</h2>
              <p className="lt-sb">Every step is done. The checkmark appears as soon as the last one is counted.</p>
            </>
          )}
        </section>
        <div className="lt-right">{phone}</div>
        <div className="lt-cards"><LaunchCards data={data} big={false} slug={slug} /></div>
      </div>

      {payOpen && (
        <PaymentFlow
          conference={conference}
          mode={done.financials ? 'payment' : 'welcome'}
          readOnly={financialsReadOnly}
          onClose={() => { setPayOpen(false); void refreshConferenceQuiet(); void refreshVerification(); }}
          onChanged={() => { void refreshConferenceQuiet(); }}
        />
      )}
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
