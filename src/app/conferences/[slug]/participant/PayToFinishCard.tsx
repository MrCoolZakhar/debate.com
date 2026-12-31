'use client';

// PayToFinishCard — the applicant dashboard of a "Pay when they apply"
// application that is not paid yet (prompt 8, 1 Dec 2026). The application is
// payment_pending: saved, not sent, and the organizers cannot see or decide it
// until it is paid or a proof is uploaded (the database then sends it). This
// card is the whole dashboard (getGateState 'pay_to_finish'): what is still
// owed on this application's own invoices and one "Pay now" to apply/finish,
// which handles the credit, the card or the proof, and the confirmation.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { Wallet } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { formatFee } from '@/lib/finance';
import { readPayOverview } from '../pay/payApi';
import { SectionCard, OUTFIT } from './shared';
import { CARD_TITLE_STYLE, CONF_BUTTON_CSS } from './dashboardKit';

const PAYABLE = new Set(['unpaid', 'rejected', 'refunded']);

export default function PayToFinishCard({ conferenceId, conferenceSlug, applicationId, role }: {
  conferenceId: string;
  conferenceSlug: string;
  applicationId: string;
  role: string;
}) {
  // What is still owed on this application's own items (my_pay_overview, the /pay read).
  // creditOnly (prompt 10): nothing to pay or upload, only the Gavelling credit is left.
  const [owed, setOwed] = useState<{ id: string; cents: number; currency: string; creditOnly: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!c) return;
        const [inv, o] = await Promise.all([
          c.from('invoices').select('id').eq('application_id', applicationId),
          readPayOverview(conferenceId),
        ]);
        if (!alive || inv.error) return;
        const ids = new Set(((inv.data ?? []) as { id: string }[]).map(r => r.id));
        const mine = o.items.filter(i => ids.has(i.invoice_id) && i.state !== 'refund_closed');
        const due = mine.filter(i => PAYABLE.has(i.state) && i.due_cents > 0);
        setOwed({
          id: applicationId,
          cents: due.reduce((sum, i) => sum + i.due_cents, 0),
          currency: due[0]?.currency || o.conference.currency || 'USD',
          creditOnly: due.length === 0 && !mine.some(i => i.state === 'started'),
        });
      } catch { /* the card still offers Pay now without an amount */ }
    })();
    return () => { alive = false; };
  }, [applicationId, conferenceId]);

  const mine = owed && owed.id === applicationId ? owed : null;
  const creditOnly = mine?.creditOnly === true;
  const href = `/conferences/${conferenceSlug}/apply/finish?role=${encodeURIComponent(role)}&app=${applicationId}`;

  return (
    <SectionCard>
      <style>{CONF_BUTTON_CSS}</style>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <Wallet size={30} strokeWidth={1.5} aria-hidden style={{ color: 'var(--gv-main)', flexShrink: 0, marginTop: 2 }} />
          <div className="min-w-0">
            <h2 style={CARD_TITLE_STYLE}>{creditOnly ? 'Add a credit to send your application' : 'Pay to Send Your Application'}</h2>
            <p style={{ fontFamily: OUTFIT, fontSize: 14.5, color: '#5A5046', lineHeight: 1.55, margin: '6px 0 0', maxWidth: '60ch' }}>
              {creditOnly
                ? 'Your payment is in. Sending an application uses 1 Gavelling Credit.'
                : 'Your application is saved but not sent. It reaches the organizers as soon as you pay.'}
            </p>
            {mine && !creditOnly && mine.cents > 0 && (
              <p style={{ fontFamily: OUTFIT, margin: '12px 0 0', display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 30, fontWeight: 800, color: '#1C1410', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                  {formatFee(mine.cents / 100, mine.currency)}
                </span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#5A5046' }}>to pay</span>
              </p>
            )}
          </div>
        </div>
        <Link
          href={href}
          className="gv-cf-main inline-flex items-center justify-center focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ minHeight: 46, padding: '0 22px', borderRadius: 12, fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, textDecoration: 'none', flexShrink: 0 }}
        >
          {creditOnly ? 'Add a credit' : 'Pay now'}
        </Link>
      </div>
    </SectionCard>
  );
}
