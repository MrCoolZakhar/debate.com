'use client';

/**
 * What a VERIFIED conference sees instead of the checklist (render: e2HTML):
 * the road to the first day, the "Fill Your N Seats" hero with its hemicycle
 * and three moves, the three number cards and the live phone (handed in).
 * Everything is read from LaunchData; the only writes are a clipboard copy.
 */

import { useMemo } from 'react';
import Link from 'next/link';
import { Gavel, Inbox, Wallet, MessageCircle, Store, FileSpreadsheet } from 'lucide-react';
import { notifyOk } from '@/lib/appNotify';
import type { LaunchData } from './launchTypes';
import { fmtDayShort } from './launchKit';
import { LaunchCards } from './LaunchCards';
import { datesLine } from './PhonePreview';

// The same sheet the finished set-up card opens (SponsorListRow.tsx).
const SPONSOR_LIST_URL = 'https://docs.google.com/spreadsheets/d/1KxwXAq_OheccHdwEhF4fu0X_4aLBQndssaDhOmhp1iM/edit?usp=drivesdk';
const BLUE = '#2F63B0';
const DAY_MS = 86_400_000;

export const ENDING_CSS = `
.lt-end{display:flex;flex-direction:column;flex:1;min-height:0}
.lt-road{position:relative;z-index:1;display:flex;align-items:center;gap:26px;padding:10px 40px 10px 22px;margin-bottom:14px;flex:none}
.lt-rdt{flex:none;min-width:84px}
.lt-rdt .big{font-size:30px;font-weight:800;color:#1B3828;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.lt-rdt span{display:block;font-size:12px;color:var(--lt-soft);font-weight:600;margin-top:3px}
.lt-rl2{position:relative;flex:1;height:76px;min-width:0}
.lt-rl2:before{content:"";position:absolute;left:0;right:0;top:30px;height:4px;border-radius:2px;background:repeating-linear-gradient(90deg,#D9D1BF 0 10px,transparent 10px 16px)}
.lt-rl2 .done{position:absolute;left:0;top:30px;height:4px;width:3%;border-radius:2px;background:linear-gradient(90deg,#EED98A,#B6871F)}
.lt-mk{position:absolute;top:0;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:3px;text-align:center;white-space:nowrap}
.lt-mk .dt{font-size:10.5px;font-weight:700;color:#8A6614;height:13px;line-height:13px}
.lt-mk .dc{width:30px;height:30px;border-radius:50%;background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.12);display:grid;place-items:center;color:#1B3828}
.lt-mk .dc svg{width:15px;height:15px}
.lt-mk .lb{font-size:11px;font-weight:600;color:#4A4238}
.lt-mk.end .dc{width:36px;height:36px;margin-top:-3px;background:linear-gradient(135deg,#1B3828,#2A5A3C);color:#EED98A}
.lt-mk.now .lb{color:#1C1410;font-weight:700}
.lt-endg{display:grid;grid-template-columns:minmax(0,1fr) 380px;grid-template-rows:minmax(0,1fr) auto;gap:14px;flex:1;min-height:0;position:relative;z-index:1}
.lt-chero{grid-column:1;grid-row:1;padding:20px 24px;display:flex;flex-direction:column;min-height:0;overflow:hidden}
.lt-endg>.lt-cbot{grid-column:1;grid-row:2}
.lt-endphone{grid-column:2;grid-row:1/3;display:flex;flex-direction:column;min-height:0}
.lt-chero h2{margin:4px 0 2px;font-size:26px;font-weight:800;letter-spacing:-.01em;line-height:1.15}
.lt-chero .sb{font-size:13.5px;color:var(--lt-soft);margin-bottom:12px}
.lt-e2g{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:26px;flex:1;min-height:0}
.lt-hemi{max-width:430px;margin:4px auto 0}
.lt-hemi svg{width:100%;height:auto;display:block}
.lt-hemi circle{animation:lt-dotin .4s both}
.lt-hl2{display:flex;gap:6px 18px;justify-content:center;flex-wrap:wrap;font-size:12.5px;font-weight:600;color:var(--lt-soft);margin-top:6px}
.lt-hl2 i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}
.lt-kr{display:flex;gap:16px;align-items:center;padding:9px 0;border-bottom:1px solid rgba(27,56,40,.08)}
.lt-kr:last-child{border:0}
.lt-ki{width:118px;height:78px;border-radius:14px;flex:none;position:relative;overflow:hidden;background:#EDE7D8;box-shadow:var(--lt-inSm)}
.lt-kt{min-width:0}
.lt-kt b{display:flex;align-items:center;gap:7px;font-size:14.5px;font-weight:700;line-height:1.25}
.lt-kt b svg{width:17px;height:17px;color:#1B3828;stroke-width:1.5;flex:none}
.lt-kt span.t{display:block;font-size:12.5px;color:var(--lt-soft);margin:2px 0 7px;line-height:1.4}
.lt-kt .lt-go{margin:0;text-decoration:none}
.lt-wa{position:absolute;inset:0;background:#ECE5DD;padding:7px 8px;display:flex;flex-direction:column;align-items:flex-end;gap:3px}
.lt-wa .bub{background:#DCF8C6;border-radius:8px 8px 2px 8px;padding:4px 5px;width:88%;box-shadow:0 1px 1px rgba(0,0,0,.12)}
.lt-wa .pv{border-radius:5px;overflow:hidden;background:#fff}
.lt-wa .pv i{display:block;height:20px;background:linear-gradient(140deg,#12355B,#1f5a8a 60%,#E8B04B 150%)}
.lt-wa .pv b{display:block;height:3px;margin:3px 4px 2px;border-radius:2px;background:#cfd6dd}
.lt-wa .pv em{display:block;height:3px;width:55%;margin:0 4px 4px;border-radius:2px;background:#e3e8ec}
.lt-wa .ln{display:block;height:3px;border-radius:2px;background:#9fb98a;margin-top:3px;width:70%}
.lt-xp{position:absolute;inset:9px 14px;background:#fff;border-radius:9px;overflow:hidden;box-shadow:0 0 0 2px #B6871F,0 6px 12px -4px rgba(182,135,31,.55)}
.lt-xp i{display:block;height:34px;background:linear-gradient(140deg,#12355B,#1f5a8a 60%,#E8B04B 150%)}
.lt-xp b{display:block;height:4px;margin:6px 6px 3px;border-radius:2px;background:#d7dde4}
.lt-xp em{display:block;height:4px;width:55%;margin:0 6px;border-radius:2px;background:#e8ecf0}
.lt-xp .tag{position:absolute;left:5px;top:5px;background:linear-gradient(135deg,#EED98A,#B6871F);color:#1C1410;font-size:7px;font-weight:800;letter-spacing:.06em;border-radius:99px;padding:1px 6px}
.lt-sheet{position:absolute;left:12px;right:12px;top:10px;bottom:-4px;background:#fff;border-radius:6px;box-shadow:0 6px 14px -6px rgba(0,0,0,.3);overflow:hidden}
.lt-sheet .hd{height:13px;background:#1B3828;display:flex;gap:4px;align-items:center;padding:0 6px}
.lt-sheet .hd i{height:3px;width:20px;border-radius:2px;background:#EED98A;opacity:.8}
.lt-sheet .r{display:flex;align-items:center;gap:5px;height:12.5px;padding:0 6px;border-bottom:1px solid #eef0f2}
.lt-sheet .r i{height:4px;border-radius:2px;background:#d7dde4;display:block}
.lt-sheet .r .d{width:7px;height:7px;border-radius:50%;flex:none}
.lt-b300{position:absolute;right:6px;bottom:6px;background:linear-gradient(135deg,#EED98A,#B6871F);color:#1C1410;font-size:10.5px;font-weight:800;border-radius:99px;padding:2px 8px;box-shadow:0 2px 6px rgba(0,0,0,.2)}
@keyframes lt-dotin{from{opacity:0}to{opacity:1}}
@media (max-width:1099px){
.lt-end{flex:none}
.lt-road{flex-wrap:wrap;padding:12px 20px 4px}
.lt-rl2{flex:1 1 100%;margin:0 24px}
.lt-endg{grid-template-columns:minmax(0,1fr);grid-template-rows:none;flex:none}
.lt-chero,.lt-endg>.lt-cbot,.lt-endphone{grid-column:1;grid-row:auto}
.lt-chero{overflow:visible}
.lt-e2g{grid-template-columns:minmax(0,1fr)}
.lt-endphone{min-height:660px}
}
`;

interface Marker { pos: number; dt: string; lb: string; kind: 'now' | 'end' | 'close' | 'fee'; rank: number }

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
function parseDay(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : dayStart(d);
}

function Rosette({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return <circle key={i} cx={12 + 7.4 * Math.cos(a)} cy={12 + 7.4 * Math.sin(a)} r="3.6" fill={BLUE} />;
      })}
      <circle cx="12" cy="12" r="8.4" fill={BLUE} />
      <path d="m8 12.3 2.8 2.7L16.2 9.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function buildMarkers(data: LaunchData, today: Date, start: Date | null): Marker[] {
  const c = data.conference;
  const now: Marker = { pos: 0, dt: 'Today', lb: 'Verified', kind: 'now', rank: 0 };
  if (!start || c.dates_tbd) return [now, { pos: 100, dt: '', lb: 'Dates to be decided', kind: 'end', rank: 1 }];
  const span = start.getTime() - today.getTime();
  const year = start.getFullYear();
  const end: Marker = { pos: 100, dt: fmtDayShort(c.start_date), lb: `${c.acronym || c.full_name} ${year}`, kind: 'end', rank: 1 };
  if (span <= 0) return [now, end];
  const at = (d: Date) => ((d.getTime() - today.getTime()) / span) * 100;
  const inRange = (d: Date | null): d is Date => !!d && d.getTime() > today.getTime() && d.getTime() < start.getTime();
  const list: Marker[] = [];
  const seen = new Set<string>();
  for (const r of data.roles) {
    const d = r.is_enabled ? parseDay(r.applications_close_at) : null;
    if (!inRange(d) || seen.has(String(d.getTime()))) continue;
    seen.add(String(d.getTime()));
    list.push({ pos: at(d), dt: fmtDayShort(r.applications_close_at), lb: 'Applications close', kind: 'close', rank: 2 });
  }
  const delegate = data.roles.find(r => r.role === 'delegate' && r.is_enabled);
  const phases = [...(delegate?.fee_phases ?? [])].filter(p => p.end_date).sort((a, b) => a.end_date.localeCompare(b.end_date));
  phases.slice(0, -1).forEach((p, i) => {
    const d = parseDay(p.end_date);
    if (!inRange(d)) return;
    list.push({ pos: at(d), dt: fmtDayShort(p.end_date), lb: i === 0 ? 'Early fee ends' : 'Fee changes', kind: 'fee', rank: 3 });
  });
  const kept: Marker[] = [now, end];
  for (const m of list.sort((a, b) => a.rank - b.rank)) {
    if (kept.every(k => Math.abs(k.pos - m.pos) >= 9)) kept.push(m);
  }
  return kept.sort((a, b) => a.pos - b.pos);
}

function Hemicycle({ filled, total, seats }: { filled: number; total: number; seats: number }) {
  const dots = useMemo(() => {
    const cx = 210, cy = 206, R0 = 78, R1 = 196;
    const rows = total < 30 ? 2 : total < 80 ? 4 : total < 160 ? 6 : total < 260 ? 8 : 10;
    const rs = Array.from({ length: rows }, (_, i) => R0 + ((R1 - R0) * i) / (rows - 1));
    const sum = rs.reduce((a, b) => a + b, 0);
    let left = total;
    const pts: { x: number; y: number; t: number }[] = [];
    rs.forEach((r, i) => {
      const k = i === rows - 1 ? left : Math.round((total * r) / sum);
      left -= k;
      for (let j = 0; j < k; j++) {
        const t = Math.PI - (Math.PI * (j + 0.5)) / k;
        pts.push({ x: cx + r * Math.cos(t), y: cy - r * Math.sin(t), t });
      }
    });
    pts.sort((a, b) => b.t - a.t);
    const spacing = Math.min((R1 - R0) / (rows - 1), (Math.PI * sum) / total);
    return { pts, r: Math.max(2.5, Math.min(7, spacing * 0.36)) };
  }, [total]);
  return (
    <svg viewBox="0 0 420 214" role="img" aria-label={`${filled} of ${seats} seats applied`}>
      {dots.pts.map((p, i) => (
        <circle key={i} cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r={dots.r} fill={i < filled ? '#1B3828' : '#E2DACA'}
          style={{ animationDelay: `${((i / dots.pts.length) * 1.1).toFixed(2)}s` }} />
      ))}
      <text x="210" y="176" textAnchor="middle" fontSize="44" fontWeight="800" fill="#1C1410">{filled}</text>
      <text x="210" y="198" textAnchor="middle" fontSize="13" fontWeight="600" fill="#6B5F52">{seats > 0 ? `of ${seats} seats` : 'delegates so far'}</text>
    </svg>
  );
}

function Move({ img, icon, title, line, children }: { img: React.ReactNode; icon: React.ReactNode; title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="lt-kr">
      <div className="lt-ki" aria-hidden>{img}</div>
      <div className="lt-kt"><b>{icon}{title}</b><span className="t">{line}</span>{children}</div>
    </div>
  );
}

export function LaunchEnding({ data, slug, phone }: { data: LaunchData; slug: string; phone: React.ReactNode }) {
  const c = data.conference;
  const today = dayStart(new Date());
  const start = c.dates_tbd ? null : parseDay(c.start_date);
  const days = start ? Math.round((start.getTime() - today.getTime()) / DAY_MS) : 0;
  const countdown = start && days > 0;
  const markers = buildMarkers(data, today, start);

  const seatsOfCommittees = data.committees.reduce((a, m) => a + (m.seats || 0), 0);
  const seats = c.expected_delegates > 0 ? c.expected_delegates : seatsOfCommittees;
  const applied = data.counts.delegates;
  const open = Math.max(0, seats - applied);
  const dotTotal = seats > 0 ? Math.min(seats, 400) : 120;
  const filledDots = seats > 0 ? Math.min(dotTotal, Math.round((applied / seats) * dotTotal)) : Math.min(applied, dotTotal);
  const closeRole = data.roles.find(r => r.role === 'delegate' && r.is_enabled && r.applications_close_at) ?? data.roles.find(r => r.is_enabled && r.applications_close_at);

  const subline = seats > 0
    ? `${applied} ${applied === 1 ? 'delegate is' : 'delegates are'} in and ${open} ${open === 1 ? 'seat is' : 'seats are'} open.`
    : `${applied} ${applied === 1 ? 'delegate is' : 'delegates are'} in so far.`;

  const copyMessage = async () => {
    const when = [c.dates_tbd ? '' : datesLine(c.start_date, c.end_date, false), c.city].filter(Boolean).join(', ');
    const text = `Applications for ${c.full_name} are open!${when ? ` ${when}.` : ''} Apply here: ${data.publicUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      notifyOk('Message copied', 'launch-copy');
    } catch {
      notifyOk('Select the message and copy it', 'launch-copy');
    }
  };

  const sheetDots = ['#2F63B0', '#A83E73', '#2A7471', '#B6871F', '#9E2A1F', '#3D7A52'];

  return (
    <div className="lt-end">
      <div className="lt-card lt-road">
        <div className="lt-rdt">
          <div className="big">{countdown ? days : data.counts.total}</div>
          <span>{countdown ? (days === 1 ? 'day to go' : 'days to go') : (data.counts.total === 1 ? 'applicant so far' : 'applicants so far')}</span>
        </div>
        <div className="lt-rl2">
          <span className="done" />
          {markers.map(m => (
            <div key={`${m.kind}-${m.pos}`} className={`lt-mk ${m.kind === 'now' ? 'now' : m.kind === 'end' ? 'end' : ''}`} style={{ left: `${m.pos}%` }}>
              <span className="dt">{m.dt}</span>
              <span className="dc">
                {m.kind === 'now' ? <Rosette size={26} /> : m.kind === 'end' ? <Gavel strokeWidth={1.5} /> : m.kind === 'fee' ? <Wallet strokeWidth={1.5} /> : <Inbox strokeWidth={1.5} />}
              </span>
              <span className="lb">{m.lb}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="lt-endg">
        <div className="lt-card lt-chero lt-newfill">
          <div className="lt-e2g">
            <div>
              <div className="lt-eb">VERIFIED · YOUR NEXT GOAL</div>
              <h2>{seats > 0 ? `Fill Your ${seats} Seats` : 'Fill Your Seats'}</h2>
              <div className="sb">{subline}</div>
              <div className="lt-hemi"><Hemicycle filled={filledDots} total={dotTotal} seats={seats > 0 ? seats : 0} /></div>
              <div className="lt-hl2">
                <span><i style={{ background: '#1B3828' }} />Applied</span>
                <span><i style={{ background: '#E2DACA' }} />Open</span>
                {closeRole && <span><i style={{ background: '#B6871F' }} />Applications close {fmtDayShort(closeRole.applications_close_at)}</span>}
              </div>
            </div>
            <div>
              <div className="lt-eb">THREE MOVES THAT FILL SEATS</div>
              <Move
                img={<div className="lt-wa"><div className="bub"><div className="pv"><i /><b /><em /></div><span className="ln" /></div></div>}
                icon={<MessageCircle />}
                title="Message school MUN clubs"
                line="One WhatsApp message with your link and its preview."
              >
                <button type="button" className="lt-go sm" onClick={copyMessage}>Copy the message</button>
              </Move>
              <Move
                img={<div className="lt-xp"><i /><b /><em /><span className="tag">SPOTLIGHT</span></div>}
                icon={<Store />}
                title="Be first in Explore"
                line={`A Spotlight puts ${c.acronym || c.full_name} at the top of Explore for the days you pick.`}
              >
                <Link href={`/manage/${slug}/store`} className="lt-go sm">See Spotlights</Link>
              </Move>
              <Move
                img={
                  <>
                    <div className="lt-sheet">
                      <div className="hd"><i /><i style={{ width: 14 }} /><i style={{ width: 18 }} /></div>
                      {sheetDots.map((col, i) => (
                        <div className="r" key={col}><span className="d" style={{ background: col }} /><i style={{ width: `${38 + ((i * 13) % 30)}%` }} /><i style={{ width: `${18 + ((i * 7) % 14)}%`, marginLeft: 'auto' }} /></div>
                      ))}
                    </div>
                    <span className="lt-b300">300+</span>
                  </>
                }
                icon={<FileSpreadsheet />}
                title="300+ MUN sponsors"
                line="Companies and foundations that sponsor Model UN, with who to contact."
              >
                <a href={SPONSOR_LIST_URL} target="_blank" rel="noopener noreferrer" className="lt-go sm">Open the list</a>
              </Move>
            </div>
          </div>
        </div>
        <LaunchCards data={data} big slug={slug} />
        <div className="lt-endphone">{phone}</div>
      </div>
    </div>
  );
}
