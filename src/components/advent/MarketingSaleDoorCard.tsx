'use client';

// Gift 14 of the advent calendar (Christian, 6 Dec 2026): Marketing Days. From 06:00 UTC 14 Dec to 06:00 UTC
// 25 Dec every conference gets 75% off ONE marketing purchase in the Store (email packs, Instagram packs,
// spotlights and bundles); the database prices it (marketing_catalog, marketing_sale_live). This card tells
// organisers and sends them to the Store's Marketing tab through the Pick a Conference flow on /store
// (/store?pick=marketing). Design canvas "Advent Gifts 8 to 20", board Gift14. The composition on the left is
// plain HTML and CSS with box-shadows only: no filter, no drop-shadow and no float, so nothing is blurry.
// Never odds, limits or counts.
// Prompt 48: from 760 px wide the card IS the board: a fixed 1100 x 640 box at the board's exact sizes with
// its own "Back to the calendar", scaled as one piece to the space the dialog gives it (never scrolls).
// Phones keep the shared frame's stacked layout.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { GoldWord } from '@/components/BrandHeading';
import type { AdventDraw } from '@/lib/advent';
import { GIFT_FRAME_CSS, GiftCountdown, GiftFrame, TermsLine } from './giftCardFrame';

const GOLD = '#EED98A';
const WINE = '#9E2A2B';
const CREAM = '#FFF8EE';

const CSS = `
.gf14 .gf-visual{justify-content:center}
.gf14-comp{position:relative;width:440px;height:390px;flex:none}
.gf14-comp>div{position:absolute}
.gf14-shadow{box-shadow:0 14px 26px -8px rgba(0,0,0,.45)}
.gf14-ribbon{position:absolute;top:0;bottom:0;left:222px;width:20px;z-index:0;background:linear-gradient(90deg,#D9D0BE,#FFF8EE 45%,#FFFFFF 60%,#FFF8EE)}
.gf14-bow{position:absolute;left:178px;bottom:20px;z-index:0}
/* The board (760 px and wider): the host fills the stage, the 1100 x 640 box is scaled into it. */
.gf14-host{flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}
.gf14-fit{position:relative;flex:none}
.gf14-box{position:absolute;left:0;top:0;width:1100px;height:640px;box-sizing:border-box;border-radius:20px;overflow:hidden;padding:22px 30px 24px;display:flex;flex-direction:column;transform-origin:0 0;animation:gfEnter 200ms ease-out both}
.gf14-backpill{position:absolute;left:30px;top:22px;z-index:3;display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px;border:0;border-radius:12px;background:rgba(255,255,255,.1);color:#FFF8EE;font:700 14px var(--font-brand),Inter,sans-serif;cursor:pointer}
.gf14-backpill:hover{background:rgba(255,255,255,.18)}
.gf14-head{position:relative;z-index:1;flex:none;text-align:center;padding-top:30px}
.gf14-eyebrow{margin:0;font-size:8px;letter-spacing:1.5px}
.gf14-title{margin:6px 0 0;font-size:58px;font-weight:800;line-height:1.02;letter-spacing:-1px}
.gf14-grid{position:relative;z-index:1;flex:1 1 auto;min-height:0;display:grid;grid-template-columns:450px minmax(0,1fr);gap:40px;align-items:center}
.gf14-left{display:flex;align-items:center;justify-content:center}
.gf14-text{display:flex;flex-direction:column;gap:16px;max-width:450px;min-width:0}
.gf14-text .gf14-for{margin:0;font-size:8px;letter-spacing:1px}
.gf14-text h3{margin:0;font-size:34px;font-weight:800;line-height:1.1;text-wrap:wrap}
.gf14-box .gf-count-inline .av-px{font-size:8px;letter-spacing:1px}
.gf14-text .gf14-p{margin:0;font-size:17px;line-height:1.55}
.gf14-btns{display:flex;flex-wrap:nowrap;gap:12px}
.gf14-btns .gf-btn{height:52px;font-size:16px;white-space:nowrap}
@media (prefers-reduced-motion:reduce){.gf14-box{animation:none}}
@media (max-width:759px){
  .gf14-comp{transform:scale(.72);transform-origin:50% 0;margin-bottom:-110px}
  .gf14-ribbon{left:calc(50% - 10px);top:0}
  .gf14-bow{left:calc(50% - 54px);bottom:8px}
}
`;

function Tartan() {
  return (
    <>
      <span className="gf14-ribbon" />
      <svg className="gf14-bow" width="108" height="72" viewBox="0 0 120 80" aria-hidden>
        <path d="M60 40 C40 10, 8 8, 10 34 C12 56, 44 52, 60 40 Z" fill={CREAM} />
        <path d="M60 40 C80 10, 112 8, 110 34 C108 56, 76 52, 60 40 Z" fill={CREAM} />
        <path d="M60 40 C48 26, 24 22, 22 34 C22 44, 44 46, 60 40 Z" fill="#D9D0BE" opacity=".55" />
        <path d="M60 40 C72 26, 96 22, 98 34 C98 44, 76 46, 60 40 Z" fill="#D9D0BE" opacity=".55" />
        <path d="M54 44 L40 78 L50 72 L56 80 L60 46 Z" fill="#D9D0BE" />
        <path d="M66 44 L80 78 L70 72 L64 80 L60 46 Z" fill="#D9D0BE" />
        <rect x="50" y="30" width="20" height="20" rx="6" fill={CREAM} />
      </svg>
    </>
  );
}

function Composition() {
  return (
    <div className="gf14-comp" aria-hidden>
      {/* An Instagram post */}
      <div style={{ left: 20, top: 20, transform: 'rotate(-10deg)', zIndex: 1 }}>
        <div className="gf14-shadow" style={{ width: 150, height: 186, borderRadius: 14, background: '#FFFFFF', padding: 9, boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 7 }}>
            <span style={{ width: 18, height: 18, borderRadius: '50%', background: 'linear-gradient(135deg,#F7DF94,#C2413F)' }} />
            <span style={{ font: '800 9px var(--font-brand),Inter,sans-serif', color: '#1C1410' }}>gavelling</span>
          </div>
          <div style={{ height: 118, borderRadius: 8, background: 'linear-gradient(135deg,#2A5A3C,#123B26)', display: 'grid', placeItems: 'center', color: GOLD }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ font: '900 22px var(--font-brand),Inter,sans-serif', color: CREAM }}>YOUR MUN</div>
              <div className="av-px" style={{ fontSize: 7, letterSpacing: 1 }}>APPLY NOW</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 7, marginTop: 7 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1C1410" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1C1410" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-5A8 8 0 1 1 21 12z" /></svg>
          </div>
        </div>
      </div>
      {/* A red story */}
      <div style={{ left: 232, top: 6, transform: 'rotate(8deg)', zIndex: 2 }}>
        <div className="gf14-shadow" style={{ width: 108, height: 192, borderRadius: 14, background: 'linear-gradient(180deg,#C2413F,#9E2A2B 60%,#5A1516)', padding: 8, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', color: CREAM }}>
          <div style={{ height: 3, borderRadius: 2, background: 'rgba(255,248,238,.4)' }}><div style={{ width: '60%', height: '100%', background: CREAM, borderRadius: 2 }} /></div>
          <div style={{ margin: 'auto 0', textAlign: 'center' }}>
            <div className="av-px" style={{ fontSize: 7, letterSpacing: 1, color: GOLD }}>2 WEEKS LEFT</div>
            <div style={{ font: '900 18px/1.05 var(--font-brand),Inter,sans-serif', marginTop: 6 }}>Apply to your MUN</div>
          </div>
          <div style={{ height: 22, borderRadius: 8, background: CREAM, color: WINE, font: '800 9px/22px var(--font-brand),Inter,sans-serif', textAlign: 'center' }}>See more</div>
        </div>
      </div>
      {/* A cream email */}
      <div style={{ left: 236, top: 236, transform: 'rotate(5deg)', zIndex: 3 }}>
        <div className="gf14-shadow" style={{ width: 168, height: 118, borderRadius: 12, background: CREAM, padding: 12, boxSizing: 'border-box', color: '#1C1410' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#1B3828' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1B3828" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
            <span style={{ font: '800 10px var(--font-brand),Inter,sans-serif' }}>Thousands of MUNers</span>
          </div>
          <div style={{ font: '800 13px/1.2 var(--font-brand),Inter,sans-serif', marginTop: 9 }}>Applications are open</div>
          <div style={{ height: 5, width: '90%', borderRadius: 3, background: '#E6DCC4', marginTop: 8 }} />
          <div style={{ height: 5, width: '70%', borderRadius: 3, background: '#E6DCC4', marginTop: 5 }} />
        </div>
      </div>
      {/* The price tag */}
      <div style={{ left: 6, top: 238, zIndex: 5, transform: 'rotate(-8deg)' }}>
        <svg width="210" height="112" viewBox="0 0 210 112" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          <path d="M40 6 H198 a12 12 0 0 1 12 12 V106 a12 12 0 0 1 -12 12 H40 L0 62 Z" fill="rgba(0,0,0,.28)" />
          <path d="M40 0 H198 a12 12 0 0 1 12 12 V100 a12 12 0 0 1 -12 12 H40 L0 56 Z" fill={CREAM} />
          <circle cx="34" cy="56" r="9" fill="#1E5A3A" />
          <path d="M44 8 H194 a8 8 0 0 1 8 8 V96 a8 8 0 0 1 -8 8 H44" fill="none" stroke={WINE} strokeWidth="1.5" strokeDasharray="5 4" opacity=".6" />
        </svg>
        <div style={{ position: 'relative', width: 210, height: 112, paddingLeft: 58, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'center', color: WINE }}>
          <div style={{ font: '900 52px/0.9 var(--font-brand),Inter,sans-serif', letterSpacing: -1 }}>75%</div>
          <div className="av-px" style={{ fontSize: 8, letterSpacing: 1, marginTop: 6 }}>OFF MARKETING</div>
        </div>
      </div>
    </div>
  );
}

const BOARD_W = 1100;
const BOARD_H = 640;
const TARTAN = 'repeating-linear-gradient(0deg,rgba(238,217,138,.13) 0 4px,transparent 4px 34px),repeating-linear-gradient(90deg,rgba(158,42,43,.32) 0 9px,transparent 9px 34px),radial-gradient(85% 75% at 28% 45%,#25704A 0%,#1E5A3A 50%,#123B26 100%)';
const BODY = 'Email thousands of MUNers, highlight your conference on our Instagram and get highlighted on Gavelling. Every pack and bundle is 75% off.';

/**
 * The board's scale: the space the dialog gives the card (its host, never the window) over 1100 x 640.
 * It reads clientWidth / clientHeight, the layout size: the dialog zooms in when it opens, and
 * getBoundingClientRect would catch that transform mid-animation (about a third of the size), which a
 * ResizeObserver never corrects because a transform is not a resize.
 */
function useBoardScale() {
  const [s, setS] = useState(1);
  const ro = useRef<ResizeObserver | null>(null);
  const hostRef = useCallback((host: HTMLDivElement | null) => {
    ro.current?.disconnect();
    ro.current = null;
    if (!host) return;
    const measure = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width <= 0 || height <= 0) return;
      const next = Math.min(1, width / BOARD_W, height / BOARD_H);
      setS((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    ro.current = new ResizeObserver(measure);
    ro.current.observe(host);
  }, []);
  useEffect(() => () => { ro.current?.disconnect(); }, []);
  return { s, hostRef };
}

export default function MarketingSaleDoorCard({ draw, onClose, onBack }: { draw: AdventDraw; onClose: () => void; onBack: () => void }) {
  const router = useRouter();
  const w = draw.window ?? { startsAt: '2026-12-14T06:00:00Z', endsAt: '2027-01-01T06:00:00Z' };
  const [narrow, setNarrow] = useState(false);
  const { s, hostRef } = useBoardScale();
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 759px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  /** Close the calendar first, then the Pick a Conference flow on /store opens on the Marketing tab. */
  const seePacks = () => {
    onClose();
    router.push('/store?pick=marketing');
  };
  const gold = { background: GOLD, color: '#2A2205', boxShadow: '0 4px 0 #B9A24B' };
  const ring = { color: CREAM, boxShadow: 'inset 0 0 0 2px rgba(255,248,238,.55)' };
  const buttons = (
    <>
      <button type="button" className="gf-btn" onClick={seePacks} style={gold}>
        <ArrowRight size={18} strokeWidth={1.8} aria-hidden />
        See marketing packs
      </button>
      <Link className="gf-btn ghost" href="/store" onClick={onClose} style={ring}>Visit the Store</Link>
    </>
  );

  if (!narrow) {
    return (
      <>
        <style>{GIFT_FRAME_CSS}</style>
        <style>{CSS}</style>
        <div className="gf14-host" ref={hostRef}>
          <div className="gf14-fit" style={{ width: BOARD_W * s, height: BOARD_H * s }}>
            <div className="gf14-box" style={{ background: TARTAN, color: CREAM, transform: `scale(${s})` }}>
              <Tartan />
              <button type="button" className="gf14-backpill" onClick={onBack}>
                <ArrowLeft size={18} strokeWidth={1.75} aria-hidden />
                Back to the calendar
              </button>
              <div className="gf14-head">
                <p className="av-px gf14-eyebrow" style={{ color: GOLD }}>GIFT 14 · MARKETING DAYS</p>
                <h2 className="gf14-title" style={{ color: CREAM }}>Marketing at <GoldWord tone="dark" style={{ color: GOLD }}>75% Off</GoldWord></h2>
              </div>
              <div className="gf14-grid">
                <div className="gf14-left"><Composition /></div>
                <div className="gf14-text">
                  <p className="av-px gf14-for" style={{ color: GOLD }}>FOR ORGANISERS</p>
                  <h3>Every marketing pack, 75% off</h3>
                  <p className="gf14-p" style={{ color: '#D3E6D9' }}>{BODY}</p>
                  <GiftCountdown layout="inline" window={w} accent={GOLD} box="rgba(0,0,0,.22)" ring="rgba(238,217,138,.35)" ink={CREAM} />
                  <div className="gf14-btns">{buttons}</div>
                  <p className="gf-small" style={{ color: '#B7CFBF' }}>One order per conference, everything in it 75% off, until 31 December.</p>
                  <TermsLine id="marketing-days" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{CSS}</style>
      <GiftFrame
        background={TARTAN}
        ink={CREAM}
        eyebrow="GIFT 14 · MARKETING DAYS"
        eyebrowColor={GOLD}
        title="Marketing at"
        accent="75% Off"
        accentColor={GOLD}
        deco={<Tartan />}
        className="gf14"
        cols={{ visual: 450, text: 450 }}
        visual={<Composition />}
        panelStyle={{ background: '#1E5A3A' }}
      >
        <p className="av-px" style={{ color: GOLD }}>FOR ORGANISERS</p>
        <h3 className="gf-h">Every marketing pack, 75% off</h3>
        <p className="gf-p" style={{ color: '#D3E6D9' }}>{BODY}</p>
        <GiftCountdown window={w} accent={GOLD} box="rgba(0,0,0,.22)" ring="rgba(238,217,138,.35)" ink={CREAM} />
        <div className="gf-btns">{buttons}</div>
        <p className="gf-small" style={{ color: '#B7CFBF' }}>One order per conference, everything in it 75% off, until 31 December.</p>
        <TermsLine id="marketing-days" />
      </GiftFrame>
    </>
  );
}
