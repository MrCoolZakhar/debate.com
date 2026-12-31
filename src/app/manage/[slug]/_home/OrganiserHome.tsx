'use client';

// The organiser's dashboard once set-up is done (Peter, 22 Dec 2026, Round 4;
// https://claude.ai/artifact/EmtkBNZBxcg9p4iJTXCuFV#page-r4).
//
//   ┌ the road: days to go, fee rises, applications closing, the first day ┐
//   ├ Delegates Coming ─┬ every Committee, emptiest first ┬ Your Page ─────┤
//   └ Just Now ─┬ Applications ─┬ Where They Come From ──┴ Fill the Spots ┘
//
// The main number is the places PAID FOR (his word: "that's the most important
// one in terms of money"); the second is who still needs an allocation. The
// words "seat" and "seats" are never used. Everything comes in as props, so a
// picture of it can be made from made-up data; it reads and writes nothing.

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { CalendarCheck2, Camera, DoorClosed, Eye, Gavel, GraduationCap, MessageCircle, Search, Ticket } from 'lucide-react';
import { GavelIcon } from '@/components/GavelIcon';
import CrispButton from '@/components/CrispButton';
import { useFitGrid } from '../useFitGrid';
import VerifiedCheck from '@/components/VerifiedCheck';
import { LogoDisc } from '@/components/LogoDisc';
import { SOURCE_COLOR, TrafficDialog, last30, fmtPct } from '@/components/conferences/TrafficSourcesCard';
import { TRAFFIC_SOURCE_LABEL } from '@/lib/trafficSource';
import { ActivityDialog, ActivityRow, type ActivityEvent } from './activity';
import { spread, type HomeCommittee, type HomePlaces, type Milestone, type SeriesPoint } from './homeModel';
import type { HomeOffer, Loaded } from './useHomeData';
import type { TrafficSummary } from '@/components/conferences/TrafficSourcesCard';

const fmt = (n: number) => n.toLocaleString('en-GB');
const PAID = '#1B3828', COMING = '#8FB89F', FREE = '#E5DCC8';

export const HOME_CSS = `
.oh{--ink:#1C1410;--soft:#5C5248;--gold:#8A6614;display:flex;flex-direction:column;gap:12px;flex:1;min-height:0;font-family:var(--font-brand),sans-serif;color:var(--ink)}
.oh a{color:inherit}
.oh-card{background:#fff;border-radius:20px;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);padding:18px 22px;min-width:0;display:flex;flex-direction:column}
.oh-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex:none}
.oh-h h2{margin:0;font-size:18px;font-weight:800;letter-spacing:-.015em;line-height:1.2}
.oh-link{font:700 14.5px var(--font-brand),sans-serif;color:var(--ink);background:none;border:0;padding:0 0 1px;cursor:pointer;text-decoration:none;box-shadow:0 2px 0 var(--ink);white-space:nowrap;transition:opacity .15s}
.oh-link:hover{opacity:.65}
.oh-link:focus,.oh-cm:focus,.oh-of:focus,.oh-fig:focus{outline:none}
.oh-link:focus-visible,.oh-cm:focus-visible,.oh-of:focus-visible,.oh-fig:focus-visible{outline:2px solid #B6871F;outline-offset:4px;border-radius:6px}
.oh-go{position:relative;cursor:pointer;transition:box-shadow .16s,transform .16s}
.oh-go:hover{box-shadow:0 2px 4px rgba(60,44,20,.12),0 18px 34px -14px rgba(60,44,20,.4);transform:translateY(-1px)}
.oh-go .oh-link:first-of-type:after{content:"";position:absolute;inset:0;border-radius:20px}
.oh-go a.oh-fig{position:relative;z-index:1}
.oh-row1,.oh-row2{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}

.oh-road{flex-direction:row;align-items:center;gap:30px;padding:12px 30px 12px 24px;flex:none}
.oh-days{flex:none}
.oh-days b{display:block;font-size:46px;font-weight:800;letter-spacing:-.05em;line-height:.95;color:#1B3828;font-variant-numeric:tabular-nums}
.oh-days span{font-size:14px;color:var(--soft);font-weight:500}
.oh-line{position:relative;flex:1;height:92px;margin:0 52px 0 40px}
.oh-line:before{content:"";position:absolute;left:0;right:0;top:36px;height:3px;background:repeating-linear-gradient(90deg,#CFC6AF 0 9px,transparent 9px 17px)}
.oh-mk{position:absolute;top:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;text-align:center;width:max-content;max-width:170px}
.oh-mk .d{font-size:13px;font-weight:700;color:var(--gold);line-height:16px;height:16px}
.oh-mk .i{width:40px;height:40px;border-radius:50%;background:#F0EADB;color:#4A4035;display:grid;place-items:center;margin:2px 0 3px;box-shadow:0 0 0 5px #fff}
.oh-mk .i.day{background:#1B3828;color:#EED98A}
.oh-mk .i.plain{background:none}
.oh-mk .l{font-size:13px;font-weight:700;line-height:1.25}
.oh-mk .n{font-size:12.5px;font-weight:700;color:var(--gold);line-height:1.25}

.oh-arc{display:block;width:100%;max-width:350px;margin:8px auto 0;flex:1 1 0;min-height:110px;font-family:var(--font-brand),sans-serif;font-variant-numeric:tabular-nums}
.oh-figs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;flex:none;padding-top:12px}
.oh-fig{text-decoration:none;display:block;border-radius:6px}
.oh-fig i{display:block;width:26px;height:5px;border-radius:3px;margin-bottom:7px}
.oh-fig b{display:block;font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1.05;font-variant-numeric:tabular-nums}
.oh-fig span{font-size:14px;color:var(--soft);line-height:1.25;display:block;margin-top:2px}
a.oh-fig span{color:var(--ink);font-weight:600;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px}
.oh-also{display:flex;align-items:center;flex-wrap:wrap;gap:4px 18px;font-size:14px;color:var(--soft);margin-top:14px}
.oh-also span{display:inline-flex;align-items:center;gap:6px}
.oh-also svg{color:var(--gold)}
.oh-also b{color:var(--ink);font-weight:800}

.oh-cms{display:grid;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:10px 2px;margin:12px -10px -6px;padding:2px 0 16px;align-content:start;flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(#000 calc(100% - 18px),transparent);mask-image:linear-gradient(#000 calc(100% - 18px),transparent)}
.oh-cm{display:flex;flex-direction:column;align-items:center;text-align:center;text-decoration:none;border-radius:12px;padding:0 1px}
.oh-cm .r{position:relative;width:56px;height:56px;transition:transform .15s}
.oh-cm:hover .r{transform:translateY(-2px)}
.oh-cm .r>svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.oh-cm .r img{position:absolute;inset:9px;width:38px;height:38px;object-fit:contain}
.oh-cms.few{grid-template-columns:repeat(auto-fit,minmax(118px,1fr));align-content:space-evenly;gap:18px 8px;margin:8px 0 0;padding:0;-webkit-mask-image:none;mask-image:none}
.oh-cms.few .r{width:104px;height:104px}.oh-cms.few .r img{inset:16px;width:72px;height:72px}.oh-cms.few b{font-size:16px;margin-top:9px}.oh-cms.few small{font-size:14.5px}
.oh-cm b{font-size:13px;font-weight:700;line-height:1.2;margin-top:5px;overflow-wrap:anywhere}
.oh-cm small{font-size:12.5px;color:var(--soft);line-height:1.3;font-variant-numeric:tabular-nums}
.oh-cms.fit{margin:10px -8px -6px;padding:0;gap:0;align-items:start;align-content:space-evenly;overflow:hidden;-webkit-mask-image:none;mask-image:none}
.oh .oh-cms.fit .r{width:var(--s);height:var(--s)}.oh .oh-cms.fit .r img{inset:16%;width:68%;height:68%}.oh .oh-cms.fit b{font-size:var(--f);margin-top:5px}.oh .oh-cms.fit small{font-size:calc(var(--f) - .5px)}
.oh-cm small.full{color:var(--gold);font-weight:700}

.oh-ph{position:relative;flex:1;min-height:200px;overflow:hidden;margin:12px -6px -18px}

/* Only whole rows show: what does not fit wraps into a second column outside the card. */
.oh-feed{list-style:none;margin:8px 0 0;padding:0;flex:1 1 0;min-height:0;display:flex;flex-flow:column wrap;overflow:hidden}.oh-feed>li{width:100%;flex:none;box-sizing:border-box}
.oh-none{font-size:14.5px;line-height:1.5;color:var(--soft);margin:10px 0 0}

.oh-week{display:flex;align-items:baseline;gap:10px;margin-top:6px;flex:none}
.oh-week b{font-size:46px;font-weight:800;letter-spacing:-.05em;line-height:1;color:#1B3828;font-variant-numeric:tabular-nums}
.oh-week span{font-size:15px;color:var(--soft)}
.oh-plot{flex:1;min-height:70px;margin:10px 0 10px;position:relative;touch-action:pan-y}
.oh-plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.oh-key{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--soft);flex:none}
.oh-key span{display:inline-flex;align-items:center;gap:7px}
.oh-key b{color:var(--ink);font-weight:800;font-variant-numeric:tabular-nums}
.oh-key i{width:14px;height:4px;border-radius:2px}

.oh-novis{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;min-height:150px}
.oh-novis>span{display:flex}.oh-novis i{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;color:#fff;box-shadow:0 0 0 4px #fff,0 8px 16px -8px rgba(60,44,20,.5);margin-inline-start:-9px}.oh-novis>span i:first-child{margin-inline-start:0}
.oh-novis b{font-size:19px;font-weight:800;letter-spacing:-.015em}
.oh-from{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 30px;flex:1;min-height:0;align-items:center}
.oh-from .big{font-size:46px;font-weight:800;letter-spacing:-.05em;line-height:1;color:#1B3828}
.oh-from .two{display:flex;gap:22px;margin-top:14px}
.oh-from .two b{display:block;font-size:20px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.oh-from .s{font-size:14px;color:var(--soft);line-height:1.3}
.oh-src{display:flex;flex-direction:column;gap:9px;min-width:0}
.oh-src>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;font-size:14px;font-weight:600}
.oh-src>div>span:nth-child(2){font-weight:800;font-variant-numeric:tabular-nums}
.oh-src .t{grid-column:1/3;height:8px;border-radius:4px;background:#EFE8D8;overflow:hidden}
.oh-src .t i{display:block;height:100%;border-radius:4px}

.oh-card.oh-fill{background:#F7E9B8}.oh-fill .oh-of em{color:#6E500C}.oh-fill .oh-of s{color:#6B5F4A}
.oh-ofs{display:flex;flex-direction:column;justify-content:space-around;flex:1;gap:4px;margin-top:8px;min-height:0}
.oh-of{display:flex;align-items:center;gap:11px;text-decoration:none;border-radius:12px;padding:3px 0;transition:opacity .15s}
.oh-of:hover{opacity:.75}
.oh-of img{width:44px;height:44px;border-radius:10px;object-fit:cover;flex:none}
.oh-of b{display:block;font-size:14.5px;font-weight:700;line-height:1.2;overflow-wrap:anywhere}
.oh-of em{font-style:normal;font-size:13px;font-weight:700;color:var(--gold);display:block;margin-top:2px;font-variant-numeric:tabular-nums}
.oh-of s{font-weight:500;color:var(--soft);margin-inline-start:5px}
.oh-bone{border-radius:10px;background:#F0EADB;animation:oh-pulse 1.4s ease-in-out infinite}
@keyframes oh-pulse{50%{opacity:.5}}

@media (min-width:700px) and (max-width:1099px){
  .oh-row1{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)}
  .oh-row2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .oh-page{display:none}
}
@media (min-width:1100px){
  .oh-row1{grid-template-columns:minmax(0,400fr) minmax(0,640fr) minmax(220px,264fr);flex:1.24;min-height:0}
  .oh-row2{grid-template-columns:minmax(0,372fr) minmax(0,296fr) minmax(0,390fr) minmax(224px,246fr);flex:1;min-height:0}
  .oh-row1>.oh-card,.oh-row2>.oh-card{min-height:0;overflow:hidden}
}
@media (max-width:1099px){.oh-feed{flex:none;height:320px}.oh-cms{max-height:none;overflow:visible}.oh-plot{min-height:150px}}
@media (max-width:699px){
  .oh-page{display:none}
  .oh-road{flex-direction:column;align-items:stretch;gap:14px;padding:18px 20px}
  .oh-days{display:flex;align-items:baseline;gap:8px}
  .oh-line{height:auto;margin:0;display:flex;flex-direction:column;gap:12px}
  .oh-line:before{display:none}
  .oh-mk{position:static;transform:none;display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:0 12px;width:100%;max-width:none;text-align:start;align-items:center}
  .oh-mk .i{grid-column:1;grid-row:1/3;margin:0;box-shadow:none}
  .oh-mk .d{grid-column:3;grid-row:1/3;font-size:14px;align-self:center}
  .oh-mk .l{grid-column:2;grid-row:1/3;font-size:15px;align-self:center}
  .oh-mk .n{grid-column:2;grid-row:2;font-size:13.5px}
  .oh-mk:has(.n) .l{grid-row:1}
  .oh-card{padding:18px 18px}
  .oh-arc{min-height:158px}.oh-from{margin-top:12px;gap:6px 22px}
}
@media (min-width:1100px) and (max-width:1380px),(min-width:1100px) and (max-height:839px){
  .oh-row1{flex:1.34}
  .oh-card{padding:16px 18px}
  .oh-road{padding:10px 28px 10px 22px}
  .oh-cm .r{width:48px;height:48px}.oh-cm .r img{inset:8px;width:32px;height:32px}.oh-cm b{font-size:12.5px;margin-top:4px}.oh-cm small{font-size:12px}
  .oh-cms:not(.few){gap:8px 0;margin-top:10px;grid-template-columns:repeat(auto-fill,minmax(66px,1fr))}
  .oh-cms.few .r{width:84px;height:84px}.oh-cms.few .r img{inset:13px;width:58px;height:58px}.oh-cms.few b{font-size:15px}.oh-cms.few small{font-size:13.5px}
  .oh-fig b{font-size:22px}.oh-fig span{font-size:13.5px}.oh-fig i{margin-bottom:5px}
  .oh-also{font-size:13px;gap:4px 12px;margin-top:9px}.oh-also span{gap:4px}.oh-also svg{width:15px}
  .oh-key{font-size:13px;gap:6px}.oh-key span{gap:5px}.oh-key i{width:9px}
  .oh-ofs{gap:0;margin-top:4px}.oh-of{gap:9px;padding:1px 0}.oh-of img{width:34px;height:34px}.oh-of b{font-size:13px;line-height:1.15}.oh-of em{font-size:12.5px;margin-top:0;line-height:1.2}
  .oh-src{gap:7px}.oh-src>div:nth-child(5){display:none}.oh-from{gap:6px 22px}.oh-from .big,.oh-week b{font-size:40px}
}
@media (min-width:1600px) and (min-height:940px){
  .oh-arc{max-width:470px}.oh-ph{margin-inline:0}
  .oh-cms:not(.few){grid-template-columns:repeat(auto-fill,minmax(94px,1fr));gap:18px 4px}
  .oh-cms:not(.few) .r{width:78px;height:78px}.oh-cms:not(.few) .r img{inset:13px;width:52px;height:52px}.oh-cms:not(.few) b{font-size:14.5px}.oh-cms:not(.few) small{font-size:13.5px}
  .oh-fig b{font-size:30px}.oh-fig span{font-size:15px}
  .oh-of img{width:58px;height:58px}.oh-of b{font-size:16px}.oh-of em{font-size:14px}
  .oh-src{gap:14px}.oh-src>div{font-size:15px}.oh-src .t{height:10px}.oh-from .big{font-size:54px}
}
@media (max-height:779px) and (min-width:1100px){
  .oh{gap:10px}.oh-card{padding:14px 18px}.oh-line{height:86px}.oh-road{padding:8px 26px 8px 20px}
  .oh-also{margin-top:8px}.oh-figs{padding-top:6px}.oh-of img{width:34px;height:34px}
}
@media (prefers-reduced-motion:reduce){.oh *{animation:none!important;transition:none!important}}
`;

export interface HomeProps {
  slug: string;
  name: string;
  logoUrl: string | null;
  isVerified: boolean;
  days: number | null;
  marks: Milestone[];
  /** Shown in place of the road (the set-up bar, while the checkmark still waits for something). */
  lead?: ReactNode;
  places: HomePlaces | null;
  also: { chairs: number; advisors: number; observers: number };
  committees: HomeCommittee[];
  /** False until the allocations are counted: rings are drawn empty, no numbers. */
  committeesReady: boolean;
  events: ActivityEvent[] | null;
  now: number;
  week: number;
  series: SeriesPoint[];
  traffic: Loaded<TrafficSummary>;
  offers: Loaded<HomeOffer[]>;
  phone: ReactNode;
  /** null while the page is private: nothing to share yet. */
  onShare: (() => void) | null;
}

const MARK_ICON = { opens: CalendarCheck2, fee: Ticket, close: DoorClosed, day: Gavel } as const;

function Road({ days, marks, logoUrl, name, isVerified }: { days: number | null; marks: Milestone[]; logoUrl: string | null; name: string; isVerified: boolean }) {
  const at = useMemo(() => spread(marks, 13.5), [marks]);
  return (
    <section className="oh-card oh-road" aria-label="What is coming up">
      <div className="oh-days">
        {days != null && days > 0 ? <><b>{fmt(days)}</b><span>{days === 1 ? 'day to go' : 'days to go'}</span></>
          : days != null ? <><b>{days === 0 ? 'Today' : 'Done'}</b><span>{days === 0 ? 'is the first day' : 'well run'}</span></>
            : <><b>?</b><span>no dates yet</span></>}
      </div>
      <div className="oh-line">
        {marks.map((m, i) => {
          const Icon = m.kind === 'now' ? null : MARK_ICON[m.kind];
          return (
            <div key={m.key} className="oh-mk" style={{ left: `${at[i]}%` }}>
              <span className="d">{m.date}</span>
              {m.kind === 'now' && isVerified ? <span className="i plain"><VerifiedCheck verified size={40} noTooltip /></span>
                : m.kind === 'now' ? <LogoDisc src={logoUrl} alt="" size={40} fallbackText={name.slice(0, 2)} style={{ margin: '2px 0 3px' }} />
                  : <span className={`i${m.kind === 'day' ? ' day' : ''}`}>{Icon && <Icon size={20} strokeWidth={1.8} aria-hidden />}</span>}
              <span className="l">{m.label}</span>
              {m.note && <span className="n">{m.note}</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Places as dots in a half circle: paid, coming but not paid, free. */
function Arc({ paid, coming, total, big, under, label }: { paid: number; coming: number; total: number; big: string; under: string; label: string }) {
  const { pts, r } = useMemo(() => {
    const W = 420, cx = W / 2, cy = 200, R0 = 104, R1 = 196;
    const n = Math.max(12, Math.min(total, 210));
    const rows = n < 30 ? 2 : n < 70 ? 3 : n < 130 ? 4 : 5;
    const rs = Array.from({ length: rows }, (_, i) => R0 + ((R1 - R0) * i) / (rows - 1));
    const sum = rs.reduce((a, b) => a + b, 0);
    let left = n;
    const dots: { x: number; y: number; t: number }[] = [];
    rs.forEach((rad, i) => {
      const k = i === rows - 1 ? left : Math.round((n * rad) / sum);
      left -= k;
      for (let j = 0; j < k; j++) {
        const t = Math.PI - (Math.PI * (j + 0.5)) / k;
        dots.push({ x: cx + rad * Math.cos(t), y: cy - rad * Math.sin(t), t });
      }
    });
    dots.sort((a, b) => b.t - a.t);
    return { pts: dots, r: Math.max(5, Math.min(8.5, ((Math.PI * sum) / n) * 0.42)) };
  }, [total]);
  const share = (n: number) => (total > 0 ? (n / total) * pts.length : 0);
  const p = paid > 0 ? Math.max(1, Math.round(share(paid))) : 0;
  const c = coming > paid ? Math.max(p + 1, Math.round(share(coming))) : p;
  return (
    <svg className="oh-arc" viewBox="0 0 420 214" role="img" aria-label={label}>
      {pts.map((d, i) => <circle key={i} cx={d.x.toFixed(1)} cy={d.y.toFixed(1)} r={r} fill={i < p ? PAID : i < c ? COMING : FREE} />)}
      <text x="210" y="180" textAnchor="middle" fontSize="66" fontWeight="800" letterSpacing="-3" fill="#1C1410">{big}</text>
      <text x="210" y="207" textAnchor="middle" fontSize="19" fontWeight="600" fill="#5C5248">{under}</text>
    </svg>
  );
}

function Delegates({ slug, places, also }: { slug: string; places: HomePlaces | null; also: HomeProps['also'] }) {
  const others = [
    { n: also.chairs, one: 'chair', many: 'chairs', Icon: Gavel },
    { n: also.advisors, one: 'advisor', many: 'advisors', Icon: GraduationCap },
    { n: also.observers, one: 'observer', many: 'observers', Icon: Eye },
  ].filter(o => o.n > 0);
  if (!places) return <section className="oh-card" aria-busy><div className="oh-h"><h2>Delegates Coming</h2></div><div className="oh-bone" style={{ flex: 1, minHeight: 220, marginTop: 16, borderRadius: 16 }} /></section>;
  const { byMoney, paid, coming, total, toAllocate } = places;
  const main = byMoney ? paid : coming;
  const free = Math.max(0, total - coming);
  const under = byMoney ? (total > 0 ? `paid of ${fmt(total)}` : 'paid for') : total > 0 ? `of ${fmt(total)} places` : 'so far';
  return (
    <section className="oh-card oh-go">
      <div className="oh-h"><h2>Delegates Coming</h2><Link href={`/manage/${slug}/applications`} className="oh-link">Open</Link></div>
      <Arc paid={byMoney ? paid : coming} coming={coming} total={Math.max(total, coming)} big={fmt(main)} under={under}
        label={`${fmt(main)} places ${byMoney ? 'paid for' : 'taken'}${total > 0 ? ` of ${fmt(total)}` : ''}`} />
      <div className="oh-figs" style={byMoney ? undefined : { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
        {toAllocate > 0
          ? <Link href={`/manage/${slug}/allocations`} className="oh-fig"><i style={{ background: '#D9A92C' }} /><b>{fmt(toAllocate)}</b><span>to allocate</span></Link>
          : <div className="oh-fig"><i style={{ background: '#D9A92C' }} /><b>0</b><span>to allocate</span></div>}
        {byMoney && <div className="oh-fig"><i style={{ background: COMING }} /><b>{fmt(Math.max(0, coming - paid))}</b><span>not paid yet</span></div>}
        {total > 0
          ? <div className="oh-fig"><i style={{ background: FREE }} /><b>{fmt(free)}</b><span>places free</span></div>
          : <Link href={`/manage/${slug}/committees`} className="oh-fig"><i style={{ background: FREE }} /><b>0</b><span>add places</span></Link>}
      </div>
      {others.length > 0 && (
        <div className="oh-also">
          {others.map(({ n, one, many, Icon }) => <span key={one}><Icon size={17} strokeWidth={1.8} aria-hidden /><b>{fmt(n)}</b>{n === 1 ? one : many}</span>)}
        </div>
      )}
    </section>
  );
}

function Ring({ share, full }: { share: number; full: boolean }) {
  const c = 2 * Math.PI * 26;
  return (
    <svg viewBox="0 0 56 56" aria-hidden>
      <circle cx="28" cy="28" r="26" fill="none" stroke="#E9E1CF" strokeWidth="3.5" />
      {share > 0 && <circle cx="28" cy="28" r="26" fill="none" stroke={full ? '#C79A2B' : PAID} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${Math.min(1, share) * c} ${c}`} />}
    </svg>
  );
}

function Committees({ slug, list, ready }: { slug: string; list: HomeCommittee[]; ready: boolean }) {
  const sorted = useMemo(() => {
    const rate = (c: HomeCommittee) => (c.places > 0 ? Math.min(1, c.given / c.places) : 0);
    return ready ? [...list].sort((a, b) => rate(a) - rate(b) || (b.places - b.given) - (a.places - a.given) || a.short.localeCompare(b.short)) : list;
  }, [list, ready]);
  const { ref, fit } = useFitGrid(sorted.map(c => c.short));
  return (
    <section className="oh-card">
      <div className="oh-h">
        <h2>{list.length === 0 ? 'Committees' : list.length === 1 ? '1 Committee' : `${list.length} Committees`}</h2>
        {list.length > 0 && <Link href={`/manage/${slug}/committees`} className="oh-link">Edit</Link>}
      </div>
      {list.length === 0 && (
        <div className="oh-novis">
          <span aria-hidden>
            {['/logos/un.svg', '/logos/who.png', '/logos/unesco.png'].map(src => (
              // eslint-disable-next-line @next/next/no-img-element
              <i key={src} style={{ background: '#fff' }}><img src={src} alt="" style={{ width: 40, height: 40, objectFit: 'contain' }} /></i>
            ))}
          </span>
          <b>Delegates pick a committee when they apply</b>
          <CrispButton href={`/manage/${slug}/committees`}>Add your committees</CrispButton>
        </div>
      )}
      {list.length > 0 && <div ref={ref} className={`oh-cms${fit ? ' fit' : sorted.length <= 8 ? ' few' : ''}`}
        style={fit ? { gridTemplateColumns: `repeat(${fit.cols},minmax(0,1fr))`, '--s': `${fit.size}px`, '--f': `${fit.font}px` } as CSSProperties : undefined}>
        {sorted.map(c => {
          const left = Math.max(0, c.places - c.given);
          const full = c.places > 0 && left === 0;
          return (
            <Link key={c.id} href={`/manage/${slug}/allocations?committee=${c.id}`} className="oh-cm" aria-label={`${c.name}, ${c.given} of ${c.places} places given`}>
              <span className="r">
                <Ring share={ready && c.places > 0 ? c.given / c.places : 0} full={full} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.emblem} alt="" />
              </span>
              <b>{c.short}</b>
              {ready && <small className={full ? 'full' : undefined}>{c.places === 0 ? 'No places' : full ? 'Full' : `${fmt(left)} left`}</small>}
            </Link>
          );
        })}
      </div>}
    </section>
  );
}

function Feed({ events, now }: { events: ActivityEvent[] | null; now: number }) {
  const [all, setAll] = useState(false);
  return (
    <section className="oh-card">
      <div className="oh-h"><h2>Just Now</h2>{!!events?.length && <button type="button" className="oh-link" onClick={() => setAll(true)}>See all</button>}</div>
      {events === null ? <div className="oh-bone" style={{ flex: 1, minHeight: 160, marginTop: 14 }} />
        : events.length === 0 ? <p className="oh-none">When somebody applies, pays or gets an allocation, it shows here.</p>
          : <ul className="oh-feed">{events.slice(0, 12).map(ev => <ActivityRow key={ev.key} ev={ev} now={now} />)}</ul>}
      {all && events && <ActivityDialog events={events} now={now} onClose={() => setAll(false)} />}
    </section>
  );
}

function Applications({ slug, week, series }: { slug: string; week: number; series: SeriesPoint[] }) {
  const [at, setAt] = useState<number | null>(null);
  const last = series[series.length - 1];
  const p = at != null ? series[at] : last;
  const top = Math.max(1, last?.applied ?? 1);
  const X = (i: number) => (series.length > 1 ? (i / (series.length - 1)) * 100 : 0);
  const Y = (v: number) => 97 - (v / top) * 92;
  const line = (k: 'applied' | 'accepted') => series.map((s, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(s[k]).toFixed(2)}`).join('');
  return (
    <section className="oh-card">
      <div className="oh-h"><h2>Applications</h2>{at != null && p
        ? <span style={{ fontSize: 14, color: 'var(--soft)' }}>{new Date(p.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
        : <Link href={`/manage/${slug}/applications`} className="oh-link">Open</Link>}</div>
      {!last ? <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><GavelIcon name="tray" size={64} /><p className="oh-none" style={{ margin: 0 }}>Nobody has applied yet. Share your page to get the first one.</p></div> : (
        <>
          <div className="oh-week"><b>{week > 0 ? `+${fmt(week)}` : fmt(last.applied)}</b><span>{week > 0 ? 'this week' : 'so far'}</span></div>
          <div className="oh-plot"
            onPointerMove={e => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(series.length - 1, Math.round(((e.clientX - b.left) / b.width) * (series.length - 1))))); }}
            onPointerLeave={() => setAt(null)}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${last.applied} applied, ${last.accepted} accepted`}>
              <path d={`${line('applied')}L100 100L0 100Z`} fill="#8FB89F" opacity=".28" />
              <path d={`${line('accepted')}L100 100L0 100Z`} fill="#1B3828" opacity=".16" />
              <path d={line('applied')} fill="none" stroke="#6FA383" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              <path d={line('accepted')} fill="none" stroke="#1B3828" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              {at != null && <path d={`M${X(at)} 0V100`} stroke="#1C1410" strokeWidth="1" opacity=".35" vectorEffect="non-scaling-stroke" />}
            </svg>
          </div>
          <div className="oh-key">
            <span><i style={{ background: '#6FA383' }} /><b>{fmt(p.applied)}</b>applied</span>
            <span><i style={{ background: '#1B3828' }} /><b>{fmt(p.accepted)}</b>accepted</span>
          </div>
        </>
      )}
    </section>
  );
}

function From({ traffic, onShare }: { traffic: Loaded<TrafficSummary>; onShare: (() => void) | null }) {
  const [open, setOpen] = useState(false);
  const m = useMemo(() => (traffic && traffic !== 'none' ? last30(traffic) : null), [traffic]);
  const empty = traffic === 'none' || (!!m && m.visits === 0);
  return (
    <section className="oh-card">
      <div className="oh-h">
        <h2>Where They Come From</h2>
        {m && !empty && <button type="button" className="oh-link" onClick={() => setOpen(true)}>See all</button>}
      </div>
      {traffic === null ? <div className="oh-bone" style={{ flex: 1, minHeight: 150, marginTop: 14 }} />
        : empty || !m ? (
          <div className="oh-novis">
            <span aria-hidden><i style={{ background: '#B4376F' }}><Camera size={26} strokeWidth={1.9} /></i><i style={{ background: '#1F9D55' }}><MessageCircle size={26} strokeWidth={1.9} /></i><i style={{ background: '#2F63B0' }}><Search size={25} strokeWidth={2.1} /></i></span>
            <b>No visits yet</b>
            {onShare ? <CrispButton size={42} tone="line" onClick={onShare}>Share your page</CrispButton> : <p className="oh-none" style={{ margin: 0 }}>Publish your page to get the first one.</p>}
          </div>
        ) : (
          <div className="oh-from">
            <div>
              <div className="big">{fmtPct(m.submitted, m.visits)}</div>
              <div className="s" style={{ marginTop: 4 }}>of visitors apply</div>
              <div className="two">
                <div><b>{fmt(m.visits)}</b><span className="s">visits</span></div>
                <div><b>{fmt(m.submitted)}</b><span className="s">applied</span></div>
              </div>
              <div className="s" style={{ marginTop: 12, fontSize: 13 }}>Last 30 days</div>
            </div>
            <div className="oh-src">
              {m.segs.slice(0, 5).map(([k, n]) => (
                <div key={k}>
                  <span>{TRAFFIC_SOURCE_LABEL[k]}</span><span>{Math.max(1, Math.round((n / m.visits) * 100))}%</span>
                  <span className="t"><i style={{ width: `${(n / m.segs[0][1]) * 100}%`, background: SOURCE_COLOR[k] }} /></span>
                </div>
              ))}
            </div>
          </div>
        )}
      {open && traffic && traffic !== 'none' && <TrafficDialog summary={traffic} onClose={() => setOpen(false)} />}
    </section>
  );
}

function Offers({ offers, free }: { offers: Loaded<HomeOffer[]>; free: number }) {
  return (
    <section className="oh-card oh-fill">
      <div className="oh-h"><h2>{free > 0 ? 'Fill the Spots' : 'Get Known'}</h2></div>
      <div className="oh-ofs">
        {offers === null || offers === 'none'
          ? [0, 1, 2].map(i => <span key={i} className="oh-bone" style={{ height: 44 }} />)
          : offers.map(o => {
            const inside = (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.img} alt="" style={{ objectPosition: o.position }} />
                <span className="min-w-0">
                  <b>{o.name}</b>
                  <em>{o.price === null ? 'Free' : <>{fmt(o.price)} {o.price === 1 ? 'credit' : 'credits'}{o.full != null && o.full > o.price && <s>{fmt(o.full)}</s>}</>}</em>
                </span>
              </>
            );
            return o.external
              ? <a key={o.key} href={o.href} target="_blank" rel="noopener noreferrer" className="oh-of">{inside}</a>
              : <Link key={o.key} href={o.href} className="oh-of">{inside}</Link>;
          })}
      </div>
    </section>
  );
}

export default function OrganiserHome(p: HomeProps) {
  const free = p.places ? Math.max(0, p.places.total - p.places.coming) : 0;
  return (
    <div className="oh">
      <style>{HOME_CSS}</style>
      {p.lead ?? <Road days={p.days} marks={p.marks} logoUrl={p.logoUrl} name={p.name} isVerified={p.isVerified} />}
      <div className="oh-row1">
        <Delegates slug={p.slug} places={p.places} also={p.also} />
        <Committees slug={p.slug} list={p.committees} ready={p.committeesReady} />
        <section className="oh-card oh-page">
          <div className="oh-h"><h2>Your Page</h2><Link href={`/manage/${p.slug}/settings?tab=conference`} className="oh-link">Edit</Link></div>
          <div className="oh-ph">{p.phone}</div>
        </section>
      </div>
      <div className="oh-row2">
        <Feed events={p.events} now={p.now} />
        <Applications slug={p.slug} week={p.week} series={p.series} />
        <From traffic={p.traffic} onShare={p.onShare} />
        <Offers offers={p.offers} free={free} />
      </div>
    </div>
  );
}
