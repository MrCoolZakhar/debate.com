'use client';

// Small pieces shared by the two halves of the staff Users section (UsersTab
// and PendingTab). They exist here rather than in either tab so the second one
// never becomes a copy of the first: the chip, the two date formatters and the
// tabular-numbers style were already duplicated three times across the admin
// console before this file.
//
// Everything reads from the neu token set (src/components/neu.tsx) — no local
// palette constants, so a themed surface repaints these with everything else.

import { NEU, OUTFIT } from '@/components/neu';

export const MONO = 'ui-monospace, monospace';
export const RED = '#8B2020';

/** Columns of numbers only line up when the digits are the same width. */
export const NUM: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

export const int = (n: number | null | undefined) => (n ?? 0).toLocaleString('en-GB');

export function fmtDate(iso: string | null): string {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (isNaN(t)) return 'never';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

/** Label pill. Tint plus a word, never hue on its own — the same rule the Data
 *  tab's attention rows follow, so a chip still reads in greyscale. */
export function Chip({ text, bg, fg }: { text: string; bg: string; fg: string }) {
  return (
    <span
      style={{
        fontFamily: MONO, fontSize: 9, fontWeight: 700, letterSpacing: '0.1em',
        color: fg, backgroundColor: bg, padding: '3px 7px', borderRadius: 999,
        whiteSpace: 'nowrap', flexShrink: 0,
      }}
    >
      {text}
    </span>
  );
}

/** Section eyebrow, the small uppercase label above a block. */
export function Eyebrow({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p
      style={{
        fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.1em',
        textTransform: 'uppercase', color: NEU.inkSoft, ...style,
      }}
    >
      {children}
    </p>
  );
}

// ── Added for the Users redesign (29 Nov 2026) ──────────────────────────────

const DOB_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The exact date of birth as "14 Mar 2008", read straight from the YYYY-MM-DD
 *  text so no time zone can move it by a day. Null when missing or unreadable. */
export function fmtDob(iso: string | null | undefined): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${+m[3]} ${DOB_MONTHS[+m[2] - 1]} ${m[1]}` : null;
}

/** A length of time in plain words: "45 min", "1 h 20 min", "2 h", "3 d 4 h". */
export function fmtDuration(ms: number): string {
  const mins = Math.round(Math.max(0, ms) / 60000);
  if (mins < 1) return 'Under a minute';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const rest = mins % 60;
  if (h < 24) return rest ? `${h} h ${rest} min` : `${h} h`;
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh ? `${d} d ${hh} h` : `${d} d`;
}

/** One big number with its word beside it. The staff console's stat unit. */
export function BigStat({
  value, label, active, onClick,
}: {
  value: React.ReactNode; label: string; active?: boolean; onClick?: () => void;
}) {
  const body = (
    <span className="flex items-baseline gap-1.5 flex-wrap">
      <span style={{ fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em', color: NEU.ink, ...NUM }}>{value}</span>
      <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.inkSoft }}>{label}</span>
    </span>
  );
  if (!onClick) return <div style={{ padding: '12px 18px' }}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!!active}
      className="text-left focus:outline-none"
      style={{
        padding: '12px 18px', border: 'none', cursor: 'pointer', background: active ? NEU.wash : 'transparent',
        boxShadow: active ? 'inset 0 -2px 0 var(--gv-main)' : 'none', transition: 'background 160ms ease',
      }}
    >
      {body}
    </button>
  );
}

/** White card shell used by the redesigned staff lists. */
export const WHITE_CARD: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  boxShadow: '0 1px 2px color-mix(in srgb, var(--gv-main) 8%, transparent), 4px 6px 20px color-mix(in srgb, var(--gv-main) 10%, transparent)',
};
