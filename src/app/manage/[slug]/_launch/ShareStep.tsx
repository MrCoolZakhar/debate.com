'use client';

/**
 * Launch track, step 4: Share Your Conference Link. Renders the BODY of the
 * step card (the shell draws the title and the footer button): the link pill
 * and three things to share, each a live preview drawn from the conference.
 *   Delegate badge  1080 x 1080 PNG, drawn on a canvas at click time
 *   WhatsApp        copies the message and opens wa.me in a new tab
 *   QR poster       A4 portrait 1240 x 1754 PNG, drawn on a canvas at click time
 * Any action calls onShared() once it has worked. Images are loaded with
 * crossOrigin; a picture that will not load, or a canvas that taints, falls
 * back to a forest gradient instead of failing.
 */

import { useMemo, useState } from 'react';
import { Copy, Download, MessageCircle, Link2, Lock } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import PublishModal from '@/app/manage/[slug]/PublishModal';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { checkPublishReady } from '@/lib/publishReadiness';
import { encodeQr } from '@/lib/qrCode';
import { notifyOk, notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import type { LaunchData } from './launchTypes';
import { LT } from './launchKit';

const THUMB_H = 170;
const SC = 0.5;

export const SHARE_CSS = `
.lt-sh-lnk{display:flex;align-items:center;gap:8px;max-width:560px;background:#EDE7D8;box-shadow:var(--lt-inSm);border-radius:12px;padding:6px 6px 6px 12px;font-size:13px;font-weight:600;color:#1C1410}
.lt-sh-lnk>svg{width:15px;height:15px;color:#1B3828;flex:none}
.lt-sh-lnk>span{min-width:0;overflow-wrap:anywhere}
.lt-sh-lnk .lt-go{margin-left:auto;height:30px;font-size:12px;padding:0 12px;border-radius:9px}
.lt-sh-lnk .lt-go svg{width:13px;height:13px}
.lt-sh-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;max-width:760px;margin-top:14px}
.lt-sh-th{display:flex;flex-direction:column;align-items:center;gap:7px;background:none;border:0;padding:0;cursor:pointer;font:600 12.5px var(--font-brand),sans-serif;color:var(--lt-soft);text-align:center;transition:transform .15s}
.lt-sh-th:hover .lt-sh-fr{box-shadow:var(--lt-out),0 0 0 1px rgba(27,56,40,.14)}
.lt-sh-th:active{transform:scale(.98)}
.lt-sh-th:focus{outline:none}
.lt-sh-th:focus-visible .lt-sh-fr{outline:3px solid #B6871F;outline-offset:2px}
.lt-sh-th[disabled]{opacity:.6;cursor:default}
.lt-sh-fr{position:relative;overflow:hidden;border-radius:11px;background:#EDE7D8;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.08);transition:box-shadow .15s}
.lt-sh-fr>div{position:absolute;left:50%;top:0;transform-origin:50% 0;transform:translateX(-50%) scale(${SC})}
.lt-sh-lab{display:flex;align-items:center;gap:6px;color:#1C1410}
.lt-sh-lab svg{width:14px;height:14px;stroke-width:1.5}
@media (max-width:699px){.lt-sh-row{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin:14px -20px 0;padding:4px 20px 14px}.lt-sh-row::-webkit-scrollbar{display:none}.lt-sh-th{flex:none;scroll-snap-align:center}}
`;

type Conf = LaunchData['conference'];

// ── Words ─────────────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function parseDay(s: string | null | undefined): Date | null {
  if (!s) return null;
  const d = new Date(`${s.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "14 to 16 May 2027", "30 April to 2 May 2027", "Dates to be decided". */
function datesText(c: Conf): string {
  const a = c.dates_tbd ? null : parseDay(c.start_date);
  if (!a) return 'Dates to be decided';
  const b = parseDay(c.end_date);
  const one = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  if (!b || b.getTime() === a.getTime()) return one(a);
  if (a.getFullYear() !== b.getFullYear()) return `${one(a)} to ${one(b)}`;
  if (a.getMonth() !== b.getMonth()) return `${a.getDate()} ${MONTHS[a.getMonth()]} to ${one(b)}`;
  return `${a.getDate()} to ${b.getDate()} ${MONTHS[a.getMonth()]} ${a.getFullYear()}`;
}

const stripProto = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim() || 'Conference';

// ── Canvas helpers ────────────────────────────────────────────────────────

type Ctx = CanvasRenderingContext2D;
interface Look { main: string; accent: string; family: string; useImages: boolean }
interface Facts { c: Conf; dates: string; place: string; url: string; matrix: boolean[][] | null; look: Look }

function loadImg(src: string | null | undefined): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    const t = window.setTimeout(() => resolve(null), 8000);
    img.crossOrigin = 'anonymous';
    img.onload = () => { window.clearTimeout(t); resolve(img); };
    img.onerror = () => { window.clearTimeout(t); resolve(null); };
    img.src = src;
  });
}

function cover(ctx: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height);
  const dw = img.width * k, dh = img.height * k;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function forestFill(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#1B3828'); g.addColorStop(1, '#2A5A3C');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

function setFont(ctx: Ctx, weight: number, size: number, family: string) { ctx.font = `${weight} ${size}px ${family}`; }

function track(ctx: Ctx, px: number) {
  if ('letterSpacing' in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`;
}

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const t = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = word; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws centred text, stepping the size down until it fits maxLines (never cut with an ellipsis). */
function fitCentered(ctx: Ctx, text: string, o: { x: number; y: number; maxW: number; maxLines: number; start: number; min: number; weight: number; family: string; color: string; lead?: number }): number {
  let size = o.start;
  let lines: string[] = [];
  for (; size >= o.min; size -= 4) {
    setFont(ctx, o.weight, size, o.family);
    lines = wrap(ctx, text, o.maxW);
    if (lines.length <= o.maxLines && lines.every(l => ctx.measureText(l).width <= o.maxW)) break;
  }
  setFont(ctx, o.weight, Math.max(size, o.min), o.family);
  lines = wrap(ctx, text, o.maxW);
  ctx.fillStyle = o.color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const lead = (o.lead ?? 1.15) * Math.max(size, o.min);
  lines.forEach((l, i) => ctx.fillText(l, o.x, o.y + i * lead));
  return o.y + (lines.length - 1) * lead;
}

function logoDisc(ctx: Ctx, logo: HTMLImageElement | null, cx: number, cy: number, r: number, f: Facts) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fillStyle = f.look.accent; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.clip();
  if (logo) {
    const k = Math.min((r * 1.5) / logo.width, (r * 1.5) / logo.height);
    ctx.drawImage(logo, cx - (logo.width * k) / 2, cy - (logo.height * k) / 2, logo.width * k, logo.height * k);
  } else {
    ctx.fillStyle = f.look.main; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    setFont(ctx, 800, r * 0.62, f.look.family);
    ctx.fillText(f.c.acronym.slice(0, 4).toUpperCase(), cx, cy);
  }
  ctx.restore();
}

function drawQr(ctx: Ctx, matrix: boolean[][], x: number, y: number, size: number, ink: string) {
  const dim = matrix.length + 4;
  const cell = size / dim;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = ink;
  matrix.forEach((row, ry) => row.forEach((dark, rx) => {
    if (dark) ctx.fillRect(x + (rx + 2) * cell, y + (ry + 2) * cell, Math.ceil(cell), Math.ceil(cell));
  }));
}

function darken(ctx: Ctx, x: number, y: number, w: number, h: number, from: number, to: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(10,20,14,${from})`); g.addColorStop(1, `rgba(10,20,14,${to})`);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}

async function drawBadge(f: Facts): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1080;
  const ctx = cv.getContext('2d'); if (!ctx) throw new Error('canvas');
  const [banner, logo] = f.look.useImages ? await Promise.all([loadImg(f.c.banner_url), loadImg(f.c.logo_url)]) : [null, null];
  if (banner) cover(ctx, banner, 0, 0, 1080, 1080); else forestFill(ctx, 0, 0, 1080, 1080);
  darken(ctx, 0, 0, 1080, 1080, 0.45, 0.9);
  logoDisc(ctx, logo, 540, 250, 120, f);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,.85)'; setFont(ctx, 700, 34, f.look.family); track(ctx, 7);
  ctx.fillText("I'M APPLYING TO", 540, 500); track(ctx, 0);
  const acr = f.c.acronym.toUpperCase();
  fitCentered(ctx, acr, { x: 540, y: 660, maxW: 920, maxLines: 1, start: 200, min: 80, weight: 800, family: f.look.family, color: '#FFFFFF' });
  const nameEnd = fitCentered(ctx, f.c.full_name, { x: 540, y: 740, maxW: 880, maxLines: 2, start: 46, min: 28, weight: 600, family: f.look.family, color: 'rgba(255,255,255,.92)' });
  fitCentered(ctx, [f.dates, f.c.city].filter(Boolean).join('  ·  '), { x: 540, y: nameEnd + 70, maxW: 880, maxLines: 1, start: 38, min: 24, weight: 700, family: f.look.family, color: f.look.accent });
  ctx.fillStyle = f.look.accent; ctx.fillRect(480, 950, 120, 6);
  fitCentered(ctx, `Apply at ${f.url}`, { x: 540, y: 1018, maxW: 920, maxLines: 1, start: 40, min: 24, weight: 700, family: f.look.family, color: '#FFFFFF' });
  return cv;
}

async function drawPoster(f: Facts): Promise<HTMLCanvasElement> {
  const W = 1240, H = 1754;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); if (!ctx) throw new Error('canvas');
  const [banner, logo] = f.look.useImages ? await Promise.all([loadImg(f.c.banner_url), loadImg(f.c.logo_url)]) : [null, null];
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  if (banner) { cover(ctx, banner, 0, 0, W, 470); darken(ctx, 0, 0, W, 470, 0.1, 0.45); } else forestFill(ctx, 0, 0, W, 470);
  ctx.fillStyle = f.look.accent; ctx.fillRect(0, 470, W, 10);
  logoDisc(ctx, logo, W / 2, 470, 120, f);
  const nameEnd = fitCentered(ctx, f.c.full_name, { x: W / 2, y: 690, maxW: 1020, maxLines: 2, start: 80, min: 44, weight: 800, family: f.look.family, color: '#1C1410', lead: 1.1 });
  fitCentered(ctx, [f.dates, f.place].filter(Boolean).join('  ·  '), { x: W / 2, y: nameEnd + 66, maxW: 1020, maxLines: 1, start: 44, min: 28, weight: 600, family: f.look.family, color: '#5B4F44' });
  const qs = 620, qx = (W - qs) / 2, qy = 930;
  ctx.fillStyle = f.look.accent; ctx.beginPath(); ctx.roundRect(qx - 18, qy - 18, qs + 36, qs + 36, 34); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(qx, qy, qs, qs, 20); ctx.clip();
  if (f.matrix) drawQr(ctx, f.matrix, qx, qy, qs, '#1C1410'); else { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(qx, qy, qs, qs); }
  ctx.restore();
  fitCentered(ctx, 'Scan to apply', { x: W / 2, y: 1660, maxW: 1000, maxLines: 1, start: 76, min: 40, weight: 800, family: f.look.family, color: f.look.main });
  fitCentered(ctx, f.url, { x: W / 2, y: 1722, maxW: 1000, maxLines: 1, start: 38, min: 24, weight: 600, family: f.look.family, color: '#5B4F44' });
  return cv;
}

function toPng(cv: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try { cv.toBlob(b => (b ? resolve(b) : reject(new Error('blob'))), 'image/png'); } catch (e) { reject(e); }
  });
}

async function makePng(draw: (f: Facts) => Promise<HTMLCanvasElement>, f: Facts): Promise<Blob> {
  try { return await toPng(await draw(f)); } catch {
    return toPng(await draw({ ...f, look: { ...f.look, useImages: false } }));
  }
}

function download(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 4000);
}

// ── Thumbnails (DOM, drawn at 2x and scaled by SC) ────────────────────────

function QrSvg({ matrix, size }: { matrix: boolean[][]; size: number }) {
  const dim = matrix.length + 4;
  let d = '';
  matrix.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + 2} ${y + 2}h1v1h-1z`; }));
  return (
    <svg aria-hidden viewBox={`0 0 ${dim} ${dim}`} width={size} height={size} shapeRendering="crispEdges" style={{ display: 'block', background: '#fff' }}>
      <path d={d} fill="#1C1410" />
    </svg>
  );
}

const bannerBg = (src: string | null, overlay: string, fallback: string): React.CSSProperties => ({
  background: src ? `${overlay}, url("${src}") center/cover` : fallback,
});

function Disc({ src, label, size, accent, main }: { src: string | null; label: string; size: number; accent: string; main: string }) {
  return (
    <span style={{ width: size, height: size, borderRadius: '50%', background: '#fff', boxShadow: `0 0 0 3px ${accent}`, display: 'grid', placeItems: 'center', overflow: 'hidden', flex: 'none', color: main, fontWeight: 800, fontSize: size * 0.3 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" style={{ width: '78%', height: '78%', objectFit: 'contain' }} /> : label.slice(0, 4).toUpperCase()}
    </span>
  );
}

function BadgeThumb({ f }: { f: Facts }) {
  const { c, look } = f;
  const fs = Math.max(26, Math.min(58, 290 / (Math.max(c.acronym.length, 3) * 0.66)));
  return (
    <div style={{ width: 340, height: 340, ...bannerBg(c.banner_url, 'linear-gradient(rgba(10,20,14,.45),rgba(10,20,14,.9))', 'linear-gradient(135deg,#1B3828,#2A5A3C)'), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 22, textAlign: 'center', color: '#fff', fontFamily: 'var(--font-brand),sans-serif' }}>
      <Disc src={c.logo_url} label={c.acronym} size={64} accent={look.accent} main={look.main} />
      <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '.22em', marginTop: 8, opacity: .85 }}>I&apos;M APPLYING TO</div>
      <div style={{ fontSize: fs, fontWeight: 800, lineHeight: 1 }}>{c.acronym.toUpperCase()}</div>
      <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{c.full_name}</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: look.accent }}>{[f.dates, c.city].filter(Boolean).join(' · ')}</div>
      <div style={{ fontSize: 10.5, fontWeight: 700, marginTop: 8, overflowWrap: 'anywhere' }}>Apply at {f.url}</div>
    </div>
  );
}

function WaThumb({ f, intro }: { f: Facts; intro: string }) {
  const { c, look } = f;
  return (
    <div style={{ width: 340, height: 340, background: '#ECE5DD', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 14px', fontFamily: 'var(--font-brand),sans-serif' }}>
      <div style={{ alignSelf: 'flex-end', maxWidth: 296, background: '#DCF8C6', borderRadius: '10px 10px 2px 10px', padding: 5, fontSize: 12, color: '#111', boxShadow: '0 1px 1px rgba(0,0,0,.12)' }}>
        <div style={{ background: '#cfe9bb', borderRadius: 7, overflow: 'hidden', marginBottom: 5 }}>
          <div style={{ height: 96, ...bannerBg(c.banner_url, 'linear-gradient(rgba(10,20,14,.15),rgba(10,20,14,.35))', `linear-gradient(135deg,${look.main},${look.main}aa)`), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#fff', fontWeight: 800, fontSize: 18 }}>
            <Disc src={c.logo_url} label={c.acronym} size={38} accent={look.accent} main={look.main} />
          </div>
          <div style={{ padding: '6px 8px', fontSize: 11, overflowWrap: 'anywhere' }}><b style={{ display: 'block', fontSize: 12 }}>{c.full_name}</b>{f.dates}</div>
        </div>
        <p style={{ margin: '0 4px 2px', lineHeight: 1.4, overflowWrap: 'anywhere' }}>{intro}. Apply here:</p>
        <p style={{ margin: '0 4px 2px', color: '#0b6b5f', fontWeight: 600, overflowWrap: 'anywhere' }}>{f.url}</p>
        <small style={{ display: 'block', textAlign: 'right', fontSize: 9.5, color: '#667', marginRight: 4 }}>18:42</small>
      </div>
    </div>
  );
}

function PosterThumb({ f }: { f: Facts }) {
  const { c, look } = f;
  return (
    <div style={{ width: 240, height: 340, background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', fontFamily: 'var(--font-brand),sans-serif', position: 'relative', overflow: 'hidden' }}>
      <div style={{ width: '100%', height: 76, flex: 'none', borderBottom: `3px solid ${look.accent}`, ...bannerBg(c.banner_url, 'linear-gradient(rgba(10,20,14,.1),rgba(10,20,14,.35))', `linear-gradient(135deg,${look.main},${look.main}aa)`) }} />
      <div style={{ marginTop: -22 }}><Disc src={c.logo_url} label={c.acronym} size={44} accent={look.accent} main={look.main} /></div>
      <div style={{ fontSize: 13, fontWeight: 800, color: '#1C1410', margin: '8px 14px 0', lineHeight: 1.15, overflowWrap: 'anywhere' }}>{c.full_name}</div>
      <div style={{ fontSize: 8.5, fontWeight: 600, color: '#5B4F44', margin: '3px 14px 8px' }}>{[f.dates, f.place].filter(Boolean).join(' · ')}</div>
      <div style={{ padding: 5, background: look.accent, borderRadius: 9 }}>
        {f.matrix ? <QrSvg matrix={f.matrix} size={104} /> : <div style={{ width: 104, height: 104, background: '#fff' }} />}
      </div>
      <div style={{ fontSize: 14, fontWeight: 800, color: look.main, marginTop: 8 }}>Scan to apply</div>
      <div style={{ fontSize: 8.5, fontWeight: 600, color: '#5B4F44', overflowWrap: 'anywhere', padding: '0 10px' }}>{f.url}</div>
    </div>
  );
}

function Thumb({ w, label, icon, onClick, disabled, children }: { w: number; label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className="lt-sh-th" onClick={onClick} disabled={disabled} aria-label={label}>
      <span className="lt-sh-fr" style={{ width: w * SC, height: THUMB_H }}>
        <div style={{ width: w, height: THUMB_H / SC }}>{children}</div>
      </span>
      <span className="lt-sh-lab">{icon}{label}</span>
    </button>
  );
}

// ── The step ──────────────────────────────────────────────────────────────

/**
 * A page that is not public (a draft) has nothing to share yet: one card with
 * Publish, which is the manage header's own Publish (the same banner check,
 * then PublishModal, which makes the one verified write). Nothing here copies,
 * downloads or stamps the step.
 */
function PrivateCard({ conference }: { conference: LaunchData['conference'] }) {
  const { refreshConferenceQuiet } = useManage();
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);

  const publish = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired. Please sign in again.', 'publish'); return; }
      const ready = await checkPublishReady(client, conference.id, conference);
      if (ready.error) { notifyErr(friendlyError(ready.error, 'Could not check your conference. Try again in a moment.'), 'publish'); return; }
      if (ready.sentence) { notifyErr(ready.sentence, 'publish'); return; }
      setOpen(true);
    } finally { setChecking(false); }
  };

  return (
    <div>
      <div className="lt-stat" style={{ maxWidth: 560, marginBottom: 16 }}>
        <Lock size={16} strokeWidth={1.5} color="#B6871F" aria-hidden />
        <span><b>Your page is private.</b> Publish it so people can open the link.</span>
      </div>
      <button type="button" className="lt-go" onClick={() => void publish()} disabled={checking}>
        {checking ? 'Checking' : 'Publish'}
      </button>
      {open && (
        <PublishModal
          conference={conference}
          onClose={() => setOpen(false)}
          onPublished={() => { void refreshConferenceQuiet().then(() => setOpen(false)); }}
        />
      )}
    </div>
  );
}

export function ShareStep({ data, onShared }: { data: LaunchData; onShared: () => void }) {
  const c = data.conference;
  const [busy, setBusy] = useState<'badge' | 'qr' | null>(null);

  const facts = useMemo<Facts>(() => {
    const url = stripProto(data.publicUrl);
    let matrix = encodeQr(data.publicUrl);
    if (!matrix) matrix = encodeQr(`https://gavelling.com/conferences/${c.slug}`);
    return {
      c, url, matrix,
      dates: datesText(c),
      place: c.city || '',
      look: { main: c.theme?.main || LT.forest, accent: c.theme?.accent || LT.gold, family: 'Inter, sans-serif', useImages: true },
    };
  }, [c, data.publicUrl]);

  const intro = `Applications for ${c.full_name} are open! ${facts.dates}${c.city ? `, ${c.city}` : ''}`;
  const message = `${intro}. Apply here: ${data.publicUrl}`;

  const withFont = async (): Promise<Facts> => {
    let family = 'Inter, sans-serif';
    try {
      const v = getComputedStyle(document.body).getPropertyValue('--font-brand').trim();
      if (v) family = `${v}, Inter, sans-serif`;
      await Promise.all([document.fonts.load(`800 40px ${family}`), document.fonts.load(`600 40px ${family}`), document.fonts.ready]);
    } catch { /* the fallback family draws */ }
    return { ...facts, look: { ...facts.look, family } };
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(data.publicUrl);
      notifyOk('Link copied', 'launch-share');
      onShared();
    } catch (err) { notifyErr(friendlyError(err, 'Could not copy the link'), 'launch-share'); }
  };

  const makePicture = async (kind: 'badge' | 'qr') => {
    if (busy) return;
    setBusy(kind);
    try {
      const f = await withFont();
      const blob = await makePng(kind === 'badge' ? drawBadge : drawPoster, f);
      download(blob, `${safeName(c.acronym)} ${kind === 'badge' ? 'delegate badge' : 'QR poster'}.png`);
      notifyOk(kind === 'badge' ? 'Badge downloaded' : 'Poster downloaded', 'launch-share');
      onShared();
    } catch (err) {
      notifyErr(friendlyError(err, 'Could not make the picture'), 'launch-share');
    } finally { setBusy(null); }
  };

  const shareWhatsApp = async () => {
    // Opened inside the click, before any await, so the pop-up blocker lets it through.
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(message);
      notifyOk('Message copied', 'launch-share');
    } catch { /* the message is already in WhatsApp */ }
    onShared();
  };

  if (!c.is_public) return <PrivateCard conference={c} />;

  return (
    <div>
      <div className="lt-sh-lnk">
        <Link2 aria-hidden strokeWidth={1.5} />
        <span>{facts.url}</span>
        <button type="button" className="lt-go" onClick={copyLink}><Copy aria-hidden strokeWidth={1.5} />Copy</button>
      </div>
      <div className="lt-sh-row">
        <Thumb w={340} label="Delegate badge" icon={<Download aria-hidden />} onClick={() => makePicture('badge')} disabled={busy === 'badge'}>
          <BadgeThumb f={facts} />
        </Thumb>
        <Thumb w={340} label="WhatsApp message" icon={<MessageCircle aria-hidden />} onClick={shareWhatsApp}>
          <WaThumb f={facts} intro={intro} />
        </Thumb>
        <Thumb w={240} label="QR poster" icon={<Download aria-hidden />} onClick={() => makePicture('qr')} disabled={busy === 'qr'}>
          <PosterThumb f={facts} />
        </Thumb>
      </div>
    </div>
  );
}
