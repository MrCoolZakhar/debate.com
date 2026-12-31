'use client';

// The applicant pop-up on Manage → Applications.
//
// Peter, 29 Dec 2026 (no dark band): the person on white with their level filling the height of
// the head, a segment control of tabs, white cards on a warm body, and one bar at the foot with
// the decision. A question ("Accept Lucas Moreau?"), the note of a rejection or a role swap is
// asked in that bar, never in a second pop-up. It has a FIXED height, so switching tabs never
// resizes it, and only the tab panel scrolls. On a phone it is a full-screen sheet.
//
// Behaviour the page keeps owning, unchanged: every action and its handler
// (passed in as rendered nodes), Escape, the focus trap and the scroll lock
// (the page's effect works on `cardRef`), and closing (setReviewId(null)).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import Portal from '@/components/Portal';
import ProfileLink from '@/components/ProfileLink';
import { useApplicantCv, useApplicantLedger, ledgerTotals, type ApplicantApp } from './data';
import { OverviewTab, PreferencesTab, ExperienceTab, type AnswerItem, type OverviewDelegation } from './tabs';
import PaymentTab, { type AidInfo } from './PaymentTab';
import NotesPanel from './NotesPanel';
import ApplicantBestSeats, { bestSeatsShown, type AllocateHere } from '../ApplicantBestSeats';
import { Card, OUTFIT } from './kit';
import { EmailText, LevelPanel } from '../rowParts';
import { countryShortName } from '../../allocations/displayNames';
import PersonFace from '@/components/PersonFace';
import { getCountryByName } from '@/lib/countries';
import { type ApplicantTab, initialApplicantTab, writeApplicantTab } from './url';
import type { JobPick } from '../JobPicksBlock';

export type { AnswerItem, OverviewDelegation } from './tabs';
export type { AidInfo } from './PaymentTab';
export { useApplicantUrlSync } from './url';

// Answers live in Overview now (owner, 23 Sep 2026), so there is no Answers
// tab; an old ?tab=answers link simply opens Overview.
const TAB_LABEL: Record<Exclude<ApplicantTab, 'answers'>, string> = {
  overview: 'Overview', preferences: 'Preferences', experience: 'Experience', payment: 'Payment', notes: 'Notes',
};

const CSS = `
@keyframes apdScrimIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes apdCardIn { from { opacity: 0; transform: translateY(12px) scale(0.985) } to { opacity: 1; transform: none } }
.apdScrim { animation: apdScrimIn 180ms cubic-bezier(0.22,1,0.36,1); padding: 24px; }
.apdCard {
  width: min(1060px, 100%); height: min(840px, 100%);
  display: flex; flex-direction: column; overflow: hidden;
  background: #F4EEE2; border-radius: 26px; box-shadow: 0 30px 80px rgba(60,44,20,0.4);
  animation: apdCardIn 220ms cubic-bezier(0.22,1,0.36,1); font-family: ${OUTFIT};
}
.apdHead { flex-shrink: 0; background: #FFFFFF; box-shadow: 0 1px 0 rgba(60,44,20,0.08); position: relative; z-index: 1; }
.apdWho { display: grid; grid-template-columns: minmax(0,1fr) 138px 68px; align-items: stretch; }
.apdPerson { display: flex; align-items: center; gap: 20px; min-width: 0; padding: 20px 20px 18px 26px; }
.apdLevel { border-radius: 0 0 18px 18px; }
.apdClose { width: 44px; height: 44px; margin: 12px 12px 0 auto; border-radius: 999px; border: none; background: #F4EEE2; color: #1C1410; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.apdTabs { display: flex; gap: 2px; overflow-x: auto; scrollbar-width: none; margin: 0 26px 14px; padding: 4px; border-radius: 14px; background: #F4EEE2; width: fit-content; max-width: calc(100% - 52px); }
.apdTabs::-webkit-scrollbar { display: none; }
.apdBody { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 18px 26px 26px; }
.apdFoot { flex-shrink: 0; background: #FFFFFF; padding: 14px 26px; box-shadow: 0 -1px 0 rgba(60,44,20,0.08), 0 -14px 28px -20px rgba(60,44,20,0.4); position: relative; z-index: 1; }
.apdBar { display: flex; align-items: center; gap: 12px 18px; }
.apdBarDo { display: flex; align-items: center; justify-content: flex-end; gap: 10px; margin-inline-start: auto; min-width: 0; }
.apdBarDo.wide { flex: 0 1 470px; }
.apdTwo { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; align-items: start; }
.apdSeat { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 16px 24px; align-items: center; }
/* The delegation card opens the delegation. */
.apdDel { transition: box-shadow 160ms ease; }
@media (hover:hover) { .apdDel:has(button):hover { box-shadow: 0 2px 4px rgba(60,44,20,0.07), 0 18px 34px -16px rgba(60,44,20,0.5) !important; } }
/* Why a place fits: plain words, not pills. */
.apdWhy { display: flex; flex-wrap: wrap; gap: 0 14px; }
.apdWhy span[class*=rounded-full] { background: none !important; box-shadow: none !important; padding: 2px 0 !important; font: 600 13.5px/1.35 var(--font-brand), sans-serif !important; }
.apdPrefGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; }
.apdCard button:focus-visible, .apdCard a:focus-visible, .apdCard [tabindex]:focus-visible { outline: 2.5px solid #B6871F; outline-offset: 2px; }
/* The page's overflow and payment menus are portaled out of the card. */
.appRevMenu button:focus-visible { outline: 2.5px solid #B6871F; outline-offset: 2px; }
/* The level beside the three numbers of their CV. */
.apdLevelCard { width: 160px; }
.apdStats { gap: 14px 40px; padding: 18px 28px; }
@media (max-width: 860px) { .apdTwo { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) {
  .apdScrim { padding: 0; }
  .apdLevelCard { width: 108px; }
  .apdStats { gap: 10px 14px; padding: 16px 12px 16px 16px; }
  .apdStats p:first-child { font-size: 32px !important; }
  .apdStats p:last-child { font-size: 13px !important; }
  /* Two money cards side by side, what is still owed under them at full width. */
  .apdMoney.full { grid-template-columns: 1fr 1fr !important; }
  .apdMoney.full > :last-child { grid-column: 1 / -1; }
  .apdCard { width: 100%; height: 100%; height: 100dvh; border-radius: 0; }
  .apdHead { padding-top: env(safe-area-inset-top); }
  /* The level is one low badge under the person, never a column (Peter, 29 Dec 2026). */
  .apdWho { grid-template-columns: minmax(0,1fr) 56px; }
  .apdPerson { padding: 14px 4px 10px 14px; gap: 10px; align-items: flex-start; }
  .apdFace { transform: scale(0.6); transform-origin: 0 0; margin: 0 -37px -37px 0; }
  /* The flag on the face says the country. */
  .apdNat { display: none; }
  .apdLevel { grid-column: 1 / -1; grid-row: 2; flex-direction: row !important; justify-self: start; gap: 8px; margin: 0 14px 12px; padding: 7px 14px 7px 10px !important; border-radius: 12px; }
  .apdLevel > * { margin-top: 0 !important; }
  .apdLevel svg, .apdLevel img { width: 24px !important; height: 24px !important; }
  .apdClose { grid-column: 2; grid-row: 1; margin: 8px 8px 0 auto; }
  .apdName { font-size: 19.5px !important; letter-spacing: -0.025em !important; }
  .apdRole > span:first-child { font-size: 15px !important; letter-spacing: -0.01em; }
  .apdTabs { margin: 0; max-width: 100%; border-radius: 0; padding: 5px 12px; }
  .apdTabs > button { padding: 0 11px !important; }
  .apdHead { box-shadow: none !important; }
  .apdBody { padding: 14px 16px 22px; }
  .apdFoot { padding: 12px 16px max(12px, env(safe-area-inset-bottom)); }
  .apdBar { flex-wrap: wrap; }
  /* What they owe is a card in Overview and the top of Payment: the foot keeps to the decision. */
  .apdBarPay { display: none; }
  .apdBarDo, .apdBarDo.wide { flex: 1 1 100%; }
  /* Up to four buttons on one line: the words stay, the small icons go. */
  .apdBarDo:not(.wide) { gap: 8px; }
  .apdBarDo:not(.wide) > * { flex: 1 1 auto; }
  .apdBarDo:not(.wide) > :last-child:not(:only-child) { flex: 0 0 auto; }
  .apdBarDo:not(.wide) > :not(:last-child) svg { display: none; }
  .apdBarDo:not(.wide) > :not(:last-child), .apdBarDo:not(.wide) > span > * { padding-inline: 10px !important; }
  .apdBarDo:not(.wide) > span:not(:last-child) { padding-inline: 0 !important; }
  .apdBarDo:not(.wide) > span > * { width: 100%; }
  .apdPrefGrid, .apdSeat { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .apdScrim, .apdCard { animation: none; } }
`;

export default function ApplicantDetailDialog({
  app, name, email, age, cardRef, onClose, conferenceSlug, accessToken,
  chips, source, actions, actionsWithoutPayment, paymentControls, isDelegate, showsPreferences, feeCharged,
  experienceLevel, answerItems, orphanAnswers, listedExperience, showListedExperience, aid, onOpenDelegation,
  dob, delegation, jobPicks = null, noteCount = 0, allocate = null, whyNotAllocate = null,
}: {
  app: ApplicantApp;
  /** Giving a place from Best Matches or a preference; null when they cannot get one now. */
  allocate?: AllocateHere | null;
  whyNotAllocate?: string | null;
  /** Notes from the team (application_note_counts), until the Notes tab reads them itself. */
  noteCount?: number;
  name: string;
  email: string;
  age: number | null;
  cardRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  conferenceSlug: string;
  accessToken: string | null;
  /** Role and status in plain words, then sent again and their other applications. */
  chips: ReactNode;
  /** How they found the conference. */
  source?: ReactNode;
  /** Every decision the old footer offered, rendered by the page. */
  actions: ReactNode;
  /** The same controls with the payment menu left out (it sits in the Payment tab instead). */
  actionsWithoutPayment: ReactNode;
  paymentControls: ReactNode;
  isDelegate: boolean;
  showsPreferences: boolean;
  feeCharged: boolean;
  experienceLevel: string;
  answerItems: AnswerItem[];
  orphanAnswers: AnswerItem[];
  listedExperience: ApplicantApp['experience_entries'];
  showListedExperience: boolean;
  aid: AidInfo | null;
  onOpenDelegation?: () => void;
  /** profiles.date_of_birth ('YYYY-MM-DD'), readable by every organiser of the conference. */
  dob: string | null;
  delegation: OverviewDelegation | null;
  /** A chair applicant's ranked Job Board picks. */
  jobPicks?: JobPick[] | null;
}) {
  const tabs = useMemo<Exclude<ApplicantTab, 'answers'>[]>(
    () => (['overview', ...(showsPreferences ? ['preferences' as const] : []), 'experience', 'payment', 'notes'] as Exclude<ApplicantTab, 'answers'>[]),
    [showsPreferences],
  );
  // The Notes tab's own count once it has read the thread (null until then).
  const [notesCount, setNotesCount] = useState<number | null>(null);
  const [tab, setTabState] = useState<Exclude<ApplicantTab, 'answers'>>(() => {
    const t = initialApplicantTab();
    return t && t !== 'answers' && tabs.includes(t) ? t : 'overview';
  });
  const setTab = useCallback((t: ApplicantTab) => {
    const next = t === 'answers' ? 'overview' : t;
    setTabState(next); writeApplicantTab(next);
  }, []);
  const tabRefs = useRef<Partial<Record<ApplicantTab, HTMLButtonElement | null>>>({});
  const bodyRef = useRef<HTMLDivElement | null>(null);

  // A new tab starts at its top.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [tab]);
  useEffect(() => {
    // On a phone the tabs scroll sideways: the open one is always in sight.
    const el = tabRefs.current[tab], strip = el?.parentElement;
    if (el && strip) strip.scrollLeft = el.offsetLeft - strip.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2;
  });

  // Data: the CV once per person, the ledger once per person and state, both
  // cached for the page session. The ledger is read for Overview too, because
  // Overview's payment summary must come from money, not from a flag.
  const cv = useApplicantCv(app.user_id, accessToken);
  const ledger = useApplicantLedger(app, accessToken);
  const totals = useMemo(() => ledgerTotals(ledger.data), [ledger.data]);

  const onTabKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.indexOf(tab);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[next];
    setTab(t);
    tabRefs.current[t]?.focus();
  };

  // One line of who they are. Role and status are the line beneath it and
  // the delegation is its own card in Overview, so neither is repeated here.
  const nationality = app.profiles?.nationality ?? null;
  const nationalityCode = nationality ? getCountryByName(nationality)?.code ?? null : null;
  const cvCount = app.user_id ? (cv.data?.length ?? null) : null;

  return (
    <Portal>
      <div
        className="apdScrim fixed inset-0 z-50 flex items-center justify-center"
        style={{ background: 'rgba(28,20,16,0.46)' }}
        onClick={onClose}
      >
        <style>{CSS}</style>
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="apd-name"
          className="apdCard"
          onClick={e => e.stopPropagation()}
        >
          <header className="apdHead">
            <div className="apdWho">
              <div className="apdPerson">
                {/* The face opens their public MUN CV in a new tab, so the review stays open. */}
                <ProfileLink userId={app.user_id} name={name} newTab className="apdFace" style={{ display: 'block', flexShrink: 0, lineHeight: 0 }}>
                  <PersonFace name={name} url={app.profiles?.avatar_url} size={92} country={nationalityCode} />
                </ProfileLink>
                <div className="flex-1 min-w-0">
                  <ProfileLink userId={app.user_id} name={name} newTab style={{ display: 'block', minWidth: 0, maxWidth: '100%', color: 'inherit', textDecoration: 'none' }}>
                    <h2 id="apd-name" className="apdName" style={{ margin: 0, fontSize: 30, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.035em', color: '#1C1410', overflowWrap: 'anywhere' }}>
                      {name}{age !== null ? `, ${age}` : ''}
                    </h2>
                  </ProfileLink>
                  <div className="apdRole flex flex-wrap items-center" style={{ gap: '0 16px', marginTop: 5, fontSize: 14.5, lineHeight: 1.4 }}>{chips}</div>
                  <div className="flex flex-wrap items-center" style={{ gap: '1px 16px', marginTop: 4, fontSize: 14.5, lineHeight: 1.45, color: '#5C5048' }}>
                    {email && <EmailText email={email} />}
                    {nationality && <span className="apdNat" title={nationality}>{countryShortName(nationality)}</span>}
                    {source}
                  </div>
                </div>
              </div>
              <LevelPanel className="apdLevel" level={experienceLevel} count={cvCount} size={48} />
              <button type="button" onClick={onClose} aria-label="Close" className="apdClose focus:outline-none">
                <X size={20} strokeWidth={2.3} aria-hidden />
              </button>
            </div>

            <div role="tablist" aria-label="Application sections" className="apdTabs" onKeyDown={onTabKey}>
              {tabs.map(t => {
                const on = t === tab;
                const badge = t === 'preferences' ? (app.application_preferences?.length ?? 0)
                  : t === 'experience' ? (cv.data?.length ?? null)
                  : t === 'notes' ? (notesCount ?? noteCount)
                  : null;
                return (
                  <button
                    key={t}
                    ref={el => { tabRefs.current[t] = el; }}
                    role="tab"
                    id={`apd-tab-${t}`}
                    aria-selected={on}
                    aria-controls="apd-panel"
                    tabIndex={on ? 0 : -1}
                    onClick={() => setTab(t)}
                    className="inline-flex items-center flex-shrink-0 focus:outline-none"
                    style={{
                      gap: 6, height: 42, padding: '0 16px', borderRadius: 11, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
                      background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 3px rgba(60,44,20,0.18)' : 'none',
                      fontFamily: OUTFIT, fontSize: 15, fontWeight: on ? 800 : 600, color: '#1C1410',
                    }}
                  >
                    {TAB_LABEL[t]}
                    {badge !== null && badge > 0 && <span style={{ fontWeight: 700, color: '#8A6614', fontVariantNumeric: 'tabular-nums' }}>{badge}</span>}
                  </button>
                );
              })}
            </div>
          </header>

          {/* ── The one scrolling plane ── */}
          <div ref={bodyRef} id="apd-panel" role="tabpanel" aria-labelledby={`apd-tab-${tab}`} tabIndex={-1} className="apdBody">
            {tab === 'overview' && (() => {
              const overview = (best: { seats: ReactNode; prefs: ReactNode } | null) => (
                <OverviewTab
                  app={app}
                  isDelegate={isDelegate}
                  conferenceSlug={conferenceSlug}
                  totals={totals}
                  ledgerLoading={ledger.loading}
                  feeCharged={feeCharged}
                  onTab={setTab}
                  answerItems={answerItems}
                  orphanAnswers={orphanAnswers}
                  delegation={delegation}
                  onOpenDelegation={onOpenDelegation}
                  dob={dob}
                  age={age}
                  jobPicks={jobPicks}
                  best={best}
                />
              );
              return isDelegate && bestSeatsShown(app)
                ? <ApplicantBestSeats app={app} conferenceSlug={conferenceSlug} accessToken={accessToken} allocate={allocate} whyNot={whyNotAllocate}>{overview}</ApplicantBestSeats>
                : overview(null);
            })()}
            {tab === 'preferences' && (isDelegate && allocate && bestSeatsShown(app) ? (
              <ApplicantBestSeats app={app} conferenceSlug={conferenceSlug} accessToken={accessToken} allocate={allocate}>
                {({ forPref }) => <PreferencesTab app={app} action={forPref} />}
              </ApplicantBestSeats>
            ) : <PreferencesTab app={app} />)}
            {tab === 'notes' && <Card label="Notes"><NotesPanel applicationId={app.id} onCount={setNotesCount} /></Card>}
            {tab === 'experience' && (
              <ExperienceTab
                app={app}
                experienceLevel={experienceLevel}
                cv={cv.data}
                cvLoading={cv.loading}
                cvError={cv.error}
                onRetry={cv.reload}
                listedEntries={listedExperience}
                showListed={showListedExperience}
              />
            )}
            {tab === 'payment' && (
              <PaymentTab
                app={app}
                ledger={ledger.data}
                totals={totals}
                loading={ledger.loading}
                refreshing={ledger.refreshing}
                error={ledger.error}
                onReload={ledger.reload}
                accessToken={accessToken}
                conferenceSlug={conferenceSlug}
                paymentControls={paymentControls}
                feeCharged={feeCharged}
                aid={aid}
              />
            )}
          </div>

          {/* ── The decision: always in reach ── */}
          <div className="apdFoot">{tab === 'payment' ? actionsWithoutPayment : actions}</div>
        </div>
      </div>
    </Portal>
  );
}
