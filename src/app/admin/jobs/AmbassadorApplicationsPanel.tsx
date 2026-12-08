'use client';

// Job Board > Applications (prompt 51, artboard AdminJobApps of https://claude.ai/artifact/JVN4Pn6HMHaV3NhADrpXMS).
// Every Gavelling Ambassador application: admin_ambassador_applications(null) read once (and again after a
// write); tiles, chips, search and list are worked out here. Review on a new application walks the new ones
// (oldest first) in AmbassadorReviewPopup. Platform admins only, enforced by the function.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { OUTFIT } from '@/components/neu';
import {
  fetchAdminAmbassadorApplications, fetchAmbassadorProgram, type AdminAmbassadorApplication, type AmbassadorStatus,
} from '@/lib/ambassadorProgram';
import { CvAvatar } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { BTN, CARD, FilterRow, INK, INK_SOFT, LINE, StatRow, StatTile, errText, shortDate } from '../reviewKit';
import AmbassadorReviewPopup, { AMB_STATUS } from './AmbassadorReviewPopup';

type Filter = AmbassadorStatus | 'all';

const GRID = '44px 1.3fr 1.3fr 1.6fr 1fr .6fr 1fr 110px';

/** "2026-12" → "December 2026". */
function roundWordOf(round: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(round);
  if (!m) return round;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function AmbassadorApplicationsPanel({ onCountsChanged }: { onCountsChanged: () => void }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<AdminAmbassadorApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roundWord, setRoundWord] = useState(roundWordOf('2026-12'));
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  /** The open application, and the new ones (ids, oldest first) when walking them. */
  const [review, setReview] = useState<{ id: string; queue: string[] | null } | null>(null);

  const read = useCallback(async (): Promise<AdminAmbassadorApplication[] | null> => {
    try {
      return await fetchAdminAmbassadorApplications(null);
    } catch (e) {
      setError(errText(e));
      return null;
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void Promise.resolve().then(() => read()).then((list) => { if (alive && list) { setRows(list); setError(null); } });
    void fetchAmbassadorProgram().then((p) => { if (alive) setRoundWord(roundWordOf(p.round)); });
    return () => { alive = false; };
  }, [userId, read]);

  const all = useMemo(() => rows ?? [], [rows]);
  const count = (s: AmbassadorStatus) => all.filter((x) => x.status === s).length;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((x) => (filter === 'all' || x.status === filter) && (!needle || [x.name, x.answers.country, x.answers.city, x.answers.school]
      .some((v) => (v ?? '').toLowerCase().includes(needle))));
  }, [all, filter, q]);

  const newIds = useCallback((list: AdminAmbassadorApplication[]) => list
    .filter((x) => x.status === 'submitted')
    .sort((a, b) => Date.parse(a.created_at ?? '') - Date.parse(b.created_at ?? ''))
    .map((x) => x.id), []);

  const onAfter = useCallback(async (move: boolean): Promise<boolean> => {
    const fresh = await read();
    const list = fresh ?? all;
    onCountsChanged();
    const cur = review;
    let next: string | null = null;
    if (move && cur?.queue) {
      const at = cur.queue.indexOf(cur.id);
      next = cur.queue.slice(at + 1).find((id) => list.some((x) => x.id === id && x.status === 'submitted')) ?? null;
    }
    setRows(list);
    if (next && cur?.queue) { setReview({ id: next, queue: cur.queue }); return true; }
    // Not walking, or the last one: stay open on the new status.
    if (cur?.queue && move) setReview({ id: cur.id, queue: null });
    return false;
  }, [all, read, review, onCountsChanged]);

  if (!rows) {
    return error
      ? <p style={{ fontFamily: OUTFIT, fontSize: 13, color: '#8B2020' }}>Could not load the applications: {error}</p>
      : <div className="flex justify-center" style={{ padding: '48px 0' }}><Loader size={32} /></div>;
  }

  const current = review ? all.find((x) => x.id === review.id) ?? null : null;
  const queuePos = review?.queue && current ? { pos: review.queue.indexOf(current.id) + 1, total: review.queue.length } : null;

  return (
    <div style={{ fontFamily: OUTFIT, color: INK }}>
      <StatRow>
        <StatTile value={count('submitted')} word="new" line={`Round of ${roundWord}`} />
        <StatTile value={count('shortlisted')} word="shortlisted" line="Email them by hand" />
        <StatTile value={count('accepted')} word="accepted" line="All time" />
        <StatTile value={count('declined')} word="turned down" line="All time" />
      </StatRow>

      <FilterRow<Filter>
        chips={[
          { key: 'submitted', label: 'New', count: count('submitted') },
          { key: 'shortlisted', label: 'Shortlisted', count: count('shortlisted') },
          { key: 'accepted', label: 'Accepted', count: count('accepted') },
          { key: 'declined', label: 'Turned down', count: count('declined') },
          { key: 'all', label: 'All', count: all.length },
        ]}
        value={filter}
        onChange={setFilter}
        q={q}
        onQ={setQ}
        placeholder="Search name, country or school"
      />

      <div style={{ ...CARD, overflow: 'hidden' }}>
        <div className="hidden md:grid" style={{ gridTemplateColumns: GRID, gap: 14, padding: '12px 20px', fontSize: 12, fontWeight: 700, color: INK_SOFT }}>
          <span /><span>Name</span><span>Based in</span><span>School or university</span><span>MUN CV</span><span>Sent</span><span>Sorted as</span><span />
        </div>
        {shown.length === 0 ? (
          <p style={{ margin: 0, padding: '18px 20px', fontSize: 13, color: INK_SOFT, borderTop: `1px solid ${LINE}` }}>
            {all.length === 0 ? 'No applications yet.' : 'Nothing matches.'}
          </p>
        ) : shown.map((x) => {
          const st = AMB_STATUS[x.status];
          const name = x.name || 'Someone';
          const n = x.cv_snapshot.length;
          return (
            <div key={x.id} className="grid items-center" style={{ gridTemplateColumns: GRID, gap: 14, padding: '14px 20px', borderTop: `1px solid ${LINE}` }}>
              <CvAvatar userId={x.user_id || null} name={name} url={x.avatar_url} size={40} />
              <div style={{ fontWeight: 600, fontSize: 14, overflowWrap: 'anywhere' }}>{name}</div>
              <div style={{ fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>{[x.answers.city, x.answers.country].filter(Boolean).join(', ')}</div>
              <div style={{ fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>{[x.answers.school, x.answers.year].filter(Boolean).join(', ')}</div>
              <div style={{ fontSize: 13 }}>{n} {n === 1 ? 'conference' : 'conferences'}</div>
              <div style={{ fontSize: 13, color: INK_SOFT }}>{shortDate(x.created_at)}</div>
              <div style={{ fontSize: 13, fontWeight: st.weight, color: st.color }}>{st.word}</div>
              <button
                type="button"
                onClick={() => setReview({ id: x.id, queue: x.status === 'submitted' ? newIds(all) : null })}
                className="focus:outline-none focus-visible:ring-2"
                style={{ ...BTN, height: 36 }}
              >
                Review
              </button>
            </div>
          );
        })}
      </div>

      {current && (
        <AmbassadorReviewPopup
          app={current}
          roundWord={roundWord}
          queue={queuePos}
          onClose={() => setReview(null)}
          onAfter={onAfter}
        />
      )}
    </div>
  );
}
