'use client';

// Publishing needs the conference's own picture (Peter, 29 Dec 2026: "if they click publish
// without a picture, it will ask them to upload one with a note that random pics will get the
// conference deleted, so recommend to just go private"). One pop-up for every Publish: the last
// step of the creation wizard and the organiser tools (PublishModal). It asks for the picture,
// and once there is one the same card shows it beside the Publish button.

import { useRef, type ReactNode } from 'react';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import { GavelIcon } from '@/components/GavelIcon';
import { hasOwnPicture } from '@/lib/publishReadiness';

export default function PictureToPublish({
  bannerUrl, uploading, error, onPick, onPrivate, privateLabel, onPublish, publishing, onClose, children,
}: {
  bannerUrl: string | null | undefined;
  uploading: boolean;
  error: string;
  onPick: (file: File) => void;
  /** The way out we recommend when there is no picture. */
  onPrivate: () => void;
  privateLabel: string;
  onPublish: () => void;
  publishing: boolean;
  onClose: () => void;
  /** Said once there is a picture. */
  children?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const ready = hasOwnPicture(bannerUrl);
  const busy = uploading || publishing;
  return (
    <PopupCard
      title={ready ? 'Publish Your Conference?' : 'Add a Picture to Publish'}
      onClose={() => { if (!busy) onClose(); }}
      closeOnEscape={!busy}
      footer={ready ? (
        <>
          <CrispButton tone="line" disabled={busy} onClick={() => input.current?.click()}>{uploading ? 'Uploading' : 'Change picture'}</CrispButton>
          <CrispButton tone="forest" disabled={busy} onClick={onPublish}>{publishing ? 'Publishing' : 'Publish now'}</CrispButton>
        </>
      ) : (
        <>
          <CrispButton tone="line" disabled={busy} onClick={() => input.current?.click()}>{uploading ? 'Uploading' : 'Upload a picture'}</CrispButton>
          <CrispButton tone="forest" disabled={busy} onClick={onPrivate}>{privateLabel}</CrispButton>
        </>
      )}
    >
      <input
        ref={input} type="file" accept="image/*" hidden aria-label="Picture of your conference"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }}
      />
      {ready ? (
        <>
          <span role="img" aria-label="Your picture" style={{ display: 'block', height: 168, borderRadius: POPUP_INNER_RADIUS, background: `#1B3828 center / cover no-repeat url(${JSON.stringify(bannerUrl)})` }} />
          <div style={{ padding: '12px 6px 6px', fontSize: 15.5, lineHeight: 1.5, color: '#3A2E24' }}>{children}</div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '2px 6px 8px' }}>
          <GavelIcon name="frame" size={92} />
          <div style={{ fontSize: 15.5, lineHeight: 1.5, color: '#3A2E24' }}>
            <p style={{ margin: 0 }}>Use a real one, like your venue, your team or last year&apos;s conference. <b style={{ color: '#8B2020' }}>Conferences with random pictures get deleted.</b></p>
            <p style={{ margin: '8px 0 0' }}>If you don&apos;t have one yet, keep it private and publish it later.</p>
          </div>
        </div>
      )}
      {error && <p role="alert" style={{ margin: 0, padding: '4px 6px 6px', fontSize: 14.5, fontWeight: 600, color: '#8B2020' }}>{error}</p>}
    </PopupCard>
  );
}
