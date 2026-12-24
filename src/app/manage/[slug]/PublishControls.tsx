'use client';

// PublishControls — the conference's status and Publish / Unpublish, in the
// manage header (prompt 106; they used to sit on the dashboard). It says "Public"
// or "Draft" in words, with the big button beside it (23 Dec 2026):
//   Publish    a banner (src/lib/publishReadiness.ts; the logo and committees are optional
//              since 4 Dec 2026; payments never block publishing, owner 12 Oct 2026),
//              then PublishModal
//   Unpublish  "Unpublish Your Conference?" first, then is_public false and
//              status 'private' as a verified write (exactly one row)
// Publishing is open to every organizer, as it is on the dashboard (the
// conferences update policy is is_conference_organizer). After either, the
// conference is re-read so the pill and the dashboard change together.

import { useRef, useState, type ReactNode } from 'react';
import { Globe2 } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import PopupCard from '@/components/PopupCard';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import type { Conference } from './layout';
import PublishModal from './PublishModal';
import { checkPublishReady } from '@/lib/publishReadiness';

const CSS = `
.gv-pc-when{font-size:14px;font-weight:600;color:#5C5248;white-space:nowrap}
.gv-pc-when b{color:#1C1410;font-weight:800}
`;

export default function PublishControls({ conference, onChanged, beside }: {
  conference: Conference;
  /** The phone menu: this button sits next to the main one, and the status goes under both. */
  beside?: ReactNode;
  /** Re-reads the conference quietly (the layout's refreshConferenceQuiet). */
  onChanged: () => Promise<void>;
}) {
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  const live = conference.is_public;
  // A new conference goes live by itself 3 days after it is made, once it has
  // a logo (publish_due_conferences, owner 20 Oct 2026).
  const goLive = (() => {
    if (live || !conference.auto_publish_at) return null;
    const at = new Date(conference.auto_publish_at);
    if (Number.isNaN(at.getTime())) return null;
    const hasLogo = !!conference.logo_url?.trim();
    const due = at.getTime() <= Date.now();
    const day = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    if (!hasLogo) {
      return {
        text: 'Add a logo to go live',
        title: due
          ? 'Your conference goes live automatically as soon as it has a logo.'
          : `Your conference goes live automatically on ${day} once it has a logo.`,
      };
    }
    return {
      text: due ? 'Going live shortly' : `Goes live ${day}`,
      title: 'Your conference goes live automatically. Publish now to go live sooner.',
    };
  })();

  const startPublish = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setChecking(true);
    try {
      const c = await getFreshAuthedClient();
      if (!c) { notifyErr('Your session has expired. Please sign in again.', 'publish'); return; }
      // A logo, a banner and a committee before anything goes public (owner, 22 Nov 2026).
      const ready = await checkPublishReady(c, conference.id, conference);
      if (ready.error) { notifyErr(friendlyError(ready.error, 'Could not check your conference. Try again in a moment.'), 'publish'); return; }
      if (ready.sentence) { notifyErr(ready.sentence, 'publish'); return; }
      setPublishing(true);
    } finally {
      busyRef.current = false; setChecking(false);
    }
  };

  const unpublish = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setErr('Your session has expired. Please sign in again.'); return; }
      const { data, error } = await c.from('conferences').update({ is_public: false, status: 'private' }).eq('id', conference.id).select('id');
      if (error || !data || data.length !== 1) {
        setErr(error ? friendlyError(error, "Couldn't unpublish your conference. Try again in a moment.") : "Couldn't unpublish your conference. Refresh and try again.");
        return;
      }
      await onChanged();
      setUnpublishing(false);
      notifyOk('Your conference is now a draft', 'publish');
    } finally {
      busyRef.current = false; setBusy(false);
    }
  };

  const status = <span className="gv-pc-when" title={goLive?.title}><b>{live ? 'Public' : 'Draft'}</b>{goLive ? <>, {goLive.text.replace(/^./, ch => ch.toLowerCase())}</> : null}</span>;
  const button = live
    ? <CrispButton size={beside ? 44 : 40} tone="line" onClick={() => { setErr(''); setUnpublishing(true); }}>Unpublish</CrispButton>
    : <CrispButton size={beside ? 44 : 46} disabled={checking} onClick={() => { void startPublish(); }}>{!beside && <Globe2 size={19} strokeWidth={2.2} aria-hidden />}{checking ? 'Checking' : 'Publish'}</CrispButton>;

  return (
    <span className={beside ? 'flex flex-col gap-2.5' : 'inline-flex items-center gap-3'}>
      <style>{CSS}</style>
      {beside ? <><span className="grid grid-cols-2 gap-2.5">{button}{beside}</span>{status}</> : <>{status}{button}</>}

      {publishing && (
        <PublishModal
          conference={conference}
          onClose={() => setPublishing(false)}
          onPublished={() => { void onChanged().then(() => setPublishing(false)); }}
        />
      )}
      {unpublishing && (
        <PopupCard
          title="Unpublish Your Conference?"
          width={440}
          onClose={() => { if (!busyRef.current) setUnpublishing(false); }}
          footer={
            <>
              <CrispButton tone="line" disabled={busy} onClick={() => { void unpublish(); }}>{busy ? 'Unpublishing' : 'Unpublish'}</CrispButton>
              <CrispButton tone="forest" disabled={busy} onClick={() => setUnpublishing(false)}>Keep it public</CrispButton>
            </>
          }
        >
          <p style={{ margin: 0, padding: '0 6px 6px', fontSize: 15, lineHeight: 1.55, color: '#1C1410' }}>
            It disappears from gavelling.com and nobody new can apply. Applications you already have stay as they are.
          </p>
          {err && <p role="alert" style={{ margin: 0, padding: '0 6px 6px', fontSize: 14, color: '#8B2020' }}>{err}</p>}
        </PopupCard>
      )}
    </span>
  );
}
