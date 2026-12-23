'use client';
// Gavelling Crisis: the visual kit. Gavelling's ivory and forest with crisis red
// (owner, 25 Oct 2026: "a lot more hints for red", dark red gradient sidebar, red gradient on
// bigger surfaces and some buttons, keep the green accents). Design reference:
// docs/crisis/design/crisis-dashboard.src.html. Use these pieces on every /crisis page.

import { useEffect, useState, type CSSProperties, type ReactNode, type ButtonHTMLAttributes } from 'react';
import {
  Swords, Eye, Handshake, Coins, Newspaper, User, Landmark, VenetianMask, CircleDot,
  Ship, Plane, Rocket, Shield, Fuel, ThumbsUp, Users, Package, Banknote, Radio, Wheat, Factory, Flame, Globe, LandPlot, Route,
} from 'lucide-react';
import { CRISIS_MOTION_CSS } from './motion';
import { HoverHint } from '@/components/HoverHint';

export const CK = {
  page: '#EFE3DA',
  surface: '#F5EAE2',
  card: '#FFFFFF',
  forest: '#1B3828',
  forest2: '#2C5440',
  gold: '#EED98A',
  goldDeep: '#9A6E14',
  goldMid: '#B6871F',
  ink: '#1C1410',
  inkSoft: '#4E463C',
  muted: '#7A6E5E',
  red: '#8E2424',
  red2: '#6E1A1A',
  redDeep: '#3A0E0F',
  ok: '#3D7A52',
  warn: '#B6871F',
  danger: '#A3412F',
  hair: 'rgba(110,30,30,0.12)',
  well: 'rgba(142,36,36,0.055)',
  redGrad: 'linear-gradient(165deg, #9A2A2A 0%, #6A1919 52%, #3A0E0F 100%)',
  redBtn: 'linear-gradient(180deg, #A83030, #741C1C)',
  greenBtn: 'linear-gradient(180deg, #2C5440, #1B3828)',
  redWash: 'linear-gradient(180deg, #FBEDE7 0%, #FFFFFF 150px)',
  shadow: 'inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px rgba(27,56,40,0.07), 6px 7px 18px rgba(27,56,40,0.13), 0 1px 2px rgba(27,56,40,0.05)',
  shadowSm: 'inset 0 1px 0 rgba(255,255,255,0.5), 0 1px 2px rgba(27,56,40,0.10), 0 3px 7px -2px rgba(27,56,40,0.15)',
  redShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 10px 24px rgba(58,14,15,0.25)',
  font: 'var(--font-brand), Inter, system-ui, sans-serif',
  pageBg: 'radial-gradient(1100px 620px at 100% -10%, rgba(142,36,36,0.13), transparent 62%), radial-gradient(900px 520px at -10% 110%, rgba(142,36,36,0.08), transparent 60%), #EFE3DA',
} as const;

// ─────────── Motion ───────────
// One shared block of keyframes (src/app/crisis/motion.ts), mounted once by the crisis layout.

// Phones: iOS zooms into any field under 16px (fieldStyle and the fields with their own size read --crisis-field-size,
// pop-ups included), and every Btn gets a height a thumb can hit. Desktop is untouched.
const PHONE_CSS = `
@media (max-width: 767px), (pointer: coarse) and (max-height: 500px) { :root { --crisis-field-size: 16px; } }
@media (max-width: 767px) { .cm-btn { min-height: 38px; } }
`;

export function MotionStyles() {
  return <style>{CRISIS_MOTION_CSS + PHONE_CSS}</style>;
}

/** 0 until `value` changes, then counts up on every change. Use it as a React key (or to switch a class on) so a one-off
 *  animation plays when something changed on screen, never on the first paint and never on a timer. */
export function useChangeGen(value: unknown): number {
  const [seen, setSeen] = useState(value);
  const [gen, setGen] = useState(0);
  if (seen !== value) { setSeen(value); setGen(gen + 1); }
  return gen;
}

/** A number that rolls up into place when it changes (and sits still on first paint). */
export function Tick({ value }: { value: string | number }) {
  const gen = useChangeGen(value);
  return <span key={gen} className={gen > 0 ? 'cm-tick' : undefined} style={gen > 0 ? undefined : { display: 'inline-block' }}>{value}</span>;
}

// ─────────── Scroll lock for pop-ups ───────────
// The page behind a pop-up must not scroll (owner, 30 Oct 2026). Every pop-up shell calls useScrollLock().
// html and body get overflow hidden; the scrollbar's width is added back as padding so nothing jumps; it is
// ref-counted, so a pop-up opened over another keeps the lock until the last one closes.

let scrollLocks = 0;
let scrollSaved: { html: string; body: string; pad: string } | null = null;

function lockScroll() {
  if (typeof document === 'undefined') return;
  if (scrollLocks++ > 0) return;
  const html = document.documentElement;
  const body = document.body;
  const gap = Math.max(0, window.innerWidth - html.clientWidth);
  scrollSaved = { html: html.style.overflow, body: body.style.overflow, pad: body.style.paddingRight };
  if (gap > 0) body.style.paddingRight = `${(parseFloat(getComputedStyle(body).paddingRight) || 0) + gap}px`;
  html.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
}

function unlockScroll() {
  if (typeof document === 'undefined' || scrollLocks === 0) return;
  if (--scrollLocks > 0) return;
  const saved = scrollSaved;
  scrollSaved = null;
  if (!saved) return;
  document.documentElement.style.overflow = saved.html;
  document.body.style.overflow = saved.body;
  document.body.style.paddingRight = saved.pad;
}

/** Locks the page behind a pop-up while it is mounted (or while `active` is true). Safe to nest. */
export function useScrollLock(active = true): void {
  useEffect(() => {
    if (!active) return undefined;
    lockScroll();
    return unlockScroll;
  }, [active]);
}

/** Colour of a cabinet, with a readable tint for fills. */
export function cabinetTint(hex: string, alpha = 0.22): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function Card({ children, warm, style, className, lift }: { children: ReactNode; warm?: boolean; style?: CSSProperties; className?: string; lift?: boolean }) {
  return (
    <section
      className={[className, lift ? 'cm-lift' : ''].filter(Boolean).join(' ') || undefined}
      style={{ background: warm ? CK.redWash : CK.card, borderRadius: 22, boxShadow: CK.shadow, padding: '14px 16px', minWidth: 0, ...style }}
    >
      {children}
    </section>
  );
}

export function CardTitle({ icon, children, sub, right }: { icon?: ReactNode; children: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap" style={{ marginBottom: 10 }}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2" style={{ margin: 0, fontSize: 15, fontWeight: 800, color: CK.ink }}>
          {icon && <span style={{ color: CK.red, lineHeight: 0 }}>{icon}</span>}
          {children}
        </h2>
        {sub && <p style={{ margin: '2px 0 0', fontSize: 12, color: CK.inkSoft }}>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <p style={{ margin: 0, fontSize: 10, fontWeight: 800, letterSpacing: '0.16em', color: CK.red, ...style }}>{children}</p>;
}

type BtnTone = 'green' | 'red' | 'ghost' | 'gold' | 'danger';
export function Btn({ tone = 'green', size = 'md', icon, children, style, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone; size?: 'sm' | 'md'; icon?: ReactNode }) {
  const bg: Record<BtnTone, string> = {
    green: CK.greenBtn, red: CK.redBtn, ghost: CK.card, gold: `linear-gradient(180deg, ${CK.gold}, #E2C766)`, danger: CK.card,
  };
  const color: Record<BtnTone, string> = { green: '#FFFFFF', red: '#FFF4E6', ghost: CK.forest, gold: CK.forest, danger: CK.danger };
  const ring: Record<BtnTone, string> = {
    green: CK.shadowSm, red: CK.shadowSm, gold: CK.shadowSm, ghost: `inset 0 0 0 1px ${CK.hair}`, danger: 'inset 0 0 0 1px rgba(163,65,47,0.3)',
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] cm-btn disabled:opacity-50 disabled:cursor-not-allowed ${rest.className ?? ''}`}
      style={{
        border: 0, borderRadius: size === 'sm' ? 9 : 11, padding: size === 'sm' ? '5px 10px' : '8px 14px',
        fontSize: size === 'sm' ? 12 : 13.5, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer',
        background: bg[tone], color: color[tone], boxShadow: ring[tone], fontFamily: CK.font, ...style,
      }}
    >
      {icon}
      {children}
    </button>
  );
}

/** A big number with the word beside it (CLAUDE.md: no count pills). */
export function BigCount({ n, word, color }: { n: number | string; word: string; color?: string }) {
  return (
    <span className="inline-flex items-baseline gap-2">
      <b style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: color ?? CK.ink }}><Tick value={n} /></b>
      <span style={{ fontSize: 13, fontWeight: 600, color: CK.inkSoft }}>{word}</span>
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange, ariaLabel }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void; ariaLabel: string }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex" style={{ background: CK.well, borderRadius: 11, padding: 3, gap: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{
              border: 0, padding: '5px 10px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              background: on ? CK.card : 'transparent', color: on ? CK.forest : CK.inkSoft, boxShadow: on ? CK.shadowSm : 'none', fontFamily: CK.font,
              transition: 'background-color 160ms ease, color 160ms ease, box-shadow 160ms ease',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Text input / textarea styled for crisis pages. */
export const fieldStyle: CSSProperties = {
  width: '100%', border: 0, borderRadius: 12, padding: '10px 12px', fontSize: 'var(--crisis-field-size, 14px)', lineHeight: 1.5,
  background: CK.card, color: CK.ink, boxShadow: `inset 0 0 0 1px ${CK.hair}`, fontFamily: CK.font, outline: 'none',
};

export function FieldLabel({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} style={{ display: 'block', fontSize: 12, fontWeight: 700, color: CK.inkSoft, margin: '0 0 5px' }}>
      {children}
      {hint && <span style={{ fontWeight: 500, color: CK.muted, marginLeft: 6 }}>{hint}</span>}
    </label>
  );
}

/** "14 min", "2 h 5 min", "just now". */
export function waitLabel(fromIso: string | null | undefined, nowMs: number): string {
  if (!fromIso) return '';
  const mins = Math.max(0, Math.floor((nowMs - new Date(fromIso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

/** "12 min ago" or "just now" (never "just now ago"). The one phrase for a past real-world time. */
export function agoLabel(fromIso: string | null | undefined, nowMs: number): string {
  const w = waitLabel(fromIso, nowMs);
  return w === '' || w === 'just now' ? w : `${w} ago`;
}

export function waitSeverity(fromIso: string | null | undefined, nowMs: number): 'ok' | 'late' | 'very' {
  if (!fromIso) return 'ok';
  const mins = (nowMs - new Date(fromIso).getTime()) / 60000;
  return mins >= 12 ? 'very' : mins >= 8 ? 'late' : 'ok';
}

/** In-world date/time label: "Tue 23 Oct 1962, 19:40". */
export function scenarioLabel(iso: string | null | undefined): string {
  if (!iso) return 'Not set';
  const [d, t] = iso.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, day || 1));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getUTCDay()];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getUTCMonth()];
  const hm = (t ?? '').slice(0, 5);
  return `${dow} ${day} ${mon} ${y}${hm ? `, ${hm}` : ''}`;
}

export function Skeleton({ h = 18, w = '100%', r = 10 }: { h?: number; w?: number | string; r?: number }) {
  return <span className="cm-skel" style={{ display: 'block', height: h, width: w, borderRadius: r, background: 'rgba(110,30,30,0.08)' }} />;
}

// ─────────── Signature detail: the overlapping avatar ───────────
// Same treatment as the organiser Live Status card's committee emblem (manage/[slug]/live/CommitteeCard.tsx:
// LOGO_SIZE 66, LOGO_OVERHANG 22, inset 22, drawn by components/LogoDisc.tsx): a near-white disc with a
// hairline rim and one soft forest shadow, no coloured ring, sitting ONE THIRD outside the card's top edge
// ("slightly going out", never clipped, the card keeps overflow visible). The card reserves room above it,
// the text starts to the right of it (inset + size + 12).

export function initialsOf(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Live Status disc: near-white backdrop (#FDFCF9), 0.5px rim, soft forest shadow. Initials sit on the cabinet colour. */
export function Avatar({ name, src, size = 44, color = CK.red, style }: { name: string; src?: string | null; size?: number; color?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden
      style={{
        width: size, height: size, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden',
        background: src ? '#FDFCF9' : `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 68%, #000))`,
        border: '0.5px solid rgba(221,212,192,0.5)', color: '#FFF4E6', fontWeight: 800, fontSize: Math.max(9, Math.round(size * 0.34)), letterSpacing: '0.04em',
        boxShadow: size < 30 ? '0 1px 4px rgba(27,56,40,0.18)' : '0 4px 12px rgba(27,56,40,0.15)',
        fontFamily: CK.font, ...style,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : initialsOf(name)}
    </span>
  );
}

/**
 * A card whose avatar straddles its top edge, as the Live Status committee card does: `size / 3` of the disc
 * sits outside the card (Live: 22 of 66), inset `size / 3` from the corner (Live: 22) or centred (`place="top"`).
 * The card reserves that room above itself, pads its text past the disc (inset + size + 12), and never clips.
 */
export function OverhangCard({ name, src, color, size = 56, place = 'corner', children, style, onClick, warm }: {
  name: string; src?: string | null; color?: string; size?: number; place?: 'corner' | 'top';
  children: ReactNode; style?: CSSProperties; onClick?: () => void; warm?: boolean;
}) {
  const overhang = Math.round(size / 3);
  const inset = Math.round(size / 3);
  const body = (
    <>
      <span style={{ position: 'absolute', zIndex: 2, top: -overhang, ...(place === 'top' ? { left: '50%', transform: 'translateX(-50%)' } : { left: inset }) }}>
        <Avatar name={name} src={src} size={size} color={color} />
      </span>
      {children}
    </>
  );
  const common: CSSProperties = {
    position: 'relative', overflow: 'visible', background: warm ? CK.redWash : CK.card, borderRadius: size >= 56 ? 24 : 18,
    border: '1px solid rgba(27,56,40,0.14)', boxShadow: CK.shadow, minWidth: 0,
    padding: place === 'top' ? `${size - overhang + 12}px 16px 14px` : `10px 14px 12px ${inset + size + 12}px`,
    minHeight: place === 'top' ? undefined : size - overhang + 14,
    marginTop: overhang + 6, ...style,
  };
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="cm-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] text-left w-full" style={{ ...common, cursor: 'pointer', fontFamily: CK.font, color: CK.ink }}>
        {body}
      </button>
    );
  }
  return <div style={common}>{body}</div>;
}

// ─────────── Theme and resource icons (with colours) ───────────

export const THEME_STYLE: Record<string, { Icon: typeof CircleDot; color: string }> = {
  Military: { Icon: Swords, color: '#A3412F' },
  Intelligence: { Icon: Eye, color: '#5B4A8A' },
  Diplomatic: { Icon: Handshake, color: '#2F6B5A' },
  Economic: { Icon: Coins, color: '#9A6E14' },
  Press: { Icon: Newspaper, color: '#3E6A9A' },
  Personal: { Icon: User, color: '#7A5C3E' },
  Political: { Icon: Landmark, color: '#1B3828' },
  Covert: { Icon: VenetianMask, color: '#3A0E0F' },
};

/** A theme as a small coloured chip: icon + word (not a status pill; it labels content). `iconOnly` draws just the icon in the
 *  same tinted square (the theme's name is its title and accessible name), for places where several themes must stay on one line. */
export function ThemeTag({ theme, size = 'sm', iconOnly = false }: { theme: string; size?: 'sm' | 'md'; iconOnly?: boolean }) {
  const t = THEME_STYLE[theme] ?? { Icon: CircleDot, color: CK.muted };
  const I = t.Icon;
  if (iconOnly) {
    const box = size === 'sm' ? 22 : 26;
    return (
      <HoverHint text={theme}><span role="img" aria-label={theme} className="inline-flex items-center justify-center" style={{ width: box, height: box, flex: 'none', color: t.color, background: cabinetTint(t.color, 0.1), borderRadius: 8 }}>
        <I size={size === 'sm' ? 13 : 15} strokeWidth={1.6} aria-hidden />
      </span></HoverHint>
    );
  }
  return (
    <span className="inline-flex items-center" style={{ gap: 4, fontSize: size === 'sm' ? 11.5 : 12.5, fontWeight: 700, color: t.color, background: cabinetTint(t.color, 0.1), borderRadius: 8, padding: size === 'sm' ? '2px 7px' : '3px 9px' }}>
      <I size={size === 'sm' ? 12 : 14} strokeWidth={1.6} aria-hidden />{theme}
    </span>
  );
}

/** A Lucide icon chosen from a resource's name (ships, aircraft, missiles, money, standing, oil...). */
export function resourceIcon(name: string, size = 18): ReactNode {
  const n = name.toLowerCase();
  const I = /ship|fleet|navy|vessel|boat/.test(n) ? Ship
    : /air|plane|jet|bomber/.test(n) ? Plane
    : /missile|rocket|nuclear|warhead/.test(n) ? Rocket
    : /troop|army|soldier|division|force/.test(n) ? Shield
    : /\bland\b|territor/.test(n) ? LandPlot
    : /world|global/.test(n) ? Globe
    : /seats|parliament|votes/.test(n) ? Landmark
    : /routes?\b/.test(n) ? Route
    : /oil|fuel|gas|petrol/.test(n) ? Fuel
    : /standing|approval|support|morale|popular/.test(n) ? ThumbsUp
    : /people|population|citizens/.test(n) ? Users
    : /money|budget|fund|dollar|rouble|ruble|treasury/.test(n) ? Banknote
    : /gold|coin|cash/.test(n) ? Coins
    : /intel|spy|agent/.test(n) ? Eye
    : /radio|media|press|broadcast/.test(n) ? Radio
    : /food|grain|wheat/.test(n) ? Wheat
    : /industry|factory|steel/.test(n) ? Factory
    : /unrest|riot|tension/.test(n) ? Flame
    : Package;
  return <I size={size} strokeWidth={1.5} aria-hidden />;
}
