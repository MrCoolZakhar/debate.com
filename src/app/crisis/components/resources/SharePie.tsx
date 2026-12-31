'use client';
// Gavelling Crisis: a pie of a shared total or of the land on the map. Drawing only: the words sit beside it (PieLegend).
// The look (Peter, 22 Dec 2026, "a bit bland"): every slice is a soft gradient with a little grain, the biggest one is pulled out, the
// cabinets' logos hang over the rim, and what nobody has is hatched. It turns in once by moving the finished picture: animating the
// drawing itself repainted the grain on every frame and left it half drawn on a slow computer.

import { useId, type ReactNode } from 'react';
import { Avatar, CK, resourceIcon } from '../../crisisKit';
import { pctText, sliceAmount, type Pie } from '@/lib/crisis/resourceKinds';

const at = (turn: number, r: number) => [50 + r * Math.sin(turn * 2 * Math.PI), 50 - r * Math.cos(turn * 2 * Math.PI)].map((n) => n.toFixed(3)).join(' ');

function wedge(from: number, to: number): string {
  // A full circle has no arc of its own: two halves.
  if (to - from >= 0.9999) return `M ${at(0, 49)} A 49 49 0 1 1 ${at(0.5, 49)} A 49 49 0 1 1 ${at(0, 49)} Z`;
  return `M 50 50 L ${at(from, 49)} A 49 49 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to, 49)} Z`;
}

const CSS = `
@keyframes gv-pie-in { from { opacity: 0.4; transform: rotate(-70deg) scale(0.86); } to { opacity: 1; transform: none; } }
@keyframes gv-pie-logo { from { opacity: 0; transform: translate(-50%, -50%) scale(0.7); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
.gv-pie-svg { animation: gv-pie-in 620ms cubic-bezier(0.2, 0, 0, 1); }
.gv-pie-logo { transform: translate(-50%, -50%); animation: gv-pie-logo 320ms 420ms cubic-bezier(0.2, 0, 0, 1) both; }
.gv-pie-slice { transition-property: transform, opacity; transition-duration: 220ms; transition-timing-function: cubic-bezier(0.2, 0, 0, 1); }
@media (prefers-reduced-motion: reduce) { .gv-pie-svg, .gv-pie-logo { animation: none; } .gv-pie-slice { transition: none; } }
`;

export function SharePie({ pie, size, logo = 0, hot, onHot }: { pie: Pie; size: number | string;
  /** The size of the cabinet logos on the rim; 0 writes the percent inside the slices instead. */
  logo?: number;
  /** The slice being pointed at (here or in the legend). */
  hot?: string | null; onHot?: (key: string | null) => void;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = pie.slices.filter((s) => s.pct > 0);
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((n, s) => n + s.pct / 100, 0));
  const label = parts.map((s) => `${s.name} ${pctText(s.pct)}`).join(', ');
  const held = parts.filter((s) => s.key !== 'rest');
  const top = held.reduce<number>((n, s) => Math.max(n, s.pct), 0);
  // Pulled out only when one side is clearly ahead: two equal halves stay together.
  const lead = parts.length > 1 && held.filter((s) => s.pct === top).length === 1 ? held.find((s) => s.pct === top)?.key : null;
  const where = (i: number) => {
    const mid = ((i === 0 ? 0 : ends[i - 1]) + ends[i]) / 2;
    const out = parts.length < 2 ? 0 : hot === parts[i].key ? 5 : lead === parts[i].key ? 3 : 0;
    return { mid, dx: out * Math.sin(mid * 2 * Math.PI), dy: -out * Math.cos(mid * 2 * Math.PI) };
  };
  // The drawing is 114 wide, so a slice that is pulled out never touches the edge.
  const pct = (n: number) => `${((n + 7) / 114) * 100}%`;

  return (
    <span style={{ position: 'relative', display: 'block', width: size, height: size, flex: 'none' }}>
      <style>{CSS}</style>
      <svg className="gv-pie-svg" viewBox="-7 -7 114 114" role="img" aria-label={`${pie.type.name}: ${label || 'nothing yet'}`} style={{ width: '100%', height: '100%', display: 'block', overflow: 'visible', filter: parts.length ? 'drop-shadow(0 5px 8px rgba(60,16,16,0.2))' : undefined }}>
        <defs>
          {parts.map((s) => (
            <radialGradient key={s.key} id={`${id}g${s.key}`} gradientUnits="userSpaceOnUse" cx={42} cy={34} r={66}>
              <stop offset="0" style={{ stopColor: `color-mix(in oklab, ${s.color} 72%, #fff)` }} />
              <stop offset="0.5" style={{ stopColor: s.color }} />
              <stop offset="1" style={{ stopColor: `color-mix(in oklab, ${s.color} 74%, #1C0808)` }} />
            </radialGradient>
          ))}
          <pattern id={`${id}h`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={5} height={5} fill="#EFE8DA" /><rect width={1.6} height={5} fill="#D9CDB8" />
          </pattern>
          <filter id={`${id}n`} x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves={2} seed={4} /><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.1 -0.42" /><feComposite operator="in" in2="SourceGraphic" /></filter>
        </defs>
        {parts.length === 0 && <circle cx={50} cy={50} r={48} fill={`url(#${id}h)`} opacity={0.6} />}
        <g>
          {parts.map((s, i) => {
            const { mid, dx, dy } = where(i);
            const [x, y] = at(mid, parts.length === 1 ? 0 : 30).split(' ').map(Number);
            const d = wedge(i === 0 ? 0 : ends[i - 1], ends[i]);
            return (
              <g key={s.key} className="gv-pie-slice" style={{ transform: `translate(${dx}px, ${dy}px)`, opacity: hot && hot !== s.key ? 0.55 : 1 }} onPointerEnter={onHot ? () => onHot(s.key) : undefined} onPointerLeave={onHot ? () => onHot(null) : undefined}>
                <path d={d} fill={s.key === 'rest' ? `url(#${id}h)` : `url(#${id}g${s.key})`} stroke={CK.card} strokeWidth={parts.length > 1 ? 1.6 : 0} strokeLinejoin="round" />
                {s.key !== 'rest' && <path d={d} fill="#000" filter={`url(#${id}n)`} opacity={0.22} style={{ pointerEvents: 'none' }} />}
                {!logo && s.pct >= 12 && <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={800} fill={s.key === 'rest' ? CK.ink : '#fff'} style={{ fontFamily: CK.font, fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}>{Math.round(s.pct)}%</text>}
              </g>
            );
          })}
        </g>
      </svg>
      {logo > 0 && parts.map((s, i) => {
        if (!s.cabinet || s.pct < 7) return null;
        const { mid, dx, dy } = where(i);
        const [x, y] = at(mid, 44).split(' ').map(Number);
        return (
          <span key={s.key} aria-hidden className="gv-pie-logo" style={{ position: 'absolute', left: pct(x + dx), top: pct(y + dy), pointerEvents: 'none', borderRadius: '50%', boxShadow: '0 0 0 2px #fff, 0 4px 10px rgba(60,16,16,0.28)' }}>
            <Avatar name={s.name} src={s.cabinet.logo_url} size={logo} color={s.color} style={{ boxShadow: 'none' }} />
          </span>
        );
      })}
    </span>
  );
}

/** One cabinet's slice as a small round mark, for chips and discs. */
export function MiniPie({ pct, color, size = 26 }: { pct: number; color: string; size?: number }) {
  const p = Math.min(1, Math.max(0, pct / 100));
  return (
    <svg viewBox="0 0 100 100" aria-hidden style={{ width: size, height: size, flex: 'none', display: 'block' }}>
      <circle cx={50} cy={50} r={49} fill={color} opacity={0.2} />
      {p > 0 && <path d={wedge(0, Math.max(p, 0.012))} fill={color} />}
    </svg>
  );
}

/** A percentage as a thin ring that fills up, with the resource's icon inside. */
export function PercentRing({ pct, color, size, children }: { pct: number; color: string; size: number; children?: ReactNode }) {
  const p = Math.min(100, Math.max(0, pct));
  return (
    <span aria-hidden style={{ position: 'relative', width: size, height: size, flex: 'none', display: 'grid', placeItems: 'center', color: CK.red }}>
      <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
        <circle cx={50} cy={50} r={44} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={10} />
        <circle cx={50} cy={50} r={44} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" pathLength={100} strokeDasharray={`${p} 100`} opacity={p > 0 ? 1 : 0} style={{ transitionProperty: 'stroke-dasharray', transitionDuration: '500ms' }} />
      </svg>
      {children}
    </span>
  );
}

/** Who has what: the share big, the name under it, a bar in the cabinet's colour. With `onOpen`, a line opens how that share changed. */
export function PieLegend({ pie, onOpen, small, line, hot, onHot }: { pie: Pie; onOpen?: (resourceId: string) => void; small?: boolean;
  /** The percent and the name on one line, for a narrow place under the pie. */
  line?: boolean; hot?: string | null; onHot?: (key: string | null) => void }) {
  const inPercent = pie.type.unit === '%' && pie.total === 100;
  const tight = small || pie.slices.length > 3;
  return (
    <ul className="gv-leg" style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 110px', minWidth: 0, display: 'grid', gap: tight ? 5 : 8 }}>
      {pie.slices.map((s) => {
        const rest = s.key === 'rest';
        const body: ReactNode = (
          <>
            <i aria-hidden style={{ width: 5, alignSelf: 'stretch', borderRadius: 9, flex: 'none', background: rest ? 'repeating-linear-gradient(135deg, #EFE8DA 0 2px, #D0C3AB 2px 4px)' : `linear-gradient(180deg, color-mix(in oklab, ${s.color} 78%, #fff), ${s.color})` }} />
            <span style={{ flex: 1, minWidth: 0, lineHeight: 1.15 }}>
              <b style={{ display: line ? 'inline' : 'block', marginRight: line ? 5 : undefined, fontSize: tight ? 16 : 21, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: rest ? CK.inkSoft : CK.ink }}>{pctText(s.pct)}</b>
              <span style={{ display: line ? 'inline' : 'block', fontSize: 12.5, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{s.name}{!inPercent && <span className="gv-leg-amount" style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{' '}{sliceAmount(pie.type, s.amount)}</span>}</span>
            </span>
          </>
        );
        const row = { display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: 0, textAlign: 'left' as const, fontFamily: CK.font, opacity: hot && hot !== s.key ? 0.5 : 1, transitionProperty: 'opacity', transitionDuration: '180ms' };
        const id = s.resource?.id;
        return (
          <li key={s.key} onPointerEnter={onHot ? () => onHot(s.key) : undefined} onPointerLeave={onHot ? () => onHot(null) : undefined}>
            {onOpen && id ? (
              <button type="button" onClick={() => onOpen(id)} aria-label={`${s.name}, ${pctText(s.pct)}: see how it changed`}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.96]"
                style={{ ...row, border: 0, background: 'transparent', cursor: 'pointer', borderRadius: 8 }}>{body}</button>
            ) : <span style={row}>{body}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** The free place in the pie column: a pale pie waiting for its numbers. */
export function EmptyPie({ onAdd }: { onAdd: () => void }) {
  return (
    <button type="button" onClick={onAdd} className="res-pie focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform"
      style={{ border: 0, cursor: 'pointer', fontFamily: CK.font, borderRadius: 22, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left', color: CK.ink, background: 'linear-gradient(160deg, rgba(255,255,255,0.72), rgba(142,36,36,0.1))' }}>
      <span aria-hidden style={{ width: 84, height: 84, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center', color: CK.red, background: 'conic-gradient(rgba(142,36,36,0.24) 0 42%, #FFF9F0 42% 43%, rgba(142,36,36,0.13) 43% 74%, #FFF9F0 74% 75%, rgba(142,36,36,0.07) 75% 99%, #FFF9F0 99%)' }}>{resourceIcon('World opinion', 26)}</span>
      <span style={{ minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 16, fontWeight: 800 }}>Add a pie chart</b>
        <span style={{ display: 'block', fontSize: 13, color: CK.inkSoft, textWrap: 'pretty' }}>Seats, votes or opinion, split between the cabinets</span>
      </span>
    </button>
  );
}
