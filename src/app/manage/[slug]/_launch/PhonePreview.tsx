'use client';

/**
 * The live phone: a mini version of the conference's public page, drawn from
 * the real rows (Option C, Peter, 4 Dec 2026). Reads only what LaunchData
 * already holds; writes nothing. The page's own colours are the conference's
 * (main colour from its theme), because it IS the public page in miniature.
 */

import { useEffect, useRef, useState } from 'react';
import { Smartphone, Calendar, MapPin, Clock, Copy, Lock, Eye } from 'lucide-react';
import { notifyOk } from '@/lib/appNotify';
import { descriptionPlainText } from '@/lib/richDescription';
import type { LaunchData, LaunchRole } from './launchTypes';
import { MarkDisc, fmtDayShort } from './launchKit';

const PHONE_H = 572;
const PHONE_W = 268;
const DEFAULT_MAIN = '#12355B';
const BLUE = '#2F63B0';

const ROLE_LABEL: Record<string, string> = {
  delegate: 'Delegate',
  'head-delegate': 'Head delegate',
  'faculty-advisor': 'Faculty advisor',
  observer: 'Observer',
  chair: 'Chair',
};
const ROLE_ORDER = ['delegate', 'head-delegate', 'faculty-advisor', 'observer', 'chair'];

export const PHONE_CSS = `
.lt-cpc{padding:12px 14px 0;display:flex;flex-direction:column;overflow:hidden;flex:1;min-height:0}
.lt-cpch{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex:none}
.lt-cpch .lt-eb{display:flex;align-items:center;gap:6px;color:#B6871F}
.lt-cpch .lt-eb svg{width:15px;height:15px}
.lt-lnk{display:flex;align-items:center;gap:6px;min-width:0;background:#EDE7D8;box-shadow:var(--lt-inSm);border-radius:10px;padding:4px 4px 4px 10px;font-size:12px;font-weight:600}
.lt-lnk span.u{min-width:0;overflow-wrap:anywhere;line-height:1.2}
.lt-lnk button{margin-left:auto;height:26px;padding:0 9px;border-radius:9px;border:0;background:linear-gradient(135deg,#1B3828,#2A5A3C);color:#EED98A;font:600 11px var(--font-brand),sans-serif;display:flex;align-items:center;gap:5px;cursor:pointer;flex:none}
.lt-lnk button svg{width:12px;height:12px}
.lt-lnk button:focus{outline:none}
.lt-lnk button:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cpw{flex:1;display:flex;justify-content:center;align-items:flex-start;min-height:0;position:relative}
.lt-iph{position:relative;width:${PHONE_W}px;height:${PHONE_H}px;border-radius:48px;background:linear-gradient(145deg,#3a3a3e,#0d0d0f 40%,#1c1c1f);padding:10px;box-shadow:0 26px 50px -16px rgba(28,20,16,.55),inset 0 0 0 1.5px #55555a;flex:none;transform-origin:top center}
.lt-iph .lt-hb{position:absolute;width:3px;border-radius:2px;background:#2a2a2d}
.lt-scr{position:relative;width:100%;height:100%;border-radius:39px;overflow:hidden;background:#fff;display:flex;flex-direction:column;font-family:var(--font-brand),sans-serif;color:#1C1410}
.lt-isl{position:absolute;top:10px;left:50%;margin-left:-37px;width:74px;height:26px;border-radius:14px;background:#000;z-index:3}
.lt-stb{height:46px;display:flex;align-items:center;justify-content:space-between;padding:8px 18px 0 28px;font-size:13px;font-weight:700;color:#111;flex:none}
.lt-stb svg{height:10px;width:56px;display:block}
.lt-iurl{margin:0 12px 7px;height:30px;border-radius:10px;background:#F1F2F4;display:flex;align-items:center;justify-content:center;gap:5px;font-size:11.5px;font-weight:600;color:#333;flex:none;padding:0 8px}
.lt-iurl svg{width:11px;height:11px;flex:none}
.lt-iurl .dr{background:#FFF0C9;color:#8A6614;border-radius:5px;padding:1px 6px;font-size:9px;font-weight:800;margin-left:4px;flex:none}
.lt-isc{flex:1;overflow:hidden;position:relative}
.lt-isc:after{content:"";position:absolute;left:0;right:0;bottom:0;height:46px;background:linear-gradient(rgba(255,255,255,0),#fff)}
.lt-ibn{height:122px;position:relative;background:var(--lt-pm)}
.lt-ibn>img{width:100%;height:100%;object-fit:cover;display:block}
.lt-ilg{position:absolute;left:14px;bottom:-27px;z-index:2;border-radius:50%;background:#fff;box-shadow:0 0 0 3px #fff,0 3px 8px rgba(0,0,0,.18);display:block;width:58px;height:58px}
.lt-ibd{padding:33px 14px 10px}
.lt-ibd h5{margin:0;font-size:15.5px;font-weight:800;color:var(--lt-pm);line-height:1.2;display:flex;align-items:center;gap:5px;overflow-wrap:anywhere}
.lt-ibd h5 svg{flex:none}
.lt-imt{display:flex;align-items:center;gap:5px;font-size:10.5px;color:#4b5563;margin-top:4px;font-weight:500;overflow-wrap:anywhere}
.lt-imt svg{width:11px;height:11px;color:var(--lt-pm);flex:none;stroke-width:1.6}
.lt-ich{display:flex;gap:5px;margin-top:8px;flex-wrap:wrap}
.lt-ich span{font-size:9.5px;font-weight:700;border-radius:99px;padding:3px 8px;background:color-mix(in srgb,var(--lt-pm) 9%,#fff);color:var(--lt-pm);display:flex;align-items:center;gap:4px}
.lt-ich .ok{background:#E3F3E9;color:#1d6b3c}
.lt-ich .ok i{width:5px;height:5px;border-radius:50%;background:#22a05a}
.lt-isec{margin:13px 0 6px;font-size:9px;font-weight:800;letter-spacing:.12em;color:var(--lt-pm)}
.lt-iuntil{display:flex;align-items:center;gap:5px;font-size:10px;font-weight:700;color:#1d6b3c;margin:-2px 0 6px}
.lt-iuntil svg{width:11px;height:11px;stroke-width:1.8}
.lt-iap{display:block;background:var(--lt-pm);color:#fff;border-radius:10px;padding:9px;text-align:center;font-size:11.5px;font-weight:700}
.lt-iap small{font-weight:600;opacity:.75;font-size:inherit}
.lt-iap2{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}
.lt-iap2 span{border-radius:10px;padding:8px 4px;text-align:center;font-size:10.5px;font-weight:700;color:var(--lt-pm);box-shadow:inset 0 0 0 1.5px var(--lt-pm);overflow-wrap:anywhere}
.lt-iap2 small{display:block;font-weight:600;color:#6b7280;font-size:9px}
.lt-isoon{border-radius:10px;padding:9px;text-align:center;font-size:10.5px;font-weight:700;background:#FFF6E0;color:#8A6614}
.lt-icm{display:flex;align-items:center;gap:7px;padding:5px 0;border-bottom:1px solid #F0F2F5;font-size:11px;font-weight:700;color:#1C1410;overflow-wrap:anywhere}
.lt-icm small{margin-left:auto;font-weight:600;color:#6b7280;font-size:9.5px;flex:none;white-space:nowrap}
.lt-iab{font-size:10.5px;line-height:1.5;color:#374151;margin:0;overflow-wrap:anywhere;white-space:pre-line}
.lt-ihome{position:absolute;bottom:8px;left:50%;margin-left:-52px;width:104px;height:4px;border-radius:3px;background:#111;z-index:4}
`;

function parseDay(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function datesLine(start: string | null | undefined, end: string | null | undefined, tbd: boolean): string {
  const s = parseDay(start);
  if (tbd || !s) return 'Dates to be decided';
  const e = parseDay(end) ?? s;
  const month = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long' });
  const full = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  if (s.getFullYear() !== e.getFullYear()) return `${full(s)} to ${full(e)}`;
  if (s.getMonth() !== e.getMonth()) return `${s.getDate()} ${month(s)} to ${e.getDate()} ${month(e)} ${e.getFullYear()}`;
  if (s.getDate() === e.getDate()) return full(s);
  return `${s.getDate()} to ${e.getDate()} ${month(e)} ${e.getFullYear()}`;
}

function windowState(r: LaunchRole, now: number): 'open' | 'later' | 'closed' {
  const o = parseDay(r.applications_open_at);
  const c = parseDay(r.applications_close_at);
  if (o && o.getTime() > now) return 'later';
  if (c && c.getTime() + 86_399_000 < now) return 'closed';
  return 'open';
}

function roleFee(r: LaunchRole, confAmount: number | null, confCurrency: string, today: Date): string {
  const phases = r.fee_phases ?? [];
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const cover = phases.find(p => p.start_date && p.end_date && p.start_date <= iso && iso <= p.end_date);
  const amount = cover?.amount ?? phases[0]?.amount ?? r.fee_amount ?? confAmount ?? 0;
  if (!amount) return 'Free';
  const currency = (r.fee_currency || confCurrency || 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

function Rosette({ size, color = BLUE }: { size: number; color?: string }) {
  const bumps = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return <circle key={i} cx={12 + 7.4 * Math.cos(a)} cy={12 + 7.4 * Math.sin(a)} r="3.6" fill={color} />;
  });
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Verified" role="img">
      {bumps}
      <circle cx="12" cy="12" r="8.4" fill={color} />
      <path d="m8 12.3 2.8 2.7L16.2 9.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatusIcons() {
  return (
    <svg viewBox="0 0 62 11" aria-hidden>
      <rect x="0" y="7" width="3" height="4" rx="1" fill="#111" /><rect x="4.5" y="5" width="3" height="6" rx="1" fill="#111" />
      <rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="#111" /><rect x="13.5" y="0" width="3" height="11" rx="1" fill="#111" />
      <path d="M24 4.5a8 8 0 0 1 11 0M26.2 6.8a4.8 4.8 0 0 1 6.6 0M28.4 9a1.6 1.6 0 0 1 2.2 0" stroke="#111" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <rect x="40" y="1" width="19" height="9" rx="2.5" fill="none" stroke="#111" strokeOpacity=".4" />
      <rect x="41.5" y="2.5" width="14" height="6" rx="1.4" fill="#111" />
      <rect x="60" y="4" width="1.6" height="3" rx=".6" fill="#111" opacity=".4" />
    </svg>
  );
}

function PhoneScreen({ data }: { data: LaunchData }) {
  const c = data.conference;
  const [now] = useState(() => Date.now());
  const main = c.theme?.main || c.theme_draft?.main || DEFAULT_MAIN;

  const enabled = data.roles
    .filter(r => r.is_enabled)
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  const primary = enabled[0] ?? null;
  const others = enabled.slice(1, 3);
  const anyOpen = enabled.some(r => windowState(r, now) === 'open');
  const primaryState = primary ? windowState(primary, now) : null;
  const closeAt = primary?.applications_close_at ?? null;
  const openAt = primary?.applications_open_at ?? null;

  const place = [c.city, c.country].filter(Boolean).join(', ');
  const about = descriptionPlainText(c.description).trim();
  const label = c.acronym || c.full_name;
  const today = new Date(now);
  const shown = data.committees.slice(0, 4);

  return (
    <div className="lt-scr" style={{ ['--lt-pm' as string]: main }}>
      <div className="lt-isl" />
      <div className="lt-stb"><b>9:41</b><StatusIcons /></div>
      <div className="lt-iurl">
        {c.is_public ? <Lock strokeWidth={1.5} /> : <Eye strokeWidth={1.5} />}
        <span style={{ overflowWrap: 'anywhere', lineHeight: 1.15 }}>{data.publicUrl.replace(/^https?:\/\//, '')}</span>
        {!c.is_public && <span className="dr">PREVIEW</span>}
      </div>
      <div className="lt-isc">
        <div className="lt-ibn">
          {c.banner_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.banner_url} alt="" />
          )}
          <span className="lt-ilg"><MarkDisc src={c.logo_url} label={label} size={58} color={main} /></span>
        </div>
        <div className="lt-ibd">
          <h5>{c.full_name}{c.is_verified && <Rosette size={15} />}</h5>
          <div className="lt-imt"><Calendar />{datesLine(c.start_date, c.end_date, c.dates_tbd)}</div>
          {place && <div className="lt-imt"><MapPin />{place}</div>}
          <div className="lt-ich">
            {anyOpen && <span className="ok"><i />Applications open</span>}
            {data.committees.length > 0 && <span>{data.committees.length} {data.committees.length === 1 ? 'committee' : 'committees'}</span>}
            {c.expected_delegates > 0 && <span>{c.expected_delegates} delegates</span>}
          </div>

          <div className="lt-isec">APPLY AS</div>
          {primary ? (
            <>
              {primary.role === 'delegate' && primaryState === 'open' && closeAt && (
                <div className="lt-iuntil"><Clock />Open until {fmtDayShort(closeAt)}</div>
              )}
              {primaryState === 'later' && openAt && (
                <div className="lt-iuntil"><Clock />Opens {fmtDayShort(openAt)}</div>
              )}
              <span className="lt-iap">
                {ROLE_LABEL[primary.role] ?? primary.role} <small>· {roleFee(primary, c.fee_amount, c.fee_currency, today)}</small>
              </span>
              {others.length > 0 && (
                <div className="lt-iap2" style={others.length === 1 ? { gridTemplateColumns: '1fr' } : undefined}>
                  {others.map(r => (
                    <span key={r.id}>{ROLE_LABEL[r.role] ?? r.role}<small>{roleFee(r, c.fee_amount, c.fee_currency, today)}</small></span>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="lt-isoon">Applications open soon</div>
          )}

          <div className="lt-isec">COMMITTEES</div>
          {shown.length > 0 ? shown.map(m => (
            <div className="lt-icm" key={m.id}>
              <MarkDisc src={m.logo_url} label={m.abbreviation || m.name} size={22} color={main} />
              <span>{m.abbreviation || m.name}</span>
              {m.seats > 0 && <small>{m.seats} seats</small>}
            </div>
          )) : <div className="lt-isoon">Announced soon</div>}

          {about && (
            <>
              <div className="lt-isec">ABOUT</div>
              <p className="lt-iab">{about}</p>
            </>
          )}
        </div>
      </div>
      <span className="lt-ihome" />
    </div>
  );
}

export function PhoneCard({ data }: { data: LaunchData }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.clientHeight;
      if (h > 0) setK(Math.min(1, Math.max(0.6, h / PHONE_H)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shortUrl = data.publicUrl.replace(/^https?:\/\//, '');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.publicUrl);
      notifyOk('Link copied', 'launch-copy');
    } catch {
      notifyOk('Select the link and copy it', 'launch-copy');
    }
  };

  return (
    <div className="lt-card lt-cpc">
      <div className="lt-cpch">
        <span className="lt-eb"><Smartphone strokeWidth={1.5} />YOUR PAGE</span>
        <div className="lt-lnk">
          <span className="u">{shortUrl}</span>
          <button type="button" onClick={copy}><Copy strokeWidth={1.8} />Copy</button>
        </div>
      </div>
      <div className="lt-cpw" ref={boxRef}>
        <div style={{ width: PHONE_W * k, height: PHONE_H * k, flex: 'none' }}>
          <div className="lt-iph" style={{ transform: `scale(${k})` }}>
            <span className="lt-hb" style={{ left: -3, top: 112, height: 26 }} />
            <span className="lt-hb" style={{ left: -3, top: 152, height: 48 }} />
            <span className="lt-hb" style={{ left: -3, top: 208, height: 48 }} />
            <span className="lt-hb" style={{ right: -3, top: 170, height: 72 }} />
            <PhoneScreen data={data} />
          </div>
        </div>
      </div>
    </div>
  );
}
