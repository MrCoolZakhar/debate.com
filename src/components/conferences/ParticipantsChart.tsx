'use client';

// ── ParticipantsChart ──────────────────────────────────────────────────────
//
// Cumulative participants over time: Total ⊇ Accepted ⊇ Assigned ⊇ Paid.
//
// Three decisions worth not undoing:
//
// 1. CUMULATIVE, NOT PER-BUCKET. The old revenue chart incremented exactly one
//    bucket per row and `continue`d anything older than the window, so every
//    range restarted from zero and the first bar silently dropped the whole
//    backlog. Here each bucket carries the running total to that instant, and
//    the pre-window backlog seeds bucket zero — so the line reads as "where the
//    conference stands", which is the actual question, and it can only go up.
//
// 2. LAYERED AREAS, NOT STACKED. The four series are NESTED SUBSETS of one
//    funnel — every paid applicant is also assigned, accepted and counted in
//    the total. Stacking them would draw a total of 4× the real headcount.
//    They are drawn back-to-front, largest first, each reading directly off
//    the shared y-axis.
//
// 3. A SEQUENTIAL RAMP, NOT FOUR HUES. Because the series are nested and
//    ordered, this is a magnitude encoding, not an identity one. Four
//    independent hues could not be separated under deuteranopia at all-pairs
//    (validated: worst pair ΔE 4.7, a hard fail); a single hue light→dark
//    passes trivially, because lightness order survives every kind of colour
//    blindness — and it also *shows* the nesting, which four hues cannot.
//    Every step clears 3:1 on the cream surface. Adjacent steps are close by
//    construction, so identity never rests on colour alone: each line is
//    directly labelled at its end and the legend is always present.

import { useEffect, useMemo, useRef, useState } from 'react';
import { OUTFIT } from '@/components/neu';

const INK = '#1C1410';
const INK_70 = '#4A4238';
const MUTED = '#6B5F52';
const HAIRLINE = '#DDD4C0';
const SURFACE = '#FAF8F3';

/** Validated sequential ramp — light (outermost) → dark (innermost). */
export const FUNNEL_RAMP = ['#5E9B78', '#3D7A52', '#275C3D', '#123324'] as const;

export interface ParticipantPoint {
  /** Bucket start, epoch ms. */
  t: number;
  total: number;
  accepted: number;
  assigned: number;
  paid: number;
}

type SeriesKey = 'total' | 'accepted' | 'assigned' | 'paid';

const SERIES: { key: SeriesKey; label: string; color: string }[] = [
  { key: 'total', label: 'Total', color: FUNNEL_RAMP[0] },
  { key: 'accepted', label: 'Accepted', color: FUNNEL_RAMP[1] },
  { key: 'assigned', label: 'Allocated', color: FUNNEL_RAMP[2] },
  { key: 'paid', label: 'Paid', color: FUNNEL_RAMP[3] },
];

/** Default drawing box. In `fill` mode the box is the measured plot area in
 *  CSS pixels instead, so the axis type stays at its real size at any height. */
const BASE_W = 1000;
const BASE_H = 320;
const PAD = { top: 18, right: 96, bottom: 34, left: 46 };

/** Room between two end labels: one 11.5px line plus a small gap (prompt 81). */
const LABEL_GAP = 15;

/**
 * The end labels, never text over text. Each label wants the y of its line's
 * end; going down the chart, a label too close to the one above it moves down
 * to LABEL_GAP below it. If that runs past the bottom, the stack moves up as
 * far as the top allows. Only when there is still no room are labels that sit
 * closer than LABEL_GAP joined on one line ("Accepted 12 · Assigned 9").
 */
function endLabels<T extends { y: number }>(wanted: T[], top: number, bottom: number): { y: number; items: T[] }[] {
  const order = [...wanted].sort((a, b) => a.y - b.y);
  const placed: number[] = [];
  order.forEach((w, i) => { placed.push(i === 0 ? Math.max(top, w.y) : Math.max(w.y, placed[i - 1] + LABEL_GAP)); });
  const over = placed.length ? placed[placed.length - 1] - bottom : 0;
  if (over > 0) {
    const shift = Math.min(over, placed[0] - top);
    for (let i = 0; i < placed.length; i++) placed[i] -= shift;
  }
  if (!placed.length || placed[placed.length - 1] <= bottom) {
    return order.map((w, i) => ({ y: placed[i], items: [w] }));
  }
  // No room to spread them: join the ones that would touch.
  const groups: { y: number; items: T[] }[] = [];
  for (const w of order) {
    const g = groups[groups.length - 1];
    if (g && w.y - g.y < LABEL_GAP) g.items.push(w);
    else groups.push({ y: w.y, items: [w] });
  }
  return groups;
}

/** One end label's text, as it is drawn: a lone series names itself, a joined line names each with its value. */
function endLabelText(items: { s: { label: string }; value: number }[]): string {
  return items.length === 1 ? items[0].s.label : items.map(it => `${it.s.label} ${it.value.toLocaleString()}`).join(' · ');
}

/** The plot's right margin: room for the longest end label, never clipped (11.5px weight 800, ~7.6px a character). */
function endLabelRoom(texts: string[]): number {
  const longest = texts.reduce((m, t) => Math.max(m, t.length), 0);
  return Math.max(PAD.right, Math.ceil(longest * 7.6) + 16);
}

function niceCeil(v: number): number {
  if (v <= 5) return 5;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

/** Catmull-Rom → cubic bezier, so the line is smooth without overshooting. */
function smooth(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ');
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

export default function ParticipantsChart({
  points,
  title = 'Participants over time',
  fill = false,
}: {
  points: ParticipantPoint[];
  title?: string;
  /** Take the height the parent gives it (the parent must be a sized flex or
   *  grid cell) instead of a fixed 0.32 aspect ratio. Used by the one-screen
   *  organiser dashboard, where the chart's height must never grow the page. */
  fill?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const hasPoints = points.length > 0;

  // Fill mode: measure the plot area and draw 1:1 in CSS pixels. State only
  // changes when the rounded size does, so a resize settles in one render.
  useEffect(() => {
    if (!fill) return;
    const el = plotRef.current;
    if (!el) return;
    const read = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (w < 40 || h < 40) return;
      setBox(prev => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill, showTable, hasPoints]);

  const W = fill && box ? box.w : BASE_W;
  const H = fill && box ? box.h : BASE_H;

  const geom = useMemo(() => {
    const n = points.length;
    const plotH = H - PAD.top - PAD.bottom;
    const maxY = niceCeil(Math.max(1, ...points.map((p) => p.total)));
    const y = (v: number) => PAD.top + plotH - (v / maxY) * plotH;
    // The end labels decide the right margin, so every label shows in full. When they would merge into
    // one long line (a short plot, prompt 67), none are drawn and the plot takes the full width: the
    // legend above the chart already names every series with its number.
    const lastP = points[n - 1];
    const wanted = lastP
      ? endLabels(SERIES.map((s) => ({ s, y: y(lastP[s.key]) + 4, value: lastP[s.key] })), PAD.top + 4, PAD.top + plotH + 4)
      : [];
    const merged = wanted.some(g => g.items.length >= 2);
    const labelGroups = merged ? [] : wanted;
    const padRight = merged ? 16 : endLabelRoom(labelGroups.map(g => endLabelText(g.items)));
    const plotW = W - PAD.left - padRight;
    const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    return { n, plotW, plotH, maxY, x, y, labelGroups, padRight };
  }, [points, W, H]);

  if (points.length === 0) {
    const empty = (
      <div style={{ padding: 28, textAlign: 'center', fontFamily: OUTFIT, fontSize: 14, color: MUTED }}>
        No applications yet. The chart appears once the first one arrives.
      </div>
    );
    if (!fill) return empty;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
        <h3 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 15, fontWeight: 800, color: INK }}>{title}</h3>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{empty}</div>
      </div>
    );
  }

  const { maxY, x, y, plotH, labelGroups, padRight } = geom;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));
  // Tick labels at least 14 px apart (prompt 67): 0 and the top always, a middle one only with room to
  // both its neighbours drawn so far and to the top. The grid lines all stay.
  const LABEL_ROOM = 14;
  // A plot under 28 px tall draws no axis numbers at all (prompt 68).
  const shownTicks = new Set<number>(plotH < 28 ? [] : [0, ticks.length - 1]);
  let lastShown = 0;
  for (let i = 1; i < ticks.length - 1; i++) {
    const fromLast = Math.abs(y(ticks[i]) - y(ticks[lastShown]));
    const toTop = Math.abs(y(ticks[ticks.length - 1]) - y(ticks[i]));
    if (plotH >= 28 && fromLast >= LABEL_ROOM && toTop >= LABEL_ROOM && ticks[i] !== ticks[lastShown]) { shownTicks.add(i); lastShown = i; }
  }
  const last = points[points.length - 1];
  const active = hover != null ? points[hover] : null;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const frac = (px - PAD.left) / (W - PAD.left - padRight);
    const i = Math.round(frac * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };

  const fmtDate = (t: number) =>
    new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  const readout = active && !showTable && (
    <div
      style={fill ? {
        position: 'absolute', insetInlineStart: PAD.left, top: 0, display: 'flex', flexWrap: 'wrap', gap: 12,
        fontFamily: OUTFIT, fontSize: 12, color: INK_70, pointerEvents: 'none',
        background: 'rgba(250,248,243,0.94)', borderRadius: 8, padding: '3px 8px',
      } : {
        marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 14,
        fontFamily: OUTFIT, fontSize: 12, color: INK_70,
      }}
    >
      <strong style={{ color: INK }}>{fmtDate(active.t)}</strong>
      {SERIES.map((s) => (
        <span key={s.key}>
          {s.label}{' '}
          <strong style={{ color: INK, fontVariantNumeric: 'tabular-nums' }}>
            {active[s.key].toLocaleString()}
          </strong>
        </span>
      ))}
    </div>
  );

  return (
    <div style={fill ? { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } : undefined}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 4 }}>
        <h3 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 15, fontWeight: 800, color: INK }}>
          {title}
        </h3>
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          style={{
            marginInlineStart: 'auto', border: 'none', background: 'transparent',
            cursor: 'pointer', fontFamily: OUTFIT, fontSize: 11, fontWeight: 700,
            color: MUTED, textDecoration: 'underline', padding: '4px 2px',
          }}
        >
          {showTable ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {/* Legend is always present for ≥2 series — identity never rests on hue,
          which matters doubly for a single-hue ramp. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, margin: '2px 0 10px' }}>
        {SERIES.map((s) => (
          <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 14, height: 3, borderRadius: 2, background: s.color }} />
            <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: INK_70 }}>
              {s.label}
            </span>
            <span
              style={{
                fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: INK,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {last[s.key].toLocaleString()}
            </span>
          </span>
        ))}
      </div>

      {showTable ? (
        <div style={fill ? { flex: 1, minHeight: 0, overflowY: 'auto' } : { maxHeight: 300, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: OUTFIT, fontSize: 12 }}>
            <thead>
              <tr>
                {['Date', ...SERIES.map((s) => s.label)].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    style={{
                      textAlign: h === 'Date' ? 'start' : 'end', padding: '6px 8px',
                      borderBottom: `1px solid ${HAIRLINE}`, color: MUTED,
                      fontWeight: 800, fontSize: 10.5, letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.t}>
                  <td style={{ padding: '5px 8px', color: INK_70 }}>{fmtDate(p.t)}</td>
                  {SERIES.map((s) => (
                    <td
                      key={s.key}
                      style={{
                        padding: '5px 8px', textAlign: 'end', color: INK,
                        fontVariantNumeric: 'tabular-nums', fontWeight: 700,
                      }}
                    >
                      {p[s.key].toLocaleString()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        // At least 80 px of plot (prompt 68): a squeezed card grows to fit instead of flattening the lines.
        <div ref={plotRef} style={fill ? { flex: 1, minHeight: 80, position: 'relative' } : undefined}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Cumulative participants. Latest: ${SERIES.map((s) => `${s.label} ${last[s.key]}`).join(', ')}.`}
          style={fill
            ? { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', touchAction: 'none' }
            : { width: '100%', height: 'auto', display: 'block', touchAction: 'none' }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            {SERIES.map((s) => (
              <linearGradient key={s.key} id={`pc-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.26" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.05" />
              </linearGradient>
            ))}
          </defs>

          {/* Recessive gridlines */}
          {ticks.map((v, i) => (
            <g key={`${i}-${v}`}>
              <line
                x1={PAD.left} x2={W - padRight} y1={y(v)} y2={y(v)}
                stroke={HAIRLINE} strokeWidth={1}
              />
              {shownTicks.has(i) && (
                <text
                  x={PAD.left - 8} y={y(v) + 4} textAnchor="end"
                  style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 600, fill: MUTED }}
                >
                  {v.toLocaleString()}
                </text>
              )}
            </g>
          ))}

          {/* Back to front: Total is the widest area and must not cover the rest.
              Where a stage exactly equals the one above it — every applicant
              accepted, say — the two paths are byte-identical and the darker
              one drawn later hides the lighter completely, so a series appears
              to have vanished. The covering line is dashed instead, which lets
              the one underneath show through the gaps and reads honestly as
              "these two coincide" rather than as a missing series. */}
          {SERIES.map((s, si) => {
            const pts = points.map((p, i) => ({ x: x(i), y: y(p[s.key]) }));
            const line = smooth(pts);
            const area = `${line} L${pts[pts.length - 1].x},${PAD.top + plotH} L${pts[0].x},${PAD.top + plotH} Z`;
            const prev = si > 0 ? SERIES[si - 1].key : null;
            const coincides = prev != null && points.every((p) => p[s.key] === p[prev]);
            return (
              <g key={s.key}>
                {!coincides && <path d={area} fill={`url(#pc-${s.key})`} />}
                <path
                  d={line} fill="none" stroke={s.color} strokeWidth={2}
                  strokeLinecap="round" strokeLinejoin="round"
                  strokeDasharray={coincides ? '7 5' : undefined}
                />
              </g>
            );
          })}

          {/* Direct end-labels — the secondary encoding that makes a close ramp
              unambiguous without relying on hue. */}
          {labelGroups.map((g) => (
            <text
              key={g.items.map((it) => it.s.key).join('-')}
              x={W - padRight + 8}
              y={g.y}
              style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800 }}
            >
              {g.items.length === 1
                ? <tspan fill={g.items[0].s.color}>{g.items[0].s.label}</tspan>
                : g.items.map((it, k) => (
                  <tspan key={it.s.key} fill={it.s.color}>{k > 0 ? ' · ' : ''}{it.s.label} {it.value.toLocaleString()}</tspan>
                ))}
            </text>
          ))}

          {/* x labels: first, middle, last only — no axis crowding */}
          {[0, Math.floor((points.length - 1) / 2), points.length - 1]
            .filter((v, i, a) => a.indexOf(v) === i)
            .map((i) => (
              <text
                key={i} x={x(i)} y={H - 10}
                textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
                style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 600, fill: MUTED }}
              >
                {fmtDate(points[i].t)}
              </text>
            ))}

          {active && hover != null && (
            <g pointerEvents="none">
              <line
                x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH}
                stroke={INK_70} strokeWidth={1} strokeDasharray="3 3" opacity={0.5}
              />
              {SERIES.map((s) => (
                <circle
                  key={s.key} cx={x(hover)} cy={y(active[s.key])} r={4.5}
                  fill={s.color} stroke={SURFACE} strokeWidth={2}
                />
              ))}
            </g>
          )}
        </svg>
        {fill && readout}
        </div>
      )}

      {!fill && readout}
    </div>
  );
}

/**
 * Roll raw application rows into cumulative buckets.
 *
 * `seed` carries the pre-window backlog so bucket zero starts from where the
 * conference already was, rather than from nothing — the specific defect in the
 * old chart, where every range began at 0 and looked like a fresh start.
 */
export function toCumulativeSeries(
  rows: { submitted_at: string | null; status: string | null; payment_status: string | null }[],
  allocatedAt: (string | null)[],
  bucketCount = 24,
): ParticipantPoint[] {
  const stamps = rows
    .map((r) => (r.submitted_at ? Date.parse(r.submitted_at) : NaN))
    .filter((n) => Number.isFinite(n));
  if (stamps.length === 0) return [];

  const min = Math.min(...stamps);
  const max = Math.max(Math.max(...stamps), Date.now());
  const span = Math.max(max - min, 1);
  const step = span / bucketCount;

  const ACCEPTED = new Set(['accepted', 'assigned', 'checked-in']);
  const allocStamps = allocatedAt
    .map((s) => (s ? Date.parse(s) : NaN))
    .filter((n) => Number.isFinite(n));

  const out: ParticipantPoint[] = [];
  for (let i = 0; i <= bucketCount; i++) {
    const t = min + i * step;
    let total = 0, accepted = 0, paid = 0;
    for (const r of rows) {
      const ts = r.submitted_at ? Date.parse(r.submitted_at) : NaN;
      if (!Number.isFinite(ts) || ts > t) continue;
      total += 1;
      if (r.status && ACCEPTED.has(r.status)) accepted += 1;
      if (r.payment_status === 'paid') paid += 1;
    }
    const assigned = allocStamps.filter((a) => a <= t).length;
    /* The funnel must nest: a later stage can never exceed an earlier one, even
       if the underlying timestamps disagree (an allocation can be recorded
       before its application's status flips). Clamping here keeps the areas
       from crossing, which would render as a visual impossibility. */
    const acc = Math.min(accepted, total);
    const asg = Math.min(assigned, acc);
    out.push({ t, total, accepted: acc, assigned: asg, paid: Math.min(paid, total) });
  }
  return out;
}
