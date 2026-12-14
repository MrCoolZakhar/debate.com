'use client';

/**
 * Prompt 105: whether dated prices (Early bird, Stage 2...) follow the day a
 * person APPLIES or the day they PAY. Conference-wide; the database owns the
 * setting and every price (fee_phase_basis / set_fee_phase_basis). Off (the
 * default) = the pay day. The client never computes a price or a phase.
 */

import { useEffect, useRef, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { SwitchRow } from './panelKit';
import { InfoHint } from './applicationsUi';

type Basis = 'payment_date' | 'application_date';
type SetAnswer = { ok: boolean; basis?: string; repriced?: number; reason?: 'not_allowed' | 'bad_basis' } | null;

const FALLBACK = "Couldn't change how prices work";

export default function PricePhaseBasisRow({ conferenceId }: { conferenceId: string }) {
  const [basis, setBasis] = useState<Basis | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setBasis(null);
    (async () => {
      try {
        const client = await getFreshAuthedClient();
        if (!client) return;
        const { data, error } = await client.rpc('fee_phase_basis', { p_conference_id: conferenceId });
        if (cancelled || error) return;
        if (data === 'payment_date' || data === 'application_date') setBasis(data);
      } catch {
        /* one row: render nothing on a failed read */
      }
    })();
    return () => { cancelled = true; };
  }, [conferenceId]);

  if (!basis) return null;

  const onChange = async (v: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const asked: Basis = v ? 'application_date' : 'payment_date';
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr(friendlyError(null, FALLBACK)); return; }
      const { data, error } = await client.rpc('set_fee_phase_basis', { p_conference_id: conferenceId, p_basis: asked });
      if (error) { notifyErr(friendlyError(error, FALLBACK)); return; }
      const answer = data as SetAnswer;
      if (answer?.ok === true && answer.basis === asked) {
        setBasis(asked);
        notifyOk(asked === 'application_date' ? 'Prices now follow the day people apply' : 'Prices now follow the day people pay');
        return;
      }
      if (answer?.reason === 'not_allowed') { notifyErr('Only organisers who can edit Financials can change this'); return; }
      notifyErr(friendlyError(null, FALLBACK));
    } catch (e) {
      notifyErr(friendlyError(e, FALLBACK));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="gvk-rows mt-3">
      <SwitchRow
        label="Keep the price from the day they apply"
        desc="On: people pay the price of the stage they applied in, even if they pay later. Off: they pay the price of the day they pay."
        hint={<InfoHint label="About keeping the price from the day they apply" text="This counts for every role at your conference. Changing it only updates fees nobody has paid yet. Anything already paid stays as it is." />}
        checked={basis === 'application_date'}
        onChange={(v) => { void onChange(v); }}
        busy={busy}
        disabled={busy}
      />
    </div>
  );
}
