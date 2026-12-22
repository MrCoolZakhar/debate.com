'use client';

// The Press Desk's "Crisis updates": the published updates of this conference's crisis committees, newest first, read only, so the
// press can refer to them (owner, 14 Dec 2026: press has nothing else to do with a crisis). Data: press_crisis_updates
// (docs/crisis/sql/066), which answers an empty list for anyone the Press Desk would not let in. Draws nothing while it loads or
// when there is nothing to show.

import { useEffect, useState } from 'react';
import { Copy, Newspaper } from 'lucide-react';
import { OUTFIT } from '@/components/neu';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { CARD_SHADOW, INK, INK_SOFT } from './pressKit';

interface CrisisUpdate {
  id: string;
  title: string;
  body: string;
  source: string | null;
  image_url: string | null;
  published_at: string;
  crisis_name: string;
  committees: string[];
}

function dayLine(iso: string): string {
  try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}

/** What "Copy reference" puts on the clipboard: enough to cite the update. */
function referenceText(u: CrisisUpdate): string {
  const committees = u.committees.length > 0 ? ` (${u.committees.join(', ')})` : '';
  const from = u.source ? `${u.source}, ` : '';
  return `${u.title}\n${from}${u.crisis_name}${committees}, published ${dayLine(u.published_at)}`;
}

export default function PressCrisisUpdates({ conferenceId, userId }: { conferenceId: string; userId: string | null }) {
  const [items, setItems] = useState<CrisisUpdate[]>([]);

  // Keyed on the user id, never the token. Read when the desk opens and every 60 s while the tab is visible; a failed read keeps what is shown.
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const read = async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const res = await client.rpc('press_crisis_updates', { p_conference: conferenceId });
        if (alive && !res.error && Array.isArray(res.data)) setItems(res.data as CrisisUpdate[]);
      } catch { /* the section stays out */ }
    };
    void read();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void read(); }, 60_000);
    return () => { alive = false; window.clearInterval(t); };
  }, [conferenceId, userId]);

  if (items.length === 0) return null;

  const copy = async (u: CrisisUpdate) => {
    try {
      await navigator.clipboard.writeText(referenceText(u));
      notifyOk('Reference copied', 'press-crisis-copy');
    } catch {
      notifyErr('Could not copy that. Select the text and copy it instead.', 'press-crisis-copy');
    }
  };

  return (
    <section className="rounded-[20px] p-5 sm:p-6" style={{ backgroundColor: '#FFFFFF', boxShadow: CARD_SHADOW }} aria-label="Crisis updates">
      <div className="flex items-center gap-2">
        <Newspaper size={20} strokeWidth={1.5} aria-hidden style={{ color: INK }} />
        <h2 style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, color: INK, margin: 0 }}>Crisis updates</h2>
      </div>
      <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK_SOFT, margin: '4px 0 0 0' }}>What the crisis committees have published so far, to refer to in your releases</p>
      <ul className="mt-4 flex flex-col gap-3 overflow-y-auto" style={{ maxHeight: 560, listStyle: 'none', padding: 0, margin: '16px 0 0 0' }}>
        {items.map((u) => (
          <li key={u.id} className="rounded-[14px] p-4" style={{ border: '1px solid color-mix(in srgb, var(--gv-main) 12%, transparent)' }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: INK, margin: 0 }}>{u.title}</p>
                <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 13, color: INK_SOFT, margin: '2px 0 0 0' }}>
                  {u.source ? `${u.source}, ` : ''}{u.crisis_name}{u.committees.length > 0 ? `, ${u.committees.join(', ')}` : ''}, {dayLine(u.published_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { void copy(u); }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-accent)]"
                style={{ minHeight: 38, fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: 'var(--gv-main)', border: '1px solid color-mix(in srgb, var(--gv-main) 18%, transparent)', backgroundColor: '#FFFFFF' }}
              >
                <Copy size={15} strokeWidth={1.8} aria-hidden /> Copy reference
              </button>
            </div>
            {u.image_url && (
              // eslint-disable-next-line @next/next/no-img-element -- a crisis update picture in the public bucket
              <img src={u.image_url} alt="" referrerPolicy="no-referrer" style={{ width: '100%', maxWidth: 360, aspectRatio: '16 / 7', objectFit: 'cover', borderRadius: 10, marginTop: 10 }} />
            )}
            <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14.5, lineHeight: 1.5, color: INK, margin: '10px 0 0 0', whiteSpace: 'pre-wrap' }}>{u.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
