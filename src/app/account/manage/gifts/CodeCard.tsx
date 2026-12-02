'use client';

// Gifts and Codes: Have a Code? (prompt 16). One field and Redeem, calling
// claim_promo_code exactly as the old Promo code page did (a promo code or a
// gift code; the database writes every sentence). Beside it the three counts.

import { useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { UserFacingError, friendlyError } from '@/lib/friendlyError';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { notifyUnlimitedChanged } from '@/lib/unlimitedStatus';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import type { ReceivedGifts } from '@/lib/giftVouchers';
import { OUTFIT, T } from '../../accountUi';
import { CardHead, RaisedCard, FOREST, INK, RULE } from '../../accountShell';

type ClaimResult =
  | { ok: true; grant_kind: 'credits' | 'unlimited_days'; amount: number; message: string }
  | { ok: false; message: string };

function Count({ n, word }: { n: number | null; word: string }) {
  return (
    <p className="flex items-baseline flex-wrap gap-x-2" style={{ margin: 0 }}>
      <span style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 'clamp(34px, 5vw, 46px)', lineHeight: 1, letterSpacing: '-0.03em', color: FOREST, fontVariantNumeric: 'tabular-nums' }}>
        {n === null ? '…' : n}
      </span>
      <span style={{ fontFamily: OUTFIT, fontWeight: 600, fontSize: T.body + 1, color: INK }}>{word}</span>
    </p>
  );
}

export default function CodeCard({ received, onRedeemed }: { received: ReceivedGifts | null; onRedeemed: () => void }) {
  const { user } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const trimmed = code.trim();

  async function claim() {
    if (busy || !trimmed) return;
    setBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) throw new UserFacingError('Your session has expired. Refresh the page and sign in again.');
      const { data, error } = await client.rpc('claim_promo_code', { p_code: trimmed });
      if (error) throw error;
      const result = data as ClaimResult | null;
      if (!result) throw new Error('empty result');
      if (!result.ok) {
        notifyErr(result.message || 'That code did not work. Check it and try again.');
        return;
      }
      setCode('');
      notifyOk(result.message || 'Done. Your account has been updated.');
      refreshCreditsEverywhere();
      notifyUnlimitedChanged(user?.id);
      onRedeemed();
    } catch (err) {
      notifyErr(friendlyError(err, 'Could not check that code right now. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <RaisedCard aria-labelledby="gv-code-title">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <CardHead title={<span id="gv-code-title">Have a Code?</span>} />
          <form onSubmit={(e) => { e.preventDefault(); void claim(); }} aria-busy={busy}>
            <label htmlFor="gv-code-field" style={{ display: 'block', margin: '0 0 8px', fontFamily: OUTFIT, fontSize: T.body, fontWeight: 700, color: INK }}>
              A promo code or a gift code
            </label>
            <div className="flex flex-wrap gap-3">
              <input
                id="gv-code-field"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="For example GIFT-7KQ4-2RWD"
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{
                  minWidth: 220, minHeight: 48, padding: '0 16px', borderRadius: 10, border: `1.5px solid ${RULE}`, background: '#FFFFFF',
                  fontFamily: OUTFIT, fontSize: 16, fontWeight: 700, letterSpacing: '0.04em', color: INK,
                }}
              />
              <button type="submit" className="gv-acct-btn" disabled={busy || !trimmed}>{busy ? 'Redeeming…' : 'Redeem'}</button>
            </div>
          </form>
        </div>
        <div className="grid grid-cols-3 gap-4" aria-label="Your gifts in numbers">
          <Count n={received ? received.available : null} word="Available" />
          <Count n={received ? received.available + received.used : null} word="Received" />
          <Count n={received ? received.sent : null} word="Sent" />
        </div>
      </div>
    </RaisedCard>
  );
}
