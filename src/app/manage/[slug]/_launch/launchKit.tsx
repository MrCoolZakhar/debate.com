'use client';

/**
 * The launch track's shared look (Option C, Peter, 4 Dec 2026; the render is
 * https://claude.ai/artifact/1NTkEmaKBvtqq6tDq5qVrM). Every class is prefixed
 * `lt-` so nothing leaks into the rest of the organiser dashboard. Gavelling's
 * own colours: the organiser dashboard is a Gavelling page, never themed.
 *
 * Mounted once by LaunchDashboard (`<style>{LAUNCH_CSS}</style>`); the pieces
 * only use the class names.
 */

import type { ReactNode, CSSProperties, ButtonHTMLAttributes } from 'react';

export const LT = {
  bg: '#EDE7D8',
  surface: '#FAF8F3',
  forest: '#1B3828',
  forestMid: '#2A5A3C',
  forestLight: '#3D7A52',
  gold: '#EED98A',
  goldDeep: '#B6871F',
  goldInk: '#8A6614',
  ink: '#1C1410',
  muted: '#9A8A78',
  soft: 'color-mix(in srgb,#1C1410 72%,#FAF8F3)',
  track: '#E2DACA',
  blue: '#2F63B0',
  green: '#1d6b3c',
} as const;

export const LAUNCH_CSS = `
.lt-root{--lt-out:inset 0 1px 0 rgba(255,255,255,.75),0 0 0 1px rgba(27,56,40,.07),6px 7px 18px color-mix(in srgb,#1B3828 17%,transparent),0 1px 2px color-mix(in srgb,#1B3828 6%,transparent);--lt-outSm:inset 0 1px 0 rgba(255,255,255,.5),0 1px 2px color-mix(in srgb,#1B3828 12%,transparent),0 3px 7px -2px color-mix(in srgb,#1B3828 17%,transparent);--lt-inSm:inset 2px 2px 5px color-mix(in srgb,#1B3828 13%,transparent),inset -2px -2px 5px rgba(255,255,255,.7);--lt-soft:color-mix(in srgb,#1C1410 72%,#FAF8F3);--lt-ease:cubic-bezier(.22,1,.36,1);font-family:var(--font-brand),sans-serif;color:#1C1410;display:flex;flex-direction:column;flex:1;min-height:0}
.lt-card{background:#fff;border-radius:20px;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);position:relative}
.lt-eb{font-size:11px;font-weight:700;letter-spacing:.14em;color:#B6871F}
.lt-h2{font-size:15px;font-weight:800;line-height:1.2;margin:0}
.lt-soft{color:var(--lt-soft)}
.lt-go{height:42px;padding:0 18px;border-radius:12px;border:0;font:700 15px var(--font-brand),sans-serif;color:#fff;background:#1B3828;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 1px 2px rgba(16,34,24,.4);display:inline-flex;align-items:center;gap:8px;cursor:pointer;white-space:nowrap;flex:none;transition:transform .15s,opacity .15s}
.lt-go svg{width:16px;height:16px;stroke-width:1.8}
.lt-go:active{transform:scale(.97)}
.lt-go:focus{outline:none}
.lt-go:focus-visible{outline:3px solid #B6871F;outline-offset:2px}
.lt-go[disabled],.lt-go[aria-disabled="true"]{opacity:.55;cursor:default}
.lt-go.sm{height:32px;font-size:12.5px;padding:0 12px}
.lt-go:hover{background:#234733}
.lt-go.big{height:54px;padding:0 23px;border-radius:15px;font-size:18px}
.lt-go.big svg{width:20px;height:20px;stroke-width:2.2}
.lt-go.alt{background:#fff;color:#1C1410;box-shadow:inset 0 0 0 1px rgba(28,20,16,.18),0 1px 1px rgba(28,20,16,.06)}
.lt-go.alt:hover{background:#FAF8F3}
.lt-link{font-size:13px;font-weight:700;color:#1B3828;text-decoration:underline;text-underline-offset:3px;background:none;border:0;padding:0;cursor:pointer;font-family:inherit}
.lt-link:focus{outline:none}
.lt-link:focus-visible{outline:2px solid #B6871F;outline-offset:2px;border-radius:4px}
.lt-lab{display:block;font-size:12.5px;font-weight:600;margin:0 0 6px}
.lt-input{height:42px;width:100%;border-radius:12px;background:#FAF8F3;border:0;box-shadow:0 0 0 1px rgba(27,56,40,.14);padding:0 14px;font:500 14px var(--font-brand),sans-serif;color:#1C1410}
.lt-input:focus{outline:none;box-shadow:0 0 0 2px #1B3828}
.lt-chips{display:flex;gap:8px;flex-wrap:wrap}
.lt-chip{height:36px;padding:0 13px;border-radius:10px;display:inline-flex;align-items:center;gap:6px;font:600 13.5px var(--font-brand),sans-serif;background:#EDE7D8;box-shadow:var(--lt-inSm);border:0;color:#1C1410;cursor:pointer}
.lt-chip[aria-pressed="true"]{background:#1B3828;color:#EED98A;box-shadow:none}
.lt-chip:focus{outline:none}
.lt-chip:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-untl{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;color:#1d6b3c;margin:8px 0 12px}
.lt-untl svg{width:14px;height:14px}
.lt-stat{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--lt-soft);background:color-mix(in srgb,#EED98A 26%,#FAF8F3);border-radius:12px;padding:9px 12px}
.lt-stat b{color:#1C1410}
.lt-tile{border-radius:16px;background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.08);padding:14px;position:relative}
.lt-newfill{animation:lt-popin .6s var(--lt-ease) both}
.lt-scrim{position:fixed;inset:0;background:rgba(28,20,16,.42);z-index:60;display:grid;place-items:center;padding:20px;animation:lt-fdin .22s both}
.lt-pop{width:min(660px,100%);max-height:calc(100vh - 40px);overflow:auto;background:#F4EFE3;border-radius:24px;padding:22px 28px;box-shadow:0 40px 80px -20px rgba(0,0,0,.5);animation:lt-popin .3s cubic-bezier(.2,.8,.2,1) both;position:relative}
.lt-pop h3{margin:0;font-size:22px;font-weight:800;letter-spacing:-.01em}
.lt-iconbtn{width:32px;height:32px;border-radius:50%;background:#FAF8F3;box-shadow:var(--lt-outSm);display:grid;place-items:center;flex:none;border:0;cursor:pointer;color:#1C1410}
.lt-iconbtn:focus{outline:none}
.lt-iconbtn:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-iconbtn svg{width:16px;height:16px}
.lt-em{border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff;flex:none;overflow:hidden;background:#1B3828}
.lt-em img{width:100%;height:100%;object-fit:cover}
@keyframes lt-popin{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
@keyframes lt-fdin{from{opacity:0}to{opacity:1}}
@keyframes lt-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,#EED98A 70%,transparent)}50%{box-shadow:0 0 0 7px color-mix(in srgb,#EED98A 0%,transparent)}}
@keyframes lt-grow{from{transform:scale(.88) translateY(18px);opacity:.3}to{transform:none;opacity:1}}
@keyframes lt-barw{from{width:0}}
@keyframes lt-glw{50%{box-shadow:0 0 0 2px #E8C45A,0 0 30px 10px rgba(238,217,138,.95)}}
@keyframes lt-dsh{to{stroke-dashoffset:-28}}
@keyframes lt-stamp{0%{opacity:0;transform:scale(2.6) rotate(-25deg)}60%{opacity:1;transform:scale(.86) rotate(5deg)}100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.lt-root *{animation:none!important;transition:none!important}}
`;

/** The forest button. Sentence case, icon first. */
export function GoButton({ children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return <button type="button" {...rest} className={`lt-go ${className}`}>{children}</button>;
}

/** The primary button of every step (owner, 17 Dec 2026): "Next step" moves on. */
export function NextStepButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <GoButton className="big" onClick={onClick} disabled={disabled} aria-disabled={disabled}>
      Next step
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </GoButton>
  );
}

/** A round committee or conference mark: the logo when there is one, else
 *  the short name on forest. */
export function MarkDisc({ src, label, size = 26, color, style }: { src?: string | null; label: string; size?: number; color?: string; style?: CSSProperties }) {
  return (
    <span className="lt-em" style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.3)), background: src ? '#fff' : (color ?? LT.forest), ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" /> : label.slice(0, 4).toUpperCase()}
    </span>
  );
}

/** A pop-up in the launch track's look: one at a time, never stacked. A
 *  second step replaces its content (CLAUDE.md, owner rule). */
export function LaunchPopup({ title, onClose, onBack, children, labelId, width }: { title: ReactNode; onClose: () => void; onBack?: () => void; children: ReactNode; labelId: string; width?: number }) {
  return (
    <div className="lt-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lt-pop" style={width ? { width: `min(${width}px,100%)` } : undefined} role="dialog" aria-modal="true" aria-labelledby={labelId} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          {onBack && (
            <button type="button" className="lt-iconbtn" onClick={onBack} aria-label="Back">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </button>
          )}
          <h3 id={labelId}>{title}</h3>
          <button type="button" className="lt-iconbtn" style={{ marginLeft: 'auto' }} onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** "14 May 2027". */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** "1 April". */
export function fmtDayShort(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}
