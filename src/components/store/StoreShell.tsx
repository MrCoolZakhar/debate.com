'use client';

// ── The Store's root (prompt 15) ─────────────────────────────────────────────
// The Store layout's root div (same classes, overflow-x CLIP so the sticky
// StoreBar keeps sticking). While the running or previewed sale is Motion to
// Gift it adds gv-xmas and mounts the Christmas styles; every other sale, and
// no sale, draws exactly as before.

import type { ReactNode } from 'react';
import { ChristmasStoreStyles, useChristmasStore } from './christmasStore';

export default function StoreShell({ children }: { children: ReactNode }) {
  const xmas = useChristmasStore();
  return (
    // overflow-x CLIP, never hidden: hidden would make this a scroll container
    // and the sticky StoreBar would stop sticking.
    <div className={`gv-s min-h-screen flex flex-col${xmas ? ' gv-xmas' : ''}`} style={{ overflowX: 'clip' }}>
      {xmas && <ChristmasStoreStyles />}
      {children}
    </div>
  );
}
