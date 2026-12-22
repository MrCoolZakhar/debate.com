'use client';
// Gavelling Crisis: no usable character, no sending (owner, 22 Dec 2026). A delegate who is waiting for a character, or whose
// character is dead, arrested or missing, can read and withdraw, but every composer is blanked out with these words until the
// crisis team assigns a new one. It follows the live member and character rows, so it lifts by itself.

import { Lock } from 'lucide-react';
import { CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';

export type LockStatus = 'waiting' | 'dead' | 'arrested' | 'missing';
export interface CharacterLock { status: LockStatus; note: string | null }

export const LOCK_TITLE = 'Locked';
export const LOCK_LINE = 'Wait for another character. The crisis team will assign it soon.';

/** The title and note saying what happened to a character who cannot act. */
export function inactiveBanner(status: LockStatus, note?: string | null): { title: string; note: string | null } {
  const title = status === 'arrested' ? 'Your character has been arrested'
    : status === 'dead' ? 'Your character has died'
      : status === 'missing' ? 'Your character is missing'
        : 'You have no character right now';
  return { title, note: note?.trim() || null };
}

/** Null while the delegate has a character who can act. */
export function useCharacterLock(): CharacterLock | null {
  const { characterId, core } = useCrisis();
  if (!characterId) return { status: 'waiting', note: null };
  const me = core.characters.find((c) => c.id === characterId);
  if (me && (me.status === 'dead' || me.status === 'arrested' || me.status === 'missing')) return { status: me.status, note: me.status_note?.trim() || null };
  return null;
}

/** The lock words. `compact` is the one-strip form used where a composer or a button would have been. */
export function LockedNotice({ lock, compact = false }: { lock: CharacterLock; compact?: boolean }) {
  const happened = lock.status === 'waiting' ? null : inactiveBanner(lock.status, lock.note);
  if (compact) {
    return (
      <div role="status" className="flex items-start" style={{ gap: 9, padding: '10px 12px', borderRadius: 12, background: CK.redWash, color: CK.red2, fontFamily: CK.font }}>
        <Lock size={18} strokeWidth={1.5} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
        <span style={{ fontSize: 13, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
          <b style={{ display: 'block', fontSize: 14, fontWeight: 800 }}>{LOCK_TITLE}</b>
          {LOCK_LINE}
        </span>
      </div>
    );
  }
  return (
    <div role="status" className="flex flex-col items-center text-center" style={{ gap: 8, maxWidth: 380, color: CK.red2, fontFamily: CK.font }}>
      <Lock size={44} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />
      <b style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.01em' }}>{LOCK_TITLE}</b>
      <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: CK.ink }}>{LOCK_LINE}</span>
      {happened && (
        <span style={{ fontSize: 13, lineHeight: 1.45, color: CK.inkSoft, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', marginTop: 4 }}>
          <b style={{ display: 'block', color: CK.red2 }}>{happened.title}</b>
          {happened.note}
        </span>
      )}
    </div>
  );
}
