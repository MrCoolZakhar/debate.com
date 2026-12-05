'use client';

// Door 5 of the advent calendar (owners, 4 Dec 2026): Peter's wallpapers, 10 for laptop and 9 for phone,
// free to download. Drawn inside AdventDialog's card stage under "Back to the calendar" (design canvas
// "Advent Door 5: Wallpapers", boards Main, Phone and Mobile). Costs first: every picture is a plain public
// object URL on Supabase's CDN; the grid loads the small -thumb.webp files (lazy), the big preview the
// -preview.webp of the selected one, and the full JPEG is fetched only by the Download link. No frames:
// each picture is the image itself with a soft shadow and a faint gold ring. Nothing here writes anything.

import { useState, type CSSProperties } from 'react';
import { Check, Download } from 'lucide-react';
import { GoldWord } from '@/components/BrandHeading';
import {
  DEFAULT_WALLPAPER, LAPTOP_LAYOUT, PHONE_ROWS, findWallpaper, wallpaperDownloadUrl, wallpaperSize, wallpaperUrls, wallpapersOf,
  type Wallpaper, type WallpaperKind,
} from '@/lib/adventWallpapers';

const CSS = `
.wp{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:18px;padding:18px 24px 20px;color:#F3EEDF;
  background:radial-gradient(90% 70% at 50% -12%,rgba(238,217,138,.30),transparent 62%),#0F2418;box-shadow:inset 0 0 0 2px rgba(238,217,138,.22),0 20px 44px rgba(0,0,0,.5)}
.wp-head{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px}
.wp-title{grid-column:2;text-align:center}
.wp-title .av-px{margin:0;font-size:10px;color:#EED98A}
.wp-title h2{margin:6px 0 0;font-size:clamp(24px,2.6vw,32px);font-weight:800;line-height:1.1;letter-spacing:-.02em;color:#FBF7EC}
.wp-switch{grid-column:3;justify-self:end;display:inline-flex;gap:4px;padding:4px;border-radius:12px;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 1px rgba(238,217,138,.35)}
.wp-opt{border:0;border-radius:9px;padding:8px 14px;background:transparent;color:#E9DFC4;font:800 14px var(--font-brand),Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:baseline;gap:6px}
.wp-opt span{font-weight:500;opacity:.75}
.wp-opt[aria-pressed="true"]{background:#EED98A;color:#2A2205;box-shadow:0 2px 0 #9C7128}
.wp-body{flex:1 1 auto;min-height:0;display:grid;gap:28px;padding-top:14px}
.wp-laptop .wp-body{grid-template-columns:minmax(0,1fr) 430px}
.wp-phone .wp-body{grid-template-columns:minmax(0,1fr) 230px}
.wp-left{min-width:0;min-height:0;container-type:size;display:flex;align-items:center;justify-content:center}
.wp-grid{--tw:min(calc((100cqw - 40px) / 3),calc((100cqh - 74px) / 4 * 1.6));display:grid;grid-template-columns:repeat(3,var(--tw));gap:20px;padding-top:14px}
.wp-prows{--pw:min(100px,calc((100cqw - 104px) / 5),calc((100cqh - 54px) / 2 * 0.4614));display:flex;flex-direction:column;align-items:center;gap:26px;padding-top:14px}
.wp-prow{display:flex;justify-content:center;gap:26px}
.wp-th{position:relative;border:0;padding:0;margin:0;background:transparent;border-radius:10px;cursor:pointer;box-shadow:0 8px 18px rgba(0,0,0,.45),0 0 0 1px rgba(238,217,138,.18);transition:box-shadow .2s ease}
.wp-grid .wp-th{width:var(--tw);aspect-ratio:16/10}
.wp-prows .wp-th{width:var(--pw);aspect-ratio:1290/2796}
.wp-th img{display:block;width:100%;height:100%;object-fit:cover;border-radius:10px}
.wp-th:hover{box-shadow:0 8px 18px rgba(0,0,0,.45),0 0 0 2px rgba(238,217,138,.5)}
.wp-th[aria-pressed="true"]{box-shadow:0 0 0 3px #EED98A,0 0 22px rgba(238,217,138,.6),0 8px 18px rgba(0,0,0,.45)}
.wp-tick{position:absolute;left:50%;top:-11px;transform:translateX(-50%);width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:#EED98A;color:#2A2205;box-shadow:0 2px 0 #9C7128}
.wp-right{min-width:0;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}
.wp-prev{flex:0 1 auto;min-height:0;width:100%;height:var(--ph);container-type:size;display:flex;align-items:flex-end;justify-content:center}
.wp-laptop .wp-prev{--ph:269px}
.wp-phone .wp-prev{--ph:351px}
.wp-prev img{display:block;width:auto;height:auto;max-width:100cqw;max-height:100cqh;border-radius:14px;box-shadow:0 8px 18px rgba(0,0,0,.45),0 0 0 1px rgba(238,217,138,.18)}
.wp-plaque{flex:none;max-width:100%;text-align:center;border-radius:6px;padding:8px 16px;color:#2A1C08;background:linear-gradient(180deg,#EED58A,#C49A47);box-shadow:0 3px 0 rgba(0,0,0,.35)}
.wp-plaque b{display:block;font-size:14px;font-weight:800;line-height:1.3}
.wp-plaque small{display:block;margin-top:2px;font-size:12px;font-weight:600;line-height:1.3}
.wp-dl{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:46px;padding:0 22px;border-radius:12px;background:#EED98A;color:#2A2205;font:800 15px var(--font-brand),Inter,sans-serif;text-decoration:none;box-shadow:0 4px 0 #B9A24B}
.wp-dl:hover{background:#F4E4A6}
.wp-dl:active{transform:translateY(2px);box-shadow:0 2px 0 #B9A24B}
.wp-free{flex:none;margin:2px 0 0;font-size:13px;line-height:1.4;text-align:center;color:#C9C2AE}
@media (max-width:719px){
  .wp{padding:14px 14px 16px}
  .wp-head{display:flex;flex-direction:column;gap:10px}
  .wp-title h2{font-size:24px}
  .wp-switch{justify-self:auto}
  .wp-laptop .wp-body,.wp-phone .wp-body{display:flex;flex-direction:column;gap:10px;padding-top:8px}
  .wp-left{flex:none;container-type:normal;display:block;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;margin:0 -14px}
  .wp-left::-webkit-scrollbar{display:none}
  .wp-grid,.wp-prows{display:flex;flex-direction:row;align-items:flex-start;gap:12px;width:max-content;padding:14px 16px 10px}
  .wp-prow{display:contents}
  .wp-grid .wp-th{width:96px}
  .wp-prows .wp-th{width:52px}
  .wp-right{flex:1 1 auto;justify-content:flex-start;gap:10px}
  .wp-prev,.wp-laptop .wp-prev,.wp-phone .wp-prev{--ph:400px;flex:0 1 auto}
  .wp-prev{align-items:center}
}
`;

const COUNTS: Record<WallpaperKind, number> = { laptop: wallpapersOf('laptop').length, phone: wallpapersOf('phone').length };

function Thumb({ w, selected, onPick, style }: { w: Wallpaper; selected: boolean; onPick: () => void; style?: CSSProperties }) {
  const { thumb } = wallpaperUrls(w);
  const tall = w.kind === 'phone';
  return (
    <button type="button" className="wp-th" aria-pressed={selected} aria-label={w.title} onClick={onPick} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a plain CDN object URL on purpose (no next/image, no render route) */}
      <img src={thumb} alt="" width={tall ? 100 : 160} height={tall ? 217 : 100} loading="lazy" decoding="async" />
      {selected ? <span className="wp-tick" aria-hidden><Check size={14} strokeWidth={3} /></span> : null}
    </button>
  );
}

export default function WallpapersDoorCard() {
  const [kind, setKind] = useState<WallpaperKind>('laptop');
  const [picked, setPicked] = useState<Record<WallpaperKind, string>>(DEFAULT_WALLPAPER);
  const sel = findWallpaper(kind, picked[kind]);
  const pick = (no: string) => setPicked((m) => ({ ...m, [kind]: no }));

  return (
    <div className={`wp wp-${kind}`}>
      <style>{CSS}</style>
      <div className="wp-head">
        <div className="wp-title">
          <p className="av-px">GIFT 5 · WALLPAPERS</p>
          <h2>Pick Your <GoldWord tone="dark">Wallpaper</GoldWord></h2>
        </div>
        <div className="wp-switch" role="group" aria-label="Wallpaper size">
          {(['laptop', 'phone'] as const).map((k) => (
            <button key={k} type="button" className="wp-opt" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'laptop' ? 'Laptop' : 'Phone'}<span>{COUNTS[k]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="wp-body">
        <div className="wp-left">
          {kind === 'laptop' ? (
            <div className="wp-grid" role="group" aria-label="Laptop wallpapers">
              {wallpapersOf('laptop').map((w) => {
                const at = LAPTOP_LAYOUT[w.no];
                return (
                  <Thumb key={w.no} w={w} selected={w.no === sel.no} onPick={() => pick(w.no)}
                    style={{ gridRow: at?.row, gridColumn: at?.col, order: Number(w.no) }} />
                );
              })}
            </div>
          ) : (
            <div className="wp-prows" role="group" aria-label="Phone wallpapers">
              {PHONE_ROWS.map((row, i) => (
                <div key={i} className="wp-prow">
                  {row.map((no) => {
                    const w = findWallpaper('phone', no);
                    return <Thumb key={no} w={w} selected={no === sel.no} onPick={() => pick(no)} style={{ order: Number(no) }} />;
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="wp-right">
          <div className="wp-prev">
            {/* eslint-disable-next-line @next/next/no-img-element -- the -preview.webp straight from the CDN; the JPEG is never shown */}
            <img key={sel.kind + sel.no} src={wallpaperUrls(sel).preview} alt={sel.title} width={sel.width} height={sel.height} decoding="async" />
          </div>
          <div className="wp-plaque">
            <b>{sel.title}</b>
            <small>No. {sel.no} · {sel.width} × {sel.height} · {wallpaperSize(sel)}</small>
          </div>
          <a className="wp-dl" href={wallpaperDownloadUrl(sel)} download={`Gavelling-${sel.kind}-${sel.slug}.jpg`}>
            <Download size={18} strokeWidth={2} aria-hidden />
            Download wallpaper
          </a>
          <p className="wp-free">Free to download as many as you want. Happy Gavelling!</p>
        </div>
      </div>
    </div>
  );
}
