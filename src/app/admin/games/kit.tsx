'use client';

// Small pieces for the Games tab: a titled card, a number tile, a change line,
// ranked bars and grey skeletons. Gavelling's own page style (CLAUDE.md §8):
// white cards with the forest-tinted shadow, bare Lucide icons in ink, no tiles
// behind icons, no count pills, no tracked capitals.

import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import { EASE, NEU, NEU_GRADIENTS, NeuCard, OUTFIT } from '@/components/neu';
import { InfoHint } from '@/components/HoverHint';
import { NUM } from '../staffBits';
import type { Delta } from './stats';

export const RED = '#8B2020';
export const GOLD_LINE = '#B6871F';
export const HAIRLINE = '#DDD4C0';
export const RULE = '1px solid rgba(27,56,40,0.09)';

/** A titled card. `hint` is the one place a definition lives. */
export function Block({ icon: Icon, title, kicker, hint, hintLabel, aside, children }: {
  icon?: LucideIcon;
  title: string;
  kicker?: string;
  hint?: string;
  hintLabel?: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <NeuCard style={{ padding: '18px 20px 20px', minWidth: 0 }}>
      <div className="flex items-start gap-2.5 mb-4 flex-wrap">
        {Icon && <Icon size={20} strokeWidth={1.5} aria-hidden style={{ color: NEU.ink, marginTop: 1, flexShrink: 0 }} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h2 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.01em', margin: 0 }}>{title}</h2>
            {hint && <InfoHint text={hint} label={hintLabel ?? `About ${title}`} side="bottom" />}
          </div>
          {kicker && <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: '1px 0 0' }}>{kicker}</p>}
        </div>
        {aside}
      </div>
      {children}
    </NeuCard>
  );
}

/** "+12%" with an arrow. Tinted only when `tone` says more is better; the arrow and sign carry it anyway. */
export function DeltaLine({ delta, vs, tone = 'good-up' }: { delta: Delta | null; vs: string; tone?: 'good-up' | 'neutral' }) {
  if (!delta) return <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, margin: 0 }}>No comparison yet</p>;
  const Icon = delta.dir === 'up' ? ArrowUpRight : delta.dir === 'down' ? ArrowDownRight : ArrowRight;
  const color = tone === 'neutral' || delta.dir === 'flat' ? NEU.inkSoft : delta.dir === 'up' ? NEU.forest : RED;
  return (
    <p className="flex items-center gap-1 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, margin: 0 }}>
      <Icon size={14} strokeWidth={1.75} aria-hidden style={{ color, flexShrink: 0 }} />
      <strong style={{ fontWeight: 800, color, ...NUM }}>{delta.text}</strong>
      <span>{vs}</span>
    </p>
  );
}

/** One focal number with its word beside it, an optional second line, and a change line. */
export function Tile({ label, value, sub, delta, vs, tone, hint }: {
  label: string;
  value: string;
  sub?: string;
  delta?: Delta | null;
  vs?: string;
  tone?: 'good-up' | 'neutral';
  hint?: string;
}) {
  return (
    <div style={{ backgroundColor: NEU.base, borderRadius: 16, boxShadow: NEU.inSm, padding: '14px 16px', minWidth: 0 }}>
      <div className="flex items-center gap-0.5">
        <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft, margin: 0 }}>{label}</p>
        {hint && <InfoHint text={hint} label={`About ${label}`} />}
      </div>
      <p style={{ fontFamily: OUTFIT, fontSize: 30, fontWeight: 900, color: NEU.ink, lineHeight: 1.1, margin: '2px 0 0', letterSpacing: '-0.02em', ...NUM }}>{value}</p>
      <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: '2px 0 6px', minHeight: 16 }}>{sub ?? ''}</p>
      {delta !== undefined && <DeltaLine delta={delta} vs={vs ?? ''} tone={tone} />}
    </div>
  );
}

/** Ranked rows with a bar behind the count. Labels wrap, never cut. */
export function RankList({ rows, empty = 'Nothing yet', lead }: {
  rows: { key: string; label: string; sub?: string; n: number; lead?: React.ReactNode }[];
  empty?: string;
  lead?: boolean;
}) {
  const top = Math.max(1, ...rows.map((r) => r.n));
  if (rows.length === 0) return <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: 0 }}>{empty}</p>;
  return (
    <div className="flex flex-col" style={{ gap: 8 }}>
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2.5">
          {lead && <span style={{ width: 24, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>{r.lead}</span>}
          <div className="min-w-0 flex-1">
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.ink, margin: 0, overflowWrap: 'anywhere' }}>
              {r.label}
              {r.sub && <span style={{ fontWeight: 500, color: NEU.inkSoft }}> · {r.sub}</span>}
            </p>
            <span style={{ display: 'block', height: 6, borderRadius: 999, backgroundColor: NEU.base, boxShadow: NEU.inSm, marginTop: 3 }}>
              <span style={{ display: 'block', height: '100%', borderRadius: 999, width: `max(${((r.n / top) * 100).toFixed(1)}%, 6px)`, background: `linear-gradient(90deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`, transition: `width 500ms ${EASE}` }} />
            </span>
          </div>
          <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: NEU.ink, width: 48, textAlign: 'end', flexShrink: 0, ...NUM }}>{r.n.toLocaleString('en-GB')}</span>
        </div>
      ))}
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%', r = 10 }: { h?: number; w?: number | string; r?: number }) {
  return <div className="animate-pulse" style={{ height: h, width: w, borderRadius: r, backgroundColor: 'rgba(27,56,40,0.09)' }} />;
}

/** Grey placeholders shaped like a game's detail. */
export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <NeuCard style={{ padding: 20 }}>
        <Skeleton h={18} w={180} />
        <div className="grid gap-3 mt-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} h={96} r={16} />)}
        </div>
      </NeuCard>
      <NeuCard style={{ padding: 20 }}>
        <Skeleton h={18} w={160} />
        <div className="mt-4"><Skeleton h={190} r={14} /></div>
      </NeuCard>
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(420px,1fr))' }}>
        {[0, 1, 2, 3].map((i) => (
          <NeuCard key={i} style={{ padding: 20 }}>
            <Skeleton h={16} w="70%" />
            <div className="mt-3"><Skeleton h={120} r={14} /></div>
          </NeuCard>
        ))}
      </div>
    </div>
  );
}
