'use client';

// Staff user directory. Every account on the platform as one interactive table:
// search, sort (from the column heads or the Sort menu), paging. Clicking a row
// opens the staff record (UserDetailDialog.tsx). Beside it, a Pending view for
// the people we know by email who have no account yet (see PendingTab.tsx).
//
// SECURITY: identical model to AdminClient. This component holds no access
// logic worth trusting. Both RPCs it calls are SECURITY DEFINER and raise
// 'not authorised' unless is_platform_admin(). A non-staff visitor gets an
// error from the database and an empty screen; the component being reachable
// leaks nothing.
//
// WHY A POP-UP AND NOT /cv/[id]: the public CV is served by get_public_cv(),
// which deliberately returns display_name / nationality / bio / entries and
// NOTHING operational: no email, no signup date, no applications, no payments.
// Staff reviewing an account need exactly the fields that surface omits, so
// clicking a row opens the staff record; "Public CV" links out to /cv/[id].
//
// DATE OF BIRTH: staff see the exact date with the age beside it (owner,
// 29 Nov 2026). It is read from admin_user_directory, which is staff only.
//
// LOOK (29 Nov 2026): a white table card on the ivory page, bare fine-line
// icons, no chips. Names and emails wrap, never cut off.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search, X, Users, UserSearch, ShieldCheck, Sparkles, FlaskConical, ArrowDown, ArrowUp,
} from 'lucide-react';
import Avatar from '@/components/Avatar';
import { CircleFlag } from '@/components/CircleFlag';
import GSelect from '@/components/GSelect';
import { HoverHint, InfoHint } from '@/components/HoverHint';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { getCountryByName } from '@/lib/countries';
import { ageAt } from '@/lib/age';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import { BigStat, MONO, NUM, RED, WHITE_CARD, fmtDate, fmtDob, int, timeAgo } from './staffBits';
import PendingTab from './PendingTab';
import UserDetailDialog from './UserDetailDialog';

const PAGE_SIZE = 50;

// One grid for the head and every row, so the columns line up.
const COLS = 'minmax(230px,1.5fr) minmax(220px,1.5fr) 52px 150px 104px 84px 128px';

// ── Types mirroring the RPC return shapes ───────────────────────────────────

interface UserRow {
  id: string;
  display_name: string;
  email: string;
  avatar_url: string | null;
  nationality: string | null;
  education_level: string | null;
  mun_experience_level: string | null;
  is_demo: boolean;
  is_ambassador: boolean;
  is_admin: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  applications: number;
  conferences_organised: number;
  cv_entries: number;
  paid_total: number;
  total_count: number;
  /** Last out column of admin_user_directory. Age is never stored, always
   *  derived by ageAt() at render. */
  date_of_birth: string | null;
}

type Sort = 'newest' | 'oldest' | 'name' | 'applications' | 'active';

const SORTS: { value: Sort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'name', label: 'Name' },
  { value: 'applications', label: 'Most applications' },
  { value: 'active', label: 'Recently active' },
];

function money(n: number): string {
  return n.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Only about a quarter of accounts state a nationality, so the no-flag case is
 *  the normal case. Null rather than a placeholder glyph: an empty slot is
 *  quieter than a broken flag on three rows in four. */
function NationalityFlag({ nationality }: { nationality: string | null }) {
  if (!nationality) return null;
  const code = getCountryByName(nationality)?.code;
  if (!code) return null;
  return (
    <HoverHint text={nationality}>
      <span tabIndex={0} className="inline-flex focus:outline-none" style={{ lineHeight: 0 }}>
        <CircleFlag code={code} size={20} label={nationality} />
      </span>
    </HoverHint>
  );
}

// ── The account pop-up ──────────────────────────────────────────────────────

/** The staff record for one account. Every place the console lists a person
 *  (this directory, conference organisers, newest accounts, the activity feed)
 *  opens this same pop-up. The dialog itself lives in UserDetailDialog.tsx. */
export function UserDrawer({ userId, onClose }: { userId: string; onClose: () => void }) {
  return <UserDetailDialog userId={userId} onClose={onClose} />;
}

// ── One row of the table ────────────────────────────────────────────────────

function Badges({ u }: { u: UserRow }) {
  if (!u.is_admin && !u.is_ambassador && !u.is_demo) return null;
  return (
    <span className="inline-flex items-center gap-1.5">
      {u.is_admin && (
        <HoverHint text="Gavelling staff">
          <span tabIndex={0} className="inline-flex focus:outline-none" style={{ color: NEU.deepGold }}><ShieldCheck size={15} strokeWidth={1.6} aria-label="Staff" /></span>
        </HoverHint>
      )}
      {u.is_ambassador && (
        <HoverHint text="Ambassador">
          <span tabIndex={0} className="inline-flex focus:outline-none" style={{ color: NEU.green }}><Sparkles size={15} strokeWidth={1.6} aria-label="Ambassador" /></span>
        </HoverHint>
      )}
      {u.is_demo && (
        <HoverHint text="Demo account">
          <span tabIndex={0} className="inline-flex focus:outline-none" style={{ color: NEU.inkSoft }}><FlaskConical size={15} strokeWidth={1.6} aria-label="Demo" /></span>
        </HoverHint>
      )}
    </span>
  );
}

function UserTableRow({ u, onOpen }: { u: UserRow; onOpen: () => void }) {
  const paid = Number(u.paid_total) || 0;
  const age = ageAt(u.date_of_birth);
  const dob = fmtDob(u.date_of_birth);
  const small: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, ...NUM };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      className="gv-user-row grid items-center gap-x-4 gap-y-1 cursor-pointer focus:outline-none focus-visible:bg-[color:var(--gv-bg)] hover:bg-[color:var(--gv-bg)] border-t first:border-t-0 grid-cols-[auto_1fr] md:[grid-template-columns:var(--cols)]"
      style={{
        ['--cols' as string]: COLS,
        padding: '11px 18px', borderColor: 'rgba(27,56,40,0.08)',
        transition: `background-color 160ms ${EASE}`,
      } as React.CSSProperties}
    >
      {/* Person */}
      <div className="flex items-start gap-3 min-w-0 col-span-2 md:col-span-1">
        <span className="flex-shrink-0"><Avatar url={u.avatar_url} name={u.display_name || '?'} size={36} /></span>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="[overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, lineHeight: 1.25 }}>
              {u.display_name || 'No name'}
            </span>
            <Badges u={u} />
          </div>
          {/* Phones see the email under the name; wider screens have its own column. */}
          <p className="md:hidden [overflow-wrap:anywhere]" style={{ ...small, marginTop: 1 }}>{u.email}</p>
        </div>
      </div>

      {/* Email */}
      <div className="hidden md:block min-w-0">
        <p className="[overflow-wrap:anywhere]" style={{ ...small, color: NEU.ink, lineHeight: 1.35 }}>{u.email}</p>
        {paid > 0 && <p style={{ ...small, fontSize: 11 }}>£{money(paid)} paid</p>}
      </div>

      {/* Nationality */}
      <div className="hidden md:flex justify-center"><NationalityFlag nationality={u.nationality} /></div>

      {/* Date of birth, exact, with the age beside it */}
      <div className="hidden md:block">
        {dob ? (
          <p style={{ ...small, color: NEU.ink }}>
            {dob}
            {age !== null && age >= 0 && age < 120 && <span style={{ color: NEU.inkSoft }}> · {age}</span>}
          </p>
        ) : (
          <p style={{ ...small, color: NEU.muted }}>No date of birth</p>
        )}
      </div>

      <p className="hidden md:block" style={small}>{fmtDate(u.created_at)}</p>
      <p className="hidden md:block" style={small}>{timeAgo(u.last_sign_in_at)}</p>

      {/* Applications · organises · CV */}
      <p className="col-span-2 md:col-span-1" style={{ ...small, fontSize: 12.5 }}>
        <span style={{ color: u.applications > 0 ? NEU.ink : NEU.muted, fontWeight: u.applications > 0 ? 800 : 500 }}>{u.applications}</span>
        <span style={{ color: NEU.muted }}> · </span>
        <span style={{ color: u.conferences_organised > 0 ? NEU.deepGold : NEU.muted, fontWeight: u.conferences_organised > 0 ? 800 : 500 }}>{u.conferences_organised}</span>
        <span style={{ color: NEU.muted }}> · </span>
        <span style={{ color: u.cv_entries > 0 ? NEU.ink : NEU.muted, fontWeight: u.cv_entries > 0 ? 700 : 500 }}>{u.cv_entries}</span>
      </p>
    </div>
  );
}

// ── The table head: column titles that sort ─────────────────────────────────

function HeadCell({
  label, sort, mine, current, onSort, hint, className = '',
}: {
  label: string; sort?: Sort[]; mine?: boolean; current: Sort; onSort: (s: Sort) => void;
  hint?: string; className?: string;
}) {
  const base: React.CSSProperties = { fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.inkSoft };
  if (!sort) return <span className={className} style={base}>{label}</span>;
  const on = sort.includes(current);
  const next = on && sort.length > 1 ? sort[(sort.indexOf(current) + 1) % sort.length] : sort[0];
  const Arrow = current === 'oldest' ? ArrowUp : ArrowDown;
  const btn = (
    <button
      type="button"
      onClick={() => onSort(next)}
      className={`inline-flex items-center gap-1 focus:outline-none ${className}`}
      style={{ ...base, border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: on || mine ? NEU.forest : NEU.inkSoft }}
    >
      {label}
      {on && <Arrow size={12} strokeWidth={1.8} aria-hidden />}
    </button>
  );
  return hint ? <HoverHint text={hint}>{btn}</HoverHint> : btn;
}

// ── The directory ───────────────────────────────────────────────────────────

function Directory() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [rows, setRows] = useState<UserRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [openId, setOpenId] = useState<string | null>(null);

  // Debounce the search box so typing does not fire an RPC per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 260);
    return () => clearTimeout(t);
  }, [q]);

  const fetchPage = useCallback(async (offset: number) => {
    if (!userId) { setError('Not signed in.'); setRows([]); return; }
    if (offset === 0) setLoading(true); else setMore(true);
    setError(null);
    const supabase = await getFreshAuthedClient();
    if (!supabase) { setLoading(false); setMore(false); setError('Not signed in.'); return; }
    const { data, error: e } = await supabase.rpc('admin_user_directory', {
      p_search: search || null,
      p_sort: sort,
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });
    setLoading(false);
    setMore(false);
    if (e) {
      // 'not authorised' means not staff. Anything else (most likely the RPC not
      // being deployed yet) is shown verbatim rather than silently blanking.
      setError(e.message);
      setRows(r => (offset === 0 ? [] : r));
      return;
    }
    const page = (data ?? []) as UserRow[];
    // bigint/numeric can arrive as strings over PostgREST: coerce, never trust.
    setTotal(t => (page.length ? Number(page[0].total_count) || 0 : offset === 0 ? 0 : t));
    setRows(r => (offset === 0 || !r ? page : [...r, ...page]));
  }, [userId, search, sort]);

  useEffect(() => {
    if (authLoading) return;
    void Promise.resolve().then(() => fetchPage(0));
  }, [authLoading, fetchPage]);

  const loadedAll = !!rows && rows.length >= total;

  // Everything but the first number is derived from the rows LOADED so far, not
  // the whole table: the RPC returns one page plus a total and no other
  // aggregate. The hint says so; a number without its denominator would be the
  // lie here.
  const derived = useMemo(() => {
    const r = rows ?? [];
    return {
      loaded: r.length,
      organisers: r.filter(u => u.conferences_organised > 0).length,
      applied: r.filter(u => u.applications > 0).length,
      ambassadors: r.filter(u => u.is_ambassador).length,
      staff: r.filter(u => u.is_admin).length,
      demo: r.filter(u => u.is_demo).length,
      withNationality: r.filter(u => !!u.nationality).length,
      withDob: r.filter(u => !!u.date_of_birth).length,
    };
  }, [rows]);

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>

      {/* ── Numbers strip ───────────────────────────────────────────────── */}
      <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
        <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-[rgba(27,56,40,0.08)]">
          <BigStat value={int(total)} label={search ? 'accounts matching' : 'accounts'} />
          <BigStat value={int(derived.organisers)} label="organise" />
          <BigStat value={int(derived.applied)} label="have applied" />
          <BigStat value={int(derived.ambassadors)} label="ambassadors" />
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t" style={{ padding: '8px 18px', borderColor: 'rgba(27,56,40,0.08)', fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft, ...NUM }}>
          <InfoHint
            label="What these numbers count"
            text={`Only the first number counts the whole table. The rest count the ${int(derived.loaded)} rows loaded on this screen, because the directory returns one page at a time. Load more and they grow. The Data tab owns the platform totals.`}
          />
          <span>
            {int(derived.loaded)} of {int(total)} loaded · {int(derived.staff)} staff · {int(derived.demo)} demo ·
            {' '}{int(derived.withNationality)} with a nationality · {int(derived.withDob)} with a date of birth
          </span>
        </div>
      </div>

      {/* ── Controls ────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap">
        <div
          className="flex items-center gap-2"
          style={{ padding: '8px 14px', borderRadius: 999, backgroundColor: '#FFFFFF', boxShadow: NEU.ring, minWidth: 280, flex: '0 1 380px' }}
        >
          <Search size={15} strokeWidth={1.6} style={{ color: NEU.inkSoft }} aria-hidden />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search name, email or user id"
            aria-label="Search accounts"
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
        <div style={{ width: 190 }}>
          <GSelect<Sort>
            value={sort}
            onChange={setSort}
            options={SORTS}
            size="sm"
            aria-label="Sort accounts"
          />
        </div>
      </div>

      {loading && <div className="flex items-center justify-center py-16"><Loader /></div>}

      {!loading && error && (
        <div style={{ ...WHITE_CARD, padding: '18px 20px', textAlign: 'center' }}>
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: RED }}>Could not load users</p>
          <p className="mt-1" style={{ fontFamily: MONO, fontSize: 11, color: NEU.inkSoft }}>{error}</p>
        </div>
      )}

      {!loading && !error && rows && rows.length === 0 && (
        <p className="py-12 text-center" style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>
          {search ? 'Nobody matches that search.' : 'No users yet.'}
        </p>
      )}

      {!loading && !error && rows && rows.length > 0 && (
        <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
          {/* Column heads. The ones that sort are buttons; the arrow shows the order. */}
          <div
            className="hidden md:grid items-center gap-x-4 border-b"
            style={{ gridTemplateColumns: COLS, padding: '10px 18px', borderColor: 'rgba(27,56,40,0.08)', backgroundColor: NEU.wash }}
          >
            <HeadCell label="Person" sort={['name']} current={sort} onSort={setSort} hint="Sort by name" />
            <HeadCell label="Email" current={sort} onSort={setSort} />
            <HeadCell label="From" current={sort} onSort={setSort} className="justify-self-center" />
            <HeadCell label="Date of birth" current={sort} onSort={setSort} />
            <HeadCell label="Joined" sort={['newest', 'oldest']} current={sort} onSort={setSort} hint="Sort by joined date, newest or oldest first" />
            <HeadCell label="Last seen" sort={['active']} current={sort} onSort={setSort} hint="Most recently active first" />
            <HeadCell label="Apps · org · CV" sort={['applications']} current={sort} onSort={setSort} hint="Applications, conferences organised, CV entries. Sort by most applications" />
          </div>

          {rows.map(u => <UserTableRow key={u.id} u={u} onOpen={() => setOpenId(u.id)} />)}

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

      {openId && <UserDrawer userId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

// ── UsersTab: the two halves and the switch between them ────────────────────

type Half = 'users' | 'pending';

const HALVES: { key: Half; label: string; icon: typeof Users }[] = [
  { key: 'users', label: 'Accounts', icon: Users },
  { key: 'pending', label: 'Pending', icon: UserSearch },
];

export default function UsersTab() {
  const [half, setHalf] = useState<Half>('users');

  return (
    <div className="flex flex-col" style={{ gap: 16 }}>
      {/* Two tabs on a hairline, the active one underlined in forest. Arrow keys
          move between them, matching the ARIA tabs pattern. */}
      <div
        role="tablist"
        aria-label="User directory sections"
        className="flex items-center gap-6 border-b"
        style={{ borderColor: 'rgba(27,56,40,0.12)' }}
      >
        {HALVES.map((h, i) => {
          const on = half === h.key;
          const Icon = h.icon;
          return (
            <button
              key={h.key}
              role="tab"
              id={`users-half-${h.key}`}
              aria-selected={on}
              aria-controls={`users-panel-${h.key}`}
              tabIndex={on ? 0 : -1}
              type="button"
              onClick={() => setHalf(h.key)}
              onKeyDown={e => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                const next = HALVES[(i + (e.key === 'ArrowRight' ? 1 : HALVES.length - 1)) % HALVES.length];
                setHalf(next.key);
                document.getElementById(`users-half-${next.key}`)?.focus();
              }}
              className="inline-flex items-center gap-2 focus:outline-none"
              style={{
                padding: '8px 2px 10px', border: 'none', background: 'transparent', cursor: 'pointer',
                fontFamily: OUTFIT, fontSize: 14, fontWeight: 800,
                color: on ? NEU.forest : NEU.inkSoft,
                boxShadow: on ? 'inset 0 -2px 0 var(--gv-main)' : 'none',
                transition: `color 200ms ${EASE}, box-shadow 200ms ${EASE}`,
              }}
            >
              <Icon size={16} strokeWidth={1.6} aria-hidden />
              {h.label}
            </button>
          );
        })}
      </div>

      {/* Only the selected half mounts, so the other one never fetches until a
          staff member actually opens it. */}
      <div role="tabpanel" id={`users-panel-${half}`} aria-labelledby={`users-half-${half}`}>
        {half === 'users' ? <Directory /> : <PendingTab />}
      </div>
    </div>
  );
}
