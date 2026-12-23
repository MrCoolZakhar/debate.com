'use client';

// Gavelling staff → Data → Cancellations: who cancelled Unlimited in the last
// 30 days and why (admin_unlimited_cancellations, platform admins only).
//
// Quiet by default: when nothing happened it is ONE line. When something did it
// is a small card with the count, how many resumed, the top reasons and the
// latest notes, with a button to open the rest. Raw errors are fine here.

import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, NEU_GRADIENTS, OUTFIT, EASE, NeuCard } from '@/components/neu';
import { cancelReasonLabel } from '@/lib/subscriptionManage';
import { int, NUM, fmtDate } from './staffBits';

interface Cancellations {
  total: number;
  resumed: number;
  by_reason: { reason: string; count: number }[];
  recent: { plan: string | null; reasons: string[] | null; note: string | null; created_at: string; period_end: string | null; resumed_at: string | null }[];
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

export default function CancellationsCard() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [c, setC] = useState<Cancellations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (authLoading || !userId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const { data, error: e } = await supabase.rpc('admin_unlimited_cancellations', { p_days: 30 });
      if (!alive) return;
      if (e) { setError(e.message); return; }
      setC(data as Cancellations);
    })();
    return () => { alive = false; };
  }, [authLoading, userId]);

  if (error) return <QuietLine tone="#8B2020">Could not read cancellations: {error}</QuietLine>;
  if (!c) return <QuietLine>Reading cancellations</QuietLine>;
  if (c.total === 0) return <QuietLine>No one cancelled Unlimited in the last 30 days</QuietLine>;

  const allNotes = c.recent.filter(r => r.note && r.note.trim());
  const notes = allNotes.slice(0, expanded ? 10 : 3);
  const reasons = expanded ? c.by_reason : c.by_reason.slice(0, 3);
  const top = Math.max(1, ...c.by_reason.map(r => r.count));
  const hasMore = c.by_reason.length > 3 || allNotes.length > 3;

  return (
    <NeuCard style={{ padding: '16px 20px 18px' }}>
      <div className="flex items-baseline gap-x-6 gap-y-1 flex-wrap">
        <h2 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.01em' }}>Cancellations</h2>
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, ...NUM }}>
          <strong style={{ fontSize: 22, fontWeight: 900, color: NEU.ink }}>{int(c.total)}</strong> cancelled Unlimited in 30 days
        </p>
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, ...NUM }}>
          <strong style={{ fontSize: 22, fontWeight: 900, color: NEU.ink }}>{int(c.resumed)}</strong> resumed
        </p>
        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="focus:outline-none focus-visible:ring-2"
            style={{ marginInlineStart: 'auto', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest, textDecoration: 'underline' }}
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        )}
      </div>

      <div className="grid gap-x-8 gap-y-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', marginTop: 12 }}>
        <div>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft, marginBottom: 6 }}>Top reasons</p>
          {reasons.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Nobody gave a reason.</p>
          ) : (
            <div className="flex flex-col" style={{ gap: 7 }}>
              {reasons.map(r => (
                <div key={r.reason} className="flex items-center gap-2.5">
                  <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.ink, width: 170, flexShrink: 0, overflowWrap: 'anywhere' }}>{cancelReasonLabel(r.reason)}</span>
                  <span className="flex-1" style={{ minWidth: 40, height: 8, borderRadius: 999, backgroundColor: NEU.base, boxShadow: NEU.inSm }}>
                    <span style={{ display: 'block', height: '100%', borderRadius: 999, width: `max(${((r.count / top) * 100).toFixed(1)}%, 8px)`, background: `linear-gradient(90deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`, transition: `width 600ms ${EASE}` }} />
                  </span>
                  <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.ink, width: 32, textAlign: 'end', flexShrink: 0, ...NUM }}>{int(r.count)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.inkSoft, marginBottom: 6 }}>Latest notes</p>
          {notes.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>No notes.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notes.map((n, i) => (
                <li key={`${n.created_at}-${i}`} style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.ink, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                  <span style={{ color: NEU.inkSoft, fontWeight: 700 }}>{fmtDate(n.created_at)}{n.plan ? ` · ${n.plan.replace('unlimited_', '')}` : ''}{n.resumed_at ? ' · resumed' : ''}</span>
                  <br />
                  &ldquo;{n.note}&rdquo;
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </NeuCard>
  );
}
