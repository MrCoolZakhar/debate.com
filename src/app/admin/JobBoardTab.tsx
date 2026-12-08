'use client';

// Gavelling staff → Job Board.
//
// Every listing on the board (admin_job_listings), with Hide / Unhide
// (admin_job_hide, which emails the poster when hiding), and Gavelling's own
// premium listings: create, edit, publish, close (admin_job_premium_save) and,
// for a premium listing with a Gavelling form, its applicants with Accept and
// Reject (admin_job_premium_decide / admin_job_premium_applicants, no email).
//
// The pieces live in ./jobs: shared.tsx (RPC helper, types, buttons, words),
// ListingCard.tsx (one row), ApplicantsPanel.tsx, PremiumEditor.tsx.
//
// SECURITY: every RPC here is SECURITY DEFINER and refuses unless
// is_platform_admin(). This component holds no access logic worth trusting.
// Raw errors are shown: this is /admin.
//
// Known limit: admin_job_listings leaves drafts out, so a premium listing saved
// as a draft does not appear in the list until it is published. The editor
// keeps the draft open (with its id) after a save so it can still be published.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  CircleCheck, Clock, EyeOff, Gem, Gavel, Briefcase, Lock, Plus, RefreshCw, Search, SearchX, Users, X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { NEU, OUTFIT, NeuInset } from '@/components/neu';
import GSelect from '@/components/GSelect';
import Loader from '@/components/Loader';
import { WHITE_CARD, NUM, RED, int } from './staffBits';
import {
  GoldAction, SoftButton, rpc, statusKey, type AdminListing, type StatusKey,
} from './jobs/shared';
import ListingCard from './jobs/ListingCard';
import PremiumEditor from './jobs/PremiumEditor';
import type { JobRole } from '@/lib/jobBoard';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { SubTabs } from './reviewKit';
import AmbassadorApplicationsPanel from './jobs/AmbassadorApplicationsPanel';

const LIMIT = 200;

const ico = (Icon: LucideIcon) => <Icon size={15} strokeWidth={1.5} aria-hidden />;

const STATUS_OPTIONS: { value: '' | StatusKey; label: string; icon?: ReactNode }[] = [
  { value: '', label: 'Any status' },
  { value: 'live', label: 'Live', icon: ico(CircleCheck) },
  { value: 'notopen', label: 'Live, not open', icon: ico(Clock) },
  { value: 'hidden', label: 'Hidden', icon: ico(EyeOff) },
  { value: 'closed', label: 'Closed', icon: ico(Lock) },
];

const ROLE_FILTER_OPTIONS: { value: '' | JobRole; label: string; icon?: ReactNode }[] = [
  { value: '', label: 'Any role' },
  { value: 'chair', label: 'Chair', icon: ico(Gavel) },
  { value: 'secretariat', label: 'Secretariat', icon: ico(Briefcase) },
  { value: 'staff', label: 'Staff', icon: ico(Users) },
];

function Stat({ icon: Icon, value, word }: { icon: LucideIcon; value: number; word: string }) {
  return (
    <div className="flex items-center gap-3" style={{ padding: '14px 20px' }}>
      <Icon size={22} strokeWidth={1.5} style={{ color: NEU.ink, flexShrink: 0 }} aria-hidden />
      <span className="flex items-baseline gap-2 flex-wrap">
        <span style={{ fontFamily: OUTFIT, fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', color: NEU.ink, ...NUM }}>{int(value)}</span>
        <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: NEU.inkSoft }}>{word}</span>
      </span>
    </div>
  );
}

function Segment({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: ReactNode; count: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className="inline-flex items-baseline gap-2 focus:outline-none active:scale-[0.97] transition-transform"
      style={{
        fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, padding: '7px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
        color: on ? '#FFFFFF' : NEU.ink,
        background: on ? 'linear-gradient(135deg, #2F6045, #1B3828)' : 'transparent',
      }}
    >
      {children}
      <span style={{ fontWeight: 500, opacity: on ? 0.85 : 0.65, ...NUM }}>{int(count)}</span>
    </button>
  );
}

function JobListings() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<AdminListing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'all' | 'premium'>('all');
  const [statusFilter, setStatusFilter] = useState<'' | StatusKey>('');
  const [roleFilter, setRoleFilter] = useState<'' | JobRole>('');
  /** null = closed; { listing: null } = a new premium listing. */
  const [editor, setEditor] = useState<{ listing: AdminListing | null; key: number } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const apply = useCallback((r: { data: { ok: boolean; listings?: AdminListing[] } | null; error: string | null }) => {
    if (r.error) { setError(r.error); setRows(prev => prev ?? []); return; }
    if (!r.data?.ok) { setError('Not authorised.'); setRows([]); return; }
    setError(null);
    setRows(r.data.listings ?? []);
  }, []);

  const fetchListings = useCallback(
    () => rpc<{ ok: boolean; listings?: AdminListing[] }>('admin_job_listings', { p_q: search || null, p_limit: LIMIT }),
    [search],
  );

  // The reload after a press (and the Reload button).
  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const r = await fetchListings();
    setLoading(false);
    apply(r);
  }, [userId, fetchListings, apply]);

  // The read on open and on every new search, keyed on the user id.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchListings().then(r => { if (!cancelled) apply(r); });
    return () => { cancelled = true; };
  }, [userId, fetchListings, apply]);

  const shown = useMemo(
    () => (rows ?? []).filter(l =>
      (view === 'all' || l.kind === 'premium')
      && (!statusFilter || statusKey(l) === statusFilter)
      && (!roleFilter || l.role === roleFilter)),
    [rows, view, statusFilter, roleFilter],
  );

  const stats = useMemo(() => {
    const all = rows ?? [];
    return {
      total: all.length,
      live: all.filter(l => statusKey(l) === 'live').length,
      premium: all.filter(l => l.kind === 'premium').length,
      applicants: all.reduce((n, l) => n + Number(l.applicants ?? 0), 0),
      hidden: all.filter(l => statusKey(l) === 'hidden').length,
    };
  }, [rows]);

  const filtered = !!statusFilter || !!roleFilter;

  return (
    <section className="flex flex-col gap-5">
      {/* The summary strip */}
      <div className="grid" style={{ ...WHITE_CARD, borderRadius: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <Stat icon={CircleCheck} value={stats.live} word="live listings" />
        <Stat icon={Gem} value={stats.premium} word="premium listings" />
        <Stat icon={Users} value={stats.applicants} word="applicants in total" />
        <Stat icon={EyeOff} value={stats.hidden} word="hidden" />
      </div>

      {/* The toolbar */}
      <div className="flex items-center gap-x-3 gap-y-2.5 flex-wrap">
        <NeuInset small className="flex items-center gap-2" style={{ padding: '8px 14px', borderRadius: 999 }}>
          <Search size={15} strokeWidth={1.5} style={{ color: NEU.inkSoft }} aria-hidden />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Title, conference or poster email"
            className="focus:outline-none"
            style={{ fontFamily: OUTFIT, fontSize: 13, background: 'transparent', border: 'none', color: NEU.ink, width: 250 }}
          />
          {q && (
            <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="focus:outline-none"
              style={{ background: 'transparent', border: 'none', color: NEU.inkSoft, cursor: 'pointer', lineHeight: 0 }}>
              <X size={14} strokeWidth={1.5} />
            </button>
          )}
        </NeuInset>

        <div className="inline-flex items-center gap-1" style={{ background: '#FFFFFF', borderRadius: 12, padding: 3, boxShadow: NEU.outSm }}>
          <Segment on={view === 'all'} onClick={() => setView('all')} count={stats.total}>All listings</Segment>
          <Segment on={view === 'premium'} onClick={() => setView('premium')} count={stats.premium}>Premium</Segment>
        </div>

        <div style={{ width: 170 }}>
          <GSelect value={statusFilter} onChange={v => setStatusFilter(v)} options={STATUS_OPTIONS} size="sm" aria-label="Filter by status" />
        </div>
        <div style={{ width: 150 }}>
          <GSelect value={roleFilter} onChange={v => setRoleFilter(v)} options={ROLE_FILTER_OPTIONS} size="sm" aria-label="Filter by role" />
        </div>

        <SoftButton icon={RefreshCw} onClick={() => void load()} busy={loading}>Reload</SoftButton>
        <div className="flex-1" />
        <GoldAction icon={Plus} onClick={() => setEditor({ listing: null, key: Date.now() })}>New premium listing</GoldAction>
      </div>

      {error && <p style={{ fontFamily: OUTFIT, fontSize: 13, color: RED }}>{error}</p>}

      {editor && (
        <PremiumEditor
          key={editor.key}
          listing={editor.listing}
          onClose={() => setEditor(null)}
          onSaved={() => void load()}
        />
      )}

      {rows === null ? (
        <div className="py-10 flex justify-center"><Loader /></div>
      ) : shown.length === 0 ? (
        <div className="flex items-center gap-3" style={{ padding: '28px 8px' }}>
          <SearchX size={20} strokeWidth={1.5} style={{ color: NEU.inkSoft }} aria-hidden />
          <p style={{ fontFamily: OUTFIT, fontSize: 14, color: NEU.inkSoft }}>
            {view === 'premium' && !filtered && !search ? 'No premium listings yet.' : 'No listings match.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shown.map(l => (
            <ListingCard
              key={l.id}
              listing={l}
              onChanged={() => void load()}
              onEdit={() => setEditor({ listing: l, key: Date.now() })}
            />
          ))}
          {rows.length >= LIMIT && (
            <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, paddingLeft: 24 }}>Showing the newest {LIMIT}. Search to narrow.</p>
          )}
        </div>
      )}
    </section>
  );
}

type JobsSub = 'listings' | 'applications';

/** Job Board, in two sub-tabs (prompt 51): Listings (the view above, unchanged) and Applications
 *  (Gavelling Ambassador applications). ?jobs=applications opens Applications; written back with replaceUrlInPlace. */
export default function JobBoardTab({ fresh = 0, onCountsChanged }: { fresh?: number; onCountsChanged?: () => void }) {
  const [sub, setSub] = useState<JobsSub>('listings');
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('jobs') === 'applications') void Promise.resolve().then(() => setSub('applications'));
  }, []);
  const pick = (k: JobsSub) => {
    setSub(k);
    const u = new URL(window.location.href);
    if (k === 'applications') u.searchParams.set('jobs', 'applications'); else u.searchParams.delete('jobs');
    replaceUrlInPlace(u.pathname + u.search + u.hash);
  };
  return (
    <>
      <SubTabs<JobsSub>
        label="Job Board sections"
        tabs={[{ key: 'listings', label: 'Listings' }, { key: 'applications', label: 'Applications', count: fresh }]}
        value={sub}
        onChange={pick}
      />
      {sub === 'listings' ? <JobListings /> : <AmbassadorApplicationsPanel onCountsChanged={onCountsChanged ?? (() => {})} />}
    </>
  );
}
