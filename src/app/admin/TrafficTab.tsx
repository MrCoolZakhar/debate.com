'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Gavelling staff → Traffic. Two views behind one quiet switch:
//   Traffic   the site-wide anonymous page counter (site_page_views, written by
//             /api/site-view) and the Spotlight and Store numbers, for 7, 30 or
//             90 days. One RPC, admin_site_traffic(p_days), gated in the
//             database on is_platform_admin().
//   Activity  the platform event feed (ActivityTab).
// The chosen view is remembered per browser (localStorage, read and written
// inside try/catch). Raw errors are kept on purpose here (/admin).
//
// Charts follow the Data tab's rules: one metric per chart, direct labels,
// the bar is a magnitude cue and the number beside it is the data.
//
// Section, StatStrip and DayChart are exported for StoreTab.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Loader from '@/components/Loader';
import GSelect from '@/components/GSelect';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, NEU_GRADIENTS, OUTFIT, EASE, NeuCard, smoothPath } from '@/components/neu';
import { int, NUM, RED } from './staffBits';
import ActivityTab from './ActivityTab';

interface Traffic {
  ok: boolean;
  by_day: { day: string; views: number }[];
  by_page: { page: string; views: number }[];
  by_source: { source: string; views: number }[];
  spotlights: { conference: string; placement: string; target: string; views: number; clicks: number }[];
  store: { spotlight_credits: number; email_credits: number; sponsorship_added: number; guide_unlocks: number };
}

type Days = 7 | 30 | 90;
type View = 'traffic' | 'activity';

const VIEW_KEY = 'gv-admin-traffic-view';

interface PageSeries { page: string | null; pages: string[]; by_day: { day: string; views: number }[] }

// The daily chart's page filter: page FAMILIES (the part of the page key
// before any '/'), matched by admin_site_page_series(p_days, p_page), where
// 'guides' also counts 'guides/<slug>'. Any other family the server saw in the
// window is appended with its key as the label.
const PAGE_FAMILIES: { key: string; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'explore', label: 'Explore' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'map', label: 'Map' },
  { key: 'create', label: 'Create' },
  { key: 'conference', label: 'Conference pages' },
  { key: 'guides', label: 'Guides' },
  { key: 'blog', label: 'Blog' },
  { key: 'pricing', label: 'Pricing' },
  { key: 'help', label: 'Help' },
  { key: 'join', label: 'Join' },
  { key: 'store', label: 'Store' },
  { key: 'games', label: 'Games' },
  { key: 'jobs', label: 'Job Board' },
];
const familyLabel = (k: string) => PAGE_FAMILIES.find(f => f.key === k)?.label ?? k.charAt(0).toUpperCase() + k.slice(1);

// ── The shell: the view switch and the window ────────────────────────────────

export default function TrafficTab() {
  // null until the stored choice has been read, so the other view never mounts
  // (and never fetches) for a moment first.
  const [view, setView] = useState<View | null>(null);
  const [days, setDays] = useState<Days>(30);

  useEffect(() => {
    let v: View = 'traffic';
    try { if (localStorage.getItem(VIEW_KEY) === 'activity') v = 'activity'; } catch { /* private window: default */ }
    void Promise.resolve().then(() => setView(v));
  }, []);

  function pick(v: View) {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* not remembered */ }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Segmented<View>
          label="View"
          value={view ?? 'traffic'}
          onChange={pick}
          options={[{ value: 'traffic', label: 'Traffic' }, { value: 'activity', label: 'Activity' }]}
        />
        {view === 'traffic' && (
          <Segmented<Days>
            label="Window"
            value={days}
            onChange={setDays}
            options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }]}
          />
        )}
      </div>
      {view === 'traffic' && <TrafficView days={days} />}
      {view === 'activity' && <ActivityTab />}
    </div>
  );
}

/** A quiet segmented control: sentence case, the chosen option raised on white. */
function Segmented<V extends string | number>({ label, value, onChange, options }: {
  label: string; value: V; onChange: (v: V) => void; options: { value: V; label: string }[];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex"
      style={{ gap: 2, padding: 3, borderRadius: 12, backgroundColor: NEU.well }}
    >
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className="focus:outline-none focus-visible:ring-2"
            style={{
              fontFamily: OUTFIT, fontSize: 13, fontWeight: on ? 800 : 600, padding: '6px 14px', borderRadius: 9, border: 'none', cursor: 'pointer',
              backgroundColor: on ? '#FFFFFF' : 'transparent', color: on ? NEU.forest : NEU.inkSoft,
              boxShadow: on ? NEU.outSm : 'none', transition: `background-color 160ms ${EASE}, color 160ms ${EASE}`,
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ── The Traffic view ─────────────────────────────────────────────────────────

function TrafficView({ days }: { days: Days }) {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [t, setT] = useState<Traffic | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // null = Whole site.
  const [page, setPage] = useState<string | null>(null);
  const [series, setSeries] = useState<{ key: string; data: PageSeries } | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !userId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      setBusy(true);
      const { data, error: e } = await supabase.rpc('admin_site_traffic', { p_days: days });
      if (!alive) return;
      setBusy(false);
      if (e) { setError(e.message); return; }
      const d = data as Traffic;
      if (!d?.ok) { setError('not authorised'); return; }
      setError(null);
      setT(d);
    })();
    return () => { alive = false; };
  }, [authLoading, userId, days]);

  // The daily chart: one read per (window, page family).
  const seriesKey = `${days}|${page ?? ''}`;
  useEffect(() => {
    if (authLoading || !userId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const { data, error: e } = await supabase.rpc('admin_site_page_series', { p_days: days, p_page: page });
      if (!alive) return;
      if (e) { setSeriesError(e.message); return; }
      setSeriesError(null);
      setSeries({ key: `${days}|${page ?? ''}`, data: data as PageSeries });
    })();
    return () => { alive = false; };
  }, [authLoading, userId, days, page]);

  if (error) return <p style={{ fontFamily: OUTFIT, color: RED, fontSize: 13 }}>{error}</p>;
  if (!t) return <div className="py-16 flex justify-center"><Loader /></div>;

  const current = series && series.key === seriesKey ? series.data : null;
  // Whole site falls back to admin_site_traffic's own series until the page read lands.
  const dayPoints = current?.by_day ?? (page === null ? t.by_day : []);
  const totalViews = dayPoints.reduce((n, d) => n + d.views, 0);
  const perDay = Math.round(totalViews / days);
  const familyKeys = [
    ...PAGE_FAMILIES.map(f => f.key),
    ...(series?.data.pages ?? []).filter(k => k && !PAGE_FAMILIES.some(f => f.key === k)),
  ];
  const pageOptions = [
    { value: '', label: 'Whole site' },
    ...familyKeys.map(k => ({ value: k, label: familyLabel(k) })),
  ];
  const chartTitle = page === null ? 'Daily views: Whole site' : `Daily views: ${familyLabel(page)}`;
  const totalSpotViews = t.spotlights.reduce((n, s) => n + s.views, 0);
  const totalSpotClicks = t.spotlights.reduce((n, s) => n + s.clicks, 0);

  return (
    <div className="flex flex-col gap-5">
      <Section
        title={chartTitle}
        aside={
          <div className="flex items-center gap-3 flex-wrap">
            <span style={{ width: 200 }}>
              <GSelect
                aria-label="Page"
                size="sm"
                value={page ?? ''}
                onChange={v => setPage(v === '' ? null : v)}
                options={pageOptions}
              />
            </span>
          </div>
        }
      >
        <div className="flex items-baseline gap-x-6 gap-y-1 flex-wrap mb-3">
          <span className="flex items-baseline gap-2">
            <span style={{ fontFamily: OUTFIT, fontSize: 40, fontWeight: 900, letterSpacing: '-0.025em', color: NEU.ink, lineHeight: 1, ...NUM }}>{int(totalViews)}</span>
            <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: NEU.inkSoft }}>views in {days} days</span>
          </span>
          <span className="flex items-baseline gap-2">
            <span style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, color: NEU.ink, ...NUM }}>{int(perDay)}</span>
            <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: NEU.inkSoft }}>a day on average</span>
          </span>
          {busy && <RefreshCw size={14} strokeWidth={1.5} className="animate-spin" style={{ color: NEU.inkSoft }} />}
        </div>
        {seriesError ? (
          <p style={{ fontFamily: OUTFIT, color: RED, fontSize: 12 }}>{seriesError}</p>
        ) : !current && page !== null ? (
          <div className="py-10 flex justify-center"><Loader /></div>
        ) : (
          <DayChart points={dayPoints} days={days} label={chartTitle} />
        )}
        <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, marginTop: 10 }}>
          Anonymous daily counts. No cookie, no IP, no identifier. Counting began 25 Sep 2026.
        </p>
      </Section>

      <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))' }}>
        <Section title="Top Pages">
          <RankedBars rows={t.by_page.slice(0, 14).map(p => ({ key: p.page, label: p.page, n: p.views }))} />
        </Section>
        <Section title="Top Sources">
          <RankedBars rows={t.by_source.slice(0, 14).map(s => ({ key: s.source, label: s.source, n: s.views }))} />
        </Section>
      </div>

      <Section
        title="Spotlights"
        aside={
          <div className="flex items-baseline gap-5 flex-wrap">
            <Figure value={int(totalSpotViews)} word="views" />
            <Figure value={int(totalSpotClicks)} word="clicks" />
            <Figure value={totalSpotViews > 0 ? `${((totalSpotClicks / totalSpotViews) * 100).toFixed(1)}%` : '0%'} word="click rate" />
          </div>
        }
      >
        {t.spotlights.length === 0 ? (
          <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>No spotlight views in this window.</p>
        ) : (
          <div className="overflow-x-auto">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: OUTFIT, fontSize: 13.5 }}>
              <thead>
                <tr style={{ color: NEU.inkSoft, fontSize: 12, fontWeight: 600 }}>
                  <th style={{ textAlign: 'left', padding: '4px 10px 8px', fontWeight: 600 }}>Conference</th>
                  <th style={{ textAlign: 'left', padding: '4px 10px 8px', fontWeight: 600 }}>Placement</th>
                  <th style={{ textAlign: 'right', padding: '4px 10px 8px', fontWeight: 600 }}>Views</th>
                  <th style={{ textAlign: 'right', padding: '4px 10px 8px', fontWeight: 600 }}>Clicks</th>
                  <th style={{ textAlign: 'right', padding: '4px 10px 8px', fontWeight: 600 }}>Click rate</th>
                </tr>
              </thead>
              <tbody>
                {t.spotlights.map((s, i) => {
                  const rate = s.views > 0 ? (s.clicks / s.views) * 100 : null;
                  return (
                    <tr key={`${s.conference}-${s.placement}-${s.target}-${i}`} style={{ borderTop: '1px solid rgba(27,56,40,0.09)' }}>
                      <td style={{ padding: '10px', fontWeight: 800, color: NEU.ink, overflowWrap: 'anywhere' }}>{s.conference}</td>
                      <td style={{ padding: '10px', color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{s.placement}{s.target ? ` (${s.target})` : ''}</td>
                      <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: NEU.ink, ...NUM }}>{int(s.views)}</td>
                      <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: NEU.ink, ...NUM }}>{int(s.clicks)}</td>
                      <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: rate === null ? NEU.inkSoft : NEU.forest, ...NUM }}>
                        {rate === null ? 'None' : `${rate.toFixed(1)}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Store" kicker="Credits, not money">
        <StatStrip items={[
          { label: 'Spotlight credits', value: int(t.store.spotlight_credits) },
          { label: 'Email credits', value: int(t.store.email_credits) },
          { label: 'Sponsorship added', value: int(t.store.sponsorship_added) },
          { label: 'Guide unlocks', value: int(t.store.guide_unlocks) },
        ]} />
      </Section>
    </div>
  );
}

/** A big number with its word beside it. */
function Figure({ value, word }: { value: string; word: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span style={{ fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: NEU.ink, ...NUM }}>{value}</span>
      <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: NEU.inkSoft }}>{word}</span>
    </span>
  );
}

// ── Pieces, in the Data tab's manner ─────────────────────────────────────────

/** A card with a Title Case heading, an optional line under it and an optional
 *  control or figures on the right. `icon` and `gradient` are accepted so older
 *  callers (StoreTab) keep compiling; no icon tile is drawn any more. */
export function Section({ title, kicker, aside, children }: {
  icon?: unknown; gradient?: unknown;
  title: string; kicker?: string; aside?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <NeuCard style={{ padding: '20px 22px 22px' }}>
      <div className="flex items-center justify-between gap-x-4 gap-y-2 mb-4 flex-wrap">
        <div className="min-w-0">
          <h2 style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, color: NEU.ink, letterSpacing: '-0.01em', overflowWrap: 'anywhere' }}>{title}</h2>
          {kicker && <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, marginTop: 2 }}>{kicker}</p>}
        </div>
        {aside}
      </div>
      {children}
    </NeuCard>
  );
}

export function StatStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 0, padding: '4px 0', borderRadius: 14, backgroundColor: NEU.wash }}>
      {items.map((it, i) => (
        <div key={it.label} className="flex-1" style={{ minWidth: 110, padding: '10px 16px', borderInlineStart: i === 0 ? 'none' : '1px solid rgba(27,56,40,0.09)' }}>
          <p style={{ fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, letterSpacing: '-0.02em', color: NEU.ink, lineHeight: 1.1, ...NUM }}>{it.value}</p>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.inkSoft, marginTop: 3 }}>{it.label}</p>
        </div>
      ))}
    </div>
  );
}

function RankedBars({ rows }: { rows: { key: string; label: string; n: number }[] }) {
  const top = Math.max(1, ...rows.map(r => r.n));
  if (rows.length === 0) return <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, padding: '8px 2px' }}>Nothing yet.</p>;
  return (
    <div className="flex flex-col" style={{ gap: 9 }}>
      {rows.map(r => (
        <div key={r.key} className="flex items-center gap-3">
          <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink, width: 'clamp(110px, 34%, 210px)', flexShrink: 0, overflowWrap: 'anywhere' }}>{r.label}</span>
          <span className="flex-1" style={{ minWidth: 40, height: 8, borderRadius: 999, backgroundColor: NEU.well }}>
            <span style={{ display: 'block', height: '100%', borderRadius: 999, width: `max(${((r.n / top) * 100).toFixed(1)}%, 8px)`, background: `linear-gradient(90deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`, transition: `width 600ms ${EASE}` }} />
          </span>
          <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: NEU.ink, width: 56, textAlign: 'end', flexShrink: 0, ...NUM }}>{int(r.n)}</span>
        </div>
      ))}
    </div>
  );
}

/** Whole-number gridlines with no repeats: a 1, 2 or 5 step (times a power of
 *  ten, never under 1) that reaches the maximum. All zero draws 0 and 1. */
function dayTicks(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * pow).find(v => v >= raw) ?? 10 * pow);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return { top, ticks };
}

const dayWord = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** Daily bars with a dashed 7-day mean, like the Data tab's growth chart. Days
 *  with no row are drawn as zero so the axis is a real calendar. Hovering a day
 *  reads its number above the chart. */
export function DayChart({ points, days, label, unit = 'views' }: { points: { day: string; views: number }[]; days: number; label: string; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const byDay = new Map(points.map(p => [p.day.slice(0, 10), p.views]));
  const series: { d: string; v: number }[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    series.push({ d: iso, v: byDay.get(iso) ?? 0 });
  }
  const W = 960, H = 240, padL = 40, padB = 26, padT = 12;
  const { top: max, ticks } = dayTicks(Math.max(0, ...series.map(s => s.v)));
  const empty = series.every(s => s.v === 0);
  const innerW = W - padL - 6, innerH = H - padT - padB;
  const bw = innerW / series.length;
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const mean = series.map((_, i) => {
    const slice = series.slice(Math.max(0, i - 6), i + 1);
    return slice.reduce((n, s) => n + s.v, 0) / slice.length;
  });
  const meanPts = mean.map((m, i) => ({ x: padL + bw * i + bw / 2, y: y(m) }));
  const hovered = hover !== null ? series[hover] : null;
  return (
    <div style={{ overflowX: 'auto' }}>
      <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, minHeight: 20, marginBottom: 4, ...NUM }}>
        {hovered
          ? <><strong style={{ color: NEU.ink }}>{int(hovered.v)} {unit}</strong> on {dayWord(hovered.d)}</>
          : empty ? `No ${unit} in this window.` : 'Bars are the daily count, the dashed line is the 7-day mean. Hover a day to read it.'}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ minWidth: 480, display: 'block', fontFamily: OUTFIT }}
        role="img"
        aria-label={`${label}, per day over ${days} days`}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((tk, i) => (
          <g key={`${i}-${tk}`}>
            <line x1={padL} x2={W - 6} y1={y(tk)} y2={y(tk)} stroke={NEU.forest} strokeOpacity={0.14} strokeDasharray="2 4" />
            <text x={padL - 8} y={y(tk) + 3.5} fontSize="11" textAnchor="end" fill={NEU.inkSoft}>{int(tk)}</text>
          </g>
        ))}
        {series.map((s, i) => (
          <rect
            key={s.d}
            x={padL + bw * i + bw * 0.14}
            y={y(s.v)}
            width={bw * 0.72}
            height={Math.max(0, padT + innerH - y(s.v))}
            rx={Math.min(4, bw * 0.3)}
            fill={hover === i ? NEU.deepGold : NEU.forest}
            opacity={hover === null || hover === i ? 0.92 : 0.6}
          />
        ))}
        <path d={smoothPath(meanPts)} fill="none" stroke={NEU.deepGold} strokeWidth={2.2} strokeDasharray="6 5" pointerEvents="none" />
        {series.map((s, i) => (i === 0 || i === series.length - 1 || (days > 7 && i % Math.round(days / 6) === 0)) && (
          <text key={`t${s.d}`} x={padL + bw * i + bw / 2} y={H - 7} fontSize="11" textAnchor="middle" fill={NEU.inkSoft}>{s.d.slice(5)}</text>
        ))}
        {series.map((s, i) => (
          <rect
            key={`h${s.d}`}
            x={padL + bw * i}
            y={padT}
            width={bw}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
      </svg>
    </div>
  );
}
