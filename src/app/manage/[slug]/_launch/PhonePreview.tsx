'use client';

/**
 * The live phone (Option C, Peter, 4 Dec 2026; made live 17 Dec 2026): the
 * conference's REAL public page, /conferences/<slug>, inside a phone frame.
 * It is an iframe at a phone's width (390 css px) scaled down to the frame, so
 * what the organiser sees is exactly what a delegate sees, not a drawing of it.
 *
 * It stands whole in its own white card (Round 4, 22 Dec 2026), with the button
 * to share the page under it; the page scrolls inside.
 *
 * The frame is named PREVIEW_FRAME_NAME (src/lib/previewFrame.ts), so inside
 * it the page is just the page: no site-wide pop-up, nothing counted, the
 * signed-in person's own reads skipped. Colours and the description are pushed
 * in as they are typed (sendPreviewMessage), so they never cost a reload; a
 * banner or logo saved from the dashboard goes in the same way ('images'). While
 * a fresh copy loads behind the visible one it is named PREVIEW_FRAME_NEXT_NAME,
 * so live messages reach only the visible copy; it takes the real name when it
 * is promoted.
 *
 * COST (Peter, 17 Dec 2026: nothing here may raise Vercel or Supabase use):
 * the page is loaded ONCE per dashboard visit, and again only after a SAVED
 * change that colours, description, logo and banner cannot show live (name,
 * dates, committees, roles), 2.5 s after the last one, and never while the tab
 * is hidden (it waits for the organiser to come back). The new copy loads
 * behind the old one and swaps in when ready, so the phone never flashes.
 * Nothing here writes or polls.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Share2 } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { PREVIEW_FRAME_NAME, PREVIEW_FRAME_NEXT_NAME, sendPreviewMessage } from '@/lib/previewFrame';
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
/** Reload this long after the LAST saved change, and keep the old copy up until the new one has had time to fetch its data. */
const RELOAD_AFTER_MS = 2500;
const SWAP_AFTER_LOAD_MS = 1500;
const MAX_K = 1.25;

export const PHONE_CSS = `
.lt-right,.lt-endphone{position:relative}
.lt-phone{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;height:100%;position:relative}
.lt-cpch{display:flex;align-items:baseline;justify-content:space-between;gap:10px;flex:none}
.lt-cpch h2{margin:0;font-size:18px;font-weight:800;letter-spacing:-.015em}
.lt-ed{font:700 14.5px var(--font-brand),sans-serif;color:#1C1410;background:none;border:0;padding:0 0 1px;cursor:pointer;box-shadow:0 2px 0 #1C1410}
.lt-ed:focus{outline:none}
.lt-ed:focus-visible{outline:2px solid #B6871F;outline-offset:4px;border-radius:4px}
.lt-prv{margin:0;font-size:13.5px;line-height:1.4;color:#5C5248;flex:none;text-align:center}
.lt-cpw{flex:1;min-height:0;position:relative;z-index:1}
.lt-phw{position:absolute;left:50%;width:${PHONE_W}px;height:${PHONE_H}px;transform-origin:top center}
.lt-iph{position:relative;width:${PHONE_W}px;height:${PHONE_H}px;border-radius:48px;background:linear-gradient(145deg,#3a3a3e,#0d0d0f 40%,#1c1c1f);padding:${BEZEL}px;box-shadow:0 16px 26px -16px rgba(60,44,20,.5),inset 0 0 0 1.5px #55555a;animation:lt-phoneup .7s var(--lt-ease) both}
@keyframes lt-phoneup{from{opacity:0;transform:translateY(80px)}to{opacity:1;transform:none}}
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

/** Everything the public page shows that is saved from the dashboard and that
 *  the page cannot be told live: when this moves, the page is loaded again.
 *  Colours (theme, theme_draft), the description, the logo and the banner are
 *  NOT here: they are pushed into the page as they change (sendPreviewMessage),
 *  so they never cost a reload. */
function pageSignature(data: LaunchData): string {
  const c = data.conference;
  return JSON.stringify([
    c.full_name, c.acronym,
    c.start_date, c.end_date, c.dates_tbd, c.city, c.country, c.expected_delegates, c.fee_amount, c.fee_currency, c.is_public, c.is_verified,
    data.committees.map(m => [m.id, m.name, m.abbreviation, m.logo_url, m.seats, m.topics]),
    data.roles.map(r => [r.role, r.is_enabled, r.applications_open_at, r.applications_close_at, r.fee_amount, r.fee_phases]),
  ]);
}

const STACKED = '(max-width:1100px)';

export function PhoneCard({ data, ready, onEdit, onShare }: {
  data: LaunchData;
  /** The dashboard's own reads are in: the page as it is NOW is the baseline, so loading them is not a change. */
  ready: boolean;
  /** Opens the step that edits the page; left out while that step is open. */
  onEdit?: () => void;
  /** Opens the share pop-up; null while the page is private (nothing to share yet). */
  onShare: (() => void) | null;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  // The copy on screen and the newest copy asked for. They differ only while a
  // fresh load is waiting behind the old one.
  const [shown, setShown] = useState(0);
  const [asked, setAsked] = useState(0);
  const slug = data.conference.slug;
  const sig = useMemo(() => pageSignature(data), [data]);
  const baseline = useRef<string | null>(null);
  const owed = useRef(false);

  // Size: as tall as the card allows, never wider than it.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const stacked = window.matchMedia(STACKED).matches;
      const byHeight = el.clientHeight / PHONE_H;
      const byWidth = (el.clientWidth - 4) / PHONE_W;
      const next = Math.min(stacked ? 1 : MAX_K, byWidth, Math.max(0.5, byHeight));
      setK(prev => (Math.abs(prev - next) < 0.005 ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  // A banner or logo saved from the dashboard goes straight into the visible phone.
  // The first run is the baseline (the page already shows what was saved).
  const bannerUrl = data.conference.banner_url;
  const logoUrl = data.conference.logo_url;
  const sentImages = useRef<{ banner: string | null; logo: string | null } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const now = { banner: bannerUrl ?? null, logo: logoUrl ?? null };
    const before = sentImages.current;
    sentImages.current = now;
    if (!before) return;
    if (before.banner === now.banner && before.logo === now.logo) return;
    sendPreviewMessage({
      source: 'gv-preview', type: 'images',
      ...(before.banner !== now.banner ? { banner_url: now.banner } : {}),
      ...(before.logo !== now.logo ? { logo_url: now.logo } : {}),
    });
  }, [ready, bannerUrl, logoUrl]);

  // A SAVED change the page cannot show live: load it again 2.5 s after the
  // last one, and only while this tab is visible (otherwise when it comes back).
  useEffect(() => {
    if (!ready) return;
    if (baseline.current === null) { baseline.current = sig; return; }
    if (sig === baseline.current) return;
    baseline.current = sig;
    const t = window.setTimeout(() => {
      if (document.hidden) owed.current = true;
      else setAsked(n => n + 1);
    }, RELOAD_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [sig, ready]);
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden || !owed.current) return;
      owed.current = false;
      setAsked(n => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const onLoaded = (copy: number) => {
    // The page's own data arrives just after its document: swap once it has had time.
    window.setTimeout(() => setShown(s => Math.max(s, copy)), copy === 0 ? 0 : SWAP_AFTER_LOAD_MS);
  };

  const copies = shown === asked ? [shown] : [shown, asked];

  return (
    <div className="lt-phone">
      <div className="lt-cpch"><h2>Your Page</h2>{onEdit && <button type="button" className="lt-ed" onClick={onEdit}>Edit</button>}</div>
      <div className="lt-cpw" ref={boxRef}>
        <div className="lt-phw" style={{ top: 0, transform: `translateX(-50%) scale(${k})` }}>
          <div className="lt-iph">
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
                      name={copyId === shown ? PREVIEW_FRAME_NAME : PREVIEW_FRAME_NEXT_NAME}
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
      {onShare
        ? <CrispButton size={42} onClick={onShare} style={{ width: '100%', flex: 'none' }}><Share2 size={18} />Share your page</CrispButton>
        : <p className="lt-prv">Only you can see this until you publish it</p>}
    </div>
  );
}

/** The same live page on the finished dashboard's small card: the phone's width is the card's,
 *  and the card cuts its bottom. Drawn only where that card shows (1100 px and wider), so a
 *  phone or tablet never loads a page nobody sees. */
export function PagePhone({ slug }: { slug: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const wide = window.matchMedia('(min-width:1100px)').matches && el.clientWidth > 0;
      setK(wide ? Math.min(0.92, (el.clientWidth - 30) / PHONE_W) : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={boxRef} style={{ position: 'absolute', inset: 0 }}>
      {k > 0 && (
        <div className="lt-phw" style={{ top: 2, transform: `translateX(-50%) scale(${k})` }}>
          <div className="lt-iph" style={{ animation: 'none', boxShadow: 'inset 0 0 0 1.5px #55555a' }}>
            <div className="lt-scr">
              <div className="lt-isl" />
              <div className="lt-stb"><b>9:41</b><StatusIcons /></div>
              <div className="lt-isc">
                <div className="lt-ifw">
                  <iframe name={PREVIEW_FRAME_NAME} src={`/conferences/${slug}`} title="Your conference page, as a phone shows it" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
