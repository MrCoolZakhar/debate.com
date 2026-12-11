'use client';

// ActionsColumn — the /pay page's right column (prompt 95). It shows ONLY the
// actions that apply to this person; nothing is dimmed:
//   Apply for financial aid   when aid is open and no decision yet (else the decision)
//   Buy add-ons               when the conference has active add-ons
//   Add delegation tickets    leaders, while delegate applications are open
//   Buy advisor tickets       leaders, while faculty advisor applications are open
//   Pay for your delegates    leaders (DelegationCreditsCard); everyone else Buy credits
// The pop-ups behind them are the page's existing ones, moved unchanged
// (payPanels.tsx, AidRequestModal, PledgeInvoicingCard, PayActionPopup,
// DelegationCreditsCard). ?open=aid|addons|spots|advisors|credits opens one on load.

import { useEffect, useRef, useState } from 'react';
import { Coins, GraduationCap, HandCoins, ShoppingBag, Users2, type LucideIcon } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { openCreditsPopup } from '@/lib/purchasePopup';
import { aidLeftLabel, useAidPool } from '@/lib/aidPool';
import { normalizeBlocks, type FormBlock } from '@/lib/customQuestions';
import type { InvoiceRow } from '@/lib/invoices';
import AidRequestModal from '../participant/AidRequestModal';
import DelegationCreditsCard from '../participant/DelegationCreditsCard';
import PledgeInvoicingCard from '../participant/PledgeInvoicingCard';
import PayActionPopup from '../participant/PayActionPopup';
import {
  AddSpotsPanel, AddonsModal, AdvisorTicketsModal,
  type ActiveAddon, type AidRequestRow, type PayConference, type PayRoleConfig,
} from './payPanels';
import { money, readDelegationCover, type PayDelegation } from './payApi';
import { takeOverDelegationTickets } from '../participant/delegation/coverApi';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { GREEN, INK, INK_SOFT, LINE } from './payKit';

function Action({ icon: Icon, title, line, onClick }: { icon: LucideIcon; title: string; line: string; onClick: () => void }) {
  return (
    <button type="button" className="gv-pay-action" onClick={onClick}>
      <span className="gv-pay-action-icon" aria-hidden><Icon size={20} strokeWidth={2.2} /></span>
      <span style={{ minWidth: 0 }}><b>{title}</b><small>{line}</small></span>
    </button>
  );
}

/**
 * What the delegation's leaders have requested so far (prompt 101), at the top
 * of the ticket pop-ups: a big number with the words beside it, one row per
 * leader who requested any (the caller as "You"), and how many are in the
 * delegation now. Names wrap; never cut off.
 */
function TicketsRequested({ d, kind, mode = null, selfIsAdvisor = false }: { d: PayDelegation | null; kind: 'delegate' | 'advisor'; mode?: 'all' | 'some' | 'none' | null; selfIsAdvisor?: boolean }) {
  if (!d) return null;
  const total = kind === 'delegate' ? d.delegate_tickets : d.advisor_tickets;
  // The advisor pop-up says "not counting you" (prompt 101): a faculty advisor looking at it is left out.
  const people = kind === 'delegate' ? d.delegates : Math.max(0, d.advisors - (selfIsAdvisor ? 1 : 0));
  const rows = d.leaders
    .map(l => ({ name: l.is_me ? 'You' : (l.name || 'A leader'), n: kind === 'delegate' ? l.delegate_tickets : l.advisor_tickets }))
    .filter(r => r.n > 0);
  return (
    <div className="gv-pay-card" style={{ padding: '14px 16px', boxShadow: `inset 0 0 0 1px ${LINE}` }}>
      {total > 0 ? (
        <>
          <p style={{ margin: 0, display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: INK }}>{total}</span>
            <span style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{kind === 'delegate' ? 'delegate' : 'advisor'} ticket{total === 1 ? '' : 's'} requested</span>
          </p>
          {rows.length > 0 && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column' }}>
              {rows.map((r, i) => (
                // Who asked for the tickets (prompt 90, screen 30): "{name} requested {N}", never a count of advisors.
                <div key={i} style={{ padding: '6px 0', borderTop: `1px solid ${LINE}`, fontSize: 14, overflowWrap: 'anywhere' }}>
                  {r.name} requested <b style={{ fontVariantNumeric: 'tabular-nums' }}>{r.n}</b>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <p style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: INK }}>No tickets requested yet</p>
      )}
      {/* Prompt 99: the delegation's one Expected size, and under Some how many the caller pays for. */}
      {kind === 'delegate' && d.expected_size != null && (
        <p style={{ margin: '8px 0 0', fontSize: 14, color: INK, fontVariantNumeric: 'tabular-nums' }}>
          Expected size <b>{d.expected_size}</b>
          {mode === 'some' && d.cover_count != null && <> · You pay for <b>{d.cover_count}</b></>}
        </p>
      )}
      <p style={{ margin: '8px 0 0', fontSize: 13.5, color: INK_SOFT }}>
        {people} {kind === 'delegate' ? (people === 1 ? 'delegate' : 'delegates') : (people === 1 ? 'advisor' : 'advisors')} in your delegation so far
      </p>
    </div>
  );
}

/** Another leader holds the delegation's Delegate Tickets (prompt 99): who, and the take-over asked in place. */
function TicketHolder({ societyId, holderName, onMoved }: { societyId: string; holderName: string; onMoved: () => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const move = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    const r = await takeOverDelegationTickets(societyId);
    busyRef.current = false; setBusy(false);
    if (!r.ok) { notifyErr(r.error); return; }
    setAsk(false);
    notifyOk(r.moved === 1 ? '1 ticket moved to you' : `${r.moved} tickets moved to you`);
    onMoved();
  };
  const outline: React.CSSProperties = { minHeight: 40, padding: '0 14px', borderRadius: 10, border: `1px solid ${LINE}`, background: '#FFFFFF', color: INK, fontSize: 14, fontWeight: 600, cursor: busy ? 'default' : 'pointer' };
  const main: React.CSSProperties = { ...outline, border: 'none', background: 'var(--gv-main)', color: 'var(--gv-on-main)' };
  return (
    <div className="gv-pay-card" style={{ padding: '14px 16px', boxShadow: `inset 0 0 0 1px ${LINE}`, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <p style={{ margin: 0, fontSize: 14.5, color: INK, overflowWrap: 'anywhere' }}>Tickets bought by {holderName}</p>
      {!ask ? (
        <div><button type="button" className="focus:outline-none" style={outline} onClick={() => setAsk(true)}>Take over the unpaid tickets</button></div>
      ) : (
        <div role="alertdialog" aria-label="Move the unpaid tickets to you?" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 14, color: INK }}>Move the unpaid Delegate Tickets to you? You pay for them from now on.</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="focus:outline-none" style={main} disabled={busy} onClick={() => { void move(); }}>{busy ? 'Moving' : 'Move'}</button>
            <button type="button" className="focus:outline-none" style={outline} disabled={busy} onClick={() => setAsk(false)}>Keep</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ActionsColumn({
  conference, aidOpen, primaryAppId, leader, addons, addonInvoices, delegateConfig, advisorConfig,
  delegateOpen, advisorOpen, aidRequest, currency, onChanged, onAidSubmitted, delegation, moneyKey, owesSomething = true,
}: {
  conference: PayConference;
  aidOpen: boolean;
  primaryAppId: string;
  leader: { id: string; society_id: string; role?: string } | null;
  addons: ActiveAddon[];
  /** The primary application's invoices, so the add-ons pop-up knows what is already chosen. */
  addonInvoices: InvoiceRow[];
  delegateConfig: PayRoleConfig | null;
  advisorConfig: PayRoleConfig | null;
  delegateOpen: boolean;
  advisorOpen: boolean;
  aidRequest: AidRequestRow | null;
  currency: string;
  onChanged: () => void;
  onAidSubmitted: () => void;
  /** my_pay_overview's `delegation`: what the leaders of each delegation the caller leads have requested. */
  delegation: PayDelegation[] | null;
  /** Changes whenever the page re-reads its money (my_pay_overview), so the aid pool is read again. */
  moneyKey?: unknown;
  /** The caller owes something of their own on this page (prompt 98): aid is offered only then. */
  owesSomething?: boolean;
}) {
  const { session } = useAuth();
  const aidBlocks: FormBlock[] = normalizeBlocks(conference.aid_questions);
  const [aid, setAid] = useState(false);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [spots, setSpots] = useState(false);
  const [advisors, setAdvisors] = useState(false);
  const [credits, setCredits] = useState(false);

  // Aid only for someone who owes something themselves (prompt 98): a delegate whose delegation pays
  // their ticket owes nothing. An existing request's card still shows.
  const showAid = aidOpen && !aidRequest && owesSomething;
  // One pool of aid per person (prompt 127): what is not used yet is spent by
  // itself on the next ticket or add-on, so it is shown, never hidden.
  const aidPool = useAidPool(aidRequest?.status === 'approved' ? primaryAppId : null, moneyKey);
  const aidLeft = aidLeftLabel(aidPool, (c, cur) => money(c, cur || currency));
  const showAddons = addons.length > 0;
  const showSpots = !!leader && delegateOpen;
  const showAdvisors = !!leader && advisorOpen;
  const myDelegation = (leader && delegation?.find(d => d.society_id === leader.society_id)) || null;
  // The cover mode, read when the ticket pop-up opens (prompt 99): my_pay_overview does not carry it,
  // and only under Some does the pop-up say how many the caller pays for.
  const [spotsMode, setSpotsMode] = useState<'all' | 'some' | 'none' | null>(null);
  const spotsSociety = spots && leader ? leader.society_id : null;
  useEffect(() => {
    if (!spotsSociety) return;
    let alive = true;
    void readDelegationCover(spotsSociety).then(c => { if (alive) setSpotsMode(c?.mode ?? null); });
    return () => { alive = false; };
  }, [spotsSociety, moneyKey]);

  // ?open=aid|addons|spots|advisors|credits opens that pop-up on load, then leaves the URL.
  const openedFromUrl = useRef(false);
  useEffect(() => {
    if (openedFromUrl.current || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const which = url.searchParams.get('open');
    if (!which) return;
    const t = setTimeout(() => {
      if (openedFromUrl.current) return;
      openedFromUrl.current = true;
      if (which === 'aid' && showAid) setAid(true);
      else if (which === 'addons' && showAddons) setAddonsOpen(true);
      else if (which === 'spots' && leader) setSpots(true);
      else if (which === 'advisors' && leader) setAdvisors(true);
      else if (which === 'credits') { if (leader) setCredits(true); else openCreditsPopup({ context: 'pay' }); }
      url.searchParams.delete('open');
      window.history.replaceState(window.history.state, '', url.pathname + (url.search || '') + url.hash);
    }, 0);
    return () => clearTimeout(t);
  }, [showAid, showAddons, leader]);

  return (
    <div className="flex flex-col gap-3">
      {showAid && <Action icon={HandCoins} title="Apply for Financial Aid" line="Ask for a reduced fee" onClick={() => setAid(true)} />}
      {aidRequest && (aidOpen || aidLeft) && (
        <div className="gv-pay-card" style={{ padding: '14px 16px' }}>
          <p style={{ margin: 0, fontSize: 14.5, fontWeight: 800 }}>Financial Aid</p>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: aidRequest.status === 'approved' ? GREEN : INK_SOFT }}>
            {aidRequest.status === 'pending' && 'Your request is under review'}
            {aidRequest.status === 'approved' && (aidPool
              ? `Approved. ${money(aidPool.appliedCents, aidPool.currency || currency)} applied`
              : `Approved. ${money(Math.round((aidRequest.granted_amount ?? 0) * 100), currency)} applied`)}
            {aidRequest.status === 'denied' && 'Not approved this time'}
          </p>
          {aidLeft && (
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${LINE}` }}>
              <p style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.2, color: INK, fontVariantNumeric: 'tabular-nums' }}>{aidLeft}</p>
              <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.45, color: INK_SOFT }}>Used by itself on any ticket or add-on you add. Aid can&apos;t be refunded</p>
            </div>
          )}
        </div>
      )}
      {showAddons && <Action icon={ShoppingBag} title="Buy Add-ons" line="Optional extras" onClick={() => setAddonsOpen(true)} />}
      {showSpots && <Action icon={Users2} title="Add Delegate Tickets" line="Pay for more delegate places" onClick={() => setSpots(true)} />}
      {/* Prompt 83: never "Buy"; the same title as the pop-up it opens. */}
      {showAdvisors && (leader?.role === 'faculty-advisor'
        ? <Action icon={GraduationCap} title="Add Advisor Tickets" line="Your own ticket is already included" onClick={() => setAdvisors(true)} />
        : <Action icon={GraduationCap} title="Add Advisor Tickets" line="Tickets for your faculty advisors" onClick={() => setAdvisors(true)} />)}
      {leader
        ? <Action icon={Coins} title="Pay for Your Delegates" line="Credits your delegates apply with" onClick={() => setCredits(true)} />
        : <Action icon={Coins} title="Buy Credits" line="Credits for your own applications" onClick={() => openCreditsPopup({ context: 'pay' })} />}

      <AidRequestModal
        applicationId={primaryAppId}
        conferenceId={conference.id}
        aidBlocks={aidBlocks}
        aidIntro={conference.aid_intro}
        currency={currency}
        open={aid}
        onClose={() => setAid(false)}
        onSubmitted={onAidSubmitted}
      />
      <AddonsModal
        open={addonsOpen}
        onClose={() => setAddonsOpen(false)}
        addons={addons}
        invoices={addonInvoices}
        applicationId={primaryAppId}
        accessToken={session?.access_token}
        onSaved={onChanged}
      />
      {leader && spots && (
        <PayActionPopup
          title="Add Delegate Tickets"
          line="Pay for more places for your delegation. Each ticket is a delegate place"
          onClose={() => setSpots(false)}
          width={640}
          testId="pay-spots"
        >
          <TicketsRequested d={myDelegation} kind="delegate" mode={spotsMode} />
          {myDelegation?.holder_is_me === false && myDelegation.holder_name
            ? <TicketHolder societyId={leader.society_id} holderName={myDelegation.holder_name} onMoved={onChanged} />
            : <AddSpotsPanel applicationId={leader.id} accessToken={session?.access_token} onAdded={onChanged} societyId={leader.society_id} />}
          <PledgeInvoicingCard
            applicationId={leader.id}
            societyId={leader.society_id}
            currency={currency}
            financialAidEnabled={conference.financial_aid_enabled}
            aidBlocks={aidBlocks}
            aidIntro={conference.aid_intro}
            conferenceId={conference.id}
          />
        </PayActionPopup>
      )}
      {leader && (
        <AdvisorTicketsModal
          open={advisors}
          onClose={() => setAdvisors(false)}
          applicationId={leader.id}
          accessToken={session?.access_token}
          advisorRoleConfig={advisorConfig}
          currency={currency}
          onAdded={onChanged}
          summary={<TicketsRequested d={myDelegation} kind="advisor" selfIsAdvisor={leader?.role === 'faculty-advisor' && leader.society_id === myDelegation?.society_id} />}
        />
      )}
      {leader && credits && (
        <PayActionPopup
          title="Pay for Your Delegates"
          line="Add credits to your delegation so your delegates can apply without using their own"
          onClose={() => setCredits(false)}
          testId="pay-credits"
        >
          <DelegationCreditsCard societyId={leader.society_id} />
        </PayActionPopup>
      )}
    </div>
  );
}
