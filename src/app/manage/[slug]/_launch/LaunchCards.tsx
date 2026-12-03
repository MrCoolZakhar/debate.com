'use client';

/**
 * The three cards under the launch track's main card (render: cBottom and
 * cBottomBig): Applicants Against Target, Where Applicants Come From, Money
 * Received. `big` is the verified ending's larger, animated version.
 * Applicants and money come from LaunchData; the traffic summary is read once
 * here (the same RPC the Insights card uses).
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import type { TrafficSummary } from '@/components/conferences/TrafficSourcesCard';
import { formatCents } from '@/app/manage/[slug]/financials/shared';
import type { LaunchData } from './launchTypes';
import { LT } from './launchKit';

const SOURCE_LABEL: Record<string, string> = {
  google: 'Google',
  gavelling: 'Explore',
  social: 'Social media',
  other_search: 'Other search',
  email: 'Email',
  direct: 'Direct',
  other: 'Other',
};

export const CARDS_CSS = `
.lt-cbot{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;flex:none}
.lt-cb{padding:14px 16px;display:flex;flex-direction:column;min-width:0;color:inherit;text-decoration:none}
a.lt-cb:focus{outline:none}
a.lt-cb:focus-visible{outline:3px solid #B6871F;outline-offset:2px}
.lt-cb .lt-bg{font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1.05;margin-top:8px;font-variant-numeric:tabular-nums}
.lt-cb .lt-bg small{font-size:15px;color:var(--lt-soft);font-weight:600;letter-spacing:0}
.lt-cb .lt-bg.e{color:#CFC5B3}
.lt-cb p{margin:6px 0 0;font-size:12.5px;color:var(--lt-soft);line-height:1.45}
.lt-sbar{height:11px;border-radius:6px;background:#EDE7D8;box-shadow:var(--lt-inSm);display:flex;overflow:hidden;margin:12px 0 9px;flex:none}
.lt-sbar i{display:block;height:100%;width:var(--w)}
.lt-lg3{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:12px;font-weight:600;color:var(--lt-soft)}
.lt-lg3 i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
.lt-src{display:grid;gap:6px;margin-top:12px}
.lt-src div{display:grid;grid-template-columns:84px 1fr 34px;gap:9px;align-items:center;font-size:12px;font-weight:600}
.lt-src div>span{overflow-wrap:anywhere;line-height:1.15}
.lt-src em{height:8px;border-radius:4px;background:#EDE7D8;overflow:hidden;display:block}
.lt-src em i{display:block;height:100%;width:var(--w);background:linear-gradient(90deg,#1B3828,#2A5A3C)}
.lt-src b{text-align:right;color:var(--lt-soft)}
.lt-cbot.big .lt-cb{animation:lt-grow .9s cubic-bezier(.2,.8,.2,1) both;transform-origin:50% 100%;padding:18px 20px}
.lt-cbot.big .lt-cb:nth-child(2){animation-delay:.1s}
.lt-cbot.big .lt-cb:nth-child(3){animation-delay:.2s}
.lt-cbot.big .lt-bg{font-size:46px;margin-top:10px}
.lt-cbot.big .lt-bg small{font-size:18px}
.lt-cbot.big .lt-sbar i{animation:lt-barw 1.2s .45s cubic-bezier(.2,.8,.2,1) both}
.lt-cbot.big .lt-src em i{animation:lt-barw 1.2s .55s cubic-bezier(.2,.8,.2,1) both}
`;

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Counts up to `target` in 1.2 s on mount (and on later changes); `step`
 *  rounds the in-between values (the end value is always exact). */
function useCountUp(target: number, animate: boolean, step = 1): number {
  const [v, setV] = useState(animate && !reducedMotion() ? 0 : target);
  const from = useRef(v);
  const live = animate && !reducedMotion();
  useEffect(() => {
    if (!live) return;
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1200);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = p >= 1 ? target : Math.round((start + (target - start) * eased) / step) * step;
      from.current = cur;
      setV(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, live, step]);
  return live ? v : target;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function useTraffic(conferenceId: string): { summary: TrafficSummary | null; loaded: boolean } {
  const [summary, setSummary] = useState<TrafficSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const { data, error } = await client.rpc('conference_traffic_summary', { p_conference: conferenceId });
        const d = data as ({ ok: boolean } & TrafficSummary) | null;
        if (!cancelled && !error && d?.ok) setSummary(d);
      } catch {
        /* an unreadable summary just shows the empty state */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [conferenceId]);
  return { summary, loaded };
}

function ApplicantsCard({ data, big, slug }: { data: LaunchData; big: boolean; slug: string }) {
  const { counts } = data;
  const noRoles = data.roles.every(r => !r.is_enabled);
  const shown = useCountUp(counts.total, big);
  const target = Math.max(counts.expected, counts.total, 1);
  const segs = [
    { n: counts.delegates, color: '#1B3828', one: 'delegate', many: 'delegates' },
    { n: counts.advisors, color: '#B6871F', one: 'advisor', many: 'advisors' },
    { n: counts.chairs, color: '#2F63B0', one: 'chair', many: 'chairs' },
    { n: counts.observers, color: '#7C6A4F', one: 'observer', many: 'observers' },
  ];
  const legend = segs.filter((s, i) => i === 0 || s.n > 0);
  return (
    <Link href={`/manage/${slug}/applications`} className="lt-card lt-cb">
      <h2 className="lt-h2">Applicants Against Target</h2>
      <div className={`lt-bg${noRoles ? ' e' : ''}`}>
        <span>{noRoles ? '0' : shown}</span>
        {counts.expected > 0 && <small> / {counts.expected}</small>}
      </div>
      <div className="lt-sbar">
        {segs.filter(s => s.n > 0).map(s => (
          <i key={s.color} style={{ ['--w' as string]: `${(s.n / target) * 100}%`, background: s.color }} />
        ))}
      </div>
      {noRoles ? (
        <p style={{ marginTop: 0 }}>Counting starts when you open applications.</p>
      ) : (
        <div className="lt-lg3">
          {legend.map(s => (
            <span key={s.color}><i style={{ background: s.color }} />{plural(s.n, s.one, s.many)}</span>
          ))}
        </div>
      )}
    </Link>
  );
}

function SourcesCard({ data, big }: { data: LaunchData; big: boolean }) {
  const { summary, loaded } = useTraffic(data.conference.id);
  const views = (summary?.views ?? []).reduce((a, r) => a + (r.views || 0), 0);
  const apps = (summary?.applications ?? []).reduce((a, r) => a + (r.n || 0), 0);
  const hasViews = views > 0;
  const conversion = hasViews ? Math.round((apps / views) * 1000) / 10 : 0;
  const conversionTarget = Math.round(conversion * 10);
  const shown = useCountUp(conversionTarget, big && hasViews) / 10;

  const rows: { label: string; pct: number }[] = [];
  if (hasViews) {
    const by = new Map<string, number>();
    for (const r of summary?.views ?? []) by.set(r.source, (by.get(r.source) ?? 0) + (r.views || 0));
    const named = [...by.entries()].filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1]);
    const top = named.slice(0, 3);
    const restViews = named.slice(3).reduce((a, [, v]) => a + v, 0) + (by.get('other') ?? 0);
    for (const [k, v] of top) rows.push({ label: SOURCE_LABEL[k] ?? k, pct: Math.round((v / views) * 100) });
    if (restViews > 0) rows.push({ label: 'Other', pct: Math.round((restViews / views) * 100) });
  }

  return (
    <div className="lt-card lt-cb">
      <h2 className="lt-h2">Where Applicants Come From</h2>
      {hasViews ? (
        <>
          <div className="lt-bg">{shown.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%<small> conversion</small></div>
          <div className="lt-src">
            {rows.map(r => (
              <div key={r.label}><span>{r.label}</span><em><i style={{ ['--w' as string]: `${r.pct}%` }} /></em><b>{r.pct}%</b></div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="lt-bg e">–</div>
          {loaded && <p>Most conferences get their first applicant within a day of sharing their link.</p>}
        </>
      )}
    </div>
  );
}

function MoneyCard({ data, big, slug }: { data: LaunchData; big: boolean; slug: string }) {
  const m = data.money;
  const cur = m?.currency || data.conference.fee_currency || 'USD';
  const received = (m?.received_cents ?? 0) + (m?.offline_cents ?? 0);
  const outstanding = m?.outstanding_cents ?? 0;
  const any = received > 0 || outstanding > 0;
  const shown = useCountUp(received, big && any, 100);
  const total = received + outstanding;
  const c = data.conference;
  const paymentsSet = !!c.payment_method || c.platform_collects;
  return (
    <div className="lt-card lt-cb">
      <h2 className="lt-h2">Money Received</h2>
      {any ? (
        <>
          <div className="lt-bg">{formatCents(shown, cur)}</div>
          <div className="lt-sbar">
            <i style={{ ['--w' as string]: `${total > 0 ? (received / total) * 100 : 0}%`, background: LT.forest }} />
          </div>
          <p style={{ marginTop: 0 }}>
            {formatCents(outstanding, cur)} outstanding.{' '}
            <Link href={`/manage/${slug}/financials`} className="lt-link">Financials</Link>
          </p>
        </>
      ) : (
        <>
          <div className="lt-bg e">–</div>
          <p>
            {paymentsSet ? 'Payments show up here as people pay.' : 'Choose how you get paid and it shows up here.'}{' '}
            <Link href={`/manage/${slug}/financials`} className="lt-link">Financials</Link>
          </p>
        </>
      )}
    </div>
  );
}

export function LaunchCards({ data, big, slug }: { data: LaunchData; big: boolean; slug: string }) {
  return (
    <div className={`lt-cbot${big ? ' big' : ''}`}>
      <ApplicantsCard data={data} big={big} slug={slug} />
      <SourcesCard data={data} big={big} />
      <MoneyCard data={data} big={big} slug={slug} />
    </div>
  );
}
