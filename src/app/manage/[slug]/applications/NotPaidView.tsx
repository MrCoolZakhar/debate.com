'use client';

// NotPaidView — Applications' "Not Sent" list (prompt 8, 1 Dec 2026; named
// Not Paid until prompt 12).
// People who applied to a "Pay when they apply" role and have not paid yet:
// their application is payment_pending, so it is not sent and nobody can
// decide it (the database refuses every status change but withdrawn). They
// never count in the tiles above and never appear in the people list; this
// view is the only place they show. One row per person, like Drafts: the
// avatar, the name with the email beneath, the role, what they still owe
// (money_for_conference through applicationMoney.ts), when it was saved and
// how many pay reminders went out. "Verify payment" appears only when a proof
// waits, and opens Things to do on that one proof.

import { useState } from 'react';
import PersonFace from '@/components/PersonFace';
import { getCountryByName } from '@/lib/countries';
import ProfileLink from '@/components/ProfileLink';
import { NEU, OUTFIT } from '@/components/neu';
import { PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { formatCents } from '@/app/manage/[slug]/financials/shared';
import { useManage } from '@/app/manage/[slug]/manageContext';
import type { LivePay, MoneyRow } from '@/lib/applicationMoney';
import ThingsToDoPopup from '../financials/ThingsToDoPopup';
import { DASH_CSS } from '../financials/dashboardKit';
import { STORE_CSS } from '../store/storeKit';

export interface NotPaidRow {
  id: string;
  user_id: string | null;
  invited_email: string | null;
  invited_name: string | null;
  role: string;
  submitted_at: string | null;
  pay_reminders_sent?: number | null;
  profiles: { display_name: string; email: string; avatar_url: string | null; nationality?: string | null } | null;
}

function savedDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function NotPaidView({ rows, money, livePays, roleLabel, onChanged }: {
  rows: NotPaidRow[];
  money: Map<string, MoneyRow>;
  livePays: Map<string, LivePay>;
  roleLabel: (role: string) => string;
  /** A proof was reviewed: re-read applications so a sent one moves into the main list. */
  onChanged: () => void;
}) {
  const { conference, financialsReadOnly } = useManage();
  const [verify, setVerify] = useState<string | null>(null);

  return (
    <section aria-labelledby="gv-notpaid-title" style={{ marginTop: 4 }}>
      <h2 id="gv-notpaid-title" style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 20, color: NEU.ink, margin: 0, letterSpacing: '-0.01em' }}>Not Sent</h2>
      <p style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.inkSoft, margin: '4px 0 14px', lineHeight: 1.5 }}>
        They applied but have not paid yet, so their application is not sent. They get a reminder to pay.
      </p>

      {rows.length === 0 ? (
        <p style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.inkSoft }}>Everyone who applied has paid.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {rows.map(r => {
            const name = r.profiles?.display_name || r.invited_name || 'Unknown applicant';
            const email = r.profiles?.email || r.invited_email || '';
            const m = money.get(r.id);
            const owed = m && m.owedCents > 0 ? formatCents(m.owedCents, m.currency) : null;
            const saved = savedDate(r.submitted_at);
            const live = livePays.get(r.id);
            const proofBatch = live?.kind === 'proof' ? live.batchId ?? null : null;
            return (
              <div
                key={r.id}
                className="w-full flex items-center gap-3 flex-wrap"
                style={{ padding: '11px 13px', borderRadius: 14, border: '1.5px dashed rgba(154,138,120,0.45)', backgroundColor: 'transparent' }}
              >
                <ProfileLink userId={r.user_id} name={name} style={{ flexShrink: 0, lineHeight: 0 }}><PersonFace name={name} url={r.profiles?.avatar_url} size={36} country={getCountryByName(r.profiles?.nationality ?? '')?.code} /></ProfileLink>
                <div className="min-w-0" style={{ flex: '1 1 200px' }}>
                  <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: NEU.ink, margin: 0 }}>{name}</p>
                  {email && <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: '1px 0 0' }}>{email}</p>}
                </div>
                <div className="flex items-center gap-x-4 gap-y-1 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>
                  <span style={{ fontWeight: 700, color: NEU.ink }}>{roleLabel(r.role)}</span>
                  {owed && <span style={{ fontVariantNumeric: 'tabular-nums' }}><strong style={{ color: NEU.ink }}>{owed}</strong> owed</span>}
                  {saved && <span>Saved {saved}</span>}
                  <span>Reminders sent: {r.pay_reminders_sent ?? 0}</span>
                </div>
                {proofBatch && (
                  <button
                    type="button"
                    className="focus:outline-none"
                    onClick={() => setVerify(proofBatch)}
                    style={{
                      marginLeft: 'auto', minHeight: 36, padding: '0 14px', borderRadius: 10, border: 'none', cursor: 'pointer',
                      fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: '#FFFFFF',
                      background: '#1B3828', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4)',
                    }}
                  >
                    Verify payment
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {verify && conference && (
        <>
          <style>{STORE_CSS}</style>
          <style>{DASH_CSS}</style>
          <style>{PURCHASE_CSS}</style>
          <ThingsToDoPopup
            conferenceId={conference.id}
            readOnly={financialsReadOnly}
            startAtBatchId={verify}
            onClose={() => { setVerify(null); onChanged(); }}
            // Every approve, refuse or clear re-reads the list in place (prompt 78).
            onChanged={onChanged}
            // Payment set-up is never in a one-proof queue; Financials is where it lives.
            onOpenPaymentMethod={() => { setVerify(null); }}
          />
        </>
      )}
    </section>
  );
}
