'use client';

// The delegation LEADER card (a head delegate or faculty advisor viewing their
// delegation), taste board 1A "Roster", 19 Oct 2026. Mounted by DelegationPanel
// in the You view's Delegation section; plain members keep DelegationPanel's
// own view. DelegationPanel owns the roster, the leaders' applications read,
// the import pop-up and the swap; this card draws them and adds its own reads
// (useLeaderData).
//
//   Header        the crest (round), the name in bold, "Delegation · City,
//                 Country" with the home country's round flag; the invite link
//                 itself, always shown with Copy (owner, 20 Oct 2026), and
//                 Import delegates. The page's next step lives in Overview now.
//   Stats         joined, seats given, paid, and Expected size with a stepper
//                 (the plus is "Buy another ticket": add_pledged_spots +1, which
//                 raises the size and makes the ticket; remove_pledged_spot_invoice on one of
//                 this leader's unpaid spots). The number moves on the tap;
//                 taps queue and are sent one at a time, each re-reading
//                 my_pay_overview in place, and a refusal puts the server's
//                 number back. Nothing here ever shows a loader. The minus
//                 stops at the delegates who rely on the delegation's tickets
//                 (Christian's answer 5: delegates, and head delegates who
//                 bought no tickets; a ticket-buying leader's own ticket is
//                 separate), so it drops when a delegate leaves.
//                 Expected Faculty Advisors beside it (prompt 84, note 30): the
//                 advisor tickets this leader pays for, never their own; the plus is
//                 add_pledged_advisor_spots +1 ("Add advisor tickets"), the minus
//                 remove_pledged_spot_invoice on one of their unpaid advisor tickets,
//                 through the same queue. Shown only where advisors pay a fee. Money
//                 in review is one line under them.
//   Who you pay for  under the stats (prompt 61): the covered and unassigned counts
//                 (delegation_cover) and All / Some / None (set_delegation_cover);
//                 None asks in place first. A failed read hides the row.
//   People        PeopleTable (faculty advisors first, then head delegates,
//                 then delegates; one compact row per person on a phone), with
//                 the row menu (MemberMenu); it opens the
//                 committee pop-up itself and owns Swap allocations (its header
//                 button turns into Cancel; two picks in the table run the
//                 swap). Right under the table: Add a member (AddDelegatePanel,
//                 the Import delegates pop-up or the invite link), then an open
//                 swap request's line. Every landed change re-reads in place
//                 and tells the Overview (announceDelegationChanged).
//   Right column  FinancialsCard, then the Open allocations list and the
//                 reshuffle line (both DELEGATIONS_V2_DB only)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, UserPlus } from 'lucide-react';
import { HoverHint, InfoHint } from '@/components/HoverHint';
import { CircleFlag } from '@/components/CircleFlag';
import DelegationCrest from '@/components/DelegationCrest';
import { getCountryByCode } from '@/lib/countries';
import { committeeDisplayName } from '@/lib/presetNames';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import type { PoolMember } from '@/app/manage/[slug]/allocations/delegationShared';
import DelegationInviteLink from '../DelegationInviteLink';
import AddDelegatePanel from './overview/AddDelegatePanel';
import { announceDelegationChanged } from './delegationEvents';
import type { RosterMember } from '../DelegationPanel';
import { money, removePledgedTicket, type PayOverview } from '../../pay/payApi';
import { itemsCurrency } from '../../pay/BalanceHeader';
import { roleFeeToday } from '@/lib/freeRegistration';
import { delegationExpected } from '@/lib/delegationExpected';
import { DELEGATIONS_V2_DB } from './v2';
import { DelegationCoverContext, setDelegationCover, type Cover, type CoverCtx, type CoverMode } from './coverApi';
import { useLeaderData } from './useLeaderData';
import PeopleTable, { type PayTone, type PersonRow } from './PeopleTable';
import FinancialsCard from './FinancialsCard';
import CoverPickPopup from './CoverPickPopup';
import { OpenSeatsCard, ReshuffleLine } from './OpenSeatsCard';
import {
  BTN_CLASS, cardStyle, committeeEmblemSrc, FONT, INK, INK_SOFT, primaryBtn, secondaryBtn, StatNumber, STROKE,
} from './leaderKit';

/** `covered`: a delegation ticket covers them (delegation_cover); their own status stays unpaid until that ticket is paid.
 *  `headTicketName`: conference_ticket_names' head delegate name ('Head Delegate Ticket' only when head delegates
 *  are priced differently, else 'Delegate Ticket'; owner, 9 Dec 2026); null until read, read as 'Delegate Ticket'. */
function payWord(m: RosterMember, pool: PoolMember | undefined, covered: boolean, headTicketName: string | null): { word: string; tone: PayTone } | null {
  const s = m.payment_status;
  if (!s) return null;
  if (s === 'paid') return { word: pool?.self_paid === false ? 'Paid by delegation' : 'Paid', tone: 'ok' };
  if (s === 'waived') return { word: 'Waived', tone: 'soft' };
  if (s === 'refunded') return { word: 'Refunded', tone: 'soft' };
  if (covered) return { word: 'Delegation owes ticket', tone: 'owe' };
  const word = m.role === 'faculty-advisor' ? 'Owes advisor ticket'
    : m.role === 'head-delegate' ? `Owes ${(headTicketName ?? 'Delegate Ticket').toLowerCase()}`
    : 'Owes delegate ticket';
  return { word, tone: 'owe' };
}

/** The position paper in words. Nothing for a person with no allocation, and
 *  nothing for a seated person with no paper yet: the table draws the Upload
 *  action in that cell instead (owner, 21 Oct 2026). */
function paperWord(status: string | undefined, role: RosterMember['role'], seated: boolean): { word: string; tone: PayTone } | null {
  if (role === 'faculty-advisor') return { word: 'Not needed', tone: 'soft' };
  if (!seated) return null;
  if (!status) return null;
  if (status === 'approved' || status === 'accepted') return { word: 'Accepted', tone: 'ok' };
  if (status === 'submitted' || status === 'reviewed') return { word: 'Submitted', tone: 'ok' };
  if (status === 'rejected' || status === 'needs_revision' || status === 'returned') return { word: 'Sent back', tone: 'owe' };
  return { word: status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' '), tone: 'soft' };
}

type TicketKind = 'delegate' | 'advisor';

/** Whether faculty advisors pay a fee at this conference today (its faculty-advisor role,
 *  the conference page's public read); null until read, false when it cannot be read. */
function useAdvisorFee(conferenceId: string): boolean | null {
  const [fee, setFee] = useState<{ key: string; on: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c || !alive) return;
      const { data, error } = await c.from('application_role_configs').select('fee_amount, fee_phases')
        .eq('conference_id', conferenceId).eq('role', 'faculty-advisor').maybeSingle();
      if (!alive) return;
      setFee({ key: conferenceId, on: !error && !!data && roleFeeToday(data as Parameters<typeof roleFeeToday>[0]) !== 0 });
    })().catch(() => { if (alive) setFee({ key: conferenceId, on: false }); });
    return () => { alive = false; };
  }, [conferenceId]);
  return fee?.key === conferenceId ? fee.on : null;
}

export default function LeaderCard({
  conferenceId, conferenceSlug, societyId, societyName, members, pool, paidCount, seatLogoFor,
  importAvailable, onImport, onChanged, allocationSwapMode, swapTools, overlays,
}: {
  conferenceId: string;
  conferenceSlug: string;
  societyId: string;
  societyName: string;
  /** my_delegation_roster's members, the viewer first. */
  members: RosterMember[];
  /** The leaders' read of the accepted applications (POOL_MEMBER_SELECT). */
  pool: PoolMember[];
  paidCount: number;
  seatLogoFor: (m: PoolMember) => string | null;
  importAvailable: boolean;
  onImport: () => void;
  onChanged: () => Promise<void>;
  /** conferences.allocation_swap_mode, for the People table's Swap allocations. */
  allocationSwapMode: string;
  /** DelegationPanel's open swap request line, drawn under the table. */
  swapTools: React.ReactNode;
  overlays: React.ReactNode;
}) {
  const poolById = useMemo(() => new Map(pool.map(p => [p.id, p] as const)), [pool]);
  const committeeIds = useMemo(() => pool.map(p => p.assigned_committee_id).filter((x): x is string => !!x), [pool]);
  const memberUserIds = useMemo(() => pool.map(p => p.user_id).filter((x): x is string => !!x), [pool]);
  const data = useLeaderData({ conferenceId, societyId, committeeIds, memberUserIds });
  const { pay, reloadPay, reloadV2, cover, setCover, reloadCover } = data;
  // Who the delegation pays for: the mode being saved (shown at once, put back on a refusal), and None's in-place ask.
  const [pendingMode, setPendingMode] = useState<CoverMode | null>(null);
  const [askNone, setAskNone] = useState(false);
  // Some opens "Who Do You Pay For?" (prompt 74); the mode changes only when it is saved.
  const [pickOpen, setPickOpen] = useState(false);
  const coverBusy = useRef(false);
  const onCoverChanged = useCallback((c: Cover) => { setCover(c); }, [setCover]);
  const coverCtx = useMemo<CoverCtx>(() => ({ cover, societyId, onCoverChanged }), [cover, societyId, onCoverChanged]);
  const saveMode = useCallback(async (mode: CoverMode) => {
    if (coverBusy.current) return;
    coverBusy.current = true;
    setAskNone(false);
    setPendingMode(mode);
    const r = await setDelegationCover(societyId, mode, null);
    coverBusy.current = false;
    setPendingMode(null);
    if (!r.ok) { notifyErr(r.error); return; }
    setCover(r.cover);
    notifyOk('Saved');
    announceDelegationChanged();
    void reloadPay();
  }, [societyId, setCover, reloadPay]);
  // Tickets queued or in flight on top of the server's number (0 = none).
  // Taps wait in stepQueue and one drain sends them in order, so the shown
  // number and the server agree.
  const [pendingTickets, setPendingTickets] = useState(0);
  // The same for Expected Faculty Advisors (prompt 84): advisor tickets queued on top of the server's number.
  const [pendingAdvisors, setPendingAdvisors] = useState(0);
  const stepQueue = useRef<Array<{ kind: TicketKind; dir: 1 | -1 }>>([]);
  const draining = useRef(false);
  const payRef = useRef<PayOverview | null>(pay);
  useEffect(() => { payRef.current = pay; }, [pay]);

  // Members a delegation ticket covers: never "Owes" (prompt 64).
  const coveredIds = useMemo(
    () => new Set((data.cover?.members ?? []).filter(c => c.covered).map(c => c.application_id)),
    [data.cover],
  );
  const rows: PersonRow[] = useMemo(() => members.map(m => {
    const p = poolById.get(m.application_id);
    const a = m.allocation;
    const committeeId = p?.assigned_committee_id ?? null;
    const info = committeeId ? data.committees.get(committeeId) : undefined;
    const cName = info?.name ?? a?.committee ?? p?.assigned_committee?.name ?? null;
    const cAbbr = info?.abbreviation ?? a?.committee_abbr ?? p?.assigned_committee?.abbreviation ?? null;
    const country = a?.country_name ?? p?.assigned_country_name ?? null;
    const code = a?.country_code ?? p?.assigned_country_code ?? null;
    const seated = !!(country && (cName || cAbbr)) && m.role !== 'faculty-advisor';
    return {
      application_id: m.application_id,
      name: m.name,
      avatar_url: m.avatar_url,
      role: m.role,
      is_me: m.is_me,
      claimed: m.claimed,
      user_id: p?.user_id ?? null,
      attending: p?.attending !== false,
      seat: seated ? {
        country_name: country,
        country_code: code,
        seatLogo: p ? seatLogoFor(p) : null,
        committee_id: committeeId,
        committee_label: (cAbbr ?? '').trim() || committeeDisplayName(cName, cAbbr),
        committee_full: cName,
        emblem: committeeEmblemSrc(info?.logo_url, cName, cAbbr),
      } : null,
      paper: DELEGATIONS_V2_DB && data.papers
        ? paperWord(p?.user_id ? data.papers.get(p.user_id) : undefined, m.role, seated)
        : null,
      paperDue: DELEGATIONS_V2_DB && !!data.papers && seated && !(p?.user_id && data.papers.has(p.user_id)),
      pay: payWord(m, p, coveredIds.has(m.application_id), data.headTicketName),
    };
  }), [members, poolById, data.committees, data.papers, seatLogoFor, coveredIds, data.headTicketName]);

  // Delegates who joined, never head delegates or faculty advisors, so it matches Expected size (owner, 9 Dec 2026).
  const joined = members.filter(m => m.claimed && m.role === 'delegate').length;
  const seated = rows.filter(r => !!r.seat).length;
  const openSeats = DELEGATIONS_V2_DB ? (data.openSeats ?? []) : [];
  const seatsGiven = seated + openSeats.length;
  // A covered member's row says Delegation owes ticket (tone owe, prompt 74); that is the delegation's ticket, not theirs, so the Financials card's count leaves it out as before.
  const membersOwing = rows.filter(r => !r.is_me && r.pay?.tone === 'owe' && !coveredIds.has(r.application_id)).length;

  // The delegate tickets, every leader's together (the sum of spots_pledged).
  // This is what the stepper moves; the number SHOWN is delegationExpected
  // (owner, 22 Oct 2026): the biggest of the paid delegate spots, the
  // delegates and head delegates in the delegation, and these tickets. Nothing
  // is added per head delegate here (the database's _society_expected_size
  // adds one per head delegate on top of spots_pledged; the screen never does).
  const myDelegation = pay?.delegation?.find(d => d.society_id === societyId) ?? null;
  const tickets = myDelegation?.delegate_tickets ?? null;
  const myLeaderApp = pay?.me.find(m => m.society_id === societyId && m.is_leader) ?? null;
  const removableCount = useMemo(
    () => (pay?.items ?? []).filter(i => i.kind === 'pledge_spot' && i.owner_is_me && i.removable).length,
    [pay],
  );
  const leaderAppId = myLeaderApp?.application_id ?? null;
  const ticketsNow = (tickets ?? 0) + pendingTickets;
  // Expected Faculty Advisors (prompt 84, note 30): the advisor tickets THIS leader pays for,
  // never their own ticket (advisors_pledged on their application, my_pay_overview's leaders row).
  const myAdvisorTickets = myDelegation?.leaders.find(l => l.is_me)?.advisor_tickets ?? 0;
  const advisorsNow = myAdvisorTickets + pendingAdvisors;
  const removableAdvisors = useMemo(
    () => (pay?.items ?? []).filter(i => i.kind === 'advisor_spot' && i.owner_is_me && i.removable).length,
    [pay],
  );
  const lowerableAdvisors = removableAdvisors + pendingAdvisors;
  // The stepper shows only where advisors pay a fee (add_pledged_advisor_spots refuses otherwise).
  const advisorFee = useAdvisorFee(conferenceId);
  // Expected size is the delegates OTHER than the leaders (owner, 8 Dec 2026): head delegates and
  // faculty advisors hold their own ticket and are never counted here.
  // Delegates still in it (not turned down or withdrawn).
  const joinedDelegates = useMemo(() => members.filter(m =>
    m.role === 'delegate' && m.status !== 'withdrawn' && m.status !== 'rejected',
  ).length, [members]);
  // Paid delegate spots as far as this leader can see them: the delegate
  // tickets they paid for, plus every delegate whose own fee is paid by
  // themselves or waived (leaders never counted). Other leaders' paid tickets
  // are inside their pledge, which the helper counts anyway.
  const paidDelegateSpots = useMemo(() => {
    const ownPaidTickets = (pay?.items ?? []).filter(i => i.kind === 'pledge_spot' && i.owner_is_me && i.state === 'paid').length;
    const selfPaid = members.filter(m => {
      if (m.role !== 'delegate') return false;
      if (m.status === 'withdrawn' || m.status === 'rejected') return false;
      if (m.payment_status === 'waived') return true;
      return m.payment_status === 'paid' && poolById.get(m.application_id)?.self_paid !== false;
    }).length;
    return ownPaidTickets + selfPaid;
  }, [pay, members, poolById]);
  const shown = delegationExpected({ paidDelegateSpots, joinedDelegates, pledged: ticketsNow });
  // The floor: the delegates (never the leaders) who are not withdrawn or turned down.
  const floor = useMemo(() => members.filter(m =>
    m.role === 'delegate' && m.status !== 'withdrawn' && m.status !== 'rejected',
  ).length, [members]);
  const floorHint = `You have ${floor} ${floor === 1 ? 'delegate' : 'delegates'}, so you need at least ${floor} ${floor === 1 ? 'ticket' : 'tickets'}`;
  // Spots this leader could still take off: the unpaid ones they added, plus
  // the ones queued on top that the server has not drawn yet.
  const lowerable = removableCount + pendingTickets;

  // Re-reads everything in place after a row action (a role change, a move):
  // DelegationPanel's own re-read keeps the card mounted, never a loader.
  const refresh = useCallback(async () => {
    await Promise.all([onChanged(), reloadPay(), reloadV2(), reloadCover()]);
    announceDelegationChanged();
  }, [onChanged, reloadPay, reloadV2, reloadCover]);

  /** One queued tap against the server. Null when it landed, else the sentence to show. */
  const sendStep = useCallback(async (kind: TicketKind, dir: 1 | -1, current: PayOverview | null): Promise<string | null> => {
    if (dir > 0) {
      const fallback = kind === 'advisor' ? 'The advisor tickets could not be added. Try again.' : 'The expected size could not be raised. Try again.';
      if (!leaderAppId) return fallback;
      const c = await getFreshAuthedClient();
      if (!c) return 'Your session has expired. Refresh the page and sign in again.';
      const { data: out, error } = kind === 'advisor'
        ? await c.rpc('add_pledged_advisor_spots', { p_application_id: leaderAppId, p_count: 1 })
        : await c.rpc('add_pledged_spots', { p_application_id: leaderAppId, p_count: 1 });
      const r = out as { ok?: boolean; error?: string } | null;
      if (error) return friendlyError(error, fallback);
      if (!r?.ok) return plainOrFallback(r?.error, fallback);
      return null;
    }
    // The same call for both kinds: remove_pledged_spot_invoice takes Delegate and Advisor Tickets.
    const own = (current?.items ?? []).filter(i => i.kind === (kind === 'advisor' ? 'advisor_spot' : 'pledge_spot') && i.owner_is_me && i.removable);
    const spot = own.length > 0 ? own[own.length - 1] : null;
    if (!spot) return kind === 'advisor'
      ? 'Only an advisor ticket you added and have not paid can be removed here.'
      : 'Only a spot you added and have not paid can be removed here.';
    const r = await removePledgedTicket(spot.invoice_id);
    return r.ok ? null : r.error;
  }, [leaderAppId]);

  // Sends the queued taps one at a time. After each landed tap the overview is
  // re-read in place (the next minus needs a fresh unpaid spot); the shown
  // number is handed back to the server's only once the queue is empty, so it
  // never jumps. A refusal drops the taps still waiting and shows the server's
  // number again.
  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    let current = payRef.current;
    let raised = 0;
    let raisedAdvisors = 0;
    let failed: string | null = null;
    try {
      while (stepQueue.current.length > 0) {
        const { kind, dir } = stepQueue.current[0];
        const err = await sendStep(kind, dir, current);
        if (err) { failed = err; break; }
        stepQueue.current.shift();
        if (dir > 0) { if (kind === 'advisor') raisedAdvisors += 1; else raised += 1; }
        current = (await reloadPay()) ?? current;
      }
    } catch (e) {
      failed = friendlyError(e, 'That change was not saved. Try again.');
    } finally {
      if (failed) {
        stepQueue.current = [];
        await reloadPay();
        // A tap made while the number was being put back is dropped with it.
        stepQueue.current = [];
        notifyErr(failed);
      } else if (raised || raisedAdvisors) {
        notifyOk(raised + raisedAdvisors === 1
          ? `${raised ? 'Expected size' : 'Advisor tickets'} saved. Your new ticket is on your Payments page.`
          : `${raised && raisedAdvisors ? 'Tickets' : raised ? 'Expected size' : 'Advisor tickets'} saved. Your new tickets are on your Payments page.`);
      }
      draining.current = false;
      setPendingTickets(0);
      setPendingAdvisors(0);
    }
  }, [sendStep, reloadPay]);

  const step = useCallback((dir: 1 | -1) => {
    if (dir > 0 ? !leaderAppId : lowerable <= 0 || ticketsNow <= 0 || ticketsNow <= floor) return;
    stepQueue.current.push({ kind: 'delegate', dir });
    setPendingTickets(prev => prev + dir);
    void drain();
  }, [leaderAppId, lowerable, ticketsNow, floor, drain]);

  const stepAdvisors = useCallback((dir: 1 | -1) => {
    if (dir > 0 ? !leaderAppId : lowerableAdvisors <= 0 || advisorsNow <= 0) return;
    stepQueue.current.push({ kind: 'advisor', dir });
    setPendingAdvisors(prev => prev + dir);
    void drain();
  }, [leaderAppId, lowerableAdvisors, advisorsNow, drain]);

  const home = data.society;
  const countryName = home?.country_code ? getCountryByCode(home.country_code)?.name ?? null : null;
  const place = [home?.city?.trim() || null, countryName].filter(Boolean).join(', ');
  const crestName = home?.name ?? societyName;

  const stepBtn = (dir: 1 | -1) => {
    const atFloor = dir < 0 && floor > 0 && ticketsNow <= floor;
    const off = dir > 0 ? !leaderAppId : lowerable <= 0 || ticketsNow <= 0 || atFloor;
    return stepButton({
      off,
      onPress: () => step(dir),
      dir,
      label: dir > 0 ? 'Buy another ticket' : atFloor ? `Lower expected size. ${floorHint}` : 'Lower expected size',
      title: dir > 0 ? 'Buy another ticket' : atFloor ? floorHint : off ? 'Only a spot you added and have not paid can be removed here' : undefined,
    });
  };

  const advisorStepBtn = (dir: 1 | -1) => {
    const off = dir > 0 ? !leaderAppId : lowerableAdvisors <= 0 || advisorsNow <= 0;
    return stepButton({
      off,
      onPress: () => stepAdvisors(dir),
      dir,
      label: dir > 0 ? 'Add advisor tickets' : 'Remove an advisor ticket',
      title: dir > 0 ? 'Add advisor tickets' : off ? 'Only an advisor ticket you added and have not paid can be removed here' : undefined,
    });
  };

  // One stepper button (44px target, no negative margin so it never pokes past the card).
  const stepButton = ({ off, onPress, dir, label, title }: { off: boolean; onPress: () => void; dir: 1 | -1; label: string; title?: string }) => {
    const Icon = dir > 0 ? Plus : Minus;
    return (
      <button
        type="button"
        onClick={onPress}
        aria-disabled={off}
        aria-label={label}
        title={title}
        className="inline-flex items-center justify-center flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gv-main)]"
        style={{ width: 44, height: 44, padding: 0, border: 'none', background: 'transparent', cursor: off ? 'default' : 'pointer', opacity: off ? 0.4 : 1 }}
      >
        <span aria-hidden className="inline-flex items-center justify-center" style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid color-mix(in srgb, var(--gv-main) 16%, transparent)', background: '#FFFFFF', color: 'var(--gv-main)' }}>
          <Icon size={17} strokeWidth={STROKE} aria-hidden />
        </span>
      </button>
    );
  };

  // Phones (prompt 74): joined, allocations given and paid in one row of three, number above its word;
  // Expected size has its own row under them.
  const statCellBase = 'flex flex-col @[640px]:flex-row items-center justify-center @[640px]:justify-start text-center @[640px]:text-left min-w-0 px-2 @[640px]:px-6 py-1.5 @[900px]:py-0';
  const statCell = `${statCellBase} @[900px]:border-r @[900px]:border-[#EFEAE0]`;

  // One "Expected" stepper: the label with who it leaves out beneath (wrapping), the minus, the number, the plus.
  const expectedRow = ({ label, note, value, minus, plus }: { label: string; note: string; value: number; minus: React.ReactNode; plus: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 min-w-0">
      <span className="flex flex-col min-w-0" style={{ fontFamily: FONT }}>
        <span style={{ fontSize: 15, color: INK_SOFT }}>{label}</span>
        <span className="[overflow-wrap:anywhere]" style={{ fontSize: 12, color: INK_SOFT }}>{note}</span>
      </span>
      <div className="flex items-center gap-1 flex-shrink-0">
        {minus}
        <span style={{ fontFamily: FONT, fontSize: 22, fontWeight: 600, color: INK, minWidth: 28, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }} aria-live="polite">
          {value}
        </span>
        {plus}
      </div>
    </div>
  );

  return (
    <div className="@container flex flex-col gap-4 @[640px]:gap-6 min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-x-6 gap-y-4 flex-wrap">
        <div className="flex items-center gap-4 min-w-0">
          <span style={{ borderRadius: '50%', boxShadow: '0 6px 18px color-mix(in srgb, var(--gv-main) 10%, transparent)', flexShrink: 0, background: '#FFFFFF' }}>
            <DelegationCrest name={crestName} logoUrl={home?.logo_url ?? null} size={56} />
          </span>
          <div className="min-w-0 flex flex-col gap-1">
            <h2 className="[overflow-wrap:anywhere] text-[28px] @[640px]:text-[36px]" style={{ fontFamily: FONT, fontWeight: 700, letterSpacing: '-0.015em', color: INK, margin: 0, lineHeight: 1.15 }}>{societyName}</h2>
            <div className="flex items-center gap-2 [overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14, color: INK_SOFT }}>
              {home?.country_code && <CircleFlag code={home.country_code} size={18} decorative />}
              {place ? `Delegation · ${place}` : 'Delegation'}
            </div>
          </div>
        </div>
        <div className="flex items-end gap-2.5 flex-wrap min-w-0">
          <DelegationInviteLink societyId={societyId} conferenceId={conferenceId} />
          {importAvailable && (
            <button type="button" onClick={onImport} className={BTN_CLASS} style={primaryBtn}>
              <UserPlus size={18} strokeWidth={STROKE} aria-hidden />
              Import delegates
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 py-3 @[640px]:py-5" style={cardStyle}>
        <div className={statCell}>
          <div className="flex flex-col @[640px]:flex-row items-center gap-1 min-w-0">
            <StatNumber n={joined} word="joined" stack />
            <InfoHint text="Delegates who joined, not counting you or other leaders" label="About joined" />
          </div>
        </div>
        <div className={statCell}><StatNumber n={seatsGiven} word="allocations given" stack /></div>
        <div className={statCellBase}><StatNumber n={paidCount} word="paid" stack /></div>
        {/* Expected size and Expected Faculty Advisors (prompts 74 and 84): their own full-width row
            on every width, side by side from 640px. Each label wraps and each stepper keeps its
            size, so the plus never runs past the card's edge at 390, 768, 1280 or 1440. */}
        <div className="col-span-3 grid gap-x-6 gap-y-3 @[640px]:grid-cols-2 min-w-0 px-4 @[640px]:px-6 pt-3 mt-2 @[900px]:mt-4" style={{ borderTop: '1px solid #EFEAE0' }}>
          {expectedRow({
            label: 'Expected size',
            note: '(excluding you and other leaders)',
            value: shown,
            minus: stepBtn(-1),
            plus: stepBtn(1),
          })}
          {advisorFee && expectedRow({
            label: 'Expected Faculty Advisors',
            note: '(advisor tickets you pay for, not counting you)',
            value: advisorsNow,
            minus: advisorStepBtn(-1),
            plus: advisorStepBtn(1),
          })}
          {/* Money waiting for the organisers (prompt 84, note 23): one line, never Unpaid. */}
          {(pay?.totals.in_review_cents ?? 0) > 0 && pay && (
            <p className="@[640px]:col-span-2 [overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14, color: INK, margin: 0 }}>
              {money(pay.totals.in_review_cents, itemsCurrency(pay) ?? pay.conference.currency)} waiting for the organiser to review
            </p>
          )}
        </div>
        {cover && (() => {
          const mode = pendingMode ?? cover.mode;
          const MEANING: Record<CoverMode, string> = {
            all: 'You pay a ticket for every delegate who joins.',
            some: 'You pick the delegates you pay for. The others pay their own.',
            none: 'Every delegate pays their own ticket.',
          };
          const pick = (m: CoverMode) => {
            if (coverBusy.current) return;
            if (m === 'some') { setAskNone(false); setPickOpen(true); return; }
            if (m === mode) return;
            if (m === 'none' && cover.covered > 0) { setAskNone(true); return; }
            void saveMode(m);
          };
          const n = cover.covered;
          return (
            // "Who you pay for" reads as one control (prompt 74): the label, the choice under it, what it means, the counts.
            <div className="col-span-3 flex flex-col items-start gap-2.5 min-w-0 px-4 @[640px]:px-6 pt-3 mt-2 @[900px]:mt-4" style={{ borderTop: '1px solid #EFEAE0', fontFamily: FONT }}>
              <span style={{ fontSize: 15, color: INK_SOFT }}>Who you pay for</span>
              <div role="radiogroup" aria-label="Who you pay for" className="inline-flex" style={{ borderRadius: 10, border: '1px solid color-mix(in srgb, var(--gv-main) 16%, transparent)', background: '#FFFFFF', padding: 3, gap: 3 }}>
                {(['all', 'some', 'none'] as const).map(m => {
                  const on = m === mode;
                  return (
                    <HoverHint key={m} text={MEANING[m]}>
                      <button type="button" role="radio" aria-checked={on} onClick={() => pick(m)} disabled={pendingMode !== null}
                        className={BTN_CLASS}
                        style={{ minHeight: 38, minWidth: 64, padding: '0 14px', borderRadius: 8, border: 'none', fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: pendingMode !== null ? 'default' : 'pointer', background: on ? 'var(--gv-main)' : 'transparent', color: on ? 'var(--gv-on-main)' : INK }}>
                        {m === 'all' ? 'All' : m === 'some' ? 'Some' : 'None'}
                      </button>
                    </HoverHint>
                  );
                })}
              </div>
              <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: INK }}>{MEANING[mode]}</p>
              <span className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
                <span><b style={{ fontSize: 20, fontWeight: 600, color: INK, fontVariantNumeric: 'tabular-nums' }}>{n}</b> <span style={{ fontSize: 14, color: INK_SOFT }}>{n === 1 ? 'delegate' : 'delegates'} you pay for</span></span>
                {cover.unassigned > 0 && (
                  <span><b style={{ fontSize: 20, fontWeight: 600, color: INK, fontVariantNumeric: 'tabular-nums' }}>{cover.unassigned}</b> <span style={{ fontSize: 14, color: INK_SOFT }}>{cover.unassigned === 1 ? 'ticket' : 'tickets'} not given yet</span></span>
                )}
              </span>
              {mode === 'some' && (
                <button type="button" onClick={() => setPickOpen(true)} className={BTN_CLASS} disabled={pendingMode !== null}
                  style={{ padding: 0, border: 'none', background: 'none', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: INK, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}>
                  Change who you pay for
                </button>
              )}
              {askNone && (
                <div role="alertdialog" aria-label="Switch to None?" className="flex items-center justify-between gap-3 flex-wrap w-full" style={{ padding: '10px 12px', borderRadius: 12, background: 'color-mix(in srgb, var(--gv-main) 5%, transparent)' }}>
                  <p className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14, color: INK, margin: 0 }}>
                    Your {n} {n === 1 ? 'delegate' : 'delegates'} will pay their own ticket
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button type="button" onClick={() => setAskNone(false)} className={BTN_CLASS} style={secondaryBtn}>Keep paying</button>
                    <button type="button" onClick={() => { void saveMode('none'); }} className={BTN_CLASS} style={primaryBtn}>Switch to None</button>
                  </div>
                </div>
              )}
              {pickOpen && (
                <CoverPickPopup
                  societyId={societyId}
                  cover={cover}
                  onClose={() => setPickOpen(false)}
                  onSaved={(c) => { setCover(c); notifyOk('Saved'); announceDelegationChanged(); void reloadPay(); }}
                />
              )}
            </div>
          );
        })()}
      </div>

      {/* People and Financials */}
      <div className="flex flex-col @[1040px]:flex-row gap-4 @[640px]:gap-6 items-stretch @[1040px]:items-start">
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          <DelegationCoverContext.Provider value={coverCtx}>
          <PeopleTable
            rows={rows}
            societyId={societyId}
            conferenceId={conferenceId}
            openSeats={DELEGATIONS_V2_DB ? data.openSeats : null}
            onChanged={refresh}
            societyName={societyName}
            allocationSwapMode={allocationSwapMode}
          />
          </DelegationCoverContext.Provider>
          {/* Add a member, right below the people (owner, 21 Oct 2026): the
              Import delegates pop-up, or the invite link while imports are off. */}
          <AddDelegatePanel
            societyId={societyId}
            conferenceId={conferenceId}
            societyName={societyName}
            importAvailable={importAvailable}
            onImport={onImport}
          />
          {swapTools}
        </div>
        <div className="w-full @[1040px]:w-[330px] flex-none flex flex-col gap-5">
          <FinancialsCard
            pay={pay}
            payError={data.payError}
            societyId={societyId}
            membersOwing={membersOwing}
            conferenceId={conferenceId}
            slug={conferenceSlug}
          />
          {DELEGATIONS_V2_DB && <OpenSeatsCard seats={openSeats} societyId={societyId} />}
          {DELEGATIONS_V2_DB && data.reshuffleUntil && <ReshuffleLine until={data.reshuffleUntil} />}
        </div>
      </div>

      {overlays}
    </div>
  );
}

