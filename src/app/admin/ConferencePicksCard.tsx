'use client';

// Gavelling staff → Data → Conference Picks: which conferences new people pick
// in the sign-up pop-up (owner: Peter, 19 Dec 2026; admin_conference_picks,
// platform admins only). "Want to go" is the marketing list: those people get
// one email when the conference opens applications. Raw errors are fine here.

import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT, NeuCard } from '@/components/neu';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import { NotOnGavellingMark } from '@/components/conferences/NotOnGavellingMark';
import { conferenceImageSrc } from '@/lib/listingImage';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { pickPlace } from '@/lib/conferencePicks';
import { int, NUM } from './staffBits';

interface PickRow {
  id: string; slug: string; acronym: string | null; full_name: string; logo_url: string | null;
  listed_by: string | null; city: string | null; country: string | null;
  start_date: string | null; end_date: string | null;
  picks: number; want: number; attended: number; emailed: number; applied: number; open: boolean;
}
interface Picks {
  totals: { people: number; picks: number; want: number; attended: number; last_7_days: number; waiting_for_open: number };
  conferences: PickRow[];
  /** Names typed in because we do not list them, most picked first. */
  typed?: { name: string; picks: number; want: number; attended: number }[];
}

function QuietLine({ children, tone }: { children: React.ReactNode; tone?: string }) {
  return (
    <div
      className="flex items-center gap-2.5"
      style={{ padding: '11px 18px', borderRadius: 16, backgroundColor: NEU.surface, boxShadow: NEU.outSm, fontFamily: OUTFIT, fontSize: 13, color: tone ?? NEU.inkSoft }}
    >
      <CircleCheck size={16} strokeWidth={1.5} style={{ color: NEU.ink, flexShrink: 0 }} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, ...NUM }}>
      <strong style={{ fontSize: 22, fontWeight: 900, color: NEU.ink }}>{int(value)}</strong> {label}
    </p>
  );
}

const HEAD: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.inkSoft, textAlign: 'end' };
const CELL: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 800, color: NEU.ink, textAlign: 'end', ...NUM };
const COLS = 'minmax(0,1fr) 76px 76px 76px 76px 76px';

export default function ConferencePicksCard() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [d, setD] = useState<Picks | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (authLoading || !userId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const { data, error: e } = await supabase.rpc('admin_conference_picks', { p_limit: 300 });
      if (!alive) return;
      if (e) { setError(e.message); return; }
      setD(data as Picks);
    })();
    return () => { alive = false; };
  }, [authLoading, userId]);

  if (error) return <QuietLine tone="#8B2020">Could not read conference picks: {error}</QuietLine>;
  if (!d) return <QuietLine>Reading conference picks</QuietLine>;
  if (d.totals.picks === 0) return <QuietLine>No one has picked conferences at sign-up yet</QuietLine>;

  const rows = expanded ? d.conferences : d.conferences.slice(0, 10);

  return (
    <NeuCard style={{ padding: '16px 20px 18px' }}>
      <div className="flex items-baseline gap-x-6 gap-y-1 flex-wrap">
        <h2 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.01em' }}>Conference Picks</h2>
        <Stat value={d.totals.people} label="people picked" />
        <Stat value={d.totals.last_7_days} label="in the last 7 days" />
        <Stat value={d.totals.want} label="want to go" />
        <Stat value={d.totals.attended} label="have been" />
        <Stat value={d.totals.waiting_for_open} label="waiting for applications to open" />
        {d.conferences.length > 10 && (
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="focus:outline-none focus-visible:ring-2"
            style={{ marginInlineStart: 'auto', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest, textDecoration: 'underline' }}
          >
            {expanded ? 'Show the top 10' : `Show all ${int(d.conferences.length)}`}
          </button>
        )}
      </div>

      <div style={{ marginTop: 14, overflowX: 'auto' }}>
        <div style={{ minWidth: 720 }}>
          <div className="grid items-end gap-x-3" style={{ gridTemplateColumns: COLS, paddingBottom: 6 }}>
            <span style={{ ...HEAD, textAlign: 'start' }}>Conference</span>
            <span style={HEAD}>Picked</span>
            <span style={HEAD}>Want to go</span>
            <span style={HEAD}>Have been</span>
            <span style={HEAD}>Emailed</span>
            <span style={HEAD}>Applied</span>
          </div>
          {rows.map(c => {
            const short = (c.acronym ?? '').trim() || c.full_name;
            const place = pickPlace(c);
            return (
              <a
                key={c.id}
                href={`/conferences/${c.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="grid items-center gap-x-3 border-t focus:outline-none focus-visible:ring-2"
                style={{ gridTemplateColumns: COLS, padding: '9px 0', borderColor: 'rgba(27,56,40,0.09)', textDecoration: 'none' }}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <LogoDisc src={conferenceImageSrc(c, 'logo', c.logo_url)} alt="" size={38} fallbackText={short.slice(0, 3)} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-x-2 gap-y-0.5 flex-wrap [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink, lineHeight: 1.3 }}>
                      {short}
                      {c.listed_by === 'gavelling' && <NotOnGavellingMark size="xs" />}
                      {c.open && <span style={{ fontSize: 12, fontWeight: 700, color: NEU.forest }}>Applications open</span>}
                    </span>
                    <span className="flex items-center gap-1.5 flex-wrap [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, lineHeight: 1.45 }}>
                      {short !== c.full_name && <span>{c.full_name} ·</span>}
                      <span>{formatConferenceDates(c.start_date, c.end_date, { fallback: 'Dates to be decided' })}</span>
                      {place && <><span>·</span>{c.country && <CircleFlag country={c.country} size={14} decorative />}<span>{place}</span></>}
                    </span>
                  </span>
                </span>
                <span style={CELL}>{int(c.picks)}</span>
                <span style={CELL}>{int(c.want)}</span>
                <span style={CELL}>{int(c.attended)}</span>
                <span style={CELL}>{int(c.emailed)}</span>
                <span style={CELL}>{int(c.applied)}</span>
              </a>
            );
          })}
        </div>
      </div>

      {(d.typed ?? []).length > 0 && (
        <div style={{ marginTop: 16 }}>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft, marginBottom: 6 }}>
            Typed in, not on Gavelling (worth listing)
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5">
            {(d.typed ?? []).slice(0, expanded ? 100 : 20).map(t => (
              <span key={t.name} style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, overflowWrap: 'anywhere', ...NUM }}>
                <strong>{t.name}</strong> <span style={{ color: NEU.inkSoft }}>{int(t.picks)} ({int(t.want)} want to go, {int(t.attended)} been)</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </NeuCard>
  );
}
