'use client';

/**
 * Financials dashboard (1 Oct 2026, prompt 92). One screen of cards in the
 * Conference Store's manner:
 *   header   Received and Outstanding, the display-currency picker
 *   row 1    Money (breakdown pop-up) and Things to do (the anchor)
 *   row 2    Invoices, Generate invoices (opens Invoices and Receipts), Financial aid
 *   row 3    four settings cards (payment method, registration fee, add-ons, vouchers)
 * Every number is from financials_dashboard, read on mount and again after any
 * action. The things-to-do line is from money_things_to_do.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Bell, CheckCircle2, PiggyBank, ReceiptText } from 'lucide-react';
import { Emoji3D } from '@/components/neu';
import { useManage } from '@/app/manage/[slug]/layout';
import { OUTFIT, NEU } from '@/components/neu';
import { GoldWord } from '@/components/BrandHeading';
import { PURCHASE_CSS, PurchaseShell } from '@/components/purchase/purchaseKit';
import { friendlyError } from '@/lib/friendlyError';
import { STORE_CSS, Big } from '../store/storeKit';
import { useFinancialsCurrency } from './shared';
import ConferenceCurrencyChip from './ConferenceCurrencyChip';
import {
  cents, readDashboard, readThingsToDo, type FinancialsDashboard, type ThingsToDo, type TodoKind,
} from './financialsApi';
import {
  DASH_CSS, DashCard, DashboardPlaceholder, FitBig, GENERATE_INVOICES_READY, READ_ONLY_LINE, moneyFitCss,
  PaymentMethodCard, RegistrationFeeCard, AddonsCard, VouchersCard, SpecialFeesCard, IconDisc, TINT_GOLD, TINT_GREEN,
} from './dashboardKit';
import AidCard from './AidCard';
import MoneyPopup from './MoneyPopup';
import { readPaymentCounts, type PaymentCounts } from './moneyLines';
import PaymentFlow, { HowPaymentsWork } from './onboarding/PaymentFlow';
import { readPaymentWays } from './onboarding/paymentWaysApi';
import { isStripeCountrySupported } from '@/lib/payments';
import { FeePopup, AddonsPopup, VouchersPopup } from './onboarding/SettingsPopups';
import { sessionDel, sessionGet, sessionSet, welcomeMarkerKey, welcomeSeenKey } from './onboarding/paymentApi';
import ThingsToDoPopup from './ThingsToDoPopup';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import SpecialFeesPopup, { readSpecialFees } from './SpecialFeesPopup';

const TODO_WORDS: Record<'setup' | 'proof' | TodoKind, [string, string]> = {
  proof: ['payment to review', 'payments to review'],
  refund_request: ['refund request', 'refund requests'],
  refund_not_received: ['refund not received', 'refunds not received'],
  stripe_refund_to_match: ['Stripe refund to match', 'Stripe refunds to match'],
  dispute: ['dispute', 'disputes'],
  refund_due: ['refund due', 'refunds due'],
  setup: ['payment setup to finish', 'payment setups to finish'],
};

function todoLine(t: ThingsToDo | null): string {
  if (!t) return '';
  const counts = new Map<'setup' | 'proof' | TodoKind, number>();
  // The payment setup to finish counts as one (prompt 114), first.
  if (t.setup) counts.set('setup', 1);
  if (t.proofs.length) counts.set('proof', t.proofs.length);
  for (const x of t.todos) counts.set(x.kind, (counts.get(x.kind) ?? 0) + 1);
  return [...counts.entries()]
    .map(([k, n]) => `${n} ${(TODO_WORDS[k] ?? ['thing to do', 'things to do'])[n === 1 ? 0 : 1]}`)
    .join(', ');
}

export default function FinancialsDashboardPage() {
  const { conference, financialsReadOnly, refreshConferenceQuiet } = useManage();
  const pathname = usePathname();
  const params = useSearchParams();
  // The payment flow (welcome or Payment method) and the three settings pop-ups.
  // start 6 resumes the welcome flow after Stripe (the registration fee step); start 2 is the currency step (Settings, Payments).
  const [flow, setFlow] = useState<{ mode: 'welcome' | 'payment'; start?: 2 | 6 } | null>(null);
  const [setting, setSetting] = useState<'fee' | 'addons' | 'vouchers' | 'special' | null>(null);
  // Things to do's "Move to a new question" (prompt 63): Special Fees opens on this fee's edit.
  const [specialEditId, setSpecialEditId] = useState<string | null>(null);
  // Special fees (9 Nov 2026): the card's count, read on load and after its pop-up closes.
  const [specialCount, setSpecialCount] = useState<number | null>(null);
  const [specialVersion, setSpecialVersion] = useState(0);
  const specialConfId = conference?.id ?? null;
  useEffect(() => {
    if (!specialConfId) return;
    let cancelled = false;
    void readSpecialFees(specialConfId).then(r => { if (!cancelled) setSpecialCount(r.ok ? r.fees.length : 0); });
    return () => { cancelled = true; };
  }, [specialConfId, specialVersion]);
  // "How it works" (prompt 136): only the How Payments Work step, in its own pop-up.
  const [howOpen, setHowOpen] = useState(false);
  const openParamDone = useRef(false);
  const autoWelcomeDone = useRef(false);
  const { disp } = useFinancialsCurrency();
  const [data, setData] = useState<FinancialsDashboard | null>(null);
  const [things, setThings] = useState<ThingsToDo | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [popup, setPopup] = useState<'money' | 'todo' | null>(null);
  // Distinct payments (one checkout or one manual payment, however many items), for the counts.
  const [counts, setCounts] = useState<PaymentCounts | null>(null);
  const conferenceId = conference?.id ?? null;

  useEffect(() => {
    if (!conferenceId) return;
    let alive = true;
    readDashboard(conferenceId).then(d => {
      if (!alive) return;
      setData(d);
      setError('');
      // Payments counted as payments (prompt 78), in the dashboard's currency; kept on screen while re-read.
      void readPaymentCounts(conferenceId, d.currency).then(n => { if (alive && n) setCounts(n); });
    }).catch(e => {
      if (alive) setError(friendlyError(e, 'Your Financials could not be read. Try again in a moment.'));
    });
    // The things-to-do line is a nicety: a failed read leaves only the count.
    readThingsToDo(conferenceId).then(t => { if (alive) setThings(t); }).catch(() => { if (alive) setThings(null); });
    return () => { alive = false; };
  }, [conferenceId, attempt]);

  const reload = useCallback(() => setAttempt(a => a + 1), []);
  // Extra payment methods beside the main one (prompt 31): the Payment Method card shows the count.
  const [extraMethods, setExtraMethods] = useState(0);
  useEffect(() => {
    if (!conference?.id) return;
    let alive = true;
    void readPaymentWays(conference.id).then(r => { if (alive && !('error' in r)) setExtraMethods(r.ways.length); });
    return () => { alive = false; };
  }, [conference?.id, attempt]);
  /** After anything in the payment flow or a settings pop-up was saved. */
  const afterChange = useCallback(() => { refreshConferenceQuiet(); reload(); }, [refreshConferenceQuiet, reload]);

  // ?open=payment | currency | fee | addons | vouchers | welcome4 | todo | how-payments opens that pop-up once, then leaves the URL.
  // welcome4 keeps its old name (the Stripe return writes it) and now resumes at step 5.
  // ?open=todo is the link in the owner's email to organizers (prompt 114).
  const openParam = params.get('open');
  useEffect(() => {
    if (!conferenceId || openParamDone.current || !openParam) return;
    openParamDone.current = true;
    const which = openParam;
    if (which === 'welcome4') sessionDel(welcomeMarkerKey(conferenceId));
    // Opened on a microtask: the effect only reacts to the URL, it never sets state in its own body.
    void Promise.resolve().then(() => {
      if (which === 'payment') setFlow({ mode: 'payment' });
      else if (which === 'currency') setFlow({ mode: 'payment', start: 2 });
      else if (which === 'welcome4') setFlow({ mode: 'welcome', start: 6 });
      else if (which === 'fee' || which === 'addons' || which === 'vouchers') setSetting(which);
      else if (which === 'todo') setPopup('todo');
      else if (which === 'how-payments') setHowOpen(true);
    });
    replaceUrlInPlace(pathname);
  }, [conferenceId, openParam, pathname]);

  // "Welcome to Financials" opens by itself once per browser session while nothing is set up.
  const needsSetup = !!data && data.settings.payment_method === null && !data.settings.platform_collects;
  useEffect(() => {
    if (!conferenceId || !needsSetup || autoWelcomeDone.current || openParam) return;
    autoWelcomeDone.current = true;
    const key = welcomeSeenKey(conferenceId);
    if (sessionGet(key)) return;
    sessionSet(key, '1');
    void Promise.resolve().then(() => setFlow({ mode: 'welcome' }));
  }, [conferenceId, needsSetup, openParam]);

  if (!conference) return null;

  const slug = conference.slug;
  const m = (c: number) => disp((c || 0) / 100);

  const r = data?.received;
  const o = data?.outstanding;
  const payments = counts ? counts.card + counts.manual : null;
  const todoCount = data?.todo_count ?? 0;
  const line = todoLine(things);

  return (
    <div className="gv-st">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      {popup || flow || setting || howOpen ? <style>{PURCHASE_CSS}</style> : null}

      {/* Header: the title left, the key numbers and the picker right, like the Store */}
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div className="flex items-center gap-3.5 min-w-0">
          <IconDisc icon={{ emoji: 'Money bag', lucide: PiggyBank, tint: TINT_GREEN }} size={52} />
          <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 30, color: NEU.ink, letterSpacing: '-0.02em', margin: 0 }}>
            <GoldWord tone="light">Financials</GoldWord>
          </h1>
        </div>
        <div>
          <div className="gv-fd-head-nums">
            {r && o && (
              <>
                <div className="gv-fd-head-cell">
                  <span className="gv-fd-head-big" style={{ whiteSpace: 'nowrap', fontSize: moneyFitCss(m(r.total_cents), 26, 'vw') }}>{m(r.total_cents)}</span>
                  <span className="gv-fd-head-cap">Received</span>
                </div>
                <div className="gv-fd-head-cell">
                  <span className="gv-fd-head-big gv-fd-owed gv-fd-owe" style={{ whiteSpace: 'nowrap', fontSize: moneyFitCss(m(o.total_cents), 26, 'vw') }}>{m(o.total_cents)}</span>
                  <span className="gv-fd-head-cap">Outstanding</span>
                </div>
              </>
            )}
            <div className="gv-fd-head-cell" style={{ alignSelf: 'center' }}>
              <ConferenceCurrencyChip onChanged={afterChange} />
            </div>
          </div>
          {data && data.other_currencies.length > 0 && (
            <p className="gv-fd-other">Some payments are in {data.other_currencies.join(', ')}. They are not included here</p>
          )}
        </div>
      </div>

      {financialsReadOnly && <p className="gv-st-quiet" style={{ marginBottom: 14 }}>{READ_ONLY_LINE}</p>}

      {!data && error ? (
        <p className="gv-st-err" role="alert">
          {error} <button type="button" className="gv-st-link" onClick={() => { setError(''); reload(); }}>Try again</button>
        </p>
      ) : !data || !r || !o ? (
        <DashboardPlaceholder />
      ) : (
        <div className="flex flex-col gap-4">
          {needsSetup ? (
            <section className="gv-st-card gv-fd-welcome" aria-label="Welcome to Financials">
              <div className="gv-fd-welcome-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/organiser-desk.webp" alt="" aria-hidden loading="lazy" />
              </div>
              <div className="gv-fd-welcome-body">
                <IconDisc icon={{ emoji: 'Money bag', lucide: PiggyBank, tint: TINT_GREEN }} size={56} />
                <h2 style={{ margin: '16px 0 0', fontSize: 'clamp(26px, 3vw, 36px)', fontWeight: 900, letterSpacing: '-0.02em', color: '#1C1410' }}>
                  Welcome to Financials
                </h2>
                <p className="gv-st-quiet" style={{ marginTop: 8, fontSize: 16 }}>Set up how people pay you. It takes about two minutes</p>
                <div style={{ marginTop: 20 }}>
                  <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setFlow({ mode: 'welcome' })}>Get started</button>
                </div>
              </div>
            </section>
          ) : (
          <div className="gv-fd-grid">
            {/* Money */}
            <DashCard
              title="Money"
              icon={{ emoji: 'Money bag', lucide: PiggyBank, tint: TINT_GREEN }}
              hang="start"
              hint="Everything paid to your conference and everything still owed. Received is after refunds. Outstanding counts only people you have accepted."
            >
              <div className="gv-fd-pair">
                <FitBig tone="in" n={m(r.total_cents)} cap={payments === null ? 'Received' : `Received · ${payments} payment${payments === 1 ? '' : 's'}`} />
                <FitBig tone="owed" n={m(o.total_cents)} cap={`Outstanding · ${o.items} item${o.items === 1 ? '' : 's'} from ${o.people} ${o.people === 1 ? 'person' : 'people'}`} />
              </div>
              {data.in_review.count > 0 && (
                <p className="gv-fd-review">{m(data.in_review.total_cents)} waiting for your review</p>
              )}
              <div className="gv-fd-foot">
                <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setPopup('money')}>See the breakdown</button>
                <Link href={`/manage/${slug}/financials/history`} className="gv-st-btn gv-st-outline">Transactions</Link>
              </div>
            </DashCard>

            {/* Things to do: the anchor */}
            <DashCard
              title="Things to Do"
              icon={{ emoji: 'Bell', lucide: Bell, tint: TINT_GOLD }}
              hang="end"
              className={todoCount > 0 ? 'gv-fd-todo' : undefined}
              hint="Payments and refunds waiting on you: proofs to accept or deny, refund requests, and card refunds or disputes from Stripe. People are waiting until you answer."
            >
              {todoCount > 0 ? (
                <>
                  <div>
                    <span className="gv-fd-todo-num">{todoCount}</span>
                    <span className="gv-fd-todo-word">{todoCount === 1 ? 'thing to do' : 'things to do'}</span>
                  </div>
                  {line && <p className="gv-fd-todo-line">{line}</p>}
                  <div className="gv-fd-foot">
                    <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setPopup('todo')}>Review now</button>
                  </div>
                </>
              ) : (
                <div className="gv-fd-clear">
                  <span className="gv-fd-clear-disc" aria-hidden><Emoji3D name="Check mark button" size={30} fallback={CheckCircle2} fallbackColor="#1B3828" /></span>
                  <span className="gv-fd-clear-text">You&apos;re all caught up</span>
                </div>
              )}
            </DashCard>
          </div>
          )}

          <div className="gv-fd-three">
            <DashCard
              title="Invoices"
              icon={{ emoji: 'Receipt', lucide: ReceiptText, tint: TINT_GOLD }}
              hang="start"
              hint="Every item each person was billed: tickets, registration fees and add-ons, with what is paid, owed, waived or refunded."
            >
              <Big n={data.people_billed} cap={data.people_billed === 1 ? 'person billed' : 'people billed'} />
              <div className="gv-fd-foot">
                <Link href={`/manage/${slug}/financials/invoices`} className="gv-st-btn gv-st-outline">Open invoices</Link>
              </div>
            </DashCard>

            <DashCard
              title="Receipts"
              icon={{ emoji: 'Page facing up', lucide: ReceiptText, tint: TINT_GOLD }}
              hang="center"
              line="Make a receipt for any payment, in your conference's name"
              hint="Schools and sponsors often ask for a formal receipt. Pick a person, tick their payments and make one under your conference's name. Invoices for what someone still owes are made from Invoices."
            >
              <div className="gv-fd-foot">
                {GENERATE_INVOICES_READY ? (
                  <Link href={`/manage/${slug}/financials/receipts`} className="gv-st-btn gv-st-outline">Open receipts</Link>
                ) : (
                  <>
                    <button type="button" className="gv-st-btn gv-st-outline" disabled>Open receipts</button>
                    <span className="gv-st-quiet">Available soon</span>
                  </>
                )}
              </div>
            </DashCard>

            {/* Financial aid, moved off the rail into Financials (9 Oct 2026) */}
            <AidCard conferenceId={conference.id} slug={slug} enabled={!!conference.financial_aid_enabled} />
          </div>

          <div className="gv-fd-four gv-fd-five">
            <PaymentMethodCard s={data.settings} onOpen={() => setFlow(needsSetup ? { mode: 'welcome' } : { mode: 'payment' })} readOnly={financialsReadOnly} onHow={() => setHowOpen(true)} extraMethods={extraMethods} />
            <RegistrationFeeCard s={data.settings} onOpen={() => setSetting('fee')} readOnly={financialsReadOnly} formatCents={cents} />
            <AddonsCard s={data.settings} onOpen={() => setSetting('addons')} readOnly={financialsReadOnly} />
            <VouchersCard s={data.settings} onOpen={() => setSetting('vouchers')} readOnly={financialsReadOnly} />
            <SpecialFeesCard count={specialCount} onOpen={() => setSetting('special')} readOnly={financialsReadOnly} />
          </div>
        </div>
      )}

      {popup === 'money' && data && <MoneyPopup d={data} slug={slug} conferenceId={conference.id} counts={counts} onClose={() => setPopup(null)} />}
      {flow && (
        <PaymentFlow
          conference={conference}
          mode={flow.mode}
          startStep={flow.start}
          readOnly={financialsReadOnly}
          onClose={() => { setFlow(null); afterChange(); }}
          onChanged={afterChange}
        />
      )}
      {howOpen && (
        <PurchaseShell tone="light" label="How payments work" onClose={() => setHowOpen(false)} panelClass="gv-fd-wide gv-fd-fit" testId="financials-how-payments">
          <div className="gv-fd-pop gv-st">
            <h2 className="gv-fd-pop-title" style={{ paddingRight: 40 }}>How Payments Work</h2>
            <HowPaymentsWork cardOk={!!conference.platform_collects || isStripeCountrySupported(conference.payout_country ?? '')} />
            <div className="gv-fd-footbar">
              <button type="button" className="gv-st-btn gv-st-forest" onClick={() => setHowOpen(false)} autoFocus>Got it</button>
            </div>
          </div>
        </PurchaseShell>
      )}
      {setting === 'fee' && <FeePopup conference={conference} readOnly={financialsReadOnly} onClose={() => { setSetting(null); afterChange(); }} />}
      {setting === 'addons' && <AddonsPopup conference={conference} readOnly={financialsReadOnly} onClose={() => { setSetting(null); afterChange(); }} />}
      {setting === 'vouchers' && <VouchersPopup conference={conference} readOnly={financialsReadOnly} onClose={() => { setSetting(null); afterChange(); }} />}
      {setting === 'special' && <SpecialFeesPopup conference={conference} readOnly={financialsReadOnly} startEditFeeId={specialEditId ?? undefined} onChanged={() => setSpecialVersion(v => v + 1)} onClose={() => { setSetting(null); setSpecialEditId(null); setSpecialVersion(v => v + 1); afterChange(); }} />}
      {popup === 'todo' && (
        <ThingsToDoPopup
          conferenceId={conference.id}
          readOnly={financialsReadOnly}
          onClose={() => { setPopup(null); reload(); }}
          // Every approve, refuse or clear re-reads the numbers and lists in place (prompt 78, note 40.3).
          onChanged={reload}
          onFixSpecialFee={(id) => { setPopup(null); setSpecialEditId(id); setSetting('special'); }}
          onOpenPaymentMethod={() => { setPopup(null); setFlow(needsSetup ? { mode: 'welcome' } : { mode: 'payment' }); }}
        />
      )}
    </div>
  );
}
