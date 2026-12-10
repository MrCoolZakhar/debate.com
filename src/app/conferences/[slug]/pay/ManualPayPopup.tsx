'use client';

// ManualPayPopup — paying a manual conference (prompt 96). Opened once a
// started payment exists (start_manual_payment); proof is always required to
// finish. What it shows depends on the conference's manual kind:
//   link  the payment page was already opened in a new tab by the Pay click
//         itself (through /pay/go, prompt 101: a tab opened by a timer is
//         blocked); this pop-up says so and offers "Open it again"
//   qr    the QR on the right, large enough to scan, tap to enlarge
//   bank  the bank details on the right, each with a copy button, and the amount
//   phone the number people pay to (payment_phone_for) and the amount, each with a copy button (1 Nov 2026)
// The proof upload sits on the left with the instructions. Finish calls
// attach_proof (or replace_proof in 'replace' mode). X keeps the started
// payment; it is never cancelled by closing.
//
//   in_person (prompt 114)  "How to Pay" on the right: the instructions and the
//         amount large with a copy button; the proof is optional on the left,
//         and "Finish without proof" asks first, in place, in the gold accent
//
// PaymentWayPopup (prompt 101) is the small pop-up a started payment opens for
// a QR ("Payment QR"), bank details ("Bank Details") or in-person
// instructions ("Payment Instructions").
//
// On a phone (pointer: coarse, or narrower than 768px) the QR block also offers
// "Save QR image", a line about scanning from a photo, and "Copy amount": most
// delegates pay from the same phone that shows the code, so they cannot scan it.
// Shown by CSS only (.gv-pm-touch), so nothing differs between server and client.
//
// Prompt 73: ManualPayBody is the content, so PayFlowPopup can show it as its
// last step; there a payment link is opened by an "Open payment page" button in
// the step (goHref, inside that button's own click). The default export is the
// thin pop-up (PurchaseShell + ManualPayBody) that StartedPayments, apply/finish
// and PaymentWayPopup's callers keep using unchanged.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Copy, Download, ExternalLink } from 'lucide-react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { notifyOk } from '@/lib/appNotify';
import { DANGER, DEEP_GOLD, INK_SOFT } from './payKit';
import { money, type PayOverview } from './payApi';
import { attachProof, finishWithoutProof, qrLink, readPaymentPhone, readWayPhone, replaceProof, resubmitProof } from './manualApi';
import ProofDrop from './ProofDrop';

export type ManualMode = 'pay' | 'upload' | 'replace' | 'resubmit';

/** The conference's own colours (prompt 11, 1 Dec 2026). PurchaseShell portals
 *  to document.body, outside the page's theme wrapper (themeCssVars), where
 *  --gv-main is Gavelling forest. A hidden marker left where the pop-up is
 *  mounted reads the page's values, and the pop-up's content carries them. */
const THEME_VARS = [
  '--gv-main', '--gv-main-mid', '--gv-main-dark', '--gv-main-light', '--gv-on-main',
  '--gv-accent', '--gv-accent-light', '--gv-on-accent', '--gv-on-surface', '--gv-surface',
  '--gv-bg', '--gv-on-bg', '--gv-border', '--gv-muted', '--gv-text-dark', '--gv-text-light',
];
export function usePortalTheme(): [(el: HTMLSpanElement | null) => void, React.CSSProperties | undefined] {
  const [vars, setVars] = useState<React.CSSProperties | undefined>(undefined);
  const marker = useCallback((el: HTMLSpanElement | null) => {
    if (!el) return;
    const cs = getComputedStyle(el);
    const out: Record<string, string> = {};
    for (const v of THEME_VARS) {
      const x = cs.getPropertyValue(v).trim();
      if (x) out[v] = x;
    }
    setVars(out as React.CSSProperties);
  }, []);
  return [marker, vars];
}

export const MANUAL_CSS = `
.gv-buy-panel.gv-pay-manual{max-width:920px}
.gv-buy-panel .gv-pay-forest:hover:not(:disabled){background:linear-gradient(90deg,var(--gv-main) 0%,var(--gv-main-mid) 100%);filter:brightness(1.08)}
.gv-pm-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:22px}
@media (min-width:760px){.gv-pm-grid.gv-pm-two{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.gv-pm-copyrow{display:flex;align-items:center;gap:10px;padding:10px 0}
.gv-pm-copyrow + .gv-pm-copyrow{border-top:1px solid color-mix(in srgb, var(--gv-main) 12%, transparent)}
.gv-pm-copy{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border-radius:10px;border:none;background:#FAF8F3;color:var(--gv-main);font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;flex-shrink:0}
.gv-pm-copy:hover{background:#F0EBDD}
.gv-pm-copy:focus{outline:none}
.gv-pm-copy:focus-visible{outline:2px solid var(--gv-main);outline-offset:2px}
.gv-pm-touch{display:none}
.gv-pm-warn{padding:16px;border-radius:14px;background:color-mix(in srgb, var(--gv-accent-light) 30%, transparent);box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-accent) 35%, transparent);color:#1C1410}
@media (pointer:coarse),(max-width:767px){
  .gv-pm-touch{display:flex;flex-direction:column;gap:10px;margin-top:14px;text-align:left}
  .gv-pm-copy{min-height:44px}
}
`;

function CopyRow({ label, value, notice }: { label: string; value: string; notice?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1600);
      if (notice) notifyOk(notice, 'pay');
    } catch { /* the value is on screen to copy by hand */ }
  };
  return (
    <div className="gv-pm-copyrow">
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>{label}</span>
        <span style={{ display: 'block', fontSize: 15.5, fontWeight: 700, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      </span>
      <button type="button" className="gv-pm-copy" onClick={() => { void copy(); }} aria-label={`Copy ${label}`}>
        {copied ? <><Check size={15} strokeWidth={2.6} aria-hidden /> Copied</> : <><Copy size={15} strokeWidth={2.2} aria-hidden /> Copy</>}
      </button>
    </div>
  );
}

/** In-person payment (prompt 114): the instructions and the amount, large, with a copy button. */
function InPersonBlock({ instructions, total, heading }: { instructions: string | null | undefined; total: string; heading?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(total); setCopied(true); setTimeout(() => setCopied(false), 1600); notifyOk('Amount copied', 'pay'); }
    catch { /* the amount is on screen */ }
  };
  return (
    <div style={{ padding: '18px 18px 16px', borderRadius: 14, background: '#FFFFFF', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {heading && <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em' }}>{heading}</h3>}
      {instructions?.trim()
        ? <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{instructions.trim()}</p>
        : <p className="gv-pay-quiet">The organizers have not added their instructions yet</p>}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', paddingTop: 12, borderTop: '1px solid color-mix(in srgb, var(--gv-main) 12%, transparent)' }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 12.5, color: INK_SOFT }}>Amount to pay</span>
          <span style={{ display: 'block', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{total}</span>
        </span>
        <button type="button" className="gv-pm-copy" onClick={() => { void copy(); }} aria-label="Copy the amount to pay">
          {copied ? <><Check size={15} strokeWidth={2.6} aria-hidden /> Copied</> : <><Copy size={15} strokeWidth={2.2} aria-hidden /> Copy</>}
        </button>
      </div>
    </div>
  );
}

type ManualPayProps = {
  /** For an extra payment method (prompt 31) this is the conference with that method's details laid over it. */
  conference: PayOverview['conference'];
  /** The extra payment method paid through (prompt 31); its phone number is read from it. */
  wayId?: string | null;
  batchId: string;
  totalCents: number;
  currency: string;
  mode: ManualMode;
  /** Pay on a payment link: whether the Pay click managed to open the new tab. */
  tabOpened?: boolean;
  /** 'resubmit': the organizer's reason the last proof was not accepted. */
  reason?: string | null;
  /** 'resubmit' answered items_changed: start a new payment for what is still payable. */
  onStartNew?: () => void;
  onClose: () => void;
  /** The proof was sent (or replaced): the page re-reads. */
  onDone: () => void;
  /** In-person 'upload' (prompt 114): open with the "Finish without proof?" question already showing. */
  askWithoutProof?: boolean;
  /** In-person 'replace' on a payment sent without a proof: titled "Add a Proof". */
  noProofYet?: boolean;
};

/** The manual payment itself, without a shell (prompt 73). `onBusyChange(true)` while the proof is being sent. */
export function ManualPayBody({ conference, batchId, totalCents, currency, mode, tabOpened, reason, onStartNew, onDone, askWithoutProof, noProofYet, wayId, onBusyChange, themeVars, bare, goHref }: ManualPayProps & {
  onBusyChange?: (busy: boolean) => void;
  /** The conference's colours, read by the caller where it is mounted (usePortalTheme). */
  themeVars?: React.CSSProperties;
  /** Inside PayFlowPopup: no padding of its own. */
  bare?: boolean;
  /** Inside PayFlowPopup: the payment link opens from a button in the step (/pay/go, ?way= for an extra method). */
  goHref?: string;
}) {
  const kind = conference.manual_kind ?? 'link';
  const inPerson = kind === 'in_person';
  // "Finish without proof" (prompt 114): in-person only, while paying or for an awaiting_proof payment.
  const canSkipProof = inPerson && (mode === 'pay' || mode === 'upload');
  const [asking, setAsking] = useState(!!askWithoutProof && canSkipProof);
  const total = money(totalCents, currency);
  const showWay = mode === 'pay';
  const [path, setPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [itemsChanged, setItemsChanged] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  const [qr, setQr] = useState<string | null>(null);
  const [qrBig, setQrBig] = useState(false);
  useEffect(() => {
    if (kind !== 'qr' || !conference.qr_path || !showWay) return;
    let alive = true;
    void qrLink(conference.qr_path).then(u => { if (alive) setQr(u); });
    return () => { alive = false; };
  }, [kind, conference.qr_path, showWay]);
  const phone = usePaymentPhone(kind === 'phone' && showWay ? conference.id : null, wayId);

  const finish = async () => {
    if (busyRef.current || !path) return;
    busyRef.current = true; setBusy(true); setErr(''); setItemsChanged(false);
    const r = mode === 'replace' ? await replaceProof(batchId, path)
      : mode === 'resubmit' ? await resubmitProof(batchId, path)
      : await attachProof(batchId, path);
    busyRef.current = false; setBusy(false);
    if (!r.ok) { setErr(r.error); setItemsChanged(r.code === 'items_changed'); return; }
    notifyOk(mode === 'replace' ? 'Proof replaced. The organizers will review it' : 'Proof sent. The organizers will review it', 'pay');
    onDone();
  };

  const finishWithout = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    const r = await finishWithoutProof(batchId);
    busyRef.current = false; setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    notifyOk('Sent. The organizers will confirm your payment', 'pay');
    onDone();
  };

  const instructions = conference.instructions?.trim();

  const way = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {kind === 'link' && (
        <div style={{ padding: 16, borderRadius: 14, background: '#FFFFFF' }}>
          {conference.payment_url && goHref ? (
            <>
              <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.5 }}>Pay on the payment page, then upload your proof here</p>
              <button type="button" className="gv-pay-btn gv-pay-forest"
                onClick={() => { window.open(goHref, '_blank', 'noopener'); }}>
                <ExternalLink size={16} strokeWidth={2.2} aria-hidden /> Open payment page
              </button>
            </>
          ) : conference.payment_url ? (
            <>
              <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.5 }} aria-live="polite">
                {tabOpened
                  ? 'We opened the payment page in a new tab. Pay there, then upload your proof here'
                  : 'Your browser stopped the new tab. Use the button to open the payment page'}
              </p>
              <button type="button" className={`gv-pay-btn ${tabOpened ? 'gv-pay-outline' : 'gv-pay-forest'}`}
                onClick={() => { window.open(conference.payment_url!, '_blank', 'noopener,noreferrer'); }}>
                <ExternalLink size={16} strokeWidth={2.2} aria-hidden /> {tabOpened ? 'Open it again' : 'Open the payment page'}
              </button>
            </>
          ) : <p className="gv-pay-quiet">The organizers have not added a payment page link yet</p>}
        </div>
      )}
      {kind === 'qr' && <QrBlock qr={qr} onEnlarge={() => setQrBig(true)} fileBase={conference.acronym || conference.slug} total={total} />}
      {kind === 'bank' && <BankRows bank={conference.bank} total={total} />}
      {kind === 'phone' && <PhoneRows phone={phone} total={total} />}
      {inPerson && <InPersonBlock instructions={instructions} total={total} heading="How to Pay" />}
    </div>
  );

  const title = mode === 'replace' ? (noProofYet ? 'Add a Proof' : 'Replace Your Proof') : mode === 'resubmit' ? 'Upload a New Proof' : mode === 'upload' ? 'Upload Your Proof' : `Pay ${total}`;

  return (
    <>
        <div style={{ ...themeVars, padding: bare ? 0 : '28px 26px 26px', display: 'flex', flexDirection: 'column', gap: 18, width: '100%' }}>
          <div style={{ paddingRight: 40 }}>
            <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{title}</h2>
            {mode !== 'pay' && <p style={{ margin: '6px 0 0', fontSize: 15, color: INK_SOFT }}>{total}</p>}
          </div>

          <div className={`gv-pm-grid${showWay && kind !== 'link' ? ' gv-pm-two' : ''}`}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {mode === 'resubmit' && reason?.trim() && (
                <p style={{ margin: 0, padding: 14, borderRadius: 14, background: 'rgba(139,32,32,0.07)', color: DANGER, fontSize: 14.5, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
                  Not accepted: {reason.trim()}
                </p>
              )}
              {/* In person, the instructions sit on the right in "How to Pay" while paying. */}
              {instructions && !(inPerson && showWay) && (
                <p style={{ margin: 0, padding: 14, borderRadius: 14, background: '#FFFFFF', fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{instructions}</p>
              )}
              {kind === 'link' && showWay && way}
              {canSkipProof && (
                <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5, color: INK_SOFT }}>Upload a photo of your receipt if you have one. You can also finish without it</p>
              )}
              <ProofDrop conferenceId={conference.id} onUploaded={setPath} disabled={busy} />
            </div>
            {showWay && kind !== 'link' && way}
          </div>

          {err && <p role="alert" style={{ margin: 0, fontSize: 14, color: DANGER }}>{err}</p>}
          {itemsChanged && onStartNew && (
            <div><button type="button" className="gv-pay-btn gv-pay-outline" onClick={onStartNew}>Start a new payment</button></div>
          )}
          {asking ? (
            <div className="gv-pm-warn" role="alertdialog" aria-label="Finish without a proof">
              <p style={{ margin: '0 0 12px', display: 'flex', gap: 10, fontSize: 15, lineHeight: 1.5 }}>
                <CircleAlert size={20} strokeWidth={2.2} aria-hidden style={{ color: DEEP_GOLD, flexShrink: 0, marginTop: 1 }} />
                <span>Finish without a proof? The organizers will check that they received {total} from you before your payment counts. Keep any receipt you get</span>
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                <button type="button" className="gv-pay-btn gv-pay-forest" disabled={busy} onClick={() => { void finishWithout(); }} autoFocus>
                  {busy ? 'Finishing' : 'Finish without proof'}
                </button>
                <button type="button" className="gv-pay-btn gv-pay-outline" disabled={busy} onClick={() => setAsking(false)}>Go back</button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 flex-wrap">
              <button type="button" className="gv-pay-btn gv-pay-forest" disabled={!path || busy || itemsChanged} onClick={() => { void finish(); }}>
                {busy ? 'Sending' : mode === 'replace' ? (noProofYet ? 'Add proof' : 'Replace proof') : 'Finish'}
              </button>
              {canSkipProof && (
                <button type="button" className="gv-pay-btn gv-pay-outline" disabled={busy} onClick={() => { setErr(''); setAsking(true); }}>Finish without proof</button>
              )}
              {!path && !canSkipProof && <span style={{ fontSize: 13.5, color: INK_SOFT }}>Upload your proof to finish</span>}
            </div>
          )}
        </div>
      {qrBig && qr && <QrLightbox qr={qr} onClose={() => setQrBig(false)} />}
    </>
  );
}

export default function ManualPayPopup(props: ManualPayProps) {
  const [themeMarker, themeVars] = usePortalTheme();
  const [busy, setBusy] = useState(false);
  const mode = props.mode;
  const title = mode === 'replace' ? (props.noProofYet ? 'Add a Proof' : 'Replace Your Proof') : mode === 'resubmit' ? 'Upload a New Proof' : mode === 'upload' ? 'Upload Your Proof' : `Pay ${money(props.totalCents, props.currency)}`;
  return (
    <>
      <style>{PURCHASE_CSS}</style>
      <style>{MANUAL_CSS}</style>
      <span ref={themeMarker} hidden />
      <PurchaseShell tone="light" label={title} onClose={() => { if (!busy) props.onClose(); }} panelClass="gv-pay-manual" testId="pay-manual">
        <ManualPayBody {...props} themeVars={themeVars} onBusyChange={setBusy} />
      </PurchaseShell>
    </>
  );
}

const QR_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

function qrFileName(base: string, type: string, url: string): string {
  const safe = base.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'conference';
  const raw = /\.([a-z0-9]{3,4})(?:$|\?)/i.exec(url)?.[1]?.toLowerCase();
  const fromUrl = raw === 'jpeg' ? 'jpg' : raw;
  const ext = QR_EXT[type] ?? (fromUrl && Object.values(QR_EXT).includes(fromUrl) ? fromUrl : 'png');
  return `${safe}-payment-qr.${ext}`;
}

/** Phones only (CSS): save the QR image, scan it from a photo, copy the amount. */
function QrTouchHelp({ qr, fileBase, total }: { qr: string | null; fileBase: string; total: string }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // Fetch the image ahead of the press, so a share sheet can open while the
  // tap still counts as one (Safari refuses a share after a slow await).
  useEffect(() => {
    if (!qr || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(pointer: coarse), (max-width: 767px)').matches) return;
    let alive = true;
    fetch(qr).then(r => (r.ok ? r.blob() : null)).then(b => { if (alive && b) setBlob(b); }).catch(() => { /* fetched again on press */ });
    return () => { alive = false; };
  }, [qr]);

  const save = async () => {
    if (!qr || busy) return;
    setMsg('');
    let b = blob;
    if (!b) {
      setBusy(true);
      try {
        const r = await fetch(qr);
        if (!r.ok) throw new Error('fetch');
        b = await r.blob();
      } catch {
        b = null;
      }
      setBusy(false);
    }
    if (!b) {
      // Open the image itself so it can be saved by pressing and holding it.
      const w = window.open(qr, '_blank', 'noopener,noreferrer');
      setMsg(w ? 'We opened the QR code in a new tab. Press and hold it to save it' : 'We could not save the QR code. Press and hold it above to save it');
      return;
    }
    const name = qrFileName(fileBase, b.type, qr);
    const file = new File([b], name, { type: b.type || 'image/png' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      try {
        await nav.share({ files: [file] });
        return;
      } catch (e) {
        if ((e as { name?: string })?.name === 'AbortError') return;
        // Sharing refused: download it instead.
      }
    }
    try {
      const href = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = href; a.download = name; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 4000);
      notifyOk('QR image saved', 'pay');
    } catch {
      setMsg('We could not save the QR code. Press and hold it above to save it');
    }
  };

  return (
    <div className="gv-pm-touch">
      <button type="button" className="gv-pay-btn gv-pay-outline" disabled={!qr || busy} onClick={() => { void save(); }} style={{ width: '100%' }}>
        <Download size={16} strokeWidth={2.2} aria-hidden /> {busy ? 'Saving' : 'Save QR image'}
      </button>
      {msg && <p role="status" style={{ margin: 0, fontSize: 13.5, color: INK_SOFT }}>{msg}</p>}
      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: INK_SOFT }}>Or open your banking app and choose scan from a photo</p>
      <CopyRow label="Amount to pay" value={total} notice="Amount copied" />
    </div>
  );
}

function QrBlock({ qr, onEnlarge, fileBase, total }: { qr: string | null; onEnlarge: () => void; fileBase: string; total: string }) {
  return (
    <div style={{ padding: 16, borderRadius: 14, background: '#FFFFFF', textAlign: 'center' }}>
      {qr ? (
        <button type="button" onClick={onEnlarge} aria-label="Enlarge the QR code" style={{ border: 'none', background: 'none', padding: 0, cursor: 'zoom-in' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="The conference's payment QR code" style={{ width: 'min(320px, 100%)', aspectRatio: '1', objectFit: 'contain' }} />
        </button>
      ) : <p className="gv-pay-quiet">The QR code is loading</p>}
      <p style={{ margin: '8px 0 0', fontSize: 13, color: INK_SOFT }}>Scan it with your banking app. Tap to enlarge</p>
      <QrTouchHelp qr={qr} fileBase={fileBase} total={total} />
    </div>
  );
}

function QrLightbox({ qr, onClose }: { qr: string; onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="QR code" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 9200, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, cursor: 'zoom-out' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="The conference's payment QR code, enlarged" style={{ width: 'min(92vw, 92vh)', height: 'auto', background: '#FFFFFF', borderRadius: 16, padding: 16 }} />
    </div>
  );
}

function BankRows({ bank, total }: { bank: PayOverview['conference']['bank']; total: string }) {
  const b = bank ?? {};
  return (
    <div style={{ padding: '6px 16px', borderRadius: 14, background: '#FFFFFF' }}>
      {b.account_name && <CopyRow label="Name on the account" value={b.account_name} />}
      {b.account_number && <CopyRow label="IBAN or account number" value={b.account_number} />}
      {b.swift && <CopyRow label="SWIFT or BIC" value={b.swift} />}
      {b.bank_name && <CopyRow label="Bank name" value={b.bank_name} />}
      {b.reference && <CopyRow label="Payment reference" value={b.reference} />}
      <CopyRow label="Amount to send" value={total} />
    </div>
  );
}

/** The number people pay to, read once the pop-up opens (undefined = still reading). */
function usePaymentPhone(conferenceId: string | null, wayId?: string | null): string | null | undefined {
  const [phone, setPhone] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!conferenceId) return;
    let alive = true;
    void (wayId ? readWayPhone(wayId) : readPaymentPhone(conferenceId)).then(p => { if (alive) setPhone(p); });
    return () => { alive = false; };
  }, [conferenceId, wayId]);
  return phone;
}

function PhoneRows({ phone, total }: { phone: string | null | undefined; total: string }) {
  return (
    <div style={{ padding: '6px 16px', borderRadius: 14, background: '#FFFFFF' }}>
      {phone ? <CopyRow label="Phone number to pay" value={phone} />
        : phone === null ? <p className="gv-pay-quiet">The organizers have not added a phone number yet</p>
        : <p className="gv-pay-quiet">Loading the phone number</p>}
      <CopyRow label="Amount to send" value={total} />
    </div>
  );
}

/** A started payment's QR ("Payment QR") or bank details ("Bank Details"): small, as tall as its content. */
export function PaymentWayPopup({ conference, kind, totalCents, currency, onClose, wayId }: {
  conference: PayOverview['conference'];
  /** The extra payment method (prompt 31) whose details these are. */
  wayId?: string | null;
  kind: 'qr' | 'bank' | 'in_person' | 'phone';
  totalCents: number;
  currency: string;
  onClose: () => void;
}) {
  const [themeMarker, themeVars] = usePortalTheme();
  const total = money(totalCents, currency);
  const instructions = conference.instructions?.trim();
  const [qr, setQr] = useState<string | null>(null);
  const [qrBig, setQrBig] = useState(false);
  useEffect(() => {
    if (kind !== 'qr' || !conference.qr_path) return;
    let alive = true;
    void qrLink(conference.qr_path).then(u => { if (alive) setQr(u); });
    return () => { alive = false; };
  }, [kind, conference.qr_path]);
  const phone = usePaymentPhone(kind === 'phone' ? conference.id : null, wayId);
  const title = kind === 'qr' ? 'Payment QR' : kind === 'in_person' ? 'Payment Instructions' : kind === 'phone' ? 'Phone Number' : 'Bank Details';

  return (
    <>
      <style>{PURCHASE_CSS}</style>
      <style>{MANUAL_CSS}</style>
      <span ref={themeMarker} hidden />
      <PurchaseShell tone="light" label={title} onClose={onClose} panelClass="gv-pay-small" testId="pay-way">
        <div style={{ ...themeVars, padding: '26px 24px 24px', display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
          <div style={{ paddingRight: 40 }}>
            <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>{title}</h2>
            {kind !== 'in_person' && <p style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{total}</p>}
          </div>
          {instructions && kind !== 'in_person' && (
            <p style={{ margin: 0, padding: 14, borderRadius: 14, background: '#FFFFFF', fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{instructions}</p>
          )}
          {kind === 'in_person' ? <InPersonBlock instructions={instructions} total={total} /> : kind === 'qr'
            ? (conference.qr_path ? <QrBlock qr={qr} onEnlarge={() => setQrBig(true)} fileBase={conference.acronym || conference.slug} total={total} /> : <p className="gv-pay-quiet">The organizers have not added a QR code yet</p>)
            : kind === 'phone' ? <PhoneRows phone={phone} total={total} />
            : <BankRows bank={conference.bank} total={total} />}
          <div><button type="button" className="gv-pay-btn gv-pay-outline" onClick={onClose}>Close</button></div>
        </div>
      </PurchaseShell>
      {qrBig && qr && <QrLightbox qr={qr} onClose={() => setQrBig(false)} />}
    </>
  );
}
