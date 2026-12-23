'use client';

// The crest a delegate's own allocation shows in place of its flag.

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { effectiveSlotArt, parseGroups, type SlotArtSource } from '@/lib/slotGroups';
import type { ParticipantAllocation } from './types';

/** The seat's own crest or its group's crest (parliamentary committees),
 *  drawn in place of the flag. One read of the seat's slot row plus the
 *  committee's groups; see `src/lib/slotGroups.ts`. Pass null to skip. */
export function useSeatCrest(myAllocation: ParticipantAllocation | null): string | null {
  // Keyed by the seat it was loaded for, so a stale crest never shows on a
  // different allocation while the next read is in flight.
  const [seatLogoState, setSeatLogoState] = useState<{ key: string; url: string | null } | null>(null);
  const seatCcId = myAllocation?.conference_committee_id ?? null;
  const seatCode = myAllocation?.country_code ?? null;
  const seatKey = seatCcId && seatCode ? `${seatCcId}|${seatCode}` : null;
  const seatLogo = seatKey && seatLogoState?.key === seatKey ? seatLogoState.url : null;
  useEffect(() => {
    if (!seatCcId || !seatCode) return;
    const key = `${seatCcId}|${seatCode}`;
    let cancelled = false;
    (async () => {
      const [{ data: slot }, { data: ccRow }] = await Promise.all([
        supabase.from('committee_country_slots').select('country_code, logo_url, group_id').eq('conference_committee_id', seatCcId).eq('country_code', seatCode).maybeSingle(),
        supabase.from('conference_committees').select('groups').eq('id', seatCcId).maybeSingle(),
      ]);
      if (cancelled) return;
      const art = slot ? effectiveSlotArt(slot as SlotArtSource, parseGroups((ccRow as { groups?: unknown } | null)?.groups)) : null;
      setSeatLogoState({ key, url: art?.kind === 'logo' ? art.url : null });
    })().catch(() => { if (!cancelled) setSeatLogoState({ key, url: null }); });
    return () => { cancelled = true; };
  }, [seatCcId, seatCode]);
  return seatLogo;
}
