// ── The Christmas hero art (prompt 15): three wrapped presents and a gift tag ──
// One SVG, about 640 by 520, anchored to the bottom of the hero, in place of
// MotionPlacards while Motion to Gift runs.

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** A bow of two loops, two tails and a knot, centred on (x, y). */
function BowShape({ x, y, fill, stroke, scale = 1 }: { x: number; y: number; fill: string; stroke: string; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-4 4 L-18 40 L-9 35 L0 6 Z" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <path d="M4 4 L18 40 L9 35 L0 6 Z" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <path d="M0 0 C-26 -34, -54 -22, -44 -2 C-36 12, -12 8, 0 0 Z" fill={fill} stroke={stroke} strokeWidth="1.8" />
      <path d="M0 0 C26 -34, 54 -22, 44 -2 C36 12, 12 8, 0 0 Z" fill={fill} stroke={stroke} strokeWidth="1.8" />
      <path d="M-6 -3 C-18 -16, -32 -16, -36 -6" fill="none" stroke={stroke} strokeWidth="1.6" opacity="0.55" />
      <path d="M6 -3 C18 -16, 32 -16, 36 -6" fill="none" stroke={stroke} strokeWidth="1.6" opacity="0.55" />
      <rect x="-9" y="-9" width="18" height="18" rx="6" fill={fill} stroke={stroke} strokeWidth="1.8" />
    </g>
  );
}

export function ChristmasPresents() {
  return (
    <svg
      viewBox="0 0 640 520"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label="Three wrapped presents with a gift tag that reads To you, from Gavelling"
      style={{ maxWidth: 640, display: 'block' }}
    >
      <defs>
        <linearGradient id="gvXpGreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2B7A50" />
          <stop offset="1" stopColor="#174D31" />
        </linearGradient>
        <linearGradient id="gvXpCream" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFDF8" />
          <stop offset="1" stopColor="#EADFCB" />
        </linearGradient>
        <linearGradient id="gvXpRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D52B39" />
          <stop offset="1" stopColor="#9A1420" />
        </linearGradient>
        <linearGradient id="gvXpGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F2D27A" />
          <stop offset="1" stopColor="#C79A2E" />
        </linearGradient>
        <pattern id="gvXpDots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="5" cy="5" r="2.4" fill="#FFF8EE" opacity="0.25" />
          <circle cx="16" cy="16" r="2.4" fill="#FFF8EE" opacity="0.25" />
        </pattern>
        <pattern id="gvXpStripes" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect x="0" y="0" width="6" height="18" fill="#D52B39" opacity="0.12" />
        </pattern>
        <filter id="gvXpBlur" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      {/* Shadow */}
      <ellipse cx="330" cy="500" rx="270" ry="16" fill="#1A0306" opacity="0.55" filter="url(#gvXpBlur)" />

      {/* Stars */}
      <path d={star(70, 110, 11)} fill="#F2D27A" />
      <path d={star(330, 70, 8)} fill="#F2D27A" opacity="0.9" />
      <path d={star(600, 120, 10)} fill="#F2D27A" />

      {/* Green present, large */}
      <rect x="90" y="290" width="260" height="200" rx="6" fill="url(#gvXpGreen)" />
      <rect x="90" y="290" width="260" height="200" rx="6" fill="url(#gvXpDots)" />
      <rect x="80" y="258" width="280" height="40" rx="6" fill="#2B7A50" />
      <rect x="80" y="258" width="280" height="40" rx="6" fill="url(#gvXpDots)" />
      <rect x="80" y="290" width="280" height="8" fill="#123D27" opacity="0.5" />
      <rect x="205" y="258" width="30" height="232" fill="url(#gvXpGold)" />
      <rect x="90" y="374" width="260" height="26" fill="url(#gvXpGold)" />

      {/* Red present, on top of the green one */}
      <rect x="150" y="170" width="150" height="90" rx="5" fill="url(#gvXpRed)" />
      <rect x="140" y="146" width="170" height="30" rx="5" fill="#D52B39" />
      <rect x="140" y="170" width="170" height="6" fill="#7A0F18" opacity="0.5" />
      <rect x="214" y="146" width="22" height="114" fill="#FFF8EE" />
      <rect x="150" y="204" width="150" height="18" fill="#FFF8EE" />
      <BowShape x={225} y={144} fill="#FFF8EE" stroke="#D8CDB8" scale={0.85} />

      {/* Cream present, taller */}
      <rect x="380" y="208" width="170" height="282" rx="6" fill="url(#gvXpCream)" />
      <rect x="380" y="208" width="170" height="282" rx="6" fill="url(#gvXpStripes)" />
      <rect x="370" y="178" width="190" height="40" rx="6" fill="#FFFDF8" />
      <rect x="370" y="178" width="190" height="40" rx="6" fill="url(#gvXpStripes)" />
      <rect x="370" y="210" width="190" height="8" fill="#CDBFA5" opacity="0.5" />
      <rect x="452" y="178" width="26" height="312" fill="#C21E2C" />
      <rect x="380" y="330" width="170" height="24" fill="#C21E2C" />
      <BowShape x={465} y={176} fill="#C21E2C" stroke="#8E1420" />

      {/* The gift tag on a gold string */}
      <path d="M465 186 C 486 222, 500 238, 512 262" fill="none" stroke="#C79A2E" strokeWidth="2.4" />
      <g transform="rotate(-9 545 300)">
        <path d="M486 262 L604 262 Q612 262 612 270 L612 330 Q612 338 604 338 L486 338 L470 300 Z" fill="#FFF8EE" stroke="#C79A2E" strokeWidth="3" />
        <circle cx="490" cy="300" r="6" fill="#5C0C14" stroke="#C79A2E" strokeWidth="2" />
        <text x="548" y="304" textAnchor="middle" fontFamily="var(--font-brand), Inter, sans-serif" fontWeight="900" fontSize="25" fill="#8E1420" letterSpacing="-0.5">TO YOU</text>
        <text x="548" y="323" textAnchor="middle" fontFamily="var(--font-brand), Inter, sans-serif" fontWeight="800" fontSize="9" fill="#1E5A3A" letterSpacing="2.2">FROM GAVELLING</text>
      </g>
    </svg>
  );
}
