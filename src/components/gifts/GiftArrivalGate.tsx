'use client';

// ── "You Got a Gift" (prompt 14) ─────────────────────────────────────────────
//
// Mounted in the root layout right after <CrisisGiftGate />. Reads
// my_incoming_gift ONCE per account per page visit (keyed on the user id), only
// when usePopupGatesBlocking() is false (the sign-up gates and the advent
// calendar's visit come first), never on the isLiveRoomsExcludedPath paths, the
// crisis or /admin, and opens only after two checks in a row find no other
// dialog on screen (AdventGate's rule). A wrapped present in the gift's colour;
// "Open my gift" lifts the lid and the voucher rises out (framer-motion, about
// 1.1 s; reduced motion shows the voucher at once). "Add to my account" is
// open_gift; "Save in My gifts" and the close x are mark_gift_seen.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { usePopupGatesBlocking } from '@/lib/basicsGateState';
import { isLiveRoomsExcludedPath } from '@/components/liveRooms/liveRoomsExcluded';
import { isPurchasePopupOpen } from '@/lib/purchasePopup';
import { useModalEscape } from '@/components/ModalOverlay';
import { useScrollLock } from '@/hooks/useScrollLock';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { notifyUnlimitedChanged } from '@/lib/unlimitedStatus';
import { formatUntil } from '@/lib/gifts';
import {
  GIFT_RETURN_DAYS, fetchIncomingGift, isGiftPopupOpen, markGiftSeen, openGift, useGiftTheme, type IncomingGift,
} from '@/lib/giftVouchers';
import GiftVoucher from './GiftVoucher';
import { GIFT_BUTTON_CSS, GIFT_FONT, GIFT_THEMES } from './giftKit';

const POLL_MS = 600;

function excludedPath(pathname: string | null): boolean {
  if (!pathname || isLiveRoomsExcludedPath(pathname)) return true;
  return ['/crisis', '/admin'].some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function otherModalOnScreen(): boolean {
  if (isPurchasePopupOpen() || isGiftPopupOpen()) return true;
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if (!el.closest('[data-gift-arrival]') && (el as HTMLElement).getClientRects().length > 0) return true;
  }
  return false;
}

export default function GiftArrivalGate() {
  const { user, loading } = useAuth();
  const uid = loading ? null : user?.id ?? null;
  const pathname = usePathname();
  const blocking = usePopupGatesBlocking();
  const excluded = excludedPath(pathname);
  const [found, setFound] = useState<{ uid: string; gift: IncomingGift | null } | null>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const readFor = useRef<string | null>(null);

  // One read per account per page visit.
  useEffect(() => {
    if (!uid || excluded || blocking || readFor.current === uid) return undefined;
    readFor.current = uid;
    // No cancel on cleanup: the answer is stamped with its account, so a late one for another account never shows.
    void fetchIncomingGift().then(
      (gift) => setFound({ uid, gift }),
      () => { /* no gift this visit */ },
    );
    return undefined;
  }, [uid, excluded, blocking]);

  const gift = found && found.uid === uid ? found.gift : null;

  // Open once two checks in a row find nothing else on screen.
  useEffect(() => {
    if (!gift || open || done || excluded || blocking) return undefined;
    let streak = 0;
    const id = window.setInterval(() => {
      streak = otherModalOnScreen() ? 0 : streak + 1;
      if (streak >= 2) { window.clearInterval(id); setOpen(true); }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [gift, open, done, excluded, blocking]);

  const finish = useCallback(() => { setOpen(false); setDone(true); }, []);

  if (!gift || !open || done || !uid) return null;
  return <GiftArrival gift={gift} uid={uid} onDone={finish} />;
}

type Phase = 'closed' | 'opening' | 'open';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 479px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

const CSS = `
.gv-arr-back{position:fixed;inset:0;z-index:9080;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(10,8,6,0.6);font-family:${GIFT_FONT};animation:gvArrFade 220ms ease-out}
@keyframes gvArrFade{from{opacity:0}to{opacity:1}}
.gv-arr-panel{position:relative;width:100%;max-width:560px;max-height:calc(100dvh - 24px);overflow:auto;border-radius:28px;background:var(--g-card);color:var(--g-text);border:1px solid var(--g-border);
  box-shadow:0 30px 60px -20px rgba(10,8,6,0.6);padding:28px 20px 26px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px}
.gv-arr-panel:focus{outline:none}
.gv-arr-x{position:absolute;top:10px;right:10px}
.gv-arr-eyebrow{margin:0;font-size:13px;font-weight:800;letter-spacing:0.14em;color:var(--g-soft);padding:0 44px;overflow-wrap:anywhere}
.gv-arr-title{margin:0;font-size:36px;font-weight:800;line-height:1.1;letter-spacing:-0.01em}
.gv-arr-msg{margin:0;font-size:17px;line-height:1.5;color:var(--g-soft);max-width:440px;overflow-wrap:anywhere}
.gv-arr-stage{position:relative;width:100%;height:270px;display:flex;align-items:center;justify-content:center}
.gv-arr-wobble{transform-origin:50% 90%;animation:gvArrWobble 2s ease-in-out infinite}
@keyframes gvArrWobble{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-4deg)}84%{transform:rotate(3.5deg)}92%{transform:rotate(-2deg)}}
@media (prefers-reduced-motion: reduce){.gv-arr-wobble{animation:none}}
.gv-arr-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:4px}
@media (max-width:639px){.gv-arr-back{align-items:flex-end;padding:0}.gv-arr-panel{max-width:none;max-height:calc(100dvh - 44px);border-radius:28px 28px 0 0;padding-bottom:max(26px,env(safe-area-inset-bottom))}}
`;

function darker(hex: string, by = 0.18): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const c = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by)).toString(16).padStart(2, '0');
  return `#${c(1)}${c(3)}${c(5)}`;
}

function GiftArrival({ gift, uid, onDone }: { gift: IncomingGift; uid: string; onDone: () => void }) {
  const theme = useGiftTheme();
  const reduce = useReducedMotion();
  const narrow = useNarrow();
  const [phase, setPhase] = useState<Phase>('closed');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const seen = useCallback(() => {
    void markGiftSeen(gift.id).catch(() => { /* it shows again next visit */ });
  }, [gift.id]);
  const dismiss = useCallback(() => { seen(); onDone(); }, [seen, onDone]);
  useModalEscape(dismiss, true);
  useScrollLock(true);
  useEffect(() => {
    const t = setTimeout(() => panelRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);

  const add = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const msg = await openGift(gift.id);
      notifyOk(msg);
      refreshCreditsEverywhere();
      notifyUnlimitedChanged(uid);
      onDone();
    } catch (e) {
      notifyErr(friendlyError(e, 'Could not add your gift. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markGiftSeen(gift.id);
      notifyOk('Saved in Gifts and codes');
      onDone();
    } catch (e) {
      notifyErr(friendlyError(e, 'Could not save your gift. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const until = gift.sent_at
    ? formatUntil(new Date(Date.parse(gift.sent_at) + GIFT_RETURN_DAYS * 86_400_000).toISOString())
    : null;
  const finalSize = narrow ? 'sm' : 'lg';
  const finalScale = (narrow ? 300 : 420) / 340;
  const sender = gift.sender_name || 'Gavelling';
  const voucher = (size: 'lg' | 'md' | 'sm') => (
    <GiftVoucher
      kind={gift.kind}
      amount={gift.amount}
      color={gift.color}
      title={gift.title}
      message={gift.message}
      sender={sender}
      size={size}
      notchBg="var(--g-card)"
      side={side}
      code={gift.code}
      until={until}
    />
  );

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="gv-arr-back" data-gift-arrival onMouseDown={(e) => { if (e.target === e.currentTarget) dismiss(); }}>
      <style>{CSS + GIFT_BUTTON_CSS}</style>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gv-arr-title"
        tabIndex={-1}
        className="gv-arr-panel"
        style={GIFT_THEMES[theme] as React.CSSProperties}
      >
        <button type="button" className="gv-gift-x gv-arr-x" aria-label="Close" onClick={dismiss}><X size={20} strokeWidth={1.8} /></button>
        <p className="gv-arr-eyebrow">A GIFT FROM {sender.toUpperCase()}</p>
        <h2 id="gv-arr-title" className="gv-arr-title">You Got a Gift</h2>

        {phase === 'closed' && (
          <>
            <div className="gv-arr-stage" style={{ height: 230 }}>
              <div className="gv-arr-wobble"><Present color={gift.color} /></div>
            </div>
            {gift.message?.trim() ? <p className="gv-arr-msg">&ldquo;{gift.message.trim()}&rdquo;</p> : null}
            <div className="gv-arr-actions">
              <button type="button" className="gv-gift-btn" onClick={() => setPhase(reduce ? 'open' : 'opening')}>Open my gift</button>
            </div>
          </>
        )}

        {phase === 'opening' && (
          <div className="gv-arr-stage" aria-hidden>
            <motion.div
              style={{ position: 'absolute', bottom: 10 }}
              initial={{ opacity: 1, y: 0 }}
              animate={{ opacity: 0, y: 40 }}
              transition={{ delay: 0.5, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <Present color={gift.color} lidMotion />
            </motion.div>
            <motion.div
              style={{ position: 'absolute', zIndex: 1 }}
              initial={{ opacity: 0, y: 110, scale: 0.55 }}
              animate={{ opacity: [0, 1, 1], y: [110, -18, 0], scale: [0.55, 1, finalScale] }}
              transition={{ duration: 1.1, times: [0, 0.55, 1], ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => setPhase('open')}
            >
              {voucher('md')}
            </motion.div>
          </div>
        )}

        {phase === 'open' && (
          <>
            <div className="gv-arr-stage" style={{ height: narrow ? 200 : 262 }}>{voucher(finalSize)}</div>
            <button type="button" className="gv-gift-link" onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}>
              {side === 'front' ? 'Flip it to see the code' : 'Flip back'}
            </button>
            <div className="gv-arr-actions">
              <button type="button" className="gv-gift-btn" disabled={busy} aria-busy={busy} onClick={() => void add()}>Add to my account</button>
              <button type="button" className="gv-gift-btn2" disabled={busy} onClick={() => void save()}>Save in My gifts</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A wrapped present in the gift's colour with a gold ribbon and bow. */
function Present({ color, lidMotion = false }: { color: string; lidMotion?: boolean }) {
  const dark = darker(color);
  const gold = '#E2B84E';
  const goldDeep = '#B6871F';
  const lid = (
    <>
      <rect x="22" y="72" width="156" height="30" rx="5" fill={dark} />
      <rect x="22" y="72" width="156" height="30" rx="5" fill={color} opacity="0.85" />
      <rect x="92" y="72" width="16" height="30" fill={gold} />
      <path d="M100 72 C 78 40, 52 46, 62 64 C 68 74, 88 74, 100 72 Z" fill={gold} stroke={goldDeep} strokeWidth="2" />
      <path d="M100 72 C 122 40, 148 46, 138 64 C 132 74, 112 74, 100 72 Z" fill={gold} stroke={goldDeep} strokeWidth="2" />
      <circle cx="100" cy="71" r="8" fill={goldDeep} />
    </>
  );
  return (
    <svg width="200" height="200" viewBox="0 0 200 200" role="img" aria-label="A wrapped present">
      <ellipse cx="100" cy="190" rx="70" ry="6" fill="rgba(10,8,6,0.18)" />
      <rect x="32" y="100" width="136" height="86" rx="6" fill={color} />
      <rect x="32" y="100" width="136" height="14" fill={dark} opacity="0.55" />
      <rect x="92" y="100" width="16" height="86" fill={gold} />
      {lidMotion ? (
        <motion.g
          style={{ transformBox: 'fill-box', transformOrigin: '0% 100%' }}
          initial={{ y: 0, rotate: 0, opacity: 1 }}
          animate={{ y: -70, rotate: -28, opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          {lid}
        </motion.g>
      ) : lid}
    </svg>
  );
}
