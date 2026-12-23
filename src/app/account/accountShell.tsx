'use client';

// The /account look (Peter, 23 Dec 2026: "minor clean up and new branding, do not change
// anything crazily"). Every account page is built from the same pieces:
//
//   <AccountHero>   the page's name, once, and its buttons. No band, caption or emoji.
//   <RaisedCard>    the site's white card: radius 20, a soft brown shadow.
//   <StatBlock>     a count as a BIG number with its word beside it (never a pill).
//
// New buttons use CrispButton. `gv-acct-btn` and `gv-acct-btn2` are the same button as a class,
// for the money cards that already carry it; `gv-acct-rim` is the round disc on the photo, and
// `DuoIcon` a Lucide glyph drawn as a forest line over a gold fill.

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { OUTFIT, T, W } from './accountUi';

export const FOREST = '#1B3828';
export const FOREST_MID = '#2A5A3C';
export const GOLD = '#EED98A';
/** Small gold words and figures: 4.5 to 1 on white and on the page. */
export const DEEP_GOLD = '#7A5A20';
export const INK = '#1C1410';
export const INK_SOFT = '#5A5046';
export const RULE = '#DDD4C0';
export const IVORY = '#FAF8F3';

/** The card's shadow, at rest and under the pointer. */
export const RAISED = '0 1px 2px rgba(60,44,20,.10), 0 8px 22px -10px rgba(60,44,20,.22)';
export const RAISED_HOVER = '0 2px 4px rgba(60,44,20,.12), 0 18px 34px -14px rgba(60,44,20,.4)';
/** A pressed-in well (inputs, tracks). */
export const INSET = 'inset 2px 2px 5px rgba(27,56,40,0.10), inset -2px -2px 5px rgba(255,255,255,0.8)';

// ── Shared CSS, mounted once by the account layout ──────────────────────────

export function AccountStyles() {
  return (
    <style>{`
      .gv-acct-btn,.gv-acct-btn2{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:12px;border:none;cursor:pointer;
        font-family:${OUTFIT};font-size:15px;font-weight:700;text-decoration:none;white-space:nowrap;transition:background-color 150ms ease-out,transform 150ms ease-out}
      .gv-acct-btn{background:#1B3828;color:#FFFFFF;box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 1px 2px rgba(16,34,24,0.4)}
      .gv-acct-btn:hover:not(:disabled){background:#234733}
      .gv-acct-btn2{background:#FFFFFF;color:${INK};box-shadow:inset 0 0 0 1px rgba(28,20,16,0.18),0 1px 1px rgba(28,20,16,0.06)}
      .gv-acct-btn2:hover:not(:disabled){background:${IVORY}}
      .gv-acct-btn:active:not(:disabled),.gv-acct-btn2:active:not(:disabled){transform:scale(0.96)}
      .gv-acct-btn:disabled,.gv-acct-btn2:disabled{opacity:0.5;cursor:default}
      .gv-acct-btn:focus,.gv-acct-btn2:focus,.gv-acct-rim:focus{outline:none}
      .gv-acct-btn:focus-visible,.gv-acct-btn2:focus-visible,.gv-acct-rim:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
      .gv-acct-rim{display:inline-flex;align-items:center;justify-content:center;border-radius:9999px;cursor:pointer;color:${FOREST};border:none;
        background:linear-gradient(180deg,#FFFFFF 0%,#F2EDE1 100%);
        box-shadow:inset 0 1px 0 #FFFFFF,0 0 0 1px rgba(27,56,40,0.13),0 0 0 4px rgba(237,231,216,0.9),0 0 0 5px rgba(27,56,40,0.08),0 6px 14px -4px rgba(27,56,40,0.28);
        transition:transform 150ms ease-out,box-shadow 150ms ease-out}
      .gv-acct-rim:hover:not(:disabled){transform:translateY(-1px)}
      .gv-acct-rim:active:not(:disabled){transform:scale(0.96)}
      .gv-acct-link{color:${FOREST};font-weight:700;text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:2px}
      .gv-acct-link:hover{color:${FOREST_MID}}
      .gv-acct-card-link{transition:box-shadow 220ms cubic-bezier(0.22,1,0.36,1),transform 220ms cubic-bezier(0.22,1,0.36,1)}
      .gv-acct-card-link:hover{box-shadow:${RAISED_HOVER} !important;transform:translateY(-2px)}
      @media (prefers-reduced-motion:reduce){
        .gv-acct-btn,.gv-acct-btn2,.gv-acct-rim,.gv-acct-card-link{transition:none}
        .gv-acct-card-link:hover,.gv-acct-rim:hover{transform:none}
      }
    `}</style>
  );
}

// ── Page title ───────────────────────────────────────────────────────────────

export function AccountHero({ title, aside, children }: {
  title: string;
  /** The page's buttons, at the end of the row (under the title on a phone). */
  aside?: React.ReactNode;
  /** A line the page needs under its title (rare). */
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-5 md:mb-6">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <h1
          className="[overflow-wrap:anywhere]"
          style={{ margin: 0, fontFamily: OUTFIT, fontWeight: 800, fontSize: 'clamp(28px, 6vw, 38px)', lineHeight: 1.1, letterSpacing: '-0.025em', color: INK }}
        >
          {title}
        </h1>
        {aside && <div className="flex flex-wrap items-center gap-2.5">{aside}</div>}
      </div>
      {children}
    </header>
  );
}

// ── Cards ────────────────────────────────────────────────────────────────────

export function RaisedCard({
  children, className = '', style, as: As = 'section', ...rest
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: 'section' | 'div' | 'article';
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <As
      className={`rounded-[20px] p-5 md:p-7 ${className}`}
      style={{ background: '#FFFFFF', boxShadow: RAISED, ...style }}
      {...rest}
    >
      {children}
    </As>
  );
}

/** A card heading: the title and, at the end of the row, an aside. */
export function CardHead({ title, aside }: { title: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-5">
      <h2
        className="min-w-0 [overflow-wrap:anywhere]"
        style={{ margin: 0, fontFamily: OUTFIT, fontWeight: W.section + 100, fontSize: `clamp(19px, 4.6vw, ${T.section}px)`, lineHeight: 1.2, letterSpacing: '-0.01em', color: INK }}
      >
        {title}
      </h2>
      {aside && <div className="flex-shrink-0">{aside}</div>}
    </div>
  );
}

// ── Stat block ───────────────────────────────────────────────────────────────

/** The BIG number with the word beside it. Pass `href` to make the whole block a link. */
export function StatBlock({ value, word, href, ariaLabel, className = '' }: {
  value: React.ReactNode;
  word: string;
  href?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const inner = (
      <p className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5" style={{ margin: 0 }}>
        <span
          style={{
            fontFamily: OUTFIT, fontWeight: 800, fontSize: 'clamp(34px, 5vw, 46px)', lineHeight: 1,
            letterSpacing: '-0.03em', color: FOREST, fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </span>
        <span style={{ fontFamily: OUTFIT, fontWeight: W.label, fontSize: T.body + 1, color: INK }}>{word}</span>
      </p>
  );
  const cls = `block rounded-[20px] p-5 ${className}`;
  const style: React.CSSProperties = { background: '#FFFFFF', boxShadow: RAISED, textDecoration: 'none', color: 'inherit' };
  if (href) {
    return (
      <Link href={href} aria-label={ariaLabel} className={`${cls} gv-acct-card-link focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2`} style={style}>
        {inner}
      </Link>
    );
  }
  return <div className={cls} style={style} aria-label={ariaLabel}>{inner}</div>;
}

// ── Duotone icon ─────────────────────────────────────────────────────────────

/** A Lucide glyph as a forest line over a soft gold fill. */
export function DuoIcon({ Icon, size = 18, active = false }: { Icon: LucideIcon; size?: number; active?: boolean }) {
  return (
    <Icon
      aria-hidden
      size={size}
      strokeWidth={2}
      fill={active ? 'rgba(238,217,138,0.85)' : 'rgba(238,217,138,0.5)'}
      style={{ color: active ? FOREST : '#3D5A48', flexShrink: 0 }}
    />
  );
}

// ── Section heading inside a page ───────────────────────────────────────────

/** A plain section heading with an optional count as a big number beside it. */
export function SectionHeading({ title, count, muted = false, id }: { title: string; count?: number; muted?: boolean; id?: string }) {
  return (
    <div className="flex items-baseline gap-2.5 mb-4" id={id}>
      <h2 style={{ margin: 0, fontFamily: OUTFIT, fontWeight: 800, fontSize: T.section, letterSpacing: '-0.01em', color: muted ? INK_SOFT : INK }}>
        {title}
      </h2>
      {count !== undefined && (
        <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: T.section, color: muted ? INK_SOFT : DEEP_GOLD, fontVariantNumeric: 'tabular-nums' }}>
          {count}
        </span>
      )}
    </div>
  );
}
