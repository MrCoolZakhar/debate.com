'use client';

// Staff → Users → Pending. Everyone the platform knows by email who has no
// account behind them yet, from the four places such a person can come from:
// an imported or invited applicant who never claimed the row, a chair invited
// to a committee, a secretariat member invited onto a team, and a bare
// pre-registration.
//
// SECURITY: same model as UsersTab. admin_pending_people is SECURITY DEFINER
// and raises 'not authorised' unless is_platform_admin(). This component holds
// no access logic worth trusting; a non-staff visitor gets a database error and
// an empty screen.
//
// READ ONLY. There is deliberately no resend, no invite and no delete here.
// Every one of those sends mail or mutates somebody else's conference, and the
// surfaces that own them (the organiser's own team and chairs pages) already do
// it with the right permissions and the right audit trail.
//
// GROUPED BY CONFERENCE (29 Nov 2026): with 600+ unclaimed applicants the
// question is "which conferences do they come from". Choosing Unclaimed
// applicants loads EVERY row (admin_pending_people has no per-conference
// aggregate, so the counts have to be added up here) and groups them by
// conference, biggest first. The other sources stay a flat, paged list.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search, X, Inbox, Gavel, Building2, MailPlus, ChevronDown, ChevronRight, Check, ArrowUpRight,
} from 'lucide-react';
import Loader from '@/components/Loader';
import Avatar from '@/components/Avatar';
import { HoverHint } from '@/components/HoverHint';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import { BigStat, MONO, NUM, RED, WHITE_CARD, int, timeAgo } from './staffBits';

const PAGE_SIZE = 50;
/** Page size and ceiling when every applicant is loaded to group them. */
const ALL_PAGE = 200;
const ALL_CEILING = 5000;

/** Mirrors admin_pending_people exactly. */
interface PendingRow {
  id: string;
  kind: string;
  email: string;
  name: string | null;
  conference_name: string | null;
  conference_slug: string | null;
  detail: string | null;
  created_at: string | null;
  has_account: boolean;
  total_count: number;
  kind_counts: Record<string, number> | null;
}

type Kind = 'applicant' | 'chair' | 'organiser' | 'prereg';

/** One definition of each source: the icon, the names and the sentence that
 *  says where the row came from. Nothing about a kind is spelled twice. */
const KINDS: {
  key: Kind;
  word: string;
  tile: string;
  icon: typeof Inbox;
  where: string;
}[] = [
  {
    key: 'applicant',
    word: 'Unclaimed applicant',
    tile: 'unclaimed applicants',
    icon: Inbox,
    where: 'An application imported or entered by an organiser, with an email on it and nobody signed in behind it.',
  },
  {
    key: 'chair',
    word: 'Chair invite',
    tile: 'chairs invited',
    icon: Gavel,
    where: 'Invited to chair a committee. The invite is still pending.',
  },
  {
    key: 'organiser',
    word: 'Organiser invite',
    tile: 'organisers invited',
    icon: Building2,
    where: 'Invited onto a secretariat. The invite is still pending.',
  },
  {
    key: 'prereg',
    word: 'Pre-registration',
    tile: 'pre-registrations',
    icon: MailPlus,
    where: 'Left an email before accounts existed. There is nothing on record but the address.',
  },
];

const KIND_BY_KEY = new Map(KINDS.map(k => [k.key, k]));

function parseCounts(kc: PendingRow['kind_counts']): Record<string, number> {
  const parsed = typeof kc === 'string' ? (JSON.parse(kc) as Record<string, number>) : kc;
  return Object.fromEntries(Object.entries(parsed ?? {}).map(([k, v]) => [k, Number(v) || 0]));
}

// ── One person ──────────────────────────────────────────────────────────────

function PersonRow({ r, showSource, showConference }: { r: PendingRow; showSource: boolean; showConference: boolean }) {
  const k = KIND_BY_KEY.get(r.kind as Kind);
  const KindIcon = k?.icon ?? MailPlus;
  const headline = r.name || r.email || 'No email on record';
  const small: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft };
  return (
    <div
      className="grid items-center gap-x-4 gap-y-1 border-t first:border-t-0 grid-cols-[1fr_auto] md:[grid-template-columns:var(--cols)]"
      style={{
        ['--cols' as string]: showConference
          ? 'minmax(220px,1.3fr) minmax(220px,1.3fr) 150px minmax(180px,1fr) 80px'
          : 'minmax(220px,1.3fr) minmax(220px,1.3fr) 150px 80px',
        padding: '10px 18px', borderColor: 'rgba(27,56,40,0.08)',
      } as React.CSSProperties}
    >
      <div className="flex items-start gap-3 min-w-0">
        {r.name
          ? <span className="flex-shrink-0"><Avatar url={null} name={r.name} size={32} /></span>
          : <span className="flex-shrink-0 inline-flex items-center justify-center" style={{ width: 32, height: 32, color: NEU.inkSoft }}><KindIcon size={20} strokeWidth={1.5} aria-hidden /></span>}
        <div className="min-w-0">
          <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink, lineHeight: 1.25 }}>{headline}</p>
          {/* Phones see the email here; wider screens have its own column. */}
          {r.name && <p className="md:hidden [overflow-wrap:anywhere]" style={small}>{r.email}</p>}
        </div>
      </div>

      <div className="hidden md:block min-w-0">
        {r.name && <p className="[overflow-wrap:anywhere]" style={{ ...small, color: NEU.ink }}>{r.email}</p>}
        {r.detail && <p className="[overflow-wrap:anywhere]" style={{ ...small, fontSize: 11.5 }}>{r.detail}</p>}
      </div>

      <div className="hidden md:flex items-center gap-2 flex-wrap" style={{ ...small, color: NEU.ink }}>
        {showSource && k && (
          <span className="inline-flex items-center gap-1.5"><KindIcon size={14} strokeWidth={1.6} aria-hidden style={{ color: NEU.inkSoft }} />{k.word}</span>
        )}
        {r.has_account && (
          <HoverHint text="Someone has since signed up under this address">
            <span tabIndex={0} className="inline-flex items-center gap-1 focus:outline-none" style={{ color: NEU.green, fontWeight: 700 }}>
              <Check size={13} strokeWidth={1.8} aria-hidden />Has account
            </span>
          </HoverHint>
        )}
      </div>

      {showConference && (
        <div className="hidden md:block min-w-0 [overflow-wrap:anywhere]">
          {r.conference_name && (r.conference_slug ? (
            <Link href={`/manage/${r.conference_slug}`} style={{ ...small, fontWeight: 700, color: NEU.forest, textDecoration: 'underline' }}>
              {r.conference_name}
            </Link>
          ) : <span style={small}>{r.conference_name}</span>)}
        </div>
      )}

      <p style={{ ...small, fontSize: 11.5, textAlign: 'end', ...NUM }}>{timeAgo(r.created_at)}</p>
    </div>
  );
}

// ── Unclaimed applicants, grouped by conference ─────────────────────────────

interface Group { key: string; name: string; slug: string | null; people: PendingRow[]; newest: string | null }

function groupByConference(rows: PendingRow[]): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows) {
    const key = r.conference_slug || r.conference_name || '__none__';
    let g = map.get(key);
    if (!g) {
      g = { key, name: r.conference_name || 'No conference', slug: r.conference_slug, people: [], newest: null };
      map.set(key, g);
    }
    g.people.push(r);
    if (r.created_at && (!g.newest || r.created_at > g.newest)) g.newest = r.created_at;
  }
  return [...map.values()].sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name));
}

function ConferenceGroups({ rows }: { rows: PendingRow[] }) {
  const groups = useMemo(() => groupByConference(rows), [rows]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const max = groups[0]?.people.length || 1;

  const toggle = (key: string) => setOpen(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  return (
    <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
      <div className="flex items-center gap-4 border-b" style={{ padding: '10px 18px', borderColor: 'rgba(27,56,40,0.08)', backgroundColor: NEU.wash }}>
        <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.inkSoft }}>
          {int(groups.length)} conferences, biggest first
        </span>
        <span className="ml-auto flex items-center gap-4">
          <button type="button" onClick={() => setOpen(new Set(groups.map(g => g.key)))} className="focus:outline-none" style={linkBtn}>Open all</button>
          <button type="button" onClick={() => setOpen(new Set())} className="focus:outline-none" style={linkBtn}>Close all</button>
        </span>
      </div>

      {groups.map(g => {
        const isOpen = open.has(g.key);
        const Chev = isOpen ? ChevronDown : ChevronRight;
        return (
          <div key={g.key} className="border-t first:border-t-0" style={{ borderColor: 'rgba(27,56,40,0.08)' }}>
            <div className="flex items-center gap-3" style={{ padding: '4px 18px' }}>
              <button
                type="button"
                onClick={() => toggle(g.key)}
                aria-expanded={isOpen}
                className="flex flex-1 items-center gap-3 text-left focus:outline-none hover:bg-[color:var(--gv-bg)] rounded-lg"
                style={{ padding: '9px 6px', border: 'none', background: 'transparent', cursor: 'pointer', transition: `background-color 160ms ${EASE}`, minWidth: 0 }}
              >
                <Chev size={16} strokeWidth={1.6} aria-hidden style={{ color: NEU.inkSoft, flexShrink: 0 }} />
                <span className="flex-1 min-w-0">
                  <span className="block [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink, lineHeight: 1.25 }}>{g.name}</span>
                  <span className="block mt-1" style={{ height: 4, borderRadius: 999, backgroundColor: NEU.well, maxWidth: 360 }}>
                    <span className="block" style={{ height: 4, borderRadius: 999, width: `${Math.max(3, (g.people.length / max) * 100)}%`, backgroundColor: 'var(--gv-main)' }} />
                  </span>
                </span>
                <span className="flex items-baseline gap-1.5 flex-shrink-0" style={NUM}>
                  <span style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 900, color: NEU.ink }}>{int(g.people.length)}</span>
                  <span style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>unclaimed</span>
                </span>
                <span className="hidden sm:block flex-shrink-0" style={{ width: 96, textAlign: 'end', fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft }}>
                  newest {timeAgo(g.newest)}
                </span>
              </button>
              {g.slug && (
                <HoverHint text="Open the conference's manage page">
                  <Link href={`/manage/${g.slug}`} aria-label={`Open ${g.name}`} className="inline-flex focus:outline-none" style={{ color: NEU.forest }}>
                    <ArrowUpRight size={16} strokeWidth={1.6} aria-hidden />
                  </Link>
                </HoverHint>
              )}
            </div>
            {isOpen && (
              <div style={{ backgroundColor: NEU.wash, borderTop: '1px solid rgba(27,56,40,0.08)' }}>
                {g.people.map(r => <PersonRow key={r.id} r={r} showSource={false} showConference={false} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const linkBtn: React.CSSProperties = {
  border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800,
  color: NEU.forest, textDecoration: 'underline', padding: 0,
};

// ── The tab ─────────────────────────────────────────────────────────────────

export default function PendingTab() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [rows, setRows] = useState<PendingRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind | null>(null);

  // Debounced, so typing does not fire an RPC per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 260);
    return () => clearTimeout(t);
  }, [q]);

  const grouped = kind === 'applicant';

  const fetchPage = useCallback(async (offset: number) => {
    if (!userId) { setError('Not signed in.'); setRows([]); return; }
    if (offset === 0) setLoading(true); else setMore(true);
    setError(null);
    const supabase = await getFreshAuthedClient();
    if (!supabase) { setLoading(false); setMore(false); setError('Not signed in.'); return; }
    const pull = (from: number, limit: number) => supabase.rpc('admin_pending_people', {
      p_search: search || null,
      p_kind: kind,
      p_limit: limit,
      p_offset: from,
    });

    let page: PendingRow[] = [];
    let failure: string | null = null;

    if (grouped && offset === 0) {
      // Every applicant, page after page, so the per-conference counts are
      // complete. The offset is what has arrived, so a smaller server cap only
      // means more round trips.
      let all: PendingRow[] = [];
      for (;;) {
        const { data, error: e } = await pull(all.length, ALL_PAGE);
        if (e) { failure = e.message; break; }
        const chunk = (data ?? []) as PendingRow[];
        if (chunk.length === 0) break;
        all = all.concat(chunk);
        const t = Number(chunk[0].total_count) || 0;
        if (all.length >= t || all.length >= ALL_CEILING) break;
      }
      page = all;
    } else {
      const { data, error: e } = await pull(offset, PAGE_SIZE);
      if (e) failure = e.message;
      page = (data ?? []) as PendingRow[];
    }

    setLoading(false);
    setMore(false);
    if (failure) {
      setError(failure);
      setRows(r => (offset === 0 ? [] : r));
      return;
    }
    // bigint and jsonb can arrive as strings over PostgREST: coerce, never trust.
    if (page.length) {
      setTotal(Number(page[0].total_count) || 0);
      if (page[0].kind_counts) setCounts(parseCounts(page[0].kind_counts));
    } else if (offset === 0) {
      setTotal(0);
      // An empty page carries no kind_counts row, so a search that matches one
      // kind and not another must not leave that count showing a stale number.
      // With no kind filter an empty page means the search matched nothing at
      // all, so every count is genuinely zero.
      if (kind) setCounts(c => ({ ...c, [kind]: 0 }));
      else setCounts({});
    }
    setRows(r => (offset === 0 || !r ? page : [...r, ...page]));
  }, [userId, search, kind, grouped]);

  useEffect(() => {
    if (authLoading) return;
    void Promise.resolve().then(() => fetchPage(0));
  }, [authLoading, fetchPage]);

  const loadedAll = !!rows && rows.length >= total;

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>

      {/* ── Four sources, each a filter ─────────────────────────────────── */}
      <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-[rgba(27,56,40,0.08)]">
          {KINDS.map(k => (
            <BigStat
              key={k.key}
              value={int(counts[k.key] ?? 0)}
              label={k.tile}
              active={kind === k.key}
              onClick={() => setKind(cur => (cur === k.key ? null : k.key))}
            />
          ))}
        </div>
        <p className="border-t" style={{ padding: '8px 18px', borderColor: 'rgba(27,56,40,0.08)', fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, lineHeight: 1.55 }}>
          {int(counts.all ?? 0)} people we know by email with no account behind them. Choose a source to show only that one, choose it again to clear.
          {grouped && ' Applicants are grouped by conference.'}
        </p>
      </div>

      {/* ── Search ──────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap">
        <div
          className="flex items-center gap-2"
          style={{ padding: '8px 14px', borderRadius: 999, backgroundColor: '#FFFFFF', boxShadow: NEU.ring, minWidth: 280, flex: '0 1 380px' }}
        >
          <Search size={15} strokeWidth={1.6} style={{ color: NEU.inkSoft }} aria-hidden />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search email, name or conference"
            aria-label="Search pending people"
            className="focus:outline-none flex-1"
            style={{ fontFamily: OUTFIT, fontSize: 13, background: 'transparent', border: 'none', color: NEU.ink, minWidth: 0 }}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="Clear search"
              className="focus:outline-none"
              style={{ background: 'transparent', border: 'none', color: NEU.inkSoft, cursor: 'pointer', lineHeight: 0 }}
            >
              <X size={14} strokeWidth={1.6} />
            </button>
          )}
        </div>

        {rows && (
          <span className="ml-auto" style={{ fontFamily: MONO, fontSize: 11, color: NEU.inkSoft, ...NUM }}>
            {int(rows.length)} of {int(total)}
          </span>
        )}
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-16" style={{ gap: 10 }}>
          <Loader />
          {grouped && <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Loading every applicant so the conference counts are complete</p>}
        </div>
      )}

      {!loading && error && (
        <div style={{ ...WHITE_CARD, padding: '18px 20px', textAlign: 'center' }}>
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: RED }}>Could not load pending people</p>
          <p className="mt-1" style={{ fontFamily: MONO, fontSize: 11, color: NEU.inkSoft }}>{error}</p>
        </div>
      )}

      {!loading && !error && rows && rows.length === 0 && (
        <p className="py-12 text-center" style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>
          {search ? 'Nobody matches that search.' : 'Nothing pending here.'}
        </p>
      )}

      {!loading && !error && rows && rows.length > 0 && grouped && <ConferenceGroups rows={rows} />}

      {!loading && !error && rows && rows.length > 0 && !grouped && (
        <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
          <div
            className="hidden md:grid items-center gap-x-4 border-b"
            style={{
              gridTemplateColumns: 'minmax(220px,1.3fr) minmax(220px,1.3fr) 150px minmax(180px,1fr) 80px',
              padding: '10px 18px', borderColor: 'rgba(27,56,40,0.08)', backgroundColor: NEU.wash,
              fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.inkSoft,
            }}
          >
            <span>Person</span><span>Email</span><span>Source</span><span>Conference</span><span style={{ textAlign: 'end' }}>Added</span>
          </div>
          {rows.map(r => <PersonRow key={r.id} r={r} showSource showConference />)}

          {!loadedAll && (
            <div className="border-t" style={{ borderColor: 'rgba(27,56,40,0.08)', padding: 10 }}>
              <button
                type="button"
                onClick={() => rows && void fetchPage(rows.length)}
                disabled={more}
                className="w-full focus:outline-none hover:bg-[color:var(--gv-bg)]"
                style={{
                  padding: '11px 0', borderRadius: 12, border: 'none', background: 'transparent', color: NEU.forest,
                  fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, cursor: more ? 'default' : 'pointer', opacity: more ? 0.6 : 1,
                  transition: `background-color 160ms ${EASE}`,
                }}
              >
                {more ? 'Loading' : `Load ${Math.min(PAGE_SIZE, total - rows.length)} more`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── What each source means. The counts are a filter, not a definition. */}
      <div style={{ ...WHITE_CARD, padding: '16px 20px 18px' }}>
        <p style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink, marginBottom: 10 }}>Where these people come from</p>
        <div className="flex flex-col" style={{ gap: 8 }}>
          {KINDS.map(k => {
            const Icon = k.icon;
            return (
              <div key={k.key} className="flex items-start gap-2.5">
                <Icon size={16} strokeWidth={1.5} aria-hidden style={{ color: NEU.inkSoft, marginTop: 1, flexShrink: 0 }} />
                <span style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, lineHeight: 1.5 }}>
                  <strong style={{ color: NEU.ink }}>{k.word}.</strong> {k.where}
                </span>
              </div>
            );
          })}
        </div>
        <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, lineHeight: 1.55, marginTop: 12 }}>
          Everyone here is unregistered. Somebody who has since signed up under the same address
          leaves the list, and so do seeded conferences and example.com addresses, so the number is
          people you could actually chase.
        </p>
      </div>
    </div>
  );
}
