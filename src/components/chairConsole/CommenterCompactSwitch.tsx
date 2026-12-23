'use client';

// ─────────────────────────────────────────────────────────────────────────────
// src/components/chairConsole/CommenterCompactSwitch.tsx
//
// THE COMMENTER'S SMALL-WINDOW VIEW (owner, 20 Dec 2026). A Commenter is often a second
// browser window beside the Moderator's on the same laptop, or a phone, and does not need the
// console twice: below COMPACT_MAX_PX of window width a real Commenter sees ONLY the comment
// dock (the floor speaker and the speeches before it, scrolling), with nothing on top. Wider,
// or for anyone else, the full console renders unchanged. Presentation only: the dock's notes,
// POIs and ratings write exactly as before, and nothing here touches the committee.
// ─────────────────────────────────────────────────────────────────────────────

import { useSyncExternalStore, type ReactNode } from 'react';

export const COMPACT_MAX_PX = 899;
const QUERY = `(max-width: ${COMPACT_MAX_PX}px)`;

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const narrowNow = () => window.matchMedia(QUERY).matches;

export function useNarrowWindow(): boolean {
  return useSyncExternalStore(subscribe, narrowNow, () => false);
}

export default function CommenterCompactSwitch({ enabled, compact, children }: {
  /** A real Commenter (another chair's name holds the gavel), room not ended. */
  enabled: boolean;
  /** The compact view: the dock in its `compact` mode. */
  compact: ReactNode;
  children: ReactNode;
}) {
  const narrow = useNarrowWindow();
  if (!enabled || !narrow) return <>{children}</>;
  return (
    <div
      className="fixed inset-0 flex flex-col"
      style={{
        backgroundColor: '#EDE7D8',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {compact}
    </div>
  );
}
