'use client';

// Hand-rolled SVG charts for the Games tab, in the house style of GrowthChart
// and TrafficTab's DayChart (one metric, direct labels, dashed gridlines, a
// dashed gold line for the comparison). Hover or touch reads one column into
// the line above the chart; there is no popover to clip.

import { useRef, useState } from 'react';
import { NEU, OUTFIT } from '@/components/neu';
import { NUM } from '../staffBits';
import { GOLD_LINE, HAIRLINE } from './kit';
import { fmtNum, HOUR_MS, localHourLabel, niceTicks, type GameHour } from './stats';

const W = 720;

/** Index of the column under the pointer, from the pointer's x on the svg. */
function columnAt(e: React.PointerEvent<SVGSVGElement>, svg: SVGSVGElement | null, padL: number, padR: number, count: number): number | null {
  if (!svg || count === 0) return null;
  const r = svg.getBoundingClientRect();
  if (r.width === 0) return null;
  const x = ((e.clientX - r.left) / r.width) * W;
  const inner = W - padL - padR;
  const i = Math.floor(((x - padL) / inner) * count);
  return i >= 0 && i < count ? i : null;
}

function Legend({ items }: { items: { label: string; kind: 'bar' | 'inner' | 'line' }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1" style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, marginTop: 6 }}>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <svg width="18" height="10" aria-hidden>
            {it.kind === 'line'
              ? <line x1="0" x2="18" y1="5" y2="5" stroke={GOLD_LINE} strokeWidth="2" strokeDasharray="4 3" />
              : <rect x="2" y={it.kind === 'bar' ? 0 : 2} width="14" height={it.kind === 'bar' ? 10 : 6} rx="2" fill={NEU.forest} opacity={it.kind === 'bar' ? 0.35 : 1} />}
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}

function Readout({ children }: { children: React.ReactNode }) {
  return <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, margin: '0 0 8px', minHeight: 20, ...NUM }}>{children}</p>;
}

// ── Plays through the day ────────────────────────────────────────────────────

/** 24 hourly columns of plays started (with finished inside) and the previous game's same hour as a dashed line. */
export function HourChart({ hours, now, prevLabel }: { hours: GameHour[]; now: number; prevLabel: string | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const H = 210, padL = 40, padR = 8, padT = 10, padB = 24;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const n = hours.length;
  const bw = n > 0 ? innerW / n : innerW;
  const max = Math.max(0, ...hours.map((h) => Math.max(h.started, h.prev_started ?? 0)));
  const { top, ticks } = niceTicks(max);
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  const future = (h: GameHour) => Date.parse(h.at) > now;
  const cx = (i: number) => padL + bw * i + bw / 2;

  const prevPoints = hours.map((h, i) => (h.prev_started == null ? null : { x: cx(i), y: y(h.prev_started) }));
  const prevPath = prevPoints.reduce((acc, p) => (p ? `${acc}${acc ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}` : acc), '');

  const peak = hours.reduce<GameHour | null>((best, h) => (!best || h.started > best.started ? h : best), null);
  const hoverHour = hover != null ? hours[hover] : null;
  const from = (h: GameHour) => localHourLabel(h.at);
  const to = (h: GameHour) => localHourLabel(new Date(Date.parse(h.at) + HOUR_MS).toISOString());

  return (
    <div>
      <Readout>
        {hoverHour ? (
          <>
            <strong style={{ fontWeight: 900 }}>{from(hoverHour)} to {to(hoverHour)}</strong>
            {future(hoverHour) ? ' not reached yet' : `: ${fmtNum(hoverHour.started)} started, ${fmtNum(hoverHour.finished)} finished`}
            {prevLabel && hoverHour.prev_started != null && `, ${prevLabel} had ${fmtNum(hoverHour.prev_started)} started`}
          </>
        ) : peak && peak.started > 0 ? (
          <span style={{ color: NEU.inkSoft }}>Busiest hour so far: <strong style={{ color: NEU.ink, fontWeight: 900 }}>{from(peak)}</strong> with {fmtNum(peak.started)} plays started. Hover or touch a column for its numbers.</span>
        ) : (
          <span style={{ color: NEU.inkSoft }}>No plays yet in this game.</span>
        )}
      </Readout>
      <div style={{ overflowX: 'auto' }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ minWidth: 520, display: 'block', fontFamily: OUTFIT, touchAction: 'pan-y' }}
          role="img"
          aria-label="Plays started per hour of the game day, in your local time"
          onPointerMove={(e) => setHover(columnAt(e, svgRef.current, padL, padR, n))}
          onPointerDown={(e) => setHover(columnAt(e, svgRef.current, padL, padR, n))}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((tk) => (
            <g key={tk}>
              <line x1={padL} x2={W - padR} y1={y(tk)} y2={y(tk)} stroke={HAIRLINE} strokeDasharray="2 3" />
              <text x={padL - 6} y={y(tk) + 3} fontSize="9" textAnchor="end" fill={NEU.inkSoft}>{fmtNum(tk)}</text>
            </g>
          ))}
          {hover != null && <rect x={padL + bw * hover} y={padT} width={bw} height={innerH} fill="rgba(27,56,40,0.06)" rx={3} />}
          {hours.map((h, i) => !future(h) && (
            <g key={h.at}>
              <rect x={padL + bw * i + bw * 0.14} y={y(h.started)} width={bw * 0.72} height={Math.max(0, padT + innerH - y(h.started))} rx={2} fill={NEU.forest} opacity={0.35} />
              <rect x={padL + bw * i + bw * 0.14} y={y(h.finished)} width={bw * 0.72} height={Math.max(0, padT + innerH - y(h.finished))} rx={2} fill={NEU.forest} opacity={0.9} />
            </g>
          ))}
          {prevPath && <path d={prevPath} fill="none" stroke={GOLD_LINE} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />}
          {hours.map((h, i) => i % 3 === 0 && (
            <text key={`t${h.at}`} x={cx(i)} y={H - 7} fontSize="9" textAnchor="middle" fill={NEU.inkSoft}>{localHourLabel(h.at)}</text>
          ))}
        </svg>
      </div>
      <Legend items={[
        { label: 'Started', kind: 'bar' },
        { label: 'Finished', kind: 'inner' },
        ...(prevLabel ? [{ label: `${prevLabel} started, same hour of its day`, kind: 'line' as const }] : []),
      ]} />
    </div>
  );
}

// ── Plain columns (score spread, plays per game) ─────────────────────────────

export interface Column { key: string; label: string; value: number; inner?: number; tip: string }

export function ColumnChart({ columns, idle, legend, ariaLabel }: {
  columns: Column[];
  idle: string;
  legend?: { label: string; kind: 'bar' | 'inner' }[];
  ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const H = 170, padL = 40, padR = 8, padT = 10, padB = 24;
  const innerW = W - padL - padR, innerH = H - padT - padB;
  const n = columns.length;
  const bw = n > 0 ? innerW / n : innerW;
  const { top, ticks } = niceTicks(Math.max(0, ...columns.map((c) => c.value)));
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  const step = n > 12 ? Math.ceil(n / 8) : 1;
  const capped = Math.min(bw * 0.72, 56);

  return (
    <div>
      <Readout>{hover != null && columns[hover] ? <strong style={{ fontWeight: 900 }}>{columns[hover].tip}</strong> : <span style={{ color: NEU.inkSoft }}>{idle}</span>}</Readout>
      <div style={{ overflowX: 'auto' }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ minWidth: 380, display: 'block', fontFamily: OUTFIT, touchAction: 'pan-y' }}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={(e) => setHover(columnAt(e, svgRef.current, padL, padR, n))}
          onPointerDown={(e) => setHover(columnAt(e, svgRef.current, padL, padR, n))}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((tk) => (
            <g key={tk}>
              <line x1={padL} x2={W - padR} y1={y(tk)} y2={y(tk)} stroke={HAIRLINE} strokeDasharray="2 3" />
              <text x={padL - 6} y={y(tk) + 3} fontSize="9" textAnchor="end" fill={NEU.inkSoft}>{fmtNum(tk)}</text>
            </g>
          ))}
          {hover != null && <rect x={padL + bw * hover} y={padT} width={bw} height={innerH} fill="rgba(27,56,40,0.06)" rx={3} />}
          {columns.map((c, i) => {
            const x = padL + bw * i + (bw - capped) / 2;
            return (
              <g key={c.key}>
                <rect x={x} y={y(c.value)} width={capped} height={Math.max(0, padT + innerH - y(c.value))} rx={2} fill={NEU.forest} opacity={c.inner != null ? 0.35 : 0.88} />
                {c.inner != null && <rect x={x} y={y(c.inner)} width={capped} height={Math.max(0, padT + innerH - y(c.inner))} rx={2} fill={NEU.forest} opacity={0.9} />}
                {i % step === 0 && <text x={padL + bw * i + bw / 2} y={H - 7} fontSize="9" textAnchor="middle" fill={NEU.inkSoft}>{c.label}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      {legend && <Legend items={legend} />}
    </div>
  );
}
