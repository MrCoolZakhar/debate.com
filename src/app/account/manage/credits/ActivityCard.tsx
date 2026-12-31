'use client';

// Plan and Credits: Activity. The my_credit_activity history (the server writes
// each sentence, gift lines included), filtered by Everything / Added / Spent /
// Gifts, 50 rows at a time with Show more. A picture says what kind of thing
// happened (Peter, 29 Dec 2026). A purchase, a code or a gift moves the
// balance; the history is read again with it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { useCredits } from '@/hooks/useCredits';
import { friendlyError } from '@/lib/friendlyError';
import CrispButton from '@/components/CrispButton';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import { OUTFIT, T } from '../../accountUi';
import { RaisedCard, FOREST_MID, INK, INK_SOFT } from '../../accountShell';
import { ManageTabs } from '../manageTabs';

interface ActivityRow { at: string; action: string; delta: number; kind: string }
type Filter = 'all' | 'added' | 'spent' | 'gifts';

const PAGE = 50;
const FETCH = 500;

function formatDay(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

function signed(delta: number): string {
  if (delta < 0) return `−${Math.abs(delta)}`;
  if (delta > 0) return `+${delta}`;
  return '0';
}

const KIND_ICON: Record<string, GavelIconName> = { gift: 'gift', pool: 'badges', refund: 'receipt', purchase: 'coins', promo: 'coins', grant: 'coins' };
/** What a line was about: a guide and an application share the kind "use". */
const iconOf = (r: ActivityRow): GavelIconName => KIND_ICON[r.kind] ?? (r.action.startsWith('Unlocked a guide') ? 'books' : 'ticket');

const deltaColor = (d: number) => (d > 0 ? FOREST_MID : d < 0 ? INK : INK_SOFT);

export default function ActivityCard() {
  const { user } = useAuth();
  const { balance } = useCredits();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [fetched, setFetched] = useState(0);
  const [limit, setLimit] = useState(FETCH);
  const [shown, setShown] = useState(PAGE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(async (n: number) => {
    if (!user) return;
    setLoading(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) throw new Error('signed out');
      const { data, error } = await client.rpc('my_credit_activity', { p_limit: n });
      if (error) throw error;
      setRows(((data as ActivityRow[] | null) ?? []).map((r) => ({ ...r, delta: Number(r.delta) || 0 })));
      setFetched(n);
      setLoadError('');
    } catch (err) {
      setLoadError(friendlyError(err, 'Could not read your credit history. Refresh the page to try again.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void load(limit); }, [load, limit]);

  // A purchase, a code or a gift moves the balance: read the history again.
  const seenBalance = useRef<number | null>(null);
  useEffect(() => {
    if (balance === null) return;
    if (seenBalance.current === null) { seenBalance.current = balance; return; }
    if (seenBalance.current === balance) return;
    seenBalance.current = balance;
    void load(limit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [balance]);

  const filtered = useMemo(() => rows.filter((r) => (
    filter === 'all' ? true : filter === 'added' ? r.delta > 0 : filter === 'spent' ? r.delta < 0 : r.kind === 'gift'
  )), [rows, filter]);
  const counts = useMemo(() => ({
    all: rows.length,
    added: rows.filter((r) => r.delta > 0).length,
    spent: rows.filter((r) => r.delta < 0).length,
    gifts: rows.filter((r) => r.kind === 'gift').length,
  }), [rows]);

  const visible = filtered.slice(0, shown);
  const canLoadMore = shown < filtered.length || (rows.length >= fetched && rows.length > 0);

  function loadMore() {
    if (shown < filtered.length) { setShown((s) => s + PAGE); return; }
    setShown((s) => s + PAGE);
    setLimit((l) => l + FETCH);
  }

  return (
    <RaisedCard aria-labelledby="gv-activity-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <h2 id="gv-activity-title" className="gv-pc-h">Activity</h2>
        <ManageTabs
          label="Show"
          value={filter}
          onChange={(k) => { setFilter(k); setShown(PAGE); }}
          tabs={[
            { key: 'all', label: 'Everything', count: counts.all },
            { key: 'added', label: 'Added', count: counts.added },
            { key: 'spent', label: 'Spent', count: counts.spent },
            { key: 'gifts', label: 'Gifts', count: counts.gifts },
          ]}
        />
      </div>

      {loadError && <p role="alert" style={{ margin: '0 0 12px', fontFamily: OUTFIT, fontSize: T.body, color: '#C13515' }}>{loadError}</p>}

      {!loading && filtered.length === 0 && !loadError ? (
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 16, color: INK_SOFT }}>Nothing here yet</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontFamily: OUTFIT, color: INK }}>
          {visible.map((r, i) => (
            <li key={`${r.at}-${i}`} className="flex items-center gap-3.5 sm:gap-4 py-2.5">
              <GavelIcon name={iconOf(r)} size={46} />
              <span className="min-w-0 flex-1">
                <span style={{ display: 'block', fontSize: 16, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{r.action}</span>
                <span style={{ display: 'block', marginTop: 2, fontSize: 14, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{formatDay(r.at)}</span>
              </span>
              <span style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.03em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: deltaColor(r.delta) }}>
                {signed(r.delta)}<span className="sr-only">{Math.abs(r.delta) === 1 ? ' credit' : ' credits'}</span>
              </span>
            </li>
          ))}
          {loading && rows.length > 0 && <li style={{ padding: '10px 0', fontSize: T.body, color: INK_SOFT }}>Loading more</li>}
        </ul>
      )}

      {canLoadMore && filtered.length >= PAGE && (
        <div className="mt-4">
          <CrispButton tone="line" onClick={loadMore} disabled={loading}>Show more</CrispButton>
        </div>
      )}
    </RaisedCard>
  );
}
