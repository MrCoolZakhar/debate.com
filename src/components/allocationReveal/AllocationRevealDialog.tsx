'use client';

/**
 * AllocationRevealDialog: "You Are Spain", presentational. Version B of the
 * owner's design board (29 Nov 2026, https://claude.ai/artifact/KdARcr1YH3tQPsYWZYT3Df):
 * the conference's own colours and banner, its logo and name on the banner,
 * the seat's round flag (or crest, or otter) landing over the banner's edge
 * with a burst of drawn marks, the committee as its emblem with the acronym
 * big and the full name beneath, the position paper deadline and the study
 * guide when they apply, one button in the conference colour and "Later".
 *
 * `AllocationRevealGate` decides WHEN it shows and what closing it means.
 * Lazy-loaded by the gate, so none of this is in the shared bundle.
 */

import { useEffect, useRef } from 'react';
import Link from '@/app/conferences/IntentLink';
import { ArrowRight, BookOpen, FileText, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { CircleFlag, SeatCircleFlag } from '@/components/CircleFlag';
import { GoldWord } from '@/components/BrandHeading';
import { Emblem, committeeNames } from '@/components/liveRooms/LiveRoomsDialog';
import { useScrollLock } from '@/hooks/useScrollLock';
import { getCircleFlagUrl } from '@/lib/countries';
import { matchPresetEmblem } from '@/lib/presetNames';
import { themeCssVars } from '@/lib/theme';
import { conferenceImageSrc } from '@/lib/listingImage';
import { DATES_TO_BE_DECIDED, formatConferenceDates, hasNoDates } from '@/lib/conferenceDates';
import type { AllocationReveal } from '@/lib/allocationReveal';

export const REVEAL_ATTR = 'data-allocation-reveal';

const FONT = 'var(--font-brand), sans-serif';
const INK = '#1C1410';
const INK_SOFT = '#5C4E40';
const DEFAULT_EMBLEM = '/logos/un.svg';

const dueFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** The burst: short strokes and dots around the disc, upper half only so none crosses the title. */
function Burst() {
  const marks: React.ReactNode[] = [];
  const colours = ['var(--gv-accent)', 'var(--gv-main-light)', 'var(--gv-accent-light)', 'var(--gv-main-mid)'];
  const n = 22;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (i % 2 ? 0.18 : 0);
    if (Math.sin(a) > 0.2) continue;
    const long = i % 3 === 0;
    const r1 = 86 + (long ? 8 : 0);
    const r2 = 104 + (long ? 12 : 0);
    const x1 = 120 + r1 * Math.cos(a);
    const y1 = 120 + r1 * Math.sin(a);
    const x2 = 120 + r2 * Math.cos(a);
    const y2 = 120 + r2 * Math.sin(a);
    const c = colours[i % colours.length];
    marks.push(i % 4 === 1
      ? <circle key={i} className="arv-mark" style={{ ['--i' as string]: i }} cx={x2} cy={y2} r={3.2} fill={c} />
      : <line key={i} className="arv-mark" style={{ ['--i' as string]: i }} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={3.2} strokeLinecap="round" />);
  }
  return <svg className="arv-burst" viewBox="0 0 240 240" aria-hidden>{marks}</svg>;
}

function SeatDisc({ seat, size }: { seat: AllocationReveal['seat']; size: number }) {
  const common = { size, loading: 'eager' as const, ring: false, label: seat.name };
  if (seat.crestUrl) return <CircleFlag {...common} logoUrl={seat.crestUrl} />;
  if (seat.code && getCircleFlagUrl(seat.code)) return <CircleFlag {...common} code={seat.code} />;
  // Not a country: a character or a custom seat wears its otter (SeatCircleFlag).
  return <SeatCircleFlag size={size} loading="eager" ring={false} country={seat.name} />;
}

export default function AllocationRevealDialog({ reveal, onOpen, onClose }: {
  reveal: AllocationReveal;
  /** "Open your role page" was pressed (the link navigates by itself). */
  onOpen: () => void;
  /** The X, Later, Escape or the backdrop. */
  onClose: () => void;
}) {
  useScrollLock(true);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  // Focus: the main action on open, Tab stays inside, Escape = Later, focus back on close.
  const panelRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => primaryRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const f = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button, a[href]'));
      if (f.length === 0) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  const { conference: conf, committee, seat, paper } = reveal;
  const banner = conferenceImageSrc({ slug: conf.slug, listed_by: conf.listedBy }, 'banner', conf.bannerUrl);
  const logo = conferenceImageSrc({ slug: conf.slug, listed_by: conf.listedBy }, 'logo', conf.logoUrl);
  const dates = hasNoDates({ dates_tbd: conf.datesTbd, start_date: conf.startDate })
    ? DATES_TO_BE_DECIDED
    : formatConferenceDates(conf.startDate, conf.endDate);
  const names = committeeNames(committee.name, committee.abbreviation);
  const emblem = committee.logoUrl || matchPresetEmblem(committee.name, committee.abbreviation) || DEFAULT_EMBLEM;
  const seatLen = seat.name.length;
  const titleSize = seatLen > 30 ? 'arv-title-sm' : seatLen > 16 ? 'arv-title-md' : '';
  const facts = [
    paper && { key: 'paper', icon: FileText, title: paper.label, line: `Due ${dueFormat.format(new Date(paper.dueAt))}` },
    reveal.studyGuide && { key: 'guide', icon: BookOpen, title: 'Study guide', line: 'Ready to read' },
  ].filter(Boolean) as { key: string; icon: typeof FileText; title: string; line: string }[];

  return (
    <Portal>
      <div {...{ [REVEAL_ATTR]: '' }} className="arv-root" style={{ ...themeCssVars(conf.theme), fontFamily: FONT }}>
        <style>{CSS}</style>
        <div className="arv-backdrop" onClick={onClose} aria-hidden />
        <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="arv-title" className="arv-panel">
          <div className="arv-banner">
            {banner ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={banner} alt="" className="arv-banner-img" />
            ) : null}
            <div className="arv-scrim" aria-hidden />
            <div className="arv-conf">
              <Emblem src={logo} label={conf.name} size={40} style={{ boxShadow: '0 0 0 2px rgba(255,255,255,0.9)' }} />
              <span className="min-w-0">
                <span className="arv-conf-name">{conf.name}</span>
                <span className="arv-conf-dates">{dates}</span>
              </span>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="arv-x focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <X size={18} strokeWidth={2} aria-hidden />
            </button>
          </div>

          <div className="arv-flag" aria-hidden>
            <Burst />
            <span className="arv-disc"><SeatDisc seat={seat} size={128} /></span>
          </div>

          <div className="arv-body">
            <h2 id="arv-title" className={`arv-title ${titleSize}`}>
              You Are <GoldWord style={{ color: 'var(--gv-accent)' }}>{seat.name}</GoldWord>
            </h2>
            <div className="arv-comm">
              <Emblem src={emblem} label={names.primary} size={40} />
              <span className="arv-comm-txt">
                <span className="arv-comm-short">{names.primary}</span>
                {names.secondary && <span className="arv-comm-full">{names.secondary}</span>}
              </span>
            </div>
            {facts.length > 0 && (
              <div className={`arv-facts${facts.length === 1 ? ' one' : ''}`}>
                {facts.map(({ key, icon: Icon, title, line }) => (
                  <div key={key}>
                    <Icon size={20} strokeWidth={1.5} aria-hidden style={{ color: 'var(--gv-main)', flexShrink: 0 }} />
                    <span className="min-w-0">
                      <span className="arv-fact-title">{title}</span>
                      <span className="arv-fact-line">{line}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <Link ref={primaryRef} href={reveal.roleHref} onClick={onOpen} className="arv-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
              <ArrowRight size={18} strokeWidth={1.8} aria-hidden />
              <span>Open your role page</span>
            </Link>
            <button type="button" onClick={onClose} className="arv-later focus:outline-none focus-visible:underline">
              Later
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}

const CSS = `
.arv-root{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;padding:16px;color:${INK}}
.arv-backdrop{position:absolute;inset:0;background:rgba(16,30,22,0.46);animation:arvFade 200ms ease both}
.arv-panel{position:relative;width:100%;max-width:520px;max-height:calc(100dvh - 32px);overflow-y:auto;overflow-x:hidden;background:#FFFFFF;border-radius:28px;
  box-shadow:0 0 0 1px rgba(16,30,22,0.08),0 30px 80px rgba(16,30,22,0.38);animation:arvPop 260ms cubic-bezier(0.32,0.72,0,1) both;overscroll-behavior:contain}
.arv-banner{position:relative;height:170px;overflow:hidden;background:linear-gradient(135deg,var(--gv-main-mid) 0%,var(--gv-main-dark) 100%)}
.arv-banner-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.arv-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,16,12,0.55) 0%,rgba(10,16,12,0.12) 55%,rgba(10,16,12,0) 100%)}
.arv-conf{position:absolute;left:20px;top:18px;right:72px;display:flex;align-items:center;gap:11px;color:#fff}
.arv-conf-name{display:block;font-size:15px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
.arv-conf-dates{display:block;font-size:12.5px;font-weight:500;opacity:.88}
.arv-x{position:absolute;top:14px;right:14px;width:40px;height:40px;border-radius:999px;display:flex;align-items:center;justify-content:center;color:#fff;background:rgba(255,255,255,0.16);transition:background-color 150ms ease}
.arv-x:hover{background:rgba(255,255,255,0.26)}
.arv-flag{position:absolute;left:50%;top:170px;width:240px;height:240px;margin:-120px 0 0 -120px;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2}
.arv-burst{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.arv-disc{position:relative;display:inline-flex;border-radius:999px;box-shadow:0 0 0 5px #fff,0 0 0 7px var(--gv-accent),0 16px 36px rgba(16,30,22,0.32);
  animation:arvLand 760ms cubic-bezier(.34,1.56,.64,1) 200ms both}
.arv-mark{transform-box:view-box;transform-origin:120px 120px;animation:arvMark 620ms cubic-bezier(.22,1,.36,1) calc(520ms + var(--i) * 22ms) both}
.arv-body{padding:90px 30px 20px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px}
.arv-title{margin:0;font-size:36px;font-weight:800;line-height:1.1;letter-spacing:-0.015em;text-wrap:balance;overflow-wrap:anywhere;animation:arvUp 520ms cubic-bezier(.22,1,.36,1) 640ms both}
.arv-title.arv-title-md{font-size:30px}
.arv-title.arv-title-sm{font-size:25px}
.arv-comm{display:flex;align-items:center;gap:12px;text-align:left;max-width:100%}
.arv-comm-txt{display:flex;flex-direction:column;min-width:0}
.arv-comm-short{font-size:21px;font-weight:900;line-height:1.1;overflow-wrap:anywhere}
.arv-comm-full{font-size:13.5px;color:${INK_SOFT};line-height:1.3;overflow-wrap:anywhere}
.arv-facts{width:100%;display:grid;grid-template-columns:1fr 1fr;margin-top:4px;border-top:1px solid rgba(16,30,22,0.10);border-bottom:1px solid rgba(16,30,22,0.10)}
.arv-facts.one{grid-template-columns:1fr}
.arv-facts>div{display:flex;align-items:center;gap:11px;padding:14px 10px;text-align:left;min-width:0}
.arv-facts.one>div{justify-content:center}
.arv-facts>div+div{border-left:1px solid rgba(16,30,22,0.10)}
.arv-fact-title{display:block;font-size:14.5px;font-weight:700;overflow-wrap:anywhere}
.arv-fact-line{display:block;font-size:13px;color:${INK_SOFT}}
.arv-primary{width:100%;margin-top:6px;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 20px;border-radius:16px;
  background:var(--gv-main);color:var(--gv-on-main);font-weight:700;font-size:16px;text-decoration:none;
  box-shadow:0 1px 0 rgba(255,255,255,0.14) inset,0 8px 20px color-mix(in srgb,var(--gv-main) 32%,transparent);transition:transform 120ms ease,filter 150ms ease}
.arv-primary:hover{filter:brightness(1.08)}
.arv-primary:active{transform:scale(0.97)}
.arv-later{min-height:44px;padding:0 16px;margin-top:-6px;font-weight:700;font-size:15px;color:${INK_SOFT};background:none;border:0;border-radius:12px;cursor:pointer}
.arv-later:hover{color:${INK}}
@keyframes arvFade{from{opacity:0}to{opacity:1}}
@keyframes arvPop{from{opacity:0;transform:translateY(12px) scale(0.97)}to{opacity:1;transform:none}}
@keyframes arvSheet{from{transform:translateY(100%)}to{transform:none}}
@keyframes arvLand{from{opacity:0;transform:scale(.35) rotate(-24deg)}to{opacity:1;transform:none}}
@keyframes arvMark{from{opacity:0;transform:scale(.55)}to{opacity:1;transform:none}}
@keyframes arvUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (max-width:559px){
  .arv-root{align-items:flex-end;padding:0}
  .arv-panel{max-width:none;border-radius:28px 28px 0 0;max-height:calc(100dvh - 24px);animation:arvSheet 300ms cubic-bezier(0.32,0.72,0,1) both}
  .arv-banner{height:190px}
  .arv-flag{top:190px}
  .arv-body{padding:88px 20px calc(24px + env(safe-area-inset-bottom))}
  .arv-title{font-size:33px}
  .arv-facts>div{padding:14px 6px;gap:9px}
}
@media (prefers-reduced-motion:reduce){
  .arv-backdrop,.arv-panel{animation:arvFade 1ms both}
  .arv-disc,.arv-mark,.arv-title{animation:none}
  .arv-primary{transition:none}
}
`;
