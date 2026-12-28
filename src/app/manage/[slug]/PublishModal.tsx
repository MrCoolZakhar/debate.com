'use client';

// PublishModal — "Publish Your Conference?" (moved out of the dashboard in
// prompt 106, unchanged in behaviour). Mounted by the manage header's Publish
// button, Settings' switch and the Share step. Without the conference's own
// picture it asks for one first (components/PictureToPublish, 29 Dec 2026). It
// writes is_public true and status 'public' as a verified write (exactly one
// row) and pings IndexNow. Dates to be decided do not block it (12 Oct 2026).

import { useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import PictureToPublish from '@/components/PictureToPublish';
import { uploadConferenceAsset } from '@/lib/conferenceAssets';
import { useManage } from './layout';
import { useAuth } from '@/components/AuthProvider';
import { ensureRealName, openNameGateOnRefusal } from '@/lib/requireName';

export default function PublishModal({
  conference,
  onClose,
  onPublished,
}: {
  conference: { id: string; slug: string; full_name: string; dates_tbd: boolean; start_date: string | null; banner_url?: string | null };
  onClose: () => void;
  onPublished: () => void;
}) {
  const { user } = useAuth();
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const { refreshConferenceQuiet } = useManage();
  const [picture, setPicture] = useState(conference.banner_url ?? '');
  const [uploading, setUploading] = useState(false);

  // Uploads the picture and puts it on the page, a counted write like every other banner save.
  async function handlePicture(file: File) {
    if (uploading) return;
    setUploading(true);
    setPublishError('');
    try {
      const client = await getFreshAuthedClient();
      if (!client) { setPublishError('Your session has expired. Please refresh the page and sign in again.'); return; }
      const res = await uploadConferenceAsset(client, 'banners', conference.id, file);
      if (res.error || !res.url) { setPublishError(res.error || "Couldn't upload the picture. Try another one."); return; }
      const { data, error } = await client.from('conferences').update({ banner_url: res.url }).eq('id', conference.id).select('id');
      if (error || !data || data.length !== 1) { setPublishError(friendlyError(error, "Couldn't save the picture. Please try again.")); return; }
      setPicture(res.url);
      void refreshConferenceQuiet();
    } finally {
      setUploading(false);
    }
  }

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
    <PictureToPublish
      bannerUrl={picture}
      uploading={uploading}
      error={publishError}
      onPick={(f) => { void handlePicture(f); }}
      onPrivate={onClose}
      privateLabel="Keep it private for now"
      onPublish={() => { void handlePublish(); }}
      publishing={publishing}
      onClose={onClose}
    >
      It goes on gavelling.com and people can apply.
    </PictureToPublish>
  );
}
