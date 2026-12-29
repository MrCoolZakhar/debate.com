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
import { Copy, Download, MessageCircle, Link2 } from 'lucide-react';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import { useManage } from '@/app/manage/[slug]/manageContext';
import PublishModal from '@/app/manage/[slug]/PublishModal';
import { notifyOk, notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import type { LaunchData } from './launchTypes';
import { BadgeThumb, PICTURE_CSS, PosterThumb, Thumb, WaThumb, useSharePictures } from '../sharePictures';

export const SHARE_CSS = `${PICTURE_CSS}
.lt-sh-pv{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
.lt-sh-pv>span{flex:1 1 220px;font-size:16px;line-height:1.45;color:#5C5248}
.lt-sh-pv>span b{display:block;font-size:20px;font-weight:800;letter-spacing:-.02em;color:#1C1410}
.lt-sh-then{margin:22px 0 12px;font-size:18px;font-weight:800;letter-spacing:-.015em}
.lt-sh-get{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.lt-sh-get .lt-box{display:flex;flex-direction:column;align-items:center;text-align:center;font-size:14.5px;line-height:1.4;color:#5C5248}
.lt-sh-get b{margin:12px 0 2px;font-size:17px;font-weight:800;color:#1C1410}
@media (min-width:1101px) and (max-height:839px){.lt-sh-get .lt-box>img{width:68px!important;height:68px!important}.lt-sh-then{margin:16px 0 10px}.lt-sh-get b{margin-top:8px}}
@media (max-width:899px){.lt-sh-get{grid-template-columns:repeat(2,minmax(0,1fr))}}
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
const GET: { art: GavelIconName; t: string; s: string }[] = [
  { art: 'chain', t: 'Your link', s: 'For your bio and group chats' },
  { art: 'badge', t: 'Delegate badge', s: 'A picture delegates can post' },
  { art: 'bubble', t: 'WhatsApp message', s: 'Written for you, ready to send' },
  { art: 'scroll', t: 'QR poster', s: 'To print for your school' },
];

function PrivateCard({ conference }: { conference: LaunchData['conference'] }) {
  const { refreshConferenceQuiet } = useManage();
  const [open, setOpen] = useState(false);

  return (
    <div>
      <div className="lt-box lt-sh-pv">
        <GavelIcon name="padlock" size={76} />
        <span><b>Your page is private</b>Publish it so people can open the link.</span>
      <button type="button" className="lt-go big" onClick={() => setOpen(true)}>
        Publish
      </button>
      </div>
      <h3 className="lt-sh-then">Then You Can Share</h3>
      <div className="lt-sh-get">
        {GET.map(g => <div key={g.t} className="lt-box"><GavelIcon name={g.art} size={88} /><b>{g.t}</b><span>{g.s}</span></div>)}
      </div>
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
