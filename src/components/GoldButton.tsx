'use client';

// The gold button of pages older than CrispButton. Since 23 Dec 2026 (Peter: one button) it looks
// exactly like `CrispButton` gold: flat, sentence case. New code uses CrispButton; these names stay
// for the pages and CSS strings that already import them.

import IntentLink from '@/app/conferences/IntentLink';

export const GOLD_CTA_BG = '#EED98A';
export const GOLD_CTA_BG_HOVER = '#F3E3A1';
export const GOLD_CTA_SHADOW = 'inset 0 1px 0 rgba(255,255,255,0.6), inset 0 -1px 0 rgba(120,88,10,0.22), 0 1px 2px rgba(90,66,10,0.28)';
export const GOLD_CTA_SHADOW_HOVER = GOLD_CTA_SHADOW;
export const GOLD_CTA_INK = '#1C1410';

/** The CSS for a `.gv-gold-cta` class, for kits that keep their styles in a string. */
export const GOLD_CTA_CSS = `
.gv-gold-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:48px;padding:0 20px;border:none;border-radius:13px;cursor:pointer;color:${GOLD_CTA_INK};font-family:var(--font-brand),sans-serif;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;text-decoration:none;background:${GOLD_CTA_BG};box-shadow:${GOLD_CTA_SHADOW};transition:transform 120ms ease,box-shadow 160ms ease,background 160ms ease,opacity 160ms ease}
.gv-gold-cta:hover{background:${GOLD_CTA_BG_HOVER};box-shadow:${GOLD_CTA_SHADOW_HOVER}}
.gv-gold-cta:active{transform:scale(0.96)}
.gv-gold-cta:disabled{cursor:default;opacity:0.55;transform:none}
.gv-gold-cta:focus{outline:none}
.gv-gold-cta:focus-visible{outline:2px solid #EED98A;outline-offset:3px}
.gv-gold-cta-block{width:100%}
`;

export function GoldButton({
  children, onClick, href, busy, busyText, disabled, block = false, type = 'button', className = '', style, ariaLabel, testId,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  /** Render as a link instead of a button. */
  href?: string;
  busy?: boolean;
  busyText?: string;
  disabled?: boolean;
  block?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  testId?: string;
}) {
  const cls = `gv-gold-cta${block ? ' gv-gold-cta-block' : ''} ${className}`.trim();
  const inner = busy ? (busyText ?? 'One moment…') : children;
  if (href) {
    return (
      <IntentLink href={href} className={cls} style={style} aria-label={ariaLabel} data-testid={testId} aria-disabled={disabled || undefined}>
        {inner}
      </IntentLink>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={busy || disabled} aria-busy={busy || undefined} className={cls} style={style} aria-label={ariaLabel} data-testid={testId}>
      {inner}
    </button>
  );
}

/** Mount once near a GoldButton when the page has no global stylesheet for it. */
export function GoldButtonStyles() {
  return <style>{GOLD_CTA_CSS}</style>;
}

export default GoldButton;
