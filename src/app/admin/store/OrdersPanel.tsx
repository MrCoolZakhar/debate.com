'use client';

// Store > Orders (prompt 51, artboard Main of https://claude.ai/artifact/JVN4Pn6HMHaV3NhADrpXMS).
// Every Instagram order, past ones included: admin_social_orders(null) read once (and again after a write);
// the tiles, chips, search and list are worked out here. Review on a waiting order walks the waiting
// queue (oldest first) in OrderReviewPopup. Platform admins only, enforced by the function.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { OUTFIT } from '@/components/neu';
import { notifyOk } from '@/lib/appNotify';
import { fetchAdminSocialOrders, type AdminSocialOrder, type SocialStatus } from '@/lib/marketing';
import {
  AMBER, BTN, BTN2, CARD, FilterRow, FOREST, INK, INK_SOFT, InstagramGlyph, LINE, StatRow, StatTile, errText, shortDate,
} from '../reviewKit';
import OrderReviewPopup, { paidText } from './OrderReviewPopup';

type Filter = SocialStatus | 'all';

const STATUS_WORD: Record<SocialStatus, { word: string; color: string }> = {
  ordered: { word: 'Waiting', color: AMBER },
  in_progress: { word: 'In progress', color: INK },
  posted: { word: 'Posted', color: FOREST },
  cancelled: { word: 'Cancelled, given back', color: INK_SOFT },
};

const GRID = '28px 1.4fr 1.2fr 1fr .6fr 1fr 110px';
const DAY = 86_400_000;

function ageDays(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / DAY)) : 0;
}

export default function OrdersPanel({ onCountsChanged }: { onCountsChanged: () => void }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<AdminSocialOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  /** The open order, and the waiting queue (ids, oldest first) when walking it. */
  const [review, setReview] = useState<{ id: string; queue: string[] | null } | null>(null);

  const read = useCallback(async (): Promise<AdminSocialOrder[] | null> => {
    try {
      const list = await fetchAdminSocialOrders(null);
      return [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    } catch (e) {
      setError(errText(e));
      return null;
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void Promise.resolve().then(() => read()).then((list) => { if (alive && list) { setRows(list); setError(null); } });
    return () => { alive = false; };
  }, [userId, read]);

  const all = useMemo(() => rows ?? [], [rows]);
  const count = (s: SocialStatus) => all.filter((o) => o.status === s).length;
  const waiting = all.filter((o) => o.status === 'ordered');
  const oldest = waiting.reduce((m, o) => Math.max(m, ageDays(o.created_at)), 0);
  const waitingLine = waiting.length === 0 ? 'Nothing waiting' : oldest === 0 ? 'Oldest is from today' : `Oldest is ${oldest} ${oldest === 1 ? 'day' : 'days'} old`;
  const refunded = all.some((o) => o.status === 'cancelled' && o.refundable);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((o) => (filter === 'all' || o.status === filter) && (!needle || [o.conference, o.acronym, o.requested_by_name, o.contact_email]
      .some((v) => (v ?? '').toLowerCase().includes(needle))));
  }, [all, filter, q]);

  /** The waiting queue, oldest first. */
  const queueIds = useCallback((list: AdminSocialOrder[]) => list
    .filter((o) => o.status === 'ordered')
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((o) => o.id), []);

  function open(o: AdminSocialOrder) {
    setReview({ id: o.id, queue: o.status === 'ordered' ? queueIds(all) : null });
  }

  const onAfter = useCallback(async (kind: 'write' | 'skip'): Promise<boolean> => {
    let list = all;
    if (kind === 'write') {
      const fresh = await read();
      if (fresh) list = fresh;
      onCountsChanged();
    }
    const cur = review;
    let next: string | null = null;
    if (cur?.queue) {
      const at = cur.queue.indexOf(cur.id);
      next = cur.queue.slice(at + 1).find((id) => list.some((o) => o.id === id && o.status === 'ordered')) ?? null;
      if (!next) notifyOk('All caught up');
    }
    setRows(list);
    if (next && cur?.queue) { setReview({ id: next, queue: cur.queue }); return true; }
    return false;
  }, [all, read, review, onCountsChanged]);

  if (!rows) {
    return error
      ? <p style={{ fontFamily: OUTFIT, fontSize: 13, color: '#8B2020' }}>Could not load the orders: {error}</p>
      : <div className="flex justify-center" style={{ padding: '48px 0' }}><Loader size={32} /></div>;
  }

  const current = review ? all.find((o) => o.id === review.id) ?? null : null;
  const queuePos = review?.queue && current ? { pos: review.queue.indexOf(current.id) + 1, total: review.queue.length } : null;

  return (
    <div style={{ fontFamily: OUTFIT, color: INK }}>
      <StatRow>
        <StatTile value={waiting.length} word="waiting" line={waitingLine} />
        <StatTile value={count('in_progress')} word="in progress" line="Accepted, not posted yet" />
        <StatTile value={count('posted')} word="posted" line="All time" />
        <StatTile value={count('cancelled')} word="cancelled" line={refunded ? 'Credits given back' : 'All time'} />
      </StatRow>

      <FilterRow<Filter>
        chips={[
          { key: 'ordered', label: 'Waiting', count: waiting.length },
          { key: 'in_progress', label: 'In progress', count: count('in_progress') },
          { key: 'posted', label: 'Posted', count: count('posted') },
          { key: 'cancelled', label: 'Cancelled', count: count('cancelled') },
          { key: 'all', label: 'All', count: all.length },
        ]}
        value={filter}
        onChange={setFilter}
        q={q}
        onQ={setQ}
        placeholder="Search conference, organiser or email"
      />

      <div style={{ ...CARD, overflow: 'hidden' }}>
        <div className="hidden md:grid" style={{ gridTemplateColumns: GRID, gap: 14, padding: '12px 20px', fontSize: 12, fontWeight: 700, color: INK_SOFT }}>
          <span /><span>Conference</span><span>Package</span><span>Paid</span><span>Ordered</span><span>Status</span><span />
        </div>
        {shown.length === 0 ? (
          <p style={{ margin: 0, padding: '18px 20px', fontSize: 13, color: INK_SOFT, borderTop: `1px solid ${LINE}` }}>
            {all.length === 0 ? 'No Instagram orders yet.' : 'Nothing matches.'}
          </p>
        ) : shown.map((o) => {
          const st = STATUS_WORD[o.status];
          const isWaiting = o.status === 'ordered';
          return (
            <div key={o.id} className="grid items-center" style={{ gridTemplateColumns: GRID, gap: 14, padding: '14px 20px', borderTop: `1px solid ${LINE}` }}>
              <span style={{ color: INK, display: 'inline-flex' }}><InstagramGlyph /></span>
              <div style={{ fontWeight: 600, fontSize: 14, overflowWrap: 'anywhere' }}>{o.acronym || o.conference}</div>
              <div style={{ fontSize: 14, overflowWrap: 'anywhere' }}>
                {o.label}{o.items_text ? <span style={{ color: INK_SOFT }}>, {o.items_text}</span> : null}
              </div>
              <div style={{ fontSize: 13, color: INK_SOFT }}>{paidText(o)}</div>
              <div style={{ fontSize: 13, color: INK_SOFT }}>{shortDate(o.created_at)}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: st.color }}>{st.word}</div>
              <button
                type="button"
                onClick={() => open(o)}
                className="focus:outline-none focus-visible:ring-2"
                style={{ ...(isWaiting ? BTN : BTN2), height: 36 }}
              >
                {isWaiting ? 'Review' : 'Open'}
              </button>
            </div>
          );
        })}
      </div>

      {waiting.length > 0 && (
        <div className="flex items-center gap-3 flex-wrap mt-[18px]">
          <button
            type="button"
            onClick={() => { const ids = queueIds(all); if (ids[0]) setReview({ id: ids[0], queue: ids }); }}
            className="focus:outline-none focus-visible:ring-2"
            style={BTN}
          >
            Review the {waiting.length} waiting, one by one
          </button>
          <span style={{ fontSize: 13, color: INK_SOFT }}>Opens the first one; Accept or Cancel moves you to the next</span>
        </div>
      )}

      {current && (
        <OrderReviewPopup
          order={current}
          queue={queuePos}
          onClose={() => setReview(null)}
          onAfter={onAfter}
        />
      )}
    </div>
  );
}
