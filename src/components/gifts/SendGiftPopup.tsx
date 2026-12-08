'use client';

// ── Send a Gift (prompt 14) ──────────────────────────────────────────────────
//
// One pop-up, opened from anywhere through openGiftPopup() (src/lib/giftVouchers.ts)
// and rendered by <GiftHost />. Three steps replace each other in the right
// column (what, who and when, check and pay) with a Back button; the left column
// is the live voucher. Nothing opens on top of it: the card form replaces the
// step's content. Prices come from the credit price table and unlimitedPricing(),
// never typed. A card gift still waiting for payment when the pop-up closes is
// dropped with cancel_unpaid_gift.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Minus, Plus, X } from 'lucide-react';
import { useModalEscape } from '@/components/ModalOverlay';
import { useScrollLock } from '@/hooks/useScrollLock';
import { useCredits, refreshCreditsEverywhere } from '@/hooks/useCredits';
import { useCreditPriceTable, priceCentsFor, formatUsd, CREDITS_MAX_QTY } from '@/lib/creditPricing';
import { unlimitedPricing } from '@/lib/payments';
import { EMBEDDED_CHECKOUT_AVAILABLE } from '@/lib/purchaseCheckout';
import { StripeEmbeddedForm } from '@/components/purchase/StripeEmbedded';
import { DatePicker } from '@/components/DatePicker';
import { notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import {
  GIFT_RETURN_DAYS, VOUCHER_PRESETS, cancelUnpaidGift, closeGiftPopup, findGiftRecipient, giftLabel,
  isHexColor, sendGift, startGiftCheckout, useGiftTheme,
  type GiftKind, type GiftPopupRequest, type GiftRecipientMatch,
} from '@/lib/giftVouchers';
import GiftVoucher from './GiftVoucher';
import { GIFT_BUTTON_CSS, GIFT_FONT, GIFT_THEMES } from './giftKit';

const CREDIT_STEPS = [1, 5, 10, 15, 20, 25, 50, 100];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 08:00 on that day in this browser's time zone. */
function sendAtIso(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 8, 0, 0).toISOString();
}

function longDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1099px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

const CSS = `
.gv-gift-back{position:fixed;inset:0;z-index:9085;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,8,6,0.55);font-family:${GIFT_FONT};animation:gvGiftFade 200ms ease-out}
@keyframes gvGiftFade{from{opacity:0}to{opacity:1}}
@media (max-width:759px){.gv-gift-back{padding:8px}.gv-gift-panel{max-height:calc(100dvh - 16px);overflow:auto}}
.gv-gift-panel{position:relative;width:100%;max-width:1000px;max-height:calc(100dvh - 48px);overflow:hidden;border-radius:20px;background:var(--g-card);color:var(--g-text);border:1px solid var(--g-border);
  box-shadow:0 30px 60px -20px rgba(10,8,6,0.55);display:grid;grid-template-columns:1fr;overscroll-behavior:contain}
.gv-gift-panel:focus{outline:none}
@media (min-width:760px){.gv-gift-panel{grid-template-columns:minmax(0,0.9fr) minmax(0,1fr);height:min(calc(100dvh - 48px),560px)}}
@media (min-width:1100px){.gv-gift-panel{grid-template-columns:480px 1fr}}
.gv-gift-left{background:var(--g-left);padding:28px 16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;text-align:center}
@media (min-width:560px){.gv-gift-left{padding:28px 24px}}
@media (min-width:760px){.gv-gift-left{padding:32px 24px;border-radius:20px 0 0 20px}}
.gv-gift-left h3{margin:0;font-size:22px;font-weight:800;line-height:1.2}
.gv-gift-left p{margin:0;font-size:15px;line-height:1.5;color:var(--g-soft);max-width:var(--gv-vw,420px)}
.gv-gift-right{padding:22px 24px 26px;display:flex;flex-direction:column;gap:20px;min-width:0;min-height:0}
.gv-gift-scroll{overflow-y:auto}
.gv-gift-kinds{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.gv-gift-kind{min-height:120px;flex-direction:column;align-items:flex-start;justify-content:flex-end;gap:6px}
.gv-gift-kind b{font-size:20px;font-weight:800}
@media (min-width:760px){.gv-gift-right{padding:26px 32px 28px}}
.gv-gift-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-6px -10px -8px 0}
.gv-gift-steplabel{font-size:13px;font-weight:700;color:var(--g-soft);letter-spacing:0.02em}
.gv-gift-title{margin:0;font-size:34px;font-weight:900;line-height:1.1;letter-spacing:-0.02em}
.gv-gift-title:focus{outline:none}
.gv-gift-label{display:block;font-size:15px;font-weight:700;margin:0 0 8px}
.gv-gift-hint{font-size:14px;color:var(--g-soft);line-height:1.45;margin:0}
.gv-gift-field{width:100%;min-height:48px;padding:10px 14px;border-radius:10px;border:1.5px solid var(--g-border);background:var(--g-field);color:var(--g-text);font-family:${GIFT_FONT};font-size:16px;line-height:1.4}
.gv-gift-field::placeholder{color:var(--g-soft);opacity:0.75}
.gv-gift-field:focus{outline:none;border-color:var(--g-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--g-accent) 25%,transparent)}
textarea.gv-gift-field{resize:vertical;min-height:96px}
.gv-gift-seg{display:inline-flex;padding:4px;border-radius:12px;border:1.5px solid var(--g-border);background:var(--g-field);gap:4px}
.gv-gift-seg button{min-height:42px;padding:0 20px;border-radius:9px;border:none;cursor:pointer;background:transparent;color:var(--g-text);font-family:${GIFT_FONT};font-size:15px;font-weight:700;transition:background-color 150ms ease-out,color 150ms ease-out}
.gv-gift-seg button[aria-checked="true"]{background:var(--g-accent);color:var(--g-card)}
.gv-gift-seg button:focus{outline:none}
.gv-gift-seg button:focus-visible{outline:2px solid var(--g-accent);outline-offset:2px}
.gv-gift-step{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:10px;border:1.5px solid var(--g-border);background:var(--g-field);color:var(--g-text);cursor:pointer;transition:transform 150ms ease-out}
.gv-gift-step:active:not(:disabled){transform:scale(0.96)}
.gv-gift-step:disabled{opacity:0.4;cursor:not-allowed}
.gv-gift-step:focus{outline:none}
.gv-gift-step:focus-visible{outline:2px solid var(--g-accent);outline-offset:2px}
.gv-gift-choice{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;min-height:56px;padding:12px 16px;border-radius:12px;border:1.5px solid var(--g-border);background:var(--g-field);color:var(--g-text);cursor:pointer;text-align:left;font-family:${GIFT_FONT};font-size:16px;transition:border-color 150ms ease-out}
.gv-gift-choice[aria-checked="true"]{border-color:var(--g-accent);box-shadow:0 0 0 1px var(--g-accent)}
.gv-gift-choice:disabled{opacity:0.5;cursor:not-allowed}
.gv-gift-choice:focus{outline:none}
.gv-gift-choice:focus-visible{outline:2px solid var(--g-accent);outline-offset:2px}
.gv-gift-choice b{font-weight:700}
.gv-gift-choice span{color:var(--g-soft);font-size:14px}
.gv-gift-sw{position:relative;width:44px;height:44px;border-radius:9999px;border:1.5px solid rgba(28,20,16,0.18);cursor:pointer;padding:0;transition:transform 150ms ease-out}
.gv-gift-sw:active{transform:scale(0.95)}
.gv-gift-sw[aria-checked="true"]{box-shadow:0 0 0 3px var(--g-card),0 0 0 5px var(--g-accent)}
.gv-gift-sw:focus{outline:none}
.gv-gift-sw:focus-visible{outline:2px solid var(--g-accent);outline-offset:6px}
.gv-gift-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.gv-gift-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.gv-gift-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:auto;padding-top:4px}
.gv-gift-match{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:8px 12px;border-radius:10px;border:none;background:transparent;color:var(--g-text);cursor:pointer;text-align:left;font-family:${GIFT_FONT};font-size:16px}
.gv-gift-match:hover{background:var(--g-btn2-hover)}
.gv-gift-match:focus{outline:none}
.gv-gift-match:focus-visible{outline:2px solid var(--g-accent);outline-offset:-2px}
.gv-gift-avatar{width:36px;height:36px;border-radius:9999px;object-fit:cover;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;background:var(--g-chip);border:1px solid var(--g-border);font-weight:800;font-size:15px}
.gv-gift-chip{display:inline-flex;align-items:center;gap:10px;padding:6px 6px 6px 8px;border-radius:9999px;background:var(--g-chip);border:1.5px solid var(--g-border);max-width:100%}
.gv-gift-chip span{font-weight:700;overflow-wrap:anywhere}
.gv-gift-sum{display:grid;grid-template-columns:auto 1fr;gap:10px 18px;margin:0;font-size:16px}
.gv-gift-sum dt{color:var(--g-soft)}
.gv-gift-sum dd{margin:0;font-weight:700;overflow-wrap:anywhere}
.gv-gift-err{margin:0;font-size:15px;font-weight:600;color:var(--g-text);padding:10px 14px;border-radius:10px;border:1.5px solid var(--g-accent)}
.gv-gift-stripe{border-radius:12px;overflow:hidden;background:#FFFFFF}
`;

type Step = 1 | 2 | 3 | 4 | 5 | 'card';
type Who = { kind: 'user'; id: string; name: string; avatar_url: string | null } | null;

export default function SendGiftPopup({ request }: { request: GiftPopupRequest }) {
  const theme = useGiftTheme();
  const narrow = useNarrow();
  const draft = !!request.draftGiftId;
  const { table } = useCreditPriceTable();
  const { balance } = useCredits();
  const prices = unlimitedPricing(null);

  // A draft, or a request that already names the gift (Gift a credit, Gift n credits), opens on Make It Yours.
  const [step, setStep] = useState<Step>(draft || (request.kind && request.amount) ? 3 : 1);
  const [kind, setKind] = useState<GiftKind>(request.kind ?? (draft ? 'unlimited_days' : 'credits'));
  const [credits, setCredits] = useState<number>(request.kind !== 'unlimited_days' && request.amount ? request.amount : 10);
  const [creditsText, setCreditsText] = useState<string>(String(request.kind !== 'unlimited_days' && request.amount ? request.amount : 10));
  const [days, setDays] = useState<30 | 365>(request.kind === 'unlimited_days' && request.amount === 30 ? 30 : 365);
  const [colorPicked, setColorPicked] = useState<string | null>(null);
  const [custom, setCustom] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const [who, setWho] = useState<Who>(request.recipient
    ? { kind: 'user', id: request.recipient.id, name: request.recipient.name, avatar_url: request.recipient.avatar_url ?? null }
    : null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<GiftRecipientMatch[]>([]);
  const [searchedFor, setSearchedFor] = useState('');
  const [when, setWhen] = useState<'now' | 'day'>('now');
  const [day, setDay] = useState('');

  const [payPick, setPayPick] = useState<'balance' | 'card' | null>(null);
  const [shortNote, setShortNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const pendingGift = useRef<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  // The draft's amount is fixed; otherwise what the switch says.
  const amount = draft ? (request.amount ?? 365) : kind === 'credits' ? credits : days;
  const color = colorPicked ?? (theme === 'christmas' ? '#C21E2C' : '#1B3828');
  const priceCents = kind === 'credits'
    ? (table ? priceCentsFor(credits, table) : null)
    : Math.round((days === 30 ? prices.monthly : prices.yearly) * 100);
  const canBalance = kind === 'credits' && balance !== null && balance >= amount;
  const pay: 'balance' | 'card' = draft ? 'balance' : kind !== 'credits' ? 'card' : (payPick === 'balance' && canBalance) || (payPick === null && canBalance) ? 'balance' : 'card';

  const emailTyped = !who && EMAIL_RE.test(query.trim()) ? query.trim() : null;
  const recipientLabel = who ? who.name : emailTyped ?? '';

  // ── Closing: a card gift still waiting for payment is dropped. ──
  const dropPending = useCallback(() => {
    const id = pendingGift.current;
    pendingGift.current = null;
    if (id) void cancelUnpaidGift(id).catch(() => { /* it lapses on its own */ });
  }, []);
  const close = useCallback(() => { dropPending(); closeGiftPopup(); }, [dropPending]);
  useModalEscape(close, true);
  useScrollLock(true);
  useEffect(() => {
    const t = setTimeout(() => panelRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);
  // A new step puts focus on its title, so a screen reader hears where it is.
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    titleRef.current?.focus();
  }, [step]);

  // ── Who: search from 3 characters, 300 ms after typing stops. ──
  useEffect(() => {
    const q = query.trim();
    if (who || q.length < 3) return undefined;
    let off = false;
    const t = setTimeout(() => {
      void findGiftRecipient(q).then(
        (rows) => { if (!off) { setMatches(rows); setSearchedFor(q); } },
        () => { if (!off) { setMatches([]); setSearchedFor(q); } },
      );
    }, 300);
    return () => { off = true; clearTimeout(t); };
  }, [query, who]);
  const shownMatches = !who && query.trim().length >= 3 && searchedFor === query.trim() ? matches : [];
  const noAccount = !!emailTyped && searchedFor === emailTyped && matches.length === 0;

  const minDay = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return isoDay(d); }, []);
  const maxDay = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 365); return isoDay(d); }, []);

  const creditsValid = Number.isInteger(credits) && credits >= 1 && credits <= CREDITS_MAX_QTY;
  const step1Ok = (draft || kind !== 'credits' || creditsValid) && isHexColor(color);
  const step2Ok = (!!who || !!emailTyped) && (when === 'now' || !!sendAtIso(day));

  const setCreditsTo = (n: number) => { setCredits(n); setCreditsText(String(n)); };
  const lower = [...CREDIT_STEPS].reverse().find((n) => n < credits);
  const higher = CREDIT_STEPS.find((n) => n > credits);

  // ── Sending ──
  const succeeded = useCallback((scheduled: boolean) => {
    pendingGift.current = null;
    notifyOk(scheduled ? `Gift scheduled for ${longDay(day)}` : `Gift sent to ${who ? firstName(who.name) : emailTyped ?? ''}`);
    refreshCreditsEverywhere();
    closeGiftPopup();
  }, [day, who, emailTyped]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setShortNote(false);
    try {
      const res = await sendGift({
        kind: draft ? (request.kind ?? 'unlimited_days') : kind,
        amount,
        title,
        message,
        color,
        recipientUser: who?.id ?? null,
        recipientEmail: who ? null : emailTyped,
        recipientName: who?.name ?? null,
        pay,
        sendAt: when === 'day' ? sendAtIso(day) : null,
        giftId: request.draftGiftId ?? null,
      });
      if (!res.ok) {
        setPayPick('card');
        setShortNote(true);
        return;
      }
      if (res.status !== 'awaiting_payment') { succeeded(res.status === 'scheduled'); return; }
      pendingGift.current = res.giftId;
      try {
        const co = await startGiftCheckout(res.giftId, EMBEDDED_CHECKOUT_AVAILABLE);
        if (co.kind === 'hosted') { pendingGift.current = null; window.location.assign(co.url); return; }
        setClientSecret(co.clientSecret);
        setStep('card');
      } catch (e) {
        dropPending();
        setError(friendlyError(e, 'Could not start the payment. Please try again.'));
      }
    } catch (e) {
      setError(friendlyError(e, 'Your gift could not be sent. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };

  const backFromCard = () => { dropPending(); setClientSecret(null); setStep(5); };

  if (typeof document === 'undefined') return null;
  // Five steps (prompt 19); a draft skips the first two and counts three.
  const rawStep = step === 'card' ? 5 : step;
  const stepNo = draft ? rawStep - 2 : rawStep;
  const stepTotal = draft ? 3 : 5;
  const vars = GIFT_THEMES[theme] as React.CSSProperties;

  return createPortal(
    <div className="gv-gift-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <style>{CSS + GIFT_BUTTON_CSS}</style>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Send a gift" tabIndex={-1} className="gv-gift-panel" style={vars} data-gift-popup>
        <section className="gv-gift-left" aria-label="What they will receive">
          <h3>What They Will Receive</h3>
          <GiftVoucher
            kind={draft ? (request.kind ?? 'unlimited_days') : kind}
            amount={amount}
            color={color}
            title={title || null}
            message={message || null}
            sender={null}
            size={narrow ? 'sm' : 'lg'}
            notchBg="var(--g-left)"
          />
          <p style={{ ['--gv-vw' as string]: narrow ? '300px' : '420px' } as React.CSSProperties}>
            They get it as a pop-up the next time they open Gavelling, and by email. They flip it to see the code, then add it to their account or keep it for later. Only they can open it.
          </p>
        </section>

        <section className={`gv-gift-right${step === 'card' ? ' gv-gift-scroll' : ''}`}>
          <div className="gv-gift-top">
            <span className="gv-gift-steplabel">Step {stepNo} of {stepTotal}</span>
            <button type="button" className="gv-gift-x" aria-label="Close" onClick={close}><X size={20} strokeWidth={1.8} /></button>
          </div>

          {step === 1 && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">Send a Gift</h2>
              <div role="radiogroup" aria-label="What to give" className="gv-gift-kinds">
                <button type="button" role="radio" aria-checked={kind === 'credits'} className="gv-gift-choice gv-gift-kind" onClick={() => setKind('credits')}>
                  <b>Credits</b><span>1 credit, 1 application</span>
                </button>
                <button type="button" role="radio" aria-checked={kind === 'unlimited_days'} className="gv-gift-choice gv-gift-kind" onClick={() => setKind('unlimited_days')}>
                  <b>Unlimited</b><span>Every application and guide</span>
                </button>
              </div>
              <div className="gv-gift-foot" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="gv-gift-btn" onClick={() => setStep(2)}>Next</button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">How Much?</h2>
                  {kind === 'credits' ? (
                    <div>
                      <label className="gv-gift-label" htmlFor="gv-gift-qty">How many credits</label>
                      <div className="gv-gift-row">
                        <button type="button" className="gv-gift-step" aria-label="Fewer credits" disabled={lower === undefined} onClick={() => lower !== undefined && setCreditsTo(lower)}>
                          <Minus size={18} strokeWidth={1.8} />
                        </button>
                        <input
                          id="gv-gift-qty"
                          className="gv-gift-field"
                          inputMode="numeric"
                          value={creditsText}
                          aria-describedby="gv-gift-qty-hint"
                          style={{ width: 96, textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                          onChange={(e) => {
                            const t = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                            setCreditsText(t);
                            const n = Number(t);
                            if (t && n >= 1 && n <= CREDITS_MAX_QTY) setCredits(n);
                          }}
                          onBlur={() => {
                            const n = Math.min(CREDITS_MAX_QTY, Math.max(1, Number(creditsText) || 1));
                            setCreditsTo(n);
                          }}
                        />
                        <button type="button" className="gv-gift-step" aria-label="More credits" disabled={higher === undefined} onClick={() => higher !== undefined && setCreditsTo(higher)}>
                          <Plus size={18} strokeWidth={1.8} />
                        </button>
                        <span style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums', marginLeft: 6 }} aria-live="polite">
                          {priceCents !== null ? formatUsd(priceCents) : ''}
                        </span>
                      </div>
                      <p id="gv-gift-qty-hint" className="gv-gift-hint" style={{ marginTop: 6 }}>Any amount from 1 to {CREDITS_MAX_QTY}</p>
                    </div>
                  ) : (
                    <div role="radiogroup" aria-label="How long" style={{ display: 'grid', gap: 10 }}>
                      <button type="button" role="radio" aria-checked={days === 30} className="gv-gift-choice" onClick={() => setDays(30)}>
                        <b>A month</b><span>{formatUsd(Math.round(prices.monthly * 100))}</span>
                      </button>
                      <button type="button" role="radio" aria-checked={days === 365} className="gv-gift-choice" onClick={() => setDays(365)}>
                        <b>A year</b><span>{formatUsd(Math.round(prices.yearly * 100))}</span>
                      </button>
                    </div>
                  )}
              <div className="gv-gift-foot">
                <button type="button" className="gv-gift-btn2" onClick={() => setStep(1)}><ArrowLeft size={18} strokeWidth={1.8} />Back</button>
                <button type="button" className="gv-gift-btn" disabled={kind === 'credits' && !creditsValid} onClick={() => setStep(3)}>Next</button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">Make It Yours</h2>
              {draft && (
                <p className="gv-gift-hint" style={{ fontSize: 16 }}>
                  {request.kind === 'credits'
                    ? `Your ${amount} ${amount === 1 ? 'credit' : 'credits'} to give. It is free to send.`
                    : request.kind === 'unlimited_days'
                      ? amount === 365 ? 'Your year of Unlimited to give. It is free to send.'
                        : amount === 30 ? 'Your month of Unlimited to give. It is free to send.'
                          : `Your ${amount} days of Unlimited to give. It is free to send.`
                      : 'Your year of Unlimited to give. It is free to send.'}
                </p>
              )}
              <div>
                <span className="gv-gift-label" id="gv-gift-colour">Voucher colour</span>
                <div role="radiogroup" aria-labelledby="gv-gift-colour" className="gv-gift-row">
                  {VOUCHER_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      role="radio"
                      aria-checked={color.toUpperCase() === p.hex && custom === null}
                      aria-label={p.name}
                      className="gv-gift-sw"
                      style={{ background: p.hex }}
                      onClick={() => { setColorPicked(p.hex); setCustom(null); }}
                    />
                  ))}
                  <label
                    className="gv-gift-sw"
                    role="radio"
                    aria-checked={custom !== null}
                    aria-label="Custom colour"
                    style={{ background: 'conic-gradient(#C21E2C, #E2B84E, #1E5A3A, #2A6BB8, #6B3FA0, #C21E2C)', display: 'inline-block' }}
                  >
                    <input
                      type="color"
                      className="gv-gift-sr"
                      value={custom ?? color}
                      onChange={(e) => { const v = e.target.value.toUpperCase(); setCustom(v); setColorPicked(v); }}
                    />
                  </label>
                  {custom ? <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{custom}</span> : null}
                </div>
              </div>

              <div>
                <label className="gv-gift-label" htmlFor="gv-gift-title">Title on the voucher</label>
                <input id="gv-gift-title" className="gv-gift-field" maxLength={60} placeholder="A gift for Sofia" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <label className="gv-gift-label" htmlFor="gv-gift-msg">Your message</label>
                  <span className="gv-gift-hint" style={{ fontVariantNumeric: 'tabular-nums' }}>{message.length}/280</span>
                </div>
                <textarea id="gv-gift-msg" className="gv-gift-field" maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>

              <div className="gv-gift-foot" style={draft ? { justifyContent: 'flex-end' } : undefined}>
                {!draft && <button type="button" className="gv-gift-btn2" onClick={() => setStep(2)}><ArrowLeft size={18} strokeWidth={1.8} />Back</button>}
                <button type="button" className="gv-gift-btn" disabled={!step1Ok} onClick={() => setStep(4)}>Next</button>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">Who Is It For?</h2>
              <div>
                <label className="gv-gift-label" htmlFor="gv-gift-who">Their email, or their name on Gavelling</label>
                {who ? (
                  <span className="gv-gift-chip">
                    <Avatar name={who.name} url={who.avatar_url} />
                    <span>{who.name}</span>
                    <button type="button" className="gv-gift-x" aria-label={`Remove ${who.name}`} onClick={() => { setWho(null); setQuery(''); }} style={{ width: 36, height: 36 }}>
                      <X size={16} strokeWidth={1.8} />
                    </button>
                  </span>
                ) : (
                  <input
                    id="gv-gift-who"
                    className="gv-gift-field"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                )}
                {shownMatches.length > 0 && (
                  <div role="listbox" aria-label="People on Gavelling" style={{ marginTop: 8, display: 'grid', gap: 2, maxHeight: 168, overflowY: 'auto' }}>
                    {shownMatches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="gv-gift-match"
                        onClick={() => { setWho({ kind: 'user', id: m.id, name: m.name, avatar_url: m.avatar_url }); setQuery(''); }}
                      >
                        <Avatar name={m.name} url={m.avatar_url} />
                        <span style={{ overflowWrap: 'anywhere' }}>{m.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {noAccount && (
                  <p className="gv-gift-hint" style={{ marginTop: 8 }}>
                    No Gavelling account with this email yet. We email the gift and it waits for them for {GIFT_RETURN_DAYS} days.
                  </p>
                )}
              </div>

              <div>
                <span className="gv-gift-label" id="gv-gift-when">When</span>
                <div role="radiogroup" aria-labelledby="gv-gift-when" className="gv-gift-seg">
                  <button type="button" role="radio" aria-checked={when === 'now'} onClick={() => setWhen('now')}>Send now</button>
                  <button type="button" role="radio" aria-checked={when === 'day'} onClick={() => setWhen('day')}>Pick a day</button>
                </div>
                {when === 'day' && (
                  <div style={{ marginTop: 12 }}>
                    <DatePicker value={day} onChange={setDay} min={minDay} max={maxDay} placeholder="Pick a day" />
                    <p className="gv-gift-hint" style={{ marginTop: 6 }}>It arrives at 08:00 your time on that day.</p>
                  </div>
                )}
              </div>

              <div className="gv-gift-foot">
                <button type="button" className="gv-gift-btn2" onClick={() => setStep(3)}><ArrowLeft size={18} strokeWidth={1.8} />Back</button>
                <button type="button" className="gv-gift-btn" disabled={!step2Ok} onClick={() => { setError(null); setShortNote(false); setStep(5); }}>Next</button>
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">{draft ? 'Check and Send' : 'Check and Pay'}</h2>
              <dl className="gv-gift-sum">
                <dt>The gift</dt><dd>{giftLabel(draft ? (request.kind ?? 'unlimited_days') : kind, amount)}</dd>
                <dt>For</dt><dd>{recipientLabel}</dd>
                <dt>Sent</dt><dd>{when === 'day' ? `${longDay(day)}, 08:00` : 'Now'}</dd>
              </dl>

              {!draft && kind === 'credits' && (
                <div role="radiogroup" aria-label="How to pay" style={{ display: 'grid', gap: 10 }}>
                  <button
                    type="button" role="radio" aria-checked={pay === 'balance'} disabled={!canBalance} className="gv-gift-choice"
                    onClick={() => { setPayPick('balance'); setShortNote(false); }}
                  >
                    <b>Pay with my credits</b><span>You have {balance ?? 0}</span>
                  </button>
                  <button type="button" role="radio" aria-checked={pay === 'card'} className="gv-gift-choice" onClick={() => setPayPick('card')}>
                    <b>Pay by card</b><span>{priceCents !== null ? formatUsd(priceCents) : ''}</span>
                  </button>
                </div>
              )}
              {!draft && kind !== 'credits' && (
                <div className="gv-gift-choice" role="note" style={{ cursor: 'default' }}>
                  <b>Pay by card</b><span>{priceCents !== null ? formatUsd(priceCents) : ''}</span>
                </div>
              )}
              {shortNote && <p className="gv-gift-err" role="alert">You do not have enough credits for this gift</p>}
              {error && <p className="gv-gift-err" role="alert">{error}</p>}

              <p className="gv-gift-hint">Not opened in {GIFT_RETURN_DAYS} days? It comes back to you.</p>

              <div className="gv-gift-foot">
                <button type="button" className="gv-gift-btn2" onClick={() => setStep(4)} disabled={busy}><ArrowLeft size={18} strokeWidth={1.8} />Back</button>
                <button
                  type="button"
                  className="gv-gift-btn"
                  disabled={busy || (pay === 'card' && priceCents === null)}
                  aria-busy={busy}
                  onClick={() => void submit()}
                >
                  {pay === 'card' && !draft ? `Pay ${priceCents !== null ? formatUsd(priceCents) : ''}`.trim() : 'Send gift'}
                </button>
              </div>
            </>
          )}

          {step === 'card' && clientSecret && (
            <>
              <h2 ref={titleRef} tabIndex={-1} className="gv-gift-title">Pay for Your Gift</h2>
              <div className="gv-gift-stripe">
                <StripeEmbeddedForm clientSecret={clientSecret} onComplete={() => succeeded(when === 'day')} />
              </div>
              <div className="gv-gift-foot">
                <button type="button" className="gv-gift-btn2" onClick={backFromCard}><ArrowLeft size={18} strokeWidth={1.8} />Back</button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>,
    document.body,
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="gv-gift-avatar" />;
  }
  return <span className="gv-gift-avatar" aria-hidden>{(name.trim()[0] ?? '?').toUpperCase()}</span>;
}
