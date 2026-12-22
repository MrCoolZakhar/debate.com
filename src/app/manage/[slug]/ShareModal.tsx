'use client';

// Share, from the gold button in the console's top bar and on the dashboard
// (22 Dec 2026). The link first, then a story caption. Copying the link of a
// public conference counts as sharing it (the launch track's Share step).

import { useState } from 'react';
import { Check, Copy, Camera, MessageCircle, X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import CrispButton from '@/components/CrispButton';
import { useScrollLock } from '@/hooks/useScrollLock';
import { notifyErr } from '@/lib/appNotify';
import { markOrganiserVisit } from '@/lib/organiserVisits';
import { useConferencePublicUrl } from '@/components/conferences/ShareConferenceLink';

const FONT = 'var(--font-brand), sans-serif';
const INK = '#1C1410';
const SOFT = '#5C5248';

export default function ShareModal({ conference, onClose }: {
  conference: { id: string; slug: string; full_name: string; acronym: string; is_public: boolean };
  onClose: () => void;
}) {
  useScrollLock(true);
  const url = useConferencePublicUrl(conference);
  const caption = `Applications for ${conference.full_name} are open!\nApply here: ${url}`;
  const [copied, setCopied] = useState<'link' | 'story' | null>(null);

  const counted = () => { if (conference.is_public) void markOrganiserVisit(conference.id, 'share'); };
  const copy = async (what: 'link' | 'story') => {
    try {
      await navigator.clipboard.writeText(what === 'link' ? url : caption);
      setCopied(what);
      window.setTimeout(() => setCopied(c => (c === what ? null : c)), 2000);
      counted();
    } catch {
      notifyErr('Could not copy it. Select the text and copy it yourself.', 'share-copy');
    }
  };

  return (
    <GrowDialog
      onClose={onClose}
      ariaLabel="Share your conference"
      backdropStyle={{ backgroundColor: 'rgba(28,20,16,0.45)' }}
      panelClassName="relative w-full max-w-[480px]"
      panelStyle={{ background: '#FFFFFF', borderRadius: 24, padding: 26, maxHeight: '92%', overflowY: 'auto', fontFamily: FONT, color: INK, boxShadow: '0 30px 70px -20px rgba(28,20,16,0.5)' }}
    >
      {close => (
        <>
          <button type="button" onClick={close} aria-label="Close"
            className="absolute inline-flex items-center justify-center rounded-full border-0 bg-transparent transition-colors hover:bg-[#F3EEE2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
            style={{ top: 16, insetInlineEnd: 16, width: 40, height: 40, color: INK, cursor: 'pointer' }}>
            <X size={20} />
          </button>
          <h2 style={{ margin: 0, paddingInlineEnd: 44, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.15 }}>Share Your Conference</h2>
          <p style={{ margin: '6px 0 18px', fontSize: 15, lineHeight: 1.5, color: SOFT }}>Anyone who opens the link can apply.</p>

          <p className="[overflow-wrap:anywhere]" style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 700, lineHeight: 1.35 }}>{url.replace(/^https?:\/\//, '')}</p>
          <div className="flex flex-wrap gap-2.5">
            <CrispButton size={46} onClick={() => { void copy('link'); }}>
              {copied === 'link' ? <Check size={18} /> : <Copy size={18} />}{copied === 'link' ? 'Copied' : 'Copy link'}
            </CrispButton>
            <CrispButton size={46} tone="line" external href={`https://wa.me/?text=${encodeURIComponent(caption)}`} onClick={counted}>
              <MessageCircle size={18} />WhatsApp
            </CrispButton>
          </div>

          <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid rgba(28,20,16,0.10)' }}>
            <h3 className="flex items-center gap-2" style={{ margin: 0, fontSize: 17, fontWeight: 800 }}><Camera size={19} strokeWidth={1.9} />For your story</h3>
            <p className="[overflow-wrap:anywhere]" style={{ margin: '8px 0 12px', fontSize: 14.5, lineHeight: 1.5, color: SOFT, whiteSpace: 'pre-line' }}>{caption}</p>
            <CrispButton size={42} tone="line" onClick={() => { void copy('story'); }}>
              {copied === 'story' ? <Check size={17} /> : <Copy size={17} />}{copied === 'story' ? 'Copied' : 'Copy caption'}
            </CrispButton>
          </div>
        </>
      )}
    </GrowDialog>
  );
}
