'use client';

// Pieces shared by Store > Orders and Job Board > Applications (prompt 51, design canvas
// https://claude.ai/artifact/JVN4Pn6HMHaV3NhADrpXMS): the red count dot, the sub-tab row, the stat tiles,
// the filter chips with a search box, the list card and the two button looks. Presentation only.

import type { CSSProperties, ReactNode } from 'react';
import { Search } from 'lucide-react';
import { NEU, OUTFIT, EASE } from '@/components/neu';

export const INK = '#1C1410';
export const INK_SOFT = '#5A4E45';
export const FOREST = '#1B3828';
export const IVORY = '#F0EBDD';
export const LINE = '#EFE9DC';
export const EDGE = '#D9D1BF';
export const WINE = '#8E2B22';
export const AMBER = '#8A5A00';

/** The red count bubble, only above 0. */
export function CountDot({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      aria-label={`${n} waiting`}
      style={{
        minWidth: 20, height: 20, padding: '0 6px', borderRadius: 10, background: '#C8372D', color: '#FFFFFF',
        fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        fontVariantNumeric: 'tabular-nums', lineHeight: 1,
      }}
    >
      {n}
    </span>
  );
}

/** Two or more sub-tabs under the admin tab bar, the same underline as the main tabs. */
export function SubTabs<K extends string>({ tabs, value, onChange, label }: {
  tabs: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex items-center gap-7 mb-5" style={{ borderBottom: `1px solid ${EDGE}` }}>
      {tabs.map((t, i) => {
        const on = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            id={`admin-sub-${t.key}`}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
              onChange(next.key);
              document.getElementById(`admin-sub-${next.key}`)?.focus();
            }}
            className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2"
            style={{
              padding: '10px 2px', border: 'none', background: 'transparent', cursor: 'pointer',
              fontFamily: OUTFIT, fontSize: 14, fontWeight: on ? 700 : 500, color: on ? INK : NEU.inkSoft,
              boxShadow: on ? `inset 0 -2px 0 ${FOREST}` : 'none',
              transition: `color 200ms ${EASE}, box-shadow 200ms ${EASE}`,
            }}
          >
            {t.label}
            {t.count !== undefined && <CountDot n={t.count} />}
          </button>
        );
      })}
    </div>
  );
}

export const CARD: CSSProperties = {
  background: '#FFFFFF', borderRadius: 16,
  boxShadow: '0 1px 2px rgba(27,56,40,.08), 0 8px 24px rgba(27,56,40,.08)',
};

/** A big number with its word beside it and one small line under it. */
export function StatTile({ value, word, line }: { value: number; word: string; line: string }) {
  return (
    <div style={{ ...CARD, padding: '18px 20px', fontFamily: OUTFIT, minWidth: 0 }}>
      <div className="flex items-baseline gap-2">
        <span style={{ fontSize: 30, fontWeight: 800, color: INK, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{value}</span>
        <span style={{ fontSize: 14, fontWeight: 600, color: INK }}>{word}</span>
      </div>
      <div style={{ fontSize: 12, color: INK_SOFT, marginTop: 4 }}>{line}</div>
    </div>
  );
}

export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 mb-[18px]" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>{children}</div>;
}

/** The filter chips (each with its count) and, on the right, the search box. */
export function FilterRow<K extends string>({ chips, value, onChange, q, onQ, placeholder }: {
  chips: { key: K; label: string; count: number }[];
  value: K;
  onChange: (k: K) => void;
  q: string;
  onQ: (q: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap mb-[18px]">
      {chips.map((c) => {
        const on = c.key === value;
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.key)}
            className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
            style={{
              height: 36, padding: '0 14px', borderRadius: 18, cursor: 'pointer',
              fontFamily: OUTFIT, fontSize: 13, fontWeight: 600,
              border: on ? 'none' : `1px solid ${EDGE}`, background: on ? FOREST : '#FFFFFF', color: on ? '#FFFFFF' : INK,
            }}
          >
            {c.label}
            <span style={{ opacity: 0.7, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{c.count}</span>
          </button>
        );
      })}
      <label
        className="flex items-center gap-2"
        style={{ flex: '1 1 240px', maxWidth: 360, marginLeft: 'auto', height: 40, borderRadius: 20, background: '#FFFFFF', border: `1px solid ${EDGE}`, padding: '0 14px' }}
      >
        <Search size={16} strokeWidth={1.5} color={INK_SOFT} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => onQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="focus:outline-none"
          style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', fontFamily: OUTFIT, fontSize: 13, color: INK }}
        />
      </label>
    </div>
  );
}

export const BTN: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, padding: '0 20px',
  borderRadius: 12, border: 0, background: 'linear-gradient(180deg,#24493A,#1B3828)', color: '#FFFFFF',
  fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', textDecoration: 'none',
};
export const BTN2: CSSProperties = {
  ...BTN, padding: '0 18px', border: `1px solid ${EDGE}`, background: '#FFFFFF', color: INK,
};
export const BTN_WINE: CSSProperties = { ...BTN, background: WINE };
export const BUSY: CSSProperties = { opacity: 0.6, cursor: 'progress' };

/** Instagram's glyph in the fine-line style (lucide-react has none). */
export function InstagramGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** "7 Dec" (this year) or "7 Dec 2025". */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

export function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
