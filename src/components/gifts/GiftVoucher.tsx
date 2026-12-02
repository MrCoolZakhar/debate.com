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

  const notches = (bg: string) => (
    <>
      <span aria-hidden style={{ position: 'absolute', top: '50%', left: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: bg }} />
      <span aria-hidden style={{ position: 'absolute', top: '50%', right: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: bg }} />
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
            background: `linear-gradient(135deg, ${color} 0%, ${darker(color)} 100%)`,
            padding: `${Math.round(20 * s)}px ${pad}px ${Math.round(18 * s)}px`,
            display: 'flex', flexDirection: 'column',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/gavelling-lockup.webp"
              alt="Gavelling"
              style={{ height: Math.round(22 * s), width: 'auto', filter: lightInk ? 'brightness(0) invert(1)' : 'none' }}
            />
            <span style={{ fontSize: small, fontWeight: 800, letterSpacing: '0.16em', opacity: 0.85 }}>GIFT VOUCHER</span>
          </div>
          <div style={{ marginTop: Math.round(10 * s), minHeight: 0 }}>
            {title?.trim() ? (
              <TwoLines text={title.trim()} style={{ fontSize: Math.max(13, Math.round(17 * s)), fontWeight: 700, lineHeight: 1.2 }} />
            ) : null}
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0 }}>
            <span
              style={{
                fontSize: bigPx(big, s), fontWeight: 900, lineHeight: 1, letterSpacing: '-0.02em',
                whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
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
            ...face, transform: 'rotateY(180deg)', background: '#FAF6EC', color: '#1C1410',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: Math.round(10 * s), padding: `0 ${pad + 6}px`, textAlign: 'center',
          }}
        >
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
