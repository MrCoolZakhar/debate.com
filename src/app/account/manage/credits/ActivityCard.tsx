'use client';

// Plan and Credits: Activity (prompt 16). The my_credit_activity history in one
// table (the server writes each "What happened" sentence, gift lines included),
// filtered by Everything / Added / Spent / Gifts, 50 rows at a time with Show
// more. The 30-day chart is gone. A purchase, a code or a gift moves the
// balance; the history is read again with it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { useCredits } from '@/hooks/useCredits';
import { friendlyError } from '@/lib/friendlyError';
import { OUTFIT, T, W } from '../../accountUi';
import { CardHead, RaisedCard, DEEP_GOLD, FOREST_MID, INK, INK_SOFT, IVORY, RULE } from '../../accountShell';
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

  const th: React.CSSProperties = { padding: '12px 16px', fontWeight: W.section, fontSize: T.caption, color: DEEP_GOLD, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap' };

  return (
    <RaisedCard aria-labelledby="gv-activity-title">
      <CardHead title={<span id="gv-activity-title">Activity</span>} />
      <div className="mb-4">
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
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>Nothing here yet</p>
      ) : (
        <>
          {/* Phones: two lines per entry, nothing off screen. */}
          <ul className="sm:hidden rounded-[16px]" style={{ listStyle: 'none', margin: 0, padding: 0, border: `1px solid ${RULE}`, backgroundColor: '#FFFFFF', fontFamily: OUTFIT, fontSize: T.body, color: INK }}>
            {visible.map((r, i) => (
              <li key={`${r.at}-${i}`} style={{ padding: '12px 16px', borderTop: i === 0 ? 'none' : '1px solid rgba(221,212,192,0.6)' }}>
                <p style={{ margin: 0, lineHeight: 1.45, overflowWrap: 'anywhere' }}>{r.action}</p>
                <div className="flex items-baseline justify-between gap-3" style={{ marginTop: 4 }}>
                  <span style={{ color: INK_SOFT, fontVariantNumeric: 'tabular-nums', fontSize: T.caption }}>{formatDay(r.at)}</span>
                  <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontWeight: W.section, color: deltaColor(r.delta) }}>{signed(r.delta)}</span>
                </div>
              </li>
            ))}
            {loading && rows.length > 0 && <li style={{ padding: '12px 16px', color: INK_SOFT, borderTop: '1px solid rgba(221,212,192,0.6)' }}>Loading more</li>}
          </ul>
          <div className="hidden sm:block overflow-x-auto rounded-[16px]" style={{ border: `1px solid ${RULE}`, backgroundColor: '#FFFFFF' }}>
            <table className="w-full" style={{ borderCollapse: 'collapse', fontFamily: OUTFIT, fontSize: T.body, color: INK, minWidth: 420 }}>
              <thead>
                <tr style={{ backgroundColor: IVORY, borderBottom: `1px solid ${RULE}` }}>
                  <th scope="col" className="text-left" style={th}>Date</th>
                  <th scope="col" className="text-left" style={{ ...th, whiteSpace: 'normal' }}>What happened</th>
                  <th scope="col" className="text-right" style={th}>Credits</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r, i) => (
                  <tr key={`${r.at}-${i}`} style={{ borderTop: i === 0 ? 'none' : '1px solid rgba(221,212,192,0.6)' }}>
                    <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', color: INK_SOFT, verticalAlign: 'top', fontVariantNumeric: 'tabular-nums' }}>{formatDay(r.at)}</td>
                    <td style={{ padding: '12px 16px', lineHeight: 1.45 }}>{r.action}</td>
                    <td className="text-right" style={{ padding: '12px 16px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontWeight: W.section, color: deltaColor(r.delta), verticalAlign: 'top' }}>
                      {signed(r.delta)}
                    </td>
                  </tr>
                ))}
                {loading && rows.length > 0 && <tr><td colSpan={3} style={{ padding: '12px 16px', color: INK_SOFT }}>Loading more</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {canLoadMore && filtered.length >= PAGE && (
        <div className="mt-4">
          <button type="button" className="gv-acct-btn2" onClick={loadMore} disabled={loading}>Show more</button>
        </div>
      )}
    </RaisedCard>
  );
}
