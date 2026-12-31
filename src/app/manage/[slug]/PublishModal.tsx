'use client';

// PublishModal — "Publish Your Conference?" (moved out of the dashboard in
// prompt 106, unchanged in behaviour). Mounted by the manage header's Publish
// button, Settings' switch and the Share step. Without a logo it asks for one
// first (components/LogoToPublish, 29 Dec 2026). It
// writes is_public true and status 'public' as a verified write (exactly one
// row) and pings IndexNow. Dates to be decided do not block it (12 Oct 2026).

import { useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import LogoToPublish from '@/components/LogoToPublish';
import { uploadConferenceAsset } from '@/lib/conferenceAssets';
import { useManage } from './manageContext';
import { useAuth } from '@/components/AuthProvider';
import { ensureRealName, openNameGateOnRefusal } from '@/lib/requireName';

export default function PublishModal({
  conference,
  onClose,
  onPublished,
}: {
  conference: { id: string; slug: string; full_name: string; dates_tbd: boolean; start_date: string | null; logo_url?: string | null };
  onClose: () => void;
  onPublished: () => void;
}) {
  const { user } = useAuth();
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const { refreshConferenceQuiet } = useManage();
  const [logo, setLogo] = useState(conference.logo_url ?? '');
  const [uploading, setUploading] = useState(false);

  // Uploads the logo and puts it on the page, a counted write like every other logo save.
  async function handleLogo(file: File) {
    if (uploading) return;
    setUploading(true);
    setPublishError('');
    try {
      const client = await getFreshAuthedClient();
      if (!client) { setPublishError('Your session has expired. Please refresh the page and sign in again.'); return; }
      const res = await uploadConferenceAsset(client, 'logos', conference.id, file);
      if (res.error || !res.url) { setPublishError(res.error || "Couldn't upload the logo. Try another one."); return; }
      const { data, error } = await client.from('conferences').update({ logo_url: res.url }).eq('id', conference.id).select('id');
      if (error || !data || data.length !== 1) { setPublishError(friendlyError(error, "Couldn't save the logo. Please try again.")); return; }
      setLogo(res.url);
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
    <LogoToPublish
      logoUrl={logo}
      uploading={uploading}
      error={publishError}
      onPick={(f) => { void handleLogo(f); }}
      onPrivate={onClose}
      privateLabel="Keep it private for now"
      onPublish={() => { void handlePublish(); }}
      publishing={publishing}
      onClose={onClose}
    >
      It goes on gavelling.com and people can apply.
    </LogoToPublish>
  );
}
