'use client';

/**
 * The look of the Communications page (redesign, 9 Oct 2026).
 *
 * Built to the owner's 12-year-old rule: one obvious next step per screen,
 * plain words, no indicator that does not change a decision. White cards with
 * a soft forest shadow on the ivory page, Fluent 3D emoji, sentence-case
 * buttons in the forest gradient and Title Case titles.
 */

import type { CSSProperties } from 'react';
import { type LucideIcon } from 'lucide-react';
import { Emoji3D } from '@/components/neu';

export const FONT = 'var(--font-brand), sans-serif';
export const INK = '#1C1410';
export const SOFT_INK = '#5A4A3C';
export const FOREST = '#1B3828';
export const DANGER = '#8B2020';
export const EASE_OUT = 'cubic-bezier(0.22,1,0.36,1)';

export const CARD: CSSProperties = {
  backgroundColor: '#FFFFFF',
  borderRadius: 18,
  boxShadow: '0 0 0 1px rgba(27,56,40,0.07), 0 2px 4px rgba(27,56,40,0.05), 0 10px 26px -10px rgba(27,56,40,0.22)',
};

export const PRIMARY: CSSProperties = {
  background: 'linear-gradient(90deg,#1B3828 0%,#2A5A3C 55%,#1E4A31 100%)',
  color: '#FFFFFF', border: 'none', borderRadius: 11, cursor: 'pointer',
  fontFamily: FONT, fontWeight: 700, fontSize: 14, minHeight: 44, padding: '0 18px',
};

export const SECONDARY: CSSProperties = {
  background: '#FFFFFF', color: INK, border: `1.5px solid ${INK}`, borderRadius: 11, cursor: 'pointer',
  fontFamily: FONT, fontWeight: 700, fontSize: 14, minHeight: 44, padding: '0 16px',
};

/** A Fluent 3D emoji on a soft tinted disc (the Store and Financials look).
 *  `icon` is the Lucide glyph drawn if the emoji image cannot load. Duotone
 *  Lucide icons were tried here and rejected as ugly (owner, 11 Oct 2026). */
export function EmojiIcon({ emoji, icon, size = 52 }: { emoji: string; icon: LucideIcon; size?: number; tone?: 'gold' | 'green' | 'red' }) {
  return (
    <span aria-hidden className="inline-flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <Emoji3D name={emoji} size={Math.round(size * 0.84)} fallback={icon} fallbackColor={FOREST} />
    </span>
  );
}

/** A plain on/off switch with its own accessible name. */
export function OnOffSwitch({ on, onChange, label, disabled }: { on: boolean; onChange: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="relative flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded-full"
      style={{
        width: 50, height: 30, borderRadius: 999, border: 'none', cursor: disabled ? 'default' : 'pointer',
        backgroundColor: on ? '#2A5A3C' : '#CFC6B4', opacity: disabled ? 0.6 : 1,
        transitionProperty: 'background-color', transitionDuration: '180ms',
      }}
    >
      <span
        aria-hidden
        style={{
          position: 'absolute', top: 3, insetInlineStart: on ? 23 : 3, width: 24, height: 24, borderRadius: 999,
          backgroundColor: '#FFFFFF', boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
          transitionProperty: 'inset-inline-start', transitionDuration: '180ms', transitionTimingFunction: EASE_OUT,
        }}
      />
    </button>
  );
}
