'use client';
// Gavelling Crisis: a pie of a shared total or of the land on the map. Drawing only: the words sit beside it (PieLegend).

import { CK } from '../../crisisKit';
import { pctText, sliceAmount, type Pie } from '@/lib/crisis/resourceKinds';

const at = (turn: number, r: number) => [50 + r * Math.sin(turn * 2 * Math.PI), 50 - r * Math.cos(turn * 2 * Math.PI)].map((n) => n.toFixed(3)).join(' ');

function wedge(from: number, to: number): string {
  // A full circle has no arc of its own: two halves.
  if (to - from >= 0.9999) return `M ${at(0, 49)} A 49 49 0 1 1 ${at(0.5, 49)} A 49 49 0 1 1 ${at(0, 49)} Z`;
  return `M 50 50 L ${at(from, 49)} A 49 49 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to, 49)} Z`;
}

export function SharePie({ pie, size }: { pie: Pie; size: number | string }) {
  const parts = pie.slices.filter((s) => s.pct > 0);
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((n, s) => n + s.pct / 100, 0));
  const label = parts.map((s) => `${s.name} ${pctText(s.pct)}`).join(', ');
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`${pie.type.name}: ${label || 'nothing yet'}`} style={{ width: size, height: size, flex: 'none', display: 'block' }}>
      {parts.length === 0 && <circle cx={50} cy={50} r={48} fill="none" stroke={CK.hair} strokeWidth={2} strokeDasharray="4 5" />}
      {parts.map((s, i) => {
        const from = i === 0 ? 0 : ends[i - 1];
        const mid = (from + ends[i]) / 2;
        const [x, y] = at(mid, parts.length === 1 ? 0 : 30).split(' ').map(Number);
        return (
          <g key={s.key}>
            <path d={wedge(from, ends[i])} fill={s.color} stroke={CK.card} strokeWidth={parts.length > 1 ? 1.4 : 0} strokeLinejoin="round" />
            {s.pct >= 12 && <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={800} fill={s.key === 'rest' ? CK.ink : '#fff'} style={{ fontFamily: CK.font, fontVariantNumeric: 'tabular-nums' }}>{Math.round(s.pct)}%</text>}
          </g>
        );
      })}
    </svg>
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

/** Who has what, one line each. With `onOpen`, a cabinet's line opens how its share changed. */
export function PieLegend({ pie, onOpen, small }: { pie: Pie; onOpen?: (resourceId: string) => void; small?: boolean }) {
  const inPercent = pie.type.unit === '%' && pie.total === 100;
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 120px', minWidth: 0 }}>
      {pie.slices.map((s) => {
        const body = (
          <>
            <i aria-hidden style={{ width: 11, height: 11, borderRadius: '50%', background: s.color, flex: 'none', marginTop: 4 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: small ? 12.5 : 13.5, fontWeight: 700, color: s.key === 'rest' ? CK.inkSoft : CK.ink, overflowWrap: 'anywhere' }}>{s.name}</span>
              {!inPercent && <span style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: CK.inkSoft, fontVariantNumeric: 'tabular-nums' }}>{sliceAmount(pie.type, s.amount)}</span>}
            </span>
            <b style={{ fontSize: small ? 14 : 17, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: CK.ink, whiteSpace: 'nowrap' }}>{pctText(s.pct)}</b>
          </>
        );
        const row = { display: 'flex', alignItems: 'flex-start', gap: 8, width: '100%', padding: small ? '3px 0' : '5px 0', textAlign: 'left' as const, fontFamily: CK.font };
        const id = s.resource?.id;
        return (
          <li key={s.key}>
            {onOpen && id ? (
              <button type="button" onClick={() => onOpen(id)} aria-label={`${s.name}, ${pctText(s.pct)}: see how it changed`}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform hover:translate-x-0.5"
                style={{ ...row, border: 0, background: 'transparent', cursor: 'pointer', borderRadius: 8 }}>{body}</button>
            ) : <span style={row}>{body}</span>}
          </li>
        );
      })}
    </ul>
  );
}
