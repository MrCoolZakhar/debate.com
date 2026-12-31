'use client';

// Shared look for the applicant pop-up (Peter, 29 Dec 2026): white cards of radius 20 on a warm
// body, plain bold titles, round flags, one big thing per card.

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import { UN_COUNTRIES, getCountryByName } from '@/lib/countries';

export const OUTFIT = "var(--font-brand), sans-serif";

export const C = {
  forest: '#1B3828', forestMid: '#2A5A3C', forestLight: '#3D7A52',
  gold: '#EED98A', goldDeep: '#B6871F', goldInk: '#8A6614', amber: '#B8844A',
  ivory: '#EDE7D8', cream: '#FAF8F3', parchment: '#DDD4C0', track: '#E6DECB',
  ink: '#1C1410', inkSoft: '#5C5048', sky: '#4A7896', plum: '#8A6BA0', red: '#8B2020',
} as const;

export const NUM: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

const REAL = new Set(UN_COUNTRIES.map(c => c.code));

/** A genuine ISO code for a seat, or null for a crisis character / custom seat
 *  (so CircleFlag draws the monogram, never a broken flag). */
export function realCode(name: string | null | undefined, code?: string | null): string | null {
  if (code && REAL.has(code.toUpperCase())) return code.toUpperCase();
  const c = name ? getCountryByName(name) : null;
  return c?.code ?? null;
}

/** A country as its round flag; a crisis character or custom place gets its monogram. */
export function SeatFlag({ name, code, size }: { name: string | null | undefined; code?: string | null; size: number }) {
  return <CircleFlag code={realCode(name, code)} country={name} size={size} label={name ?? undefined} style={{ flexShrink: 0 }} />;
}

/** One white card of the pop-up. */
export function Card({ children, style, label, className }: { children: ReactNode; style?: React.CSSProperties; label?: string; className?: string }) {
  return (
    <section aria-label={label} className={className} style={{ background: '#FFFFFF', borderRadius: 20, padding: '18px 20px', boxShadow: '0 1px 2px rgba(60,44,20,0.06), 0 12px 26px -18px rgba(60,44,20,0.4)', ...style }}>
      {children}
    </section>
  );
}

export function SectionTitle({ children, aside }: { icon?: LucideIcon; children: ReactNode; aside?: ReactNode; tint?: string }) {
  return (
    <div className="flex items-baseline gap-x-3 gap-y-1 flex-wrap" style={{ marginBottom: 10 }}>
      <h3 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>{children}</h3>
      {aside && <span className="ms-auto" style={{ fontFamily: OUTFIT, fontSize: 14, color: C.inkSoft }}>{aside}</span>}
    </div>
  );
}

export function FactRow({ label, children }: { icon?: LucideIcon; tint?: string; label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between" style={{ gap: 16, padding: '5px 0' }}>
      <span style={{ fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft, flexShrink: 0 }}>{label}</span>
      <span className="text-end min-w-0" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.ink, overflowWrap: 'anywhere', ...NUM }}>{children}</span>
    </div>
  );
}

/** A designed empty state: an icon, one line, optionally a way forward. */
export function Empty({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center" style={{ padding: '36px 16px' }}>
      <span className="inline-flex items-center justify-center" style={{ width: 52, height: 52, borderRadius: 999, background: C.ivory, border: `1.5px solid ${C.parchment}` }}>
        <Icon size={22} strokeWidth={2.1} style={{ color: C.forestLight }} aria-hidden />
      </span>
      <p className="mt-3" style={{ fontFamily: OUTFIT, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink }}>{title}</p>
      {body && <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft, maxWidth: 380, lineHeight: 1.5 }}>{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2" style={{ padding: '40px 0', fontFamily: OUTFIT, fontSize: 12.5, color: C.inkSoft }}>
      <span className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: C.forestLight, borderTopColor: 'transparent' }} aria-hidden />
      {label}
    </div>
  );
}

export function ErrorLine({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 flex-wrap" style={{ padding: '14px 16px', borderRadius: 14, border: '1.5px solid rgba(139,32,32,0.3)', background: 'rgba(139,32,32,0.05)' }}>
      <span style={{ fontFamily: OUTFIT, fontSize: 13, color: C.red, fontWeight: 600 }}>{text}</span>
      {onRetry && <LinkButton onClick={onRetry}>Try again</LinkButton>}
    </div>
  );
}

export function LinkButton({ onClick, children, icon: Icon }: { onClick: () => void; children: ReactNode; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 focus:outline-none"
      style={{
        padding: '9px 14px', borderRadius: 12, border: 'none', boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.18)', background: '#FFFFFF',
        color: C.ink, fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, cursor: 'pointer',
      }}
    >
      {Icon && <Icon size={14} strokeWidth={2.4} aria-hidden />}
      {children}
    </button>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM-DD' dates read by their own parts (never through Date); timestamps
 *  through the browser's clock. */
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m) return `${+m[3]}\u00a0${MONTHS[+m[2] - 1]}\u00a0${m[1]}`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${fmtDay(iso)}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
