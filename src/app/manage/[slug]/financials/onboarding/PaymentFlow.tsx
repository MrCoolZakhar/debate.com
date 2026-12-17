'use client';

// PaymentFlow — "Welcome to Financials" and the Payment Method pop-up
// (prompt 94). One pop-up with steps, like creating a conference:
//   1 Where is your bank account?   (a country, saved with step 4's call)
//   2 What's your currency of choice? (prompt 126: the conference's ONE currency,
//                                    set_conference_currency; fixed text once money moved)
//   3 How Payments Work             (prompt 132, welcome only: card payments update by
//                                    themselves, every other way comes with a proof the
//                                    payer uploads and the organizer accepts)
//   4 How will people pay you?      (card, payment link, QR code, bank transfer, in person)
//   5 The chosen method's set-up    (ONE set_payment_setup call; card goes on to Stripe)
//   6 Registration fee              (welcome only, skippable)
//   7 Add-ons                       (welcome only, skippable)
//   Done (8)                        (welcome only)
// Since prompt 106 the welcome flow opened at step 1 starts on an intro card
// ("Welcome to Financials", not counted as a step), and Done is a real success
// screen with a summary of what was set up. The intro, Done and the
// platform-collects screen are sized to their content.
// The Payment Method pop-up (prompt 34): with nothing set up it runs Country,
// Currency, How will people pay you?, the set-up form and then "Your Payment
// Methods" (Step N of 5); with a method in use it opens straight on the list
// (Step 3 of 3), Back to Currency and Country. The welcome flow shows the list
// right after the set-up form, before the registration fee. Every set-up form
// starts with the method's name (set_payment_method_name). The currency Change
// in Settings, Payments opens it at step 2.
// Card OR one manual kind, never both: switching asks first and is one call.
// Since prompt 114: a fifth way, In-person payment (its instructions are
// required, payers can finish without a proof), and in the Payment Method
// pop-up a quiet "Set up later" under the cards while a way is in use: it asks
// first, then nothing is in use and every saved detail stays for later.
// Each step saves on Continue, so closing halfway keeps what was saved.
// `inline` (17 Dec 2026, the launch track's payments step): the same flow drawn INSIDE its
// parent instead of as a pop-up: no scrim, no fixed position, no close X, no Escape or scroll
// lock, the steps fill the container and the welcome intro card is skipped (the step above it
// already says what this is). Inline also skips step 6, Registration Fee (the applications step
// already sets the delegate price, so typing it again would charge twice), and the Done screen
// has no link out to Settings. Nothing else changes: every step, call and sentence is the same,
// and onClose still means "the flow is finished".

import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, Building2, Check, CircleCheck, Coins, CreditCard, Gift, HandCoins, ImageUp, Link2, Phone, QrCode, ReceiptText, Wallet, X,
} from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { FlagImg } from '@/components/FlagImg';
import GSelect from '@/components/GSelect';
import { CurrencyPicker } from '@/components/CurrencyPicker';
import { currencyForCountry, findCurrency } from '@/lib/currencies';
import { loadFxRates } from '@/lib/fxRates';
import { UN_COUNTRIES, getCountryByName } from '@/lib/countries';
import { isStripeCountrySupported } from '@/lib/payments';
import { SUPABASE_URL } from '@/lib/supabase';
import { notifyOk } from '@/lib/appNotify';
import { STORE_CSS } from '../../store/storeKit';
import { DASH_CSS, READ_ONLY_LINE, paymentMethodWords } from '../dashboardKit';
import { cents, readDashboard, type FinancialsDashboard } from '../financialsApi';
import ApplicationFeeSection from '../ApplicationFeeSection';
import AddonsSection from '../AddonsSection';
import StripeState from './StripeState';
import PaymentWays from './PaymentWays';
import { readPaymentWays, setMainMethodName, type WaysList } from './paymentWaysApi';
import { KindInUse, METHOD_NAME_HINT, METHOD_NAME_LABEL, METHOD_NAME_MISSING } from './PaymentWays';
import {
  METHOD_NAME, currentMethod, setPaymentSetup, setUpLater, uploadPaymentQr, sessionSet, welcomeMarkerKey,
  connectStart, readCurrencyState, setConferenceCurrency, type BankDetails, type CurrencyState, type MethodKey,
} from './paymentApi';

const NOTE_MAX = 500;
const QR_MAX_BYTES = 5 * 1024 * 1024;

export const FLOW_CSS = `
.gv-buy-panel.gv-pf-inline[data-tone]{max-width:none;width:100%;height:auto;max-height:none;min-height:0;margin:0;background:transparent;box-shadow:none;border-radius:0;overflow:visible;animation:none}
.gv-buy-panel.gv-pf-inline[data-tone] .gv-buy-body{overflow:visible;flex-direction:column;flex:0 0 auto}
.gv-pf-inline .gv-fd-pop{padding:0;gap:16px}
.gv-pf-inline .gv-fd-pop-title{padding-right:0;font-size:22px}
.gv-pf-inline .gv-pf-step{display:none}
.gv-pf-inline .gv-fd-footbar{margin:6px 0 0;padding:12px 0 2px;background:#FAF8F3}
.gv-pf-step{margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#5A5046}
.gv-pf-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
@media (min-width:720px){.gv-pf-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.gv-pf-card{position:relative;display:flex;flex-direction:column;gap:10px;padding:18px 18px 20px;border-radius:18px;border:none;background:#FFFFFF;text-align:left;cursor:pointer;font-family:inherit;color:#1C1410;box-shadow:0 1px 0 rgba(27,56,40,0.08),0 14px 30px -26px rgba(27,56,40,0.5),inset 0 0 0 1.5px rgba(27,56,40,0.1);transition:box-shadow 160ms ease,transform 120ms ease}
.gv-pf-card:hover:not(:disabled){box-shadow:0 1px 0 rgba(27,56,40,0.08),0 18px 34px -24px rgba(27,56,40,0.55),inset 0 0 0 1.5px rgba(27,56,40,0.28)}
.gv-pf-card:disabled{cursor:default;opacity:0.6}
.gv-pf-card[aria-checked="true"]{box-shadow:0 0 0 3px #1B3828,0 18px 34px -24px rgba(27,56,40,0.55)}
.gv-pf-card:focus{outline:none}
.gv-pf-card:focus-visible{box-shadow:0 0 0 3px #FFFFFF,0 0 0 6px #1B3828}
.gv-pf-icon{width:48px;height:48px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;background:rgba(238,217,138,0.45);color:#1B3828}
.gv-pf-title{margin:0;font-size:18px;font-weight:800;letter-spacing:-0.01em}
.gv-pf-desc{margin:0;font-size:14px;line-height:1.5;color:#5A5046}
.gv-pf-tick{position:absolute;top:14px;right:14px;width:26px;height:26px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;background:#1B3828;color:#EED98A}
.gv-pf-input{width:100%;height:50px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.28);background:#FFFFFF;color:#1C1410;font-family:inherit;font-size:15.5px}
.gv-pf-input:focus{outline:none;border-color:#1B3828;box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
.gv-pf-input[aria-invalid="true"]{border-color:#8B2020}
.gv-pf-select{cursor:pointer;flex:1 1 auto;min-width:0}
.gv-pf-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
@media (min-width:640px){.gv-pf-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.gv-pf-qr{width:180px;height:180px;border-radius:14px;background:#FFFFFF;object-fit:contain;box-shadow:inset 0 0 0 1.5px rgba(27,56,40,0.12)}
.gv-pf-done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:12px 0 4px}
/* The success screen (prompt 106): a check that pops in with a burst of gold and forest */
.gv-pf-win{position:relative;width:72px;height:72px;margin:6px 0 4px}
.gv-pf-win-disc{position:relative;z-index:1;width:72px;height:72px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1B3828 0%,#2A5A3C 100%);color:#EED98A;box-shadow:0 14px 30px -14px rgba(27,56,40,0.6);animation:gvPfPop 520ms cubic-bezier(0.2,1.4,0.4,1) both}
.gv-pf-bit{position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px 0 0 -4px;border-radius:2px;opacity:0;animation:gvPfBurst 900ms ease-out 180ms both}
@keyframes gvPfPop{0%{transform:scale(0.3);opacity:0}70%{transform:scale(1.12);opacity:1}100%{transform:scale(1)}}
@keyframes gvPfBurst{0%{opacity:1;transform:rotate(var(--a)) translateY(0) scale(1)}100%{opacity:0;transform:rotate(var(--a)) translateY(-64px) scale(0.6)}}
@media (prefers-reduced-motion:reduce){.gv-pf-win-disc{animation:none}.gv-pf-bit{display:none}}
.gv-pf-win-title{margin:0;font-size:32px;font-weight:900;letter-spacing:-0.02em;line-height:1.1;color:#1C1410}
.gv-pf-sum{width:100%;max-width:420px;display:flex;flex-direction:column;border-radius:16px;background:#FFFFFF;padding:4px 16px;text-align:left}
.gv-pf-sum-row{display:flex;align-items:center;gap:12px;padding:12px 0}
.gv-pf-sum-row + .gv-pf-sum-row{border-top:1px solid rgba(27,56,40,0.12)}
.gv-pf-sum-icon{width:36px;height:36px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:rgba(238,217,138,0.45);color:#1B3828;flex-shrink:0}
.gv-pf-sum-row b{display:block;font-size:15px;color:#1C1410}
.gv-pf-sum-row small{display:block;font-size:13px;color:#5A5046}
.gv-pf-intro{display:flex;flex-direction:column;gap:0;margin:-30px -28px -26px;overflow:hidden}
.gv-pf-intro-photo{height:170px;background:#E4DCCA}
.gv-pf-intro-photo img{width:100%;height:100%;object-fit:cover;display:block}
.gv-pf-intro-body{padding:26px 28px 28px;display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.gv-pf-cur-fixed{display:flex;align-items:center;gap:12px;margin:0;height:50px;padding:0 14px;border-radius:12px;background:rgba(27,56,40,0.05);box-shadow:inset 0 0 0 1.5px rgba(27,56,40,0.14);font-size:15.5px;color:#1C1410}
.gv-pf-cur-fixed b{font-weight:800;letter-spacing:0.02em}
.gv-pf-cur-fixed span{color:#5A5046}
`;

type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 'list';
const NAME_MAX = 40;
type FieldErrs = Partial<Record<'name' | 'country' | 'method' | 'manual_kind' | 'url' | 'qr' | 'phone' | 'note' | 'account_name' | 'account_number' | 'swift' | 'bank_name' | 'reference', string>>;

const METHOD_CARDS: { key: MethodKey; title: string; desc: string; icon: React.ReactNode }[] = [
  { key: 'card', title: 'Pay by card', icon: <CreditCard size={24} strokeWidth={2.2} />,
    desc: 'Payers pay by card inside Gavelling and everything updates automatically. Stripe keeps a small percentage plus a fixed fee on each payment. That fee is your conference\'s cost, and Stripe keeps it on refunds too.' },
  { key: 'link', title: 'Payment link', icon: <Link2 size={24} strokeWidth={2.2} />,
    desc: 'Send payers to your own payment page. You confirm payments by reviewing the proofs payers upload.' },
  { key: 'qr', title: 'Payment QR code', icon: <QrCode size={24} strokeWidth={2.2} />,
    desc: 'Show a QR code payers scan with their banking app. You confirm payments by reviewing the proofs payers upload.' },
  { key: 'phone', title: 'Phone number', icon: <Phone size={24} strokeWidth={2.2} />,
    desc: 'Show a phone number payers send money to (for example a mobile money or bank app number). You confirm payments by reviewing the proofs payers upload.' },
  { key: 'bank', title: 'Bank transfer', icon: <Building2 size={24} strokeWidth={2.2} />,
    desc: 'Show your bank details with copy buttons. You confirm payments by reviewing the proofs payers upload.' },
  { key: 'in_person', title: 'In-person payment', icon: <HandCoins size={24} strokeWidth={2.2} />,
    desc: 'Payers pay you in person, for example in cash at registration. They see your instructions and can finish without a proof. You confirm each payment yourself.' },
];

const IN_PERSON_NOTE_NEEDED = 'Add the instructions for paying in person, for example where and when to pay.';

const qrUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/conference-assets/${path.split('/').map(encodeURIComponent).join('/')}`;

/** The flow's frame when it sits inside a page: the panel's own class (so every
 *  descendant rule written for the pop-up still applies), none of its chrome. */
const InlineShell = ({ label, testId, panelClass, children }: Pick<ComponentProps<typeof PurchaseShell>, 'label' | 'testId' | 'panelClass' | 'children'>) => (
  <div className={`gv-buy-panel gv-pf-inline${panelClass ? ` ${panelClass}` : ''}`} data-tone="light" role="group" aria-label={label} data-testid={testId}>
    <div className="gv-buy-body">{children}</div>
  </div>
);

export default function PaymentFlow({ conference, mode, startStep, readOnly, inline = false, onClose, onChanged }: {
  conference: Conference;
  /** 'welcome' runs all the steps; 'payment' is the Payment Method pop-up (steps 1, 2, 4 and 5). */
  mode: 'welcome' | 'payment';
  startStep?: Step;
  readOnly: boolean;
  /** Drawn inside its parent, not as a pop-up (see the note at the top). */
  inline?: boolean;
  onClose: () => void;
  /** Re-read the conference and the dashboard after something was saved. */
  onChanged: () => void;
}) {
  const current = currentMethod(conference);
  // Free conferences and platform-collected payments have one method and no list.
  const isFree = conference.payment_method === 'manual' && conference.external_payment_note === 'This conference is free.';
  const multiAllowed = !conference.platform_collects && !isFree;
  // Opened with a method in use: straight on the list, a three-step flow (prompt 34).
  const [laterMode] = useState(() => mode === 'payment' && startStep === undefined && !!current && multiAllowed);
  const [step, setStep] = useState<Step>(startStep ?? (mode === 'payment' ? (laterMode ? 'list' : current ? 4 : 1) : 1));
  // Opened straight on the currency step (the Change door): never suggest the bank country's currency.
  const openedOnCurrency = startStep === 2;
  // The intro card before step 1 (prompt 106): only the welcome flow opened from the start.
  const [intro, setIntro] = useState(mode === 'welcome' && startStep === undefined && !conference.platform_collects && !inline);
  // The success screen's summary, read fresh when Done is reached.
  const [summary, setSummary] = useState<FinancialsDashboard['settings'] | null>(null);
  const [country, setCountry] = useState(conference.payout_country || getCountryByName(conference.country)?.code || '');
  const [method, setMethod] = useState<MethodKey | null>(current);
  const [url, setUrl] = useState(conference.external_payment_url ?? '');
  const [note, setNote] = useState(conference.external_payment_note ?? '');
  const [qrPath, setQrPath] = useState<string | null>(conference.payment_qr_path ?? null);
  const [phone, setPhone] = useState(conference.payment_phone ?? '');
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const b = conference.bank_details ?? {};
  const [bank, setBank] = useState<BankDetails>({
    account_name: b.account_name ?? '', account_number: b.account_number ?? '', swift: b.swift ?? '',
    bank_name: b.bank_name ?? '', reference: b.reference ?? '',
  });
  const [errs, setErrs] = useState<FieldErrs>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [askSwitch, setAskSwitch] = useState(false);
  const [askLater, setAskLater] = useState(false);
  // Step 2, the conference's one currency (prompt 126). `cur` is what the
  // database says (re-read each time the step opens), `pick` what is chosen.
  const [cur, setCur] = useState<CurrencyState | null>(null);
  const [curFor, setCurFor] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pick, setPick] = useState('');
  const [curErr, setCurErr] = useState('');
  useEffect(() => {
    if (step !== 2) return;
    let alive = true;
    void Promise.all([readCurrencyState(conference.id), loadFxRates().catch(() => new Map<string, number>())]).then(([st, rates]) => {
      if (!alive) return;
      const list = [...rates.keys()].map(k => k.toUpperCase());
      setCodes(list);
      if ('error' in st) { setCurErr(st.error); return; }
      setCurErr('');
      setCur(st);
      setCurFor(country);
      // Locked or priced: the currency in use. Opened straight on this step
      // (the Change door, ?open=currency; prompt 136): the conference's
      // current currency. Only when reached from step 1 in this pop-up with
      // no prices yet is the bank country's currency suggested (when the
      // rates know it).
      const local = currencyForCountry(country)?.code ?? null;
      setPick(openedOnCurrency || st.locked || st.priced || !local || (list.length > 0 && !list.includes(local)) ? st.currency : local);
    });
    return () => { alive = false; };
  }, [step, conference.id, country, openedOnCurrency]);

  // What was set up, for the success screen. A failed read only leaves the summary out.
  useEffect(() => {
    if (step !== 8) return;
    let alive = true;
    readDashboard(conference.id).then(d => { if (alive) setSummary(d.settings); }).catch(() => {});
    return () => { alive = false; };
  }, [step, conference.id]);
  const busyRef = useRef(false);
  const qrInput = useRef<HTMLInputElement | null>(null);

  // Set when the kind cards or the form were opened from the list: Back and Save return there.
  const backToList = useRef(false);
  // The methods in use (the kind cards' checks) and the first method's name.
  const [ways, setWays] = useState<WaysList | null>(null);
  const [methodName, setMethodName] = useState('');
  const nameTouched = useRef(false);
  const [waysVersion, setWaysVersion] = useState(0);
  useEffect(() => {
    if (!multiAllowed) return;
    let alive = true;
    void readPaymentWays(conference.id).then(r => {
      if (!alive || 'error' in r) return;
      setWays(r);
      if (!nameTouched.current) setMethodName(r.mainName ?? '');
    });
    return () => { alive = false; };
  }, [conference.id, multiAllowed, waysVersion]);
  const kindCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (current) m.set(current, 1);
    for (const w of ways?.ways ?? []) m.set(w.manual_kind, (m.get(w.manual_kind) ?? 0) + 1);
    return m;
  }, [current, ways]);

  const countries = useMemo(() => [...UN_COUNTRIES].sort((a, b2) => a.name.localeCompare(b2.name)), []);
  const countryName = countries.find(c => c.code === country)?.name ?? country;
  const cardOk = isStripeCountrySupported(country);
  // Step counters (prompt 34): the welcome flow 8 (the list after the set-up form),
  // the Payment Method pop-up 5 on a first set-up, 3 when it opens on the list.
  const total = mode === 'welcome' ? 8 : laterMode ? 3 : 5;
  const shownStep = laterMode
    ? (step === 1 ? 1 : step === 2 ? 2 : 3)
    : mode === 'welcome'
      ? (step === 'list' ? 6 : step === 6 ? 7 : step === 7 ? 8 : step)
      : (step === 'list' ? 5 : step === 4 ? 3 : step === 5 ? 4 : step);
  const hasStripeAccount = !!conference.stripe_account_id
    || conference.connect_onboarding_status === 'pending' || conference.connect_onboarding_status === 'complete';

  const busyRun = async (fn: () => Promise<void>) => {
    if (busyRef.current || readOnly) return;
    busyRef.current = true; setBusy(true); setErr('');
    try { await fn(); } finally { busyRef.current = false; setBusy(false); }
  };

  /** Client checks first, so the server rarely has to refuse. */
  const localErrors = (): FieldErrs => {
    const e: FieldErrs = {};
    if (multiAllowed) {
      const n = methodName.trim();
      if (!n) e.name = METHOD_NAME_MISSING;
      else if (n.length > NAME_MAX) e.name = 'Keep the name under 40 characters.';
    }
    if (!country) e.country = 'Choose the country your bank account is in.';
    if (method === 'link') {
      const u = url.trim();
      if (!u) e.url = 'Add the link to your payment page.';
      else if (!/^https:\/\/\S+\.\S+$/i.test(u)) e.url = 'The link must start with https:// and be a full web address.';
    }
    if (method === 'qr' && !qrPath && !qrFile) e.qr = 'Upload your payment QR code image.';
    if (method === 'phone') {
      const ph = phone.trim();
      const digits = ph.replace(/\D/g, '').length;
      if (!ph) e.phone = 'Add the phone number people pay to.';
      else if (ph.length > 40 || !/^\+?[0-9 ()./-]+$/.test(ph) || digits < 6 || digits > 20) e.phone = 'Enter a phone number with digits only, for example +44 7700 900123.';
    }
    if (method === 'bank') {
      if (!bank.account_name.trim()) e.account_name = 'Add the name on the account.';
      if (!bank.account_number.trim()) e.account_number = 'Add the IBAN or account number.';
      const sw = bank.swift.trim().toUpperCase();
      if (sw && !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(sw)) e.swift = 'A SWIFT or BIC code has 8 or 11 letters and numbers.';
    }
    if (method === 'in_person' && !note.trim()) e.note = IN_PERSON_NOTE_NEEDED;
    if (note.trim().length > NOTE_MAX) e.note = 'Keep the instructions under 500 characters.';
    return e;
  };

  /** Step 5's one write. Returns true when it landed. */
  const save = async (): Promise<boolean> => {
    if (!method) return false;
    const local = localErrors();
    if (Object.keys(local).length > 0) { setErrs(local); if (local.country) setStep(1); return false; }
    setErrs({});
    let path = qrPath;
    if (method === 'qr' && qrFile) {
      const up = await uploadPaymentQr(conference.id, qrFile);
      if ('error' in up) { setErrs({ qr: up.error }); return false; }
      path = up.path;
      setQrPath(up.path);
      setQrFile(null);
    }
    const r = await setPaymentSetup({
      conferenceId: conference.id, country, method, url, note, qrPath: path, phone,
      bank: { ...bank, swift: bank.swift.trim().toUpperCase() },
    });
    if (!r.ok) {
      if (r.field) {
        setErrs({ [r.field]: r.error } as FieldErrs);
        if (r.field === 'country') setStep(1);
        if (r.field === 'method' || r.field === 'manual_kind') setStep(4);
      } else setErr(r.error);
      return false;
    }
    // The first method's name, a second verified write (prompt 34).
    if (multiAllowed) {
      const nr = await setMainMethodName(conference.id, methodName);
      if (!nr.ok) { setErrs({ name: nr.error }); onChanged(); return false; }
    }
    onChanged();
    setWaysVersion(v => v + 1);
    return true;
  };

  /** After the first method saved: on to the list (or, without one, the fee or done). */
  const afterSave = () => {
    backToList.current = false;
    if (multiAllowed) { notifyOk('Payment method saved', 'financials'); setStep('list'); return; }
    finishMain();
  };
  /** What saving the main method did before several methods existed. */
  const finishMain = () => {
    if (mode === 'welcome') setStep(inline ? 7 : 6);
    else { notifyOk('Payment method saved', 'financials'); onClose(); }
  };

  const continueSetup = () => busyRun(async () => {
    if (mode === 'payment' && current && method !== current && !askSwitch) { setAskSwitch(true); return; }
    setAskSwitch(false);
    if (method === 'card') {
      const ok = await save();
      if (!ok) return;
      if (hasStripeAccount) { afterSave(); return; }
      // No account yet: on to Stripe. The welcome flow resumes at step 5 on return.
      if (mode === 'welcome') sessionSet(welcomeMarkerKey(conference.id), '1');
      const r = await connectStart(conference.id, country || null);
      if ('error' in r) { setErr(r.error); return; }
      window.location.assign(r.url);
      return;
    }
    if (await save()) afterSave();
  });

  // "Set up later" (prompt 114): one call, then nothing is in use; the details stay.
  const later = () => busyRun(async () => {
    const r = await setUpLater(conference.id);
    if (!r.ok) { setErr(r.error); return; }
    setAskLater(false);
    notifyOk('Payments set up later', 'financials');
    onChanged();
    onClose();
  });

  const pickQr = (f: File | null) => {
    setErrs(e => ({ ...e, qr: undefined }));
    if (!f) return;
    if (!/^image\/(png|jpe?g)$/.test(f.type)) { setErrs(e => ({ ...e, qr: 'Upload a PNG or JPG image.' })); return; }
    if (f.size > QR_MAX_BYTES) { setErrs(e => ({ ...e, qr: 'That image is over 5 MB. Upload a smaller one.' })); return; }
    setQrFile(f);
    setQrPreview(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(f); });
  };

  const fieldErr = (k: keyof FieldErrs) => errs[k] ? <p className="gv-st-err" role="alert">{errs[k]}</p> : null;

  const inPerson = method === 'in_person';
  const notesField = (
    <div>
      <label className="gv-fd-label" htmlFor="gv-pf-note">{inPerson ? 'Instructions for payment' : 'Instructions for payers (optional)'}</label>
      <textarea id="gv-pf-note" className="gv-fd-text" maxLength={NOTE_MAX} value={note} disabled={readOnly} required={inPerson}
        placeholder={inPerson ? 'For example: Pay in cash at the registration desk on day one' : undefined}
        onChange={e => { setNote(e.target.value); setErrs(x => ({ ...x, note: undefined })); }} aria-invalid={!!errs.note} />
      <p className="gv-fd-count">{note.length} / {NOTE_MAX}</p>
      <p className="gv-fd-note" style={{ marginTop: 4 }}>No need to ask for screenshots. Payers upload their proof on Gavelling and you accept it in Financials</p>
      {fieldErr('note')}
    </div>
  );

  const bankField = (k: keyof BankDetails, label: string, required: boolean, placeholder?: string) => (
    <div>
      <label className="gv-fd-label" htmlFor={`gv-pf-${k}`}>{label}{required ? '' : ' (optional)'}</label>
      <input id={`gv-pf-${k}`} className="gv-pf-input" value={bank[k]} disabled={readOnly} placeholder={placeholder}
        maxLength={k === 'swift' ? 11 : 120} aria-invalid={!!errs[k]}
        onChange={e => { const v = e.target.value; setBank(x => ({ ...x, [k]: v })); setErrs(x => ({ ...x, [k]: undefined })); }} />
      {fieldErr(k)}
    </div>
  );

  // The first field of every set-up form (prompt 34): the method's name.
  const nameField = multiAllowed ? (
    <div>
      <label className="gv-fd-label" htmlFor="gv-pf-name">{METHOD_NAME_LABEL}</label>
      <input id="gv-pf-name" className="gv-pf-input" value={methodName} maxLength={NAME_MAX} disabled={readOnly} required aria-invalid={!!errs.name}
        onChange={e => { nameTouched.current = true; setMethodName(e.target.value); setErrs(x => ({ ...x, name: undefined })); }} />
      <p className="gv-fd-note" style={{ marginTop: 4 }}>{METHOD_NAME_HINT}</p>
      {fieldErr('name')}
    </div>
  ) : null;

  // ── Steps ──────────────────────────────────────────────────────────────
  let title = '';
  let body: React.ReactNode = null;
  let primary: { label: string; onClick: () => void; disabled?: boolean } | null = null;
  let skip: (() => void) | null = null;

  if (step === 1) {
    title = 'Where Is Your Bank Account?';
    body = (
      <div>
        <label className="gv-fd-label" htmlFor="gv-pf-country">Country</label>
        <div className="flex items-center gap-3">
          {country && <FlagImg code={country} size={24} />}
          <GSelect id="gv-pf-country" className="gv-pf-input gv-pf-select" value={country} disabled={readOnly} invalid={!!errs.country}
            onChange={v => { setCountry(v); setErrs(x => ({ ...x, country: undefined })); }}
            placeholder="Choose a country" searchPlaceholder="Search countries"
            options={countries.map(c => ({ value: c.code, label: c.name }))} />
        </div>
        {fieldErr('country')}
        <p className="gv-fd-note" style={{ marginTop: 10 }}>This decides which ways to pay you can offer</p>
      </div>
    );
    primary = { label: 'Continue', disabled: !country, onClick: () => { if (country) setStep(2); } };
  } else if (step === 2) {
    title = "What's Your Currency of Choice?";
    const acronym = conference.acronym || conference.full_name;
    const ready = !!cur && curFor === country && codes !== null;
    const curName = (code: string) => findCurrency(code)?.name ?? code;
    body = !ready || !cur ? (
      curErr ? <p className="gv-st-err" role="alert">{curErr}</p> : <div className="gv-fd-ph" style={{ height: 50, borderRadius: 12 }} aria-busy="true" />
    ) : cur.locked ? (
      <div>
        <span className="gv-fd-label">Currency</span>
        <p className="gv-pf-cur-fixed"><b>{cur.currency}</b><span>{curName(cur.currency)}</span></p>
        <p className="gv-fd-note" style={{ marginTop: 10 }}>Payments have already been made in {cur.currency}, so {cur.currency} stays your conference&apos;s currency</p>
      </div>
    ) : (
      <div>
        <label className="gv-fd-label" htmlFor="gv-pf-currency">Currency</label>
        <CurrencyPicker id="gv-pf-currency" value={pick} onChange={(v) => { setPick(v); setCurErr(''); }} variant="bordered" showName
          options={codes && codes.length > 0 ? codes : undefined} disabled={readOnly} style={{ width: '100%', height: 50 }} />
        {curErr && <p className="gv-st-err" role="alert">{curErr}</p>}
        <p className="gv-fd-note" style={{ marginTop: 10 }}>Every price, fee and receipt for {acronym} uses this currency</p>
        {cur.priced && pick === cur.currency && (
          <p className="gv-fd-note" style={{ marginTop: 6 }}>Your prices are already in {cur.currency}</p>
        )}
        {cur.priced && pick !== cur.currency && (
          <p className="gv-fd-note" style={{ marginTop: 6, fontWeight: 700, color: '#6B4F12' }}>Your prices keep their numbers and will be shown in {pick}</p>
        )}
      </div>
    );
    primary = {
      label: 'Continue',
      disabled: !ready,
      onClick: () => {
        const next: Step = laterMode ? 'list' : mode === 'payment' ? 4 : 3;
        if (!cur || cur.locked || !pick || pick === cur.currency) { setStep(next); return; }
        void busyRun(async () => {
          const r = await setConferenceCurrency(conference.id, pick);
          if (!r.ok) { setCurErr(r.error); return; }
          const st = await readCurrencyState(conference.id);
          if (!('error' in st)) { setCur(st); setPick(st.currency); }
          onChanged();
          setStep(next);
        });
      },
    };
  } else if (step === 3) {
    title = 'How Payments Work';
    body = <HowPaymentsWork cardOk={cardOk} />;
    primary = { label: 'Continue', onClick: () => setStep(4) };
  } else if (step === 4) {
    title = 'How Will People Pay You?';
    const cards = METHOD_CARDS.filter(m => m.key !== 'card' || cardOk);
    body = (
      <div>
        <div className="gv-pf-cards" role="radiogroup" aria-label="How people pay you">
          {cards.map(m => {
            // A card method already exists (the first method) and is not the one being edited.
            const cardTaken = m.key === 'card' && current === 'card' && method !== 'card';
            return (
              <button key={m.key} type="button" role="radio" aria-checked={method === m.key} className="gv-pf-card" disabled={cardTaken}
                onClick={() => { setMethod(m.key); setErrs({}); setAskSwitch(false); setAskLater(false); }}>
                {method === m.key
                  ? <span className="gv-pf-tick" aria-hidden><Check size={15} strokeWidth={3} /></span>
                  : <KindInUse count={kindCounts.get(m.key) ?? 0} />}
                <span className="gv-pf-icon" aria-hidden>{m.icon}</span>
                <p className="gv-pf-title">{m.title}</p>
                <p className="gv-pf-desc">{cardTaken ? 'You already have a card payment method' : m.desc}</p>
              </button>
            );
          })}
        </div>
        {!cardOk && country && (
          <p className="gv-fd-note" style={{ marginTop: 12 }}>Card payments are not available for bank accounts in {countryName} yet</p>
        )}
        <p className="gv-fd-note" style={{ marginTop: 10 }}>
          Bank account in {countryName || 'no country yet'}{' '}
          <button type="button" className="gv-st-link" onClick={() => setStep(1)}>Change</button>
          , prices in {(cur?.currency ?? conference.fee_currency ?? '').toUpperCase() || 'no currency yet'}{' '}
          <button type="button" className="gv-st-link" onClick={() => setStep(2)}>Change</button>
        </p>
        {fieldErr('method')}{fieldErr('manual_kind')}
        {mode === 'payment' && current && !readOnly && !askLater && (
          <p className="gv-fd-note" style={{ marginTop: 14 }}>
            <button type="button" className="gv-st-link" onClick={() => { setErr(''); setAskLater(true); }}>Set up later</button>
          </p>
        )}
      </div>
    );
    primary = { label: 'Continue', disabled: !method || (method === 'card' && !cardOk), onClick: () => { if (method) setStep(5); } };
  } else if (step === 5) {
    if (method === 'card') {
      title = 'Pay by Card';
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {nameField}
          {hasStripeAccount ? (
            <StripeState conference={conference} countryCode={country || null} readOnly={readOnly} onRefreshed={onChanged}
              beforeLeave={mode === 'welcome' ? () => sessionSet(welcomeMarkerKey(conference.id), '1') : undefined} />
          ) : (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55 }}>
              Stripe handles card payments and pays them into your bank account. Next, Stripe asks for your organisation&apos;s details and your bank account. It takes about five minutes, and you come straight back here
            </p>
          )}
        </div>
      );
      primary = {
        label: hasStripeAccount ? (current === 'card' ? (mode === 'welcome' ? 'Continue' : 'Done') : 'Use card payments') : 'Continue to Stripe',
        onClick: () => { void continueSetup(); },
      };
    } else if (method === 'link') {
      title = 'Payment Link';
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {nameField}
          <div>
            <label className="gv-fd-label" htmlFor="gv-pf-url">Link to your payment page</label>
            <input id="gv-pf-url" className="gv-pf-input" type="url" inputMode="url" placeholder="https://" value={url} disabled={readOnly}
              aria-invalid={!!errs.url} onChange={e => { setUrl(e.target.value); setErrs(x => ({ ...x, url: undefined })); }} />
            {fieldErr('url')}
          </div>
          {notesField}
        </div>
      );
      primary = { label: 'Save', onClick: () => { void continueSetup(); } };
    } else if (method === 'qr') {
      title = 'Payment QR Code';
      const preview = qrPreview ?? (qrPath ? qrUrl(qrPath) : null);
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {nameField}
          <div>
            <span className="gv-fd-label">Your QR code (PNG or JPG, up to 5 MB)</span>
            <input ref={qrInput} type="file" accept="image/png,image/jpeg" className="sr-only" onChange={e => pickQr(e.target.files?.[0] ?? null)} />
            <div className="flex items-end gap-4 flex-wrap">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Your payment QR code" className="gv-pf-qr" />
              ) : (
                <span className="gv-pf-qr" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#5A5046' }} aria-hidden>
                  <QrCode size={40} strokeWidth={1.8} />
                </span>
              )}
              <button type="button" className="gv-st-btn gv-st-outline" disabled={readOnly || busy} onClick={() => qrInput.current?.click()}>
                <ImageUp size={16} strokeWidth={2.2} aria-hidden /> {preview ? 'Replace image' : 'Upload image'}
              </button>
            </div>
            {fieldErr('qr')}
          </div>
          {notesField}
        </div>
      );
      primary = { label: 'Save', onClick: () => { void continueSetup(); } };
    } else if (method === 'phone') {
      title = 'Phone Number';
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {nameField}
          <div>
            <label className="gv-fd-label" htmlFor="gv-pf-phone">Phone number people pay to</label>
            <input id="gv-pf-phone" className="gv-pf-input" type="tel" inputMode="tel" autoComplete="off" placeholder="+44 7700 900123" value={phone} disabled={readOnly}
              maxLength={40} aria-invalid={!!errs.phone} onChange={e => { setPhone(e.target.value); setErrs(x => ({ ...x, phone: undefined })); }} />
            {fieldErr('phone')}
          </div>
          {notesField}
        </div>
      );
      primary = { label: 'Save', onClick: () => { void continueSetup(); } };
    } else if (method === 'in_person') {
      title = 'In-Person Payment';
      body = <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{nameField}{notesField}</div>;
      primary = { label: 'Save', onClick: () => { void continueSetup(); } };
    } else if (method === 'bank') {
      title = 'Bank Transfer';
      body = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {nameField}
          <div className="gv-pf-grid">
            {bankField('account_name', 'Name on the account', true)}
            {bankField('account_number', 'IBAN or account number', true)}
            {bankField('swift', 'SWIFT or BIC', false)}
            {bankField('bank_name', 'Bank name', false)}
          </div>
          {bankField('reference', 'Payment reference', false, 'For example your name and conference')}
          {notesField}
        </div>
      );
      primary = { label: 'Save', onClick: () => { void continueSetup(); } };
    }
  } else if (step === 6) {
    title = 'Registration Fee';
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="gv-fd-note" style={{ fontSize: 15 }}>A fee charged once per delegation, or once per delegate, on top of the conference ticket</p>
        <ApplicationFeeSection conference={conference} bare />
      </div>
    );
    primary = { label: 'Continue', onClick: () => setStep(7) };
    skip = () => setStep(7);
  } else if (step === 7) {
    title = 'Add-ons';
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="gv-fd-note" style={{ fontSize: 15 }}>Extras payers can add, like a socials ticket or a T-shirt</p>
        <AddonsSection conference={conference} bare />
      </div>
    );
    primary = { label: 'Continue', onClick: () => setStep(8) };
    skip = () => setStep(8);
  }

  const Shell = (inline ? InlineShell : PurchaseShell) as unknown as typeof PurchaseShell;
  const showBack = typeof step === 'number' && step > 1 && step < 8;
  const fitted = intro || step === 8 || !!conference.platform_collects;
  /** Back from a step (prompt 34): the kind cards and the form return to the list when opened from it. */
  const backFrom = (st: Step): Step => {
    if (st === 4) return backToList.current ? 'list' : mode === 'payment' ? 2 : 3;
    if (st === 5) return backToList.current && method === current ? 'list' : 4;
    if (st === 6 || (inline && st === 7)) return multiAllowed ? 'list' : 5;
    return (typeof st === 'number' ? st - 1 : 2) as Step;
  };

  return (
    <>
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{FLOW_CSS}</style>
      <style>{PURCHASE_CSS}</style>
      <Shell tone="light" label={mode === 'welcome' ? 'Welcome to Financials' : 'Payment method'} onClose={onClose} panelClass={fitted ? 'gv-fd-mid gv-fd-fit' : 'gv-fd-wide gv-fd-fit'} testId="financials-payment-flow">
        <div className="gv-fd-pop gv-st">
          {conference.platform_collects ? (
            <div className="gv-pf-done">
              <span className="gv-pf-win"><span className="gv-pf-win-disc" aria-hidden><CircleCheck size={34} strokeWidth={2.2} /></span></span>
              <h2 className="gv-pf-win-title">Gavelling Collects Payments for You</h2>
              <p className="gv-fd-note" style={{ fontSize: 15 }}>Payers pay by card and there is nothing to set up</p>
              <button type="button" className="gv-st-btn gv-st-forest" onClick={onClose}>Close</button>
            </div>
          ) : intro ? (
            <div className="gv-pf-intro">
              <div className="gv-pf-intro-photo">
                {/* The photo of the Welcome card on the Financials page. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/organiser-desk.webp" alt="" aria-hidden />
              </div>
              <div className="gv-pf-intro-body">
                <h2 className="gv-fd-pop-title">Welcome to Financials</h2>
                <p className="gv-fd-note" style={{ fontSize: 15.5, lineHeight: 1.55 }}>
                  Set up how you get paid, your registration fee and any extras in a few short steps. Payments then land straight in your account and every receipt is made for you.
                </p>
                <button type="button" className="gv-st-btn gv-st-forest" style={{ marginTop: 6 }} onClick={() => setIntro(false)} autoFocus>Let&apos;s get started</button>
              </div>
            </div>
          ) : step === 'list' ? (
            <PaymentWays
              conference={conference}
              mainKind={current}
              readOnly={readOnly}
              cardOk={cardOk}
              country={country}
              welcome={mode === 'welcome'}
              stepLine={`Step ${shownStep} of ${total}`}
              onBack={() => { setErr(''); setStep(2); }}
              onEditMain={() => { backToList.current = true; setMethod(current); setErrs({}); setErr(''); setWaysVersion(v => v + 1); setStep(5); }}
              onAddFirst={() => { backToList.current = true; setMethod(null); setErrs({}); setErr(''); setStep(4); }}
              onDone={() => { if (mode === 'welcome') setStep(inline ? 7 : 6); else onClose(); }}
              onChanged={() => { onChanged(); setWaysVersion(v => v + 1); }}
            />
          ) : step === 8 ? (
            <div className="gv-pf-done">
              <span className="gv-pf-win" aria-hidden>
                {BURST.map((b, i) => (
                  <span key={i} className="gv-pf-bit" style={{ ['--a' as string]: `${b.a}deg`, background: b.c, animationDelay: `${180 + (i % 3) * 40}ms` } as React.CSSProperties} />
                ))}
                <span className="gv-pf-win-disc"><Check size={36} strokeWidth={3} /></span>
              </span>
              <h2 className="gv-pf-win-title">You&apos;re Ready to Take Payments</h2>
              {summary && (
                <div className="gv-pf-sum">
                  <SummaryRow icon={<Coins size={18} strokeWidth={2.2} />}
                    title={`Prices in ${(cur?.currency ?? conference.fee_currency ?? '').toUpperCase()} · ${findCurrency(cur?.currency ?? conference.fee_currency)?.name ?? ''}`} />
                  <SummaryRow icon={<Wallet size={18} strokeWidth={2.2} />} title={summaryMethod(summary)} />
                  <SummaryRow icon={<ReceiptText size={18} strokeWidth={2.2} />} title={summaryFee(summary)} />
                  <SummaryRow icon={<Gift size={18} strokeWidth={2.2} />}
                    title={summary.addons_active > 0 ? `${summary.addons_active} add-on${summary.addons_active === 1 ? '' : 's'}` : 'No add-ons'} />
                </div>
              )}
              <button type="button" className="gv-st-btn gv-st-forest" style={{ marginTop: 4 }} onClick={onClose}>{inline ? 'Done' : 'Go to Financials'}</button>
              {inline
                ? <p className="gv-fd-note" style={{ margin: 0 }}>You can add extra fees and add-ons later in Financials.</p>
                : <Link href={`/manage/${conference.slug}/settings?tab=applications`} className="gv-st-link" onClick={onClose}>Set fees for each role</Link>}
            </div>
          ) : (
            <>
              <div style={{ paddingRight: 40 }}>
                <p className="gv-pf-step">Step {shownStep} of {total}</p>
                <h2 className="gv-fd-pop-title" style={{ paddingRight: 0 }}>{title}</h2>
              </div>
              {readOnly && <p className="gv-fd-note">{READ_ONLY_LINE}</p>}
              {body}
              {askSwitch && method && (
                <div className="gv-fd-warn" role="alertdialog" aria-label="Switch how people pay">
                  <p style={{ margin: '0 0 12px' }}>Switch to {METHOD_NAME[method]}? Payers will see the new way to pay straight away</p>
                  <div className="flex items-center gap-3 flex-wrap">
                    <button type="button" className="gv-st-btn gv-st-forest" disabled={busy} onClick={() => { void continueSetup(); }} autoFocus>
                      {busy ? 'Switching' : 'Switch'}
                    </button>
                    <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => setAskSwitch(false)}>Go back</button>
                  </div>
                </div>
              )}
              {askLater && step === 4 && (
                <div className="gv-fd-warn" role="alertdialog" aria-label="Set up payments later">
                  <p style={{ margin: '0 0 12px' }}>Set up payments later? Nobody can pay until you choose how people pay you. What you added is kept for when you come back</p>
                  <div className="flex items-center gap-3 flex-wrap">
                    <button type="button" className="gv-st-btn gv-st-forest" disabled={busy} onClick={() => { void later(); }} autoFocus>
                      {busy ? 'Saving' : 'Set up later'}
                    </button>
                    <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => setAskLater(false)}>Go back</button>
                  </div>
                </div>
              )}
              {err && <p className="gv-st-err" role="alert">{err}</p>}
              <div className="gv-fd-footbar">
                {showBack && (
                  <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => { setAskSwitch(false); setErr(''); setStep(backFrom(step)); }}>
                    <ArrowLeft size={16} strokeWidth={2.4} aria-hidden /> Back
                  </button>
                )}
                {primary && !askSwitch && !(askLater && step === 4) && (
                  <button type="button" className="gv-st-btn gv-st-forest" disabled={readOnly || busy || primary.disabled} onClick={primary.onClick}>
                    {busy ? 'Saving' : primary.label}
                  </button>
                )}
                {skip && <button type="button" className="gv-st-link" onClick={skip}>Skip for now</button>}
                {step === 5 && method === 'qr' && !readOnly && !busy && qrFile && qrPath && (
                  <button type="button" className="gv-st-link" onClick={() => { setQrFile(null); setQrPreview(null); }}>
                    <X size={13} strokeWidth={2.4} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden /> Keep the old image
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </Shell>
    </>
  );
}

// ── The success screen's bits ──────────────────────────────────────────────

/** Twelve flecks of gold and forest, spread round the check. */
const BURST = Array.from({ length: 12 }, (_, i) => ({ a: i * 30, c: i % 2 ? '#EED98A' : '#2A5A3C' }));

function SummaryRow({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="gv-pf-sum-row">
      <span className="gv-pf-sum-icon" aria-hidden>{icon}</span>
      <b>{title}</b>
    </div>
  );
}

/** How people pay, in the Payment method card's words. */
function summaryMethod(s: FinancialsDashboard['settings']): string {
  if (s.platform_collects || s.payment_method === 'stripe') return 'Card payments (Stripe)';
  if (s.payment_method === 'manual') return paymentMethodWords(s).fact;
  return 'Not set up yet';
}

function summaryFee(s: FinancialsDashboard['settings']): string {
  const f = s.registration_fee;
  if (!f || !f.active) return 'No registration fee';
  // applies_to is 'per_delegation' / 'per_delegate' on the row ('delegation' / 'delegate' in older reads).
  const perDelegate = !!f.applies_to && /delegate$/.test(f.applies_to);
  return `${cents(f.amount_cents, f.currency)} registration fee ${perDelegate ? 'per delegate' : 'per delegation'}`;
}

// ── How Payments Work (prompt 132; shared with the "How it works" pop-up, prompt 136) ──

/** The step's two cards and the line under them. The Stripe card only where
 *  Stripe works for the bank country (`cardOk`, isStripeCountrySupported). */
export function HowPaymentsWork({ cardOk }: { cardOk: boolean }) {
  return (
    <div>
      <style>{HOW_CSS}</style>
      <div className="gv-pf-how">
        {cardOk && (
          <section className="gv-pf-how-card" aria-labelledby="gv-pf-how-card">
            <div className="gv-pf-how-head">
              <span className="gv-pf-icon" aria-hidden><CreditCard size={22} strokeWidth={2.2} /></span>
              <h3 id="gv-pf-how-card" className="gv-pf-title">Card payments with Stripe</h3>
            </div>
            <p className="gv-pf-how-p">Participants pay by card on Gavelling. The money goes to your own Stripe account and from there to your bank.</p>
            <p className="gv-pf-how-p">Everything updates by itself: the invoice is marked paid, the participant gets a receipt and Financials shows the payment. Nothing to check.</p>
            <p className="gv-pf-how-p">
              Stripe takes about 2.9% + 30¢ per card payment (it depends on your country). Gavelling takes nothing.{' '}
              <a href="https://stripe.com/pricing" target="_blank" rel="noopener noreferrer" className="gv-st-link">See Stripe&apos;s pricing</a>
            </p>
          </section>
        )}
        <section className="gv-pf-how-card" aria-labelledby="gv-pf-how-proof">
          <div className="gv-pf-how-head">
            <span className="gv-pf-icon" aria-hidden><ImageUp size={22} strokeWidth={2.2} /></span>
            <h3 id="gv-pf-how-proof" className="gv-pf-title">Payment links, bank transfers and in person</h3>
          </div>
          <p className="gv-pf-how-p">Participants pay you directly, then upload proof of their payment on Gavelling (a receipt or a screenshot). You never need to collect screenshots yourself.</p>
          <p className="gv-pf-how-p">Each proof appears in Things to Do in Financials. Check it, then accept it and the invoice is marked paid, or reject it with a note so they can send a new one.</p>
          <p className="gv-pf-how-p">For in-person payments the proof is optional. You still confirm each payment in Things to Do.</p>
        </section>
      </div>
      <p className="gv-fd-note" style={{ marginTop: 14 }}>You can change how people pay at any time in Settings, Payments</p>
    </div>
  );
}

const HOW_CSS = `
.gv-pf-icon{width:48px;height:48px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;background:rgba(238,217,138,0.45);color:#1B3828}
.gv-pf-title{margin:0;font-size:18px;font-weight:800;letter-spacing:-0.01em}
.gv-pf-how{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
@media (min-width:720px){.gv-pf-how{grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}}
.gv-pf-how-card{display:flex;flex-direction:column;gap:10px;padding:18px 18px 20px;border-radius:18px;background:#FFFFFF;color:#1C1410;box-shadow:0 1px 0 rgba(27,56,40,0.08),0 14px 30px -26px rgba(27,56,40,0.5),inset 0 0 0 1.5px rgba(27,56,40,0.1);min-width:0}
.gv-pf-how-head{display:flex;align-items:center;gap:12px}
.gv-pf-how-head .gv-pf-title{font-size:17px}
.gv-pf-how-p{margin:0;font-size:14px;line-height:1.55;color:#5A5046;overflow-wrap:anywhere}
`;
