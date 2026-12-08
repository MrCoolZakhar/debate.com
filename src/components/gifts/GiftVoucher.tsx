'use client';

// ── The gift voucher (prompt 14) ─────────────────────────────────────────────
//
// One component draws every voucher: the Send a Gift pop-up, the Gift Received
// pop-up, Manage account and any later email preview. A ticket of a fixed size
// (the voucher never grows with its text) with a round notch on each side, cut
// in the colour of whatever is behind it (notchBg). The front carries the logo,
// GIFT VOUCHER, the title, the big amount, the unit, a dashed rule and
// "message · sender"; the back carries the code. `side` flips between them
// (rotateY, 600 ms ease-out; reduced motion swaps with no movement).

import { useState } from 'react';
import { inkFor, voucherBig, voucherUnit, type GiftKind } from '@/lib/giftVouchers';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';

export type VoucherSize = 'lg' | 'md' | 'sm';

const DIMS: Record<VoucherSize, { w: number; h: number }> = {
  lg: { w: 420, h: 250 },
  md: { w: 340, h: 210 },
  sm: { w: 300, h: 184 },
};

/** The colour, 18% darker (the far end of the voucher's gradient). */
function darker(hex: string, by = 0.18): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
  const c = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by)).toString(16).padStart(2, '0');
  return `#${c(1)}${c(3)}${c(5)}`;
}

/** The big amount steps down by length so it never overflows or reaches the notches. */
function bigPx(text: string, s: number): number {
  const n = text.length;
  const base = n <= 3 ? 76 : n <= 8 ? 50 : 36;
  return Math.round(base * s);
}

const CLAMP2: React.CSSProperties = {
  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere',
};

/** Free text wrapped to two lines; when it is long, the whole of it is in a HoverHint. */
function TwoLines({ text, style }: { text: string; style: React.CSSProperties }) {
  const line = <span style={{ ...CLAMP2, ...style }}>{text}</span>;
  return text.length > 40 ? <HoverHint text={text}>{line}</HoverHint> : line;
}

// ── The shine (prompt 19, owner: "add some design to it, some shine, some glitter") ──
// A gold foil edge, a sheen sweeping across every 4.5 s, 16 twinkling sparkles
// (more near the corners, none over the amount), a faint pinstripe so a flat
// colour never reads as a blob, a gold glow on the amount of dark vouchers, and
// a 250 ms cross-fade when the colour changes. Reduced motion: still and visible.

/** [left %, top %, size px at lg, white?]; none in the amount's band (left 4 to 62 %, top 36 to 74 %). */
const SPARKLES: [number, number, number, boolean][] = [
  [5, 8, 9, false], [12, 22, 6, true], [22, 6, 7, false], [88, 9, 10, true], [94, 24, 7, false], [78, 16, 6, false],
  [6, 88, 8, true], [16, 78, 6, false], [27, 92, 7, false], [90, 86, 9, false], [80, 93, 6, true], [95, 70, 7, false],
  [70, 40, 8, true], [84, 52, 6, false], [48, 12, 6, true], [60, 88, 7, false],
];

const SHINE_CSS = `
.gv-vs-edge{position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;z-index:2;
  background:linear-gradient(135deg,#F7DF94,#C79A2E 40%,#FFF1B8 55%,#C79A2E 75%,#F7DF94);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.gv-vs-sheen{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;z-index:2}
.gv-vs-sheen::after{content:'';position:absolute;top:0;bottom:0;left:-100%;width:100%;background:linear-gradient(115deg,transparent 35%,var(--vs-sheen) 50%,transparent 65%);animation:gvVsSheen 4.5s ease-in-out infinite}
@keyframes gvVsSheen{0%{transform:translateX(0)}45%,100%{transform:translateX(200%)}}
.gv-vs-spark{position:absolute;pointer-events:none;z-index:2;transform:translate(-50%,-50%);animation:gvVsTwinkle 2.4s ease-in-out infinite}
@keyframes gvVsTwinkle{0%,100%{opacity:.25;transform:translate(-50%,-50%) scale(.6)}50%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
.gv-vs-fade{position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;animation:gvVsFade 250ms ease-out forwards}
@keyframes gvVsFade{from{opacity:1}to{opacity:0}}
@media (prefers-reduced-motion:reduce){.gv-vs-sheen{display:none}.gv-vs-spark{animation:none;opacity:.9}.gv-vs-fade{display:none}}
`;

function Shine({ light, s }: { light: boolean; s: number }) {
  return (
    <>
      <span aria-hidden className="gv-vs-edge" />
      <span aria-hidden className="gv-vs-sheen" style={{ ['--vs-sheen' as string]: light ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.32)' } as React.CSSProperties} />
      {SPARKLES.map(([x, y, size, white], i) => {
        const px = Math.max(5, Math.round(size * s));
        return (
          <svg key={i} aria-hidden className="gv-vs-spark" width={px} height={px} viewBox="0 0 10 10" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${((i * 0.37) % 2.4).toFixed(2)}s` }}>
            <path d="M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z" fill={white ? '#FFFFFF' : '#F7DF94'} />
          </svg>
        );
      })}
    </>
  );
}

export interface GiftVoucherProps {
  kind: GiftKind;
  amount: number;
  color: string;
  title?: string | null;
  message?: string | null;
  sender?: string | null;
  size?: VoucherSize;
  /** The colour behind the voucher: the notches are cut in it. */
  notchBg: string;
  side?: 'front' | 'back';
  /** The back face: the code, and the date until which only this person can use it. */
  code?: string | null;
  until?: string | null;
  className?: string;
}

export default function GiftVoucher({
  kind, amount, color, title, message, sender, size = 'lg', notchBg, side = 'front', code, until, className,
}: GiftVoucherProps) {
  const { w, h } = DIMS[size];
  const s = w / 420;
  const ink = inkFor(color);
  const lightInk = ink === '#FFF8EE';
  const big = voucherBig(kind, amount);
  const unit = voucherUnit(kind, amount);
  const foot = [message?.trim(), sender?.trim()].filter(Boolean).join(' · ');
  const notch = Math.round(22 * s);
  const pad = Math.round(26 * s);
  const small = Math.max(10, Math.round(11 * s));
  // The colour before the last change, faded out over the new one (250 ms).
  const [shown, setShown] = useState(color);
  const [fade, setFade] = useState<{ c: string; k: number } | null>(null);
  if (shown !== color) {
    setFade({ c: shown, k: (fade?.k ?? 0) + 1 });
    setShown(color);
  }
  const lightVoucher = !lightInk;
  const stripe = lightInk ? 'rgba(255,248,238,0.07)' : 'rgba(28,20,16,0.07)';
  const pattern = `repeating-linear-gradient(45deg, ${stripe} 0 1px, transparent 1px 9px)`;

  const notches = (bg: string) => (
    <>
      <span aria-hidden style={{ position: 'absolute', top: '50%', left: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: bg, zIndex: 3 }} />
      <span aria-hidden style={{ position: 'absolute', top: '50%', right: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: bg, zIndex: 3 }} />
    </>
  );

  const face: React.CSSProperties = {
    position: 'absolute', inset: 0, borderRadius: Math.round(18 * s), overflow: 'hidden',
    backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
    boxShadow: '0 18px 36px -18px rgba(28,20,16,0.55), 0 2px 6px rgba(28,20,16,0.12)',
  };

  return (
    <div
      className={`gv-voucher${className ? ` ${className}` : ''}`}
      style={{ width: w, height: h, position: 'relative', perspective: 1200, flexShrink: 0 }}
    >
      <style>{`
        .gv-voucher-inner{transition:transform 600ms cubic-bezier(0.22,1,0.36,1)}
        @media (prefers-reduced-motion: reduce){.gv-voucher-inner{transition:none}}
        .gv-voucher-copy{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:10px;cursor:pointer;
          background:#1C1410;color:#FFF8EE;border:none;font-weight:700;transition:transform 150ms ease-out,filter 150ms ease-out}
        .gv-voucher-copy:hover{filter:brightness(1.2)}
        .gv-voucher-copy:active{transform:scale(0.98)}
        .gv-voucher-copy:focus{outline:none}
        .gv-voucher-copy:focus-visible{outline:2px solid #B6871F;outline-offset:3px}
        ${SHINE_CSS}
      `}</style>
      <div
        className="gv-voucher-inner"
        style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: side === 'back' ? 'rotateY(180deg)' : 'none' }}
      >
        {/* Front */}
        <div
          aria-hidden={side === 'back'}
          style={{
            ...face, color: ink,
            background: `${pattern}, linear-gradient(135deg, ${color} 0%, ${darker(color)} 100%)`,
            padding: `${Math.round(20 * s)}px ${pad}px ${Math.round(18 * s)}px`,
            display: 'flex', flexDirection: 'column',
          }}
        >
          {fade && <span key={fade.k} aria-hidden className="gv-vs-fade" style={{ background: `linear-gradient(135deg, ${fade.c} 0%, ${darker(fade.c)} 100%)` }} />}
          <Shine light={lightVoucher} s={s} />
          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/gavelling-lockup.webp"
              alt="Gavelling"
              style={{ height: Math.round(30 * s), width: 'auto', filter: lightInk ? 'brightness(0) invert(1)' : 'none' }}
            />
            <span style={{ fontSize: small, fontWeight: 800, letterSpacing: '0.16em', opacity: 0.85 }}>GIFT VOUCHER</span>
          </div>
          <div style={{ marginTop: Math.round(10 * s), minHeight: 0 }}>
            {/* An empty title reads "A gift for you", as the gift email does (prompt 52). */}
            <TwoLines text={title?.trim() || 'A gift for you'} style={{ fontSize: Math.max(13, Math.round(17 * s)), fontWeight: 700, lineHeight: 1.2 }} />
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0 }}>
            <span
              style={{
                fontSize: bigPx(big, s), fontWeight: 900, lineHeight: 1, letterSpacing: '-0.02em',
                whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
                textShadow: lightInk ? '0 0 18px rgba(247,223,148,0.35)' : undefined,
              }}
            >
              {big}
            </span>
            <span style={{ marginTop: Math.round(6 * s), fontSize: small, fontWeight: 800, letterSpacing: '0.14em', opacity: 0.9 }}>{unit}</span>
          </div>
          <div style={{ borderTop: `1.5px dashed ${lightInk ? 'rgba(255,248,238,0.5)' : 'rgba(28,20,16,0.35)'}`, paddingTop: Math.round(9 * s), minHeight: Math.round(30 * s) }}>
            {foot ? <TwoLines text={foot} style={{ fontSize: Math.max(12, Math.round(13 * s)), lineHeight: 1.3, opacity: 0.92 }} /> : null}
          </div>
          {notches(notchBg)}
        </div>

        {/* Back */}
        <div
          aria-hidden={side !== 'back'}
          style={{
            ...face, transform: 'rotateY(180deg)', background: 'repeating-linear-gradient(45deg, rgba(28,20,16,0.07) 0 1px, transparent 1px 9px), #FAF6EC', color: '#1C1410',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: Math.round(10 * s), padding: `0 ${pad + 6}px`, textAlign: 'center',
          }}
        >
          <Shine light s={s} />
          <span style={{ fontSize: small, fontWeight: 800, letterSpacing: '0.16em', color: '#5A5046' }}>YOUR CODE</span>
          <span
            style={{
              fontSize: Math.max(22, Math.round(34 * s)), fontWeight: 900, letterSpacing: '0.06em',
              fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere', lineHeight: 1.1,
            }}
          >
            {code || '········'}
          </span>
          {code ? (
            <button
              type="button"
              className="gv-voucher-copy"
              tabIndex={side === 'back' ? 0 : -1}
              style={{ fontSize: Math.max(13, Math.round(15 * s)) }}
              onClick={() => {
                void navigator.clipboard?.writeText(code).then(
                  () => notifyOk('Code copied'),
                  () => notifyErr('Could not copy the code. Select it and copy it instead.'),
                );
              }}
            >
              Copy code
            </button>
          ) : null}
          {until ? (
            <span style={{ fontSize: Math.max(12, Math.round(13 * s)), color: '#5A5046' }}>Only you can use it, until {until}</span>
          ) : null}
          {notches(notchBg)}
        </div>
      </div>
    </div>
  );
}
