'use client';

// A leader's own payments for the Overview's "Your Delegation" (owner, 21 Oct
// 2026: "what is paid / owed for the leader, same numbers as the Financials
// card"). The SAME read the leader card's FinancialsCard makes:
// my_pay_overview through readScopedPayOverview (the /pay read, cut down to
// the applications the caller leads this delegation with; prompt 84). Leaders only; null for everyone else, before the first answer,
// and after a failed first read (the block is then left out, never an error
// in the Overview). Re-read in place on every landed change on the leader card.

import { useCallback, useEffect, useState } from 'react';
import type { PayOverview } from '../../../pay/payApi';
import { readScopedPayOverview } from '../../roleMoney';
import { DELEGATION_CHANGED_EVENT } from '../delegationEvents';

export function useOverviewPay(conferenceId: string, leader: boolean, societyId: string): PayOverview | null {
  const [pay, setPay] = useState<PayOverview | null>(null);

  const reload = useCallback(async () => {
    if (!leader) return;
    try {
      // This delegation's items only (prompt 84), never another role's.
      setPay((await readScopedPayOverview(conferenceId, { societyId })).overview);
    } catch {
      // A failed re-read keeps what is shown.
    }
  }, [conferenceId, leader, societyId]);

  useEffect(() => { void Promise.resolve().then(reload); }, [reload]);

  useEffect(() => {
    if (!leader) return;
    const again = () => { void reload(); };
    window.addEventListener(DELEGATION_CHANGED_EVENT, again);
    return () => window.removeEventListener(DELEGATION_CHANGED_EVENT, again);
  }, [leader, reload]);

  return leader ? pay : null;
}
