'use client';

// Gifts and Codes: Your Vouchers (Christian, 5 Dec 2026). Conference vouchers a person won (competitive
// MUNillion, later the advent's $10 and $50). Shown first on the page, and only when there is at least one.
// Each voucher is drawn like the gift voucher (src/components/gifts/GiftVoucher.tsx, left unchanged): the
// same ticket, notches, gold foil edge, sheen and sparkles, in gold with ink, reading CONFERENCE VOUCHER.
// A requested or used one carries a rubber stamp; a lapsed one is greyed and stamped EXPIRED. "Use it"
// opens UsePrizeVoucherPopup. Read once when the page loads (my_prize_vouchers), again after a request.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Ticket } from 'lucide-react';
import { fetchPrizeVouchers, type PrizeVoucher } from '@/lib/prizeVouchers';
import { OUTFIT, T } from '../../accountUi';
import { CardHead, RaisedCard, FOREST, INK, INK_SOFT, RULE } from '../../accountShell';
import UsePrizeVoucherPopup from './UsePrizeVoucherPopup';

const GOLD = '#EED98A';
const VOUCHER_INK = '#1C1410';
const STAMP = '#8B2020';

const DIMS = { lg: { w: 420, h: 250 }, sm: { w: 300, h: 184 } } as const;
export type PrizeVoucherSize = keyof typeof DIMS;

/** The colour, 18% darker (the far end of the voucher's gradient), as GiftVoucher does. */
function darker(hex: string, by = 0.18): string {
  const c = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by)).toString(16).padStart(2, '0');
  return `#${c(1)}${c(3)}${c(5)}`;
}

/** "31 Dec 2027". */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The conference's short name: its acronym, else its name. */
export function confShort(c: { name: string; acronym: string | null } | null | undefined): string {
  return c ? (c.acronym?.trim() || c.name) : '';
}

// ── The shine: the gift voucher's pattern, copied (GiftVoucher.tsx keeps its own). ──
const SPARKLES: [number, number, number, boolean][] = [
  [5, 8, 9, false], [12, 22, 6, true], [22, 6, 7, false], [88, 9, 10, true], [94, 24, 7, false], [78, 16, 6, false],
  [6, 88, 8, true], [16, 78, 6, false], [27, 92, 7, false], [90, 86, 9, false], [80, 93, 6, true], [95, 70, 7, false],
  [70, 40, 8, true], [84, 52, 6, false], [48, 12, 6, true], [60, 88, 7, false],
];
export const SPARK_PATH = 'M5 0 L6 4 L10 5 L6 6 L5 10 L4 6 L0 5 L4 4 Z';

const CSS = `
.gv-pv-edge{position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;z-index:2;
  background:linear-gradient(135deg,#F7DF94,#C79A2E 40%,#FFF1B8 55%,#C79A2E 75%,#F7DF94);
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.gv-pv-sheen{position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;z-index:2}
.gv-pv-sheen::after{content:'';position:absolute;top:0;bottom:0;left:-100%;width:100%;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,0.55) 50%,transparent 65%);animation:gvPvSheen 4.5s ease-in-out infinite}
@keyframes gvPvSheen{0%{transform:translateX(0)}45%,100%{transform:translateX(200%)}}
.gv-pv-spark{position:absolute;pointer-events:none;z-index:2;transform:translate(-50%,-50%);animation:gvPvTwinkle 2.4s ease-in-out infinite}
@keyframes gvPvTwinkle{0%,100%{opacity:.25;transform:translate(-50%,-50%) scale(.6)}50%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
.gv-pv-stamp{position:absolute;right:7%;top:50%;z-index:4;pointer-events:none;transform:translateY(-50%)}
.gv-pv-stamp-in{display:flex;flex-direction:column;align-items:center;gap:2px;transform:rotate(-12deg);border:3px double ${STAMP};border-radius:8px;color:${STAMP};opacity:.85;
  font-family:var(--font-brand),sans-serif;font-weight:900;letter-spacing:.2em;text-transform:uppercase;line-height:1.1;
  background-image:repeating-radial-gradient(circle at 30% 40%,rgba(139,32,32,.14) 0 1px,transparent 1px 3px)}
.gv-pv-stamp-in.drop{animation:gvPvDrop 380ms cubic-bezier(0.2,0.9,0.3,1.2) 250ms both}
@keyframes gvPvDrop{from{transform:rotate(-12deg) scale(2.4);opacity:0}to{transform:rotate(-12deg) scale(1);opacity:.85}}
.gv-pv-wrap{container-type:inline-size}
.gv-pv-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:16px}
.gv-pv-item{display:flex;flex-direction:column;gap:16px;padding:14px;border-radius:18px;background:#FFFFFF;border:1px solid ${RULE}}
@container (min-width:720px){.gv-pv-item{flex-direction:row;min-height:278px}}
.gv-pv-details{display:flex;flex-direction:column;gap:8px;min-width:0;flex:1 1 auto}
.gv-pv-bottom{margin-top:auto;display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding-top:6px}
.gv-pv-link{font-family:${OUTFIT};font-size:${T.body}px;font-weight:800;color:${FOREST};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px}
.gv-pv-link:focus{outline:none}
.gv-pv-link:focus-visible{outline:2px solid ${FOREST};outline-offset:2px;border-radius:4px}
@media (prefers-reduced-motion:reduce){.gv-pv-sheen{display:none}.gv-pv-spark{animation:none;opacity:.9}.gv-pv-stamp-in.drop{animation:none}}
`;

export function PrizeVoucherTicket({ v, size = 'lg', notchBg, stamp, dropStamp = false, className, style }: {
  v: PrizeVoucher;
  size?: PrizeVoucherSize;
  /** The colour behind the voucher: the notches are cut in it. */
  notchBg: string;
  /** Override the stamp (the pop-up's success step drops REQUESTED onto a ready voucher). */
  stamp?: { word: string; sub?: string | null } | null;
  dropStamp?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { w, h } = DIMS[size];
  const s = w / 420;
  const pad = Math.round(26 * s);
  const small = Math.max(10, Math.round(11 * s));
  const notch = Math.round(22 * s);
  const lapsed = v.status === 'lapsed';
  const shown = stamp !== undefined ? stamp
    : v.status === 'requested' ? { word: 'Requested', sub: confShort(v.conference) || null }
    : v.status === 'used' ? { word: 'Used', sub: null }
    : lapsed ? { word: 'Expired', sub: null }
    : null;
  const until = shortDate(v.expires_at);
  const stripe = 'rgba(28,20,16,0.07)';

  return (
    <div
      className={className}
      style={{ width: w, height: h, position: 'relative', flexShrink: 0, ...(lapsed ? { filter: 'grayscale(1)', opacity: 0.6 } : null), ...style }}
    >
      <style>{CSS}</style>
      <div
        style={{
          position: 'absolute', inset: 0, borderRadius: Math.round(18 * s), overflow: 'hidden', color: VOUCHER_INK,
          boxShadow: '0 18px 36px -18px rgba(28,20,16,0.55), 0 2px 6px rgba(28,20,16,0.12)',
          background: `repeating-linear-gradient(45deg, ${stripe} 0 1px, transparent 1px 9px), linear-gradient(135deg, ${GOLD} 0%, ${darker(GOLD)} 100%)`,
          padding: `${Math.round(20 * s)}px ${pad}px ${Math.round(18 * s)}px`, display: 'flex', flexDirection: 'column',
        }}
      >
        <span aria-hidden className="gv-pv-edge" />
        <span aria-hidden className="gv-pv-sheen" />
        {SPARKLES.map(([x, y, sz, white], i) => {
          const px = Math.max(5, Math.round(sz * s));
          return (
            <svg key={i} aria-hidden className="gv-pv-spark" width={px} height={px} viewBox="0 0 10 10" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${((i * 0.37) % 2.4).toFixed(2)}s` }}>
              <path d={SPARK_PATH} fill={white ? '#FFFFFF' : '#F7DF94'} />
            </svg>
          );
        })}
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/gavelling-lockup.webp" alt="Gavelling" style={{ height: Math.round(30 * s), width: 'auto' }} />
          <span style={{ fontSize: small, fontWeight: 800, letterSpacing: '0.16em', opacity: 0.85 }}>CONFERENCE VOUCHER</span>
        </div>
        <div style={{ position: 'relative', zIndex: 1, marginTop: Math.round(10 * s), fontSize: Math.max(13, Math.round(17 * s)), fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>
          {v.title}
        </div>
        <div style={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0 }}>
          <span style={{ fontSize: Math.round(76 * s), fontWeight: 900, lineHeight: 1, letterSpacing: '-0.02em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
            ${v.amount_usd}
          </span>
          <span style={{ marginTop: Math.round(6 * s), fontSize: small, fontWeight: 800, letterSpacing: '0.14em', opacity: 0.9 }}>OFF A CONFERENCE FEE</span>
        </div>
        <div style={{ position: 'relative', zIndex: 1, borderTop: '1.5px dashed rgba(28,20,16,0.35)', paddingTop: Math.round(9 * s), minHeight: Math.round(30 * s), fontSize: Math.max(12, Math.round(13 * s)), opacity: 0.92 }}>
          {until ? `Valid until ${until}` : null}
        </div>
        {shown ? (
          <span className="gv-pv-stamp" aria-hidden>
            <span className={`gv-pv-stamp-in${dropStamp ? ' drop' : ''}`} style={{ padding: `${Math.round(6 * s)}px ${Math.round(14 * s)}px` }}>
              <span style={{ fontSize: Math.max(14, Math.round(24 * s)) }}>{shown.word}</span>
              {shown.sub ? <span style={{ fontSize: Math.max(10, Math.round(12 * s)), letterSpacing: '.14em' }}>{shown.sub}</span> : null}
            </span>
          </span>
        ) : null}
      </div>
      <span aria-hidden style={{ position: 'absolute', top: '50%', left: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: notchBg, zIndex: 3 }} />
      <span aria-hidden style={{ position: 'absolute', top: '50%', right: -notch / 2, width: notch, height: notch, marginTop: -notch / 2, borderRadius: 9999, background: notchBg, zIndex: 3 }} />
    </div>
  );
}

/** The big voucher on a narrow column would be cropped: it steps down to the pop-up size. */
function useNarrow(ref: React.RefObject<HTMLDivElement | null>, active: boolean): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 470));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, active]);
  return narrow;
}

function termsHref(v: PrizeVoucher): string {
  return /munillion/i.test(v.title) ? '/terms/advent-calendar#competitive-munillion' : '/terms/advent-calendar';
}

function VoucherRow({ v, narrow, onUse }: { v: PrizeVoucher; narrow: boolean; onUse: () => void }) {
  const conf = v.conference?.name ?? 'your conference';
  const line = v.status === 'ready'
    ? 'Use it on your own delegate fee at a conference hosted on Gavelling. One use.'
    : v.status === 'requested'
    ? `Requested for ${conf}${v.requested_at ? ` on ${shortDate(v.requested_at)}` : ''}. We'll reply to you by email.`
    : v.status === 'used'
    ? `Used for ${conf}.`
    : `This voucher expired${v.expires_at ? ` on ${shortDate(v.expires_at)}` : ''}.`;
  return (
    <li className="gv-pv-item">
      <PrizeVoucherTicket v={v} size={narrow ? 'sm' : 'lg'} notchBg="#FFFFFF" />
      <div className="gv-pv-details">
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body + 1, fontWeight: 800, color: INK, overflowWrap: 'anywhere' }}>{v.title}</p>
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, lineHeight: 1.45, color: INK_SOFT }}>{line}</p>
        {v.status === 'ready' ? (
          <div className="gv-pv-bottom">
            <a className="gv-pv-link" href={termsHref(v)}>Voucher terms</a>
            <button type="button" className="gv-acct-btn" onClick={onUse}>
              <Ticket size={18} strokeWidth={1.5} aria-hidden />
              Use it
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export default function PrizeVouchers({ uid }: { uid: string | null }) {
  const [list, setList] = useState<{ uid: string; rows: PrizeVoucher[] } | null>(null);
  const [using, setUsing] = useState<PrizeVoucher | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const hasRows = !!list && list.uid === uid && list.rows.length > 0;
  const narrow = useNarrow(wrapRef, hasRows);

  const load = useCallback(() => {
    if (!uid) return;
    void fetchPrizeVouchers().then((rows) => setList({ uid, rows }), () => { /* nothing shows on a failed read */ });
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  const rows = list && list.uid === uid ? list.rows : [];
  if (!rows.length) return null;

  return (
    <RaisedCard>
      <CardHead title="Your Vouchers" />
      <div ref={wrapRef} className="gv-pv-wrap">
        <ul className="gv-pv-list">
          {rows.map((v) => <VoucherRow key={v.id} v={v} narrow={narrow} onUse={() => setUsing(v)} />)}
        </ul>
      </div>
      {using ? <UsePrizeVoucherPopup voucher={using} onClose={(sent) => { setUsing(null); if (sent) load(); }} /> : null}
    </RaisedCard>
  );
}
