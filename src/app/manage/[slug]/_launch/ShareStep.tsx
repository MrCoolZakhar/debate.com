'use client';

/**
 * Launch track, step 4: Share Your Conference Link. Renders the BODY of the
 * step card (the shell draws the title and the footer button): the link pill
 * and three things to share, each a live preview drawn from the conference.
 *   Delegate badge  1080 x 1080 PNG (../sharePictures.tsx, also in the Share pop-up)
 *   WhatsApp        copies the message and opens wa.me in a new tab
 *   QR poster       A4 portrait 1240 x 1754 PNG (the same file)
 * Any action calls onShared() once it has worked.
 */

import { useState } from 'react';
import { Copy, Download, MessageCircle, Link2, Lock } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import PublishModal from '@/app/manage/[slug]/PublishModal';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { checkPublishReady } from '@/lib/publishReadiness';
import { notifyOk, notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import type { LaunchData } from './launchTypes';
import { BadgeThumb, PICTURE_CSS, PosterThumb, Thumb, WaThumb, useSharePictures } from '../sharePictures';

export const SHARE_CSS = `${PICTURE_CSS}
.lt-sh-lnk{display:flex;align-items:center;gap:8px;max-width:560px;background:#EDE7D8;box-shadow:var(--lt-inSm);border-radius:12px;padding:6px 6px 6px 12px;font-size:13px;font-weight:600;color:#1C1410}
.lt-sh-lnk>svg{width:15px;height:15px;color:#1B3828;flex:none}
.lt-sh-lnk>span{min-width:0;overflow-wrap:anywhere}
.lt-sh-lnk .lt-go{margin-left:auto;height:30px;font-size:12px;padding:0 12px;border-radius:9px}
.lt-sh-lnk .lt-go svg{width:13px;height:13px}
.lt-sh-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;max-width:760px;margin-top:14px}
@media (max-width:699px){.lt-sh-row{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;margin:14px -20px 0;padding:4px 20px 14px}.lt-sh-row::-webkit-scrollbar{display:none}.lt-sh-th{flex:none;scroll-snap-align:center}}
`;

// ── The step ──────────────────────────────────────────────────────────────

/**
 * A page that is not public (a draft) has nothing to share yet: one card with
 * Publish, which is the manage header's own Publish (the same banner check,
 * then PublishModal, which makes the one verified write). Nothing here copies,
 * downloads or stamps the step.
 */
function PrivateCard({ conference }: { conference: LaunchData['conference'] }) {
  const { refreshConferenceQuiet } = useManage();
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);

  const publish = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired. Please sign in again.', 'publish'); return; }
      const ready = await checkPublishReady(client, conference.id, conference);
      if (ready.error) { notifyErr(friendlyError(ready.error, 'Could not check your conference. Try again in a moment.'), 'publish'); return; }
      if (ready.sentence) { notifyErr(ready.sentence, 'publish'); return; }
      setOpen(true);
    } finally { setChecking(false); }
  };

  return (
    <div>
      <div className="lt-stat" style={{ maxWidth: 560, marginBottom: 16 }}>
        <Lock size={16} strokeWidth={1.5} color="#B6871F" aria-hidden />
        <span><b>Your page is private.</b> Publish it so people can open the link.</span>
      </div>
      <button type="button" className="lt-go" onClick={() => void publish()} disabled={checking}>
        {checking ? 'Checking' : 'Publish'}
      </button>
      {open && (
        <PublishModal
          conference={conference}
          onClose={() => setOpen(false)}
          onPublished={() => { void refreshConferenceQuiet().then(() => setOpen(false)); }}
        />
      )}
    </div>
  );
}

export function ShareStep({ data, onShared }: { data: LaunchData; onShared: () => void }) {
  const c = data.conference;
  const { facts, busy, makePicture } = useSharePictures(c, data.publicUrl, onShared);

  const intro = `Applications for ${c.full_name} are open! ${facts.dates}${facts.place ? `, ${facts.place}` : ''}`;
  const message = `${intro}. Apply here: ${data.publicUrl}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(data.publicUrl);
      notifyOk('Link copied', 'launch-share');
      onShared();
    } catch (err) { notifyErr(friendlyError(err, 'Could not copy the link'), 'launch-share'); }
  };

  const shareWhatsApp = async () => {
    // Opened inside the click, before any await, so the pop-up blocker lets it through.
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(message);
      notifyOk('Message copied', 'launch-share');
    } catch { /* the message is already in WhatsApp */ }
    onShared();
  };

  if (!c.is_public) return <PrivateCard conference={c} />;

  return (
    <div>
      <div className="lt-sh-lnk">
        <Link2 aria-hidden strokeWidth={1.5} />
        <span>{facts.url}</span>
        <button type="button" className="lt-go" onClick={copyLink}><Copy aria-hidden strokeWidth={1.5} />Copy</button>
      </div>
      <div className="lt-sh-row">
        <Thumb w={340} label="Delegate badge" icon={<Download aria-hidden />} onClick={() => makePicture('badge')} disabled={busy === 'badge'}>
          <BadgeThumb f={facts} />
        </Thumb>
        <Thumb w={340} label="WhatsApp message" icon={<MessageCircle aria-hidden />} onClick={shareWhatsApp}>
          <WaThumb f={facts} intro={intro} />
        </Thumb>
        <Thumb w={240} label="QR poster" icon={<Download aria-hidden />} onClick={() => makePicture('qr')} disabled={busy === 'qr'}>
          <PosterThumb f={facts} />
        </Thumb>
      </div>
    </div>
  );
}
