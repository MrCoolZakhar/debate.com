'use client';

import { useEffect, useRef, useState } from 'react';
import { formatCountdown, msToNextDoor } from '@/lib/advent';

/** "Next door in HH:MM:SS", ticking once a second, paused while the tab is hidden. onZero runs when a
 *  door unlocks (06:00 UTC), so the dialog can read today's door again without closing. Shared by
 *  AdventDialog and CompetitiveDoorCard (game 8 closes at the same 06:00 UTC). */
export default function DoorCountdown({ prefix, onZero }: { prefix: string; onZero?: () => void }) {
  const [ms, setMs] = useState(() => msToNextDoor(Date.now()));
  const zeroRef = useRef(onZero);
  useEffect(() => { zeroRef.current = onZero; });
  useEffect(() => {
    let last = msToNextDoor(Date.now());
    const tick = () => {
      if (document.hidden) return;
      const next = msToNextDoor(Date.now());
      // The count wrapped round: a door has just unlocked.
      if (next > last + 1000) zeroRef.current?.();
      last = next;
      setMs(next);
    };
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{prefix}{formatCountdown(ms)}</span>;
}
