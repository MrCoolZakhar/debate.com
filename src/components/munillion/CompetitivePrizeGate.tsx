'use client';

// ── "You Placed 3rd" (prompt 27, owners 3 Dec 2026) ──────────────────────────
//
// Competitive MUNillion's winner pop-up (design canvas "Advent Door 4: Competitive MUNillion",
// Winner board). Mounted in the root layout right after <GiftArrivalGate /> and following its
// rules: my_munillion_prize is read ONCE per account per page visit (keyed on the user id), only
// when usePopupGatesBlocking() is false (not again once the answer was "no prize", see NONE_KEY), never on the isLiveRoomsExcludedPath paths, the crisis or
// /admin, and it opens only after two checks in a row find no other dialog on screen. The prizes
// are granted and emailed by munillion_award_competitive (cron, 06:10 UTC the day after); this only
// tells the winner. "See the leaderboard" replaces the content with the final board (a second
// step, never a second pop-up). Continue, Contact us, the x and Escape mark it seen.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { loadPopup } from '@/lib/loadPopup';
import { usePathname } from 'next/navigation';
import { Press_Start_2P, VT323 } from 'next/font/google';
import { ArrowLeft, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { usePopupGatesBlocking } from '@/lib/basicsGateState';
import { isLiveRoomsExcludedPath } from '@/components/liveRooms/liveRoomsExcluded';
import { isPurchasePopupOpen } from '@/lib/purchasePopup';
import { isGiftPopupOpen } from '@/lib/giftVouchers';
import { useModalEscape } from '@/components/ModalOverlay';
import { useScrollLock } from '@/hooks/useScrollLock';
import { notifyErr } from '@/lib/appNotify';
import { notifyUnlimitedChanged } from '@/lib/unlimitedStatus';
import { fetchMyMunillionPrize, markMunillionPrizeSeen, type MunPrize } from '@/lib/munillion';

const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', variable: '--font-pixel', display: 'swap', preload: false });
// The game's own body font, so the final board reads exactly as it does on /munillion.
const pixelBody = VT323({ subsets: ['latin'], weight: '400', variable: '--font-pixel-body', display: 'swap', preload: false });

const PrizeBoardStep = dynamic(loadPopup(() => import('./PrizeBoardStep'), 'extra'), { ssr: false });

const POLL_MS = 600;
// "No prize" is remembered per account in this browser, so finished games are not asked about on every page.
// Change the key (the newest competitive game's number) when a new competitive game is scheduled.
const NONE_KEY = 'gv-mun-prize-none-g20:';
const TERMS_HREF = '/terms/advent-calendar#competitive-munillion';

function excludedPath(pathname: string | null): boolean {
  if (!pathname || isLiveRoomsExcludedPath(pathname)) return true;
  return ['/crisis', '/admin'].some((p) => pathname === p || pathname.startsWith(p + '/'));
}

function otherModalOnScreen(): boolean {
  if (isPurchasePopupOpen() || isGiftPopupOpen()) return true;
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if (!el.closest('[data-mun-prize]') && (el as HTMLElement).getClientRects().length > 0) return true;
  }
  return false;
}

export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export default function CompetitivePrizeGate() {
  const { user, loading } = useAuth();
  const uid = loading ? null : user?.id ?? null;
  const pathname = usePathname();
  const blocking = usePopupGatesBlocking();
  const excluded = excludedPath(pathname);
  const [found, setFound] = useState<{ uid: string; prize: MunPrize | null } | null>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const readFor = useRef<string | null>(null);

  // One read per account per page visit.
  useEffect(() => {
    if (!uid || excluded || blocking || readFor.current === uid) return undefined;
    readFor.current = uid;
    try { if (localStorage.getItem(NONE_KEY + uid)) return undefined; } catch { /* storage blocked: just ask */ }
    // The answer is stamped with its account, so a late one for another account never shows.
    void fetchMyMunillionPrize().then((prize) => {
      if (prize === null) { try { localStorage.setItem(NONE_KEY + uid, '1'); } catch { /* asked again next visit */ } }
      setFound({ uid, prize: prize ?? null });
    });
    return undefined;
  }, [uid, excluded, blocking]);

  const prize = found && found.uid === uid ? found.prize : null;

  // Open once two checks in a row find nothing else on screen.
  useEffect(() => {
    if (!prize || open || done || excluded || blocking) return undefined;
    let streak = 0;
    const id = window.setInterval(() => {
      streak = otherModalOnScreen() ? 0 : streak + 1;
      if (streak >= 2) { window.clearInterval(id); setOpen(true); }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [prize, open, done, excluded, blocking]);

  const finish = useCallback(() => { setOpen(false); setDone(true); }, []);

  if (!prize || !open || done || !uid) return null;
  return <PrizePopup prize={prize} uid={uid} onDone={finish} />;
}

const CSS = `
.mp-back{position:fixed;inset:0;z-index:9080;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(5,8,12,.72);font-family:var(--font-brand),Inter,system-ui,sans-serif;animation:mpFade .22s ease-out}
@keyframes mpFade{from{opacity:0}}
.mp{position:relative;width:560px;max-width:92vw;max-height:calc(100dvh - 24px);overflow:hidden;display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;
  background:radial-gradient(#EED98A 1.2px,transparent 1.6px) 0 0/24px 24px,#0E1626;border:3px solid #EED98A;border-radius:20px;padding:30px 34px;color:#F4EEDC;
  animation:mpIn .45s cubic-bezier(.2,.9,.25,1.15) both}
@keyframes mpIn{from{transform:translateY(18px) scale(.95);opacity:0}}
.mp:focus{outline:none}
.mp-px{font-family:var(--font-pixel),monospace;font-weight:400!important;letter-spacing:.02em;line-height:1.5}
.mp-eyebrow{margin:0;padding:0 36px;font-size:10px;color:#EED98A}
.mp-medal{width:120px;height:120px;flex:none;border-radius:50%;background:#EED98A;box-shadow:0 6px 0 #B9A24B;display:flex;align-items:center;justify-content:center;font-size:34px;color:#2A2205;margin:6px 0 4px}
.mp-text{display:flex;flex-direction:column;align-items:center;gap:10px;background:#0E1626;border-radius:14px;padding:14px 20px;box-shadow:0 0 0 6px #0E1626}
.mp-title{margin:0;font-size:32px;font-weight:800;line-height:1.1;letter-spacing:-.01em;color:#F4EEDC}
.mp-body{margin:0;font-size:15px;line-height:1.55;color:#E9DFC4;max-width:460px}
.mp-body b{color:#EED98A;font-weight:800}
.mp-terms{margin:0;font-size:12.5px;line-height:1.5;color:#9FA8B2}
.mp-terms a{font-weight:700;text-decoration:underline;text-underline-offset:3px;color:#9FA8B2}
.mp-actions{display:flex;gap:10px;width:100%;margin-top:8px}
.mp-btn{flex:1 1 0;min-width:0;border:0;cursor:pointer;border-radius:12px;padding:14px;font:700 15px var(--font-brand),Inter,sans-serif}
.mp-btn:focus{outline:none}
.mp-btn:focus-visible{box-shadow:0 0 0 3px #EED98A}
.mp-btn.dark{background:#1A2438;color:#F4EEDC}
.mp-btn.dark:hover{background:#22304A}
.mp-btn.gold{background:#EED98A;color:#2A2205;font-weight:800;box-shadow:0 4px 0 #B9A24B}
.mp-btn.gold:hover{background:#F3E29E}
.mp-btn.gold:focus-visible{box-shadow:0 4px 0 #B9A24B,0 0 0 3px #F4EEDC}
.mp-btn:disabled{opacity:.6;cursor:default}
.mp-x{position:absolute;top:12px;right:12px;width:36px;height:36px;border-radius:10px;border:0;background:rgba(244,238,220,.1);color:#F4EEDC;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.mp-x:hover{background:rgba(244,238,220,.18)}
.mp-x:focus{outline:none}
.mp-x:focus-visible{box-shadow:0 0 0 3px #EED98A}
.mp-back-btn{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;border:0;background:rgba(244,238,220,.1);color:#F4EEDC;border-radius:12px;padding:9px 14px;font:700 14px var(--font-brand),Inter,sans-serif;cursor:pointer}
.mp-back-btn:hover{background:rgba(244,238,220,.18)}
.mp-back-btn:focus{outline:none}
.mp-back-btn:focus-visible{box-shadow:0 0 0 3px #EED98A}
.mp-board-title{margin:0;font-size:24px;font-weight:800;line-height:1.15;color:#F4EEDC}
.mp-board{width:100%;min-height:0;display:flex;flex-direction:column;border-radius:12px;overflow:hidden;background:#121B2C}
.mp-fx{position:fixed;inset:0;pointer-events:none;z-index:9081}
@media (max-width:479px){
  .mp{padding:26px 18px}
  .mp-medal{width:96px;height:96px;font-size:26px}
  .mp-title{font-size:26px}
  .mp-actions{flex-direction:column}
}
@media (prefers-reduced-motion:reduce){.mp,.mp-back{animation:none}}
`;

const PRIZE_WORDS: Record<MunPrize['prize'], { won: string; rest: string }> = {
  voucher_30: { won: 'a $30 conference voucher', rest: '. To claim it, email info@gavelling.com within 30 days or use the button below.' },
  unlimited_365: { won: '1 year of Gavelling Unlimited', rest: '. It is already on your account.' },
  unlimited_180: { won: '6 months of Gavelling Unlimited', rest: '. It is already on your account.' },
  unlimited_90: { won: '3 months of Gavelling Unlimited', rest: '. It is already on your account.' },
  unlimited_30: { won: '1 month of Gavelling Unlimited', rest: '. It is already on your account.' },
};

function PrizePopup({ prize, uid, onDone }: { prize: MunPrize; uid: string; onDone: () => void }) {
  const [step, setStep] = useState<'won' | 'board'>('won');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<HTMLCanvasElement | null>(null);
  const voucher = prize.prize === 'voucher_30';
  const place = ordinal(prize.place);
  const words = PRIZE_WORDS[prize.prize];

  const markSeen = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const ok = await markMunillionPrizeSeen(prize.game);
    busyRef.current = false;
    setBusy(false);
    if (ok) onDone(); else notifyErr('Could not save that. Try again.');
  }, [prize.game, onDone]);

  useModalEscape(() => { void markSeen(); }, true);
  useScrollLock(true);

  useEffect(() => {
    const t = window.setTimeout(() => panelRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, []);

  // The Unlimited is already granted by the database: tell every reader of the plan.
  useEffect(() => {
    if (!voucher) notifyUnlimitedChanged(uid);
  }, [voucher, uid]);

  // A short confetti burst when it opens (AdventDialog's canvas technique), never under reduced motion.
  useEffect(() => {
    const fx = fxRef.current;
    if (!fx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const c = fx.getContext('2d');
    if (!c) return undefined;
    const dpr = window.devicePixelRatio || 1;
    fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#EED98A', '#C21E2C', '#3F8A5A', '#F4EEDC', '#B9A24B'];
    const bits = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 15 - 4,
      s: Math.floor(Math.random() * 3) * 2 + 4, col: cols[Math.floor(Math.random() * cols.length)], life: 0,
    }));
    let raf = 0;
    const stepFx = () => {
      c.clearRect(0, 0, innerWidth, innerHeight);
      let alive = 0;
      for (const b of bits) {
        b.vy += 0.38; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.life++;
        if (b.y > innerHeight + 20 || b.life > 200) continue;
        alive++;
        c.globalAlpha = Math.min(1, (200 - b.life) / 50);
        c.fillStyle = b.col;
        c.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
      }
      if (alive) raf = requestAnimationFrame(stepFx); else c.clearRect(0, 0, innerWidth, innerHeight);
    };
    raf = requestAnimationFrame(stepFx);
    return () => cancelAnimationFrame(raf);
  }, []);

  const contact = () => {
    // The mail app opens inside the click, then the prize is marked seen.
    const subject = encodeURIComponent(`Competitive MUNillion voucher (game ${prize.game})`);
    window.location.href = `mailto:info@gavelling.com?subject=${subject}`;
    void markSeen();
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className={`mp-back ${pixel.variable} ${pixelBody.variable}`} data-mun-prize="">
      <style>{CSS}</style>
      <div ref={panelRef} className="mp" role="dialog" aria-modal="true" aria-labelledby="mp-title" tabIndex={-1}>
        <button type="button" className="mp-x" aria-label="Close" disabled={busy} onClick={() => void markSeen()}>
          <X size={20} strokeWidth={1.75} aria-hidden />
        </button>
        {step === 'won' ? (
          <>
            <p className="mp-px mp-eyebrow">COMPETITIVE MUNILLION · GAME {prize.game}</p>
            <div className="mp-px mp-medal" aria-hidden>{place}</div>
            <div className="mp-text">
              <h2 id="mp-title" className="mp-title">You Placed {place}</h2>
              <p className="mp-body">
                Out of {prize.players.toLocaleString('en-US')} players, with {prize.total} points.<br />
                You won <b>{words.won}</b>{words.rest}
              </p>
              {voucher ? (
                <p className="mp-terms"><a href={TERMS_HREF} target="_blank" rel="noopener">Read the terms</a></p>
              ) : null}
            </div>
            <div className="mp-actions">
              <button type="button" className="mp-btn dark" onClick={() => setStep('board')}>See the leaderboard</button>
              {voucher ? (
                <button type="button" className="mp-btn gold" disabled={busy} onClick={contact}>Contact us</button>
              ) : (
                <button type="button" className="mp-btn gold" disabled={busy} onClick={() => void markSeen()}>Continue</button>
              )}
            </div>
          </>
        ) : (
          <>
            <button type="button" className="mp-back-btn" onClick={() => setStep('won')}>
              <ArrowLeft size={18} strokeWidth={1.75} aria-hidden />
              Back
            </button>
            <h2 id="mp-title" className="mp-board-title">Game {prize.game} Final Leaderboard</h2>
            <div className="mp-board"><PrizeBoardStep game={prize.game} /></div>
          </>
        )}
      </div>
      <canvas ref={fxRef} className="mp-fx" aria-hidden />
    </div>,
    document.body,
  );
}
