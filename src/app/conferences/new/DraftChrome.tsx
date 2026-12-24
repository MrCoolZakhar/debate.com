'use client';

/**
 * The small pieces the wizard draws around its server-side draft
 * (useConferenceDraft, 12 Oct 2026):
 *   DraftStatusCard  a saved draft that cannot be opened here yet (it belongs
 *                    to an account: sign in; another account's; unreadable)
 *   DraftSavedNote   the quiet "Saved" line, bottom left ("Saved on this
 *                    device" for a signed-out draft)
 *   DraftNotice      a one-line note above the wizard (reminders stopped,
 *                    a draft that was already created)
 */

import { Check, CloudOff, Loader2 } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import CrispButton from '@/components/CrispButton';
import { WIZARD_CARD } from './wizardMotion';
import { openAuth } from '@/lib/authModal';
import type { DraftStatus, SaveState } from './useConferenceDraft';

export function DraftStatusCard({
  status, maskedEmail, token, onStartFresh, onRetry,
}: {
  status: DraftStatus;
  maskedEmail: string | null;
  token: string | null;
  onStartFresh: () => void;
  onRetry: () => void;
}) {
  const title =
    status === 'needs_sign_in' ? 'Sign In to Continue'
    : status === 'not_yours' ? 'This Draft Is Not Yours'
    : 'We Could Not Open Your Draft';
  const body =
    status === 'needs_sign_in'
      ? `This draft is saved to an account${maskedEmail ? ` (${maskedEmail})` : ''}. Sign in to pick up where you left off.`
      : status === 'not_yours'
        ? 'It belongs to another Gavelling account. Sign in with that account to finish it, or start a new conference.'
        : 'Check your connection and try again. Nothing you saved is lost.';
  return (
    <div className="w-full flex justify-center" style={{ padding: '24px 0' }}>
      <div style={{ maxWidth: 460, width: '100%', ...WIZARD_CARD, padding: '28px 26px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 22, color: NEU.ink, margin: 0 }}>{title}</h1>
        <p style={{ fontFamily: OUTFIT, fontSize: 14, color: NEU.inkSoft, lineHeight: 1.55, marginTop: 8, overflowWrap: 'anywhere' }}>{body}</p>
        <div className="flex flex-col items-center gap-3" style={{ marginTop: 20 }}>
          {status === 'load_failed' ? (
            <CrispButton tone="forest" onClick={onRetry}>Try again</CrispButton>
          ) : (
            <CrispButton tone="forest" onClick={() => openAuth({ next: token ? `/conferences/new?draft=${token}` : '/conferences/new' })}>Sign in</CrispButton>
          )}
          {status !== 'needs_sign_in' && (
            <button type="button" onClick={onStartFresh} className="focus:outline-none" style={link}>
              Start a new conference
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const link: React.CSSProperties = {
  background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: OUTFIT,
  fontSize: 13.5, fontWeight: 700, color: NEU.forest, textDecoration: 'underline',
};

/** `onDevice`: a signed-out draft, kept in this browser until they sign in. */
export function DraftSavedNote({ state, error, onDevice }: { state: SaveState; error: string; onDevice?: boolean }) {
  if (state === 'idle' && !error) return null;
  const failed = state === 'error' || !!error;
  return (
    <div
      role="status"
      aria-live="polite"
      className="gv-draft-saved fixed left-1/2 -translate-x-1/2 top-[76px] lg:left-4 lg:translate-x-0 lg:top-auto lg:bottom-4 z-20 inline-flex items-center gap-1.5"
      style={{
        fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600,
        color: failed ? '#8B2020' : NEU.inkSoft, maxWidth: 'calc(100vw - 32px)',
        padding: '6px 11px', borderRadius: 10, backgroundColor: '#FFFFFF',
        boxShadow: '0 1px 2px rgba(60,44,20,.16)',
      }}
    >
      {failed ? <CloudOff size={13} /> : state === 'saving' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
      {error || (state === 'saving' ? 'Saving' : state === 'saved' ? (onDevice ? 'Saved on this device' : 'Saved') : 'Not saved yet. Trying again soon')}
    </div>
  );
}

export function DraftNotice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  if (!text) return null;
  return (
    <div className="w-full flex justify-center" style={{ marginBottom: 12 }}>
      <div
        role="status"
        className="inline-flex items-center gap-3"
        style={{ ...WIZARD_CARD, padding: '10px 14px', maxWidth: 560 }}
      >
        <Check size={16} style={{ color: NEU.forest, flexShrink: 0 }} />
        <span style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.ink, lineHeight: 1.5 }}>{text}</span>
        <button type="button" onClick={onDismiss} className="focus:outline-none" style={{ ...link, fontSize: 12.5 }}>
          OK
        </button>
      </div>
    </div>
  );
}
