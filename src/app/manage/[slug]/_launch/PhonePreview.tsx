'use client';

/**
 * The live phone (Option C, Peter, 4 Dec 2026; made live 17 Dec 2026): the
 * conference's REAL public page, /conferences/<slug>, inside a phone frame.
 * It is an iframe at a phone's width (390 css px) scaled down to the frame, so
 * what the organiser sees is exactly what a delegate sees, not a drawing of it.
 *
 * The page is same-origin, so an organiser's own session opens a private
 * conference too (the page reads it as its organiser, as when they click
 * "View public page"). After every change the dashboard makes (the conference
 * row, committees, roles) the page is loaded again a moment later; the new
 * copy loads behind the old one and swaps in when ready, so the phone never
 * flashes blank. Nothing here writes.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Smartphone, Copy } from 'lucide-react';
import { notifyOk } from '@/lib/appNotify';
import type { LaunchData } from './launchTypes';

const PHONE_H = 572;
const PHONE_W = 268;
const BEZEL = 10;
const BAR_H = 40;
/** The page is laid out at a phone's width, then scaled to the screen. */
const PAGE_W = 390;
const SCREEN_W = PHONE_W - BEZEL * 2;
const PAGE_SCALE = SCREEN_W / PAGE_W;
const PAGE_H = Math.round((PHONE_H - BEZEL * 2 - BAR_H) / PAGE_SCALE);
/** Reload after the last change, and keep the old copy up until the new one has had time to fetch its data. */
const RELOAD_AFTER_MS = 1300;
const SWAP_AFTER_LOAD_MS = 1500;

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
.lt-prv{margin:-4px 0 10px;font-size:12px;line-height:1.4;color:var(--lt-soft);flex:none}
.lt-cpw{flex:1;display:flex;justify-content:center;align-items:flex-start;min-height:0;position:relative}
.lt-iph{position:relative;width:${PHONE_W}px;height:${PHONE_H}px;border-radius:48px;background:linear-gradient(145deg,#3a3a3e,#0d0d0f 40%,#1c1c1f);padding:${BEZEL}px;box-shadow:0 26px 50px -16px rgba(28,20,16,.55),inset 0 0 0 1.5px #55555a;flex:none;transform-origin:top center}
.lt-iph .lt-hb{position:absolute;width:3px;border-radius:2px;background:#2a2a2d}
.lt-scr{position:relative;width:100%;height:100%;border-radius:39px;overflow:hidden;background:#fff;display:flex;flex-direction:column;font-family:var(--font-brand),sans-serif;color:#1C1410}
.lt-isl{position:absolute;top:10px;left:50%;margin-left:-37px;width:74px;height:26px;border-radius:14px;background:#000;z-index:3}
.lt-stb{height:${BAR_H}px;display:flex;align-items:center;justify-content:space-between;padding:8px 18px 0 28px;font-size:13px;font-weight:700;color:#111;flex:none;background:#fff}
.lt-stb svg{height:10px;width:56px;display:block}
.lt-isc{flex:1;position:relative;overflow:hidden;background:#F3F0E7}
.lt-ifw{position:absolute;left:0;top:0;width:${PAGE_W}px;height:${PAGE_H}px;transform:scale(${PAGE_SCALE});transform-origin:top left}
.lt-ifw iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#fff}
.lt-ihome{position:absolute;bottom:8px;left:50%;margin-left:-52px;width:104px;height:4px;border-radius:3px;background:#111;z-index:4;pointer-events:none}
`;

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

function parseDay(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "14 to 16 May 2027", or "Dates to be decided". */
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

/** Everything the public page shows that the dashboard can change: when this
 *  moves, the page is loaded again. */
function pageSignature(data: LaunchData): string {
  const c = data.conference;
  return JSON.stringify([
    c.full_name, c.acronym, c.logo_url, c.banner_url, c.theme, c.theme_draft, c.description,
    c.start_date, c.end_date, c.dates_tbd, c.city, c.country, c.expected_delegates, c.fee_amount, c.fee_currency, c.is_public, c.is_verified,
    data.committees.map(m => [m.id, m.name, m.abbreviation, m.logo_url, m.seats, m.topics]),
    data.roles.map(r => [r.role, r.is_enabled, r.applications_open_at, r.applications_close_at, r.fee_amount, r.fee_phases]),
  ]);
}

export function PhoneCard({ data }: { data: LaunchData }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  // The copy on screen and the newest copy asked for. They differ only while a
  // fresh load is waiting behind the old one.
  const [shown, setShown] = useState(0);
  const [asked, setAsked] = useState(0);
  const slug = data.conference.slug;
  const sig = useMemo(() => pageSignature(data), [data]);
  const lastSig = useRef(sig);
  const isPublic = data.conference.is_public;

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

  // Load the page again a moment after the last change.
  useEffect(() => {
    if (sig === lastSig.current) return;
    lastSig.current = sig;
    const t = window.setTimeout(() => setAsked(n => n + 1), RELOAD_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [sig]);

  const onLoaded = (copy: number) => {
    // The page's own data arrives just after its document: swap once it has had time.
    window.setTimeout(() => setShown(s => Math.max(s, copy)), copy === 0 ? 0 : SWAP_AFTER_LOAD_MS);
  };

  const shortUrl = data.publicUrl.replace(/^https?:\/\//, '');
  const copies = shown === asked ? [shown] : [shown, asked];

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
      {!isPublic && <p className="lt-prv">Only you can see this page until you publish it.</p>}
      <div className="lt-cpw" ref={boxRef}>
        <div style={{ width: PHONE_W * k, height: PHONE_H * k, flex: 'none' }}>
          <div className="lt-iph" style={{ transform: `scale(${k})` }}>
            <span className="lt-hb" style={{ left: -3, top: 112, height: 26 }} />
            <span className="lt-hb" style={{ left: -3, top: 152, height: 48 }} />
            <span className="lt-hb" style={{ left: -3, top: 208, height: 48 }} />
            <span className="lt-hb" style={{ right: -3, top: 170, height: 72 }} />
            <div className="lt-scr">
              <div className="lt-isl" />
              <div className="lt-stb"><b>9:41</b><StatusIcons /></div>
              <div className="lt-isc">
                <div className="lt-ifw">
                  {copies.map(copyId => (
                    <iframe
                      key={copyId}
                      src={`/conferences/${slug}`}
                      title="Your conference page, as a phone shows it"
                      onLoad={() => onLoaded(copyId)}
                      style={{ zIndex: copyId === shown ? 1 : 0 }}
                    />
                  ))}
                </div>
              </div>
              <span className="lt-ihome" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
