'use client';

// Publishing needs the conference's logo (Peter, 29 Dec 2026; the database refuses it without).
// Without one we ask for it, say that random pictures get a conference deleted, and recommend
// keeping it private. One pop-up for every Publish: the last step of the creation wizard and the
// organiser tools (PublishModal). Once there is a logo the same card shows it with Publish.

import { useRef, type ReactNode } from 'react';
import PopupCard from '@/components/PopupCard';
import { LogoDisc } from '@/components/LogoDisc';
import CrispButton from '@/components/CrispButton';
import { GavelIcon } from '@/components/GavelIcon';
import { hasLogo } from '@/lib/publishReadiness';

export default function LogoToPublish({
  logoUrl, uploading, error, onPick, onPrivate, privateLabel, onPublish, publishing, onClose, children,
}: {
  logoUrl: string | null | undefined;
  uploading: boolean;
  error: string;
  onPick: (file: File) => void;
  /** The way out we recommend when there is no logo. */
  onPrivate: () => void;
  privateLabel: string;
  onPublish: () => void;
  publishing: boolean;
  onClose: () => void;
  /** Said once there is a logo. */
  children?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const ready = hasLogo(logoUrl);
  const busy = uploading || publishing;
  return (
    <PopupCard
      title={ready ? 'Publish Your Conference?' : 'Add a Logo to Publish'}
      onClose={() => { if (!busy) onClose(); }}
      closeOnEscape={!busy}
      footer={ready ? (
        <>
          <CrispButton tone="line" disabled={busy} onClick={() => input.current?.click()}>{uploading ? 'Uploading' : 'Change logo'}</CrispButton>
          <CrispButton tone="forest" disabled={busy} onClick={onPublish}>{publishing ? 'Publishing' : 'Publish now'}</CrispButton>
        </>
      ) : (
        <>
          <CrispButton tone="line" disabled={busy} onClick={() => input.current?.click()}>{uploading ? 'Uploading' : 'Upload a logo'}</CrispButton>
          <CrispButton tone="forest" disabled={busy} onClick={onPrivate}>{privateLabel}</CrispButton>
        </>
      )}
    >
      <input
        ref={input} type="file" accept="image/*" hidden aria-label="Logo of your conference"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPick(f); }}
      />
      {ready ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '4px 6px 10px' }}>
          <LogoDisc src={logoUrl ?? null} size={96} alt="Your logo" />
          <div style={{ fontSize: 15.5, lineHeight: 1.5, color: '#3A2E24' }}>{children}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '2px 6px 8px' }}>
          <GavelIcon name="seal" size={92} />
          <div style={{ fontSize: 15.5, lineHeight: 1.5, color: '#3A2E24' }}>
            <p style={{ margin: 0 }}>It stands beside your name everywhere on Gavelling. <b style={{ color: '#8B2020' }}>Conferences with random pictures get deleted.</b></p>
            <p style={{ margin: '8px 0 0' }}>If you don&apos;t have one yet, keep it private and publish it later.</p>
          </div>
        </div>
      )}
      {error && <p role="alert" style={{ margin: 0, padding: '4px 6px 6px', fontSize: 14.5, fontWeight: 600, color: '#8B2020' }}>{error}</p>}
    </PopupCard>
  );
}
