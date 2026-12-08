'use client';

// Your purchases > Marketing: the conference's Instagram orders (my_social_orders; gift 14, 6 Dec 2026).
// Each: what was ordered, the pieces, the date, the status, and the message folded under "What you asked for".
// Read when the tab shows and after every purchase (refreshKey).

import { useEffect, useState } from 'react';
import { fetchMySocialOrders, SOCIAL_STATUS_WORDS, type SocialOrder } from '@/lib/marketing';
import { friendlyError } from '@/lib/friendlyError';
import { fmtDay } from './storeApi';
import { FOREST, INK_SOFT } from './storeKit';

export default function YourSocialOrders({ conferenceId, refreshKey }: { conferenceId: string; refreshKey: number }) {
  const [rows, setRows] = useState<{ key: string; items: SocialOrder[] } | null>(null);
  const [err, setErr] = useState('');
  const key = `${conferenceId}:${refreshKey}`;

  useEffect(() => {
    let cancelled = false;
    fetchMySocialOrders(conferenceId).then(
      (items) => { if (!cancelled) { setRows({ key, items }); setErr(''); } },
      (e) => { if (!cancelled) setErr(friendlyError(e, 'Could not read your Instagram orders.')); },
    );
    return () => { cancelled = true; };
  }, [conferenceId, key]);

  if (err) return <p className="gv-st-err" role="alert">{err}</p>;
  const items = rows?.items ?? null;
  if (items === null) return <p className="gv-st-quiet">Reading your Instagram orders</p>;
  if (items.length === 0) return <p className="gv-st-quiet">No Instagram orders yet</p>;
  return (
    <div className="gv-st-rows">
      {items.map((o) => (
        <div key={o.id} className="gv-st-row" style={{ flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, width: '100%', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <p className="gv-st-row-title">{o.label}</p>
              <p className="gv-st-row-sub">
                {[
                  o.items_text,
                  o.created_at ? fmtDay(o.created_at.slice(0, 10), true) : null,
                  o.credits > 0 ? `${o.credits} ${o.credits === 1 ? 'credit' : 'credits'}` : 'Included in your bundle',
                ].filter(Boolean).join(' · ')}
                {o.status === 'cancelled' ? ' · credits back' : ''}
              </p>
            </div>
            <span className="gv-st-status" style={{ color: o.status === 'cancelled' ? INK_SOFT : FOREST }}>{SOCIAL_STATUS_WORDS[o.status]}</span>
          </div>
          {o.status === 'cancelled' && o.cancel_reason ? (
            <p className="gv-st-row-sub" style={{ width: '100%', overflowWrap: 'anywhere' }}>Cancelled: {o.cancel_reason}</p>
          ) : null}
          {o.message ? (
            <details style={{ width: '100%' }}>
              <summary className="gv-st-link" style={{ cursor: 'pointer' }}>What you asked for</summary>
              <p className="gv-st-row-sub" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{o.message}</p>
            </details>
          ) : null}
        </div>
      ))}
    </div>
  );
}
