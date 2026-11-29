'use client';

// ─────────────────────────────────────────────────────────────────────────────
// CommenterGavelSwitch: how a Commenter takes the gavel (chair console, option 4 of R5Switch,
// drawn on R6CommB; owner's pick, Nov 2026). It sits at the top right of a Commenter's top bar
// where the Moderator has the session code: one white capsule with the Moderator's initials
// avatar (a small gavel badge on it), their name and "is moderating", then a forest
// "Take over" button joined to the capsule's edge.
//
// Kept in its own file on purpose: the owner may swap it for another option on R5Switch.
// Presentational only: `onTake` is the chair page's existing take-the-gavel action
// (handleSetHeadChair(myChairName), which claims the gavel for this device). No writes here.
//
// While the Moderator is OFFLINE, the first press asks in place (29 Nov 2026, the Philippines
// conference): taking the gavel from a laptop that is offline throws away whatever it has not
// sent yet. The sub line says so and the button reads "Take over anyway" for 6 seconds; a
// second press takes it.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { useT } from '@/contexts/LanguageContext';

const OUTFIT = "var(--font-brand), sans-serif";

function GavelGlyph({ size = 9 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m14 13-7.5 7.5a2.1 2.1 0 0 1-3-3L11 10" />
      <path d="m16 16 6-6M8 8l6-6M9 7l8 8M21 11l-8-8" />
    </svg>
  );
}

/** Two letters for the avatar: the first letters of the first two words, else the first two. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const raw = words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] ?? '').slice(0, 2);
  return raw.toUpperCase() || '?';
}

export default function CommenterGavelSwitch({ holderName, holderOffline, heldElsewhere, onTake }: {
  /** Who holds the gavel now (already resolved by the page). */
  holderName: string | null;
  /** The holder left the presence channel more than 20 s ago. */
  holderOffline: boolean;
  /** THIS chair's own name holds it, but on another device. */
  heldElsewhere: boolean;
  /** The existing take-the-gavel action. */
  onTake: () => void;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const id = setTimeout(() => setConfirming(false), 6000);
    return () => clearTimeout(id);
  }, [confirming]);
  const asking = confirming && holderOffline && !heldElsewhere;
  const name = holderName ?? t('gavel_nobody');
  const sub = heldElsewhere ? t('cc_elsewhere') : asking ? t('cc_takeover_confirm') : holderOffline ? t('cc_is_offline') : t('cc_is_moderating');
  const label = heldElsewhere ? t('gavel_use_this_device') : asking ? t('cc_takeover_anyway') : t('cc_take_over');
  const press = () => {
    if (holderOffline && !heldElsewhere && !confirming) { setConfirming(true); return; }
    setConfirming(false);
    onTake();
  };
  return (
    <div
      className="shrink-0 flex items-stretch overflow-hidden"
      style={{
        height: 36,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        border: '1px solid rgba(27,56,40,0.12)',
        boxShadow: '0 1px 2px rgba(27,56,40,0.06), 0 6px 14px rgba(27,56,40,0.08)',
        fontFamily: OUTFIT,
      }}
    >
      <span className="flex items-center" style={{ gap: 9, padding: '0 12px 0 8px' }}>
        <span
          aria-hidden
          className="relative shrink-0 rounded-full flex items-center justify-center"
          style={{ width: 26, height: 26, backgroundColor: '#E4DCC8', color: '#1B3828', fontSize: 10.5, fontWeight: 800 }}
        >
          {holderName ? initials(holderName) : '?'}
          <span
            className="absolute rounded-full flex items-center justify-center"
            style={{ insetInlineEnd: -3, bottom: -3, width: 14, height: 14, backgroundColor: '#1B3828', color: '#EED98A', boxShadow: '0 0 0 2px #FFFFFF' }}
          >
            <GavelGlyph />
          </span>
        </span>
        <span className="flex flex-col min-w-0" style={{ lineHeight: 1.15 }}>
          <span className="[overflow-wrap:anywhere]" style={{ fontSize: 12.5, fontWeight: 800, color: '#1C1410' }}>{name}</span>
          <span style={{ fontSize: 11, fontWeight: 500, color: '#6A5A4A' }}>{sub}</span>
        </span>
      </span>
      <button
        type="button"
        onClick={press}
        className="shrink-0 transition-[background-color] duration-150 hover:bg-[#24503A] active:bg-[#16301F] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#EED98A]"
        style={{ padding: '0 14px', border: 'none', borderInlineStart: '1px solid rgba(27,56,40,0.12)', backgroundColor: '#1B3828', color: '#EED98A', fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap' }}
      >
        {label}
      </button>
    </div>
  );
}
