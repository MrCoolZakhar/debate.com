'use client';
// Gavelling Crisis: the small graph on every resource (round 2, owner, 14 Dec 2026). A line of the amount over time from the
// resource's own history (crisis_resource_history, the same rows the big history graph reads: staff and delegates alike, the
// database decides what each may see). Up is green, down is red, flat is grey; the last point is a dot. Read only.
// useResourceSeries reads the histories a few at a time, once per resource and amount, so a page of 40 resources never fires 40 calls at once.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CrisisRef } from '@/lib/crisis/api';
import { resourceHistory } from '@/lib/crisis/history';
import type { Resource } from '@/lib/crisis/types';
import { CK } from '../../crisisKit';

/** The amounts of one resource, oldest first, ending at what it is now. */
export type Series = number[];

const PARALLEL = 4;

export function useResourceSeries(ref: CrisisRef, resources: Resource[]): Map<string, Series> {
  const [series, setSeries] = useState<Map<string, Series>>(new Map());
  const done = useRef<Map<string, string>>(new Map());
  const key = useMemo(() => resources.map((r) => `${r.id}:${r.amount}`).sort().join('|'), [resources]);

  useEffect(() => {
    let cancelled = false;
    const todo = resources.filter((r) => done.current.get(r.id) !== String(r.amount));
    let next = 0;
    const worker = async () => {
      while (!cancelled) {
        const r = todo[next++];
        if (!r) return;
        try {
          const rows = await resourceHistory(ref, r.id);
          if (cancelled) return;
          const first = rows[0];
          // The line starts at the starting amount, then follows every change to the amount it is now. The first row usually IS the
          // starting amount, written as a change from zero: that jump is no news, and it would flatten every real change after it.
          const from = first ? first.amount_after - first.delta : 0;
          const values: number[] = rows.length && from !== 0 ? [from] : [];
          for (const row of rows) values.push(row.amount_after);
          if (!values.length || values[values.length - 1] !== r.amount) values.push(r.amount);
          done.current.set(r.id, String(r.amount));
          setSeries((p) => { const n = new Map(p); n.set(r.id, values); return n; });
        } catch { if (!cancelled) setSeries((p) => (p.has(r.id) ? p : new Map(p).set(r.id, [r.amount]))); /* a flat line, never a grey box that stays */ }
      }
    };
    const t = window.setTimeout(() => { void Promise.all(Array.from({ length: Math.min(PARALLEL, todo.length) }, worker)); }, 0);
    return () => { cancelled = true; window.clearTimeout(t); };
    // `key` carries the ids and amounts; the list itself changes identity on every read.
  }, [key, ref]); // eslint-disable-line react-hooks/exhaustive-deps

  return series;
}

/** The graph itself: a thin line over a soft area, a dot on the last point. `values` null = still reading. */
export default function ResourceSpark({ values, height = 36, fill }: { values: Series | null | undefined; height?: number;
  /** Take all the height the parent (a flex column) gives, never less than `height`. */
  fill?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const W = 200;
  const H = height;
  const box = fill ? { flex: '1 1 auto', minHeight: H } : { height: H };
  if (!values) return <span aria-hidden style={{ display: 'block', ...box, borderRadius: 8, background: CK.well, opacity: 0.6 }} />;
  const first = values[0];
  const last = values[values.length - 1];
  const flat = values.length < 2 || values.every((v) => v === first);
  const color = flat ? CK.muted : last > first ? CK.ok : last < first ? CK.danger : CK.muted;
  const pad = 4;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (i: number) => pad + (i / Math.max(1, values.length)) * (W - pad * 2);
  const y = (v: number) => (flat ? H / 2 : pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2));
  // A step line: an amount holds until the next change.
  let d = `M ${x(0)} ${y(values[0])}`;
  for (let i = 1; i < values.length; i++) d += ` L ${x(i)} ${y(values[i - 1])} L ${x(i)} ${y(values[i])}`;
  // The amount it is now holds until today, so the last change is a step and not a cliff at the edge.
  const end = values.length;
  d += ` L ${x(end)} ${y(last)}`;
  const area = `${d} L ${x(end)} ${H} L ${x(0)} ${H} Z`;
  const trend = flat ? 'No change yet' : last > first ? 'Went up over time' : last < first ? 'Went down over time' : 'Back where it began';
  return (
    <span style={{ position: 'relative', display: 'block', ...box }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={trend} style={fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : { display: 'block', width: '100%', height: H }}>
        {flat ? (
          <line x1={pad} x2={W - pad} y1={H / 2} y2={H / 2} stroke={CK.hair} strokeWidth={2} strokeDasharray="3 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ) : (
          <>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity={0.3} /><stop offset="1" stopColor={color} stopOpacity={0.02} /></linearGradient></defs>
            <path d={area} fill={`url(#${id})`} />
            <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      <span aria-hidden style={{ position: 'absolute', left: `${(x(end) / W) * 100}%`, top: `${(y(last) / H) * 100}%`, width: 8, height: 8, borderRadius: '50%', background: color, boxShadow: '0 0 0 2px #fff', transform: 'translate(-50%, -50%)' }} />
    </span>
  );
}
