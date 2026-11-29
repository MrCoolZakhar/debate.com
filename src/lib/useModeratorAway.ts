'use client';

// "The chair is reconnecting" on a delegate's phone (29 Nov 2026, the Philippines conference).
//
// When the Moderator's laptop drops off the network, everything it does waits on that laptop
// (parked, src/lib/writeStatus.ts) and reaches the phones only when it is back. To a delegate
// that looked like the timer stopping or the list losing names. This hook lets the phone say
// why: it LISTENS to the chairs' presence channel (`chair-presence-<committee id>`, the one the
// chair page tracks itself on, keyed by chair name) without ever tracking itself, so it adds
// no row anywhere, writes nothing and never appears in the join page's list of chairs.
//
// Away = the Moderator's name was seen on the channel at least once since this page opened
// and has now been missing for AWAY_AFTER_MS (the same 20 s grace as the chair page's
// "holder looks offline"). A Moderator never seen (an old link without a chair name) never
// reads as away. Only meaningful while this phone's own connection is live; the caller
// combines it with its own ConnectionPill state.

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

const AWAY_AFTER_MS = 20_000;
const CHECK_MS = 5_000;

export function useModeratorAway(committeeId: string | null | undefined, moderatorName: string | null | undefined, enabled: boolean): boolean {
  // Which (room, Moderator) is away, so a new room or a new Moderator starts clear without a
  // state reset inside the effect.
  const [awayKey, setAwayKey] = useState<string | null>(null);
  const key = committeeId && moderatorName ? `${committeeId}|${moderatorName}` : null;
  const lastSeenRef = useRef<number | null>(null);
  const presentRef = useRef(false);

  useEffect(() => {
    lastSeenRef.current = null;
    presentRef.current = false;
    if (!enabled || !committeeId || !moderatorName || !key) return;
    const name = moderatorName;
    const channel = supabase.channel(`chair-presence-${committeeId}`);
    const read = () => {
      const state = channel.presenceState() as Record<string, unknown[]>;
      const here = Object.prototype.hasOwnProperty.call(state, name) && (state[name]?.length ?? 0) > 0;
      presentRef.current = here;
      if (here) { lastSeenRef.current = Date.now(); setAwayKey(null); }
    };
    channel.on('presence', { event: 'sync' }, read);
    channel.on('presence', { event: 'join' }, read);
    channel.on('presence', { event: 'leave' }, read);
    channel.subscribe();
    const id = setInterval(() => {
      if (presentRef.current) { lastSeenRef.current = Date.now(); setAwayKey(null); return; }
      const last = lastSeenRef.current;
      setAwayKey(last !== null && Date.now() - last > AWAY_AFTER_MS ? key : null);
    }, CHECK_MS);
    return () => { clearInterval(id); void supabase.removeChannel(channel); };
  }, [committeeId, moderatorName, enabled, key]);

  return enabled && !!key && awayKey === key;
}
