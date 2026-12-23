'use client';

// Use a prize voucher (Christian, 5 Dec 2026), opened by "Use it" on Your Vouchers. The SendGiftPopup shell
// pattern: a portal, role dialog, Escape and the backdrop close, the round close button. No pop-up opens over
// it: each step replaces the content, with a back arrow. 1 Pick the conference (prize_voucher_conferences,
// read once when it opens), 2 Write to Us (an email-shaped form; request_prize_voucher marks the voucher
// requested and emails the team, the client sends nothing), 3 Request Sent: the REQUESTED stamp drops onto
// the voucher, it shakes once and its sparkles burst. The pop-up never scrolls as a whole; only the
// conference list scrolls inside itself.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { ArrowLeft, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { LogoDisc } from '@/components/LogoDisc';
import { useModalEscape } from '@/components/ModalOverlay';
import { useScrollLock } from '@/hooks/useScrollLock';
import { notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { fetchVoucherConferences, requestPrizeVoucher, type PrizeVoucher, type VoucherConference } from '@/lib/prizeVouchers';
import { OUTFIT, T } from '../../accountUi';
import { FOREST, INK, INK_SOFT, RULE } from '../../accountShell';
import { PrizeVoucherTicket, SPARK_PATH, confShort, shortDate } from './PrizeVouchers';

const MAX_MESSAGE = 1000;

const CSS = `
.gv-pvp-back{position:fixed;inset:0;z-index:9085;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,8,6,0.55);font-family:${OUTFIT}}
.gv-pvp-panel{position:relative;width:100%;max-width:560px;max-height:calc(100dvh - 32px);overflow:hidden;display:flex;flex-direction:column;gap:14px;border-radius:28px;background:#FFFFFF;color:${INK};padding:22px 24px 22px;box-shadow:0 30px 70px rgba(0,0,0,0.35)}
.gv-pvp-panel:focus{outline:none}
.gv-pvp-top{display:flex;align-items:center;gap:8px;min-height:44px;padding-right:48px}
.gv-pvp-top h2{margin:0;font-size:22px;font-weight:800;line-height:1.2;color:${INK}}
.gv-pvp-top h2:focus{outline:none}
.gv-pvp-x,.gv-pvp-backbtn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:9999px;border:none;cursor:pointer;background:transparent;color:${INK};flex:none}
.gv-pvp-x{position:absolute;top:14px;right:14px}
.gv-pvp-x:hover,.gv-pvp-backbtn:hover{background:rgba(28,20,16,0.06)}
.gv-pvp-x:focus,.gv-pvp-backbtn:focus{outline:none}
.gv-pvp-x:focus-visible,.gv-pvp-backbtn:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-pvp-voucher{display:flex;justify-content:center;flex:none}
.gv-pvp-label{margin:0;font-size:${T.body}px;font-weight:800;color:${INK}}
.gv-pvp-list{list-style:none;margin:0;padding:2px;display:flex;flex-direction:column;gap:8px;max-height:45vh;overflow-y:auto;overscroll-behavior:contain;min-height:0}
.gv-pvp-row{width:100%;display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;border:1px solid ${RULE};background:#FFFFFF;cursor:pointer;text-align:left;font:inherit;color:inherit;transition:border-color 150ms ease-out,background-color 150ms ease-out}
.gv-pvp-row:hover{border-color:${FOREST};background:rgba(27,56,40,0.04)}
.gv-pvp-row:focus{outline:none}
.gv-pvp-row:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-pvp-skel{height:62px;border-radius:14px;background:rgba(28,20,16,0.07)}
.gv-pvp-fine{margin:0;font-size:${T.caption + 1}px;line-height:1.45;color:${INK_SOFT}}
.gv-pvp-mail{display:flex;flex-direction:column;border:1px solid ${RULE};border-radius:14px;overflow:hidden}
.gv-pvp-mailrow{display:flex;gap:8px;padding:10px 14px;border-bottom:1px solid ${RULE};font-size:${T.body}px;color:${INK}}
.gv-pvp-mailrow b{color:${INK_SOFT};font-weight:700;flex:none}
.gv-pvp-text{width:100%;box-sizing:border-box;border:none;resize:none;padding:12px 14px;font:inherit;font-size:${T.body}px;line-height:1.5;color:${INK};background:#FFFFFF}
.gv-pvp-text:focus{outline:none}
.gv-pvp-mail:focus-within{border-color:${FOREST}}
.gv-pvp-pills{display:flex;gap:8px;flex-wrap:wrap}
.gv-pvp-pill{min-height:40px;padding:0 16px;border-radius:999px;border:1.5px solid ${RULE};background:#FFFFFF;color:${INK};font:inherit;font-size:${T.body}px;font-weight:700;cursor:pointer}
.gv-pvp-pill[aria-pressed="true"]{border-color:${FOREST};background:${FOREST};color:#FFFFFF}
.gv-pvp-pill:focus{outline:none}
.gv-pvp-pill:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-pvp-stage{position:relative;display:flex;justify-content:center;padding:10px 0}
.gv-pvp-shake{animation:gvPvpShake 90ms ease-in-out 630ms 2}
@keyframes gvPvpShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
.gv-pvp-burst{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:5}
.gv-pvp-burst svg{position:absolute;left:0;top:0;opacity:0;transform:translate(-50%,-50%) scale(.4);animation:gvPvpBurst 700ms cubic-bezier(.2,.8,.3,1) 630ms both}
@keyframes gvPvpBurst{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}15%{opacity:1}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(1.1) rotate(90deg)}}
@media (max-width:639px){.gv-pvp-back{align-items:flex-end;padding:0}.gv-pvp-panel{max-width:none;max-height:calc(100dvh - 44px);border-radius:28px 28px 0 0;padding-bottom:max(22px,env(safe-area-inset-bottom))}}
@media (prefers-reduced-motion:reduce){.gv-pvp-shake{animation:none}.gv-pvp-burst{display:none}}
`;

const BURST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 120 + (i % 3) * 28;
  return { dx: Math.round(Math.cos(a) * r), dy: Math.round(Math.sin(a) * r * 0.7), size: 10 + (i % 3) * 4, white: i % 4 === 0 };
});

function roleLabel(role: string): string {
  return /head/i.test(role) ? 'Head delegate' : 'Delegate';
}

function dateRange(c: VoucherConference): string {
  const a = shortDate(c.start_date);
  const b = shortDate(c.end_date);
  return a && b && a !== b ? `${a} to ${b}` : a || b;
}

type Step = 'pick' | 'write' | 'sent';

export default function UsePrizeVoucherPopup({ voucher, onClose }: { voucher: PrizeVoucher; onClose: (sent: boolean) => void }) {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>('pick');
  const [confs, setConfs] = useState<VoucherConference[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [conf, setConf] = useState<VoucherConference | null>(null);
  const [paid, setPaid] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const firstStep = useRef(true);

  const close = useCallback(() => onClose(sent), [onClose, sent]);
  useModalEscape(close, true);
  useScrollLock(true);

  useEffect(() => {
    let cancelled = false;
    fetchVoucherConferences().then(
      (rows) => { if (!cancelled) setConfs(rows); },
      (e) => { if (!cancelled) { setConfs([]); setLoadError(friendlyError(e, 'Could not load your conferences. Try again.')); } },
    );
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => panelRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);
  // A new step puts focus on its title (the write step on the message, with the cursor at the end).
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    if (step === 'write' && textRef.current) {
      const el = textRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      return;
    }
    titleRef.current?.focus();
  }, [step]);

  const amount = `$${voucher.amount_usd}`;
  const pick = (c: VoucherConference) => {
    setConf(c);
    setText(`Hi Gavelling team,\n\nI'd like to use my ${amount} voucher for ${c.name}.\n\n`);
    setStep('write');
  };

  async function send() {
    if (!conf || busy) return;
    setBusy(true);
    try {
      await requestPrizeVoucher(voucher.id, conf.application_id, paid, text.trim());
      setSent(true);
      setStep('sent');
    } catch (e) {
      notifyErr(friendlyError(e, 'Could not send your request. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  if (typeof document === 'undefined') return null;
  const short = confShort(conf);
  const title = step === 'pick' ? `Use Your ${amount} Voucher` : step === 'write' ? 'Write to Us' : 'Request Sent';

  return createPortal(
    <div className="gv-pvp-back" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <style>{CSS}</style>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className="gv-pvp-panel">
        <button type="button" className="gv-pvp-x" aria-label="Close" onClick={close}><X size={20} strokeWidth={1.8} /></button>
        <div className="gv-pvp-top">
          {step === 'write' ? (
            <button type="button" className="gv-pvp-backbtn" aria-label="Back to the conferences" onClick={() => setStep('pick')}>
              <ArrowLeft size={20} strokeWidth={1.8} />
            </button>
          ) : null}
          <h2 ref={titleRef} tabIndex={-1}>{title}</h2>
        </div>

        {step === 'pick' ? (
          <>
            <div className="gv-pvp-voucher"><PrizeVoucherTicket v={voucher} size="sm" notchBg="#FFFFFF" /></div>
            {confs === null ? (
              <>
                <p className="gv-pvp-label">Pick the conference</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-hidden>
                  {[0, 1, 2].map((i) => <div key={i} className="gv-pvp-skel animate-pulse" />)}
                </div>
              </>
            ) : confs.length === 0 ? (
              <>
                <p className="gv-pvp-fine" style={{ fontSize: T.body, color: INK }}>
                  {loadError || 'You need a delegate application to a conference hosted on Gavelling first. Apply, then come back to use your voucher.'}
                </p>
                <Link className="gv-acct-btn" href="/conferences/explore" onClick={close} style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>Explore conferences</Link>
              </>
            ) : (
              <>
                <p className="gv-pvp-label">Pick the conference</p>
                <ul className="gv-pvp-list">
                  {confs.map((c) => {
                    const where = [c.city, c.country].filter(Boolean).join(', ');
                    const when = dateRange(c);
                    return (
                      <li key={c.application_id}>
                        <button type="button" className="gv-pvp-row" onClick={() => pick(c)}>
                          <LogoDisc src={c.logo_url} alt="" size={40} fallbackText={(c.acronym ?? c.name).slice(0, 3)} />
                          <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                            <b style={{ display: 'block', fontSize: T.body, fontWeight: 800, overflowWrap: 'anywhere' }}>{c.name}</b>
                            {c.acronym ? <span style={{ display: 'block', fontSize: T.caption + 1, color: INK_SOFT }}>{c.acronym}</span> : null}
                            {when || where ? (
                              <span style={{ display: 'block', fontSize: T.caption + 1, color: INK_SOFT }}>{[when, where].filter(Boolean).join(' · ')}</span>
                            ) : null}
                          </span>
                          <span style={{ flex: 'none', fontSize: T.caption + 1, fontWeight: 700, color: FOREST }}>{roleLabel(c.role)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="gv-pvp-fine">Only conferences that take payments through Gavelling, where you applied as a delegate or head delegate.</p>
              </>
            )}
          </>
        ) : step === 'write' && conf ? (
          <>
            <div className="gv-pvp-mail">
              <div className="gv-pvp-mailrow"><b>To:</b><span>Gavelling team</span></div>
              <div className="gv-pvp-mailrow"><b>Subject:</b><span style={{ overflowWrap: 'anywhere' }}>Use my {amount} voucher for {short}</span></div>
              <textarea
                ref={textRef}
                className="gv-pvp-text"
                rows={6}
                maxLength={MAX_MESSAGE}
                value={text}
                aria-label="Your message"
                onChange={(e) => setText(e.target.value.slice(0, MAX_MESSAGE))}
              />
              <div style={{ padding: '0 14px 8px', textAlign: 'right', fontSize: T.caption, color: INK_SOFT }}>{text.length} / {MAX_MESSAGE}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p className="gv-pvp-label">Have you paid your fee yet?</p>
              <div className="gv-pvp-pills">
                <button type="button" className="gv-pvp-pill" aria-pressed={!paid} onClick={() => setPaid(false)}>Not yet</button>
                <button type="button" className="gv-pvp-pill" aria-pressed={paid} onClick={() => setPaid(true)}>Yes, I&apos;ve paid</button>
              </div>
            </div>
            <p className="gv-pvp-fine">We&apos;ll reply to you by email. If your fee is less than the voucher, the rest isn&apos;t kept.</p>
            <button type="button" className="gv-acct-btn" onClick={() => void send()} disabled={busy} aria-busy={busy} style={{ alignSelf: 'flex-start' }}>
              {busy ? 'Sending…' : 'Send request'}
            </button>
          </>
        ) : (
          <>
            <div className="gv-pvp-stage">
              <div className="gv-pvp-shake">
                <PrizeVoucherTicket v={voucher} size="sm" notchBg="#FFFFFF" stamp={{ word: 'Requested', sub: short || null }} dropStamp />
              </div>
              <span className="gv-pvp-burst" aria-hidden>
                {BURST.map((b, i) => (
                  <svg key={i} width={b.size} height={b.size} viewBox="0 0 10 10" style={{ ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px` } as React.CSSProperties}>
                    <path d={SPARK_PATH} fill={b.white ? '#FFFFFF' : '#F7DF94'} />
                  </svg>
                ))}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: T.body, lineHeight: 1.45, color: INK_SOFT, textAlign: 'center' }}>
              We&apos;ll email you at <b style={{ color: INK }}>{user?.email ?? 'your account email'}</b> about {short}.
            </p>
            <button type="button" className="gv-acct-btn" onClick={() => onClose(true)} style={{ alignSelf: 'center' }}>Done</button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
