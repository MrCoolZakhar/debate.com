'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Gavelling staff → Data. The morning page.
//
// Peter and Christian read this before they read anything else, so it is built
// as a decision surface rather than a report dump: eight tiles for the last 24
// hours, then ONLY the things that need a person today (an exception panel that
// shrinks to one calm line when nothing does, and carries the error rows:
// failed mail, new crashes, sign-in dead ends), then everything else in quiet
// panels underneath. A section with nothing happening is one line, never a
// full-size block.
//
// SECURITY: this component holds no access logic worth trusting. The gate is
// admin_platform_metrics() / admin_data_lists(), both SECURITY DEFINER, both
// raising 'not authorised' unless is_platform_admin(). The tab shell already
// gates on admin_conference_overview(), but a UI that never renders is not a
// permission — these two own their own gate in the database.
//
// TWO CALLS ON PURPOSE:
//   • admin_platform_metrics(days) is all aggregate, carries no personal data,
//     and is what the Refresh button re-fetches.
//   • admin_data_lists(limit) carries names, emails and crash URLs, and is
//     fetched once on mount. Re-polling people is not a thing this page needs.
//
// EVERY DEFINITION IS INHERITED, NEVER RESTATED. The RPC shares
// compose_daily_platform_report()'s windows and filters (active conferences,
// rolling 24 hours, money never summed across currencies) and delegates "live
// right now" to admin_live_committees() and auth dead ends to
// admin_auth_flow_failures(). If a number here disagrees with the 13:00 email,
// the page is wrong, not the email. The stated-intent mix goes one better than
// inheriting a definition: both this page and compose_daily_platform_report()
// read the single function platform_intent_mix(), so there is no second copy of
// the aggregate that could drift out of step with the first.
//
// COUNTRIES: the long country lists live in two pop-ups (PeopleByCountryDialog,
// ConferencesByCountryDialog); this page shows only the top five of each.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw, AlertTriangle, CircleCheck, ChevronDown, ChevronUp, Globe2,
} from 'lucide-react';
import Loader from '@/components/Loader';
import Avatar from '@/components/Avatar';
import { CircleFlag } from '@/components/CircleFlag';
import { InfoHint } from '@/components/HoverHint';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { getCountryByName, countryToContinent, type Continent } from '@/lib/countries';
import CancellationsCard from './CancellationsCard';
import ConferencePicksCard from './ConferencePicksCard';
import EmailCampaignsCard from './EmailCampaignsCard';
import PaidAnnouncementsCard from './PaidAnnouncementsCard';
import PeopleByCountryDialog from './PeopleByCountryDialog';
import ConferencesByCountryDialog from './ConferencesByCountryDialog';
import { INTENT_OPTIONS } from '@/lib/conferenceIntent';
import {
  NEU, NEU_GRADIENTS, OUTFIT, EASE, NeuCard, NeuRing, smoothPath,
} from '@/components/neu';
import GrowthChart, { type GrowthPoint } from './GrowthChart';
import { UserDrawer } from './UsersTab';

const MONO = 'ui-monospace, monospace';
const RED = '#8B2020';

// Same validated ramp the participants funnel uses: one hue light→dark, so the
// nesting is visible and the order survives every kind of colour blindness.
const FUNNEL_RAMP = ['#5E9B78', '#3D7A52', '#275C3D', '#123324'] as const;

// ── Shapes, mirroring the two RPCs exactly ─────────────────────────────────

interface CurrencyRow { currency: string; invoices?: number; payments?: number; cents: number }
interface NamedCount { name: string; n: number }

interface Metrics {
  generated_at: string;
  window_days: number;
  window_from: string;
  today: {
    signups: number; applications: number; conferences_created: number;
    sessions_started: number; sessions_started_raw: number; live_now: number;
    emails_sent: number; emails_failed: number; cv_entries: number;
  };
  series: GrowthPoint[];
  users: { total: number; d1: number; d7: number; d30: number; education: { level: string; n: number }[] };
  geography: { known: number; total: number; countries: NamedCount[] };
  conferences: {
    total: number; active: number; public: number; private: number; verified: number;
    created_24h: number; setup_complete: number; setup_stalled: number;
    countries: NamedCount[];
    cities: { city: string; country: string | null; n: number }[];
    funnel: { submitted: number; accepted: number; assigned: number; checked_in: number; rejected: number; withdrawn: number };
    awaiting: number; awaiting_30d: number;
    /** What organisers said they came here to do, from platform_intent_mix().
     *  `intents` is one row per option key that at least one conference chose,
     *  already sorted by count. The four denominators beside it are not
     *  decoration: intent_unasked is every conference created before the
     *  question existed, and without it the bars would imply a sample the
     *  platform does not have. */
    intents: NamedCount[];
    intent_total: number; intent_answered: number;
    intent_skipped: number; intent_unasked: number; intent_other: number;
  };
  money: {
    open: CurrencyRow[]; settled_24h: CurrencyRow[]; offline_24h?: CurrencyRow[];
    proofs: { pending: number; over_7d: number; oldest_days: number };
    credits_purchased: { lots: number; credits: number; lots_24h: number };
    credits_granted: number;
    credits_consumed: { total: number; refunded: number; d24: number };
    subscriptions_active: number;
  };
  health: {
    crashes_24h: number; crashes_7d: number; crashes_noise_24h: number;
    by_severity_24h: { severity: string; alerts: number; occurrences: number }[];
    by_severity_7d: { severity: string; alerts: number; occurrences: number }[];
    auth: { total_24h: number; dead_ends_24h: number; had_session_24h: number };
    email: {
      outbox_pending: number; sent_24h: number; failed_24h: number; failed_total: number;
      failures: { reason: string; n: number }[];
    };
    unconfirmed: { raw: number; signed_up_again: number; stuck: number; new_24h: number; oldest_days: number };
    inbound: {
      contact: number; contact_7d: number; ambassador: number; ambassador_7d: number;
      requests_open: number; requests_unseen: number;
    };
  };
}

interface Lists {
  recent_signups: {
    id: string; name: string | null; email: string | null; nationality: string | null;
    education_level: string | null; avatar_url: string | null; created_at: string; confirmed: boolean;
  }[];
  recent_errors: { id: string; recipient: string | null; subject: string | null; error: string | null; at: string }[];
  recent_enquiries: { kind: string; name: string | null; email: string | null; subject: string | null; at: string }[];
  top_crashes: {
    fingerprint: string; message: string | null; url: string | null; severity: string | null;
    reason: string | null; occurrences: number; first_seen: string; last_seen: string;
  }[];
}

// ── Formatting ─────────────────────────────────────────────────────────────

const NUM: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

const int = (n: number | null | undefined) => (n ?? 0).toLocaleString('en-GB');

/** The currency code and two decimals, the same shape the money documents use. */
function money(cents: number, currency: string): string {
  return `${currency} ${(cents / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ago(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

const within24h = (iso: string) => Date.now() - Date.parse(iso) < 24 * 3600 * 1000;

const EDUCATION_LABELS: Record<string, string> = {
  high_school: 'High school',
  university: 'University',
  both: 'Both',
  unknown: 'Not stated',
};

const SEVERITY_TONE: Record<string, { fg: string; label: string }> = {
  blocked: { fg: RED, label: 'Blocked' },
  degraded: { fg: '#8A5A2E', label: 'Degraded' },
  noise: { fg: NEU.inkSoft, label: 'Noise' },
  unknown: { fg: NEU.inkSoft, label: 'Unclassified' },
};

// ── Small shared pieces ────────────────────────────────────────────────────

/** A plain small heading above a block. Sentence case, no tracking. */
function Label({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft, marginBottom: 7, ...style }}>
      {children}
    </p>
  );
}

/** A card with a plain title and room for a hint and a right-hand control. */
function Section({
  id, title, kicker, hint, hintLabel, right, children,
}: {
  id?: string;
  title: string;
  kicker?: string;
  hint?: string;
  hintLabel?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} style={{ scrollMarginTop: 80 }}>
      <NeuCard style={{ padding: '20px 22px 22px' }}>
        <div className="flex items-start gap-2 mb-4 flex-wrap">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.01em' }}>
              {title}
              {hint && <InfoHint text={hint} label={hintLabel ?? `About ${title}`} side="bottom" />}
            </h2>
            {kicker && (
              <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, marginTop: 2 }}>{kicker}</p>
            )}
          </div>
          {right}
        </div>
        {children}
      </NeuCard>
    </section>
  );
}

/** One calm line: a section with nothing happening never takes a full block. */
function QuietLine({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-center gap-2.5"
      style={{ padding: '11px 18px', borderRadius: 16, backgroundColor: NEU.surface, boxShadow: NEU.outSm, fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}
    >
      <CircleCheck size={16} strokeWidth={1.5} style={{ color: NEU.ink, flexShrink: 0 }} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

/** A row of figures: a big number with its word beside it. */
function Facts({ items }: { items: { label: string; value: string; tone?: string }[] }) {
  return (
    <div className="flex flex-wrap items-baseline" style={{ columnGap: 28, rowGap: 8 }}>
      {items.map(it => (
        <p key={it.label} className="flex items-baseline gap-1.5" style={NUM}>
          <span style={{ fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, color: it.tone ?? NEU.ink, lineHeight: 1.1 }}>{it.value}</span>
          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>{it.label}</span>
        </p>
      ))}
    </div>
  );
}

/** Ranked horizontal bars. The bar is a magnitude cue; the number beside it is
 *  the data, so nothing depends on judging bar length by eye. */
function RankedBars({
  rows, max, emptyLabel = 'Nothing yet.',
}: {
  rows: { key: string; label: string; n: number }[];
  max?: number;
  emptyLabel?: string;
}) {
  const top = max ?? Math.max(1, ...rows.map(r => r.n));
  if (rows.length === 0) {
    return <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, padding: '8px 2px' }}>{emptyLabel}</p>;
  }
  return (
    <div className="flex flex-col" style={{ gap: 7 }}>
      {rows.map(r => (
        <div key={r.key} className="flex items-center gap-2.5">
          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.ink, width: 150, flexShrink: 0, overflowWrap: 'anywhere' }}>
            {r.label}
          </span>
          <span className="flex-1" style={{ minWidth: 40, height: 8, borderRadius: 999, backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
            <span
              style={{
                display: 'block', height: '100%', borderRadius: 999,
                width: `max(${((r.n / top) * 100).toFixed(1)}%, 8px)`,
                background: `linear-gradient(90deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
                transition: `width 600ms ${EASE}`,
              }}
            />
          </span>
          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.ink, width: 44, textAlign: 'end', flexShrink: 0, ...NUM }}>
            {int(r.n)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline gap-3" style={{ padding: '5px 0', borderBottom: '1px solid rgba(27,56,40,0.07)' }}>
      <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{label}</span>
      <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: tone ?? NEU.ink, ...NUM }}>{value}</span>
    </div>
  );
}

/** A small raised control. Sentence case, forest text. */
function SoftButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2"
      style={{
        border: 'none', cursor: disabled ? 'default' : 'pointer', borderRadius: 12,
        padding: '8px 14px', backgroundColor: NEU.surface, boxShadow: NEU.outSm,
        fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest,
        opacity: disabled ? 0.6 : 1, transition: `box-shadow 200ms ${EASE}`,
      }}
    >
      {children}
    </button>
  );
}

/** One of the eight headline numbers: the number, its word beside it, and the
 *  last 14 days as a line. No icon tile. */
function Tile({ value, label, spark, tone }: { value: string; label: string; spark?: number[]; tone?: string }) {
  const w = 64;
  const h = 26;
  let path = '';
  if (spark && spark.length > 1) {
    const max = Math.max(...spark);
    const min = Math.min(...spark);
    const range = max - min || 1;
    path = smoothPath(spark.map((v, i) => ({
      x: 3 + (i * (w - 6)) / (spark.length - 1),
      y: h - 3 - ((v - min) / range) * (h - 6),
    })));
  }
  return (
    <NeuCard style={{ padding: '14px 16px', minWidth: 0 }}>
      <div className="flex items-end justify-between gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2 min-w-0" style={NUM}>
          <span style={{ fontFamily: OUTFIT, fontSize: 30, fontWeight: 900, color: tone ?? NEU.ink, lineHeight: 1 }}>{value}</span>
          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.inkSoft }}>{label}</span>
        </p>
        {path && (
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ flexShrink: 0 }} aria-hidden>
            <path d={path} fill="none" stroke={NEU.forest} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
          </svg>
        )}
      </div>
    </NeuCard>
  );
}

/** The five biggest countries as round flags with counts, and a button that
 *  opens the full list in a pop-up. Clicking a flag opens it on that country. */
function CountrySummary({
  rows, allLabel, onOpen,
}: {
  rows: NamedCount[];
  allLabel: string;
  onOpen: (country: string | null) => void;
}) {
  if (rows.length === 0) {
    return <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>No countries yet.</p>;
  }
  return (
    <div>
      <div className="grid grid-cols-5 gap-2">
        {rows.slice(0, 5).map(c => (
          <button
            key={c.name}
            type="button"
            onClick={() => onOpen(c.name)}
            className="flex flex-col items-center gap-1 focus:outline-none focus-visible:ring-2"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '4px 2px', borderRadius: 12 }}
          >
            <CircleFlag country={c.name} size={36} decorative />
            <span style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, lineHeight: 1.1, ...NUM }}>{int(c.n)}</span>
            <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, textAlign: 'center', overflowWrap: 'anywhere', lineHeight: 1.25 }}>{c.name}</span>
          </button>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <SoftButton onClick={() => onOpen(null)}>
          <Globe2 size={15} strokeWidth={1.5} aria-hidden />
          {allLabel}
        </SoftButton>
      </div>
    </div>
  );
}

// ── The exception panel ────────────────────────────────────────────────────

interface Exception {
  key: string;
  level: 'act' | 'watch';
  value: string;
  line: string;
  sub?: string[];
  actionLabel: string;
  run: () => void;
}

function ExceptionRow({ x }: { x: Exception }) {
  const tone = x.level === 'act' ? RED : NEU.deepGold;
  return (
    <div
      className="flex items-start gap-4 flex-wrap"
      style={{ padding: '12px 4px 12px 14px', borderInlineStart: `3px solid ${tone}`, borderBottom: '1px solid rgba(27,56,40,0.07)' }}
    >
      <div className="flex items-baseline gap-2" style={{ minWidth: 110 }}>
        <AlertTriangle size={16} strokeWidth={1.5} aria-hidden style={{ color: tone, alignSelf: 'center', flexShrink: 0 }} />
        <span style={{ fontFamily: OUTFIT, fontSize: 26, fontWeight: 900, color: tone, lineHeight: 1, ...NUM }}>{x.value}</span>
        <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, color: tone }}>{x.level === 'act' ? 'Act' : 'Watch'}</span>
      </div>
      <div className="flex-1 min-w-0" style={{ minWidth: 220 }}>
        <p style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 800, color: NEU.ink }}>{x.line}</p>
        {x.sub && x.sub.map((s, i) => (
          <p key={i} style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, marginTop: 2, overflowWrap: 'anywhere' }}>{s}</p>
        ))}
      </div>
      <button
        type="button"
        onClick={x.run}
        className="focus:outline-none focus-visible:ring-2 flex-shrink-0"
        style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest, textDecoration: 'underline', padding: '4px 2px' }}
      >
        {x.actionLabel}
      </button>
    </div>
  );
}

// ── The tab ────────────────────────────────────────────────────────────────

export default function DataTab() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [m, setM] = useState<Metrics | null>(null);
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  /** A person opened from the newest-accounts list (the shared account pop-up). */
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  /** The two country pop-ups; the value is the country to open on (null = all). */
  const [peopleDialog, setPeopleDialog] = useState<{ country: string | null } | null>(null);
  const [confDialog, setConfDialog] = useState<{ country: string | null } | null>(null);
  const [healthOpen, setHealthOpen] = useState(false);

  /** Refresh button only. Re-reads the aggregate, never the people. */
  const refresh = useCallback(async () => {
    if (!userId) { setError('Not signed in.'); return; }
    setRefreshing(true);
    const supabase = await getFreshAuthedClient();
    if (!supabase) { setRefreshing(false); setError('Not signed in.'); return; }
    const { data, error: e } = await supabase.rpc('admin_platform_metrics', { p_days: 30 });
    setRefreshing(false);
    if (e) { setError(e.message); return; }
    setError(null);
    setM(data as Metrics);
  }, [userId]);

  // First load fetches both halves together. The PII-bearing half is fetched
  // exactly once; Refresh re-polls only the aggregate, which is the half that
  // actually moves during a morning read. Both calls live inside the async
  // closure so no state is set synchronously from the effect body, and `alive`
  // stops a slow response landing on an unmounted tab (only the selected tab
  // mounts, so switching away mid-fetch is the normal case, not an edge one).
  useEffect(() => {
    if (authLoading || !userId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const [agg, lst] = await Promise.all([
        supabase.rpc('admin_platform_metrics', { p_days: 30 }),
        supabase.rpc('admin_data_lists', { p_limit: 20 }),
      ]);
      if (!alive) return;
      if (agg.error) {
        setError(agg.error.message);
      } else {
        setError(null);
        setM(agg.data as Metrics);
      }
      if (lst.data) setLists(lst.data as Lists);
    })();
    return () => { alive = false; };
  }, [authLoading, userId]);

  // Sparklines for the headline tiles: the last 14 days of the same series the
  // chart draws, so a tile and the chart can never tell different stories.
  const spark = useCallback((pick: (p: GrowthPoint) => number): number[] | undefined => {
    if (!m || m.series.length < 3) return undefined;
    return m.series.slice(-14).map(pick);
  }, [m]);

  const continents = useMemo(() => {
    if (!m) return { rows: [] as { key: string; label: string; n: number }[], unmapped: 0 };
    const by = new Map<Continent, number>();
    let unmapped = 0;
    for (const c of m.geography.countries) {
      const cont = countryToContinent(c.name);
      if (cont) by.set(cont, (by.get(cont) ?? 0) + c.n);
      else unmapped += c.n;
    }
    return {
      rows: [...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, label: k, n })),
      unmapped,
    };
  }, [m]);

  if (authLoading || (!m && !error)) {
    return <div className="flex items-center justify-center py-20"><Loader /></div>;
  }

  if (error || !m) {
    return (
      <div className="rounded-2xl px-4 py-6 text-center" style={{ backgroundColor: NEU.surface, boxShadow: NEU.outSm }}>
        <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: RED }}>Could not load the numbers.</p>
        <p className="mt-1" style={{ fontFamily: MONO, fontSize: 11, color: NEU.inkSoft }}>{error}</p>
      </div>
    );
  }

  const t = m.today;
  const f = m.conferences.funnel;
  const natPct = m.geography.total > 0 ? Math.round((m.geography.known / m.geography.total) * 100) : 0;

  // Stated intent. Rows are built from INTENT_OPTIONS so an option nobody has
  // picked still shows as a zero: the reader needs to see the whole menu they
  // were offered, otherwise "nobody wants emails" and "emails was never an
  // option" look identical. A key the aggregate returns that is no longer in
  // INTENT_OPTIONS is a retired option and gets counted out loud rather than
  // silently dropped.
  const intentAnsweredN = m.conferences.intent_answered;
  const intentByKey = new Map(m.conferences.intents.map(i => [i.name, i.n]));
  const intentRows = INTENT_OPTIONS
    .map(o => ({ key: o.key, label: o.short.charAt(0) + o.short.slice(1).toLowerCase(), n: intentByKey.get(o.key) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  const intentRetired = m.conferences.intents.filter(i => !INTENT_OPTIONS.some(o => o.key === i.name));
  const eduTotal = m.users.education.reduce((a, e) => a + e.n, 0) || 1;
  const inboundTotal = m.health.inbound.contact_7d + m.health.inbound.ambassador_7d + m.health.inbound.requests_open;

  // ── Exceptions: ONLY what needs a person. Act first, then Watch. ──────────
  const goTo = (id: string, openHealth = false) => {
    if (openHealth) setHealthOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  };

  const recentCrashes = (lists?.top_crashes ?? []).filter(c => c.severity !== 'noise' && within24h(c.last_seen));
  const recentMailErrors = (lists?.recent_errors ?? []).filter(e => within24h(e.at));

  const exceptions: Exception[] = [];

  if (m.money.proofs.pending > 0) {
    exceptions.push({
      key: 'proofs',
      level: m.money.proofs.over_7d > 0 ? 'act' : 'watch',
      value: int(m.money.proofs.pending),
      line: 'Payment proofs waiting on an organiser',
      sub: [`${int(m.money.proofs.over_7d)} over 7 days, oldest ${int(m.money.proofs.oldest_days)} days`],
      actionLabel: 'See money',
      run: () => goTo('data-money'),
    });
  }
  if (m.conferences.awaiting > 0) {
    exceptions.push({
      key: 'apps',
      level: m.conferences.awaiting_30d > 0 ? 'act' : 'watch',
      value: int(m.conferences.awaiting),
      line: 'Applications awaiting a decision',
      sub: [`${int(m.conferences.awaiting_30d)} have waited over 30 days`],
      actionLabel: 'See conferences',
      run: () => goTo('data-conferences'),
    });
  }
  if (inboundTotal > 0) {
    exceptions.push({
      key: 'inbound',
      level: 'watch',
      value: int(inboundTotal),
      line: 'Messages waiting for a person',
      sub: [`${int(m.health.inbound.contact_7d)} enquiries and ${int(m.health.inbound.ambassador_7d)} ambassador in 7 days, ${int(m.health.inbound.requests_open)} open requests`],
      actionLabel: 'See messages',
      run: () => goTo('data-health', true),
    });
  }
  if (m.health.crashes_24h > 0 || recentCrashes.length > 0) {
    exceptions.push({
      key: 'crash',
      level: 'act',
      value: int(m.health.crashes_24h > 0 ? m.health.crashes_24h : recentCrashes.length),
      line: 'Real crashes in the last 24 hours',
      sub: recentCrashes.slice(0, 3).map(c => `${c.message || c.fingerprint}${c.url ? ` on ${c.url}` : ''}, last ${ago(c.last_seen)}`),
      actionLabel: 'See crashes',
      run: () => goTo('data-health', true),
    });
  }
  if (t.emails_failed > 0 || recentMailErrors.length > 0) {
    exceptions.push({
      key: 'mail',
      level: 'act',
      value: int(Math.max(t.emails_failed, recentMailErrors.length)),
      line: 'Mail that did not arrive in the last 24 hours',
      sub: recentMailErrors.slice(0, 3).map(e => `${e.recipient || 'No recipient'}: ${e.error || e.subject || 'no reason given'}, ${ago(e.at)}`),
      actionLabel: 'See mail',
      run: () => goTo('data-health', true),
    });
  }
  if (m.health.email.outbox_pending >= 100) {
    exceptions.push({
      key: 'outbox',
      level: 'watch',
      value: int(m.health.email.outbox_pending),
      line: 'Emails waiting in the queue',
      actionLabel: 'See mail',
      run: () => goTo('data-health', true),
    });
  }
  if (m.health.auth.dead_ends_24h > 0) {
    exceptions.push({
      key: 'auth',
      level: 'act',
      value: int(m.health.auth.dead_ends_24h),
      line: 'Sign-in dead ends in the last 24 hours',
      sub: [`${int(m.health.auth.had_session_24h)} had a session anyway, ${int(m.health.auth.total_24h)} logged in total`],
      actionLabel: 'See sign-ins',
      run: () => goTo('data-health', true),
    });
  }
  if (m.health.unconfirmed.new_24h > 0 || m.health.unconfirmed.stuck > 0) {
    exceptions.push({
      key: 'unconf',
      level: m.health.unconfirmed.new_24h > 0 ? 'act' : 'watch',
      value: int(m.health.unconfirmed.stuck),
      line: 'Accounts genuinely locked out',
      sub: [`${int(m.health.unconfirmed.new_24h)} new today, oldest ${int(m.health.unconfirmed.oldest_days)} days, ${int(m.health.unconfirmed.signed_up_again)} of ${int(m.health.unconfirmed.raw)} just signed up again`],
      actionLabel: 'See accounts',
      run: () => goTo('data-health', true),
    });
  }
  exceptions.sort((a, b) => (a.level === b.level ? 0 : a.level === 'act' ? -1 : 1));

  const settled = m.money.settled_24h;
  const offline = m.money.offline_24h ?? [];
  const proofsLate = m.money.proofs.over_7d > 0 || m.money.proofs.oldest_days > 7;

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>

      {/* ── Today at a glance ───────────────────────────────────────────── */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h2 className="flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 21, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.02em' }}>
            Today at a Glance
            <InfoHint
              label="What these eight count"
              side="bottom"
              text={`All eight are a rolling 24 hours, the same window and filters as the 13:00 email. Sign-ups exclude demo profiles, so they can sit one below the email. Applications count active conferences only. Sessions started ignore rooms that lived under 30 minutes: ${int(t.sessions_started_raw)} committees were created, ${int(t.sessions_started)} lived long enough. Live right now means not suspended and active in the last 15 minutes. The lines are the last 14 days of the series in the chart below.`}
            />
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <span style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, ...NUM }}>Read {ago(m.generated_at)}</span>
          <SoftButton onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw size={14} strokeWidth={1.5} aria-hidden />
            {refreshing ? 'Refreshing' : 'Refresh'}
          </SoftButton>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Tile value={int(t.signups)} label="Sign-ups" spark={spark(p => p.signups)} />
        <Tile value={int(t.applications)} label="Applications" spark={spark(p => p.applications)} />
        <Tile value={int(t.conferences_created)} label="Conferences created" spark={spark(p => p.conferences_created)} />
        <Tile value={int(t.sessions_started)} label="Sessions started" spark={spark(p => p.sessions_conference + p.sessions_standalone)} />
        <Tile value={int(t.live_now)} label="Live right now" />
        <Tile value={int(t.emails_sent)} label="Emails sent" />
        <Tile value={int(t.emails_failed)} label="Emails failed" tone={t.emails_failed > 0 ? RED : undefined} />
        <Tile value={int(t.cv_entries)} label="CV entries" spark={spark(p => p.cv_entries)} />
      </div>

      {/* ── Needs you today: only the exceptions, or one calm line ──────── */}
      {exceptions.length === 0 ? (
        <QuietLine>Nothing needs you today</QuietLine>
      ) : (
        <Section
          title="Needs You Today"
          hint="Only the queues where someone outside is waiting, and anything that broke in the last 24 hours. Act means a person is blocked or the wait is long. Watch means a queue exists but is young. Crash counts leave out noise alerts, which are browser extension errors no user saw."
          hintLabel="Why these rows"
          right={
            <p className="flex items-baseline gap-1.5" style={NUM}>
              <span style={{ fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, color: NEU.ink, lineHeight: 1 }}>{exceptions.length}</span>
              <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>{exceptions.length === 1 ? 'thing to look at' : 'things to look at'}</span>
            </p>
          }
        >
          <div className="flex flex-col">
            {exceptions.map(x => <ExceptionRow key={x.key} x={x} />)}
          </div>
        </Section>
      )}

      {/* ── Growth ──────────────────────────────────────────────────────── */}
      <Section
        title="Growth"
        kicker={`Per day since ${new Date(`${m.window_from}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}, ${m.window_days} days.`}
        hint="One metric at a time, on its own axis, because sign-ups run tens per day and sessions a handful. The dashed gold curve is a trailing 7-day mean, never a daily count. Standalone sessions only appear from 4 September, when the standalone flow began recording where a session came from; earlier days are zero, not missing. Show table gives the same numbers as text."
        hintLabel="Reading this chart"
      >
        <GrowthChart points={m.series} />
      </Section>

      {/* ── Users · Conferences. Side by side from 1280 up, stacked below. ─ */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        <Section id="data-users" title="Users" kicker="Demo accounts excluded from every number here.">
          <Facts items={[
            { label: 'profiles', value: int(m.users.total) },
            { label: 'in 24 hours', value: `+${int(m.users.d1)}` },
            { label: 'in 7 days', value: `+${int(m.users.d7)}` },
            { label: 'in 30 days', value: `+${int(m.users.d30)}` },
          ]} />

          {/* Education mix: one bar, labelled in place. */}
          <Label style={{ margin: '20px 0 7px' }}>Education level</Label>
          <div className="flex" style={{ height: 12, borderRadius: 999, overflow: 'hidden', boxShadow: NEU.inSm, backgroundColor: NEU.base }}>
            {m.users.education.map((e, i) => (
              <span
                key={e.level}
                style={{
                  width: `${(e.n / eduTotal) * 100}%`,
                  background: e.level === 'unknown' ? 'rgba(27,56,40,0.13)' : FUNNEL_RAMP[Math.min(i, 3)],
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1" style={{ marginTop: 7 }}>
            {m.users.education.map((e, i) => (
              <span key={e.level} className="inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: e.level === 'unknown' ? 'rgba(27,56,40,0.22)' : FUNNEL_RAMP[Math.min(i, 3)] }} />
                {EDUCATION_LABELS[e.level] ?? e.level}{' '}
                <strong style={{ color: NEU.ink, ...NUM }}>{int(e.n)}</strong>
                <span style={NUM}>({Math.round((e.n / eduTotal) * 100)}%)</span>
              </span>
            ))}
          </div>

          {/* Where they are from: the top five, the rest in a pop-up. */}
          <div className="flex items-center gap-1" style={{ margin: '22px 0 8px' }}>
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft }}>
              Where accounts are from, {natPct}% have a country
            </p>
            <InfoHint
              label="About the country ranking"
              side="bottom"
              text={`This ranks the ${int(m.geography.known)} of ${int(m.geography.total)} accounts that set a nationality, so it is not safe to project onto everyone: the field is more likely filled in by people who finished a full profile. The pop-up also estimates a country for people who never set one, from the conferences they applied to. Conference geography comes from the conference itself and is always filled in.`}
            />
          </div>
          <CountrySummary
            rows={m.geography.countries}
            allLabel={`See all ${int(m.geography.countries.length)} countries`}
            onOpen={country => setPeopleDialog({ country })}
          />

          <Label style={{ margin: '20px 0 7px' }}>By continent</Label>
          <RankedBars rows={continents.rows} />
          {continents.unmapped > 0 && (
            <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, marginTop: 7 }}>
              {int(continents.unmapped)} could not be mapped to a continent (free-text or misspelled entries).
            </p>
          )}

          {/* Recent signups */}
          <Label style={{ margin: '20px 0 6px' }}>Newest accounts</Label>
          {!lists ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Loading</p>
          ) : (
            <div className="flex flex-col" style={{ gap: 2 }}>
              {lists.recent_signups.slice(0, 8).map(s => {
                const known = s.nationality && getCountryByName(s.nationality) ? s.nationality : null;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setOpenPerson(s.id)}
                    aria-label={`Open the account of ${s.name || s.email || 'this person'}`}
                    className="flex items-start gap-2.5 w-full text-left focus:outline-none focus-visible:ring-2"
                    style={{ padding: '6px 2px', border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: 8 }}
                  >
                    <span className="flex-shrink-0"><Avatar url={s.avatar_url} name={s.name ?? '?'} size={24} rounded /></span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.ink, overflowWrap: 'anywhere' }}>{s.name || 'No name yet'}</span>
                        {known && <CircleFlag country={known} size={14} decorative />}
                        {!s.confirmed && <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: RED }}>Unconfirmed</span>}
                      </span>
                      <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{s.email}</span>
                    </span>
                    <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, flexShrink: 0, ...NUM }}>{ago(s.created_at)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Section>

        <Section
          id="data-conferences"
          title="Conferences"
          kicker={`${int(m.conferences.active)} of ${int(m.conferences.total)} are active. Everything below the counts is active only.`}
        >
          <Facts items={[
            { label: 'total', value: int(m.conferences.total) },
            { label: 'active', value: int(m.conferences.active) },
            { label: 'public', value: int(m.conferences.public) },
            { label: 'private', value: int(m.conferences.private) },
            { label: 'verified', value: int(m.conferences.verified) },
          ]} />

          {/* Set-up complete vs stalled */}
          <div className="flex items-center gap-4" style={{ marginTop: 18 }}>
            <NeuRing
              value={m.conferences.setup_complete}
              max={Math.max(1, m.conferences.setup_complete + m.conferences.setup_stalled)}
              size={64} strokeWidth={7} gradient={NEU_GRADIENTS.gold}
            >
              <span style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, ...NUM }}>
                {m.conferences.setup_complete}
              </span>
            </NeuRing>
            <div className="min-w-0 flex items-center gap-1 flex-wrap">
              <p style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 800, color: NEU.ink }}>
                {int(m.conferences.setup_complete)} finished set-up, {int(m.conferences.setup_stalled)} stalled
              </p>
              <InfoHint
                label="About set-up"
                side="bottom"
                text="Read from conference_setup_status(), the same steps the organiser dashboard shows. Finished means every step, publishing included. This is the biggest activation gap on the platform."
              />
            </div>
          </div>

          {/* Application funnel: nested, so ordered light to dark, never stacked. */}
          <div className="flex items-center gap-1" style={{ margin: '22px 0 8px' }}>
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft }}>Application funnel</p>
            <InfoHint
              label="About the funnel"
              side="bottom"
              text={`Nested stages: each is a subset of the one above and the percentages are of everything submitted. ${int(f.rejected)} rejected and ${int(f.withdrawn)} withdrawn sit inside Submitted and reach no further. ${int(m.conferences.awaiting)} are still awaiting a decision.`}
            />
          </div>
          <div className="flex flex-col" style={{ gap: 6 }}>
            {([
              ['Submitted', f.submitted, FUNNEL_RAMP[0]],
              ['Accepted', f.accepted, FUNNEL_RAMP[1]],
              ['Allocated', f.assigned, FUNNEL_RAMP[2]],
              ['Checked in', f.checked_in, FUNNEL_RAMP[3]],
            ] as [string, number, string][]).map(([label, n, color], i) => (
              <div key={label} className="flex items-center gap-2.5">
                <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.ink, width: 86, flexShrink: 0 }}>{label}</span>
                <span className="flex-1" style={{ minWidth: 40, height: 14, borderRadius: 6, backgroundColor: NEU.base, boxShadow: NEU.inSm, position: 'relative' }}>
                  <span style={{
                    display: 'block', height: '100%', borderRadius: 6,
                    width: `max(${f.submitted ? (n / f.submitted) * 100 : 0}%, 6px)`,
                    background: color, transition: `width 600ms ${EASE}`,
                  }} />
                </span>
                <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: NEU.ink, width: 46, textAlign: 'end', flexShrink: 0, ...NUM }}>{int(n)}</span>
                <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, width: 40, textAlign: 'end', flexShrink: 0, ...NUM }}>
                  {i === 0 ? '' : `${f.submitted ? Math.round((n / f.submitted) * 100) : 0}%`}
                </span>
              </div>
            ))}
          </div>

          {/* Where conferences are: the top five, the rest in a pop-up. */}
          <Label style={{ margin: '22px 0 8px' }}>Where conferences are</Label>
          <CountrySummary
            rows={m.conferences.countries}
            allLabel={`See all ${int(m.conferences.countries.length)} countries`}
            onOpen={country => setConfDialog({ country })}
          />

          {/* What organisers say they want. The denominator is the headline,
              because for a long time almost every conference predated the question. */}
          <div className="flex items-center gap-1" style={{ margin: '22px 0 6px' }}>
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft }}>
              What organisers say they want, {int(intentAnsweredN)} of {int(m.conferences.intent_total)} answered
            </p>
            <InfoHint
              label="About this question"
              side="bottom"
              text={`The question is asked once, at the end of the creation wizard, so every conference created before it shipped was never asked: ${int(m.conferences.intent_unasked)} are in that state and ${int(m.conferences.intent_skipped)} were asked and skipped. Neither counts below. Organisers can pick more than one, so the bars do not add up to the answered count; each bar is that option as a share of the ${int(intentAnsweredN)} who answered. Same aggregate function as the 13:00 email, platform_intent_mix().`}
            />
          </div>
          {intentAnsweredN === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>
              Nobody has answered yet. There is nothing to rank until conferences come through the new wizard.
            </p>
          ) : (
            <RankedBars rows={intentRows} max={Math.max(1, intentAnsweredN)} />
          )}
          {m.conferences.intent_other > 0 && (
            <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, marginTop: 8 }}>
              {int(m.conferences.intent_other)} wrote their own answer in as well. Free text is on the conference row in the Conferences tab.
            </p>
          )}
          {intentRetired.length > 0 && (
            <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, marginTop: 8 }}>
              {int(intentRetired.reduce((a, i) => a + i.n, 0))} answers name an option that is no longer offered
              ({intentRetired.map(i => i.name).join(', ')}), so they are in the total but have no bar.
            </p>
          )}
        </Section>
      </div>

      {/* ── Money ───────────────────────────────────────────────────────── */}
      <Section
        id="data-money"
        title="Money"
        kicker="Active conferences only. Never added across currencies."
        hint="There is no exchange rate stored anywhere, so currencies are listed side by side and never added; the 13:00 email does the same. Received through Gavelling counts succeeded Stripe payments only. Recorded offline is an organiser marking an invoice paid or approving a proof, and is listed apart, never added to the card figure. Outstanding is what is still owed on open and part-paid invoices of accepted participants. Credits bought counts purchases only; the free credit given at sign-up is not a business event."
        hintLabel="Why there is no total"
      >
        {/* The focal figure: what came in over the last 24 hours, card and offline apart. */}
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-2" style={{ paddingBottom: 18, borderBottom: '1px solid rgba(27,56,40,0.09)' }}>
          {([
            ['Received through Gavelling in the last 24 hours', settled, 'Nothing received by card'],
            ['Recorded offline in the last 24 hours', offline, 'Nothing recorded offline'],
          ] as [string, CurrencyRow[], string][]).map(([label, rows, empty]) => (
            <div key={label}>
              <Label>{label}</Label>
              {rows.length === 0 ? (
                <p style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 700, color: NEU.inkSoft }}>{empty}</p>
              ) : rows.map(r => (
                <p key={r.currency} className="flex items-baseline gap-2 flex-wrap" style={NUM}>
                  <span style={{ fontFamily: OUTFIT, fontSize: 28, fontWeight: 900, color: NEU.ink, lineHeight: 1.2 }}>{money(r.cents, r.currency)}</span>
                  <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>{int(r.payments ?? 0)} payment{(r.payments ?? 0) === 1 ? '' : 's'}</span>
                </p>
              ))}
            </div>
          ))}
        </div>

        <div className="grid gap-x-10 gap-y-6 md:grid-cols-3" style={{ paddingTop: 18 }}>
          <div>
            <Label>Outstanding on open invoices</Label>
            {m.money.open.length === 0 ? (
              <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>Nothing open</p>
            ) : m.money.open.map(r => (
              <div key={r.currency} style={{ marginBottom: 6 }}>
                <p style={{ fontFamily: OUTFIT, fontSize: 18, fontWeight: 900, color: NEU.ink, ...NUM }}>{money(r.cents, r.currency)}</p>
                <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, ...NUM }}>{int(r.invoices ?? 0)} invoice{(r.invoices ?? 0) === 1 ? '' : 's'}</p>
              </div>
            ))}
          </div>

          <div>
            <Label>Proofs waiting</Label>
            {m.money.proofs.pending === 0 ? (
              <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>None waiting</p>
            ) : (
              <>
                <p className="flex items-baseline gap-1.5" style={NUM}>
                  <span style={{ fontFamily: OUTFIT, fontSize: 28, fontWeight: 900, color: proofsLate ? RED : NEU.ink, lineHeight: 1.1 }}>{int(m.money.proofs.pending)}</span>
                  <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>waiting on an organiser</span>
                </p>
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: proofsLate ? 800 : 500, color: proofsLate ? RED : NEU.inkSoft, marginTop: 3, ...NUM }}>
                  Oldest {int(m.money.proofs.oldest_days)} days{m.money.proofs.over_7d > 0 ? `, ${int(m.money.proofs.over_7d)} over 7 days` : ''}
                </p>
              </>
            )}
          </div>

          <div>
            <Label>Credits and subscriptions</Label>
            <Row label="Credits bought" value={`${int(m.money.credits_purchased.credits)} in ${int(m.money.credits_purchased.lots)} purchase${m.money.credits_purchased.lots === 1 ? '' : 's'}`} />
            <Row label="Credits given free" value={int(m.money.credits_granted)} />
            <Row label="Credits used, 24 hours" value={int(m.money.credits_consumed.d24)} />
            <Row label="Credits used, all time" value={int(m.money.credits_consumed.total)} />
            <Row label="Active subscriptions" value={int(m.money.subscriptions_active)} />
          </div>
        </div>
      </Section>

      {/* ── Conference picks from the sign-up pop-up (19 Dec 2026) ───────── */}
      <ConferencePicksCard />

      {/* ── Unlimited cancellations: one line when nothing happened ─────── */}
      <CancellationsCard />

      {/* ── Email campaigns: clicks and conversions ─────────────────────── */}
      <EmailCampaignsCard />

      {/* ── Paid announcements: the review queue ────────────────────────── */}
      <PaidAnnouncementsCard />

      {/* ── Health: compact, details on request ─────────────────────────── */}
      <section id="data-health" style={{ scrollMarginTop: 80 }}>
        <NeuCard style={{ padding: '16px 22px 18px' }}>
          <div className="flex items-center gap-x-6 gap-y-2 flex-wrap">
            <h2 className="flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.01em' }}>
              Health
              <InfoHint
                label="What counts as a crash"
                side="bottom"
                text="Severity noise is left out of the headline: most rows in the crash table are third-party DOM warnings and browser extension errors no user saw. They are still listed in the details, marked. Sign-in dead ends come from admin_auth_flow_failures(24) and leave out the recovered reason, which is a failure the user got past."
              />
            </h2>
            <Facts items={[
              { label: 'real crashes in 24 hours', value: int(m.health.crashes_24h), tone: m.health.crashes_24h > 0 ? RED : undefined },
              { label: 'emails failed', value: int(t.emails_failed), tone: t.emails_failed > 0 ? RED : undefined },
              { label: 'sign-in dead ends', value: int(m.health.auth.dead_ends_24h), tone: m.health.auth.dead_ends_24h > 0 ? RED : undefined },
            ]} />
            <button
              type="button"
              onClick={() => setHealthOpen(v => !v)}
              aria-expanded={healthOpen}
              className="inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2"
              style={{ marginInlineStart: 'auto', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest, textDecoration: 'underline' }}
            >
              {healthOpen ? 'Hide details' : 'Show details'}
              {healthOpen ? <ChevronUp size={14} strokeWidth={1.5} aria-hidden /> : <ChevronDown size={14} strokeWidth={1.5} aria-hidden />}
            </button>
          </div>

          {healthOpen && (
            <div className="grid gap-x-8 gap-y-6" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', marginTop: 18 }}>

              <div>
                <Label>Crashes by severity, 7 days</Label>
                {m.health.by_severity_7d.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Nothing in the last 7 days.</p>
                ) : m.health.by_severity_7d.map(s => {
                  const tone = SEVERITY_TONE[s.severity] ?? SEVERITY_TONE.unknown;
                  return (
                    <Row
                      key={s.severity}
                      label={`${tone.label}, ${int(s.occurrences)} occurrence${s.occurrences === 1 ? '' : 's'}`}
                      value={`${int(s.alerts)} issue${s.alerts === 1 ? '' : 's'}`}
                      tone={tone.fg}
                    />
                  );
                })}

                <Label style={{ margin: '16px 0 7px' }}>Top crashes, 7 days</Label>
                {!lists ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Loading</p>
                ) : lists.top_crashes.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Nothing in the last 7 days.</p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 6 }}>
                    {lists.top_crashes.slice(0, 6).map(c => {
                      const tone = SEVERITY_TONE[c.severity ?? 'unknown'] ?? SEVERITY_TONE.unknown;
                      return (
                        <div key={c.fingerprint} style={{ padding: '7px 11px', borderRadius: 12, backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
                          <div className="flex items-start gap-2">
                            <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: tone.fg, flexShrink: 0 }}>{tone.label}</span>
                            <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.ink, overflowWrap: 'anywhere' }}>
                              {c.message || c.fingerprint}
                            </span>
                            <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.ink, flexShrink: 0, ...NUM }}>{int(c.occurrences)}</span>
                          </div>
                          <p style={{ fontFamily: MONO, fontSize: 10.5, color: NEU.inkSoft, marginTop: 2, overflowWrap: 'anywhere' }}>
                            {c.url || 'no url'} · last {ago(c.last_seen)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <Label>Sign-in and email</Label>
                <Row label="Sign-in dead ends, 24 hours" value={int(m.health.auth.dead_ends_24h)} tone={m.health.auth.dead_ends_24h ? RED : undefined} />
                <Row label="Had a session anyway, 24 hours" value={int(m.health.auth.had_session_24h)} />
                <Row label="Accounts genuinely locked out" value={int(m.health.unconfirmed.stuck)} tone={m.health.unconfirmed.stuck ? NEU.deepGold : undefined} />
                <Row label="Signed up again and got in" value={`${int(m.health.unconfirmed.signed_up_again)} of ${int(m.health.unconfirmed.raw)}`} />
                <Row label="Queued to send" value={int(m.health.email.outbox_pending)} tone={m.health.email.outbox_pending ? NEU.deepGold : undefined} />
                <Row label="Sent and failed, 24 hours" value={`${int(m.health.email.sent_24h)} and ${int(m.health.email.failed_24h)}`} />

                <Label style={{ margin: '16px 0 7px' }}>Email failures, all time, by reason</Label>
                {m.health.email.failures.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>No failures on record.</p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 4 }}>
                    {m.health.email.failures.map(fr => (
                      <div key={fr.reason} className="flex items-baseline gap-2.5">
                        <span className="flex-1 min-w-0" style={{ fontFamily: MONO, fontSize: 11, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{fr.reason}</span>
                        <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.ink, ...NUM }}>{int(fr.n)}</span>
                      </div>
                    ))}
                    <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, marginTop: 2 }}>
                      Grouped on the first 60 characters of the provider error.
                    </p>
                  </div>
                )}
              </div>

              <div>
                <Label>Inbound needing a person</Label>
                <Row label="Contact enquiries, 7 days and all time" value={`${int(m.health.inbound.contact_7d)} and ${int(m.health.inbound.contact)}`} />
                <Row label="Ambassador applications, 7 days and all time" value={`${int(m.health.inbound.ambassador_7d)} and ${int(m.health.inbound.ambassador)}`} />
                <Row label="Open conference requests" value={int(m.health.inbound.requests_open)} />
                <Row label="Of those, unseen by the organiser" value={int(m.health.inbound.requests_unseen)} tone={m.health.inbound.requests_unseen ? NEU.deepGold : undefined} />

                <Label style={{ margin: '16px 0 7px' }}>Latest in</Label>
                {!lists ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Loading</p>
                ) : lists.recent_enquiries.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Nothing yet.</p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 6 }}>
                    {lists.recent_enquiries.slice(0, 6).map((e, i) => (
                      <div key={`${e.kind}-${e.at}-${i}`} className="flex items-baseline gap-2">
                        <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: NEU.deepGold, width: 70, flexShrink: 0 }}>
                          {e.kind === 'conference_request' ? 'Request' : e.kind.charAt(0).toUpperCase() + e.kind.slice(1)}
                        </span>
                        <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.ink, overflowWrap: 'anywhere' }}>
                          {e.subject || 'No subject'}
                          {e.name && <span style={{ fontWeight: 500, color: NEU.inkSoft }}> from {e.name}</span>}
                        </span>
                        <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, flexShrink: 0, ...NUM }}>{ago(e.at)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <Label style={{ margin: '16px 0 7px' }}>Mail that did not arrive</Label>
                {!lists ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Loading</p>
                ) : lists.recent_errors.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Nothing failed.</p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 6 }}>
                    {lists.recent_errors.slice(0, 5).map(er => (
                      <div key={er.id} className="flex items-baseline gap-2">
                        <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
                          <strong style={{ color: NEU.ink }}>{er.recipient || 'No recipient'}</strong>
                          {' '}{er.error || er.subject || 'no reason given'}
                        </span>
                        <span style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, flexShrink: 0, ...NUM }}>{ago(er.at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </NeuCard>
      </section>

      {openPerson && <UserDrawer userId={openPerson} onClose={() => setOpenPerson(null)} />}
      {peopleDialog && <PeopleByCountryDialog initialCountry={peopleDialog.country} onClose={() => setPeopleDialog(null)} />}
      {confDialog && <ConferencesByCountryDialog initialCountry={confDialog.country} onClose={() => setConfDialog(null)} />}
    </div>
  );
}
