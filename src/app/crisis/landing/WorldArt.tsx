// The /crisis landing's world map (owner, 15 Dec 2026): the North Atlantic from the Americas to the Urals in 1962
// (public/crisis/landing-world.svg, drawn from the crisis map's own country shapes; NATO in ExComm green, the Warsaw Pact
// and Cuba in Presidium red), seen as ExComm: the fog of war over everything its units cannot see, each unit with its
// strength, and the troop movements of the last turn drawn as dashed arrows. `moving` loops the movements instead (the
// alerts step). One SVG in its own 880 x 560 units, so it scales with its box. aria-hidden; server component.

import type { ComponentType, ReactNode } from 'react';
import { Anchor, Eye, Flag, Plane, Rocket, Shield, Ship, Waves } from 'lucide-react';

const W = 880;
const H = 560;
const GREEN = '#3D7A52';
const RED = '#8E2424';

type Kind = 'missile' | 'navy' | 'air' | 'troops' | 'base' | 'recon' | 'sub' | 'port';
const GLYPH: Record<Kind, ComponentType<{ x?: number; y?: number; width?: number; height?: number; strokeWidth?: number; color?: string }>> = {
  missile: Rocket, navy: Ship, air: Plane, troops: Shield, base: Flag, recon: Eye, sub: Waves, port: Anchor,
};

interface Unit { kind: Kind; n: number; side: 'us' | 'them'; x: number; y: number; from?: [number, number]; via?: [number, number] }

// Positions on the 880 x 560 map (Havana 211,427; Washington 236,314; Berlin 655,195; Moscow 767,161; Ankara 745,306).
const UNITS: Unit[] = [
  { kind: 'navy', n: 12, side: 'us', x: 262, y: 404, from: [318, 336], via: [300, 380] },     // Carrier Enterprise to the quarantine line
  { kind: 'navy', n: 6, side: 'us', x: 292, y: 452, from: [350, 470], via: [320, 470] },      // Destroyer group Essex
  { kind: 'air', n: 24, side: 'us', x: 222, y: 396 },                                         // Strategic Air Command, Key West
  { kind: 'port', n: 40, side: 'us', x: 246, y: 330 },                                        // Norfolk
  { kind: 'troops', n: 18, side: 'us', x: 640, y: 200 },                                      // US Army, West Berlin
  { kind: 'missile', n: 15, side: 'us', x: 742, y: 300 },                                     // Jupiter missiles, Turkey
  { kind: 'recon', n: 1, side: 'us', x: 196, y: 450, from: [222, 396], via: [196, 412] },     // U-2 over Cuba
  { kind: 'missile', n: 15, side: 'them', x: 200, y: 434 },                                   // R-12 site, Cuba
  { kind: 'sub', n: 1, side: 'them', x: 336, y: 398, from: [420, 360], via: [380, 372] },    // Submarine B-59
  { kind: 'navy', n: 2, side: 'them', x: 372, y: 430, from: [470, 400], via: [420, 420] },   // Freighter Poltava
  { kind: 'troops', n: 42, side: 'them', x: 668, y: 186 },                                    // Group of Soviet Forces, Germany
];

/** Where ExComm can see: its own territory (North America, Western Europe) and a ring around each of its units. */
const SIGHT = UNITS.filter((u) => u.side === 'us').map((u) => ({ x: u.x, y: u.y, r: u.kind === 'recon' ? 70 : 62 }));

function Token({ u, moving, dur }: { u: Unit; moving: boolean; dur: number }) {
  const color = u.side === 'us' ? GREEN : RED;
  const Glyph = GLYPH[u.kind];
  const body: ReactNode = (
    <g>
      <circle r={16} fill={color} stroke="#fff" strokeWidth={3} />
      <Glyph x={-8} y={-8} width={16} height={16} strokeWidth={2} color="#fff" />
      <rect x={9} y={-24} width={u.n > 9 ? 22 : 16} height={15} rx={7.5} fill="#fff" stroke={color} strokeWidth={1.6} />
      <text x={9 + (u.n > 9 ? 11 : 8)} y={-12.6} textAnchor="middle" fontSize={10.5} fontWeight={800} fill={color} style={{ fontVariantNumeric: 'tabular-nums' }}>{u.n}</text>
    </g>
  );
  if (moving && u.from) {
    const [fx, fy] = u.from; const [vx, vy] = u.via ?? u.from;
    const path = `M${fx} ${fy} Q${vx} ${vy} ${u.x} ${u.y}`;
    return (
      <g style={{ filter: 'drop-shadow(0 3px 5px rgba(27,56,40,0.4))' }}>
        <animateMotion dur={`${dur}s`} repeatCount="indefinite" path={path} keyPoints="0;1;1;0" keyTimes="0;0.55;0.8;1" calcMode="linear" />
        {body}
      </g>
    );
  }
  return <g transform={`translate(${u.x} ${u.y})`} style={{ filter: 'drop-shadow(0 3px 5px rgba(27,56,40,0.4))' }}>{body}</g>;
}

export default function WorldArt({ moving = false, fog = true, radius = 16, fill = false, view, dur = 5.5 }: { moving?: boolean; dur?: number; fog?: boolean; radius?: number; fill?: boolean; view?: string }) {
  const shown = fog ? UNITS.filter((u) => u.side === 'us' || SIGHT.some((s) => Math.hypot(s.x - u.x, s.y - u.y) < s.r + 8)) : UNITS;
  const id = moving ? (fill ? 'wa-mf' : 'wa-m') : fill ? 'wa-f' : 'wa-s';
  return (
    <svg viewBox={view ?? `0 0 ${W} ${H}`} preserveAspectRatio={fill ? 'xMidYMid slice' : undefined}
      style={{ display: 'block', width: '100%', height: fill ? '100%' : 'auto', borderRadius: radius, overflow: 'hidden', fontFamily: 'var(--font-brand), Inter, sans-serif' }} aria-hidden="true">
      <defs>
        <pattern id={`${id}-hatch`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="9" height="9" fill="rgba(46,28,24,0.22)" />
          <line x1="0" y1="0" x2="0" y2="9" stroke="rgba(255,244,230,0.16)" strokeWidth="3" />
        </pattern>
        <radialGradient id={`${id}-soft`}>
          <stop offset="0.72" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </radialGradient>
        <filter id={`${id}-blur`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="14" /></filter>
        <mask id={`${id}-fog`}>
          <rect width={W} height={H} fill="#fff" />
          <g filter={`url(#${id}-blur)`}>
          {/* ExComm's own ground: North America and Western Europe */}
          <path d="M0 0 H330 L340 250 L300 300 L280 360 L240 400 L170 400 L0 380 Z" fill="#000" />
          <path d="M520 120 L600 90 L640 120 L650 260 L600 320 L540 330 L520 250 Z" fill="#000" />
          </g>
          {SIGHT.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={`url(#${id}-soft)`} />)}
        </mask>
        <marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill={GREEN} />
        </marker>
      </defs>
      <image href="/crisis/landing-world.svg?v=2" width={W} height={H} />
      {fog && <rect width={W} height={H} fill={`url(#${id}-hatch)`} mask={`url(#${id}-fog)`} />}
      {fog && SIGHT.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="none" stroke="rgba(61,122,82,0.6)" strokeWidth={1.4} strokeDasharray="5 5" />)}
      {/* The quarantine line */}
      <path d="M262 352 Q 330 410 282 488" fill="none" stroke={RED} strokeWidth={2.4} strokeDasharray="8 6" />
      <text x={300} y={350} fontSize={13} fontWeight={800} fill={RED} stroke="#fff" strokeWidth={3} paintOrder="stroke">Quarantine line</text>
      {!moving && shown.filter((u) => u.from).map((u, i) => {
        const [fx, fy] = u.from!; const [vx, vy] = u.via ?? u.from!;
        const c = u.side === 'us' ? GREEN : RED;
        return (
          <g key={i}>
            <circle cx={fx} cy={fy} r={13} fill="none" stroke={c} strokeWidth={2} strokeDasharray="3 3" opacity={0.6} />
            <path d={`M${fx} ${fy} Q${vx} ${vy} ${u.x} ${u.y}`} fill="none" stroke={c} strokeWidth={2.6} strokeDasharray="6 5" strokeLinecap="round"
              markerEnd={u.side === 'us' ? `url(#${id}-arrow)` : undefined} opacity={0.9} />
          </g>
        );
      })}
      {moving && shown.filter((u) => u.from).map((u, i) => {
        const [fx, fy] = u.from!; const [vx, vy] = u.via ?? u.from!;
        return <path key={i} d={`M${fx} ${fy} Q${vx} ${vy} ${u.x} ${u.y}`} fill="none" stroke={u.side === 'us' ? GREEN : RED} strokeWidth={2} strokeDasharray="4 6" opacity={0.45} />;
      })}
      {shown.map((u, i) => <Token key={i} u={u} moving={moving} dur={dur} />)}
    </svg>
  );
}
