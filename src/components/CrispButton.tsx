// THE button, on every page (Peter, 23 Dec 2026): crisp, flat, sentence case. `large` is for the
// one main action of a page ("List your conference"), at most once on a screen.
// gold = the one main thing on the screen, forest = the main thing on a white page,
// line = everything else. Static markup: safe in server and client components.

import type { CSSProperties, ReactNode, MouseEventHandler } from 'react';
import IntentLink from '@/app/conferences/IntentLink';

export type CrispTone = 'gold' | 'forest' | 'line';

const LOOK: Record<CrispTone, string> = {
  gold: 'bg-[#EED98A] text-[#1C1410] hover:bg-[#F3E3A1] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),inset_0_-1px_0_rgba(120,88,10,0.22),0_1px_2px_rgba(90,66,10,0.28)]',
  forest: 'bg-[#1B3828] text-white hover:bg-[#234733] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(16,34,24,0.4)]',
  line: 'bg-white text-[#1C1410] hover:bg-[#FAF8F3] shadow-[inset_0_0_0_1px_rgba(28,20,16,0.18),0_1px_1px_rgba(28,20,16,0.06)]',
};

const LARGE_GLOW: Record<CrispTone, string> = {
  gold: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 1px 2px rgba(90,66,10,0.28), 0 14px 28px -10px rgba(182,135,31,0.55)',
  forest: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4), 0 14px 28px -10px rgba(16,34,24,0.5)',
  line: 'inset 0 0 0 1px rgba(28,20,16,0.18), 0 14px 28px -12px rgba(60,44,20,0.35)',
};

const BASE = 'inline-flex items-center justify-center gap-2 whitespace-nowrap border-0 cursor-pointer select-none no-underline font-bold '
  + 'transition-[background-color,transform] duration-150 active:scale-[0.96] disabled:opacity-50 disabled:cursor-default disabled:active:scale-100 '
  + 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2';

export default function CrispButton({
  children, tone = 'gold', large = false, size = large ? 60 : 44, href, onClick, type = 'button', disabled, className = '', style, ariaLabel, external = false, form,
}: {
  children: ReactNode;
  tone?: CrispTone;
  /** The one main action of the page: 60 high with a soft glow. */
  large?: boolean;
  /** The height in px; text, padding and corners follow it. */
  size?: number;
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  ariaLabel?: string;
  /** A link that opens in a new tab. */
  external?: boolean;
  /** The id of the form a submit button outside it belongs to. */
  form?: string;
}) {
  const look: CSSProperties = {
    ...(large ? { boxShadow: LARGE_GLOW[tone] } : null),
    height: size,
    padding: `0 ${Math.round(size * 0.42)}px`,
    borderRadius: Math.round(size * 0.28),
    fontSize: size >= 56 ? 18 : size >= 48 ? 16.5 : size >= 40 ? 15 : 14,
    fontFamily: 'var(--font-brand), sans-serif',
    ...style,
  };
  const cls = `${BASE} ${LOOK[tone]} ${className}`;
  if (href && external) return <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} aria-label={ariaLabel} className={cls} style={look}>{children}</a>;
  if (href) return <IntentLink href={href} onClick={onClick} aria-label={ariaLabel} className={cls} style={look}>{children}</IntentLink>;
  return <button type={type} form={form} onClick={onClick} disabled={disabled} aria-label={ariaLabel} className={cls} style={look}>{children}</button>;
}
