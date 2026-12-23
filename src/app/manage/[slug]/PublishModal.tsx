'use client';

// PublishModal — "Publish Your Conference?" (moved out of the dashboard in
// prompt 106, unchanged in behaviour). Mounted by the manage header's Publish
// button and by the dashboard checklist's "Publish your conference" row. It
// writes is_public true and status 'public' as a verified write (exactly one
// row) and pings IndexNow. Dates to be decided do not block it (12 Oct 2026).

import { useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import PopupCard from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import { useAuth } from '@/components/AuthProvider';
import { ensureRealName, openNameGateOnRefusal } from '@/lib/requireName';

const RED = '#A8442F';

export default function PublishModal({
  conference,
  onClose,
  onPublished,
}: {
  conference: { id: string; slug: string; full_name: string; dates_tbd: boolean; start_date: string | null };
  onClose: () => void;
  onPublished: () => void;
}) {
  const { user } = useAuth();
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');

  // Dates to be decided no longer block publishing (owner, 12 Oct 2026):
  // Explore lists such a conference under "Dates to Be Decided". Until the
  // CHECK conferences_tbd_not_public is dropped (scratch-tbd-public.sql) the
  // write is refused and friendlyError shows CONSTRAINT_MESSAGES' sentence.

  async function handlePublish() {
    setPublishing(true);
    setPublishError('');
    const supabase = await getFreshAuthedClient();
    if (!supabase) {
      setPublishing(false);
      setPublishError('Your session has expired. Please refresh the page and sign in again.');
      return;
    }
    // The publisher needs a real first and last name. This pop-up closes first,
    // so the name pop-up never sits on top of it.
    if (user && !(await ensureRealName(supabase, user.id, 'publish'))) { onClose(); return; }
    const { data, error } = await supabase
      .from('conferences')
      .update({ is_public: true, status: 'public' })
      .eq('id', conference.id)
      .select('id');
    if (error || !data || data.length !== 1) {
      if (user && openNameGateOnRefusal(error, supabase, user.id, 'publish')) { onClose(); return; }
      setPublishing(false);
      setPublishError(error
        ? friendlyError(error, "Couldn't publish your conference. Please try again.")
        : "Couldn't publish your conference. Please refresh and try again.");
      return;
    }
    // Fire-and-forget: ping search engines (IndexNow) so the newly public
    // conference page gets crawled right away.
    void fetch('/api/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: conference.slug }),
    }).catch(() => {});
    setPublishing(false);
    onPublished();
  }

  return (
    <PopupCard
      title="Publish Your Conference?"
      onClose={onClose}
      footer={(
        <>
          <CrispButton tone="line" onClick={onClose}>Cancel</CrispButton>
          <CrispButton tone="forest" onClick={() => { void handlePublish(); }} disabled={publishing}>
            {publishing ? 'Publishing…' : 'Publish now'}
          </CrispButton>
        </>
      )}
    >
      <p style={{ margin: 0, padding: '0 6px 8px', fontSize: 14.5, lineHeight: 1.55, color: '#5A5046' }}>
        Your conference will appear publicly on gavelling.com/conferences/explore and delegates will be able to apply
      </p>
      {publishError && (
        <p role="alert" style={{ margin: 0, padding: '0 6px 8px', fontSize: 14, color: RED }}>{publishError}</p>
      )}
    </PopupCard>
  );
}
