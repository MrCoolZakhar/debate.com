'use client';

// The Competitive MUNillion banner on /munillion (owners, 3 Dec 2026; design canvas "Advent Door 4:
// Competitive MUNillion", Banner board). Shown only while today's game is competitive (game 8, 4 Dec
// 06:00 UTC to 5 Dec 06:00 UTC). The info button opens the rules and prizes in a popover through
// Portal at fixed coordinates: hover on desktop, tap anywhere; Escape, an outside click or a second
// tap closes it. The game itself is not restyled.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import Portal from '@/components/Portal';

const TERMS_HREF = '/terms/advent-calendar#competitive-munillion';
const POP_W = 400;
const GAP = 10;
const EDGE = 8;

const CSS = `
.mn-cb-wrap{display:flex;justify-content:center;padding:6px 0 0}
.mn-cb{display:inline-flex;align-items:center;gap:14px;max-width:100%;background:#C21E2C;border:3px solid #F1D98A;border-radius:10px;padding:10px 12px 10px 18px;box-shadow:0 5px 0 #5E0E15}
.mn-cb-title{margin:0;color:#FFFFFF;font-size:9px;letter-spacing:2px;white-space:nowrap}
.mn-cb-div{flex:none;width:2px;height:22px;background:#F1D98A;opacity:.6}
.mn-cb-text{margin:0;color:#FFF3D0;font-size:20px;line-height:1.1}
.mn-cb-info{flex:none;width:34px;height:34px;border-radius:50%;border:0;padding:0;background:#8E1420;color:#F1D98A;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.mn-cb-info:focus{outline:none}
.mn-cb-info:focus-visible{box-shadow:0 0 0 3px #F1D98A}
@media (max-width:719px){.mn-cb-div,.mn-cb-text{display:none}}
.mn-cb-pop{position:fixed;z-index:120;width:${POP_W}px;max-width:92vw;background:#FBF7EC;color:#1C1410;border:3px solid #F1D98A;border-radius:14px;padding:18px 20px;
  box-shadow:0 12px 30px rgba(0,0,0,.45);font-family:var(--font-brand),Inter,system-ui,sans-serif;text-align:left}
.mn-cb-pop h3{margin:0;font-size:18px;font-weight:800;line-height:1.2;color:#1C1410}
.mn-cb-pop p{margin:8px 0 0;font-size:13.5px;line-height:1.5;color:#3E342B}
.mn-cb-pop dl{margin:12px 0 0;background:#FFFFFF;border-radius:10px;padding:10px 12px;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:13.5px;line-height:1.4}
.mn-cb-pop dt{font-weight:800;color:#1C1410}
.mn-cb-pop dd{margin:0;text-align:right;color:#3E342B}
.mn-cb-pop .foot{font-size:12.5px;color:#5C5045}
.mn-cb-pop a{font-weight:700;text-decoration:underline;text-underline-offset:3px;color:#1C1410}
`;

export default function CompetitiveBanner({ seconds }: { seconds: number }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const cancelLeave = () => { if (leaveTimer.current) { window.clearTimeout(leaveTimer.current); leaveTimer.current = null; } };
  const close = useCallback(() => { cancelLeave(); pinned.current = false; setOpen(false); }, []);

  const place = useCallback(() => {
    const b = btnRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const w = Math.min(POP_W, window.innerWidth * 0.92);
    const h = popRef.current?.offsetHeight ?? 260;
    // Centred under the button, kept inside the screen; above it when there is no room below.
    const left = Math.max(EDGE, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - EDGE));
    const below = r.bottom + GAP;
    const top = below + h > window.innerHeight - EDGE && r.top - GAP - h >= EDGE ? r.top - GAP - h : below;
    setPos({ left, top });
  }, []);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btnRef.current?.focus(); } };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      close();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    // The popover's real height is known after it paints: place it once more.
    const raf = window.requestAnimationFrame(place);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.cancelAnimationFrame(raf);
    };
  }, [open, close, place]);

  useEffect(() => () => cancelLeave(), []);

  const hoverOpen = () => { cancelLeave(); setOpen(true); };
  const hoverLeave = () => {
    if (pinned.current) return;
    cancelLeave();
    leaveTimer.current = window.setTimeout(() => setOpen(false), 160);
  };
  const tap = () => {
    if (open && pinned.current) { close(); return; }
    cancelLeave();
    pinned.current = true;
    setOpen(true);
  };

  return (
    <div className="mn-cb-wrap">
      <style>{CSS}</style>
      <div className="mn-cb">
        <p className="mn-cb-title mn-px">COMPETITIVE MUNILLION</p>
        <span className="mn-cb-div" aria-hidden />
        <p className="mn-cb-text mn-tx">{seconds} seconds a question · one play · top 10 win prizes</p>
        <button
          ref={btnRef}
          type="button"
          className="mn-cb-info"
          aria-label="Rules and prizes"
          aria-expanded={open}
          aria-controls="mn-cb-pop"
          onMouseEnter={hoverOpen}
          onMouseLeave={hoverLeave}
          onFocus={hoverOpen}
          onClick={tap}
        >
          <Info size={22} strokeWidth={2} aria-hidden />
        </button>
      </div>
      {open ? (
        <Portal>
          <div
            ref={popRef}
            id="mn-cb-pop"
            className="mn-cb-pop"
            role="dialog"
            aria-label="Today Is Competitive"
            style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden', left: 0, top: 0 }}
            onMouseEnter={cancelLeave}
            onMouseLeave={hoverLeave}
          >
            <h3>Today Is Competitive</h3>
            <p>
              Sign in to play. You get one play, {seconds} seconds a question, and no replays. The highest score wins; on the
              same score, the faster player. Answers stay hidden after the game.
            </p>
            <dl>
              <dt>1st</dt><dd>A $30 conference voucher</dd>
              <dt>2nd</dt><dd>1 year of Unlimited</dd>
              <dt>3rd</dt><dd>6 months of Unlimited</dd>
              <dt>4th to 10th</dt><dd>3 months of Unlimited</dd>
            </dl>
            <p className="foot">Prizes are given when the game closes at 06:00 UTC.</p>
            <p className="foot"><a href={TERMS_HREF} target="_blank" rel="noopener">Terms</a></p>
          </div>
        </Portal>
      ) : null}
    </div>
  );
}
