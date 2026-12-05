// The Christmas discount's price tag (advent gift 6, canvas "Advent Door 6: Big Discount Day"): cream with a
// small red hole and the % in red Inter 900, slightly tilted. Every surface that shows the discount uses it.

import type { CSSProperties, ReactNode } from 'react';

const SIZES = { sm: { font: 13, hole: 7, pad: '4px 10px 4px 8px' }, md: { font: 15, hole: 7, pad: '5px 10px 5px 8px' }, lg: { font: 18, hole: 8, pad: '5px 12px 5px 9px' } };

export function DiscountTag({ pct, size = 'md', children, tilt = -4, style }: {
  pct: number | null;
  size?: keyof typeof SIZES;
  /** In place of "<pct>%" (for example "30% OFF" or "?%"). */
  children?: ReactNode;
  tilt?: number;
  style?: CSSProperties;
}) {
  const s = SIZES[size];
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, flex: 'none', whiteSpace: 'nowrap',
        background: '#FFF8EE', color: '#B3242B', borderRadius: 6, padding: s.pad,
        fontFamily: 'var(--font-brand), Inter, sans-serif', fontWeight: 900, fontSize: s.font, lineHeight: 1.2,
        boxShadow: '0 3px 0 #C9BFA9', transform: `rotate(${tilt}deg)`, ...style,
      }}
    >
      <i aria-hidden style={{ display: 'block', width: s.hole, height: s.hole, borderRadius: '50%', background: '#B3242B' }} />
      {children ?? `${pct ?? '?'}%`}
    </span>
  );
}
