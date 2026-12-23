'use client';

// The position paper surfaces' button (paper detail page, PositionPaperCard):
// the one flat button look in the conference's colours, as a <button> or a
// download <a>.

import { useState } from 'react';
import { NEU, EASE, OUTFIT } from '@/components/neu';

type ActionIcon = React.ComponentType<{ size?: number; strokeWidth?: number }>;

export function ActionButton({
  as = 'button', href, download, target, rel, onClick, disabled, icon: Icon, children,
  background, hoverBackground, color, hoverColor, border, style,
}: {
  as?: 'button' | 'a';
  href?: string;
  download?: string;
  target?: string;
  rel?: string;
  onClick?: () => void;
  disabled?: boolean;
  icon?: ActionIcon;
  children: React.ReactNode;
  background: string;
  hoverBackground?: string;
  color: string;
  hoverColor?: string;
  border?: string;
  style?: React.CSSProperties;
}) {
  const [hovered, setHovered] = useState(false);
  // A white button gets the outline ring, a coloured one the crisp top light.
  const shadow = border ? 'none' : background === NEU.surface
    ? 'inset 0 0 0 1px rgba(28,20,16,0.18), 0 1px 1px rgba(28,20,16,0.06)'
    : 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.3)';
  const sharedStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 36, padding: '8px 16px', borderRadius: 10,
    border: border ?? 'none',
    background: disabled ? 'color-mix(in srgb, var(--gv-main) 12%, transparent)' : (hovered && hoverBackground) ? hoverBackground : background,
    color: disabled ? NEU.muted : (hovered && hoverColor) ? hoverColor : color,
    fontFamily: OUTFIT, fontSize: 13, fontWeight: 700,
    textDecoration: 'none',
    cursor: disabled ? 'default' : 'pointer',
    boxShadow: disabled ? 'none' : shadow,
    transition: `transform 140ms ${EASE}, filter 140ms ${EASE}, background-color 180ms ${EASE}, color 180ms ${EASE}`,
    ...style,
  };
  const handlers = {
    onMouseEnter: () => { if (!disabled) setHovered(true); },
    onMouseLeave: () => setHovered(false),
  };
  const cls = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--gv-main)] enabled:hover:brightness-110 enabled:active:scale-[0.96]';
  if (as === 'a') {
    return (
      <a href={href} download={download} target={target} rel={rel} className={`${cls} active:scale-[0.96]`} style={sharedStyle} {...handlers}>
        {Icon && <Icon size={14} strokeWidth={2.4} />}
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} style={sharedStyle} {...handlers}>
      {Icon && <Icon size={14} strokeWidth={2.4} />}
      {children}
    </button>
  );
}
